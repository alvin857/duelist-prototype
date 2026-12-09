import { WEAPON_SCALE } from './constants.js';
import { drawWeaponArt } from './weaponArt.js';
import { peacockEye } from './weaponArtOlympus.js';

// Ability art for the Olympus set (v36, weapons/olympus.js), merged into fxArt.js's tables.
// Projectiles are drawn in their own frame (x along the flight, units of CHAR_SCALE × size), zones
// at their centre in CHAR_SCALE units (r: the zone radius), segment zones between their two ends
// in world units, summons in CHAR_SCALE units. Online the art sees only what the snapshot sends
// (style, colour, age, life, position, radius or segment), so nothing here reads other options.

const O = '#141826';
const TAU = Math.PI * 2;
const glowOn = (c, color, blur = 14) => { c.shadowColor = color; c.shadowBlur = blur; };
const glowOff = (c) => { c.shadowBlur = 0; };
const disc = (c, x, y, r, fill, stroke = O, lw = 0.04) => {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
};
const alpha = (hex, a) => {
  if (!hex?.startsWith('#')) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const fadeOf = (z, inT = 0.15, outT = 0.3) => Math.max(0, Math.min(1, z.age / inT, Math.max(0, z.life) / outT));

function heartPath(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y - s * 0.75);
  c.bezierCurveTo(x - s * 1.3, y + s * 0.1, x - s * 0.6, y + s * 1.05, x, y + s * 0.45);
  c.bezierCurveTo(x + s * 0.6, y + s * 1.05, x + s * 1.3, y + s * 0.1, x, y - s * 0.75);
  c.closePath();
}
function heart(c, x, y, s, fill = '#ff5a9a') { heartPath(c, x, y, s); c.fillStyle = fill; c.fill(); c.strokeStyle = O; c.lineWidth = 0.03; c.stroke(); }

function jagged(c, x0, y0, x1, y1, t, n = 6, amp = 0.12) {
  c.beginPath(); c.moveTo(x0, y0);
  for (let i = 1; i < n; i++) {
    const k = i / n, j = Math.sin(t * 31 + i * 2.3) * amp;
    c.lineTo(x0 + (x1 - x0) * k - (y1 - y0) * j * 0.3, y0 + (y1 - y0) * k + (x1 - x0) * j * 0.3);
  }
  c.lineTo(x1, y1);
}

