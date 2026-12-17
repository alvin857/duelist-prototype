// The Shop screen's market street (game/bazaar.js): a humble village market late in the afternoon.
// Same calls as mapArt.js; its drawing helpers are used by tavernArt.js too. Nothing in it moves, so the PixiJS renderer draws it just once (still);
// the life comes from the crowd (ui/crowd.js) and the
// light, smoke, leaves and pigeons (bazaar.js decor). Map units, y up, the cobbles' top at 0.
import { winter } from './season.js';

const O = '#1c1a2a';
const TAU = Math.PI * 2;
const rnd = (i, k = 1) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

export const rect = (ctx, c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
export const disc = (ctx, c, x, y, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
export function shape(ctx, c, pts, line = 0, stroke = O) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]);
  ctx.closePath();
  if (line) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
  ctx.fillStyle = c; ctx.fill();
}
export const box = (ctx, c, x, y, w, h, line = 0.1) => shape(ctx, c, [x, y, x + w, y, x + w, y + h, x, y + h], line);
export function line(ctx, c, w, ...pts) {
  ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]);
  ctx.stroke();
}

// ---- winter (season.js): snow on everything, fairy lights for bunting ----
const SNOW = '#f8fcff', COLD = '#cfe0f2'; // and its shaded side
// Snow lying along the top of something from l to r at height y: `t` deep, hanging `d` over the edge.
function snow(ctx, l, r, y, t, d, seed = 1, outline = 0) {
  const n = Math.max(2, Math.round((r - l) / 0.45)), w = (r - l) / n, e = Math.min(0.14, t * 0.7);
  const lay = (c, d, edge) => {
    ctx.beginPath(); ctx.moveTo(l - 0.05, y); ctx.quadraticCurveTo(l - 0.05, y + t, l + e, y + t);
    ctx.quadraticCurveTo((l + r) / 2, y + t * 1.35, r - e, y + t); ctx.quadraticCurveTo(r + 0.05, y + t, r + 0.05, y);
    for (let k = n; k > 0; k--) ctx.quadraticCurveTo(l + (k - 0.5) * w, y - d * (0.5 + rnd(k, seed) * 2), l + (k - 1) * w - (k === 1 ? 0.05 : 0), y);
    ctx.closePath();
    if (edge) { ctx.strokeStyle = O; ctx.lineWidth = edge; ctx.stroke(); }
    ctx.fillStyle = c; ctx.fill();
  };
  lay(COLD, d, outline); lay(SNOW, d * 0.55, 0);
}
function icicles(ctx, l, r, y, seed) { for (let k = 0, x = l + 0.1; x < r; k++, x += 0.2 + rnd(k, seed) * 0.5) { const d = 0.14 + rnd(k, seed + 1) * 0.3; shape(ctx, '#dcf0fb', [x - 0.05, y, x + 0.05, y, x, y - d]); } }
// A drift on the ground.
function drift(ctx, x, w, h) { for (const [c, k] of [[COLD, 1], [SNOW, 0.8]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - w, 0); ctx.quadraticCurveTo(x - w * 0.45, h * 1.7 * k, x + w * 0.1, h * k); ctx.quadraticCurveTo(x + w * 0.6, h * 0.9 * k, x + w, 0); ctx.closePath(); ctx.fill(); } }
function fir(ctx, x, y, s, { green = '#7fa892', edge = 0, bulbs = false } = {}) {
  if (edge) box(ctx, '#8a5a36', x - 0.14 * s, y, 0.28 * s, 0.5 * s, edge); else rect(ctx, '#8d6f64', x - 0.12 * s, y, 0.24 * s, 0.5 * s);
  for (let k = 0; k < 3; k++) {
    const b = y + (0.4 + k * 0.72) * s, w = (1 - k * 0.24) * s, t = b + 1.15 * s;
    shape(ctx, green, [x - w, b, x + w, b, x, t], edge);
    shape(ctx, SNOW, [x - w * 0.42, b + 0.667 * s, x - w * 0.2, b + 0.56 * s, x, b + 0.68 * s, x + w * 0.2, b + 0.54 * s, x + w * 0.42, b + 0.667 * s, x, t]);
    if (bulbs) for (let j = 0; j < 4 - k; j++) disc(ctx, BULBS[(j + k) % 5], x + (j - (3 - k) / 2) * 0.46 * s, b + (0.2 + (j % 2) * 0.12) * s, 0.085 * s);
  }
}
function wreath(ctx, x, y, r) {
  for (let k = 0; k < 10; k++) disc(ctx, k % 2 ? '#5f9468' : '#6fa676', x + Math.cos((k / 10) * TAU) * r, y + Math.sin((k / 10) * TAU) * r, r * 0.42);
  for (let k = 0; k < 4; k++) disc(ctx, '#e8604f', x + Math.cos(k * 1.6 + 0.4) * r, y + Math.sin(k * 1.6 + 0.4) * r, r * 0.17);
  for (const s of [-1, 1]) shape(ctx, '#e8604f', [x, y - r, x + s * r * 0.75, y - r * 0.65, x + s * r * 0.75, y - r * 1.35]);
}
function snowman(ctx, x) {
  shade(ctx, x, 0.8);
  for (const s of [-1, 1]) { line(ctx, O, 0.15, x + s * 0.4, 1.35, x + s * 0.95, 1.75); line(ctx, '#8a5a36', 0.07, x + s * 0.4, 1.35, x + s * 0.95, 1.75); }
  for (const [y, r] of [[0.58, 0.64], [1.35, 0.46], [1.95, 0.36]]) { disc(ctx, O, x, y, r + 0.06); disc(ctx, COLD, x, y, r); disc(ctx, SNOW, x - r * 0.1, y + r * 0.1, r * 0.86); }
  box(ctx, '#e8604f', x - 0.38, 1.6, 0.76, 0.16, 0.1); box(ctx, '#e8604f', x + 0.12, 1.15, 0.18, 0.5, 0.1); rect(ctx, '#ffd9a8', x + 0.12, 1.22, 0.18, 0.07);
  for (const s of [-1, 1]) disc(ctx, O, x + 0.04 + s * 0.13, 2.05, 0.045);
  shape(ctx, '#f39a42', [x + 0.04, 2, x + 0.04, 1.88, x + 0.42, 1.92], 0.07);
  for (const y of [1.2, 1.42]) disc(ctx, O, x, y, 0.05);
  box(ctx, '#4a4866', x - 0.25, 2.3, 0.5, 0.4, 0.1); rect(ctx, '#62b5ae', x - 0.25, 2.33, 0.5, 0.11); box(ctx, '#4a4866', x - 0.42, 2.22, 0.84, 0.1, 0.1); snow(ctx, x - 0.24, x + 0.24, 2.7, 0.09, 0.03, 4, 0.08);
}
const BULBS = ['#f0483e', '#ffc21f', '#35b15a', '#2f8df0', '#ee62b0'];
// The string between two lamp posts: how far along (0 to 1), to where.
const string = (a, b, k) => [a + (b - a) * k, 7.3 - 3 * k * (1 - k)];
const STRUNG = 13; // bulbs on each

