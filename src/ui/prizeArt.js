import { RARITIES } from '../game/cosmetics/catalog.js';

// The crates' and wheels' art (v39), painted with Canvas 2D: shown as it is on the shop's cards
// (prizes.jsx) and baked into textures for the PixiJS openings (prizeScene.js).
//   paintCrate(ctx, kind, part)  120 × 110 units. part: 'shut' (whole), or the pieces of an opening
//                                crate, which line up: 'inside' (behind), 'front', 'lid'
//   paintWheel(ctx, tier, part, odds)  200 × 200 units. part: 'disc' (turns), 'rim', 'pointer'
// The classic crate is after design-reference/crates.png (planks in a frame, a brace, a stencil), and
// the Bloodlust hand after hemograsp_shoot.png; our own drawings.

const TAU = Math.PI * 2;
const rnd = (i, k = 1) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---- crates -------------------------------------------------------------------------------------
// Each face is painted flat and skewed onto the cube.
const SKEW = 0.4583;
const FACE = { left: [1, SKEW, 0, 1, 12, 30], right: [1, -SKEW, 0, 1, 60, 52], top: [1, -SKEW, 1, SKEW, 12, 30] };
const LID = { left: [1, SKEW, 0, 1, 6, 30], right: [1, -SKEW, 0, 1, 60, 54.75], top: [1, -SKEW, 1, SKEW, 6, 26] };
const CRATES = {
  classic: { wood: ['#f0c07a', '#d79c54', '#b87a36'], seam: '#6b3f16', frame: ['#e3ab62', '#a8702f'], edge: '#3b2009', metal: ['#c9d0da', '#6d7685'], ink: 'rgba(58, 32, 8, 0.62)', inside: '#3a2008', glow: '#ffd76a' },
  bloodlust: { wood: ['#93262e', '#6b161f', '#450a12'], seam: '#25040a', frame: ['#3a2a30', '#17090d'], edge: '#120205', metal: ['#ff5a6a', '#8e1020'], ink: '#e0142f', inside: '#1a0206', glow: '#ff3b52' },
  olympus: { wood: ['#ffffff', '#ece5d6', '#cfc4ac'], seam: '#a89a7c', frame: ['#ffe08a', '#c8912a'], edge: '#5e4a1c', metal: ['#fff3c4', '#d9a53a'], ink: '#f2c040', inside: '#4a3e20', glow: '#ffe9a0', marble: true },
  garden: { wood: ['#b4e083', '#7fbf53', '#4f8d36'], seam: '#2f5a20', frame: ['#e08c54', '#a4542a'], edge: '#22300f', metal: ['#f4c9a4', '#b86a3c'], ink: '#ff8a2a', inside: '#3b2413', glow: '#c8ff8a' },
};
export const crateGlow = (kind) => CRATES[kind].glow;

const on = (ctx, m, draw) => { ctx.save(); ctx.transform(...m); draw(); ctx.restore(); };
const grad = (ctx, x0, y0, x1, y1, ...cols) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c)); return g; };

// Planks (or a marble slab) filling w × h.
function panel(ctx, look, w, h, seed) {
  ctx.fillStyle = grad(ctx, 0, 0, w, h, ...look.wood); ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  ctx.lineCap = 'round';
  if (look.marble) {
    for (let i = 0; i < 5; i++) {
      let x = rnd(i, seed) * w, y = 0;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (rnd(i * 7 + k, seed + 2) - 0.35) * 13; y += h / 6 + 1; ctx.lineTo(x, y); }
      ctx.strokeStyle = i % 2 ? 'rgba(150, 142, 160, 0.45)' : 'rgba(190, 160, 96, 0.5)'; ctx.lineWidth = 0.5 + rnd(i, seed + 5) * 0.7; ctx.stroke();
    }
  } else {
    const n = 5, pw = w / n;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = rnd(i, seed) > 0.5 ? 'rgba(255, 255, 255, 0.09)' : 'rgba(0, 0, 0, 0.09)'; ctx.fillRect(i * pw, 0, pw, h);
      ctx.strokeStyle = look.seam; ctx.globalAlpha = 0.3; ctx.lineWidth = 0.5; // grain
      for (let k = 0; k < 3; k++) { const x = (i + 0.2 + k * 0.28) * pw, b = (rnd(i * 3 + k, seed + 1) - 0.5) * 3; ctx.beginPath(); ctx.moveTo(x, h * rnd(k + i, seed + 3) * 0.4); ctx.bezierCurveTo(x + b, h * 0.4, x - b, h * 0.65, x, h * (0.7 + rnd(k + i, seed + 4) * 0.3)); ctx.stroke(); }
      ctx.globalAlpha = 1;
      if (i) { ctx.fillStyle = look.seam; ctx.fillRect(i * pw - 0.5, 0, 1, h); ctx.fillStyle = 'rgba(255, 255, 255, 0.2)'; ctx.fillRect(i * pw + 0.5, 0, 0.5, h); }
    }
  }
  ctx.restore();
}