// Athena's owl, wings beating; face: ±1, the way it looks.
export function drawOwl(c, age, face = 1) {
  const flap = Math.sin(age * 16);
  c.save();
  c.scale(face < 0 ? -1.35 : 1.35, 1.35);
  for (const s of [-1, 1]) {
    c.fillStyle = '#8a6438'; c.strokeStyle = O; c.lineWidth = 0.035;
    c.beginPath(); c.moveTo(s * 0.18, 0.1); c.quadraticCurveTo(s * 0.65, 0.25 + flap * 0.3, s * 0.6, -0.15 + flap * 0.2); c.quadraticCurveTo(s * 0.35, -0.12, s * 0.16, -0.15); c.closePath(); c.fill(); c.stroke();
  }
  c.fillStyle = '#b58a52'; c.beginPath(); c.ellipse(0, 0, 0.26, 0.34, 0, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = '#ecd8a8'; c.beginPath(); c.ellipse(0, -0.08, 0.16, 0.2, 0, 0, TAU); c.fill();
  for (const s of [-1, 1]) {
    c.fillStyle = '#8a6438'; c.beginPath(); c.moveTo(s * 0.08, 0.28); c.lineTo(s * 0.2, 0.44); c.lineTo(s * 0.22, 0.24); c.closePath(); c.fill(); c.stroke();
    disc(c, s * 0.1, 0.15, 0.085, '#fff3c8', O, 0.03);
    disc(c, s * 0.1 + 0.02, 0.15, 0.045, '#f2a83a', null);
    disc(c, s * 0.1 + 0.025, 0.15, 0.022, O, null);
  }
  c.fillStyle = '#f2a83a'; c.beginPath(); c.moveTo(-0.035, 0.08); c.lineTo(0.035, 0.08); c.lineTo(0.0, -0.0); c.closePath(); c.fill();
  c.restore();
}

// The anvil (Anvil Drop), w × h, centred.
export function drawAnvil(c, w, h, team) {
  const hw = w / 2, hh = h / 2;
  c.fillStyle = '#3a3d46'; c.strokeStyle = O; c.lineWidth = 0.06;
  c.beginPath();
  c.moveTo(-hw, hh); c.lineTo(hw * 0.75, hh); c.quadraticCurveTo(hw * 1.05, hh * 0.9, hw, hh * 0.35);
  c.lineTo(hw * 0.45, hh * 0.2); c.lineTo(hw * 0.3, -hh * 0.5); c.lineTo(hw * 0.55, -hh); c.lineTo(-hw * 0.55, -hh);
  c.lineTo(-hw * 0.3, -hh * 0.5); c.lineTo(-hw * 0.5, hh * 0.2); c.lineTo(-hw, hh * 0.3); c.closePath();
  c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(-hw * 0.95, hh * 0.72, hw * 1.65, hh * 0.18);
  if (team) { c.fillStyle = team; c.fillRect(-hw * 0.3, -hh * 0.8, hw * 0.6, hh * 0.22); }
}

export const OLY_PROJ = {
  // Spark Bolt: a short crackling bolt.
  spark(c, e) {
    glowOn(c, e.color, 16);
    c.strokeStyle = e.color; c.lineWidth = 0.1; c.lineCap = 'round';
    jagged(c, -0.45, 0, 0.3, 0, e.age, 5, 0.25); c.stroke();
    c.strokeStyle = '#ffffff'; c.lineWidth = 0.04;
    jagged(c, -0.35, 0, 0.3, 0, e.age, 5, 0.25); c.stroke();
    glowOff(c);
    disc(c, 0.3, 0, 0.09, '#ffffff', null);
  },
  owl(c, e) { c.rotate(-e.body.getAngle()); drawOwl(c, e.age, Math.cos(e.body.getAngle()) < 0 ? -1 : 1); },
  // Crescent Snare: a spinning silver crescent.
  crescent(c, e) {
    const r = e.r;
    glowOn(c, '#c4d4ff', 14);
    c.fillStyle = '#eef3ff'; c.strokeStyle = O; c.lineWidth = 0.035;
    c.beginPath(); c.arc(0, 0, r, 0.5, TAU - 0.5); c.arc(r * 0.45, 0, r * 0.7, TAU - 1.1, 1.1, true); c.closePath(); c.fill(); c.stroke();
    glowOff(c);
  },
  // Feather Darts: a teal feather with an eye at its tip.
  feather(c, e) {
    c.strokeStyle = '#1b6f62'; c.lineWidth = 0.025; c.beginPath(); c.moveTo(-0.3, 0); c.lineTo(0.22, 0); c.stroke();
    c.fillStyle = 'rgba(40,170,140,0.9)'; c.beginPath(); c.ellipse(0.0, 0, 0.22, 0.06, 0, 0, TAU); c.fill();
    peacockEye(c, 0.2, 0, 0.055);
  },
  heart(c, e) { c.rotate(-e.body.getAngle()); glowOn(c, e.color, 14); heart(c, 0, 0, e.r * 0.9, e.color); glowOff(c); },
  // Enchant: a pair of pink lips blowing a kiss, with little hearts.
  kiss(c, e) {
    c.rotate(-e.body.getAngle());
    glowOn(c, '#ff6fb0', 16);
    c.fillStyle = '#ff3d7f'; c.strokeStyle = O; c.lineWidth = 0.03;
    c.beginPath(); c.moveTo(-0.3, 0); c.quadraticCurveTo(-0.15, 0.17, 0, 0.07); c.quadraticCurveTo(0.15, 0.17, 0.3, 0); c.quadraticCurveTo(0, -0.22, -0.3, 0); c.fill(); c.stroke();
    glowOff(c);
    c.strokeStyle = '#a0103f'; c.lineWidth = 0.025; c.beginPath(); c.moveTo(-0.26, 0.0); c.quadraticCurveTo(0, 0.04, 0.26, 0.0); c.stroke();
    for (let i = 0; i < 2; i++) { const k = (e.age * 2 + i / 2) % 1; c.globalAlpha = 1 - k; heart(c, -0.2 - k * 0.4, 0.2 + k * 0.3 * (i ? 1 : -1), 0.07); c.globalAlpha = 1; }
  },
  grapes(c, e) {
    c.rotate(-e.body.getAngle());
    for (const [x, y] of [[0, 0.12], [-0.12, 0.08], [0.12, 0.08], [-0.06, -0.04], [0.06, -0.04], [0, -0.15]]) {
      disc(c, x, y, 0.09, '#8e3bbf', O, 0.025);
      disc(c, x - 0.03, y + 0.03, 0.025, 'rgba(255,255,255,0.5)', null);
    }
    c.fillStyle = '#5d9a3a'; c.beginPath(); c.ellipse(0.08, 0.24, 0.1, 0.05, 0.4, 0, TAU); c.fill();
    c.strokeStyle = '#6a4a2a'; c.lineWidth = 0.03; c.beginPath(); c.moveTo(0, 0.2); c.lineTo(-0.02, 0.3); c.stroke();
  },
  amphora(c, e) {
    c.fillStyle = '#c86a3c'; c.strokeStyle = O; c.lineWidth = 0.035;
    c.beginPath(); c.moveTo(-0.08, 0.36); c.lineTo(0.08, 0.36); c.lineTo(0.07, 0.26);
    c.bezierCurveTo(0.3, 0.18, 0.3, -0.22, 0.06, -0.34); c.lineTo(-0.06, -0.34); c.bezierCurveTo(-0.3, -0.22, -0.3, 0.18, -0.07, 0.26); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#1b1b22'; c.fillRect(-0.22, -0.04, 0.44, 0.07);
    c.strokeStyle = O; c.lineWidth = 0.035;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 0.07, 0.3); c.quadraticCurveTo(s * 0.26, 0.32, s * 0.2, 0.12); c.stroke(); }
  },
  anvil(c, e) { c.rotate(-e.body.getAngle()); drawAnvil(c, 1.5, 0.85, null); },
};