// Where things are that the moving pictures go with (bazaar.js decor), in map units.
const HOUSE = 6.6; // from one cottage to the next
const houses = (end) => Array.from({ length: Math.ceil((end * 2 + 1) / HOUSE) }, (_, i) => {
  const w = 5.5 + rnd(i) * 0.5, h = 4.9 + rnd(i, 2) * 0.9;
  return { i, x: -end + 2 + i * HOUSE, w, h, l: -end + 2 + i * HOUSE - w / 2 };
});
const posts = (stalls) => [stalls[0].x - 5.45, ...stalls.slice(1).map((s) => s.x - 4.25), stalls.at(-1).x + 5.45];
export function hangings({ stalls, platforms }) {
  const end = platforms[0].hw;
  return {
    end,
    chimneys: houses(end).filter(({ i }) => i % 2 === 0).map(({ l, w, h }) => [l + w * 0.72, h + 3.7]),
    lamps: posts(stalls).map((x) => [x, 6.5]),
    bulbs: winter() ? posts(stalls).slice(1).flatMap((b, i) => Array.from({ length: STRUNG }, (_, k) => { const [x, y] = string(posts(stalls)[i], b, (k + 0.5) / STRUNG); return [x, y - 0.17, k % 5]; })) : [],
    lanterns: stalls.map(({ x }) => [x + LANTERN.x, LANTERN.y - 0.3]),
    pigeons: stalls.flatMap(({ x }, i) => (i % 2 ? [] : [[x - 2.75, -0.12, 1], [x + 2.6, -0.12, -1]])),
  };
}
const LANTERN = { x: 1.15, y: 3.85 }; // hung inside each stall

