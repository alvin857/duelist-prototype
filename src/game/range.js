import { Vec2 } from 'planck';
import { RANGE } from './arenas.js';
import { FIXED_DT } from './constants.js';
import { COLORS, Engine } from './engine.js';

// The testing range (v37, the Weapons screen): a one-room match that never ends. You hold the weapon
// being tested; a dummy takes the hits. Nobody stays down: a K.O. is timed, then the health refills.
//   setWeapon(key), setDummy('still' | 'moving' | 'fights'), noCooldown
//   tryMove(i)   your fighter walks into range, aims and uses the move on the dummy by itself:
//                -1 the primary, 0.. a special. Any input of yours takes over.
//   armed        the special your special button uses (null: the weapon's own rotation)
//   readout      { last, best, combo, hits, dps, ko }: damage in HP (of 100), ko in seconds
// onMove(i, ok): a move was used (or, ok false, a tried one couldn't be).

const DUMMY_COLOR = '#ffd23f';
const COMBO_GAP = 1.5; // s without a hit that ends a combo
const REFILL = 2.5; // s without a hit before health comes back
const DPS_WINDOW = 4; // s

export class Range extends Engine {
  constructor({ weapon, dummy = 'still', onMove }) {
    super({ roster: [{ weapon, name: 'You' }, { weapon: 'sword', name: 'Dummy', bot: dummy === 'fights', level: 1 }], controlMode: 'arcade' });
    this.onMove = onMove ?? (() => {});
    this.dummy = dummy;
    this.noCooldown = false;
    this.armed = null;
    this.clear();
  }

  newRound() {
    this.arena = RANGE;
    this.colors = [COLORS[0], DUMMY_COLOR];
    super.newRound();
    this.readyTime = 0;
    // you on the left, the dummy on the right, every time
    if (this.players[0].center.x > this.players[1].center.x) this.players.forEach((p, i) => this.place(p, i));
    for (const p of this.players) p.kill = () => {}; // nobody goes down here: eliminated() refills them
    this.demo = null;
  }

  // Put a fighter back on their spot, standing still.
  place(p, i = p.id) {
    const s = RANGE.spawnPoints[i], foot = Math.min(p.endPoint('shinL').y, p.endPoint('shinR').y);
    p.teleportBy(new Vec2(s.x - p.center.x, s.y + 0.1 - foot));
    for (const b of p.allBodies) b.setLinearVelocity(new Vec2(0, 0));
  }

  clear() { this.log = []; this.readout = { last: 0, best: 0, combo: 0, hits: 0, dps: 0, ko: null }; this.hurtAt = [-99, -99]; this.comboAt = 0; }
  reset() { this.clear(); this.newRound(); }
  setWeapon(key) { this.roster[0].weapon = key; this.armed = null; this.reset(); }
  setDummy(kind) { this.dummy = kind; this.roster[1].bot = kind === 'fights'; this.reset(); }
  tryMove(i) { if (i >= 0) this.armed = i; this.demo = { i, t: 0, fired: -1 }; }

  inputFor(p, i, raw) {
    if (i === 0) return super.inputFor(p, i, this.demoInput(p, raw));
    if (this.dummy === 'fights') return super.inputFor(p, i);
    // Back to its mark once it's left alone; 'moving' paces up and down around it, with a hop.
    const t = this.time % 5, pace = this.dummy === 'moving';
    const off = RANGE.spawnPoints[1].x + (pace ? (t < 2.5 ? -4 : 4) : 0) - p.center.x;
    const free = pace || this.time - this.hurtAt[1] > COMBO_GAP;
    return super.inputFor(p, i, { x: free && Math.abs(off) > 0.8 ? Math.sign(off) * (pace ? 0.7 : 1) : 0, jump: pace && t > 1.8 && t < 1.9 });
  }

