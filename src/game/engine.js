import { Box, Vec2, World } from 'planck';
import { abilityRatio, initAbilities, readyAbility, updateAbilities } from './abilities.js';
import { ArcadeBot, BotAi } from './ai.js';
import { ARENAS, ARENA_KEYS } from './arenas.js';
import {
  DEFAULT_SETTINGS, FIXED_DT, GRAVITY_Y, KNOCKBACK_SCALE, MIN_HIT_SPEED, PARTY,
  POSITION_ITERATIONS, RECOLLISION_STEPS, VELOCITY_ITERATIONS,
} from './constants.js';
import { Stickman } from './stickman.js';
import { WEAPONS, WEAPON_KEYS } from './weapons/index.js';

const randomOf = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Blue / red mirror CollisionWeapon.BlueContact / RedContact; green and yellow extend it to 4 players.
export const COLORS = ['#2fb4ff', '#ff3d5a', '#3ddc6a', '#ffc23c'];
export const TEAM_NAMES = ['Blue', 'Red', 'Green', 'Yellow'];
export const MAX_PLAYERS = 4;

// Local modes as rosters: 'bot' (you vs CPU, plus optional extra CPUs), 'pvp' (two players on one
// keyboard), 'cpu' (CPU vs CPU).
export function rosterFor({ mode = 'bot', weapons = [], botLevel = 2, randomWeapons = [], extraBots = [] }) {
  const human = (i, name) => ({ name, weapon: weapons[i], random: !!randomWeapons[i] });
  const bot = (i, name) => ({ name, weapon: weapons[i], random: !!randomWeapons[i], bot: true, level: botLevel });
  const base = mode === 'pvp' ? [human(0, 'P1'), human(1, 'P2')]
    : mode === 'cpu' ? [bot(0, 'CPU 1'), bot(1, 'CPU 2')]
      : [human(0, 'You'), bot(1, 'CPU')];
  return [...base, ...extraBots.map((b, i) => ({ name: `CPU ${i + 2}`, bot: true, level: botLevel, ...b }))].slice(0, MAX_PLAYERS);
}

export class Engine {
  // roster: [{ name, weapon, random, bot, level }]; controlMode 'arcade' (party rules) | 'classic'.
  constructor({
    settings, roster, mode, botLevel, weapons, randomWeapons, extraBots, arena, randomArena = false,
    controlMode = 'arcade', onEvent, record = false,
  }) {
    this.roster = (roster ?? rosterFor({ mode, weapons, botLevel, randomWeapons, extraBots }))
      .map((r, i) => ({ ...r, name: r.name || TEAM_NAMES[i] }));
    this.arena = ARENAS[arena] ?? ARENAS.dojo;
    this.randomArena = randomArena;
    this.controlMode = controlMode;
    this.party = controlMode === 'arcade';
    this.time = 0;
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    this.onEvent = onEvent ?? (() => {});
    this.record = record; // server: keep a log of visual effects to replicate on clients
    this.fxLog = [];
    this.score = this.roster.map(() => 0);
    this.particles = [];
    this.effects = [];
    this.shake = 0;
    this.stepCount = 0;
    this.stopSteps = 0;
    this.nextId = 1;
    this.camera = { x: 0, y: 4, zoom: 38 };
    this.newRound();
  }