// ---- the village behind ----
// (no outlines and softer colours than the stalls, which is what keeps it behind them)
const WALLS = ['#f0d9b5', '#e3c9b4', '#d8ddc4', '#efd0a8'], ROOFS = [['#c4685a', '#b25a50'], ['#6f7fa6', '#62719a'], ['#c98a55', '#b87a4a']];
function cottage(ctx, { x, i, w, h, l }) {
  const wall = WALLS[i % 4], [roof, tile] = ROOFS[i % 3], beam = '#9a6c52';
  rect(ctx, wall, l, 0, w, h);
  for (let k = 0; k < 5; k++) { ctx.fillStyle = 'rgba(255, 255, 255, 0.2)'; ctx.beginPath(); ctx.ellipse(l + 0.6 + rnd(i, k + 3) * (w - 1.2), 1.3 + rnd(i, k + 9) * (h - 1.8), 0.5, 0.13, 0, 0, TAU); ctx.fill(); }
  rect(ctx, '#a79a9c', l, 0, w, 0.9); // stone foot
  for (let r = 0; r < 2; r++) for (let k = 0; k < 7; k++) { ctx.fillStyle = k % 2 === r ? '#b8abaa' : '#9b8f94'; ctx.beginPath(); ctx.roundRect(l + 0.06 + (k * (w - 0.1)) / 7, 0.06 + r * 0.42, (w - 0.1) / 7 - 0.08, 0.34, 0.08); ctx.fill(); }
  for (const k of [0, 1]) rect(ctx, beam, l + k * (w - 0.24), 0.9, 0.24, h - 0.9);
  rect(ctx, beam, l, 3.1, w, 0.22); rect(ctx, beam, l, h - 0.22, w, 0.22);
  for (const s of [0, 1]) line(ctx, beam, 0.18, l + 0.2 + s * (w - 0.4), 3.2, l + w * (s ? 0.82 : 0.18), h - 0.2);
  // chimney, then the roof in rows of round tiles
  const cx = l + w * 0.72;
  rect(ctx, '#b87a62', cx - 0.38, h + 1.6, 0.76, 2); for (let k = 0; k < 4; k++) rect(ctx, '#cf937a', cx - 0.34 + (k % 2) * 0.34, h + 2 + k * 0.38, 0.32, 0.16); rect(ctx, '#8c6a66', cx - 0.5, h + 3.5, 1, 0.22);
  rect(ctx, 'rgba(90, 50, 60, 0.18)', l, h - 0.4, w, 0.4); // under the eaves
  shape(ctx, roof, [l - 0.6, h, l + w + 0.6, h, l + w - 0.8, h + 2.6, l + 0.8, h + 2.6]);
  for (let r = 0; r < 4; r++) {
    const y = h + 0.08 + r * 0.65, a = l - 0.56 + r * 0.35, n = 11 - r, tw = (w + 1.12 - r * 0.7) / n;
    for (let k = 0; k < n; k++) { ctx.fillStyle = (k + r) % 2 ? tile : roof; ctx.beginPath(); ctx.arc(a + (k + 0.5) * tw, y + 0.3, tw / 2, Math.PI, TAU); ctx.fill(); if (rnd(k + r * 11, i) > 0.82) { ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'; ctx.fill(); } }
    if (r) rect(ctx, 'rgba(70, 36, 56, 0.1)', a + 0.1, y + 0.28, w + 0.92 - r * 0.7, 0.09);
  }
  rect(ctx, tile, l + 0.7, h + 2.5, w - 1.4, 0.2);
  const cold = winter();
  if (cold) { // the roof is white but for a few rows of tiles
    const edge = (c, drop) => {
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(l + 0.6, h + 2.78); ctx.lineTo(l + w - 0.6, h + 2.78);
      const y = h + 1.85, a = l + w - 0.34, b = l + 0.34, n = 9; ctx.lineTo(a + 0.06, y);
      for (let k = n; k > 0; k--) ctx.quadraticCurveTo(b + ((a - b) * (k - 0.5)) / n, y - drop * (0.4 + rnd(k, i + 3) * 1.8), b + ((a - b) * (k - 1)) / n, y);
      ctx.closePath(); ctx.fill();
    };
    edge('#bfd3e8', 0.62); edge('#e4eef8', 0.4); // (bluer than the stalls' snow, so it stays behind them)
    for (const [a, y, b] of [[0.28, 2.35, 0.2], [0.5, 2.12, 0.14], [0.22, 2.02, 0.1]]) line(ctx, '#cfdeee', 0.07, l + w * a, h + y, l + w * (a + b), h + y);
    snow(ctx, l - 0.6, l + w + 0.6, h + 0.02, 0.2, 0.1, i + 2); icicles(ctx, l - 0.4, l + w + 0.4, h - 0.02, i + 1); snow(ctx, cx - 0.52, cx + 0.52, h + 3.72, 0.2, 0.1, i);
  }
  // a dormer on every other one
  if (i % 2) {
    const dx = l + w * 0.38;
    rect(ctx, wall, dx - 0.55, h + 0.5, 1.1, 1.05); shape(ctx, tile, [dx - 0.85, h + 1.45, dx + 0.85, h + 1.45, dx, h + 2.25]);
    rect(ctx, beam, dx - 0.36, h + 0.62, 0.72, 0.76); rect(ctx, '#ffdf96', dx - 0.28, h + 0.7, 0.56, 0.6); rect(ctx, beam, dx - 0.03, h + 0.7, 0.06, 0.6);
    if (cold) { shape(ctx, SNOW, [dx - 0.9, h + 1.45, dx - 0.62, h + 1.5, dx, h + 2.02, dx + 0.62, h + 1.5, dx + 0.9, h + 1.45, dx, h + 2.38]); snow(ctx, dx - 0.4, dx + 0.4, h + 0.62, 0.08, 0.04, i); }
  }
  // lit windows with shutters, and a flower box
  const shut = ['#5f9a9b', '#7b8fc0', '#83a86c'][(i + 1) % 3];
  for (const k of [0.25, 0.75]) {
    const wx = l + w * k, wy = 3.6;
    for (const s of [-1, 1]) { rect(ctx, shut, wx + s * 0.75 - 0.2, wy, 0.4, 1.1); for (let j = 0; j < 4; j++) rect(ctx, 'rgba(30, 40, 70, 0.16)', wx + s * 0.75 - 0.14, wy + 0.14 + j * 0.24, 0.28, 0.06); }
    rect(ctx, beam, wx - 0.55, wy - 0.06, 1.1, 1.22); rect(ctx, '#ffdf96', wx - 0.45, wy + 0.04, 0.9, 1); rect(ctx, '#fff0c4', wx - 0.45, wy + 0.04, 0.9, 0.42);
    rect(ctx, beam, wx - 0.04, wy, 0.08, 1.1); rect(ctx, beam, wx - 0.45, wy + 0.5, 0.9, 0.08);
    rect(ctx, '#a06a4a', wx - 0.6, wy - 0.3, 1.2, 0.26);
    for (let j = 0; j < 6; j++) disc(ctx, '#7aa864', wx - 0.5 + j * 0.2, wy - 0.02, 0.12);
    for (let j = 0; j < 5; j++) if (!cold) disc(ctx, ['#ee8090', '#f7cf68', '#e3a2e6'][(i + j) % 3], wx - 0.42 + j * 0.21, wy + 0.06, 0.1);
    if (cold) { snow(ctx, wx - 0.58, wx + 0.58, wy - 0.02, 0.15, 0.08, i + k * 8); for (const j of [-0.36, 0, 0.36]) disc(ctx, '#e8604f', wx + j, wy + 0.02, 0.06); snow(ctx, wx - 0.58, wx + 0.58, wy + 1.14, 0.1, 0.04, i); }
  }
  // the front door, under a little sign of its own
  const dx = l + w * 0.5;
  ctx.beginPath(); ctx.moveTo(dx - 0.58, 0); ctx.lineTo(dx - 0.58, 1.8); ctx.arc(dx, 1.8, 0.58, Math.PI, 0, true); ctx.lineTo(dx + 0.58, 0); ctx.closePath(); ctx.fillStyle = beam; ctx.fill();
  ctx.beginPath(); ctx.moveTo(dx - 0.46, 0); ctx.lineTo(dx - 0.46, 1.8); ctx.arc(dx, 1.8, 0.46, Math.PI, 0, true); ctx.lineTo(dx + 0.46, 0); ctx.closePath(); ctx.fillStyle = shut; ctx.fill();
  for (const s of [-0.15, 0.15]) rect(ctx, 'rgba(30, 40, 70, 0.16)', dx + s - 0.02, 0, 0.04, 2.1); disc(ctx, '#f7cf68', dx + 0.3, 1.05, 0.07); if (cold) { wreath(ctx, dx, 1.66, 0.24); drift(ctx, dx - 0.7, 0.8, 0.2); }
  // ivy up one corner
  if (i % 3 !== 1) for (let k = 0; k < 22; k++) { const y = 0.5 + rnd(k, i + 4) * (h - 1), r = (1 - y / h) * 0.8 + 0.12; disc(ctx, (cold ? ['#86a594', SNOW, '#9ab5a6'] : ['#86b070', '#76a062', '#97bd7c'])[k % 3], l + w - 0.12 - rnd(k, i + 8) * r, y, 0.17 + rnd(k, 5) * 0.09); }
}
// What you see down the alleys between them: gardens.
function alley(ctx, x) {
  if (winter()) {
    rect(ctx, '#d7e4f0', x - 0.8, 0, 1.6, 5.4); fir(ctx, x + 0.3, 1.3, 1.05, { green: '#a2bfb8' }); fir(ctx, x - 0.3, 0.3, 1.2);
    for (let k = 0; k < 5; k++) rect(ctx, '#e3d6c8', x - 0.72 + k * 0.32, 0, 0.2, 1.15); rect(ctx, '#cfc0b2', x - 0.8, 0.72, 1.6, 0.13);
    for (let k = 0; k < 5; k++) snow(ctx, x - 0.74 + k * 0.32, x - 0.5 + k * 0.32, 1.15, 0.12, 0.05, k); drift(ctx, x, 0.95, 0.3);
    return;
  }
  rect(ctx, '#c9dcc0', x - 0.8, 0, 1.6, 5.4);
  for (const [dx, y, r, c] of [[0, 3.9, 0.95, '#8fb87d'], [-0.4, 3.1, 0.75, '#7fab70'], [0.4, 3, 0.75, '#9ac287'], [0, 1.1, 0.9, '#7fab70']]) disc(ctx, c, x + dx, y, r);
  for (let k = 0; k < 5; k++) { rect(ctx, '#f3e6cf', x - 0.72 + k * 0.32, 0, 0.2, 1.15); shape(ctx, '#f3e6cf', [x - 0.72 + k * 0.32, 1.15, x - 0.52 + k * 0.32, 1.15, x - 0.62 + k * 0.32, 1.32]); } rect(ctx, '#e0cfb2', x - 0.8, 0.72, 1.6, 0.13);
}

// ---- the stalls ----
const LOOK = {
  offers: { cloth: ['#e2574c', '#fff1dc'], wood: '#a9713f' },
  weapons: { cloth: ['#4f9d58', '#f4ecd0'], wood: '#9a6a3c' },
  cosmetics: { cloth: ['#8a5fd0', '#f6e6ff'], wood: '#a1693f' },
  market: { cloth: ['#e0883a', '#f3d9a4', '#5aa6a0', '#c95d6b'], wood: '#8f6238' },
  coins: { cloth: ['#2f86d8', '#ffe08a'], wood: '#a5743f' },
};
const W = 2.9; // half the stall's width
export const COUNTER = 1.35; // its counter's height (the keepers stand behind it: ui/crowd.js)

const shade = (ctx, x, w) => { ctx.fillStyle = 'rgba(50, 30, 60, 0.24)'; ctx.beginPath(); ctx.ellipse(x, 0.03, w, 0.09, 0, 0, TAU); ctx.fill(); }; // where something stands
function stallBack(ctx, x, { wood, cloth }) {
  shade(ctx, x, W + 0.5);
  // the back is boarded up, and darker the further in (a cloth hangs across the top)
  for (let k = 0; k < 8; k++) rect(ctx, k % 2 ? '#7d5a4c' : '#866152', x - W + 0.2 + (k * (W * 2 - 0.4)) / 8, 0, (W * 2 - 0.4) / 8, 4.5);
  rect(ctx, 'rgba(58, 28, 52, 0.28)', x - W + 0.2, 0, W * 2 - 0.4, 4.5); rect(ctx, 'rgba(58, 28, 52, 0.3)', x - W + 0.2, 3.7, W * 2 - 0.4, 0.8);
  for (const s of [-1, 1]) { box(ctx, wood, x + s * (W - 0.15) - 0.14, 0, 0.28, 4.5, 0.1); rect(ctx, 'rgba(255, 226, 170, 0.28)', x + s * (W - 0.15) - 0.14, 0, 0.08, 4.5); shape(ctx, cloth[0], [x + s * (W - 0.32), 4.2, x + s * (W - 1), 4.2, x + s * (W - 0.42), 3.3], 0.08); }
  for (const s of [-1, 1]) shape(ctx, '#8a5a36', [x + s * 2.2, 3, x + s * 2, 3, x + s * 2.2, 2.72], 0.06);
  box(ctx, '#a8713f', x - W + 0.3, 3, W * 2 - 0.6, 0.14, 0.08); // a shelf
  // a lantern (its light is a picture: bazaar.js)
  const lx = x + LANTERN.x, ly = LANTERN.y;
  line(ctx, O, 0.06, lx, 4.4, lx, ly); box(ctx, '#ffe39a', lx - 0.15, ly - 0.5, 0.3, 0.4, 0.09); ctx.beginPath(); ctx.ellipse(lx, ly - 0.32, 0.05, 0.12, 0, 0, TAU); ctx.fillStyle = '#ff9a32'; ctx.fill();
  shape(ctx, '#4a4152', [lx - 0.22, ly - 0.1, lx + 0.22, ly - 0.1, lx, ly + 0.1]); rect(ctx, '#4a4152', lx - 0.2, ly - 0.56, 0.4, 0.08);
}
function counter(ctx, x, { wood, cloth }) {
  box(ctx, wood, x - W, 0.06, W * 2, COUNTER - 0.2, 0.12);
  for (let k = 0; k < 8; k++) { const px = x - W + (k * W) / 4; rect(ctx, k % 2 ? 'rgba(255, 220, 160, 0.14)' : 'rgba(70, 34, 30, 0.08)', px, 0.06, W / 4, COUNTER - 0.2); if (k) rect(ctx, 'rgba(60, 28, 20, 0.4)', px - 0.025, 0.06, 0.05, COUNTER - 0.2); line(ctx, 'rgba(70, 34, 20, 0.25)', 0.035, px + 0.2, 0.3 + rnd(k, 3) * 0.3, px + 0.2 + rnd(k, 4) * 0.3, 0.3 + rnd(k, 3) * 0.3); }
  // a cloth over the front, in the stall's colours
  const n = 12, cw = (W * 2) / n;
  for (let k = 0; k < n; k++) { const l = x - W + k * cw; shape(ctx, O, [l - 0.04, COUNTER - 0.1, l + cw + 0.04, COUNTER - 0.1, l + cw / 2, COUNTER - 0.56]); }
  for (let k = 0; k < n; k++) { const l = x - W + k * cw; shape(ctx, cloth[k % cloth.length], [l + 0.02, COUNTER - 0.1, l + cw - 0.02, COUNTER - 0.1, l + cw / 2, COUNTER - 0.47]); }
  box(ctx, '#dba768', x - W - 0.14, COUNTER - 0.16, W * 2 + 0.28, 0.2, 0.1); rect(ctx, '#f0c48a', x - W - 0.14, COUNTER - 0.02, W * 2 + 0.28, 0.06);
}
function awning(ctx, x, { cloth }) {
  const n = 8, y0 = 4.1, y1 = 5.3, top = W - 0.5, low = W + 0.35;
  const at = (k, half) => x - half + (k / n) * half * 2;
  shape(ctx, cloth[0], [x - low, y0, x + low, y0, x + top, y1, x - top, y1], 0.2);
  for (let k = 0; k < n; k++) {
    const c = cloth[k % cloth.length], a = at(k, low), b = at(k + 1, low);
    shape(ctx, c, [a, y0, b, y0, at(k + 1, top), y1, at(k, top), y1]);
    ctx.beginPath(); ctx.arc((a + b) / 2, y0, (b - a) / 2, Math.PI, TAU); ctx.strokeStyle = O; ctx.lineWidth = 0.1; ctx.stroke(); ctx.fillStyle = c; ctx.fill();
  }
  // the seams, the shade where it turns down, and the pole along the top
  for (let k = 1; k < n; k++) line(ctx, 'rgba(60, 24, 50, 0.16)', 0.05, at(k, low), y0, at(k, top), y1);
  shape(ctx, 'rgba(60, 24, 50, 0.13)', [x - low, y0, x + low, y0, x + low - 0.1, y0 + 0.16, x - low + 0.1, y0 + 0.16]);
  shape(ctx, 'rgba(255, 255, 255, 0.2)', [x - top - 0.2, y1 - 0.28, x + top + 0.2, y1 - 0.28, x + top, y1, x - top, y1]);
  line(ctx, O, 0.26, x - top - 0.1, y1 + 0.03, x + top + 0.1, y1 + 0.03); line(ctx, '#c98c50', 0.13, x - top - 0.1, y1 + 0.03, x + top + 0.1, y1 + 0.03);
  for (const s of [-1, 1]) { disc(ctx, O, x + s * (top + 0.16), y1 + 0.03, 0.19); disc(ctx, '#ffd23f', x + s * (top + 0.16), y1 + 0.03, 0.13); }
  if (winter()) { snow(ctx, x - top - 0.12, x + top + 0.12, y1 + 0.02, 0.2, 0.24, x, 0.16); for (const s of [-1, 1]) icicles(ctx, x + s * 2.4 - 0.7, x + s * 2.4 + 0.7, y0 - 0.36, x + s); }
}
function crate(ctx, x, y, s, wood = '#c98d48', frame = '#8a5a2a') {
  box(ctx, wood, x, y, s, s, 0.1);
  for (const k of [0.36, 0.64]) rect(ctx, 'rgba(60, 28, 20, 0.2)', x, y + s * k - 0.02, s, 0.04);
  line(ctx, frame, s * 0.13, x + s * 0.12, y + s * 0.12, x + s * 0.88, y + s * 0.88);
  ctx.strokeStyle = frame; ctx.lineWidth = s * 0.13; ctx.strokeRect(x + s * 0.08, y + s * 0.08, s * 0.84, s * 0.84);
  rect(ctx, 'rgba(255, 240, 200, 0.3)', x, y + s * 0.94, s, s * 0.06);
  for (const a of [0.08, 0.92]) for (const b of [0.08, 0.92]) disc(ctx, 'rgba(40, 24, 30, 0.6)', x + s * a, y + s * b, s * 0.028);
}
export function barrel(ctx, x, y = 0, s = 1) {
  shape(ctx, '#9b6a3a', [x - 0.42 * s, y, x + 0.42 * s, y, x + 0.54 * s, y + 0.6 * s, x + 0.42 * s, y + 1.2 * s, x - 0.42 * s, y + 1.2 * s, x - 0.54 * s, y + 0.6 * s], 0.09);
  for (const k of [-0.2, 0.04, 0.26]) line(ctx, 'rgba(60, 30, 20, 0.3)', 0.04 * s, x + k * s, y + 0.06 * s, x + k * s * 1.2, y + 0.6 * s, x + k * s, y + 1.14 * s);
  shape(ctx, 'rgba(255, 226, 170, 0.24)', [x - 0.36 * s, y, x - 0.26 * s, y, x - 0.34 * s, y + 0.6 * s, x - 0.26 * s, y + 1.2 * s, x - 0.36 * s, y + 1.2 * s, x - 0.46 * s, y + 0.6 * s]);
  rect(ctx, '#5f6672', x - 0.48 * s, y + 0.24 * s, 0.96 * s, 0.1 * s); rect(ctx, '#5f6672', x - 0.48 * s, y + 0.86 * s, 0.96 * s, 0.1 * s);
}
// The sign over each awning: its picture says what the stall sells.
const SIGN = {
  offers(ctx, x, y) { ctx.strokeStyle = '#e2574c'; ctx.lineWidth = 0.11; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * 0.24, y - s * 0.22, 0.15, 0, TAU); ctx.stroke(); } line(ctx, '#e2574c', 0.11, x - 0.28, y - 0.32, x + 0.28, y + 0.32); },
  weapons(ctx, x, y) { for (const s of [-1, 1]) { line(ctx, '#5f6672', 0.12, x - s * 0.36, y - 0.34, x + s * 0.36, y + 0.38); line(ctx, '#8a5a2a', 0.12, x - s * 0.36, y - 0.02, x - s * 0.08, y - 0.26); } },
  cosmetics(ctx, x, y) { wheel(ctx, x, y, 0.42, 0.05); },
  market(ctx, x, y) { shape(ctx, '#c95d6b', [x - 0.42, y - 0.36, x + 0.42, y - 0.36, x + 0.3, y + 0.14, x - 0.3, y + 0.14]); ctx.beginPath(); ctx.arc(x, y + 0.12, 0.2, 0, Math.PI); ctx.strokeStyle = '#c95d6b'; ctx.lineWidth = 0.1; ctx.stroke(); },
  coins(ctx, x, y) { disc(ctx, '#c48a00', x, y, 0.42); disc(ctx, '#ffd23f', x, y, 0.35); disc(ctx, '#e0a800', x, y, 0.2); },
};
function sign(ctx, x, key) {
  for (const s of [-1, 1]) line(ctx, '#6d4726', 0.07, x + s * 0.6, 5.3, x + s * 0.6, 5.65);
  box(ctx, '#b57a48', x - 1.05, 5.55, 2.1, 1.25, 0.16); rect(ctx, '#f7e8c6', x - 0.92, 5.68, 1.84, 0.99); rect(ctx, 'rgba(120, 70, 40, 0.18)', x - 0.92, 6.59, 1.84, 0.08);
  for (const sx of [-1, 1]) for (const y of [5.615, 6.735]) disc(ctx, '#ffd23f', x + sx * 0.985, y, 0.05);
  SIGN[key]?.(ctx, x, 6.17);
  if (winter()) snow(ctx, x - 1.08, x + 1.08, 6.82, 0.17, 0.12, x + 3, 0.14);
}
const SLICES = ['#b9c0c9', '#5fc46a', '#3d9be8', '#a45fe0', '#f5c518', '#e2574c', '#5fc46a', '#3d9be8'];
function wheel(ctx, x, y, r, edge = 0.1) {
  disc(ctx, O, x, y, r + edge);
  SLICES.forEach((c, i) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, (i / 8) * TAU, ((i + 1) / 8) * TAU); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); });
  disc(ctx, '#f3e2bd', x, y, r * 0.2);
}
const coins = (ctx, x, y, n) => { for (let j = 0; j < n; j++) { box(ctx, j % 2 ? '#ffd23f' : '#f2bd2a', x - 0.2, y + j * 0.11, 0.4, 0.1, 0.05); } };
const card = (ctx, x, y, c) => { box(ctx, c, x - 0.28, y, 0.56, 0.8, 0.08); disc(ctx, 'rgba(255, 255, 255, 0.85)', x, y + 0.4, 0.13); };