  demoInput(p, raw) {
    const d = this.demo;
    if (!d) return raw;
    if (raw && (raw.x || raw.jump || raw.down || raw.primary || raw.special)) { this.demo = null; return raw; }
    d.t += FIXED_DT;
    const foe = this.players[1];
    const to = Vec2.sub(foe.center, p.center), dist = to.length() || 1;
    const aim = { ax: to.x / dist, ay: to.y / dist, ad: dist };
    if (d.fired >= 0) { // keep aiming while it plays out
      if (d.t - d.fired > 1.2) this.demo = null;
      return d.i < 0 && d.t - d.fired < 0.8 ? { ...aim, primary: true } : aim;
    }
    const { kit } = p.weapon;
    const near = kit.botRange ?? (p.weapon.category === 'ranged' ? 7 : 2.4);
    if (dist > near && d.t < 2.2) return { ...aim, x: Math.sign(to.x) };
    p.ab.cd = 0;
    if (d.i < 0 && kit.primary.none) { this.onMove(-1, false); this.demo = null; return aim; }
    const move = kit.specials[d.i];
    if (move?.requires && !move.requires(p) && d.t < 8) return { ...aim, primary: true }; // earned by hitting first (Shuriken)
    if (d.t > (move?.requires ? 9 : 3.4)) { this.onMove(d.i, false); this.demo = null; return aim; }
    if (d.i < 0) { d.fired = d.t; this.onMove(-1, true); return { ...aim, primary: true }; }
    d.pressed = true;
    return { ...aim, special: Math.floor(d.t / 0.1) % 2 === 0 }; // pressed again and again until it goes off
  }

  step(inputs) {
    const me = this.players[0], dummy = this.players[1];
    if (this.armed !== null) me.ab.force = this.armed; else delete me.ab.force;
    if (this.noCooldown) me.ab.cd = 0;
    if (this.dummy !== 'fights') dummy.addStatus('hidden', 0.2); // empty-handed
    this.roundTime = Math.min(this.roundTime, 5); // no sudden death
    super.step(inputs);
    const d = this.demo;
    if (d?.pressed && d.fired < 0 && me.ab.cd > 0) { d.fired = d.t; this.onMove(d.i, true); }
    this.players.forEach((p, i) => { if (this.time - this.hurtAt[i] > REFILL) p.hp = Math.min(1, p.hp + FIXED_DT); });
    const r = this.readout;
    while (this.log.length && this.time - this.log[0].t > DPS_WINDOW) this.log.shift();
    r.dps = this.log.reduce((n, x) => n + x.d, 0) / DPS_WINDOW;
  }

  damage(target, amount, o = {}) {
    const before = target?.hp ?? 0;
    this.ended = null;
    super.damage(target, amount, o);
    if (!this.hurtAt) return; // (still constructing)
    const i = this.players.indexOf(target);
    const dealt = this.ended === target ? before : before - (target?.hp ?? 0);
    if (i < 0 || dealt <= 1e-5) return;
    this.hurtAt[i] = this.time;
    if (i === 1) this.tally(dealt * 100);
    if (this.ended === target) this.recordKo();
  }

  execute(target, ...rest) {
    const hp = target?.hp ?? 0;
    const done = super.execute(target, ...rest);
    if (done && target === this.players[1]) { this.tally(hp * 100); this.recordKo(); }
    return done;
  }

  tally(d) {
    const r = this.readout, last = this.log[this.log.length - 1];
    if (!last || this.time - last.t > COMBO_GAP || this.restart) { r.combo = 0; r.hits = 0; this.comboAt = this.time; this.restart = false; }
    this.log.push({ t: this.time, d });
    r.last = d; r.best = Math.max(r.best, d); r.combo += d; r.hits++;
  }

  recordKo() {
    const r = this.readout;
    r.ko = this.time - this.comboAt;
    this.restart = true; // a full bar again: the next hit starts over
  }

  // Beaten or out of the room: full health again, and back on their spot if they fell out.
  eliminated(target, attacker, ringOut = false) {
    target.hp = 1;
    this.ended = target;
    if (ringOut) this.deferred.push(() => this.place(target));
  }
}
