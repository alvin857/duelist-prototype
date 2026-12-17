import { Box, Vec2 } from 'planck';
import { ARENA_SCALE as A, CEILING_CATEGORY } from './constants.js';

// Arena mechanics shared by the Engine (authoritative), online clients (drawing) and the
// client-side predictor:
//   moving platforms  { move: { dx, dy, period, phase } }: kinematic, carry whoever stands on them
//   crumbling         { crumble: true }: shake once someone stands on them, drop away, come back
//   conveyor belts    { conveyor: speed }: push fighters standing on them along the belt
//   ice               { ice: true }: little traction (run acceleration and braking cut)
//   wind              arena.wind: { strength, period, gust, airOnly }: gusts that push fighters sideways
//   low bridge        arena.bridge: { y, period, speed }: a girder sweeps across above the train
//   lava rocks        arena.rocks: { every }: burning rocks fall from the sky (Engine only)
//   ceiling           an unseen lid above the camera's reach: fighters bump into it, shots and weapons
//                     pass through (v37; see ceilingY)
//   sudden death      the hazard (water / lava / void) rises in the last 30 s of a 90 s round
// Everything time-based is a pure function of the round time, so clients and the predictor draw
// and simulate the same thing as the server without extra messages. The round time only starts at
// "GO!": during READY the arena holds still (ArenaRuntime.hold).

export const CRUMBLE = { delay: 0.7, fall: 1.4, respawn: 6 }; // s
export const SUDDEN = { start: 60, length: 30 }; // s into a round

const TAU = Math.PI * 2;

// Highest point of the arena's platforms, and how far above it the camera may look (camera.js).
export const stageTop = (arena) => Math.max(...arena.platforms.map((p) => p.y + p.hh + (p.move ? Math.abs(p.move.dy) : 0)));
export const CAMERA_HEADROOM = 26;
// Underside of the ceiling: just above the highest the camera ever shows, zoomed out or not.
export function ceilingY(arena) {
  const fullHalfH = (arena.fullSpan ?? 120) / 1.6 / 2;
  return Math.max(stageTop(arena) + CAMERA_HEADROOM, arena.deathY + fullHalfH * 1.55) + 5; // (+5: the camera may overshoot a little while it eases)
}

// Offset of a moving platform at round time t (world units).
export function moveOffset(p, t) {
  const m = p.move;
  if (!m) return { x: 0, y: 0 };
  const k = Math.sin((TAU * t) / m.period + (m.phase ?? 0));
  return { x: m.dx * k, y: m.dy * k };
}

// Wind acceleration (world units / s², + = right) at round time t.
export function windAt(arena, t) {
  const w = arena.wind;
  if (!w) return 0;
  if (!w.gust) return w.strength;
  const cycle = t % w.period;
  if (cycle > w.gust) return 0;
  const dir = Math.floor(t / w.period) % 2 ? -1 : 1;
  return dir * w.strength * Math.sin((Math.PI * cycle) / w.gust); // ramps in and out
}

// The low bridge over the train: x of its leading edge at round time t, or null when none is
// passing. warn: seconds of warning before it arrives (for the HUD sign).
export function bridgeAt(arena, t) {
  const b = arena.bridge;
  if (!b) return null;
  const cycle = t % b.period;
  const travel = (b.span * 2) / b.speed;
  const start = b.period - travel;
  if (cycle < start - b.warn) return null;
  if (cycle < start) return { warn: start - cycle, x: b.span };
  return { warn: 0, x: b.span - (cycle - start) * b.speed };
}

// Sudden death: the hazard height at round time t (world units).
export function hazardAt(arena, t) {
  if (t <= SUDDEN.start) return arena.deathY;
  const top = Math.max(...arena.platforms.map((p) => p.y + p.hh)) + 3 * A;
  const k = Math.min(1, (t - SUDDEN.start) / SUDDEN.length);
  return arena.deathY + (top - arena.deathY) * k * k * (3 - 2 * k); // smoothstep
}