// A raised frame around w × h, with mitred light and dark sides, nails and metal corners.
function frame(ctx, look, w, h, t, corners = true) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)'; ctx.fillRect(t, t, w - t * 2, 1.8); ctx.fillRect(t, t, 1.8, h - t * 2); // its shadow on the planks
  const side = (c, ...p) => { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); ctx.closePath(); ctx.fill(); ctx.strokeStyle = look.edge; ctx.lineWidth = 0.7; ctx.lineJoin = 'round'; ctx.stroke(); };
  const [hi, lo] = look.frame;
  side(grad(ctx, 0, 0, 0, t, hi, lo), 0, 0, w, 0, w - t, t, t, t);
  side(grad(ctx, 0, h - t, 0, h, hi, lo), 0, h, w, h, w - t, h - t, t, h - t);
  side(grad(ctx, 0, 0, t, 0, hi, lo), 0, 0, t, t, t, h - t, 0, h);
  side(grad(ctx, w - t, 0, w, 0, hi, lo), w, 0, w - t, t, w - t, h - t, w, h);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)'; ctx.fillRect(0.6, 0.6, w - 1.2, 0.7);
  if (!corners) return;
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) {
    ctx.save(); ctx.translate(x, y); ctx.scale(sx, sy);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(11, 0); ctx.lineTo(9.4, t * 0.8); ctx.lineTo(t * 0.8, t * 0.8); ctx.lineTo(t * 0.8, 9.4); ctx.lineTo(0, 11); ctx.closePath();
    ctx.fillStyle = grad(ctx, 0, 0, 9, 9, ...look.metal); ctx.fill(); ctx.strokeStyle = look.edge; ctx.lineWidth = 0.8; ctx.stroke();
    for (const [a, b] of [[2.2, 2.2], [8.2, 2], [2, 8.2]]) { ctx.beginPath(); ctx.arc(a, b, 0.75, 0, TAU); ctx.fillStyle = look.edge; ctx.fill(); ctx.beginPath(); ctx.arc(a - 0.2, b - 0.2, 0.35, 0, TAU); ctx.fillStyle = '#ffffffaa'; ctx.fill(); }
    ctx.restore();
  }
}

