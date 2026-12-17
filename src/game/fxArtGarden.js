import { WEAPON_SCALE } from './constants.js';
import { drawWeaponArt } from './weaponArt.js';
import { carrotRoot, drawTomato, leaf } from './weaponArtGarden.js';

// Ability art for the Garden set (v37, weapons/garden.js), merged into fxArt.js's tables. Frames as in
// fxArtOlympus.js: projectiles in their own frame (x along the flight), zones and summons at their
// centre in CHAR_SCALE units (+y up), segment zones between their ends in world units. Online the
// art sees only what the snapshot sends (style, colour, age, life, position, radius or segment,
// and a summon's data: primed, size, aim, flash).

const O = '#141826';
const TAU = Math.PI * 2;
const DIRT = '#7a4a26', DIRT2 = '#9a6538';
const glowOn = (c, color, blur = 14) => { c.shadowColor = color; c.shadowBlur = blur; };
const glowOff = (c) => { c.shadowBlur = 0; };
const disc = (c, x, y, r, fill, stroke = O, lw = 0.04) => {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
};
const fadeOf = (z, inT = 0.15, outT = 0.3) => Math.max(0, Math.min(1, z.age / inT, Math.max(0, z.life) / outT));
const pop = (age, t = 0.3) => { const k = Math.min(1, age / t); return k < 1 ? k * (1.5 - 0.5 * k) : 1; }; // a quick, slightly springy growth

// A thick green vine along points, with an outline and thorns.
function vine(c, pts, w, color = '#3f8f3c') {
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [col, lw] of [[O, w * 1.6], [color, w], ['rgba(200,245,160,0.45)', w * 0.25]]) {
    c.strokeStyle = col; c.lineWidth = lw;
    c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
  }
}
// Points from a to b waving sideways by amp.
function wave(a, b, n, amp, phase, turns = 2) {
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
  return Array.from({ length: n + 1 }, (_, i) => {
    const k = i / n, s = Math.sin(k * turns * TAU + phase) * amp * Math.sin(k * Math.PI);
    return [a.x + dx * k - (dy / L) * s, a.y + dy * k + (dx / L) * s];
  });
}

export const GARDEN_PROJ = {
  seed(c, e) {
    const r = e.r;
    c.fillStyle = '#c99a55'; c.strokeStyle = O; c.lineWidth = 0.03;
    c.beginPath(); c.moveTo(r * 1.7, 0); c.quadraticCurveTo(0, r * 1.4, -r * 1.2, 0); c.quadraticCurveTo(0, -r * 1.4, r * 1.7, 0); c.fill(); c.stroke();
    c.strokeStyle = '#6a4420'; c.lineWidth = 0.025; c.beginPath(); c.moveTo(-r * 0.8, 0); c.lineTo(r * 1.2, 0); c.stroke();
  },
  haybale(c, e) { c.scale(0.62, 0.62); drawBale(c, 1.9, 1.4); },
  tomato(c, e) { drawTomato(c, e.r, e.color); },
  ripetomato(c, e) { glowOn(c, '#ff6a4a', 8); drawTomato(c, e.r, e.color); glowOff(c); },
  cherry(c, e) {
    // flashes faster as its fuse runs down
    const hot = Math.sin(e.age * e.age * 40) > 0.3;
    if (hot) glowOn(c, '#ffd0a0', 12);
    drawTomato(c, e.r, hot ? '#ff8a5a' : e.color);
    glowOff(c);
  },
  vinehook(c, e) {
    leaf(c, -0.1, 0, 0.34, 0.14, 2.5, '#69c443'); leaf(c, -0.1, 0, 0.34, 0.14, -2.5, '#69c443');
    c.fillStyle = '#8fe070'; c.strokeStyle = O; c.lineWidth = 0.035;
    c.beginPath(); c.moveTo(0.32, 0); c.lineTo(-0.12, 0.15); c.lineTo(-0.02, 0); c.lineTo(-0.12, -0.15); c.closePath(); c.fill(); c.stroke();
  },
};

