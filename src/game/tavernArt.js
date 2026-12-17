import { barrel, box, disc, line, rect, shape } from './streetArt.js';

// The Quests screen's tavern (game/tavern.js): The Crooked Lantern, late in the evening. Same calls as
// mapArt.js and, like the street, still: it's drawn once. What changes (notes, lanterns, the chest,
// the fire) is drawn by ui/tavernBits.js as pictures. Map units, y up, the floorboards' top at 0.
const O = '#1c1a2a';
const TAU = Math.PI * 2;
const rnd = (i, k = 1) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const WOOD = '#8a5a38', TRIM = '#b57a48', DARK = '#4a3040', BEAM = '#6b4436', PLASTER = '#e2bf8e', GREEN = '#5d7a68';

// Where things hang, from a spot's middle (map units): shared with the pictures placed on them.
export const BOARD = { x: 0.2, y: 2.75, w: 5.2, h: 3 };
export const RAIL = { y: 6.75, gap: 0.82 }; // the streak's seven lanterns, over the daily board
export const CHEST = { x: 4.15, y: 0 };
export const HEARTH = { x: 4.25, y: 0.35 }; // between the weekly board and the bar
export const POSTERS = [-2.3, 0, 2.3];
// Where candles burn: [spot, x, the top of the wax]. The flames and all the light are pictures too.
const WHEEL = { y: 6.35, r: 1.05 }; // the cartwheel lamps hang here, over these spots
export const CANDLES = [
  ['weekly', HEARTH.x - 1.1, 3.16], ['tale', 2.5, 1.7], ['wanted', 2.7, 1.6],
  ...['weekly', 'wanted'].flatMap((key) => [-1, 0, 1].map((k) => [key, k * WHEEL.r * 0.82, WHEEL.y + 0.42])),
];
export const WINDOW = { x: -4.05, y: 3 }; // left of the weekly board
export const CAT = { x: HEARTH.x + 0.12, y: 2.84 }; // on the mantelpiece