export class ArenaRuntime {
  constructor(world, arena) {
    this.arena = arena;
    this.items = arena.platforms.map((p, i) => {
      const body = world.createBody({ type: p.move ? 'kinematic' : 'static', position: new Vec2(p.x, p.y) });
      const fixture = body.createFixture({
        shape: new Box(p.hw, p.hh), friction: p.ice ? 0.05 : 0.9, filterCategoryBits: 2, // WORLD_CATEGORY (fx.js)
        userData: { kind: 'ground', platform: i, conveyor: p.conveyor, ice: !!p.ice },
      });
      return { p, body, fixture, x: p.x, y: p.y, state: 0, timer: 0, fall: 0, shake: 0 };
    });
    this.dynamic = this.items.filter((it) => it.p.move || it.p.crumble);
    // The ceiling: far wider than anyone can travel and thick enough that nothing tunnels through.
    // Only fighters' bodies collide with it (weapons and shots leave its category out of their mask).
    this.top = ceilingY(arena);
    world.createBody({ type: 'static', position: new Vec2(0, this.top + 20) }).createFixture({
      shape: new Box(600, 20), friction: 0, restitution: 0.1, filterCategoryBits: CEILING_CATEGORY, filterMaskBits: 1, userData: { kind: 'ceiling' },
    });
  }

  // After each physics step: the backstop for what a solid ceiling can't catch (teleports, swaps and
  // portals that end above it, launches faster than the solver). Puts the whole fighter back under it.
  contain(fighter) {
    let over = 0;
    for (const b of fighter.partBodies) over = Math.max(over, b.getPosition().y - this.top);
    if (over <= 0) return;
    fighter.teleportBy(new Vec2(0, -over - 0.5));
    for (const b of fighter.allBodies) { const v = b.getLinearVelocity(); if (v.y > 0) b.setLinearVelocity(new Vec2(v.x, 0)); }
  }

  // Move platforms toward their position at round time t (+dt, reached after the next step).
  // authoritative: run crumbling (clients mirror it from snapshots instead).
  step(t, dt, authoritative = true) {
    for (const it of this.items) {
      const { p } = it;
      if (p.move) {
        const o = moveOffset(p, t + dt);
        const pos = it.body.getPosition();
        it.body.setLinearVelocity(new Vec2((p.x + o.x - pos.x) / dt, (p.y + o.y - pos.y) / dt));
        it.x = pos.x; it.y = pos.y;
      }
      if (p.crumble && authoritative) this.crumble(it, dt);
    }
  }

  // Before "GO!": moving platforms settle at their round-start position (t = 0) and wait there;
  // nothing else runs (no crumbling, belts or wind), so nobody is carried off during READY.
  hold(dt) {
    for (const it of this.items) {
      const { p } = it;
      if (!p.move) continue;
      const o = moveOffset(p, 0);
      const pos = it.body.getPosition();
      it.body.setLinearVelocity(new Vec2((p.x + o.x - pos.x) / dt, (p.y + o.y - pos.y) / dt));
      it.x = pos.x; it.y = pos.y;
    }
  }

  // Crumbling: 0 solid → 1 shaking (someone stood on it) → 2 fallen (no collision) → solid again.
  crumble(it, dt) {
    if (it.state === 0) {
      if (touchedByFighter(it.body)) { it.state = 1; it.timer = CRUMBLE.delay; }
    } else if (it.state === 1) {
      it.timer -= dt;
      it.shake = 1 - it.timer / CRUMBLE.delay;
      if (it.timer <= 0) { it.state = 2; it.timer = CRUMBLE.respawn; it.fixture.setSensor(true); }
    } else if (it.state === 2) {
      it.timer -= dt;
      it.fall = Math.min(CRUMBLE.fall * 10, it.fall + dt * 14);
      if (it.timer <= 0) { it.state = 0; it.fall = 0; it.shake = 0; it.fixture.setSensor(false); }
    }
  }

  // Mirror a platform state from the server (online clients / predictor).
  setState(i, state) {
    const it = this.dynamic[i];
    if (!it || !it.p.crumble) return;
    it.fixture.setSensor(state === 2);
  }

  // Per-fighter effects each step: wind, conveyor belts, ice traction. Called before control().
  applyTo(fighter, t, dt) {
    const wind = windAt(this.arena, t) * (this.arena.wind?.airOnly && (fighter.footing || fighter.isGrounded()) ? 0 : 1);
    if (wind) for (const b of fighter.allBodies) b.applyForceToCenter(new Vec2(b.getMass() * wind, 0), true);
    let belt = 0, ice = false;
    for (const s of ['shinL', 'shinR']) {
      for (let ce = fighter.parts[s].body.getContactList(); ce; ce = ce.next) {
        if (!ce.contact.isTouching()) continue;
        const f = ce.contact.getFixtureA().getBody() === fighter.parts[s].body ? ce.contact.getFixtureB() : ce.contact.getFixtureA();
        const ud = f.getUserData();
        if (ud?.kind !== 'ground' || f.isSensor()) continue;
        if (ud.conveyor) belt = ud.conveyor;
        if (ud.ice) ice = true;
      }
    }
    fighter.traction = ice ? 0.22 : 1;
    if (belt) {
      const torso = fighter.parts.torsoLower.body;
      const dv = belt - torso.getLinearVelocity().x;
      for (const b of fighter.allBodies) b.applyForceToCenter(new Vec2(b.getMass() * dv * 5, 0), true);
    }
  }

