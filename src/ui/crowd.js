import { ARENA_SCALE as A } from '../game/constants.js';
import { capeRope } from '../game/cosmetics/draw.js';
import { COSMETICS } from '../game/cosmetics/catalog.js';
import { drawStickman } from '../game/render.js';
import { COUNTER } from '../game/streetArt.js';
import { winter } from '../game/season.js';
import { displayPrefs } from '../render/prefs.js';
import { mannequin, paintLook } from './LookPreview.jsx';

// The market street's shoppers and stallkeepers (game/bazaar.js). Each is drawn with the game's own
// art just once, as a strip of frames (a walk, then standing), and after that is only a picture being
// moved about, so a busy street costs next to nothing.
//   place(out, x0, x1)  (each frame) moves everyone along and adds those in view as cutouts
//   cheer(key)          a stallkeeper hops: you bought something

const STEPS = 8; // frames in a walk, plus one standing
const PX = 40; // strip pixels per world unit
const FW = 3.8, FH = 7.2; // a frame's size, world units
const SIZE = 0.9; // a little smaller than you, so you stand out
const STRIDE = 3.1; // world units walked per cycle
const COLORS = ['#e0785f', '#e6b450', '#7fb069', '#c07fc9', '#d98ca6', '#9c8f7a', '#62b6a5', '#b0653f'];
const KEEPERS = {
  offers: ['#e8b04a', { hat: 'baseballCap' }], weapons: ['#8fae5a', { hat: 'vikingHelmet', gloves: 'cuffGloves' }], cosmetics: ['#c58be0', { hat: 'wizardHat' }],
  market: ['#e08a5a', { hat: 'sprout' }], coins: ['#d9c08a', { hat: 'crown', gloves: 'goldGloves' }],
};
const WORN = (slot) => COSMETICS.filter((c) => c.slot === slot && c.source === 'shop' && c.rarity !== 'mythic').map((c) => c.key);
const HATS = WORN('hat'), CAPES = WORN('cape'), GLOVES = WORN('gloves');
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const range = (a, b) => a + Math.random() * (b - a);
const beside = (x) => x + (Math.random() < 0.5 ? range(-8, -4.2) : range(4, 8)); // (clear of the keeper, and of you)
const shuffled = (l) => l.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.round(w); c.height = Math.round(h);
  return c;
}

// Limb angles partway (0–1) through a step, walking right.
function stride(t) {
  const s = Math.sin(t * Math.PI * 2), c = Math.cos(t * Math.PI * 2);
  const shin = (swing, lift) => swing * 0.55 - Math.max(0, lift) * 0.75;
  return {
    thighL: s * 0.5, thighR: -s * 0.5, shinL: shin(s * 0.5, c), shinR: shin(-s * 0.5, -c),
    armL: -s * 0.5 + 0.1, armR: s * 0.5 + 0.1, handL: -s * 0.5 + 0.55, handR: s * 0.5 + 0.55, lean: 0.06,
  };
}
// Holding something out to look at it.
const LOOKING = { armL: 0.9, handL: 1.9, armR: -0.15, handR: 0.35, thighL: 0.14, thighR: -0.14, shinL: 0.04, shinR: -0.08, lean: 0.1 };

// A knitted scarf for the cold, round the neck with its ends hanging behind.
function scarf(ctx, p, [c, stripe], sway) {
  const x = p.headPos.x - 0.03, y = p.headPos.y - 0.6;
  const path = (w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x - 0.2, y); ctx.quadraticCurveTo(x - 0.55, y - 0.25, x - 0.62 - sway, y - 0.95); ctx.moveTo(x - 0.27, y + 0.03); ctx.lineTo(x + 0.27, y); ctx.stroke(); };
  path(0.46, '#1c1a2a'); path(0.28, c);
  ctx.strokeStyle = stripe; ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(x - 0.72 - sway, y - 0.72); ctx.lineTo(x - 0.46 - sway, y - 0.7); ctx.moveTo(x + 0.05, y - 0.11); ctx.lineTo(x + 0.05, y + 0.13); ctx.stroke();
}
const SCARVES = [['#e8604f', '#fff1dc'], ['#4a9be6', '#fff1dc'], ['#5fae6c', '#ffd75a'], ['#f2b84a', '#e8604f'], ['#8a6fd6', '#ffd75a'], ['#fff1dc', '#e8604f']];