// Baskets of things standing about: `c` the colours of what's in them.
function basket(ctx, x, y, c, s = 1) {
  for (const [dx, dy] of [[-0.3, 0.46], [0.3, 0.46], [0, 0.5], [-0.16, 0.64], [0.16, 0.64]]) disc(ctx, O, x + dx * s, y + dy * s, 0.23 * s);
  [[-0.3, 0.46], [0.3, 0.46], [0, 0.5], [-0.16, 0.64], [0.16, 0.64]].forEach(([dx, dy], i) => { disc(ctx, c[i % c.length], x + dx * s, y + dy * s, 0.18 * s); disc(ctx, 'rgba(255, 255, 255, 0.45)', x + (dx - 0.06) * s, y + (dy + 0.07) * s, 0.045 * s); });
  shape(ctx, '#cf9a58', [x - 0.55 * s, y + 0.44 * s, x + 0.55 * s, y + 0.44 * s, x + 0.42 * s, y, x - 0.42 * s, y], 0.1);
  for (let k = -2; k <= 2; k++) line(ctx, '#a8743c', 0.05 * s, x + k * 0.18 * s, y + 0.06 * s, x + k * 0.22 * s, y + 0.4 * s); line(ctx, '#a8743c', 0.05 * s, x - 0.46 * s, y + 0.22 * s, x + 0.46 * s, y + 0.22 * s);
}
function present(ctx, x, y, s, c, ribbon) { box(ctx, c, x - s / 2, y, s, s * 0.8, 0.08); rect(ctx, ribbon, x - s * 0.08, y, s * 0.16, s * 0.8); rect(ctx, ribbon, x - s / 2, y + s * 0.36, s, s * 0.13); for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + k * s * 0.14, y + s * 0.88, s * 0.15, s * 0.09, k * 0.5, 0, TAU); ctx.strokeStyle = O; ctx.lineWidth = 0.07; ctx.stroke(); ctx.fillStyle = ribbon; ctx.fill(); } }
function potion(ctx, x, y, c) { rect(ctx, O, x - 0.1, y + 0.36, 0.2, 0.24); disc(ctx, O, x, y + 0.24, 0.26); disc(ctx, c, x, y + 0.24, 0.2); rect(ctx, '#dff1f5', x - 0.05, y + 0.4, 0.1, 0.14); disc(ctx, 'rgba(255, 255, 255, 0.6)', x - 0.07, y + 0.3, 0.05); rect(ctx, '#a8713f', x - 0.07, y + 0.53, 0.14, 0.09); }

