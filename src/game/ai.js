import { Vec2 } from 'planck';
import { TRAINED } from './botPolicy.js';
import { BODY_GRAVITY_SCALE, CHAR_SCALE, WEAPON_SCALE } from './constants.js';
import { blocked, navPlatforms, onCourse, platformUnder, route, steer } from './nav.js';

// [INFERRED] structure from BotAi / S_AIController field names:
//   target, Distance, decallage (offset), ScanRate, SolDroite/SolGauche (ground rays left/right),
//   LastSafeZone, State, level, chanceAbility, angleAbilityLimit, cooldown, TimeNoSee.
// The decision logic itself is in IL2CPP code and was not recovered; this is a reimplementation.
const LEVELS = {
  1: { scanRate: 18, chanceAbility: 0.05, angleAbilityLimit: 0.5, keepDist: 2.4, jitter: 0.6 },
  2: { scanRate: 10, chanceAbility: 0.12, angleAbilityLimit: 0.35, keepDist: 2.0, jitter: 0.35 },
  3: { scanRate: 5, chanceAbility: 0.25, angleAbilityLimit: 0.25, keepDist: 1.7, jitter: 0.15 },
};

export class BotAi {
  constructor(self, level = 2) {
    this.self = self;
    const base = LEVELS[level] ?? LEVELS[2];
    // Ranged and special weapons fight from further away (tuned).
    const range = self.weapon.category === 'ranged' ? 3.2 : self.weapon.wasSpecial ? 1.4 : 1;
    this.cfg = { ...base, keepDist: base.keepDist * range * (0.4 + 0.6 * CHAR_SCALE) };
    this.tick = 0;
    this.state = 'approach';
    this.decallage = 0;
    this.out = { x: 0, y: 0, jump: false, ability: false };
    this.jumpHold = 0; // jumps charge while the stick is held up (PlayerAbility), so hold it
    this.lastSafeX = self.center.x;
  }

  groundAt(x, y) {
    return this.self.rayGround(new Vec2(x, y), 12);
  }

  nearestEdgeDir(p) {
    for (let k = 0.5; k < 8; k += 0.5) {
      for (const s of [1, -1]) {
        if (!this.self.rayGround(new Vec2(p.x + s * k, p.y), 3)) return s;
      }
    }
    return 1;
  }