const ell = (ctx, c, x, y, rx, ry) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill(); };
const shade = (ctx, x, w) => ell(ctx, 'rgba(40, 18, 34, 0.26)', x, 0.03, w, 0.09); // where something stands
function board(ctx, x) {
  const b = BOARD, l = x + b.x - b.w / 2;
  rect(ctx, 'rgba(80, 40, 40, 0.2)', l - 0.1, b.y - 0.42, b.w + 0.44, b.h + 0.5); // its shadow on the wall
  box(ctx, TRIM, l - 0.22, b.y - 0.22, b.w + 0.44, b.h + 0.44, 0.14);
  rect(ctx, '#cf935c', l - 0.22, b.y + b.h + 0.12, b.w + 0.44, 0.1);
  rect(ctx, '#d6a769', l, b.y, b.w, b.h);
  for (let i = 0; i < 90; i++) disc(ctx, i % 2 ? 'rgba(140, 88, 44, 0.35)' : 'rgba(255, 232, 180, 0.5)', l + 0.1 + rnd(i) * (b.w - 0.2), b.y + 0.1 + rnd(i, 2) * (b.h - 0.2), 0.035);
  rect(ctx, 'rgba(80, 40, 24, 0.28)', l, b.y + b.h - 0.14, b.w, 0.14); rect(ctx, 'rgba(80, 40, 24, 0.16)', l, b.y, 0.1, b.h);
  for (const sx of [-1, 1]) for (const sy of [0, 1]) disc(ctx, '#f0c457', x + b.x + sx * (b.w / 2 + 0.11), b.y - 0.11 + sy * (b.h + 0.22), 0.055); // brass nails
}
function table(ctx, x, w = 1.5) {
  shade(ctx, x, w);
  for (const s of [-1, 1]) { line(ctx, O, 0.26, x + s * (w - 0.3), 0.04, x + s * (w - 0.5), 1.1); line(ctx, '#7a4e30', 0.16, x + s * (w - 0.3), 0.04, x + s * (w - 0.5), 1.1); }
  box(ctx, TRIM, x - w, 1.08, w * 2, 0.2, 0.1); rect(ctx, '#d49a60', x - w, 1.22, w * 2, 0.06);
}
function stool(ctx, x) {
  shade(ctx, x, 0.5);
  for (const s of [-1, 1]) { line(ctx, O, 0.22, x + s * 0.32, 0.04, x + s * 0.18, 0.85); line(ctx, '#7a4e30', 0.12, x + s * 0.32, 0.04, x + s * 0.18, 0.85); }
  line(ctx, '#7a4e30', 0.08, x - 0.25, 0.34, x + 0.25, 0.34);
  box(ctx, '#c4564f', x - 0.42, 0.82, 0.84, 0.2, 0.09); rect(ctx, '#dd766a', x - 0.42, 0.95, 0.84, 0.07); // a cushion
}
function mug(ctx, x, y) {
  ctx.beginPath(); ctx.arc(x + 0.2, y + 0.2, 0.12, -Math.PI / 2, Math.PI / 2); ctx.strokeStyle = O; ctx.lineWidth = 0.13; ctx.stroke(); ctx.strokeStyle = '#c98c50'; ctx.lineWidth = 0.06; ctx.stroke();
  box(ctx, '#c98c50', x - 0.18, y, 0.36, 0.4, 0.07); rect(ctx, '#6f747f', x - 0.18, y + 0.07, 0.36, 0.05); rect(ctx, '#6f747f', x - 0.18, y + 0.25, 0.36, 0.05);
  for (const [dx, r] of [[-0.12, 0.09], [0.02, 0.12], [0.14, 0.08]]) disc(ctx, '#fff6e2', x + dx, y + 0.42, r);
}
const wax = (ctx, x, top, h = 0.32) => { box(ctx, '#fbf0d6', x - 0.07, top - h, 0.14, h, 0.06); rect(ctx, '#e6d2a8', x + 0.02, top - h, 0.05, h); };
function windowAt(ctx, x) {
  rect(ctx, 'rgba(80, 40, 40, 0.2)', x - 0.78, 2.84, 1.8, 2.5);
  box(ctx, TRIM, x - 0.85, 3, 1.7, 2.4, 0.12); rect(ctx, '#2b3f7d', x - 0.68, 3.16, 1.36, 2.08);
  // the village across the road, asleep
  shape(ctx, '#1f2d60', [x - 0.68, 3.16, x - 0.68, 3.75, x - 0.4, 4.02, x - 0.12, 3.75, x - 0.12, 3.6, x + 0.2, 3.6, x + 0.2, 3.9, x + 0.44, 4.1, x + 0.68, 3.9, x + 0.68, 3.16]);
  rect(ctx, '#ffd27a', x - 0.47, 3.5, 0.13, 0.16); rect(ctx, '#ffd27a', x + 0.4, 3.62, 0.12, 0.15);
  disc(ctx, '#fff2c4', x + 0.3, 4.8, 0.25); disc(ctx, '#2b3f7d', x + 0.41, 4.87, 0.21);
  for (let i = 0; i < 7; i++) disc(ctx, 'rgba(255, 255, 255, 0.85)', x - 0.6 + rnd(i, 3) * 0.75, 4.2 + rnd(i, 4) * 0.95, 0.024);
  rect(ctx, TRIM, x - 0.05, 3.1, 0.1, 2.2); rect(ctx, TRIM, x - 0.75, 4.1, 1.5, 0.1);
  // curtains and a flower box
  line(ctx, O, 0.1, x - 1.2, 5.5, x + 1.2, 5.5);
  for (const s of [-1, 1]) {
    shape(ctx, '#c4564f', [x + s * 1.12, 5.5, x + s * 0.5, 5.5, x + s * 0.72, 4.5, x + s * 0.98, 4.1, x + s * 1.1, 2.95, x + s * 1.2, 2.95], 0.1);
    line(ctx, '#a34542', 0.05, x + s * 0.96, 5.4, x + s * 1, 4.3); line(ctx, '#f0c457', 0.09, x + s * 0.82, 4.26, x + s * 1.12, 4.14);
  }
  box(ctx, WOOD, x - 0.8, 2.72, 1.6, 0.3, 0.09);
  for (let i = 0; i < 7; i++) { disc(ctx, '#5f9a5b', x - 0.66 + i * 0.22, 3.05, 0.13); } for (let i = 0; i < 6; i++) disc(ctx, ['#f2c45a', '#e98ab8', '#fff3df'][i % 3], x - 0.56 + i * 0.22, 3.12 + (i % 2) * 0.07, 0.085);
}
// A framed picture: `paint(ctx, x, y)` draws what's in it, about its middle.
function frame(ctx, x, y, w, h, c, paint) {
  rect(ctx, 'rgba(80, 40, 40, 0.2)', x - w / 2 + 0.08, y - h / 2 - 0.1, w, h);
  box(ctx, '#d9a441', x - w / 2, y - h / 2, w, h, 0.09); rect(ctx, c, x - w / 2 + 0.1, y - h / 2 + 0.1, w - 0.2, h - 0.2); paint(ctx, x, y);
}
// A cartwheel hung from the beam, with candles on it.
function wheelLamp(ctx, x) {
  const { y, r } = WHEEL;
  for (const s of [-1, 1]) line(ctx, '#3c2a35', 0.05, x, 7.15, x + s * r * 0.8, y + 0.06);
  line(ctx, '#3c2a35', 0.07, x, 7.2, x, y);
  ctx.beginPath(); ctx.ellipse(x, y, r, 0.17, 0, 0, TAU); ctx.strokeStyle = O; ctx.lineWidth = 0.26; ctx.stroke(); ctx.strokeStyle = TRIM; ctx.lineWidth = 0.15; ctx.stroke();
  line(ctx, WOOD, 0.08, x - r, y, x + r, y);
  for (const k of [-1, 0, 1]) wax(ctx, x + k * r * 0.82, y + 0.42, 0.34);
}
// Herbs, garlic and onions drying on a beam.
function bunch(ctx, x, kind) {
  line(ctx, '#3c2a35', 0.04, x, 7.14, x, 6.85);
  if (kind) { for (let i = 0; i < 5; i++) disc(ctx, kind === 1 ? ['#f7ead2', '#ead8b8'][i % 2] : ['#d98a4a', '#c8743a'][i % 2], x + (i % 2 ? 0.09 : -0.09), 6.8 - i * 0.14, 0.125); return; }
  for (let i = -2; i <= 2; i++) { line(ctx, '#5f8a56', 0.07, x, 6.86, x + i * 0.12, 6.28); disc(ctx, ['#b58fd0', '#86ad6c', '#b58fd0'][(i + 2) % 3], x + i * 0.12, 6.28, 0.085); }
}
function bricks(ctx, x, y, seed) { // where the plaster has come away
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) {
    if (rnd(i + r * 3, seed) < 0.28) continue;
    ctx.fillStyle = ['#c58a63', '#b97c58', '#cf9a70'][(i + r + seed) % 3]; ctx.beginPath(); ctx.roundRect(x + i * 0.46 + (r % 2 ? 0.22 : 0), y + r * 0.25, 0.41, 0.2, 0.04); ctx.fill();
  }
}