// A hay bale, w × h, centred: packed straw with two bands of twine.
export function drawBale(c, w, h) {
  c.fillStyle = '#dcae42'; c.strokeStyle = O; c.lineWidth = 0.06;
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 0.14); c.fill(); c.stroke();
  for (let i = 0; i < 26; i++) {
    const x = ((i * 0.618) % 1 - 0.5) * (w - 0.4), y = ((i * 7) % 26 / 26 - 0.48) * (h - 0.25), a = Math.sin(i * 5.1) * 0.35;
    c.strokeStyle = i % 3 ? '#f2d078' : '#b5842a'; c.lineWidth = 0.035;
    c.beginPath(); c.moveTo(x - Math.cos(a) * 0.15, y - Math.sin(a) * 0.15); c.lineTo(x + Math.cos(a) * 0.15, y + Math.sin(a) * 0.15); c.stroke();
  }
  for (const x of [-w * 0.24, w * 0.24]) { c.strokeStyle = '#8a3a22'; c.lineWidth = 0.07; c.beginPath(); c.moveTo(x, -h / 2 + 0.03); c.lineTo(x, h / 2 - 0.03); c.stroke(); }
  c.strokeStyle = '#f2d078'; c.lineWidth = 0.035;
  for (const [x, s] of [[-0.6, -1], [-0.1, 1], [0.5, 1], [0.75, -1]]) { c.beginPath(); c.moveTo(x * w * 0.5, h / 2); c.lineTo(x * w * 0.5 + s * 0.1, h / 2 + 0.14); c.stroke(); }
}

export const GARDEN_ZONE = {
  // Burrow: a mound of earth running along the ground above the digger.
  mound(c, z, r) {
    const f = fadeOf(z, 0.08, 0.1), j = Math.sin(z.age * 45) * 0.05;
    c.save(); c.scale(f, f);
    c.fillStyle = DIRT; c.strokeStyle = O; c.lineWidth = 0.05;
    c.beginPath(); c.moveTo(-r * 1.3, -0.05); c.quadraticCurveTo(-r * 0.6, 0.15, -r * 0.35, 0.5 + j); c.quadraticCurveTo(0, 0.8 - j, r * 0.4, 0.45 + j); c.quadraticCurveTo(r * 0.7, 0.12, r * 1.3, -0.05); c.closePath(); c.fill(); c.stroke();
    for (const [x, y, s] of [[-0.35, 0.22, 0.09], [0.1, 0.45, 0.08], [0.4, 0.15, 0.1]]) disc(c, x, y + j, s, DIRT2, null);
    for (let i = 0; i < 5; i++) { const k = (z.age * 3 + i / 5) % 1; disc(c, Math.sin(i * 2.6) * r * (0.5 + k), 0.4 + Math.sin(k * Math.PI) * 0.8, 0.08 * (1 - k) + 0.02, DIRT2, null); }
    c.restore();
  },
  // Buried Treasure: a ring of turning gold coins.
  goldshield(c, z, r) {
    const f = fadeOf(z, 0.15, 0.3);
    c.save(); c.globalAlpha *= f;
    disc(c, 0, 0, r, 'rgba(255,210,60,0.12)', 'rgba(255,226,120,0.8)', 0.06);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + z.age * 1.8, w = Math.abs(Math.cos(z.age * 4 + i));
      c.fillStyle = '#ffcf3a'; c.strokeStyle = O; c.lineWidth = 0.03;
      c.beginPath(); c.ellipse(Math.cos(a) * r, Math.sin(a) * r, 0.05 + 0.12 * w, 0.17, 0, 0, TAU); c.fill(); c.stroke();
    }
    c.restore();
  },
  // Uproot's target: the earth cracking and shaking where the carrot will come up.
  carrotmark(c, z, r) {
    const k = Math.min(1, z.age / 0.6), j = Math.sin(z.age * 60) * 0.05 * k;
    c.strokeStyle = `rgba(255,138,42,${0.5 + 0.5 * k})`; c.lineWidth = 0.08; c.setLineDash([0.22, 0.16]);
    c.beginPath(); c.ellipse(0, 0.05, r, r * 0.28, 0, 0, TAU); c.stroke(); c.setLineDash([]);
    c.fillStyle = DIRT; c.strokeStyle = O; c.lineWidth = 0.04;
    c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(j, 0.9 * k, r, 0); c.closePath(); c.fill(); c.stroke();
    for (const [a, l] of [[1.1, 0.5], [1.57, 0.65], [2.05, 0.5]]) leaf(c, j, 0.4 * k, l * k, 0.13, a + j, '#7ed957');
  },
  // Uproot: the giant carrot shooting up point first, then sinking back.
  bigcarrot(c, z, r) {
    const up = Math.min(1, z.age / 0.1), down = Math.min(1, Math.max(0, z.life) / 0.25);
    const h = r * 3.9 * up * down;
    if (h < 0.05) return;
    carrotRoot(c, 0, h, r * 0.62);
    c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.ellipse(-r * 0.3, h * 0.35, r * 0.07, h * 0.16, -0.08, 0, TAU); c.fill();
    c.fillStyle = DIRT; c.strokeStyle = O; c.lineWidth = 0.05;
    c.beginPath(); c.moveTo(-r * 1.5, -0.05); c.quadraticCurveTo(-r, 0.65, -r * 0.5, 0.25); c.quadraticCurveTo(0, 0.05, r * 0.5, 0.25); c.quadraticCurveTo(r, 0.65, r * 1.5, -0.05); c.closePath(); c.fill(); c.stroke();
  },
};