const GOODS = {
  offers(ctx, x) {
    [-2.3, -1.65, -1, 1.1, 1.75, 2.4].forEach((dx, i) => card(ctx, x + dx, COUNTER + 0.04, i % 2 ? '#3c9cf5' : '#2a72d4'));
    [-2.1, -1.15, 0.1, 2.1].forEach((dx, i) => present(ctx, x + dx, 3.16, 0.56, ['#e0707c', '#62b5ae', '#f09a4c', '#9a70e0'][i], ['#fff1dc', '#ffd23f', '#fff1dc', '#ffd23f'][i]));
    shade(ctx, x + 3.8, 1); basket(ctx, x + 3.5, 0, ['#e8604f', '#f07a5c']); basket(ctx, x + 4.5, 0, ['#f7cf68', '#f2b84a'], 0.85);
    if (!winter()) { shade(ctx, x - 3.6, 0.6); present(ctx, x - 3.6, 0.02, 0.95, '#62b5ae', '#ffd23f'); } // (the snowman stands here)
  },
  weapons(ctx, x) {
    crate(ctx, x - 2.5, COUNTER + 0.04, 0.85); crate(ctx, x + 1.1, COUNTER + 0.04, 0.8, '#b5e388', '#d07a44'); crate(ctx, x + 2, COUNTER + 0.04, 0.8, '#f4eedf', '#e2b94f');
    shade(ctx, x - 4, 1.2); crate(ctx, x - 4.7, 0, 1.25); crate(ctx, x - 3.35 - 0.1, 0, 1.05, '#a33339', '#d4525a'); crate(ctx, x - 4.35, 1.25, 1, '#b5e388', '#d07a44');
    for (const dx of [-1.9, -0.5, 2]) { line(ctx, O, 0.24, x + dx - 0.5, 3.25, x + dx + 0.4, 3.75); line(ctx, '#d5dbe4', 0.14, x + dx - 0.5, 3.25, x + dx + 0.4, 3.75); line(ctx, O, 0.24, x + dx - 0.7, 3.14, x + dx - 0.46, 3.27); line(ctx, '#b57a48', 0.14, x + dx - 0.7, 3.14, x + dx - 0.46, 3.27); }
    // a barrel of spears and an axe, and a shield leaning on it
    const bx = x + 3.85; shade(ctx, bx, 0.8);
    for (const [dx, t] of [[-0.3, -0.12], [0.02, 0.04]]) { line(ctx, O, 0.17, bx + dx, 1, bx + dx + t * 2, 2.35); line(ctx, '#b57a48', 0.08, bx + dx, 1, bx + dx + t * 2, 2.35); shape(ctx, '#d5dbe4', [bx + dx + t * 2 - 0.14, 2.3, bx + dx + t * 2 + 0.14, 2.3, bx + dx + t * 2.4, 2.72], 0.1); }
    line(ctx, O, 0.17, bx + 0.3, 1, bx + 0.42, 2.3); line(ctx, '#b57a48', 0.08, bx + 0.3, 1, bx + 0.42, 2.3); shape(ctx, '#d5dbe4', [bx + 0.4, 1.95, bx + 0.43, 2.28, bx + 0.82, 2.42, bx + 0.78, 1.75], 0.1);
    barrel(ctx, bx);
    disc(ctx, O, x + 4.6, 0.52, 0.53); disc(ctx, '#e8604f', x + 4.6, 0.52, 0.45); disc(ctx, '#fff1dc', x + 4.6, 0.52, 0.31); disc(ctx, '#e8604f', x + 4.6, 0.52, 0.19); disc(ctx, '#ffd23f', x + 4.6, 0.52, 0.09);
  },
  cosmetics(ctx, x) {
    shade(ctx, x + 4.1, 0.9);
    line(ctx, O, 0.32, x + 3.5, 0.05, x + 4.1, 1.9, x + 4.7, 0.05); line(ctx, '#b57a48', 0.2, x + 3.5, 0.05, x + 4.1, 1.9, x + 4.7, 0.05);
    wheel(ctx, x + 4.1, 2, 1.15, 0.14); shape(ctx, '#fff', [x + 3.92, 3.45, x + 4.28, 3.45, x + 4.1, 3.02], 0.1);
    wheel(ctx, x - 2, COUNTER + 0.62, 0.5, 0.08); wheel(ctx, x + 1.9, COUNTER + 0.55, 0.44, 0.08);
    for (const [dx, c] of [[-2.1, '#f4a8d2'], [-1.4, '#8fd8ff'], [-0.7, '#ffe08a'], [0, '#b6f0a0'], [2.1, '#c8a8f5']]) potion(ctx, x + dx, 3.16, c);
    shade(ctx, x - 3.7, 0.7); // a hat stand
    line(ctx, O, 0.22, x - 3.7, 0.1, x - 3.7, 2.3); line(ctx, '#b57a48', 0.12, x - 3.7, 0.1, x - 3.7, 2.3); line(ctx, O, 0.22, x - 4.1, 0.08, x - 3.3, 0.08); line(ctx, '#b57a48', 0.12, x - 4.1, 0.08, x - 3.3, 0.08);
    box(ctx, '#4a4866', x - 4.02, 2.3, 0.64, 0.62, 0.1); rect(ctx, '#e8604f', x - 4.02, 2.36, 0.64, 0.14); box(ctx, '#4a4866', x - 4.25, 2.2, 1.1, 0.12, 0.1);
    line(ctx, O, 0.16, x - 3.7, 1.5, x - 4.25, 1.75); shape(ctx, '#8a5fd0', [x - 4.6, 1.6, x - 3.95, 1.6, x - 4.2, 2.1], 0.1);
  },
  // (what's listed right now stands on the counter and shelf: bazaar.js setGoods)
  market(ctx, x) {
    for (const [dx, c] of [[-2.3, '#62b5ae'], [-0.85, '#e0707c'], [0.2, '#f09a4c'], [2.3, '#9a70e0']]) { box(ctx, c, x + dx - 0.2, 3.16, 0.4, 0.42, 0.08); rect(ctx, 'rgba(255, 255, 255, 0.3)', x + dx - 0.15, 3.2, 0.07, 0.34); box(ctx, '#f7e3b4', x + dx - 0.15, 3.58, 0.3, 0.12, 0.06); }
    shade(ctx, x - 4.2, 1.1); barrel(ctx, x - 3.7); barrel(ctx, x - 4.7, 0, 0.85); basket(ctx, x - 3.7, 1.2, ['#8fbf62', '#e8604f', '#f7cf68'], 0.8);
    shape(ctx, '#e0707c', [x + 3, 0.02, x + 5.2, 0.02, x + 5, 0.22, x + 3.2, 0.22], 0.08); for (let k = 0; k < 5; k++) rect(ctx, '#f7e3b4', x + 3.35 + k * 0.38, 0.05, 0.1, 0.14); // a rug with odds and ends
    shape(ctx, '#f7e3b4', [x + 3.45, 0.24, x + 3.95, 0.24, x + 4.05, 0.6, x + 3.83, 0.82, x + 3.83, 1, x + 3.57, 1, x + 3.57, 0.82, x + 3.35, 0.6], 0.1); rect(ctx, '#3c9cf5', x + 3.42, 0.5, 0.56, 0.1);
    disc(ctx, O, x + 4.55, 0.52, 0.34); disc(ctx, '#62b5ae', x + 4.55, 0.52, 0.27); disc(ctx, 'rgba(255, 255, 255, 0.55)', x + 4.46, 0.62, 0.07);
  },
  coins(ctx, x) {
    [-2.4, -1.9, -1.4].forEach((dx, i) => coins(ctx, x + dx, COUNTER + 0.06, 3 + i * 2)); coins(ctx, x + 2.4, COUNTER + 0.06, 6); coins(ctx, x + 1.9, COUNTER + 0.06, 3);
    // a little chest, open
    shade(ctx, x + 4.05, 1); shape(ctx, '#c98c50', [x + 3.3, 0.95, x + 4.8, 0.95, x + 4.92, 1.4, x + 4.7, 1.68, x + 3.4, 1.68, x + 3.18, 1.4], 0.12); for (const k of [3.45, 4.45]) rect(ctx, '#f0b93e', x + k, 0.95, 0.2, 0.72);
    for (let k = 0; k < 9; k++) { const cx = x + 3.48 + (k % 5) * 0.28 + (k > 4 ? 0.14 : 0), cy = 0.82 + (k > 4 ? 0.18 : 0); disc(ctx, '#c48a00', cx, cy, 0.2); disc(ctx, '#ffd23f', cx, cy + 0.02, 0.16); }
    box(ctx, '#a5693a', x + 3.3, 0, 1.5, 0.75, 0.12); for (const k of [3.45, 4.45]) rect(ctx, '#f0b93e', x + k, 0, 0.2, 0.75); rect(ctx, '#f0b93e', x + 3.3, 0.65, 1.5, 0.1); rect(ctx, O, x + 3.92, 0.32, 0.26, 0.36); rect(ctx, '#ffd23f', x + 3.95, 0.35, 0.2, 0.3);
    for (const dx of [-1.9, -0.6, 2.1]) { // money bags
      ctx.beginPath(); ctx.ellipse(x + dx, 3.42, 0.32, 0.27, 0, 0, TAU); ctx.strokeStyle = O; ctx.lineWidth = 0.16; ctx.stroke(); ctx.fillStyle = '#d9b27c'; ctx.fill(); shape(ctx, '#d9b27c', [x + dx - 0.17, 3.9, x + dx + 0.17, 3.9, x + dx + 0.08, 3.66, x + dx - 0.08, 3.66], 0.08); rect(ctx, '#e8604f', x + dx - 0.12, 3.65, 0.24, 0.07); disc(ctx, '#ffd23f', x + dx, 3.41, 0.13);
    }
    shade(ctx, x - 3.6, 0.6); barrel(ctx, x - 3.6); coins(ctx, x - 3.75, 1.2, 5); coins(ctx, x - 3.4, 1.2, 3);
  },
};