  newRound() {
    if (this.randomArena && this.players) this.arena = ARENAS[randomOf(ARENA_KEYS)];
    for (const r of this.roster) if (r.random || !WEAPONS[r.weapon]) r.weapon = randomOf(WEAPON_KEYS);
    this.world = new World({ gravity: new Vec2(0, this.settings.Gravity ? GRAVITY_Y : 0) });
    this.entities = [];
    for (const p of this.arena.platforms) {
      const b = this.world.createBody({ type: 'static', position: new Vec2(p.x, p.y) });
      b.createFixture({ shape: new Box(p.hw, p.hh), friction: 0.9, userData: { kind: 'ground' } });
    }
    const spawns = this.arena.spawnPoints;
    this.players = this.roster.map((r, id) => {
      const s = spawns[id % spawns.length];
      return new Stickman(this.world, {
        id, name: r.name, x: s.x, groundY: s.y, color: COLORS[id], weaponKey: r.weapon, isBot: !!r.bot,
        facing: s.x <= 0 ? 1 : -1,
      });
    });
    for (const p of this.players) {
      initAbilities(p, this.party);
      p.charge = 0;
      // Party rules: no crowd control lasts long enough to be miserable.
      if (this.party) p.statusCap = { stun: 1.2, bind: 1.5, freeze: 1.2, trip: 1, slow: 3 };
    }
    this.bots = this.players.map((p, i) => (this.roster[i].bot ? this.makeBot(p, this.roster[i].level) : null));
    this.hitCooldowns = new Map();
    this.pendingHits = [];
    this.deferred = []; // ability hooks raised inside contact callbacks (world is locked there)
    this.roundOver = 0;
    this.stopSteps = 0;
    this.readyTime = 1.6; // GameBegin.ready / go: players hold still until "GO!"
    this.world.on('begin-contact', (c) => this.onContact(c, true));
    this.world.on('pre-solve', (c) => this.onContact(c, false));
    this.world.on('end-contact', (c) => this.onContactEnd(c));
    this.onEvent({ type: 'round', score: [...this.score], arena: this.arena.key, arenaName: this.arena.name, players: this.playerInfo() });
  }

  makeBot(p, level) {
    return this.controlMode === 'classic' ? new BotAi(p, level) : new ArcadeBot(p, level);
  }

  // Hand a slot to a bot (or back to a human), e.g. when an online player disconnects.
  setBot(i, on, level = 2) {
    this.roster[i].bot = on;
    this.roster[i].level = level;
    const p = this.players[i];
    p.isBot = on;
    this.bots[i] = on ? this.makeBot(p, level) : null;
  }

  playerInfo() {
    return this.players.map((p, i) => ({
      id: i, name: p.name, color: p.color, weapon: p.weapon.name, weaponKey: p.weaponKey, bot: !!this.roster[i].bot,
    }));
  }

  addEntity(e) {
    e.nid = this.nextId++;
    this.entities.push(e);
  }

