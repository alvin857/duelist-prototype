import { Vec2 } from 'planck';
import { street } from './arenas.js';
import { ARENA_SCALE as A, FIXED_DT } from './constants.js';
import { Fitting } from './fitting.js';

// The market street (the Shop screen, ui/Shop.jsx): the fitting room's lone stickman, out shopping.
//   goTo(key)          run to a stall; the camera goes ahead
//   onArrive(key)      you walked up to another stall by yourself
//   stallAt(x)         the stall at a world x (pressing one)
//   setGoods(key, l)   pictures standing on a stall's counter and shelf: [canvas]
//   thanks(key)        coins fly over a stall's counter (something was bought)
// crowd (ui/crowd.js): the shoppers and stallkeepers, only ever pictures (cutouts): no physics, no
// part in anything. To stay cheap the street also stops simulating you while you stand still.

const STAND = -1.15 * A; // where you stand at a stall, from its middle
const NEAR = 3.6 * A; // how close counts as being at a stall
const RUN_IN = 11; // the longest run goTo makes you do; from further off you come in from the side

export class Bazaar extends Fitting {
  constructor({ looks, poser, stalls, at = stalls[0], crowd = null, onArrive }) {
    super({ looks, poser });
    this.stalls = stalls;
    this.at = at;
    this.newRound(); // (the Engine's own first round came before the stalls were known)
    this.crowd = crowd;
    this.onArrive = onArrive ?? (() => {});
    this.goods = {};
    this.cutouts = [];
    this.led = true; // brought to the stall, rather than walking about by yourself
    this.slow = 0;
    const me = this.players[0];
    me.teleportBy(new Vec2(this.home() - me.center.x, 0));
    this.standX = this.home();
  }

  room() { return (this.streetArena ??= this.stalls && street(this.stalls)) ?? super.room(); }
  x(key = this.at) { return (this.arena.raw.stalls?.find((s) => s.key === key)?.x ?? 0) * A; }
  home() { return this.led === false ? null : this.x() + STAND; }

  goTo(key) {
    if (key === this.at && this.led) return;
    this.at = key;
    this.led = true;
    const me = this.players[0], far = me.center.x - this.home();
    if (Math.abs(far) > RUN_IN) {
      const edge = this.arena.raw.platforms[0].hw * A - 2;
      const to = Math.max(-edge, Math.min(edge, this.home() + Math.sign(far) * RUN_IN));
      me.teleportBy(new Vec2(to - me.center.x, 0));
      this.standX = to;
    }
    this.still = Math.min(this.still, 0.99); // awake
  }

  stallAt(x) { return this.arena.raw.stalls.find((s) => Math.abs(s.x * A - x) < NEAR)?.key; }
  setGoods(key, list) { this.goods[key] = list; }

  thanks(key = this.at) {
    this.spark({ x: this.x(key) + 1.4, y: 4 }, '#ffd23c', 16, { speed: 7, life: 0.8, up: true });
    this.crowd?.cheer(key);
  }

  inputFor(p, i, raw) {
    if (raw && (raw.x || raw.jump || raw.down)) this.led = false;
    return super.inputFor(p, i, raw);
  }

  // Standing still with nothing going on, and the camera settled: only the clock runs.
  get resting() {
    const v = this.camera.vel, me = this.players[0];
    return this.still === 1 && !this.act && this.poseAt === null && !this.particles.length && !this.effects.length && !me.emote
      && !!v && Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.span) < 0.02 && (!this.led || Math.abs(this.standX - this.home()) < 1.2);
  }

  step(inputs) {
    const raw = inputs?.[0];
    if (this.resting && !(raw && (raw.x || raw.jump || raw.down || raw.emote))) { this.time += FIXED_DT; return; }
    super.step(inputs);
    if (this.led) return;
    // walking about: the stall you slow down at is the one you're looking at
    const x = this.players[0].center.x, key = this.stallAt(x);
    this.slow = Math.abs(x - (this.lastX ?? x)) < 0.05 ? this.slow + FIXED_DT : 0;
    this.lastX = x;
    if (key && key !== this.at && this.slow > 0.15) { this.at = key; this.onArrive(key); }
  }

  // The stall you were brought to, or you.
  cameraFocus() {
    if (!this.stalls) return super.cameraFocus();
    const me = this.players[0].center, x = this.led ? this.x() : me.x, y = Math.max(2.4, this.still > 0 ? 2.4 : me.y);
    return [{ id: 0, center: { x, y }, headPos: { x, y: y + 2.4 } }];
  }

  dress(view) {
    super.dress(view);
    const out = this.cutouts;
    out.length = 0;
    const cam = this.camera.view ?? this.camera, half = (cam.span ?? 24) * 0.75 + 3; // (upright screens show less)
    for (const [key, list] of Object.entries(this.goods)) {
      const x = this.x(key);
      if (Math.abs(x - cam.x) > half + 6) continue;
      list.forEach((img, i) => out.push({ img, n: 1, frame: 0, ...GOODS_AT[i], x: x + GOODS_AT[i].x }));
    }
    this.crowd?.place(out, cam.x - half, cam.x + half);
  }
}

// Places on a stall for goods (world units from its middle): the counter, then the shelf.
const GOODS_AT = [[-4.5, 2.75, 2], [4.4, 2.75, 2], [2.7, 2.75, 1.8], [-3.4, 6.2, 1.7], [3.4, 6.2, 1.7], [0, 6.2, 1.7]].map(([x, y, s]) => ({ x, y, w: s, h: s }));
