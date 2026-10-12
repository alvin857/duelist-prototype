import { Vec2 } from 'planck';
import { CHAR_SCALE } from './constants.js';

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
    const range = { ranged: 3.2, special: 1.4 }[self.weapon.category] ?? 1;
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

  update(target) {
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
}

// ---- Arcade bot [TUNED] -------------------------------------------------------------------------
// Bot for the responsive control mode: aims continuously at the nearest foe (weaving the aim when
// close so melee weapons swing), keeps its weapon's preferred range, avoids walking off ledges,
// climbs with jump + air jump, recovers toward the nearest platform and uses primary / special.
const ARCADE_LEVELS = {
  1: { think: 12, aimError: 0.45, attack: 0.35, special: 0.15, weave: 0.6 },
  2: { think: 7, aimError: 0.22, attack: 0.7, special: 0.3, weave: 0.85 },
  3: { think: 3, aimError: 0.08, attack: 0.95, special: 0.5, weave: 1 },
};
const RANGE_BY_CATEGORY = { melee: 2.3, ranged: 7, magic: 6, special: 3 };
const G = 9.81 * 1.5;

export class ArcadeBot {
  constructor(self, level = 2) {
    this.self = self;
    this.cfg = ARCADE_LEVELS[level] ?? ARCADE_LEVELS[2];
    this.kit = self.weapon.kit ?? {};
    this.range = this.kit.botRange ?? RANGE_BY_CATEGORY[self.weapon.category] ?? 2.5;
    this.melee = this.range < 4;
    this.tick = Math.floor(Math.random() * this.cfg.think);
    this.out = { x: 0, y: 0, ax: self.facing, ay: 0, jump: false, down: false, primary: false, special: false };
    this.aimOffset = 0;
    this.jumpCd = 0;
    this.climb = 0;
    this.t = Math.random() * 10;
  }

  ground(x, y, len = 9) {
    return this.self.rayGround(new Vec2(x, y), len);
  }

  // Closest point on a platform top the bot could land on.
  homeX(engine, p) {
    let best = null;
    for (const pl of engine.arena.platforms) {
      const x = Math.max(pl.x - pl.hw + 1, Math.min(pl.x + pl.hw - 1, p.x));
      const d = Math.abs(x - p.x) + Math.max(0, pl.y + pl.hh - p.y) * 2;
      if (!best || d < best.d) best = { x, y: pl.y + pl.hh, d };
    }
    return best ?? { x: 0, y: 0 };
  }

  update(engine) {
    const me = this.self;
    const o = this.out;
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

    // Aim: at the head, with lob / arc compensation for gravity weapons and a weave up close.
    const h = foe.headPos;
    let a = Math.atan2(h.y - p.y, h.x - p.x) + this.aimOffset;
    const lob = this.kit.botLob;
    if (lob) {
      const k = Math.min(1, (Math.abs(h.x - p.x) * lob.g) / (lob.speed * lob.speed));
      const up = 0.5 * Math.asin(k);
      a = side > 0 ? Math.max(a, up) : Math.min(a, Math.PI - up);
    }
    if (this.melee && dist < this.range + 1.8) a += Math.sin(this.t * 10) * this.cfg.weave;
    o.ax = Math.cos(a); o.ay = Math.sin(a);

    // Off stage: head for the nearest platform; jump while falling; use a recovery move.
    const below = this.ground(p.x, p.y, 12);
    if (!below) {
      const home = this.homeX(engine, p);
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

    // Climbing: second jump near the top of the first.
    if (this.climb > 0) {
      this.climb -= 0.02;
      if (vel.y < 1.5 && !me.isGrounded() && this.jumpCd <= 0) { o.jump = true; this.climb = 0; this.jumpCd = 0.4; }
    }

    if (this.tick-- > 0) return o;
    this.tick = this.cfg.think;
    this.aimOffset = (Math.random() - 0.5) * 2 * this.cfg.aimError;

    // Spacing.
    let x = 0;
    if (dist > this.range + 0.4) x = side;
    else if (!this.melee && dist < this.range * 0.55) x = -side;
    else if (this.melee && Math.random() < 0.3) x = side * 0.5;
    if (Math.abs(dx) < 1 && dy < -2) x = side || 1;
    // Ledges: only step off toward a lower foe or a reachable platform.
    if (x !== 0 && !this.ground(p.x + Math.sign(x) * 1.6, p.y, 12)) {
      const across = this.ground(p.x + Math.sign(x) * 5, p.y + 4, 9);
      if (dy < -2 && Math.abs(dx) < 8) { /* drop down toward the foe */ }
      else if (across && me.isGrounded() && this.jumpCd <= 0) { o.jump = true; this.climb = 0.6; this.jumpCd = 0.4; }
      else x = 0;
    }
    if (dy > 2.4 && Math.abs(dx) < 7 && me.isGrounded() && this.jumpCd <= 0) { o.jump = true; this.climb = 0.7; this.jumpCd = 0.4; }
    o.x = x;

    // Attacks.
    const inRange = dist < this.range + (this.melee ? 0.8 : this.range * 0.6);
    if (inRange && Math.random() < this.cfg.attack) o.primary = true;
    if (me.ab.cd <= 0 && dist < this.range * 1.8 + 1 && Math.random() < this.cfg.special) o.special = true;
    return o;
  }
}