const P = (d) => (typeof Path2D === 'undefined' ? null : new Path2D(d));
const paths = {};
const path = (d) => (paths[d] ??= P(d));
// On the left side of each crate, 48 × 50.
const SYMBOL = {
  classic(ctx, { ink }) { // a stencilled stickman
    ctx.strokeStyle = ctx.fillStyle = ink; ctx.lineWidth = 3.6; ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.arc(24, 14.5, 5, 0, TAU); ctx.fill();
    ctx.stroke(path('M24 21 L23.4 31 L16.5 40.5 M23.4 31 L30 40.5 M24 23 L15.5 28 M24 23 L33 19.5'));
  },
  bloodlust(ctx) { // Hemograsp's hand, dripping
    ctx.save(); ctx.translate(24, 25); ctx.scale(0.98, 0.98); ctx.translate(-24, -26); ctx.lineCap = ctx.lineJoin = 'round';
    for (const d of ['M14.5 30 L12.5 39.5', 'M20.5 32 L20 43', 'M27 32 L28 43', 'M32.5 29.5 L34.5 38.5', 'M13 21 L6 29']) { ctx.strokeStyle = '#1a0206'; ctx.lineWidth = 7; ctx.stroke(path(d)); ctx.strokeStyle = '#ff2742'; ctx.lineWidth = 4.8; ctx.stroke(path(d)); ctx.strokeStyle = '#ff7a88'; ctx.lineWidth = 1.1; ctx.stroke(path(d)); }
    const palm = path('M15.5 9 Q13 20 12 30 Q23.5 36 35 30 Q33 20 31.5 9 Z');
    ctx.fillStyle = grad(ctx, 12, 8, 34, 34, '#f5203b', '#a80a1f'); ctx.fill(palm); ctx.strokeStyle = '#1a0206'; ctx.lineWidth = 1.6; ctx.stroke(palm);
    ctx.strokeStyle = '#8a0a1e'; ctx.lineWidth = 1.2; ctx.stroke(path('M18.5 15 L17.5 28 M23.5 15 L23.5 29 M28.5 15 L29.5 28'));
    ctx.beginPath(); ctx.ellipse(23.5, 9, 8, 2.8, 0, 0, TAU); ctx.fillStyle = '#ff6a78'; ctx.fill(); ctx.strokeStyle = '#1a0206'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.restore();
  },
  olympus(ctx) { // Zeus's bolt, on a round gold plate
    ctx.beginPath(); ctx.arc(24, 25, 14, 0, TAU); ctx.fillStyle = grad(ctx, 10, 10, 38, 40, '#4a86d8', '#1c3f86'); ctx.fill(); ctx.strokeStyle = '#c8912a'; ctx.lineWidth = 2.4; ctx.stroke(); ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 0.7; ctx.stroke();
    const bolt = path('M27.5 11.5 L16.5 27 L23 27 L19.5 39 L32 22 L25.6 22 L30 11.5 Z');
    ctx.fillStyle = grad(ctx, 16, 11, 32, 39, '#fff6c8', '#ffc82e'); ctx.fill(bolt); ctx.strokeStyle = '#5e4a1c'; ctx.lineWidth = 1.2; ctx.lineJoin = 'round'; ctx.stroke(bolt);
  },
  garden(ctx) { // a carrot fresh out of the ground
    ctx.strokeStyle = '#1e2e10'; ctx.lineWidth = 1.5; ctx.lineCap = ctx.lineJoin = 'round';
    const fill = (d, c) => { ctx.fillStyle = c; ctx.fill(path(d)); ctx.stroke(path(d)); };
    ctx.save(); ctx.translate(0, 2); ctx.translate(24, 25); ctx.scale(0.92, 0.92); ctx.translate(-24, -25);
    fill('M24 18 Q14 13 13 5 Q21 7 24 17 Q22 8 25 3 Q29 9 25 17 Q29 8 36 7 Q34 14 24 18 Z', '#f0ffc8');
    fill('M24 17 Q33 16 32 23 Q30 35 24 45 Q18 35 16 23 Q15 16 24 17 Z', grad(ctx, 16, 17, 32, 45, '#ffb052', '#f0701a'));
    ctx.strokeStyle = '#a84a08'; ctx.lineWidth = 1.3; ctx.stroke(path('M17.5 24 H22 M31 27 H26.5 M19 32 H22.5 M28 36 H25.5'));
    ctx.restore();
  },
};

function braces(ctx, look) { // the right side's diagonal
  ctx.save(); ctx.beginPath(); ctx.rect(5, 5, 38, 40); ctx.clip();
  ctx.lineCap = 'butt';
  const bar = (w, c, dy = 0) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(2, 48 + dy); ctx.lineTo(46, 2 + dy); ctx.stroke(); };
  bar(8, 'rgba(0, 0, 0, 0.25)', 2); bar(8, look.edge); bar(6.6, grad(ctx, 16, 18, 30, 30, ...look.frame)); bar(1, 'rgba(255, 255, 255, 0.35)', -3);
  ctx.restore();
}