export const GARDEN_SEG = {
  // Tilled soil: a low bed of dark earth in ridges, with shoots coming up.
  soil(c, z, a, b) {
    const grow = Math.min(1, z.age / 0.25), f = Math.min(1, Math.max(0, z.life) / 0.6);
    const L = b.x - a.x, n = Math.max(3, Math.round(L / 0.6)), w = L / n;
    c.save(); c.globalAlpha *= f;
    c.fillStyle = DIRT; c.strokeStyle = O; c.lineWidth = 0.05; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(a.x, a.y - 0.06);
    for (let i = 0; i < n; i++) c.quadraticCurveTo(a.x + (i + 0.5) * w, a.y + 0.48 * grow, a.x + (i + 1) * w, a.y + 0.05);
    c.lineTo(b.x, b.y - 0.06); c.closePath(); c.fill(); c.stroke();
    for (let i = 0; i < n; i++) {
      const x = a.x + (i + 0.5) * w;
      disc(c, x - w * 0.18, a.y + 0.08, 0.05, DIRT2, null);
      if (i % 2) continue;
      const s = Math.min(1, Math.max(0, z.age - 0.3 - (i % 5) * 0.12) / 0.5) * 0.26, sway = Math.sin(z.age * 2.5 + i) * 0.1;
      if (s > 0.02) { leaf(c, x, a.y + 0.2, s, 0.09, 0.9 + sway, '#7ed957', 0.02); leaf(c, x, a.y + 0.2, s, 0.09, 2.2 + sway, '#69c443', 0.02); }
    }
    c.restore();
  },
  // Rake Trap going off: the handle swings up from the ground and whacks whoever stood there.
  rakesnap(c, z, a, b) {
    const side = b.x < a.x ? -1 : 1;
    const k = Math.min(1, z.age / 0.1), f = Math.min(1, Math.max(0, z.life) / 0.15);
    c.save(); c.globalAlpha *= f;
    c.translate(a.x, a.y);
    // the art's handle lies toward +y from its head: turned so it rises from flat to past upright
    c.rotate(side * (-Math.PI / 2 + (Math.PI / 2 + 0.12) * k));
    c.translate(0, 1.8 * WEAPON_SCALE); c.scale(WEAPON_SCALE, WEAPON_SCALE);
    drawWeaponArt(c, 'rake', z.color, null, 0);
    c.restore();
    if (k < 1 || z.life < 0.1) return;
    const hx = a.x + side * 0.2, hy = a.y + 2.9;
    c.strokeStyle = '#ffe23c'; c.lineWidth = 0.1; c.lineCap = 'round';
    for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU + 0.3; c.beginPath(); c.moveTo(hx + Math.cos(q) * 0.5, hy + Math.sin(q) * 0.5); c.lineTo(hx + Math.cos(q) * 0.85, hy + Math.sin(q) * 0.85); c.stroke(); }
  },
  // Ketchup Slick: a glossy red puddle along the floor.
  ketchup(c, z, a, b) {
    const grow = Math.min(1, z.age / 0.18), f = Math.min(1, Math.max(0, z.life) / 0.4);
    const m = (a.x + b.x) / 2, h = ((b.x - a.x) / 2) * grow;
    c.save(); c.globalAlpha *= f;
    c.fillStyle = '#d8261c'; c.strokeStyle = '#7a0f0a'; c.lineWidth = 0.06;
    c.beginPath(); c.moveTo(m - h, a.y);
    for (let i = 0; i < 6; i++) { const x0 = m - h + (i / 6) * 2 * h, x1 = x0 + h / 3; c.quadraticCurveTo((x0 + x1) / 2, a.y + 0.2 + ((i * 7) % 3) * 0.08, x1, a.y + (i === 5 ? 0 : 0.1)); }
    for (let i = 0; i < 4; i++) { const x0 = m + h - (i / 4) * 2 * h; c.quadraticCurveTo(x0 - h / 4, a.y - 0.14 - ((i * 5) % 3) * 0.1, x0 - h / 2, a.y - 0.04); }
    c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 0.05; c.lineCap = 'round';
    for (const k of [-0.55, 0.05, 0.5]) { c.beginPath(); c.moveTo(m + h * k, a.y + 0.11); c.lineTo(m + h * k + h * 0.18, a.y + 0.13); c.stroke(); }
    for (const [k, s] of [[-0.3, 0.06], [0.3, 0.07], [0.75, 0.05]]) { c.fillStyle = '#ffd98a'; c.beginPath(); c.ellipse(m + h * k, a.y + 0.04, s * 1.4, s * 0.7, 0.3, 0, TAU); c.fill(); }
    c.restore();
  },
  // Vine Whip: the lash cracking out from the hand and snapping back.
  vinewhip(c, z, a, b) {
    const k = Math.sin(Math.min(1, (z.age + 0.03) / 0.2) * Math.PI * 0.75 + 0.35);
    const tip = { x: a.x + (b.x - a.x) * Math.min(1, k * 1.05), y: a.y + (b.y - a.y) * Math.min(1, k * 1.05) };
    const pts = wave(a, tip, 18, 0.45, z.age * 50, 1.4);
    vine(c, pts, 0.14);
    for (const i of [5, 10, 14]) leaf(c, pts[i][0], pts[i][1], 0.35, 0.13, i * 1.3, '#69c443');
    glowOn(c, '#c8ff9a', 12); disc(c, tip.x, tip.y, 0.13, '#d8ffb0', O, 0.035); glowOff(c);
  },
  vinerope(c, z, a, b) {
    const pts = wave(a, b, 16, 0.18, z.age * 14, 2);
    vine(c, pts, 0.12);
    for (const i of [4, 8, 12]) leaf(c, pts[i][0], pts[i][1], 0.3, 0.11, i, '#69c443');
  },
  // Strangleroot's target: shoots poking through along the ground.
  rootmark(c, z, a, b) {
    const k = Math.min(1, z.age / 0.4), n = 8;
    c.strokeStyle = `rgba(143,224,112,${0.4 + 0.5 * k})`; c.lineWidth = 0.09; c.setLineDash([0.3, 0.2]);
    c.beginPath(); c.moveTo(a.x, a.y + 0.06); c.lineTo(b.x, b.y + 0.06); c.stroke(); c.setLineDash([]);
    for (let i = 0; i <= n; i++) leaf(c, a.x + (b.x - a.x) * (i / n), a.y, 0.15 + 0.35 * k, 0.1, Math.PI / 2 + Math.sin(z.age * 40 + i) * 0.2, '#4fae4a', 0.025);
  },
  // Strangleroot: thorny vines thrashing up out of the ground.
  strangle(c, z, a, b) {
    const up = pop(z.age, 0.18), f = Math.min(1, Math.max(0, z.life) / 0.2);
    const L = b.x - a.x, n = Math.max(4, Math.round(L / 0.65));
    c.save();
    for (let i = 0; i <= n; i++) {
      const x = a.x + (i / n) * L, h = (2.4 + ((i * 7) % 4) * 0.45) * up * f, lean = ((i % 2) * 2 - 1) * 0.5;
      const pts = Array.from({ length: 12 }, (_, j) => { const k = j / 11; return [x + lean * k * k + Math.sin(k * 5 + z.age * 7 + i * 1.7) * 0.28 * k, a.y - 0.1 + h * k]; });
      vine(c, pts, 0.17 - (i % 3) * 0.02, i % 2 ? '#3f8f3c' : '#357a38');
      if (f > 0.5) for (const j of [4, 8]) leaf(c, pts[j][0], pts[j][1], 0.3, 0.11, j === 4 ? 0.5 : 2.6, '#69c443');
    }
    c.restore();
  },
};