  // engine (optional): lets the bot route between platforms (nav.js) while approaching.
  update(target, engine = null) {
    const me = this.self;
    this.out.jump = this.jumpHold > 0;
    if (this.jumpHold > 0) this.jumpHold--;
    this.out.ability = false;
    if (!target || !target.alive || !me.alive) {
      this.out.x = 0; this.out.y = 0;
      return this.out;
    }
    if (this.tick-- > 0) return this.out;
    this.tick = this.cfg.scanRate;

    const p = me.center;
    const t = target.center;
    const dx = t.x - p.x;
    const dy = t.y - p.y;
    const dist = Math.hypot(dx, dy);
    const side = Math.sign(dx) || 1;

    // SolDroite / SolGauche: is there ground ahead on each side?
    const solAhead = this.groundAt(p.x + side * 1.6, p.y);
    const solHere = this.groundAt(p.x, p.y);
    if (solHere) this.lastSafeX = p.x;

    if (!solHere) this.state = 'recover';
    else if (dist > this.cfg.keepDist + 1.2) this.state = 'approach';
    else this.state = 'fight';

    if (Math.random() < 0.3) this.decallage = (Math.random() - 0.5) * 2 * this.cfg.jitter;

    let x = 0, y = 0;
    if (this.state === 'recover') {
      x = Math.sign(this.lastSafeX - p.x) || -side;
      this.jumpHold = 36;
    } else if (this.state === 'approach' && engine && this.routeTo(engine, target)) {
      // Another platform: follow the route (classic jumps are charged, so only from the ground).
      const s = steer(this.link, p, me.parts.torsoLower.body.getLinearVelocity(), true);
      x = s.x;
      if (s.jump) this.jumpHold = 36;
    } else if (this.state === 'approach') {
      x = solAhead ? side : 0;
      if (dy < -2 && Math.abs(dx) < 4) {
        // Target is below us: walk off the nearest edge of the current platform.
        x = this.nearestEdgeDir(p);
      } else if (dy > 1.5 || (!solAhead && this.groundAt(p.x + side * 4, p.y + 3))) {
        this.jumpHold = 36;
      }
    } else {
      // Fight: swing the weapon toward the target's head with an offset, retreat when too close.
      const h = target.headPos;
      x = (h.x - p.x) + this.decallage;
      y = (h.y - p.y) - 0.5 + Math.sin(performance.now() / 180) * 1.2;
      if (dist < this.cfg.keepDist * 0.6 && solHere) x = -side * 0.8;
      if (dy > 1 && Math.random() < 0.3) this.jumpHold = 36;
      const aimAngle = Math.atan2(h.y - p.y, h.x - p.x);
      if (me.weapon.category === 'ranged') {
        // Shooters aim straight at the head and fire their normal shot often.
        x = Math.cos(aimAngle) * 0.9 + (dist < this.cfg.keepDist * 0.7 ? -side * 0.6 : 0);
        y = Math.sin(aimAngle) * 0.9;
        if (Math.random() < 0.35) this.out.ability = true;
      }
      const wAngle = Math.atan2(y, x);
      const da = Math.abs(Math.atan2(Math.sin(aimAngle - wAngle), Math.cos(aimAngle - wAngle)));
      const chance = this.cfg.chanceAbility * (me.readyColor ? 2 : 1);
      if (da < this.cfg.angleAbilityLimit * Math.PI && Math.random() < chance) this.out.ability = true;
    }
    const m = Math.hypot(x, y) || 1;
    this.out.x = x / Math.max(1, m);
    this.out.y = y / Math.max(1, m);
    return this.out;
  }

  // First link of a route to the target's platform, when it's on another one (null otherwise).
  routeTo(engine, target) {
    const plats = navPlatforms(engine);
    const mine = platformUnder(plats, this.self.center, 3.5);
    const theirs = platformUnder(plats, target.center);
    this.link = mine && theirs && mine.i !== theirs.i ? route(plats, mine, theirs, engine.arena.gravity ?? 1) : null;
    return this.link;
  }
}

// ---- Arcade bot [TUNED + trained] ----------------------------------------------------------------
// Bot for the responsive control mode, rebuilt in v37 around the one-hit left-click attacks and
// around fighting people rather than other bots:
//   sees    the foe as they were `react` seconds ago, carried forward at the speed they had then, so
//           changing direction fools it, more at lower levels
//   aims    every shot with that shot's own speed and drop, ahead of a moving foe
//   swings  only when the blade will reach, then steps out or keeps pressing
//   moves   all the time in a shooting range, keeps off ledges and slips past when cornered
//   dodges  shots, swings, bombs and dangerous ground
// How it fights with each weapon comes from a policy (POLICY_SPACE below); tools/train-bots.mjs
// searches better values per weapon and writes them to botPolicy.js. Levels set reaction time, aim
// error and hesitation on top.
const ARCADE_LEVELS = {
  1: { think: 9, react: 0.32, aimError: 0.24, attack: 0.3, special: 0.12, dodge: 0.2, move: 0.4 },
  2: { think: 4, react: 0.16, aimError: 0.08, attack: 0.8, special: 0.4, dodge: 0.65, move: 0.85 },
  3: { think: 2, react: 0.06, aimError: 0.025, attack: 1, special: 0.7, dodge: 1, move: 1 },
};
const RANGE_BY_CATEGORY = { melee: 2.3, ranged: 7 };
const DT = 0.02;
const STRIKE = 0.15; // s from the click to the middle of a melee strike

