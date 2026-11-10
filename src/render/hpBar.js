// Overhead HP bar (v27), shared by the Canvas 2D (render.js drawTag) and PixiJS (overlay.js)
// renderers. It reads only p.hp, so it works the same offline and online.
//   - the fill eases toward the real HP and shifts green → yellow → red as it drops
//   - damage leaves a pale "drag" chunk that holds for a moment, then drains down to the new HP
//   - hits flash the bar white, shake it (harder for bigger hits) and knock chips of the lost
//     chunk off, falling and fading
//   - heals show a light green ghost the fill grows into
//   - quarter ticks, a glossy top highlight, and a red pulse below 25%
// hpBarParts returns rects in bar-local pixels ({ x, y, w, h, color, alpha }) plus a shake
// offset; each renderer just fills them.

const HOLD = 0.32; // s the drag chunk waits before draining
const DRAIN = 0.55; // drag speed, fraction of the bar per second (plus a share of the gap)
const FILL_EASE = 22; // fill catch-up rate
const CHIP_LIFE = 0.55;

const states = new WeakMap();
const now = () => performance.now() / 1000;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function state(p) {
  let s = states.get(p);
  if (!s) {
    const hp = clamp01(p.hp ?? 1);
    s = { hp, fill: hp, drag: hp, heal: hp, hold: 0, flash: 0, shake: 0, chips: [], t: now() };
    states.set(p, s);
  }
  return s;
}

function step(p) {
  const s = state(p);
  const t = now();
  const dt = Math.min(0.1, Math.max(0, t - s.t));
  s.t = t;
  const hp = clamp01(p.hp ?? 1);
  if (hp < s.hp - 1e-4) {
    const lost = s.hp - hp;
    s.hold = HOLD;
    s.flash = 1;
    s.shake = Math.min(6, 1.5 + lost * 30);
    s.drag = Math.max(s.drag, s.hp);
    // chips of the lost chunk, scattered along it
    const n = Math.min(6, 1 + Math.round(lost * 18));
    for (let k = 0; k < n; k++) {
      const a = hp + (lost * (k + Math.random() * 0.8)) / n;
      s.chips.push({ x: a, w: Math.max(0.03, lost / n), vx: (Math.random() - 0.3) * 40, vy: -20 - Math.random() * 30, dx: 0, dy: 0, age: 0 });
    }
    if (s.chips.length > 18) s.chips.splice(0, s.chips.length - 18);
  }
  if (hp > s.hp + 1e-4) s.heal = hp;
  s.hp = hp;

  // fill: snaps down at once on damage (the drag shows the loss), grows smoothly on heals
  s.fill = hp < s.fill ? hp : s.fill + (hp - s.fill) * Math.min(1, dt * FILL_EASE * 0.35);
  if (Math.abs(s.fill - hp) < 1e-3) s.fill = hp;
  s.heal = Math.max(hp, s.heal);
  if (s.fill >= s.heal - 1e-3) s.heal = s.fill;
  // drag: hold, then drain toward the HP, quicker for a bigger gap
  if (s.hold > 0) s.hold -= dt;
  else if (s.drag > s.fill) s.drag = Math.max(s.fill, s.drag - dt * (DRAIN + (s.drag - s.fill) * 2.2));
  if (s.drag < s.fill) s.drag = s.fill;
  s.flash = Math.max(0, s.flash - dt * 5);
  s.shake *= Math.exp(-14 * dt);
  for (const c of s.chips) {
    c.age += dt;
    c.vy += 160 * dt;
    c.dx += c.vx * dt;
    c.dy += c.vy * dt;
  }
  s.chips = s.chips.filter((c) => c.age < CHIP_LIFE);
  return s;
}

// HP colour: green when healthy, through yellow, to red when low.
function hpColor(f) {
  const lerp = (a, b, k) => Math.round(a + (b - a) * k);
  const mix = (a, b, k) => `rgb(${lerp(a[0], b[0], k)},${lerp(a[1], b[1], k)},${lerp(a[2], b[2], k)})`;
  const G = [53, 216, 74], Y = [255, 210, 63], R = [255, 58, 58];
  return f > 0.5 ? mix(Y, G, (f - 0.5) / 0.5) : mix(R, Y, Math.max(0, (f - 0.15) / 0.35));
}

export function hpBarParts(p, w, h, time = now()) {
  const s = step(p);
  const parts = [];
  const add = (x, y, ww, hh, color, alpha = 1) => { if (ww > 0.2 && hh > 0 && alpha > 0.01) parts.push({ x, y, w: ww, h: hh, color, alpha }); };
  const low = s.fill <= 0.25 && s.fill > 0;
  const pulse = low ? 0.5 + 0.5 * Math.sin(time * 12) : 0;
  add(0, 0, w, h, low ? `rgb(${30 + pulse * 45},6,10)` : '#120609'); // empty part: near-black so the fill stands out
  add(w * s.fill, 0, w * (s.drag - s.fill), h, '#fff1c2', 0.95); // drag chunk
  add(w * s.fill, 0, w * (s.heal - s.fill), h, '#b9ffb0', 0.75); // heal ghost
  add(0, 0, w * s.fill, h, hpColor(s.fill));
  add(0, 0, w * s.fill, Math.max(1, Math.round(h * 0.35)), '#ffffff', 0.35); // gloss
  add(0, h - 1, w * s.fill, 1, '#000000', 0.18); // shade
  if (s.flash > 0) add(0, 0, w * Math.max(s.fill, s.drag), h, '#ffffff', s.flash * 0.85);
  for (let q = 1; q < 4; q++) add(Math.round((w * q) / 4), 0, 1, h, '#141826', 0.45); // quarter ticks
  for (const c of s.chips) {
    const k = 1 - c.age / CHIP_LIFE;
    add(w * c.x + c.dx, c.dy, Math.max(1.5, w * c.w * 0.8), h * 0.8, '#fff1c2', k);
  }
  const jx = (Math.random() - 0.5) * s.shake, jy = (Math.random() - 0.5) * s.shake * 0.6;
  return { parts, dx: jx, dy: jy, low, pulse };
}