// What grows, drips or hangs over each crate's lid.
function trim(ctx, kind) {
  ctx.lineCap = ctx.lineJoin = 'round';
  if (kind === 'bloodlust') {
    for (const [x, y, l] of [[18, 38, 11], [24, 41, 6], [45, 50.5, 15], [72, 52, 8], [98, 40, 13], [103, 38, 6]]) {
      ctx.beginPath(); ctx.moveTo(x - 2.4, y - 5); ctx.quadraticCurveTo(x - 1.6, y, x - 1.7, y + l - 2); ctx.arc(x, y + l - 2, 1.9, Math.PI, 0, true); ctx.quadraticCurveTo(x + 1.6, y, x + 2.6, y - 5); ctx.closePath();
      ctx.fillStyle = '#e0142f'; ctx.strokeStyle = '#25040a'; ctx.lineWidth = 0.8; ctx.stroke(); ctx.fill(); ctx.fillStyle = '#ff9aa6'; ctx.beginPath(); ctx.arc(x - 0.5, y + l - 2.6, 0.6, 0, TAU); ctx.fill();
    }
  } else if (kind === 'garden') {
    const leaf = (x, y, a, s, c) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(4, -4, 9, 0); ctx.quadraticCurveTo(4, 4, 0, 0); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = '#1e3a10'; ctx.lineWidth = 0.8 / s; ctx.stroke(); ctx.restore(); };
    ctx.strokeStyle = '#2f6a22'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(80, 44); ctx.bezierCurveTo(86, 56, 92, 48, 97, 62); ctx.moveTo(20, 34); ctx.bezierCurveTo(16, 46, 22, 48, 18, 58); ctx.stroke();
    [[82, 48, 0.6, 1], [89, 52, -0.5, 0.9], [95, 57, 0.9, 1], [18, 42, 2.6, 0.9], [20, 49, 0.4, 0.9], [18, 57, 1.7, 0.9]].forEach(([x, y, a, s], i) => leaf(x, y, a, s, i % 2 ? '#8fdc5c' : '#5fb53c'));
    for (const [x, y, c] of [[33, 29, '#ff8fc0'], [41, 36, '#ffe23c'], [84, 24, '#ffffff']]) { for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(x + Math.cos((k / 5) * TAU) * 2.5, y + Math.sin((k / 5) * TAU) * 1.9, 1.9, 0, TAU); ctx.fillStyle = c; ctx.strokeStyle = 'rgba(30, 46, 16, 0.55)'; ctx.lineWidth = 0.5; ctx.fill(); ctx.stroke(); } ctx.beginPath(); ctx.arc(x, y, 1.6, 0, TAU); ctx.fillStyle = '#f5a51e'; ctx.fill(); }
  }
}