const SPOT = {
  daily(ctx, x) {
    board(ctx, x);
    line(ctx, O, 0.15, x - RAIL.gap * 3.6, RAIL.y + 0.42, x + RAIL.gap * 3.6, RAIL.y + 0.42); line(ctx, '#8f939e', 0.07, x - RAIL.gap * 3.6, RAIL.y + 0.42, x + RAIL.gap * 3.6, RAIL.y + 0.42); // the lanterns' rail
    // barrels, one on its side with a tap
    shade(ctx, x - 4.3, 1.4); barrel(ctx, x - 4.95, 0, 1.05); barrel(ctx, x - 3.7, 0, 1.05); mug(ctx, x - 3.7, 1.28);
    disc(ctx, O, x - 4.6, 1.95, 0.74); disc(ctx, '#9b6a3a', x - 4.6, 1.95, 0.66); disc(ctx, '#5f6672', x - 4.6, 1.95, 0.57); disc(ctx, '#b98250', x - 4.6, 1.95, 0.49);
    for (const dx of [-0.24, 0, 0.24]) line(ctx, '#9b6a3a', 0.04, x - 4.6 + dx, 1.55, x - 4.6 + dx, 2.35);
    line(ctx, O, 0.16, x - 4.6, 1.72, x - 4.6, 1.5); line(ctx, '#f0c457', 0.08, x - 4.6, 1.72, x - 4.6, 1.5); disc(ctx, '#f0c457', x - 4.6, 1.74, 0.09);
    frame(ctx, x - 4.35, 4.5, 1.5, 1.7, '#8fc1cf', (c, px, py) => { // the old landlord
      shape(c, '#6fa08f', [px - 0.65, py - 0.75, px - 0.65, py - 0.35, px, py - 0.1, px + 0.65, py - 0.4, px + 0.65, py - 0.75]);
      line(c, O, 0.3, px, py - 0.7, px, py - 0.05); line(c, '#e0a05a', 0.18, px, py - 0.7, px, py - 0.05); disc(c, O, px, py + 0.2, 0.3); disc(c, '#e0a05a', px, py + 0.2, 0.24);
      shape(c, '#fff6e2', [px - 0.2, py + 0.14, px + 0.2, py + 0.14, px, py - 0.22], 0.04); // a fine beard
    });
  },
  weekly(ctx, x) { board(ctx, x); windowAt(ctx, x + WINDOW.x); wheelLamp(ctx, x); },
  // the bar, with the barkeep behind it (ui/crowd.js) and bottles on the wall
  tale(ctx, x) {
    rect(ctx, 'rgba(80, 40, 40, 0.16)', x - 2.75, 2.3, 5.5, 3.5);
    for (const [y, n] of [[3.35, 9], [4.75, 8]]) {
      for (const s of [-1, 1]) shape(ctx, WOOD, [x + s * 2.3, y, x + s * 2.1, y, x + s * 2.3, y - 0.3], 0.06);
      box(ctx, TRIM, x - 2.7, y, 5.4, 0.16, 0.08);
      for (let i = 0; i < n; i++) {
        const bx = x - 2.3 + (i * 4.6) / (n - 1), [c, lit] = [['#5aa763', '#8fce8f'], ['#d4636f', '#f09a9c'], ['#e8ae45', '#ffd68a'], ['#5f97cb', '#9cc6ea'], ['#9468d6', '#c0a0ee']][(i * 3 + n) % 5], h = 0.5 + rnd(i, n) * 0.22;
        const b = y + 0.16;
        if ((i + n) % 4 === 3) { // a squat flask
          rect(ctx, O, bx - 0.1, b + 0.3, 0.2, 0.36); disc(ctx, O, bx, b + 0.22, 0.26); disc(ctx, c, bx, b + 0.22, 0.21); rect(ctx, c, bx - 0.055, b + 0.36, 0.11, 0.2); disc(ctx, lit, bx - 0.08, b + 0.29, 0.055);
        } else {
          rect(ctx, O, bx - 0.1, b + h, 0.2, 0.25); box(ctx, c, bx - 0.14, b, 0.28, h, 0.09); rect(ctx, c, bx - 0.055, b + h - 0.02, 0.11, 0.18);
          rect(ctx, lit, bx - 0.1, b + 0.06, 0.05, h - 0.12); rect(ctx, '#fbeecb', bx - 0.04, b + 0.14, 0.15, 0.17);
        }
        rect(ctx, '#a9713f', bx - 0.06, b + ((i + n) % 4 === 3 ? 0.54 : h + 0.15), 0.12, 0.09); // cork
      }
    }
    // the hook where the lantern used to be
    line(ctx, '#3c2a35', 0.09, x, 6.95, x, 6.45); ctx.beginPath(); ctx.arc(x + 0.12, 6.42, 0.12, 0, Math.PI, true); ctx.strokeStyle = '#3c2a35'; ctx.lineWidth = 0.08; ctx.stroke();
    shade(ctx, x, 3.1);
    box(ctx, WOOD, x - 2.9, 0.04, 5.8, 1.18, 0.12);
    for (let i = 0; i < 5; i++) { const px = x - 2.7 + i * 1.1; box(ctx, '#a66f44', px, 0.2, 0.96, 0.82, 0.05); rect(ctx, '#bd8352', px + 0.09, 0.84, 0.78, 0.09); shape(ctx, '#95613b', [px + 0.48, 0.32, px + 0.76, 0.6, px + 0.48, 0.8, px + 0.2, 0.6]); }
    box(ctx, '#cf9558', x - 3.05, 1.18, 6.1, 0.2, 0.1); rect(ctx, '#e6b275', x - 3.05, 1.32, 6.1, 0.06);
    rect(ctx, O, x - 2.75, 0.08, 5.5, 0.13); rect(ctx, '#f0c457', x - 2.72, 0.11, 5.44, 0.07); // the foot rail
    mug(ctx, x - 2, 1.38); mug(ctx, x - 1.45, 1.38); wax(ctx, x + 2.5, 1.7);
    // the beer tap, and a bowl of apples
    line(ctx, O, 0.28, x - 2.6, 1.4, x - 2.6, 2); line(ctx, '#f0c457', 0.16, x - 2.6, 1.4, x - 2.6, 2); line(ctx, O, 0.2, x - 2.6, 1.86, x - 2.3, 1.86); line(ctx, '#f0c457', 0.1, x - 2.6, 1.86, x - 2.3, 1.86); disc(ctx, O, x - 2.6, 2.12, 0.15); disc(ctx, '#c4564f', x - 2.6, 2.12, 0.1);
    for (const [dx, dy, c] of [[-0.2, 0.3, '#d4636f'], [0.06, 0.38, '#8fbf62'], [0.24, 0.28, '#d4636f']]) { disc(ctx, O, x + 1.95 + dx, 1.38 + dy, 0.19); disc(ctx, c, x + 1.95 + dx, 1.38 + dy, 0.14); }
    shape(ctx, '#7fa9b8', [x + 1.52, 1.66, x + 2.36, 1.66, x + 2.2, 1.4, x + 1.68, 1.4], 0.09);
    stool(ctx, x - 3.6); stool(ctx, x + 3.45);
    bunch(ctx, x - 1.9, 1); bunch(ctx, x - 1.45, 0); bunch(ctx, x + 1.4, 2); bunch(ctx, x + 1.85, 0); bunch(ctx, x + 2.3, 1);
  },
  // the wall of WANTED posters (the papers themselves are pictures: what they show is yours to win)
  wanted(ctx, x) {
    rect(ctx, 'rgba(80, 40, 40, 0.2)', x - 3.5, 2.42, 7.3, 3.4);
    box(ctx, WOOD, x - 3.6, 2.6, 7.2, 3.3, 0.14);
    for (let i = 0; i < 4; i++) { rect(ctx, i % 2 ? '#8f5f3c' : '#966542', x - 3.6, 2.6 + i * 0.825, 7.2, 0.8); for (const s of [-1, 1]) disc(ctx, 'rgba(50, 26, 24, 0.5)', x + s * 3.42, 3 + i * 0.825, 0.05); }
    for (let i = 1; i < 4; i++) line(ctx, 'rgba(60, 30, 26, 0.45)', 0.05, x - 3.58, 2.6 + i * 0.825, x + 3.58, 2.6 + i * 0.825);
    wheelLamp(ctx, x);
    table(ctx, x + 2.2, 1.25); mug(ctx, x + 1.55, 1.28); wax(ctx, x + 2.7, 1.6);
    for (const [dx, a, c] of [[2.05, -0.12, '#fff6e2'], [2.2, 0.1, '#f7dfe0']]) { ctx.save(); ctx.translate(x + dx, 1.3); ctx.rotate(a); box(ctx, c, -0.11, 0, 0.22, 0.3, 0.05); disc(ctx, '#c4564f', 0, 0.15, 0.05); ctx.restore(); } // a hand of cards
    stool(ctx, x + 4.1);
    // a pot plant
    shade(ctx, x - 3.5, 0.5);
    for (const [dx, dy] of [[-0.5, 1.5], [-0.22, 1.85], [0.1, 1.95], [0.42, 1.65], [0.58, 1.25], [-0.6, 1.15]]) { line(ctx, O, 0.26, x - 3.5, 0.6, x - 3.5 + dx, dy); line(ctx, dx > 0 ? '#6fb06a' : '#5a9a5c', 0.16, x - 3.5, 0.6, x - 3.5 + dx, dy); }
    shape(ctx, '#c9713f', [x - 3.82, 0.62, x - 3.18, 0.62, x - 3.28, 0.04, x - 3.72, 0.04], 0.1); box(ctx, '#dd8650', x - 3.9, 0.56, 0.8, 0.16, 0.08);
  },
};