// Policy parameters: [default, min, max].
export const POLICY_SPACE = {
  rangeMul: [1, 0.5, 1.8], // preferred fighting distance × the kit's botRange
  backoff: [0.6, 0.15, 0.95], // ranged: retreat when closer than range × backoff
  reach: [1, 0.6, 1.8], // how far out the primary is used (× the blade's reach / the shooting range)
  pAtk: [1, 0.4, 1.6], // primary eagerness (× level attack rate)
  spDist: [1.8, 0.6, 3.5], // specials when closer than range × spDist + 1
  pSp: [1, 0.2, 2.5], // special eagerness (× level special rate)
  press: [0.6, 0, 1], // melee: chance to stay in someone's face after a swing instead of stepping out
  jumpIn: [0.04, 0, 0.3], // chance per decision to jump while fighting
  dodge: [0.6, 0, 1], // chance to get out of the way of a shot or a swing
  lead: [0.9, 0, 1.3], // ranged: how fully to aim ahead of a moving foe
  strafe: [0.6, 0, 1], // ranged: how much to keep moving while in range
  aimUp: [0, -0.2, 0.2], // extra upward aim (radians)
  shield: [0.5, 0, 3], // energy-shield use against ranged foes
};
export const DEFAULT_POLICY = Object.fromEntries(Object.entries(POLICY_SPACE).map(([k, [d]]) => [k, d]));

// Speed and drop of each weapon's shots ('bow/primary', 'bow/red'...), read off the first one fired.
const SHOTS = new Map();
const CONTROL_LOST = ['stun', 'freeze', 'bind', 'trip', 'launched'];
const UNTOUCHABLE = ['invuln', 'parry'];

export class ArcadeBot {
  // policy: overrides for this bot (training); otherwise the trained values for the weapon.
  constructor(self, level = 2, policy = null) {
    this.self = self;
    this.cfg = ARCADE_LEVELS[level] ?? ARCADE_LEVELS[2];
    this.kit = self.weapon.kit ?? {};
    this.P = { ...DEFAULT_POLICY, ...(policy ?? TRAINED[self.weaponKey] ?? {}) };
    const kitRange = this.kit.botRange ?? RANGE_BY_CATEGORY[self.weapon.category] ?? 2.5;
    this.melee = kitRange < 4;
    this.swings = !!this.kit.primary?.melee;
    // Melee reach grows with the weapon size (the arm doesn't), so about half of WEAPON_SCALE.
    const base = this.melee ? kitRange * (1 + (WEAPON_SCALE - 1) * 0.5) : kitRange;
    this.range = base * this.P.rangeMul;
    this.tick = Math.floor(Math.random() * this.cfg.think);
    this.out = { x: 0, y: 0, ax: self.facing, ay: 0, jump: false, down: false, primary: false, special: false };
    this.aimOffset = 0;
    this.aimGoal = 0;
    this.jumpCd = 0;
    this.climb = 0;
    this.seen = new WeakSet(); // projectiles already judged for a dodge
    this.past = []; // where the foe has been lately (see `see`)
    this.link = null; // nav.js route link being followed to another platform
    this.strafeDir = 1;
    this.strafeT = 0;
    this.outT = 0; // stepping out after a swing / away from one
    this.crossT = 0; // slipping past a foe who has us against a ledge
    this.tipFar = 2; // how far the weapon's tip gets from the body centre
    this.fired = null; // last button pressed, to learn its shot
  }

  // Pathfinding (v17): on another platform than the foe, and unable to fight it from here (melee
  // always; ranged when out of range or a platform blocks the shot), take the first link of a
  // route there. Recomputed each decision while standing; kept while airborne.
  plan(engine, foe, dist, clear) {
    const me = this.self;
    if (!me.footing && this.link) return;
    const plats = navPlatforms(engine);
    const mine = platformUnder(plats, me.center, 3.5);
    const theirs = platformUnder(plats, foe.center);
    const stuck = this.melee || dist > this.range * 1.15 || !clear;
    this.link = mine && theirs && mine.i !== theirs.i && stuck ? route(plats, mine, theirs, engine.arena.gravity ?? 1) : null;
  }