export function paintCrate(ctx, kind, part = 'shut') {
  const look = CRATES[kind] ?? CRATES.classic;
  if (part === 'inside') { // the open top: the two far walls, then the dark
    const poly = (c, ...p) => { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
    poly(look.edge, 12, 30, 60, 8, 108, 30, 60, 52);
    poly(grad(ctx, 0, 12, 0, 40, look.wood[2], look.inside), 17, 30, 60, 10.5, 60, 49, 60, 49);
    poly(grad(ctx, 0, 12, 0, 40, look.wood[1], look.inside), 103, 30, 60, 10.5, 60, 49);
    const g = ctx.createRadialGradient(60, 36, 2, 60, 36, 34); g.addColorStop(0, look.glow); g.addColorStop(1, `${look.glow}00`);
    ctx.save(); ctx.beginPath(); ctx.moveTo(17, 30); ctx.lineTo(60, 10.5); ctx.lineTo(103, 30); ctx.lineTo(60, 49.5); ctx.clip(); ctx.fillStyle = g; ctx.fillRect(0, 0, 120, 60);
    ctx.strokeStyle = look.edge; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.2; ctx.stroke(path('M60 10 V30 M17 46 L60 27 L103 46')); // the far corner and the floor's edges
    ctx.restore();
    ctx.lineJoin = 'round'; ctx.strokeStyle = look.edge; ctx.lineWidth = 5.4; ctx.stroke(path('M14.5 30 L60 9.4 L105.5 30 L60 50.6 Z'));
    ctx.strokeStyle = look.frame[0]; ctx.lineWidth = 3.4; ctx.stroke(path('M14.5 30 L60 9.4 L105.5 30 L60 50.6 Z'));
    return;
  }
  if (part !== 'lid') {
    on(ctx, FACE.left, () => { panel(ctx, look, 48, 50, 1); SYMBOL[kind](ctx, look); frame(ctx, look, 48, 50, 5.4); });
    on(ctx, FACE.right, () => { panel(ctx, look, 48, 50, 2); braces(ctx, look); frame(ctx, look, 48, 50, 5.4); ctx.fillStyle = grad(ctx, 0, 0, 48, 50, 'rgba(10, 4, 20, 0.2)', 'rgba(10, 4, 20, 0.42)'); ctx.fillRect(0, 0, 48, 50); });
    ctx.strokeStyle = look.edge; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
    ctx.stroke(path('M12 30 L12 80 L60 102 L108 80 L108 30 M60 52 V102'));
  }
  if (part === 'front') { ctx.stroke(path('M12 30 L60 52 L108 30')); return; }
  // the lid: a slab a little wider than the crate
  if (part === 'shut') { ctx.fillStyle = 'rgba(10, 4, 20, 0.35)'; ctx.fill(path('M12 35 L60 57 L108 35 L108 39 L60 61 L12 39 Z')); }
  const [hi, lo] = look.frame;
  on(ctx, LID.left, () => { ctx.fillStyle = grad(ctx, 0, -4, 0, 6, hi, lo); ctx.fillRect(0, -4, 54, 10); });
  on(ctx, LID.right, () => { ctx.fillStyle = grad(ctx, 0, -4, 0, 6, hi, lo); ctx.fillRect(0, -4, 54, 10); ctx.fillStyle = 'rgba(10, 4, 20, 0.34)'; ctx.fillRect(0, -4, 54, 10); });
  on(ctx, LID.top, () => {
    ctx.save(); ctx.translate(27, 27); ctx.rotate(Math.PI / 2); ctx.translate(-27, -27); panel(ctx, look, 54, 54, 3); ctx.restore();
    frame(ctx, look, 54, 54, 6, false);
    ctx.fillStyle = grad(ctx, 0, 54, 54, 0, 'rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0.34)'); ctx.fillRect(0, 0, 54, 54);
  });
  ctx.strokeStyle = look.edge; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
  ctx.stroke(path('M6 26 L60 1.25 L114 26 L114 36 L60 60.75 L6 36 Z M6 26 L60 50.75 L114 26 M60 50.75 V60.75'));
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'; ctx.lineWidth = 0.8; ctx.stroke(path('M8 27.4 L60 51.6 L112 27.4'));
  trim(ctx, kind);
}

// ---- wheels -------------------------------------------------------------------------------------
export const DISC = 80, PEGS = 24, BULBS = 16; // the disc's radius, the pegs the pointer clicks over, the rim's lights
// Nearly flat, like the street: clear, slightly soft colours and faint details (no numbers: the odds
// are listed beside it).
const RIMS = {
  basic: { band: ['#d5deec', '#b2bfd4'], edge: '#46536b', hub: '#8d9db8', star: '#ffffff' },
  elite: { band: ['#ffdc6e', '#f5bd38'], edge: '#75521a', hub: '#e8a028', star: '#fffaf0' },
  luxury: { band: ['#f98594', '#e2566c'], edge: '#6d2238', hub: '#cc3a55', star: '#fff0c2' },
};
export const bulbAt = (i) => { const a = ((i + 0.5) / BULBS) * TAU - Math.PI / 2; return [100 + Math.cos(a) * 88, 100 + Math.sin(a) * 88]; };

// Slices of a wheel: [{ rarity, pct, from, to }] (degrees clockwise from the top).
export function slices(odds) {
  const total = odds.reduce((n, [, w]) => n + w, 0);
  let at = 0;
  return odds.map(([rarity, w]) => {
    const deg = (w / total) * 360, out = { rarity, pct: (w / total) * 100, from: at, to: at + deg };
    at += deg;
    return out;
  });
}
export const pctText = (p) => (p >= 10 || Number.isInteger(p) ? `${Math.round(p)}%` : `${p.toFixed(1)}%`);
const rad = (deg) => ((deg - 90) * Math.PI) / 180;
export function slicePath(ctx, { from, to }, r = DISC) { ctx.beginPath(); if (to - from < 359.9) ctx.moveTo(100, 100); ctx.arc(100, 100, r, rad(from), rad(to)); ctx.closePath(); }
const mix = (hex, k) => { const n = parseInt(hex.slice(1), 16), t = k < 0 ? 0 : 255, f = Math.abs(k); return `rgb(${[16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - f) + t * f)).join()})`; };
function gem(ctx, x, y, s, c) { // a rarity's little cut stone
  ctx.beginPath(); [[0, 1], [-1, 0.1], [-0.55, -0.7], [0.55, -0.7], [1, 0.1]].forEach(([a, b], i) => ctx[i ? 'lineTo' : 'moveTo'](x + a * s, y + b * s)); ctx.closePath();
  ctx.lineJoin = 'round'; ctx.fillStyle = mix(c, 0.66); ctx.fill(); ctx.strokeStyle = mix(c, -0.2); ctx.lineWidth = 0.9; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - s, y + s * 0.1); ctx.lineTo(x + s, y + s * 0.1); ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1;
}