  // Visual state per platform for drawing (world units).
  view() {
    return this.items.map((it) => ({ x: it.p.move ? it.body.getPosition().x : it.p.x, y: it.p.move ? it.body.getPosition().y : it.p.y, state: it.state, shake: it.shake, fall: it.fall }));
  }

  // Compact state of the moving / crumbling platforms for snapshots.
  encode() {
    return this.dynamic.map((it) => {
      const pos = it.body.getPosition();
      return [Math.round(pos.x * 100) / 100, Math.round(pos.y * 100) / 100, it.state, Math.round(it.shake * 100) / 100, Math.round(it.fall * 100) / 100];
    });
  }
}

function touchedByFighter(body) {
  for (let ce = body.getContactList(); ce; ce = ce.next) {
    if (!ce.contact.isTouching()) continue;
    const ud = (ce.contact.getFixtureA().getBody() === body ? ce.contact.getFixtureB() : ce.contact.getFixtureA()).getUserData();
    if (ud?.kind === 'part') return true;
  }
  return false;
}

// Falling lava rock (Volcano): a burning boulder dropped from above the screen. It hurts and
// knocks back anyone it lands on, and bursts on platforms or in the lava.
export class LavaRock {
  constructor(engine, x, y, vx) {
    this.engine = engine;
    this.owner = null;
    this.alive = true;
    this.age = 0;
    this.x = x; this.y = y; this.vx = vx; this.vy = -4;
    this.r = 0.55 * A;
    this.style = 'lavarock';
    this.color = '#ff6a1f';
    this.layer = 'front';
    this.angle = 0;
    this.hitSet = new Set();
  }

  get pos() { return { x: this.x, y: this.y }; }

  update(dt) {
    const e = this.engine;
    this.age += dt;
    this.vy -= 14 * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.angle += dt * 3;
    for (const p of e.players) {
      if (!p.alive || this.hitSet.has(p)) continue;
      if (p.partBodies.some((b) => { const q = b.getPosition(); return Math.hypot(q.x - this.x, q.y - this.y) < this.r + 0.35; })) {
        this.hitSet.add(p);
        e.damage(p, 0.09, { point: new Vec2(this.x, this.y), dir: new Vec2(Math.sign(p.center.x - this.x) || 1, 0.2), push: 85, src: 'boom' });
        this.burst();
        return;
      }
    }
    for (const pl of e.arena.platforms) {
      if (Math.abs(this.x - pl.x) < pl.hw && this.y - this.r < pl.y + pl.hh && this.y > pl.y - pl.hh) { this.burst(); return; }
    }
    if (this.y < e.hazardY) this.burst();
  }

  burst() {
    if (!this.alive) return;
    this.alive = false;
    const p = new Vec2(this.x, this.y);
    this.engine.spark(p, '#ff8a1a', 18, { speed: 8, shape: 'streak', life: 0.6 });
    this.engine.spark(p, '#3a2a2a', 8, { speed: 3, shape: 'smoke', gravity: -0.3, life: 1 });
    this.engine.addEffect({ kind: 'ring', x: p.x, y: p.y, r: 2.2, color: '#ffb02e', life: 0.3, max: 0.3 });
    this.engine.sound('boom', p, { v: 1.2 });
  }

  destroy() {}

  draw(ctx) { drawLavaRock(ctx, this); }
}

export function drawLavaRock(ctx, r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  // flaming trail
  const g = ctx.createLinearGradient(0, 0, 0, 3);
  g.addColorStop(0, 'rgba(255,170,40,0.85)');
  g.addColorStop(1, 'rgba(255,60,20,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-r.r * 0.8, 0); ctx.lineTo(0, 3.2); ctx.lineTo(r.r * 0.8, 0); ctx.fill();
  ctx.rotate(r.angle);
  ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 18;
  ctx.fillStyle = '#4a2a24';
  ctx.beginPath();
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const k = r.r * (0.82 + ((i * 7) % 4) * 0.06); ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
  ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 0.08;
  ctx.beginPath(); ctx.moveTo(-r.r * 0.4, -r.r * 0.1); ctx.lineTo(0, r.r * 0.2); ctx.lineTo(r.r * 0.35, -r.r * 0.3); ctx.stroke();
  ctx.restore();
}
