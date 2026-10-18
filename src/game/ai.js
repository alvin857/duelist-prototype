import { Vec2 } from 'planck';
import { TRAINED } from './botPolicy.js';
import { CHAR_SCALE, WEAPON_SCALE } from './constants.js';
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
// Bot for the responsive control mode: aims continuously at the nearest foe (weaving the aim when
// close so melee weapons swing), keeps its weapon's preferred range, avoids walking off ledges,
// climbs with jump + air jump, recovers toward the nearest platform and uses primary / special.
// How it fights with each weapon comes from a policy (POLICY_SPACE below): defaults reproduce the
// hand-tuned bot, and tools/train-bots.mjs searches better values per weapon by self-play and
// writes them to botPolicy.js. Levels then add reaction time, aim error and hesitation on top.
const ARCADE_LEVELS = {
  1: { think: 12, aimError: 0.45, attack: 0.35, special: 0.15, weave: 0.6, react: 0.25 },
  2: { think: 7, aimError: 0.22, attack: 0.7, special: 0.3, weave: 0.85, react: 0.6 },
  3: { think: 3, aimError: 0.08, attack: 0.95, special: 0.5, weave: 1, react: 1 },
};
const RANGE_BY_CATEGORY = { melee: 2.3, ranged: 7 };
const G = 9.81 * 1.5;

// Policy parameters: [default, min, max].
export const POLICY_SPACE = {
  rangeMul: [1, 0.5, 1.8], // preferred fighting distance × the kit's botRange
  backoff: [0.55, 0.15, 0.9], // ranged: retreat when closer than range × backoff
  reach: [1, 0.3, 2], // how far past the preferred range the primary is still used
  pAtk: [1, 0.4, 1.6], // primary eagerness (× level attack rate)
  spDist: [1.8, 0.6, 3.5], // specials when closer than range × spDist + 1
  pSp: [1, 0.3, 2.5], // special eagerness (× level special rate)
  weave: [1, 0, 2], // aim weave amplitude up close (swings melee weapons)
  strafe: [0.3, 0, 1], // melee: chance to keep pressing in while already in range
  jumpIn: [0, 0, 0.6], // melee: chance per decision to jump at a close foe
  dodge: [0, 0, 1], // chance to jump over an incoming projectile
  lead: [0, 0, 1.4], // ranged: aim ahead of a moving foe
  aimUp: [0, -0.35, 0.35], // extra upward aim (radians)
  shield: [1, 0, 3], // energy-shield use against ranged foes
};
export const DEFAULT_POLICY = Object.fromEntries(Object.entries(POLICY_SPACE).map(([k, [d]]) => [k, d]));

export class ArcadeBot {
  // policy: overrides for this bot (training); otherwise the trained values for the weapon.
  constructor(self, level = 2, policy = null) {
    this.self = self;
    this.cfg = ARCADE_LEVELS[level] ?? ARCADE_LEVELS[2];
    this.kit = self.weapon.kit ?? {};
    this.P = { ...DEFAULT_POLICY, ...(policy ?? TRAINED[self.weaponKey] ?? {}) };
    const kitRange = this.kit.botRange ?? RANGE_BY_CATEGORY[self.weapon.category] ?? 2.5;
    this.melee = kitRange < 4;
    // Melee reach grows with the weapon size (the arm doesn't), so about half of WEAPON_SCALE.
    const base = this.melee ? kitRange * (1 + (WEAPON_SCALE - 1) * 0.5) : kitRange;
    this.range = base * this.P.rangeMul;
    this.tick = Math.floor(Math.random() * this.cfg.think);
    this.out = { x: 0, y: 0, ax: self.facing, ay: 0, jump: false, down: false, primary: false, special: false };
    this.aimOffset = 0;
    this.jumpCd = 0;
    this.climb = 0;
    this.t = Math.random() * 10;
    this.seen = new WeakSet(); // projectiles already judged for a dodge
    this.link = null; // nav.js route link being followed to another platform
  }

  // Pathfinding (v17): on another platform than the foe, and unable to fight it from here (melee
  // always; ranged when out of range or a platform blocks the shot), take the first link of a
  // route there. Recomputed each decision while standing; kept while airborne.
  plan(engine, foe, dist) {
    const me = this.self;
    if (!me.footing && this.link) return;
    const plats = navPlatforms(engine);
    const mine = platformUnder(plats, me.center, 3.5);
    const theirs = platformUnder(plats, foe.center);
    const stuck = this.melee || dist > this.range * 1.15 || blocked(engine, me.center, foe.headPos);
    this.link = mine && theirs && mine.i !== theirs.i && stuck ? route(plats, mine, theirs, engine.arena.gravity ?? 1) : null;
  }