  // Follow the current link: stick, and the ground / air jumps it asks for.
  follow() {
    const me = this.self;
    const o = this.out;
    const s = steer(this.link, me.center, me.parts.torsoLower.body.getLinearVelocity(), me.footing);
    o.x = s.x;
    if (this.jumpCd > 0) return;
    if (s.jump && me.footing) this.jump(0.3);
    else if (s.air && !me.footing && me.airJumps > 0) this.jump(0.3);
  }

  jump(cd = 0.4) { this.out.jump = true; this.jumpCd = cd; }

  ground(x, y, len = 9) {
    return this.self.rayGround(new Vec2(x, y), len);
  }

  // Closest point on a platform top the bot could land on; platforms back away from the foe
  // count as further, so a bot dropping across a gap keeps going instead of turning back.
  homeX(engine, p, foeX = p.x) {
    let best = null;
    for (const pl of navPlatforms(engine)) {
      const x = Math.max(pl.l + 1, Math.min(pl.r - 1, p.x));
      const away = Math.sign(x - p.x) === -Math.sign(foeX - p.x) && Math.abs(x - p.x) > 0.5;
      const up = pl.top + 0.6 - p.y; // out of jumps: anything above is out of reach
      const d = Math.abs(x - p.x) + Math.max(0, up) * (this.self.airJumps > 0 || this.self.ab.cd <= 0 ? 2 : 12) + (away && up < 0 ? 3 : 0);
      if (!best || d < best.d) best = { x, y: pl.top, d };
    }
    return best ?? { x: 0, y: 0 };
  }

  // Who to fight: the nearest, leaning toward the weakest.
  target(engine) {
    let best = null, bestD = Infinity;
    for (const f of engine.foesOf(this.self)) {
      const d = Vec2.distance(f.center, this.self.center) * (0.6 + 0.4 * Math.min(1, f.hp)) * (f.isClone ? 1.4 : 1) * (f === this.foe ? 0.85 : 1);
      if (d < bestD) { best = f; bestD = d; }
    }
    return best;
  }

  // The foe as the bot believes them to be now: { x, y, vx, vy }, from `react` seconds ago.
  see(foe) {
    if (this.foe !== foe) { this.foe = foe; this.past.length = 0; }
    const c = foe.center, v = foe.parts.torsoLower.body.getLinearVelocity();
    const h = this.past;
    h.push({ x: c.x, y: c.y, vx: v.x, vy: v.y, air: !foe.isGrounded() });
    const n = Math.round(this.cfg.react / DT);
    if (h.length > n + 1) h.shift();
    const q = h[0], t = (h.length - 1) * DT;
    // (teleports: don't chase a ghost for longer than the reaction time)
    return { x: q.x + q.vx * t, y: q.y + (q.air ? q.vy * t : 0), vx: q.vx, vy: q.air ? q.vy : 0, air: q.air };
  }

  // The speed and drop of the shot a button fires.
  shotOf(engine, id) {
    const key = `${this.self.weaponKey}/${id}`;
    const known = SHOTS.get(key);
    if (known) return known;
    const pr = id === 'primary' ? this.kit.primary?.proj : null;
    if (pr?.speed) return { speed: pr.speed, gravity: pr.gravity ?? 0 };
    const lob = this.kit.botLob;
    if (lob && id === 'primary') return { speed: lob.speed, gravity: lob.g / (9.81 * 1.5) };
    return null;
  }

  learnShot(engine) {
    if (!this.fired) return;
    if ((this.fired.t -= DT) <= 0) { this.fired = null; return; }
    for (let i = engine.entities.length - 1; i >= 0; i--) {
      const e = engine.entities[i];
      if (e.nid < this.fired.nid) break;
      if (e.owner !== this.self || !e.vel || !e.o || e.o.harmless || !(e.o.speed > 4)) continue;
      SHOTS.set(this.fired.key, { speed: e.o.speed, gravity: e.o.gravity ?? 0, homing: !!e.o.homing });
      this.fired = null;
      return;
    }
  }