function strip(color, looks, { walks = true, warm = null } = {}) {
  const n = walks ? STEPS + 1 : 1;
  const img = canvas(FW * PX * n, FH * PX), ctx = img.getContext('2d');
  const p = { id: 0, looks, color, facing: 1, alive: true, hp: 1, drawScale: 1, weaponIsHidden: true, has: () => false };
  const stand = (angles) => {
    p.parts = mannequin(looks, 0, angles);
    p.center = p.parts.torsoLower.body.getPosition();
    p.headPos = p.parts.head.body.getPosition();
  };
  stand(LOOKING);
  for (let t = 0; t < 2; t += 1 / 30) capeRope(p, t); // the cape hangs as it would
  for (let i = 0; i < n; i++) {
    const walking = i < n - 1;
    stand(walking ? stride(i / STEPS) : LOOKING);
    ctx.setTransform(PX, 0, 0, -PX, (i + 0.5) * FW * PX, FH * PX - 4);
    ctx.lineCap = ctx.lineJoin = 'round';
    if (walks) { ctx.fillStyle = 'rgba(30, 20, 45, 0.28)'; ctx.beginPath(); ctx.ellipse(0, 0.06, 1.1, 0.13, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.translate(0, -0.55);
    for (let k = 0; k < 4; k++) capeRope(p, 2 + i / 8 + k / 30);
    drawStickman(ctx, p, 2 + i / 8 + 4 / 30);
    if (warm) scarf(ctx, p, warm, walking ? 0.12 + 0.1 * Math.sin((i / STEPS) * Math.PI * 4) : 0);
  }
  return { img, n };
}

// A cosmetic on its own, for a stall's counter.
export function goodsArt(c) {
  const img = canvas(96, 96);
  paintLook(img.getContext('2d'), 96, 96, 1, { looks: { [c.slot]: c.key }, focus: c.slot, bare: true, time: 2 });
  return img;
}

export class Crowd {
  // stalls: [{ key, x }] (world units). keepers: { key: [color, looks] }, who stands behind a counter
  // (at = how far from the stall's middle); people: shoppers per stall; end: how far out they walk.
  constructor(stalls, { keepers = KEEPERS, people = 1, outdoors = false, end = stalls.at(-1).x + 14 } = {}) {
    this.stalls = stalls;
    this.cast = keepers;
    this.end = end;
    this.cold = outdoors && winter(); // wrapped up
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const n = Math.round(stalls.length * people * (1 + 2.4 * displayPrefs().tier.ambient)); // fewer with fewer effects
    this.people = Array.from({ length: n }, (_, i) => {
      const at = stalls[i % stalls.length]; // (someone at every stall to begin with)
      const x = Math.max(-end, Math.min(end, beside(at.x)));
      return { x, to: x, wait: range(0.5, 7), face: x < at.x ? 1 : -1, speed: range(2.4, 3.8), gone: range(0, 3), y: range(0, 0.22) };
    }).sort((a, b) => b.y - a.y);
    this.keepers = stalls.filter((s) => keepers[s.key]).map((s) => ({ ...s, hop: -9, turn: range(0, 6) }));
    this.todo = [...this.keepers, ...this.people];
    this.t = 0;
    this.last = null;
    this.looks = 0;
    this.hats = shuffled(HATS); // (no two the same)
  }

  // One picture at a time, a few frames apart, so opening the shop doesn't stutter.
  draw() {
    if (!this.todo.length || this.looks++ % 2) return;
    const who = this.todo.shift();
    if (who.key) { const [color, looks] = this.cast[who.key]; who.art = strip(color, looks, { walks: false, warm: this.cold ? SCARVES[this.keepers.indexOf(who) % SCARVES.length] : null }); return; }
    const looks = {};
    if (Math.random() < 0.75) looks.hat = this.hats.pop();
    if (Math.random() < 0.35) looks.cape = pick(CAPES);
    if (Math.random() < 0.3) looks.gloves = pick(GLOVES);
    who.art = strip(COLORS[this.people.indexOf(who) % COLORS.length], looks, { warm: this.cold && !looks.cape ? pick(SCARVES) : null });
    who.born = this.t;
  }

  cheer(key) { const k = this.keepers.find((s) => s.key === key); if (k) k.hop = this.t; }

  place(out, x0, x1) {
    const now = performance.now();
    const dt = this.last === null ? 0 : Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    this.draw();
    const seen = (x) => x > x0 - 2 && x < x1 + 2;
    for (const k of this.keepers) {
      const x = k.x + 1.5;
      if (!k.art || !seen(x)) continue;
      const age = this.t - k.hop, hop = age < 0.9 ? Math.abs(Math.sin((age / 0.45) * Math.PI)) * 0.8 : 0;
      const low = COUNTER * A + 0.1;
      k.top ??= this.crop(k.art.img, low); // (the rest is behind the counter)
      out.push({ img: k.top, n: 1, frame: 0, x, y: low + hop * 0.3, w: FW, h: FH - low, flip: Math.sin(this.t * 0.5 + k.turn) > -0.3 });
    }
    for (const p of this.people) {
      if (!this.still) this.move(p, dt);
      if (!p.art || !seen(p.x)) continue;
      const walking = p.x !== p.to;
      out.push({
        ...p.art, frame: walking ? Math.floor(((p.gone / STRIDE) % 1) * STEPS) : STEPS,
        x: p.x, y: p.y + (walking ? 0 : Math.sin(this.t * 1.8 + p.speed * 9) * 0.02), w: FW * SIZE, h: FH * SIZE, flip: p.face < 0,
      });
    }
  }

  crop(img, low) {
    const c = canvas(img.width, (FH - low) * PX);
    c.getContext('2d').drawImage(img, 0, 0);
    return c;
  }

  move(p, dt) {
    if (p.x === p.to) {
      p.wait -= dt;
      if (p.wait > 0) return;
      // on to another stall, or just along the street
      const s = pick(this.stalls);
      p.to = Math.max(-this.end, Math.min(this.end, Math.random() < 0.75 ? beside(s.x) : range(-this.end, this.end)));
      p.look = s.x;
      return;
    }
    const step = Math.sign(p.to - p.x) * p.speed * dt;
    p.face = Math.sign(step) || p.face;
    p.gone += Math.abs(step);
    if (Math.abs(p.to - p.x) <= Math.abs(step)) { p.x = p.to; p.wait = range(2.5, 10); p.face = p.x < p.look ? 1 : -1; } else p.x += step;
  }
}
