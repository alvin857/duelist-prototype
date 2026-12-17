import { Vec2 } from 'planck';
import { street } from './arenas.js';
import { ARENA_SCALE as A, FIXED_DT } from './constants.js';
import { Fitting } from './fitting.js';
import { hangings } from './streetArt.js';

// The market street (the Shop screen, ui/Shop.jsx): the fitting room's lone stickman, out shopping.
//   goTo(key)          run to a stall; the camera goes ahead
//   onArrive(key)      you walked up to another stall by yourself
//   stallAt(x)         the stall at a world x (pressing one)
//   setGoods(key, l)   pictures standing on a stall's counter and shelf: [canvas]
//   show(pictures)     what moves about the street (ui/streetBits.js): { smoke, leaf, pigeon: { img, n }, flake,
//                      light }. Left-out ones aren't drawn (lower Visual effects have no light)
//   calm               nothing flickers or drifts (reduced motion)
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

  layout(stalls) { return street(stalls); }
  room() { return (this.streetArena ??= this.stalls && this.layout(this.stalls)) ?? super.room(); }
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
  show(pictures) { this.pictures = pictures; }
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

  // Places pictures for this frame: (x, art, y, w, h, frame, more) in map units, x from the room's middle.
  placer(out, x0, x1) {
    return (x, art, y, w, h, frame = 0, more = null) => {
      if (art && x * A + w * A > x0 && x * A - w * A < x1) out.push({ img: art.img ?? art, n: art.n ?? 1, frame, x: x * A, y: y * A, w: w * A, h: h * A, ...more });
    };
  }

  // A light about (x, y), `size` across, added to what's under it. Each (i) breathes at its own pace.
  glow(put, art, x, y, size, a, i, t) {
    const k = size * (1 + 0.035 * Math.sin(t * 7 + i * 2.3) + 0.025 * Math.sin(t * 12.7 + i));
    put(x, art, y - k / 2, k, k, 0, { add: true, a: a * (1 + 0.1 * Math.sin(t * 9.1 + i * 1.9)) });
  }

  // What moves in the room besides people: smoke, pigeons, leaves, and the lamps' light.
  decor(out, x0, x1) {
    const p = this.pictures;
    if (!p) return;
    const t = this.calm ? 0 : this.time, put = this.placer(out, x0, x1);
    const { chimneys, lamps, lanterns, pigeons, bulbs, end } = (this.hung ??= hangings(this.arena.raw));
    chimneys.forEach(([x, y], i) => { for (let j = 0; j < 4; j++) { const k = (t * 0.11 + j / 4 + i * 0.31) % 1; put(x + k * k * 1.5, p.smoke, y - 0.2 + k * 2.2, 0.5 + k * 1.1, 0.5 + k * 1.1, 0, { a: 0.5 * Math.min(1, k * 6) * (1 - k) }); } });
    pigeons.forEach(([x, y, face], i) => { const k = (t * 0.45 + i * 0.37) % 1; put(x, p.pigeon, y, 0.62, 0.52, k > 0.62 && k < 0.92 ? 1 + (Math.floor(k * 34) % 2) : 0, { flip: face < 0 }); });
    // snow in winter, drifting down at all depths; leaves the rest of the year
    if (p.flake) for (let i = 0; i < 60; i++) { const near = (i % 5) / 4, k = (t * (0.06 + near * 0.07) + i * 0.173 + 0.1) % 1, w = end * 2, s = 0.09 + near * 0.11; put(-end + ((i * 0.381 * w + t * 0.35 + Math.sin(t * 0.7 + i) * 0.3) % w), p.flake, 8.6 - k * 8.7, s, s, 0, { a: (0.6 + near * 0.35) * Math.min(1, (1 - k) * 10) }); }
    else if (!this.calm) for (let i = 0; i < 12; i++) { const k = (t * (0.07 + (i % 3) * 0.015) + i * 0.173) % 1, w = end * 2; put(-end + ((i * 0.381 * w + t * 0.5 + k * 3) % w), p.leaf, 7.6 - k * 7.6, 0.2, 0.2, (Math.floor(t * 3 + i) % 4) + (i % 2) * 4, { a: Math.min(1, (1 - k) * 8) }); }
    if (!p.light) return;
    lamps.forEach(([x, y], i) => this.glow(put, p.light, x, y, 3.6, 0.3, i, t));
    bulbs.forEach(([x, y], i) => put(x, p.light, y - 0.4, 0.8, 0.8, 0, { add: true, a: 0.16 + 0.14 * Math.sin(t * 1.6 + (i % 5) * 1.26) })); // twinkling by colour
    lanterns.forEach(([x, y], i) => this.glow(put, p.light, x, y, 3.2, 0.26, i + 9, t));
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
    this.decor(out, cam.x - half - 6, cam.x + half + 6);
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