  // Direction to fire so the shot meets the foe: where they'll be when it arrives, plus its drop.
  solve(engine, f, shot) {
    const p = this.self.center;
    const ox = p.x, oy = p.y + 0.35;
    const g = Math.abs(engine.world.getGravity().y) * BODY_GRAVITY_SCALE;
    let tx = f.x, ty = f.y + 0.35;
    if (!shot) return Math.atan2(ty - oy, tx - ox);
    const drop = g * shot.gravity;
    let a = Math.atan2(ty - oy, tx - ox);
    for (let i = 0; i < 3; i++) {
      const flat = Math.hypot(tx - ox, ty - oy) / shot.speed;
      const cos = Math.abs(Math.cos(a));
      const t = Math.min(0.9, drop && cos > 0.2 ? Math.abs(tx - ox) / (shot.speed * cos) : flat);
      const k = this.P.lead * t * (shot.homing ? 0.4 : 1);
      tx = f.x + f.vx * k;
      ty = f.y + 0.35 + (f.air ? f.vy * k - 0.5 * g * k * t : 0);
      ty = Math.max(ty, f.y - 3);
      const dx = tx - ox, dy = ty - oy, X = Math.abs(dx);
      if (!drop || X < 0.5) { a = Math.atan2(dy, dx); continue; }
      const s2 = shot.speed * shot.speed;
      const disc = s2 * s2 - drop * (drop * X * X + 2 * dy * s2);
      const up = disc < 0 ? Math.PI / 4 : Math.atan((s2 - Math.sqrt(disc)) / (drop * X));
      a = dx >= 0 ? up : Math.PI - up;
    }
    return a;
  }

  // An enemy projectile that will pass close to us within half a second (decided once per shot).
  incoming(engine) {
    const me = this.self;
    const c = me.center;
    for (const e of engine.entities) {
      if (!e.alive || !e.o || !e.vel || e.o.harmless || this.seen.has(e) || engine.allied(e.owner, me)) continue;
      const v = e.vel;
      const v2 = v.x * v.x + v.y * v.y;
      if (v2 < 16 || e.age < this.cfg.react) continue;
      const dx = c.x - e.pos.x, dy = c.y - e.pos.y;
      const t = (dx * v.x + dy * v.y) / v2;
      if (t <= 0 || t > 0.45) continue;
      this.seen.add(e);
      if (Math.hypot(dx - v.x * t, dy - v.y * t) < 1.8) return e;
    }
    return null;
  }

  // Which way to walk out of something nasty on the ground here (enemy zones, resting bombs), or 0.
  danger(engine, p) {
    for (const e of engine.entities) {
      if (!e.alive || !e.o || !e.owner || engine.allied(e.owner, this.self)) continue;
      const q = e.pos;
      if (!q) continue;
      const dx = p.x - q.x;
      if (e.contains) {
        if ((e.o.damage || e.o.status || e.o.onTouch) && e.delay !== undefined && e.contains(p, 0.6)) return Math.sign(dx) || 1;
      } else if (e.vel && (e.o.blast || e.o.onExpire) && Math.abs(dx) < 3 && Math.abs(p.y - q.y) < 3) {
        const v = e.vel;
        if (v.x * v.x + v.y * v.y < 16) return Math.sign(dx) || 1;
      }
    }
    return 0;
  }