  // Nearest living opponent (to `from`, default the user). Falls back to any opponent.
  foeOf(user, from = user.center) {
    let best = null, bestD = Infinity;
    for (const p of this.players) {
      if (p === user || !p.alive) continue;
      const d = Vec2.distance(p.center, from);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best ?? this.players.find((p) => p !== user);
  }

  foesOf(user) { return this.players.filter((p) => p !== user && p.alive); }

  // ---- Contacts ------------------------------------------------------------------------------
  onContact(contact, begin) {
    const fa = contact.getFixtureA();
    const fb = contact.getFixtureB();
    const a = fa.getUserData();
    const b = fb.getUserData();
    if (!a || !b) return;
    const point = () => contact.getWorldManifold(null)?.points?.[0];
    if (begin) {
      if (a.kind === 'proj') a.proj.contactBegin(b, fb, point());
      if (b.kind === 'proj') b.proj.contactBegin(a, fa, point());
    }
    for (const [w, v, fw, fv] of [[a, b, fa, fb], [b, a, fb, fa]]) {
      if (w.kind !== 'weapon' || w.owner === v.owner || w.owner.weaponIsHidden) continue;
      this.meleeContact(w, v, fw, fv, point);
    }
  }

  onContactEnd(contact) {
    const a = contact.getFixtureA().getUserData();
    const b = contact.getFixtureB().getUserData();
    if (a?.kind === 'proj') a.proj.contactEnd(b);
    if (b?.kind === 'proj') b.proj.contactEnd(a);
  }

  meleeContact(w, v, fw, fv, pointFn) {
    const user = w.owner;
    const cdKey = (x) => `${user.id}:${fw.getBody().getUserData()?.part}:${x}`;
    const ready = (key, steps = RECOLLISION_STEPS) => {
      if ((this.hitCooldowns.get(key) ?? -1) > this.stepCount) return false;
      this.hitCooldowns.set(key, this.stepCount + steps);
      return true;
    };
    if (v.kind === 'part' || v.kind === 'weapon') {
      const target = v.owner;
      if (!target || (v.kind === 'weapon' && target.weaponIsHidden)) return;
      // Ability hooks: Lollipop grab / parry, Rapier parry stance.
      if (user.has('sticky')) {
        const hook = user.statusData.sticky;
        this.deferred.push(() => (v.kind === 'part' ? hook?.onGrab?.(target) : hook?.onParry?.()));
      }
      if (v.kind === 'weapon' && target.has('parry')) {
        const hook = target.statusData.parry;
        const at = Vec2.clone(pointFn() ?? fv.getBody().getPosition());
        this.deferred.push(() => hook?.onParry?.(at));
        return;
      }
      if (!w.hit) return;
      const key = cdKey(`${target.id}:${v.kind}`);
      if ((this.hitCooldowns.get(key) ?? -1) > this.stepCount) return;
      const point = pointFn() ?? fv.getBody().getPosition();
      const wv = fw.getBody().getLinearVelocityFromWorldPoint(point);
      const rel = Vec2.sub(wv, fv.getBody().getLinearVelocityFromWorldPoint(point));
      // The weapon itself must be swinging: walking into a resting blade does not count.
      const boosted = user.has('dash') || user.has('spin') || user.has('car') || user.has('swing') || user.has('strike');
      const minSpeed = boosted ? MIN_HIT_SPEED * 0.5 : MIN_HIT_SPEED;
      if (rel.length() < minSpeed || wv.length() < minSpeed) return;
      this.hitCooldowns.set(key, this.stepCount + RECOLLISION_STEPS);
      this.pendingHits.push({ w, v, wBody: fw.getBody(), vBody: fv.getBody(), point: Vec2.clone(point), rel });
    } else if (v.barrier && v.barrier.owner !== user) {
      if (ready(cdKey(`b${v.barrier.age}`), 20)) v.barrier.hurt(1);
    } else if (v.kind === 'summon' && v.summon.owner !== user) {
      if (ready(cdKey(`s${v.summon.age}`), 20)) v.summon.hurt(1);
    }
  }

  resolveHits() {
    for (const h of this.pendingHits) {
      const { hit } = h.w;
      const dir = Vec2.clone(h.rel);
      const speed = dir.length();
      dir.normalize();
      if (h.v.kind === 'weapon') {
        // Weapon clash: chocpowerWeapon pushes both weapons apart, no damage.
        const imp = Vec2.mul(dir, hit.push.weapon * KNOCKBACK_SCALE * 3);
        h.vBody.applyLinearImpulse(imp, h.point, true);
        h.wBody.applyLinearImpulse(Vec2.neg(imp), h.point, true);
        this.spark(h.point, '#ffe680', 6);
        continue;
      }
      // Party rules: faster swings hit harder.
      const k = this.party ? clamp(speed / PARTY.meleeRefSpeed, PARTY.meleeMinMul, PARTY.meleeMaxMul) : 1;
      const push = (hit.push[h.v.zone] ?? hit.push.member) * k;
      const attacker = h.w.owner;
      const target = h.v.owner;
      this.damage(target, hit.damage * k, { attacker, point: h.point, dir, push, body: h.vBody, zone: h.v.zone });
      if (attacker.has('bash') && target.alive) target.addStatus('stun', 0.6);
    }
    this.pendingHits.length = 0;
  }

  // Central damage: invulnerability, size/dash multipliers, settings, knockback, stun, effects.
  damage(target, amount, { attacker, point, dir, push = 0, body, zone } = {}) {
    if (!target?.alive) return;
    const p = point ?? target.center;
    if (target.has('invuln')) { this.spark(p, '#ffffff', 4); return; }
    const d = dir ? Vec2.clone(dir) : Vec2.sub(target.center, attacker?.center ?? p);
    if (d.length() > 1e-6) d.normalize();
    if (push) {
      const b = body ?? target.parts.torsoLower.body;
      b.applyLinearImpulse(Vec2.mul(Vec2.add(d, new Vec2(0, 0.35)), push * KNOCKBACK_SCALE), b.getWorldCenter(), true);
      if (this.party) {
        // Smash-style launch: the whole fighter flies, further the lower their health.
        const growth = 1 + (1 - target.hp) * PARTY.knockbackGrowth;
        const launch = Vec2.add(d, new Vec2(0, 0.45));
        launch.normalize();
        target.addVelocity(Vec2.mul(launch, push * 0.05 * growth * (target.weapon.kit?.kbTaken ?? 1)));
      }
    }
    if (amount > 0) {
      const mul = this.settings.DamageMultiplier * target.damageTakenMul * (attacker?.damageDealtMul ?? 1);
      const dealt = amount * mul;
      target.hp = this.settings.InstantKO ? 0 : Math.max(0, target.hp - dealt);
      if (zone) target.addStatus('stun', zone === 'head' ? 0.36 : 0.12); // S_PlayerStun
      this.spark(p, target.color, 8 + Math.round(push / 10));
      this.shake = Math.min(0.6, this.shake + (push + amount * 400) / 400);
      if (this.party) {
        this.addEffect({ kind: 'num', x: p.x, y: p.y + 0.6, text: String(Math.max(1, Math.round(dealt * 100))), color: attacker?.color ?? '#ffffff', big: dealt >= PARTY.hitStopDamage, life: 0.8, max: 0.8 });
        if (dealt >= PARTY.hitStopDamage) this.hitStop(3);
      }
      if (target.hp <= 0) {
        target.kill();
        this.hitStop(6);
        this.onEvent({ type: 'elim', player: target.id, by: attacker?.id ?? null });
      }
      this.onEvent({ type: 'hit', hp: this.players.map((q) => q.hp) });
    }
  }

  // ---- Visual effects ------------------------------------------------------------------------
  spark(p, color, n) {
    if (this.record) this.fxLog.push({ kind: 'spark', x: p.x, y: p.y, color, n });
    spawnSparks(this.particles, p.x, p.y, color, n);
  }

  addEffect(fx) {
    if (this.record) this.fxLog.push(fx.kind === 'slash' ? { ...fx, a: { x: fx.a.x, y: fx.a.y }, b: { x: fx.b.x, y: fx.b.y } } : fx);
    this.effects.push(fx);
  }

  blast(p, r, color) {
    this.addEffect({ kind: 'blast', x: p.x, y: p.y, r, color, life: 0.35, max: 0.35 });
    this.shake = Math.min(0.6, this.shake + r * 0.06);
  }

  slash(a, b, color) {
    this.addEffect({ kind: 'slash', a: Vec2.clone(a), b: Vec2.clone(b), color, life: 0.25, max: 0.25 });
  }

  flash(color) {
    this.addEffect({ kind: 'flash', color, life: 0.4, max: 0.4 });
  }

  // Party rules: freeze the simulation for a few steps on big hits so they land with weight.
  hitStop(steps) {
    if (this.party) this.stopSteps = Math.max(this.stopSteps, steps);
  }

  // ---- Step ----------------------------------------------------------------------------------
  // inputs[i]: { x, y, ax, ay, jump, down, primary, special, ability, autoAim } for human slots.
  step(inputs = []) {
    this.stepCount++;
    this.time += FIXED_DT;
    const ins = this.players.map((p, i) => this.inputFor(p, i, inputs[i]));
    if (this.stopSteps > 0) {
      this.stopSteps--;
      this.players.forEach((p, i) => p.noteInput(ins[i]));
      this.updateVisuals();
      return;
    }
    if (this.readyTime > 0) {
      this.readyTime -= FIXED_DT;
      for (const i of ins) Object.assign(i, { x: 0, y: 0, jump: false, ability: false, primary: false, special: false });
      if (this.readyTime <= 0) this.onEvent({ type: 'go' });
    }

    this.players.forEach((p, i) => {
      const res = p.control(ins[i], this.settings, FIXED_DT, p.weapon.passive, this.controlMode);
      if (!p.alive) return;
      const foe = this.foeOf(p);
      const ctx = { engine: this, user: p, foe, dir: Vec2.clone(p.aim), tip: p.weaponTip, color: p.color, grounded: res.grounded };
      p.readyColor = readyAbility(p, ctx)?.color ?? null;
      updateAbilities(p, FIXED_DT, res, ctx, (ability) => this.onEvent({
        type: 'ability', player: p.id, name: p.name, color: p.color, weapon: p.weapon.name, weaponKey: p.weaponKey, category: p.weapon.category, ability,
      }));
      p.charge = abilityRatio(p);
    });

    this.world.step(FIXED_DT, VELOCITY_ITERATIONS, POSITION_ITERATIONS);
    this.resolveHits();
    for (const fn of this.deferred.splice(0)) fn();

    for (const e of this.entities) if (e.alive) e.update(FIXED_DT);
    if (this.entities.some((e) => !e.alive)) {
      for (const e of this.entities) if (!e.alive) e.destroy();
      this.entities = this.entities.filter((e) => e.alive);
    }

    for (const p of this.players) {
      if (p.alive && p.center.y < this.arena.deathY) {
        p.kill(); // Mortelle Zone (water / lava)
        this.spark(p.center, this.arena.theme === 'lava' ? '#ff8a1a' : '#9ff3ee', 24);
        this.onEvent({ type: 'elim', player: p.id, by: null, ringOut: true });
        this.onEvent({ type: 'hit', hp: this.players.map((q) => q.hp) });
      }
    }

    this.updateVisuals();

    const alive = this.players.filter((p) => p.alive);
    if (alive.length < 2 && !this.roundOver) {
      this.roundOver = 75; // ~1.5 s slow ragdoll before reset (StickmanManag POLISH_TIME_*)
      if (alive.length === 1) this.score[alive[0].id]++;
      const winner = this.score.findIndex((s) => s >= this.settings.winScore);
      this.onEvent({ type: 'ko', score: [...this.score], winner: alive[0]?.id ?? null, matchWinner: winner >= 0 ? winner : null });
    }
    if (this.roundOver && --this.roundOver === 0) {
      if (this.score.some((s) => s >= this.settings.winScore)) this.score = this.score.map(() => 0);
      this.newRound();
    }
  }

  inputFor(p, i, raw) {
    const bot = this.bots[i];
    const base = { x: 0, y: 0, jump: false, down: false, ability: false, primary: false, special: false };
    const input = { ...base, ...(bot ? (bot instanceof ArcadeBot ? bot.update(this) : bot.update(this.foeOf(p))) : raw ?? {}) };
    const foe = this.foeOf(p);
    if (!foe) return input;
    const toFoe = Vec2.sub(foe.headPos, p.center);
    toFoe.normalize();
    if (this.controlMode === 'classic' && !bot) {
      // Classic abilities fire toward the opponent's head.
      input.ax = toFoe.x; input.ay = toFoe.y;
    } else if (input.autoAim) {
      // Keyboard-only players: aim at the nearest foe, tilted up / down by the stick.
      const a = Math.atan2(toFoe.y, toFoe.x) + (toFoe.x >= 0 ? 1 : -1) * (input.y ?? 0) * 1.1;
      input.ax = Math.cos(a); input.ay = Math.sin(a);
    }
    return input;
  }

  updateVisuals() {
    for (const pt of this.particles) {
      pt.x += pt.vx * FIXED_DT; pt.y += pt.vy * FIXED_DT; pt.vy -= 12 * FIXED_DT; pt.life -= FIXED_DT;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    for (const fx of this.effects) fx.life -= FIXED_DT;
    this.effects = this.effects.filter((fx) => fx.life > 0);
    this.shake *= 0.9;
    followCamera(this.camera, this.players, this.arena);
  }
}

export function spawnSparks(list, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 2 + Math.random() * 7;
    list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.3, color });
  }
}

// Frames every living fighter (everyone, if the round is over).
export function followCamera(cam, players, arena) {
  const live = players.filter((p) => p.alive);
  const pts = (live.length ? live : players).map((p) => p.center);
  if (!pts.length) return;
  const minX = Math.min(...pts.map((p) => p.x)), maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y)), maxY = Math.max(...pts.map((p) => p.y));
  const tx = (minX + maxX) / 2;
  const ty = Math.max(arena.deathY + 6, (minY + maxY) / 2 + 1.5);
  const span = Math.max(maxX - minX + 12, (maxY - minY + 10) * 1.6, arena.minSpan);
  cam.x += (tx - cam.x) * 0.08;
  cam.y += (ty - cam.y) * 0.08;
  cam.span = cam.span ? cam.span + (span - cam.span) * 0.05 : span;
}