export const street = {
  still: true, // (nothing here may depend on the time or the view, except the sky on the camera's x)
  hazard: null,
  rise: '#ffd23f',
  sky(ctx, engine, w, h) {
    const g = ctx.createLinearGradient(0, 0, 0, h * 0.75);
    const cold = winter();
    (cold ? [[0, '#6f9fd8'], [0.42, '#b4cdea'], [0.72, '#f3dfe6'], [1, '#fbd3c4']] : [[0, '#4a9be6'], [0.42, '#9ad3f2'], [0.72, '#ffe9c4'], [1, '#ffc890']]).forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // hills and far roofs, sliding by more slowly than the street
    const u = h / 100, cx = engine.camera?.view?.x ?? engine.camera?.x ?? 0;
    ctx.save();
    ctx.translate(w / 2 - cx * u * 0.3, 0);
    for (let i = -7; i <= 7; i++) { ctx.beginPath(); ctx.ellipse(i * 44 * u, 66 * u, 38 * u, (15 + rnd(i + 9) * 9) * u, 0, 0, TAU); ctx.fillStyle = cold ? (i % 2 ? '#dbe7f3' : '#e9f1f8') : i % 2 ? '#a9cdb0' : '#b9d8b4'; ctx.fill(); }
    for (let i = -5; i <= 5; i++) { // clouds
      const x = (i * 52 + rnd(i + 20) * 20) * u, y = (10 + rnd(i + 30) * 18) * u;
      for (const [c, drop] of [['#c6e0f2', 1.1], ['#e8f4fb', 0]]) { // (solid, so its puffs don't show through each other; a cooler underside)
        ctx.fillStyle = c; ctx.beginPath();
        for (const [dx, dy, r] of [[0, 0, 4], [5, -2, 5], [10, 0, 4], [-4, 1, 2.6], [14, 1, 2.6]]) { ctx.moveTo(x + (dx + r) * u, y + (dy + drop) * u); ctx.arc(x + dx * u, y + (dy + drop) * u, r * u, 0, TAU); }
        ctx.fill();
      }
    }
    ctx.restore();
  },
  back(ctx, map) {
    const { stalls, platforms } = map.arena, end = platforms[0].hw;
    const row = houses(end), cold = winter();
    for (const h of row) alley(ctx, h.x + HOUSE / 2);
    for (const h of row) cottage(ctx, h);
    rect(ctx, 'rgba(120, 92, 150, 0.13)', -end - 2, 0, end * 2 + 4, 3.1); // a little haze at street level: the stalls stand out from it
    // lamp posts between the stalls, with bunting strung from one to the next
    const poles = posts(stalls);
    poles.forEach((x, i) => {
      if (i && cold) {
        const at = (k) => string(poles[i - 1], x, k);
        for (const [c, w] of [[O, 0.1], ['#4f7a58', 0.05]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (let k = 0; k <= 16; k++) ctx[k ? 'lineTo' : 'moveTo'](...at(k / 16)); ctx.stroke(); }
        for (let k = 0; k < STRUNG; k++) { const [bx, by] = at((k + 0.5) / STRUNG); for (const [c, g] of [[O, 0.05], [BULBS[k % 5], 0]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(bx, by - 0.18, 0.1 + g, 0.15 + g, 0, 0, TAU); ctx.fill(); } rect(ctx, O, bx - 0.06, by - 0.07, 0.12, 0.09); disc(ctx, 'rgba(255, 255, 255, 0.65)', bx - 0.035, by - 0.13, 0.03); }
      } else if (i) {
        const a = poles[i - 1], n = 11, dip = (k) => 7.3 - 4 * 0.75 * (k / n) * (1 - k / n);
        ctx.strokeStyle = '#4a3b4e'; ctx.lineWidth = 0.05; ctx.beginPath();
        for (let k = 0; k <= n; k++) ctx[k ? 'lineTo' : 'moveTo'](a + ((x - a) * k) / n, dip(k));
        ctx.stroke();
        for (let k = 0; k < n; k++) {
          const px = a + ((x - a) * (k + 0.5)) / n, y = (dip(k) + dip(k + 1)) / 2;
          shape(ctx, ['#f0685c', '#ffd75a', '#62b56c', '#4a9be6', '#f09ac4'][k % 5], [px - 0.25, y, px + 0.25, y, px, y - 0.54], 0.1);
        }
      }
    });
    for (const x of poles) {
      const iron = '#4f5a78';
      shade(ctx, x, 0.5); box(ctx, iron, x - 0.09, 0, 0.18, 7.5, 0.1); rect(ctx, '#7482a6', x - 0.09, 0, 0.06, 7.4); box(ctx, iron, x - 0.28, 0, 0.56, 0.34, 0.1); box(ctx, iron, x - 0.18, 0.34, 0.36, 0.3, 0.08); disc(ctx, '#ffd23f', x, 7.55, 0.11);
      box(ctx, '#fff0b8', x - 0.26, 6.15, 0.52, 0.68, 0.12); ctx.beginPath(); ctx.ellipse(x, 6.42, 0.09, 0.2, 0, 0, TAU); ctx.fillStyle = '#ffb84a'; ctx.fill(); shape(ctx, iron, [x - 0.4, 6.83, x + 0.4, 6.83, x, 7.2], 0.1); box(ctx, iron, x - 0.3, 6.04, 0.6, 0.12, 0.08);
      // flower baskets on its arms
      line(ctx, O, 0.13, x - 0.85, 5.5, x + 0.85, 5.5); line(ctx, iron, 0.06, x - 0.85, 5.5, x + 0.85, 5.5);
      for (const s of [-1, 1]) {
        const bx = x + s * 0.72; line(ctx, O, 0.04, bx - 0.3, 5, bx, 5.48, bx + 0.3, 5);
        for (let k = 0; k < 7; k++) disc(ctx, O, bx - 0.36 + k * 0.12, 5 + (k % 2) * 0.1, 0.17); for (let k = 0; k < 7; k++) disc(ctx, (cold ? ['#5f9468', '#e8604f', '#6fa676', '#5f9468'] : ['#7cb069', '#f28fb2', '#8fc07a', '#ffd75a'])[(k + (s > 0)) % 4], bx - 0.36 + k * 0.12, 5 + (k % 2) * 0.1, 0.125);
        shape(ctx, '#b57a48', [bx - 0.34, 4.94, bx + 0.34, 4.94, bx + 0.18, 4.62, bx - 0.18, 4.62], 0.09);
        if (cold) snow(ctx, bx - 0.3, bx + 0.3, 5.13, 0.1, 0.06, x + s, 0.08);
      }
      if (cold) { snow(ctx, x - 0.3, x + 0.3, 6.95, 0.2, 0.08, x, 0.1); drift(ctx, x, 1, 0.28); }
    }
    for (const { key, x } of stalls) {
      const look = LOOK[key];
      stallBack(ctx, x, look); counter(ctx, x, look); GOODS[key]?.(ctx, x); awning(ctx, x, look); sign(ctx, x, key);
      if (cold) for (const s of [-1, 1]) drift(ctx, x + s * W, 0.85, 0.22);
    }
    if (cold) { snowman(ctx, stalls[0].x - 4.45); const x = stalls.at(-1).x + 6.9; shade(ctx, x, 1.2); fir(ctx, x, 0, 1.5, { green: '#4f9a68', edge: 0.14, bulbs: true }); disc(ctx, O, x, 4.45, 0.27); disc(ctx, '#ffd23f', x, 4.45, 0.2); drift(ctx, x, 1.3, 0.25); }
  },
  platform(ctx, p) {
    const x0 = p.x - p.hw, top = p.y + p.hh, w = p.hw * 2;
    if (p.hw < 1) { rect(ctx, '#6d6470', x0, p.y - p.hh, w, p.hh * 2); return; }
    rect(ctx, '#857488', x0, p.y - p.hh, w, p.hh * 2);
    const cold = winter(), stones = cold ? ['#b3b6cc', '#a6a9c2', '#c0c2d4', '#adb2ca'] : ['#c4b6b8', '#b5a8b2', '#d2c2b8', '#bfb2c0'];
    // cobbles, in rows that darken towards the bottom
    for (let r = 0; r < 4; r++) {
      const y = top - 0.5 - r * 0.5;
      for (let x = x0 + (r % 2 ? -0.4 : 0), i = 0; x < x0 + w; i++) {
        const cw = 0.7 + rnd(i, r + 3) * 0.5, l = Math.max(x0, x + 0.04), e = Math.min(x0 + w, x + cw - 0.04);
        if (e > l) { ctx.fillStyle = stones[Math.floor(rnd(i, r + 7) * 4)]; ctx.beginPath(); ctx.roundRect(l, y + 0.04, e - l, 0.42, 0.14); ctx.fill(); if (e - l > 0.4) { rect(ctx, 'rgba(255, 246, 230, 0.4)', l + 0.12, y + 0.38, e - l - 0.24, 0.05); if (cold) { if (rnd(i, r + 2) > 0.6) rect(ctx, SNOW, l + 0.06, y + 0.4, (e - l) * 0.7, 0.08); } else if (rnd(i, r + 2) > 0.86) for (const k of [-0.07, 0, 0.07]) line(ctx, '#86b070', 0.05, l, y + 0.02, l + k, y + 0.2); } }
        x += cw;
      }
      rect(ctx, `rgba(40, 30, 60, ${0.12 * r})`, x0, y, w, 0.5);
    }
    if (!cold) { rect(ctx, '#e6d8cc', x0, top - 0.06, w, 0.06); return; }
    // trodden snow
    for (const [c, d] of [[COLD, 0.3], [SNOW, 0.2]]) { const n = Math.ceil(w / 0.9); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x0, top); ctx.lineTo(x0 + w, top); for (let k = n; k > 0; k--) ctx.quadraticCurveTo(x0 + ((k - 0.5) * w) / n, top - d * (0.8 + rnd(k, 6) * 1.3), x0 + ((k - 1) * w) / n, top - d * 0.6); ctx.closePath(); ctx.fill(); }
  },
  ambient() {},
  front() {},
};