export const OLY_ZONE = {
  // Skyfall's target: a ring closing in, with a crosshair, darkening as the strike nears.
  skymark(c, z, r) {
    const k = Math.min(1, z.age / 0.8);
    c.strokeStyle = alpha(z.color, 0.9); c.lineWidth = 0.08; c.setLineDash([0.3, 0.2]);
    c.beginPath(); c.arc(0, 0, r * (1.6 - 0.6 * k), z.age * 2, z.age * 2 + TAU); c.stroke(); c.setLineDash([]);
    disc(c, 0, 0, r, alpha(z.color, 0.1 + 0.25 * k), alpha(z.color, 0.8), 0.05);
    c.strokeStyle = alpha('#ffffff', 0.7); c.lineWidth = 0.05;
    c.beginPath(); c.moveTo(-r * 0.4, 0); c.lineTo(r * 0.4, 0); c.moveTo(0, -r * 0.4); c.lineTo(0, r * 0.4); c.stroke();
  },
  // Thunderclap: the javelin standing where it landed, crackling at whoever is near.
  stormjavelin(c, z, r) {
    const f = fadeOf(z, 0.1, 0.25);
    c.save(); c.globalAlpha *= f;
    disc(c, 0, 0, r, alpha(z.color, 0.08), alpha(z.color, 0.45), 0.04);
    glowOn(c, z.color, 14);
    c.strokeStyle = alpha('#ffffff', 0.85); c.lineWidth = 0.04;
    for (let i = 0; i < 3; i++) {
      const a = Math.sin(z.age * 7 + i * 2.1) * Math.PI;
      jagged(c, 0, 1.4, Math.cos(a) * r * 0.9, 0.2 + Math.abs(Math.sin(a)) * r * 0.7, z.age + i, 5, 0.18); c.stroke();
    }
    glowOff(c);
    c.save(); c.translate(0, 2.1 * WEAPON_SCALE - 0.3); c.scale(WEAPON_SCALE, WEAPON_SCALE);
    drawWeaponArt(c, 'javelin', z.owner?.color ?? '#ffffff', null, z.age);
    c.restore();
    c.restore();
  },
  // Gorgon's Gaze's stone: a cracked grey shell over the statue.
  petrify(c, z) {
    const f = fadeOf(z, 0.12, 0.25);
    c.save(); c.globalAlpha *= f * 0.8;
    c.fillStyle = '#9aa3ad'; c.strokeStyle = '#5a616b'; c.lineWidth = 0.06;
    c.beginPath(); c.ellipse(0, -0.75, 1.05, 2.55, 0, 0, TAU); c.fill(); c.stroke();
    c.strokeStyle = '#6c737d'; c.lineWidth = 0.04;
    for (const pts of [[[-0.4, 1.2], [-0.2, 0.6], [-0.35, 0.1]], [[0.3, 0.4], [0.1, -0.3], [0.35, -0.9]], [[-0.2, -1.6], [0.05, -2.2], [-0.15, -2.8]]]) {
      c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(-0.4, 0.4, 0.15, 0.9, 0.2, 0, TAU); c.fill();
    c.restore();
  },
  // Sunbeam's charge: a sun gathering at the disc.
  suncharge(c, z, r) {
    const k = Math.min(1, z.age / 0.5);
    glowOn(c, '#ffb02e', 30 * k);
    disc(c, 0, 0, r * k, alpha('#ffe68a', 0.75), null);
    disc(c, 0, 0, r * k * 0.5, '#ffffff', null);
    glowOff(c);
    c.strokeStyle = alpha('#ffc93c', 0.8); c.lineWidth = 0.05;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + z.age * 4; c.beginPath(); c.moveTo(Math.cos(a) * r * 1.6 * (1 - k), Math.sin(a) * r * 1.6 * (1 - k)); c.lineTo(Math.cos(a) * r * (2 - k), Math.sin(a) * r * (2 - k)); c.stroke(); }
  },
  // Hymn of Healing: a golden ring spreading out, with notes riding it.
  hymn(c, z, r) {
    const k = Math.min(1, z.age / 0.45), f = Math.min(1, Math.max(0, z.life) / 0.3);
    c.save(); c.globalAlpha *= f;
    glowOn(c, z.color, 16);
    disc(c, 0, 0, r * k, alpha(z.color, 0.12), alpha(z.color, 0.9), 0.1);
    glowOff(c);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + z.age * 1.5;
      c.save(); c.translate(Math.cos(a) * r * k, Math.sin(a) * r * k);
      c.fillStyle = z.color; c.strokeStyle = O; c.lineWidth = 0.03;
      c.beginPath(); c.ellipse(0, 0, 0.16, 0.12, -0.4, 0, TAU); c.fill(); c.stroke(); c.fillRect(0.11, 0, 0.05, 0.38);
      c.restore();
    }
    c.restore();
  },
  // Hundred Eyes: a peacock eye watching over the marked fighter's head, blinking now and then.
  eyes(c, z) {
    const f = fadeOf(z, 0.2, 0.3);
    c.save(); c.globalAlpha *= f;
    c.translate(0.95, 1.4); // beside the head (over it, the HP bar would hide it)
    const blink = (z.age % 1.6) > 1.5 ? 0.25 : 1;
    c.scale(1, blink);
    peacockEye(c, 0, 0, 0.26, '#2fd0b8');
    c.restore();
  },
  // Peacock's Pride: a full peacock tail fanned open behind the fighter.
  peacocktail(c, z, r) {
    const open = Math.min(1, z.age / 0.2), f = Math.min(1, Math.max(0, z.life) / 0.25);
    c.save(); c.globalAlpha *= f * 0.9;
    const n = 13;
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + (i - (n - 1) / 2) * 0.24 * open, len = r * (0.9 + 0.1 * Math.sin(i * 1.7));
      const tx = Math.cos(a) * len, ty = -0.6 + Math.sin(a) * len;
      c.strokeStyle = '#1b6f62'; c.lineWidth = 0.04; c.beginPath(); c.moveTo(0, -0.6); c.lineTo(tx, ty); c.stroke();
      c.fillStyle = 'rgba(40,170,140,0.6)'; c.beginPath(); c.ellipse(tx * 0.6, -0.6 + (ty + 0.6) * 0.6, 0.22, len * 0.35, a - Math.PI / 2, 0, TAU); c.fill();
      peacockEye(c, tx, ty, 0.2);
    }
    c.restore();
  },
  // Enchant: hearts circling the charmed fighter's head.
  hearts(c, z) {
    const f = fadeOf(z, 0.1, 0.25);
    c.save(); c.globalAlpha *= f;
    for (let i = 0; i < 3; i++) {
      const a = z.age * 4 + (i / 3) * TAU;
      glowOn(c, '#ff6fb0', 8);
      heart(c, Math.cos(a) * 0.85, 1.35 + Math.sin(a) * 0.25, 0.17);
      glowOff(c);
    }
    c.restore();
  },
  // Reflection: a shimmering rose-white bubble with glints.
  mirrorshine(c, z, r) {
    const f = fadeOf(z, 0.1, 0.25);
    c.save(); c.globalAlpha *= f;
    const g = c.createRadialGradient(-r * 0.3, r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(0.8, alpha(z.color, 0.12)); g.addColorStop(1, alpha('#ffd0e6', 0.45));
    disc(c, 0, 0, r, g, alpha('#ffffff', 0.7), 0.05);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + z.age * 2.5, x = Math.cos(a) * r * 0.85, y = Math.sin(a) * r * 0.85, s = 0.12 + 0.05 * Math.sin(z.age * 9 + i);
      c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(x, y + s); c.lineTo(x + s * 0.25, y); c.lineTo(x, y - s); c.lineTo(x - s * 0.25, y); c.fill();
    }
    c.restore();
  },
  // Wine Flood: a pool of wine on the floor, bubbling.
  winepool(c, z, r) {
    const k = Math.min(1, z.age / 0.2), f = Math.min(1, Math.max(0, z.life) / 0.4);
    c.save(); c.globalAlpha *= f;
    c.strokeStyle = 'rgba(176,79,208,0.45)'; c.lineWidth = 0.05; c.setLineDash([0.25, 0.2]);
    c.beginPath(); c.arc(0, 0, r * k, 0, TAU); c.stroke(); c.setLineDash([]);
    c.save(); c.scale(1, 0.22);
    disc(c, 0, -0.4, r * 1.05 * k, 'rgba(142,42,106,0.85)', 'rgba(60,8,50,0.8)', 0.12);
    disc(c, -r * 0.3, 0.2, r * 0.35 * k, 'rgba(255,255,255,0.18)', null);
    c.restore();
    for (let i = 0; i < 7; i++) {
      const q = (z.age * 0.8 + i / 7) % 1, x = Math.sin(i * 2.4) * r * 0.75;
      disc(c, x, 0.2 + q * 2.2, 0.1 * (1 - q) + 0.03, alpha('#c86ad8', 0.8 * (1 - q)), null);
    }
    c.restore();
  },
  // Maenad Frenzy: ivy and grapes whirling round the fighter.
  frenzy(c, z, r) {
    const f = fadeOf(z, 0.15, 0.4);
    c.save(); c.globalAlpha *= f;
    for (let i = 0; i < 2; i++) {
      c.strokeStyle = '#4f8a3a'; c.lineWidth = 0.07;
      c.beginPath();
      for (let k = 0; k <= 30; k++) { const t = k / 30, a = t * TAU * 1.4 + z.age * 3 + i * Math.PI; c.lineTo(Math.cos(a) * r, -2.4 + t * 4); }
      c.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const a = z.age * 3 + i * 1.05, y = -2.2 + (i / 6) * 4;
      c.fillStyle = i % 2 ? '#5d9a3a' : '#8e3bbf';
      c.beginPath(); c.ellipse(Math.cos(a) * r, y, 0.13, 0.08, a, 0, TAU); c.fill();
    }
    c.restore();
  },
  // Bountiful Earth: flowers sprouting round the fighter's feet.
  flowers(c, z, r) {
    const grow = Math.min(1, z.age / 0.6) * 1.7;
    const petals = ['#ff9ad0', '#ffe066', '#ffffff', '#c8a0ff'];
    for (let i = 0; i < 7; i++) {
      const x = (i / 6 - 0.5) * 2 * r, h = (0.25 + ((i * 37) % 5) * 0.05) * grow;
      c.strokeStyle = '#4f8a3a'; c.lineWidth = 0.04; c.beginPath(); c.moveTo(x, -0.2); c.lineTo(x + Math.sin(z.age * 2 + i) * 0.04, -0.2 + h); c.stroke();
      const fx = x + Math.sin(z.age * 2 + i) * 0.04, fy = -0.2 + h;
      for (let p = 0; p < 5; p++) { const a = (p / 5) * TAU; disc(c, fx + Math.cos(a) * 0.06 * grow, fy + Math.sin(a) * 0.06 * grow, 0.045 * grow, petals[i % 4], null); }
      disc(c, fx, fy, 0.035 * grow, '#ffb02e', null);
    }
  },
  // Anvil Drop's target: a shadow growing under the falling anvil.
  anvilmark(c, z, r) {
    const k = Math.min(1, z.age / 0.55);
    c.save(); c.scale(1, 0.3);
    disc(c, 0, 0, r * (0.4 + 0.6 * k), `rgba(0,0,0,${0.2 + 0.3 * k})`, null);
    c.restore();
    c.strokeStyle = alpha(z.color, 0.85); c.lineWidth = 0.06; c.setLineDash([0.2, 0.15]);
    c.beginPath(); c.arc(0, 0.2, r, 0, TAU); c.stroke(); c.setLineDash([]);
  },
};
// Gorgon's Gaze (a cone) uses fxArt's generic cone drawing.

