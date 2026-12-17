// A sparring partner that plays roughly like a person (v37), for training and measuring the arcade
// bot (tools/train-bots.mjs). Sees everything 0.2 s late, follows the foe with a lagging, unsteady
// mouse, strafes and jumps around, mashes left click when close enough, throws specials out as soon
// as they're ready and dodges some of what it sees coming. Not used by the game.
import { Vec2 } from 'planck';

const SKILL = {
  casual: { lag: 0.28, mouse: 0.1, shake: 0.2, mash: 0.5, special: 0.04, dodge: 0.15, lead: 0.1 },
  good: { lag: 0.2, mouse: 0.22, shake: 0.08, mash: 0.9, special: 0.12, dodge: 0.4, lead: 0.6 },
};

export class HumanBot {
  constructor(self, skill = 'good') {
    this.me = self;
    this.s = SKILL[skill];
    this.past = [];
    this.a = self.facing > 0 ? 0 : Math.PI;
    this.x = 0; this.hold = 0; this.jumpCd = 0; this.shake = 0; this.wait = 0;
    const kit = self.weapon.kit ?? {};
    this.far = kit.botRange ?? (self.weapon.category === 'ranged' ? 7 : 2.5);
    this.melee = this.far < 4;
    this.seen = new WeakSet();
  }

  update(foe, engine) {
    const { me, s } = this;
    const o = { x: 0, y: 0, ax: Math.cos(this.a), ay: Math.sin(this.a), jump: false, down: false, primary: false, special: false };
    if (!foe?.alive || !me.alive) return o;
    const fv = foe.parts.torsoLower.body.getLinearVelocity();
    this.past.push({ x: foe.center.x, y: foe.center.y, vx: fv.x, vy: fv.y });
    if (this.past.length > s.lag / 0.02) this.past.shift();
    const f = this.past[0], p = me.center;
    const lead = this.melee ? s.lag : s.lag + Math.hypot(f.x - p.x, f.y - p.y) / 25;
    const dx = f.x + f.vx * lead * s.lead - p.x, dy = f.y + 0.4 - p.y, dist = Math.hypot(dx, dy), side = Math.sign(dx) || 1;
    if (Math.random() < 0.06) this.shake = (Math.random() - 0.5) * 2 * s.shake;
    const drop = this.me.weapon.kit?.botLob ? Math.min(0.5, (Math.abs(dx) * this.me.weapon.kit.botLob.g) / (2 * this.me.weapon.kit.botLob.speed ** 2)) : 0;
    const want = Math.atan2(dy, dx) + this.shake + side * drop;
    this.a += Math.atan2(Math.sin(want - this.a), Math.cos(want - this.a)) * s.mouse;
    o.ax = Math.cos(this.a); o.ay = Math.sin(this.a);
    this.jumpCd -= 0.02; this.hold -= 0.02; this.wait -= 0.02;

    const vel = me.parts.torsoLower.body.getLinearVelocity();
    const floor = (x, len = 14) => me.rayGround(new Vec2(x, p.y + 0.5), len);
    if (!floor(p.x, 40)) { // fell off: back to the stage, air jump, recovery move
      let best = 0, bd = Infinity;
      for (const pl of engine.arena.platforms) { const x = Math.max(pl.x - pl.hw + 1, Math.min(pl.x + pl.hw - 1, p.x)); if (Math.abs(x - p.x) < bd) { bd = Math.abs(x - p.x); best = x; } }
      o.x = Math.sign(best - p.x);
      if (vel.y < -2 && this.jumpCd <= 0) { o.jump = true; this.jumpCd = 0.4; }
      if (vel.y < -5 && me.weapon.kit?.botRecover) { const r = me.weapon.kit.botRecover, a = Math.atan2(4, best - p.x) + (r.away ? Math.PI : 0); o.ax = Math.cos(a); o.ay = Math.sin(a); o[r.use === 'primary' ? 'primary' : 'special'] = true; }
      return o;
    }
    if (this.hold <= 0) { // a new idea of where to go, a few times a second
      this.hold = 0.15 + Math.random() * 0.35;
      const r = Math.random();
      if (dist > this.far * 1.2 + 1) this.x = r < 0.85 ? side : 0;
      else if (this.melee) this.x = r < 0.5 ? side : r < 0.8 ? -side : 0;
      else this.x = dist < this.far * 0.5 ? (r < 0.8 ? -side : side) : r < 0.35 ? side : r < 0.7 ? -side : 0;
      if (r > 0.82 || dy > 2.5) this.wantJump = true;
    }
    o.x = this.x;
    if (o.x && !floor(p.x + o.x * 1.8) && !(dy < -2) && me.footing) { if (o.x === side && floor(p.x + o.x * 7, 20)) this.wantJump = true; else o.x = 0; }
    for (const e of engine.entities) {
      if (!e.vel || !e.o || e.owner === me || this.seen.has(e) || e.age < s.lag) continue;
      if (Vec2.distance(e.pos, p) > 7) continue;
      this.seen.add(e);
      if (Math.random() < s.dodge) this.wantJump = true;
    }
    if (this.wantJump && this.jumpCd <= 0 && (me.footing || me.airJumps > 0)) { o.jump = true; this.wantJump = false; this.jumpCd = 0.35; }
    const reach = this.melee ? 4.4 : this.far * 1.8;
    if (dist < reach && Math.random() < s.mash) o.primary = true;
    if (dist < Math.max(6, this.far * 1.6) && Math.random() < s.special) o.special = true;
    return o;
  }
}