  // Follow the current link: stick, and the ground / air jumps it asks for.
  follow() {
    const me = this.self;
    const o = this.out;
    const s = steer(this.link, me.center, me.parts.torsoLower.body.getLinearVelocity(), me.footing);
    o.x = s.x;
    if (this.jumpCd > 0) return;
    if (s.jump && me.footing) { o.jump = true; this.jumpCd = 0.3; }
    else if (s.air && !me.footing && me.airJumps > 0) { o.jump = true; this.jumpCd = 0.3; }
  }

  ground(x, y, len = 9) {
    return this.self.rayGround(new Vec2(x, y), len);
  }

  // Closest point on a platform top the bot could land on; platforms back away from the foe
  // count as further, so a bot dropping across a gap keeps going instead of turning back.
  homeX(engine, p, foeX = p.x) {
    let best = null;
    for (const pl of engine.arena.platforms) {
      const x = Math.max(pl.x - pl.hw + 1, Math.min(pl.x + pl.hw - 1, p.x));
      const away = Math.sign(x - p.x) === -Math.sign(foeX - p.x) && Math.abs(x - p.x) > 0.5;
      const d = Math.abs(x - p.x) + Math.max(0, pl.y + pl.hh - p.y) * 2 + (away ? 3 : 0);
      if (!best || d < best.d) best = { x, y: pl.y + pl.hh, d };
    }
    return best ?? { x: 0, y: 0 };
  }

  // An enemy projectile that will pass close to us within half a second (decided once per shot).
  incoming(engine) {
    const me = this.self;
    const c = me.center;
    for (const e of engine.entities) {
      if (!e.alive || !e.o || !e.vel || e.owner === me || this.seen.has(e)) continue;
      const v = e.vel;
      const v2 = v.x * v.x + v.y * v.y;
      if (v2 < 16) continue;
      const dx = c.x - e.pos.x, dy = c.y - e.pos.y;
      const t = (dx * v.x + dy * v.y) / v2;
      if (t <= 0 || t > 0.5) continue;
      this.seen.add(e);
      if (Math.hypot(dx - v.x * t, dy - v.y * t) < 1.8) return e;
    }
    return null;
  }