  update(engine) {
    const me = this.self;
    const o = this.out;
    const P = this.P;
    o.jump = false; o.primary = false; o.special = false; o.y = 0;
    this.jumpCd -= DT;
    this.outT -= DT;
    this.crossT -= DT;
    this.strafeT -= DT;
    this.learnShot(engine);
    const foe = this.target(engine);
    if (!me.alive || !foe) { o.x = 0; return o; }
    const p = me.center;
    const f = this.see(foe);
    const dx = f.x - p.x, dy = f.y - p.y;
    const dist = Math.hypot(dx, dy);
    const side = Math.sign(dx) || 1;
    const vel = me.parts.torsoLower.body.getLinearVelocity();
    if (!me.act && !me.weaponIsHidden) this.tipFar += (Math.min(5, Vec2.distance(me.weaponTip, p)) - this.tipFar) * 0.1;

    // Aim: a hand that wanders a little around the solution (aimError).
    this.aimOffset += (this.aimGoal - this.aimOffset) * 0.12;
    const aimAt = (id) => {
      let a;
      if (id === 'primary' && this.swings) {
        // a swing: where they'll be when the blade comes down, from where we'll be
        const k = STRIKE;
        a = Math.atan2(dy + 0.3 + (f.vy - vel.y) * k * 0.6, dx + (f.vx - vel.x) * k);
      } else a = this.solve(engine, f, this.shotOf(engine, id));
      a += this.aimOffset + (side > 0 ? P.aimUp : -P.aimUp);
      o.ax = Math.cos(a); o.ay = Math.sin(a);
    };
    aimAt('primary');

    // Moves flown with the stick (Fireball, Flight...): at the foe, whatever is underneath.
    if (me.has('fly') || me.has('hover')) {
      const d = Math.max(0.5, dist);
      o.x = dx / d; o.y = dy / d;
      o.down = false;
      if (me.has('hover') && dist < 6 && Math.random() < this.cfg.attack * 0.2) o.primary = true;
      if (this.kit.botSpecial && me.ab.cd <= 0 && this.kit.botSpecial(me, dist) && Math.random() < this.cfg.special * 0.2) o.special = true;
      return o;
    }

    // Off stage (nothing underneath at all, not just a drop to a lower platform): head for the
    // nearest platform; jump while falling; use a recovery move.
    // (Not while crossing a gap on a route that is still on course.)
    const below = this.ground(p.x, p.y, 40);
    if (this.link && !me.footing && !onCourse(this.link, p, vel)) this.link = null;
    if (!below && !this.link) {
      const home = this.homeX(engine, p, f.x);
      o.x = Math.sign(home.x - p.x) || side;
      o.down = false;
      if (vel.y < -1 && this.jumpCd <= 0) this.jump(0.35);
      const rec = this.kit.botRecover;
      if (rec && vel.y < -3 && p.y < home.y + 2) {
        const to = new Vec2(home.x - p.x, home.y + 2 - p.y);
        const ra = Math.atan2(to.y, to.x) + (rec.away ? Math.PI : 0);
        o.ax = Math.cos(ra); o.ay = Math.sin(ra);
        if (rec.use === 'primary') o.primary = true;
        else if (me.ab.cd <= 0) o.special = true;
      } else if (dist < this.range) this.attack(engine, foe, f, dist, true, aimAt); // swat whoever is out here too
      return o;
    }

    // Energy shield: now and then, plant a shield against a ranged foe at a distance.
    if (this.shieldHold > 0) {
      this.shieldHold -= DT;
      o.down = this.shieldHold > 0 && !me.shield?.alive;
      if (o.down) { o.x = 0; return o; }
    }
    o.down = false;

    // Dodge: jump over a shot that is about to hit (one that comes down on us: walk out from under).
    if (P.dodge > 0 && this.jumpCd <= 0 && !this.link && (me.footing || (me.airJumps > 0 && this.ground(p.x, p.y, 8)))) {
      const shot = this.incoming(engine);
      if (shot && Math.random() < P.dodge * this.cfg.dodge) {
        if (shot.vel.y < -Math.abs(shot.vel.x)) { this.outT = 0.3; this.outDir = Math.sign(p.x - shot.pos.x) || -side; } else this.jump();
      }
    }
    // ...and back out of a swing that is already on its way, unless ours lands first.
    const swung = foe.attack;
    if (swung && swung !== this.swung) {
      this.swungT = (this.swungT ?? 0) + DT;
      if (this.swungT >= this.cfg.react) {
        this.swung = swung; this.swungT = 0;
        if (!me.attack && dist < 4.6 && dist > 2.2 && Math.random() < P.dodge * this.cfg.dodge) { this.outT = 0.22; this.outDir = -side; }
      }
    }

    // Following a route to another platform: arrived once standing on its target.
    if (this.link && me.footing && platformUnder(navPlatforms(engine), p, 3.5)?.i === this.link.to.i) this.link = null;
    if (this.link) this.follow();

    // Climbing: second jump near the top of the first.
    if (!this.link && this.climb > 0) {
      this.climb -= DT;
      if (vel.y < 1.5 && !me.footing && this.jumpCd <= 0) { this.jump(); this.climb = 0; }
    }

    if (this.tick-- > 0) return o;
    this.tick = this.cfg.think;
    if (Math.random() < this.cfg.think * 0.05) this.aimGoal = (Math.random() - 0.5) * 2 * this.cfg.aimError;
    const clear = !blocked(engine, p, foe.headPos);
    this.plan(engine, foe, dist, clear);
    if (this.link) {
      this.follow();
      // (no swinging or throwing in the middle of a climb over a drop)
      if (me.footing || !this.swings || this.ground(p.x, p.y, 10)) this.attack(engine, foe, f, dist, clear, aimAt);
      return o;
    }

    let x = this.spacing(engine, foe, f, dist, dx, dy, side);
    // Ledges: only step off toward a lower foe or a platform we can reach (level or below:
    // dropping down to cross the arena is fine). Held back at a ledge for long, go anyway if
    // there is any floor ahead to land on.
    const ahead = 1.6 + Math.max(0, vel.x * Math.sign(x)) * 0.12; // (room to brake)
    if (x !== 0 && !this.ground(p.x + Math.sign(x) * ahead, p.y, 12)) {
      const away = Math.sign(x) !== side;
      const across = !away && this.ground(p.x + Math.sign(x) * 5, p.y + 4, 18);
      if (away) x = 0; // never back off a ledge
      else if (dy < -2 && Math.abs(dx) < 8) { /* drop down toward the foe */ }
      else if (across && across.point.y < p.y - 3.5) { /* a lower platform ahead: walk off onto it */ }
      else if (across && me.footing && this.jumpCd <= 0) { this.jump(); this.climb = 0.6; }
      else if ((this.ledgeT = (this.ledgeT ?? 0) + this.cfg.think * DT) > 1.5 && this.ground(p.x + Math.sign(x) * 4, p.y + 4, 30)) {
        if (me.footing && this.jumpCd <= 0) { this.jump(); this.climb = 0.6; }
      } else x = 0;
      if (x === 0 && me.footing && Math.abs(vel.x) > 3 && !this.ground(p.x + Math.sign(vel.x) * ahead, p.y, 12)) x = -Math.sign(vel.x) * 0.6; // brake
    } else this.ledgeT = 0;
    if (dy > 2.4 && Math.abs(dx) < 7 && me.footing && this.jumpCd <= 0) { this.jump(); this.climb = 0.7; }
    if (P.jumpIn > 0 && dist < this.range + 2 && me.footing && this.jumpCd <= 0 && Math.random() < P.jumpIn * this.cfg.think * 0.5 * this.cfg.move) this.jump(0.6);
    o.x = x;

    const foeRange = foe.weapon.kit?.botRange ?? 2.5;
    if (engine.settings.EnergyShield !== false && foeRange >= 5 && dist > 5 && me.footing && !me.shield?.alive && !(me.shieldCd > 0)
      && Math.random() < this.cfg.think * 0.0025 * this.cfg.dodge * P.shield) { // ~once per 8 s at level 3
      this.shieldHold = 1.1;
    }

    this.attack(engine, foe, f, dist, clear, aimAt);
    return o;
  }