function hearth(ctx, x) {
  const stone = (px, y, w, h, i) => { ctx.fillStyle = ['#a59a9c', '#8d8288', '#b4a9a6'][Math.floor(rnd(i, 5) * 3)]; ctx.beginPath(); ctx.roundRect(px, y, w, h, 0.08); ctx.fill(); };
  box(ctx, '#6f666e', x - 0.95, 2.7, 1.9, 4.5, 0.12);
  for (let r = 0; r < 7; r++) for (let i = 0; i < 3; i++) { const o = r % 2 ? 0.3 : 0, l = Math.max(x - 0.89, x - 0.89 + i * 0.62 - o), e = Math.min(x + 0.89, x - 0.89 + i * 0.62 - o + 0.57 + (i === 2 ? o : 0)); if (e > l) stone(l, 2.8 + r * 0.62, e - l, 0.55, r * 4 + i); }
  box(ctx, '#6f666e', x - 1.35, 0, 2.7, 2.7, 0.12);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) stone(x - 1.28 + i * 0.65, 0.06 + r * 0.66, 0.58, 0.59, r * 5 + i + 40);
  ctx.beginPath(); ctx.moveTo(x - 0.88, 0.1); ctx.lineTo(x - 0.88, 1.2); ctx.arc(x, 1.2, 0.88, Math.PI, 0, true); ctx.lineTo(x + 0.88, 0.1); ctx.closePath(); ctx.strokeStyle = O; ctx.lineWidth = 0.28; ctx.stroke(); ctx.strokeStyle = '#c2b6b0'; ctx.lineWidth = 0.14; ctx.stroke(); ctx.fillStyle = '#4a2226'; ctx.fill();
  box(ctx, TRIM, x - 1.6, 2.6, 3.2, 0.24, 0.1); rect(ctx, '#d49a60', x - 1.6, 2.78, 3.2, 0.06);
  wax(ctx, x - 1.1, 3.16); mug(ctx, x + 1.25, 2.84);
  // crossed swords behind a shield, over the mantel
  for (const s of [-1, 1]) { line(ctx, O, 0.22, x - s * 0.8, 4.35, x + s * 0.75, 5.75); line(ctx, '#d5dbe4', 0.12, x - s * 0.8, 4.35, x + s * 0.75, 5.75); line(ctx, O, 0.2, x - s * 0.83, 4.62, x - s * 0.5, 4.34); line(ctx, '#f0c457', 0.1, x - s * 0.83, 4.62, x - s * 0.5, 4.34); }
  shape(ctx, '#c4564f', [x - 0.5, 5.55, x + 0.5, 5.55, x + 0.48, 4.85, x, 4.3, x - 0.48, 4.85], 0.2); shape(ctx, '#f7e3b4', [x - 0.12, 5.55, x + 0.12, 5.55, x + 0.12, 4.44, x, 4.3, x - 0.12, 4.44]); rect(ctx, '#f7e3b4', x - 0.49, 4.95, 0.98, 0.22); disc(ctx, '#f0c457', x, 5.06, 0.17);
  line(ctx, O, 0.28, x - 0.55, 0.22, x + 0.5, 0.32); line(ctx, '#7a4e30', 0.2, x - 0.55, 0.22, x + 0.5, 0.32); line(ctx, '#95613b', 0.2, x + 0.55, 0.2, x - 0.45, 0.36);
}