  update(engine) {
    const me = this.self;
    const o = this.out;
    const P = this.P;
    o.jump = false; o.primary = false; o.special = false;
    this.t += 0.02;
    this.jumpCd -= 0.02;
    const foe = engine.foeOf(me);
    if (!me.alive || !foe?.alive) { o.x = 0; return o; }
    const p = me.center;
    const t = foe.center;
    const dx = t.x - p.x, dy = t.y - p.y;
    const dist = Math.hypot(dx, dy);
    const side = Math.sign(dx) || 1;
    const vel = me.parts.torsoLower.body.getLinearVelocity();

    // Aim: at the head (ahead of it when leading), with lob / arc compensation for gravity
    // weapons and a weave up close.
    let h = foe.headPos;
    if (P.lead > 0 && !this.melee) {
      const fv = foe.parts.torsoLower.body.getLinearVelocity();
      const k = P.lead * Math.min(0.6, dist / 22);
      h = new Vec2(h.x + fv.x * k, h.y + fv.y * k * 0.5);
    }
    let a = Math.atan2(h.y - p.y, h.x - p.x) + this.aimOffset + (side > 0 ? P.aimUp : -P.aimUp);
    const lob = this.kit.botLob;
    if (lob) {
      const k = Math.min(1, (Math.abs(h.x - p.x) * lob.g) / (lob.speed * lob.speed));
      const up = 0.5 * Math.asin(k);
      a = side > 0 ? Math.max(a, up) : Math.min(a, Math.PI - up);
    }
    if (this.melee && dist < this.range + 1.8) a += Math.sin(this.t * 10) * this.cfg.weave * P.weave;
    o.ax = Math.cos(a); o.ay = Math.sin(a);

    // Off stage (nothing underneath at all, not just a drop to a lower platform): head for the
    // nearest platform; jump while falling; use a recovery move.
    // (Not while crossing a gap on a route that is still on course.)
    const below = this.ground(p.x, p.y, 40);
    if (this.link && !me.footing && !onCourse(this.link, p, vel)) this.link = null;
    if (!below && !this.link) {
      const home = this.homeX(engine, p, t.x);
      o.x = Math.sign(home.x - p.x) || side;
      if (vel.y < -1 && this.jumpCd <= 0) { o.jump = true; this.jumpCd = 0.35; }
      const rec = this.kit.botRecover;
      if (rec && vel.y < -3 && p.y < home.y + 2) {
        const to = new Vec2(home.x - p.x, home.y + 2 - p.y);
        const ra = Math.atan2(to.y, to.x) + (rec.away ? Math.PI : 0);
        o.ax = Math.cos(ra); o.ay = Math.sin(ra);
        if (rec.use === 'primary') o.primary = true;
        else if (me.ab.cd <= 0) o.special = true;
      }
      return o;
    }

    // Energy shield: now and then, plant a shield against a ranged foe at a distance.
    if (this.shieldHold > 0) {
      this.shieldHold -= 0.02;
      o.down = this.shieldHold > 0 && !me.shield?.alive;
      if (o.down) { o.x = 0; return o; }
    }
    o.down = false;

    // Dodge: hop over a shot that is about to hit.
    if (P.dodge > 0 && me.footing && this.jumpCd <= 0) {
      const shot = this.incoming(engine);
      if (shot && Math.random() < P.dodge * this.cfg.react) { o.jump = true; this.jumpCd = 0.4; }
    }

    // Following a route to another platform: arrived once standing on its target.
    if (this.link && me.footing && platformUnder(navPlatforms(engine), p, 3.5)?.i === this.link.to.i) this.link = null;
    if (this.link) this.follow();

    // Climbing: second jump near the top of the first.
    if (!this.link && this.climb > 0) {
      this.climb -= 0.02;
      if (vel.y < 1.5 && !me.footing && this.jumpCd <= 0) { o.jump = true; this.climb = 0; this.jumpCd = 0.4; }
    }

    if (this.tick-- > 0) return o;
    this.tick = this.cfg.think;
    this.aimOffset = (Math.random() - 0.5) * 2 * this.cfg.aimError;
    this.plan(engine, foe, dist);
    if (this.link) {
      this.follow();
      this.attack(engine, foe, dist);
      return o;
    }

    // Spacing.
    let x = 0;
    if (dist > this.range + 0.4) x = side;
    else if (!this.melee && dist < this.range * P.backoff) x = -side;
    else if (this.melee && Math.random() < P.strafe) x = side * 0.5;
    if (Math.abs(dx) < 1 && dy < -2) x = side || 1;
    // Ledges: only step off toward a lower foe or a platform we can reach (level or below:
    // dropping down to cross the arena is fine). Held back at a ledge for long, go anyway if
    // there is any floor ahead to land on.
    if (x !== 0 && !this.ground(p.x + Math.sign(x) * 1.6, p.y, 12)) {
      const across = this.ground(p.x + Math.sign(x) * 5, p.y + 4, 18);
      if (dy < -2 && Math.abs(dx) < 8) { /* drop down toward the foe */ }
      else if (across && across.point.y < p.y - 3.5) { /* a lower platform ahead: walk off onto it */ }
      else if (across && me.footing && this.jumpCd <= 0) { o.jump = true; this.climb = 0.6; this.jumpCd = 0.4; }
      else if ((this.ledgeT = (this.ledgeT ?? 0) + this.cfg.think * 0.02) > 1.5 && this.ground(p.x + Math.sign(x) * 4, p.y + 4, 30)) {
        if (me.footing && this.jumpCd <= 0) { o.jump = true; this.climb = 0.6; this.jumpCd = 0.4; }
      } else x = 0;
    } else this.ledgeT = 0;
    if (dy > 2.4 && Math.abs(dx) < 7 && me.footing && this.jumpCd <= 0) { o.jump = true; this.climb = 0.7; this.jumpCd = 0.4; }
    if (this.melee && P.jumpIn > 0 && dist < this.range + 1.5 && me.footing && this.jumpCd <= 0 && Math.random() < P.jumpIn) {
      o.jump = true; this.jumpCd = 0.6;
    }
    o.x = x;

    const foeRange = foe.weapon.kit?.botRange ?? 2.5;
    if (engine.settings.EnergyShield !== false && foeRange >= 5 && dist > 5 && me.footing && !me.shield?.alive && !(me.shieldCd > 0)
      && Math.random() < this.cfg.think * 0.0025 * (this.cfg.special / 0.5) * P.shield) { // ~once per 8 s at level 3
      this.shieldHold = 1.1;
    }

    this.attack(engine, foe, dist);
    return o;
  }

  attack(engine, foe, dist) {
    const { self: me, out: o, P } = this;
    const margin = (this.melee ? 0.8 : this.range * 0.6) * P.reach;
    if (dist < this.range + margin && Math.random() < Math.min(1, this.cfg.attack * P.pAtk)) o.primary = true;
    if (me.ab.cd <= 0 && dist < this.range * P.spDist + 1 && Math.random() < Math.min(1, this.cfg.special * P.pSp)) o.special = true;
  }
}