  // Where to walk (-1..1) on this platform.
  spacing(engine, foe, f, dist, dx, dy, side) {
    const { self: me, P } = this;
    const p = me.center;
    const bad = Math.random() < this.cfg.dodge ? this.danger(engine, p) : 0;
    if (bad) return bad;
    if (Math.abs(dx) < 1 && dy < -2) return side;
    if (this.crossT > 0) return this.crossDir;
    if (this.outT > 0) return this.outDir;
    const helpless = CONTROL_LOST.some((s) => foe.has(s));
    if (this.melee) {
      const close = this.swings ? this.reachNow() * 0.62 : this.range * 0.8;
      return dist > close || helpless ? side : 0;
    }
    if (dist > this.range + 0.4) return side;
    if (dist < this.range * P.backoff && !helpless) {
      // Back off; against a ledge, jump past them instead of being pushed out.
      if (this.ground(p.x - side * 2.6, p.y, 12)) return -side;
      if (dist < 4 && me.footing && this.jumpCd <= 0 && Math.random() < this.cfg.move) {
        this.jump(); this.climb = 0.5; this.crossT = 0.7; this.crossDir = side;
      }
      return this.crossT > 0 ? side : 0;
    }
    // In range: keep moving, so shots aimed at where we stood miss.
    if (this.strafeT <= 0) {
      this.strafeT = 0.2 + Math.random() * 0.6;
      this.strafeDir = Math.random() < P.strafe * this.cfg.move ? (Math.random() < 0.5 ? 1 : -1) : 0;
    }
    return this.strafeDir && this.ground(p.x + this.strafeDir * 2.4, p.y, 12) ? this.strafeDir : 0;
  }