export function paintWheel(ctx, tier, part, odds = []) {
  const rim = RIMS[tier] ?? RIMS.basic;
  const ring = (r, w, style) => { ctx.beginPath(); ctx.arc(100, 100, r, 0, TAU); ctx.strokeStyle = style; ctx.lineWidth = w; ctx.stroke(); };
  if (part === 'disc') {
    const cut = slices(odds);
    for (const p of cut) {
      slicePath(ctx, p); ctx.fillStyle = mix(RARITIES[p.rarity].color, p.rarity === 'common' ? 0.15 : 0.24); ctx.fill();
      ctx.save(); slicePath(ctx, p); ctx.clip(); ctx.fillStyle = 'rgba(255, 255, 255, 0.07)'; // faint sunburst
      for (let a = 0; a < 360; a += 30) { slicePath(ctx, { from: a, to: a + 15 }); ctx.fill(); }
      ctx.restore();
    }
    for (const p of cut) {
      const wide = p.to - p.from, mid = rad((p.from + p.to) / 2), c = RARITIES[p.rarity].color, big = wide > 40;
      if (wide < 359.9) { ctx.beginPath(); ctx.moveTo(100, 100); ctx.lineTo(100 + Math.cos(rad(p.from)) * DISC, 100 + Math.sin(rad(p.from)) * DISC); ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)'; ctx.lineWidth = 1.6; ctx.stroke(); }
      if (wide < 14) continue;
      ctx.save(); ctx.translate(100 + Math.cos(mid) * 54, 100 + Math.sin(mid) * 54); ctx.rotate(mid + Math.PI / 2); gem(ctx, 0, 0, big ? 9 : 5.5, c); ctx.restore();
    }
    for (let i = 0; i < PEGS; i++) { // pegs
      const a = rad((i * 360) / PEGS);
      ctx.beginPath(); ctx.arc(100 + Math.cos(a) * (DISC - 4.5), 100 + Math.sin(a) * (DISC - 4.5), 1.4, 0, TAU); ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'; ctx.fill();
    }
    return;
  }
  if (part === 'rim') {
    ring(88, 17, rim.edge); ring(88, 13.6, rim.band[1]); ring(89.6, 10.4, rim.band[0]);
    for (let i = 0; i < BULBS; i++) { const [x, y] = bulbAt(i); ctx.beginPath(); ctx.arc(x, y, 2.5, 0, TAU); ctx.fillStyle = '#fffdf4'; ctx.fill(); ctx.strokeStyle = rim.band[1]; ctx.lineWidth = 1; ctx.stroke(); }
    const disc = (r, c) => { ctx.beginPath(); ctx.arc(100, 100, r, 0, TAU); ctx.fillStyle = c; ctx.fill(); };
    disc(16.4, rim.edge); disc(14.7, rim.band[0]); disc(11, rim.hub);
    ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 3.6 : 7.6; ctx[i ? 'lineTo' : 'moveTo'](100 + Math.cos(a) * r, 100 + Math.sin(a) * r); } ctx.closePath(); ctx.fillStyle = rim.star; ctx.fill();
    return;
  }
  // the pointer, hanging from the top of the rim (it swings about 100, 14)
  ctx.translate(0, 4.5);
  ctx.beginPath(); ctx.moveTo(100, 32); ctx.bezierCurveTo(95, 24, 88.5, 17, 88.5, 9.5); ctx.arc(100, 9.5, 11.5, Math.PI, 0); ctx.bezierCurveTo(111.5, 17, 105, 24, 100, 32); ctx.closePath();
  ctx.lineJoin = 'round'; ctx.strokeStyle = rim.edge; ctx.lineWidth = 3.6; ctx.stroke(); ctx.fillStyle = '#fff6dc'; ctx.fill();
  ctx.beginPath(); ctx.arc(100, 9.5, 4.2, 0, TAU); ctx.fillStyle = rim.hub; ctx.fill();
}

// A part painted onto a canvas of its own. units: [w, h] it's drawn in; px per unit.
export function bake([w, h], px, paint) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * px); c.height = Math.ceil(h * px);
  const ctx = c.getContext('2d');
  ctx.scale(px, px);
  paint(ctx);
  return c;
}