export const tavern = {
  still: true,
  hazard: null,
  rise: '#ffd23f',
  sky(ctx, engine, w, h) { ctx.fillStyle = '#3a2634'; ctx.fillRect(0, 0, w, h); },
  back(ctx, map) {
    const { stalls, platforms } = map.arena, end = platforms[0].hw;
    rect(ctx, PLASTER, -end, 0, end * 2, 9);
    for (let i = 0; i < 40; i++) ell(ctx, i % 2 ? 'rgba(255, 238, 200, 0.28)' : 'rgba(196, 140, 92, 0.16)', -end + rnd(i, 7) * end * 2, 2.4 + rnd(i, 8) * 4.6, 0.4 + rnd(i, 9) * 1, 0.14 + rnd(i, 10) * 0.24);
    rect(ctx, 'rgba(150, 86, 66, 0.2)', -end, 6.55, end * 2, 0.6); // the beam's shadow
    for (const s of stalls) { bricks(ctx, s.x - 3.6, 5.95, 3 + (s.x > 0)); bricks(ctx, s.x + 2.95, 2.45, 8 + (s.x < 0)); }
    // green panelling below
    rect(ctx, GREEN, -end, 0, end * 2, 2.1);
    for (let x = -end + 0.2; x < end; x += 1.06) { rect(ctx, '#4d6859', x, 0.42, 0.9, 1.42); rect(ctx, '#698776', x + 0.07, 0.42, 0.83, 1.35); rect(ctx, '#628070', x + 0.07, 0.49, 0.76, 1.28); }
    rect(ctx, '#4d6859', -end, 0, end * 2, 0.26);
    rect(ctx, O, -end, 2.02, end * 2, 0.26); rect(ctx, TRIM, -end, 2.07, end * 2, 0.16); rect(ctx, '#d49a60', -end, 2.18, end * 2, 0.05);
    // the ceiling: boards, and the ends of the rafters that carry them
    rect(ctx, DARK, -end, 7.15, end * 2, 4);
    for (let y = 8; y < 11; y += 0.62) rect(ctx, 'rgba(30, 16, 28, 0.35)', -end, y, end * 2, 0.06);
    const posts = [-end + 0.25, ...stalls.slice(1).map((s) => s.x - 4.25), end - 0.25];
    const bar = stalls.findIndex((s) => s.key === 'tale');
    posts.forEach((x, i) => {
      if (i === bar && bar > 0) return; // (the hearth stands here)
      shape(ctx, BEAM, [x - 0.2, 6, x - 1.1, 7.2, x - 0.75, 7.2, x - 0.2, 6.45], 0.1); shape(ctx, BEAM, [x + 0.2, 6, x + 1.1, 7.2, x + 0.75, 7.2, x + 0.2, 6.45], 0.1);
      box(ctx, BEAM, x - 0.24, 0, 0.48, 7.4, 0.1); rect(ctx, '#7f5442', x - 0.24, 0, 0.12, 7.2);
      line(ctx, 'rgba(50, 26, 30, 0.4)', 0.04, x + 0.08, 0.6, x + 0.08, 2.6); line(ctx, 'rgba(50, 26, 30, 0.4)', 0.04, x + 0.02, 3.4, x + 0.02, 5.6);
      box(ctx, WOOD, x - 0.32, 0, 0.64, 0.4, 0.09);
    });
    box(ctx, BEAM, -end - 1, 7.1, end * 2 + 2, 0.5, 0.1); rect(ctx, '#85594a', -end, 7.5, end * 2, 0.08);
    for (let x = -end + 1.4; x < end; x += 2.1) { box(ctx, '#7a4e3e', x - 0.26, 7.42, 0.52, 0.5, 0.09); rect(ctx, '#8d604c', x - 0.26, 7.84, 0.52, 0.08); }
    for (const { key, x } of stalls) SPOT[key]?.(ctx, x);
    if (bar > 0) hearth(ctx, stalls[bar].x - 4.25);
    // firewood beside the hearth
    if (bar > 0) { const x = stalls[bar].x - 6.15; shade(ctx, x, 0.7); for (const [dx, y] of [[-0.42, 0.2], [0, 0.2], [0.42, 0.2], [-0.2, 0.54], [0.22, 0.54], [0.02, 0.88]]) { disc(ctx, O, x + dx, y + 0.02, 0.23); disc(ctx, '#95613b', x + dx, y + 0.02, 0.18); disc(ctx, '#dcae75', x + dx, y + 0.02, 0.125); disc(ctx, '#c08f58', x + dx, y + 0.02, 0.055); } }
  },
  platform(ctx, p) {
    const x0 = p.x - p.hw, top = p.y + p.hh, w = p.hw * 2;
    if (p.hw < 1) { rect(ctx, DARK, x0, p.y - p.hh, w, p.hh * 2); return; }
    rect(ctx, '#5f3b2d', x0, p.y - p.hh, w, p.hh * 2);
    for (let r = 0; r < 3; r++) {
      const y = top - 0.55 - r * 0.55;
      for (let x = x0 - rnd(r, 3) * 5, i = 0; x < x0 + w; i++) {
        const l = Math.max(x0, x + 0.03), len = 5 + rnd(i, r + 3) * 3, e = Math.min(x0 + w, x + len - 0.03);
        if (e > l) {
          rect(ctx, ['#b87f50', '#aa7246', '#c48a59'][Math.floor(rnd(i, r + 7) * 3)], l, y + 0.03, e - l, 0.49);
          // the grain, a knot, and a nail at each end
          const g = l + (e - l) * (0.2 + rnd(i, r) * 0.4);
          line(ctx, 'rgba(96, 54, 36, 0.35)', 0.035, g, y + 0.34, Math.min(e - 0.2, g + 1.3), y + 0.34); line(ctx, 'rgba(96, 54, 36, 0.35)', 0.035, g + 0.5, y + 0.2, Math.min(e - 0.2, g + 2.1), y + 0.2);
          for (const nx of [l + 0.14, e - 0.14]) disc(ctx, 'rgba(60, 32, 30, 0.6)', nx, y + 0.27, 0.035);
        }
        x += len;
      }
      rect(ctx, `rgba(50, 22, 40, ${0.17 * r})`, x0, y, w, 0.55);
    }
    rect(ctx, '#dba56c', x0, top - 0.07, w, 0.07);
  },
  ambient() {},
  front() {},
};