  // How far from our centre to theirs a left-click attack lands: tip, their body, and the step in.
  reachNow() { return this.tipFar + 0.6 + (this.kit.primary?.poke ? 1.2 : 0.5); }

  // Press the buttons. aimAt(id) points at the foe for that button's shot.
  attack(engine, foe, f, dist, clear, aimAt) {
    const { self: me, out: o, P } = this;
    const helpless = CONTROL_LOST.some((s) => foe.has(s));
    if (UNTOUCHABLE.some((s) => foe.has(s)) && Math.random() < this.cfg.dodge) return; // wait it out
    const eager = (helpless ? 1.5 : 1);
    const inRange = this.kit.botSpecial ? this.kit.botSpecial(me, dist) : dist < this.range * P.spDist + 1;
    if (me.ab.cd <= 0 && inRange && Math.random() < Math.min(1, this.cfg.special * P.pSp * eager * 0.5)) {
      const s = this.kit.choose ? null : this.kit.specials?.[me.ab.next % this.kit.specials.length];
      const id = s?.id ?? 'special';
      aimAt(id);
      o.special = true;
      this.fired = { key: `${me.weaponKey}/${id}`, nid: engine.nextId, t: 0.5 };
      return;
    }
    if (me.ab.pcd > 0 || Math.random() >= Math.min(1, this.cfg.attack * P.pAtk * eager)) return;
    if (this.swings) {
      // will the blade meet them when it comes down?
      const v = me.parts.torsoLower.body.getLinearVelocity();
      const d = Math.hypot(f.x - me.center.x + (f.vx - v.x) * STRIKE, f.y - me.center.y + (f.vy - v.y) * STRIKE * 0.6);
      if (Math.min(d, dist) > this.reachNow() * P.reach) return;
      aimAt('primary');
      o.primary = true;
      // Slower weapons step out while they recover, unless this one likes to stay in.
      const wait = this.kit.primary.cooldown ?? 0.4;
      if (!helpless && this.melee && Math.random() > P.press) { this.outT = Math.min(0.35, wait * 0.7); this.outDir = -Math.sign(f.x - me.center.x) || 1; }
      return;
    }
    if (dist > this.range * 1.6 * P.reach + 1 || (!clear && !this.shotOf(engine, 'primary')?.gravity)) return;
    aimAt('primary');
    o.primary = true;
    this.fired = { key: `${me.weaponKey}/primary`, nid: engine.nextId, t: 0.3 };
  }
}