// Summons (fxArt summonBody), at their centre. Plants on tilled soil come with data.size.
export const GARDEN_SUMMON = {
  sprout(c, s) {
    const k = (s.data.size ?? 1) * pop(s.age, 0.25) * 1.3, ready = !!s.data.primed;
    c.translate(0, -0.35); c.scale(k, k);
    c.fillStyle = DIRT; c.strokeStyle = O; c.lineWidth = 0.035;
    c.beginPath(); c.moveTo(-0.34, -0.02); c.quadraticCurveTo(0, 0.3, 0.34, -0.02); c.closePath(); c.fill(); c.stroke();
    if (ready) glowOn(c, '#b8ff8a', 8 + Math.sin(s.age * 7) * 5);
    const sway = Math.sin(s.age * 3) * 0.08;
    leaf(c, 0, 0.12, ready ? 0.46 : 0.26, 0.17, 0.75 + sway, '#7ed957');
    leaf(c, 0, 0.12, ready ? 0.42 : 0.22, 0.16, 2.35 + sway, '#69c443');
    glowOff(c);
    if (s.owner) disc(c, 0, 0.14, 0.07, s.owner.color, O, 0.025);
  },
  sunflower(c, s) {
    const k = (s.data.size ?? 1) * pop(s.age, 0.35), sway = Math.sin(s.age * 2) * 0.09;
    c.translate(0, -1.3); c.scale(k, k);
    vine(c, [[0, 0], [0.05, 0.5], [-0.03 + sway * 0.5, 1], [sway, 1.6]], 0.11, '#4f9a3a');
    leaf(c, 0.04, 0.5, 0.55, 0.2, 0.5 + sway, '#69c443'); leaf(c, 0, 0.75, 0.5, 0.18, 2.6 + sway, '#5fae46');
    c.translate(sway, 1.75);
    glowOn(c, '#ffd23c', 10 + Math.sin(s.age * 4) * 5);
    for (const [n, len, col, off] of [[12, 0.68, '#f2a82a', 0.26], [12, 0.6, '#ffd23c', 0]]) for (let i = 0; i < n; i++) leaf(c, 0, 0, len, 0.14, (i / n) * TAU + off, col, 0.025);
    glowOff(c);
    disc(c, 0, 0, 0.3, '#6a4020'); disc(c, 0, 0, 0.23, null, s.owner?.color ?? '#ffffff', 0.04);
    for (const x of [-0.09, 0.09]) disc(c, x, 0.04, 0.035, '#fff6d8', null);
    c.strokeStyle = '#fff6d8'; c.lineWidth = 0.03; c.beginPath(); c.arc(0, -0.02, 0.1, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
  },
  snapdragon(c, s) {
    const k = (s.data.size ?? 1) * pop(s.age, 0.35), aim = s.data.aim ?? { x: 1, y: 0 };
    const snap = Math.min(1, (s.data.flash ?? 0) / 0.3); // 1 → 0 through a bite
    const f = aim.x < 0 ? -1 : 1, reach = Math.sin(snap * Math.PI) * 0.8;
    const hx = f * 0.15 + aim.x * reach, hy = 1.35 + aim.y * reach + Math.sin(s.age * 2.5) * 0.05;
    c.translate(0, -1.1); c.scale(k, k);
    leaf(c, 0, 0.08, 0.75, 0.22, 0.35, '#5fae46'); leaf(c, 0, 0.08, 0.75, 0.22, 2.8, '#5fae46');
    vine(c, [[0, 0], [-f * 0.18, 0.45], [-f * 0.1, 0.95], [hx - aim.x * 0.2, hy - aim.y * 0.2]], 0.13, '#4f9a3a');
    c.translate(hx, hy); c.rotate(Math.atan2(aim.y, aim.x)); if (f < 0) c.scale(1, -1);
    const open = snap > 0.5 ? 0.05 : 0.45 + Math.sin(s.age * 4) * 0.1;
    for (const j of [-1, 1]) {
      c.save(); c.rotate(j * open);
      c.fillStyle = j > 0 ? '#e8487a' : '#c22c5e'; c.strokeStyle = O; c.lineWidth = 0.045;
      c.beginPath(); c.moveTo(-0.22, 0); c.quadraticCurveTo(-0.15, j * 0.5, 0.35, j * 0.4); c.quadraticCurveTo(0.8, j * 0.28, 0.82, 0); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#fff6e0';
      for (let i = 0; i < 4; i++) { const x = 0.2 + i * 0.16; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 0.13, 0); c.lineTo(x + 0.065, -j * 0.13); c.closePath(); c.fill(); }
      c.restore();
    }
    c.save(); c.rotate(open); disc(c, 0.22, 0.24, 0.1, '#ffe66a', O, 0.03); disc(c, 0.26, 0.24, 0.045, O, null); c.restore();
    disc(c, -0.2, 0, 0.14, s.owner?.color ?? '#69c443', O, 0.035);
  },
  // Rake Trap: the rake lying flat, teeth up, its handle along the ground.
  raketrap(c, s) {
    const side = (s.data.aim?.x ?? 1) < 0 ? -1 : 1;
    c.translate(0, -0.12); c.scale(side * pop(s.age, 0.15), 1);
    c.lineCap = 'round';
    for (const [col, w] of [[O, 0.19], ['#b98a52', 0.12]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(0, 0); c.lineTo(2.6, 0.02); c.stroke(); }
    c.strokeStyle = s.owner?.color ?? '#ffffff'; c.lineWidth = 0.12; c.beginPath(); c.moveTo(2.2, 0.02); c.lineTo(2.6, 0.02); c.stroke();
    for (const [col, w] of [[O, 0.13], [s.data.primed ? '#ffe0b0' : '#cdd5de', 0.07]]) {
      c.strokeStyle = col; c.lineWidth = w;
      for (const x of [-0.24, -0.08, 0.08, 0.24]) { c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x - 0.02, 0.25, x + 0.08, 0.4); c.stroke(); }
    }
    c.fillStyle = '#c0492f'; c.strokeStyle = O; c.lineWidth = 0.04; c.beginPath(); c.roundRect(-0.34, -0.09, 0.68, 0.18, 0.06); c.fill(); c.stroke();
  },
};