// Segment zones: (c, z, a, b) in world units.
export const OLY_SEG = {
  // Sunbeam: a thick golden beam with a white-hot core.
  sunbeam(c, z, a, b) {
    const f = Math.min(1, z.age / 0.08, Math.max(0, z.life) / 0.2);
    const w = (z.o.width ?? 0.6) * (0.85 + 0.15 * Math.sin(z.age * 40));
    c.save(); c.globalAlpha *= f; c.lineCap = 'round';
    glowOn(c, '#ffb02e', 30);
    c.strokeStyle = alpha('#ffc93c', 0.75); c.lineWidth = w * 2.2; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    glowOff(c);
    c.strokeStyle = '#fff6c8'; c.lineWidth = w * 0.9; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    c.restore();
  },
  // Entangling Grain: wheat springing up along the ground.
  wheat(c, z, a, b) {
    const grow = Math.min(1, z.age / 0.2), f = Math.min(1, Math.max(0, z.life) / 0.25);
    const n = Math.max(4, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 0.35));
    c.save(); c.globalAlpha *= f;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = a.x + (b.x - a.x) * t, y0 = a.y + (b.y - a.y) * t - 0.5;
      const h = (1.1 + ((i * 53) % 7) * 0.08) * grow, sway = Math.sin(z.age * 6 + i) * 0.08;
      c.strokeStyle = '#8fae5e'; c.lineWidth = 0.05; c.beginPath(); c.moveTo(x, y0); c.quadraticCurveTo(x + sway, y0 + h * 0.6, x + sway * 1.5, y0 + h); c.stroke();
      c.fillStyle = '#e8c15a';
      for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(x + sway * 1.5 + (k % 2 ? 0.05 : -0.05), y0 + h - k * 0.1, 0.04, 0.07, k % 2 ? -0.4 : 0.4, 0, TAU); c.fill(); }
    }
    c.restore();
  },
  // Molten Forge: glowing cracks across the floor, spitting embers.
  magma(c, z, a, b) {
    const f = Math.min(1, z.age / 0.1, Math.max(0, z.life) / 0.35);
    c.save(); c.globalAlpha *= f; c.lineCap = 'round'; c.lineJoin = 'round';
    const y = (a.y + b.y) / 2 - 0.3;
    const crack = (w, col) => {
      c.strokeStyle = col; c.lineWidth = w; c.beginPath();
      for (let i = 0; i <= 24; i++) { const t = i / 24, x = a.x + (b.x - a.x) * t; c.lineTo(x, y + Math.sin(i * 2.9) * 0.12); }
      c.stroke();
    };
    glowOn(c, '#ff6a2a', 20);
    crack(0.32, 'rgba(255,90,30,0.8)');
    glowOff(c);
    crack(0.12, '#ffe08a');
    for (let i = 0; i < 10; i++) {
      const q = (z.age * 1.4 + i / 10) % 1, x = a.x + (b.x - a.x) * ((i * 0.37) % 1);
      disc(c, x, y + q * 1.4, 0.06 * (1 - q) + 0.02, alpha('#ffb02e', 1 - q), null);
    }
    c.restore();
  },
  // Reap: a golden crescent swept out in front (from a, reaching toward b).
  reaparc(c, z, a, b) {
    const R = Math.hypot(b.x - a.x, b.y - a.y), face = b.x < a.x ? -1 : 1;
    const k = Math.min(1, z.age / 0.15), f = Math.min(1, Math.max(0, z.life) / 0.15);
    const a0 = face > 0 ? 1.3 : Math.PI - 1.3, a1 = face > 0 ? 1.3 - 2.4 * k : Math.PI - 1.3 + 2.4 * k;
    c.save(); c.globalAlpha *= f;
    glowOn(c, '#ffd84a', 18);
    c.fillStyle = alpha('#f2c040', 0.65);
    c.beginPath();
    c.arc(a.x, a.y, R, a0, a1, face > 0);
    c.arc(a.x + face * R * 0.18, a.y, R * 0.78, a1, a0, face < 0);
    c.closePath(); c.fill();
    glowOff(c);
    c.restore();
  },
};
