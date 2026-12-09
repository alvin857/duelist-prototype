import { GOLD, O, STEEL, circle, ellipse, glow, line, noGlow, parseColor, poly, rect, shade, shape } from './artKit.js';

// Held art for the Olympus set (v36, weapons/olympus.js), in the shaded style of weaponArtHD.js.
// Same frame as weaponArt.js: grip at the origin, the weapon extending toward -y, sized to match
// its physics pieces. `rdy` is the ready ability's colour (the part that lights up), `t` the time
// for animated parts. Merged over ART in weaponArt.js.

const TAU = Math.PI * 2;
const darken = (col, k = 0.35) => { const rgb = parseColor(col); return rgb ? shade(rgb, -k) : col; };
const BRONZE = '#cf8f45';
const GOLDEN = '#f2c040';

// Team-coloured cord wrapped round a handle.
function wrap(c, x0, x1, y0, y1, color, step = 0.09) {
  rect(c, x0, y0, x1, y1, color);
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.025;
  for (let y = y0 - 0.02; y > y1; y -= step) { c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y - step * 0.55); c.stroke(); }
}

// A jagged bolt from (x0, y0) to (x1, y1), its kinks shifting with t.
function bolt(c, x0, y0, x1, y1, color, w, t, n = 6, amp = 0.06) {
  c.beginPath(); c.moveTo(x0, y0);
  for (let i = 1; i < n; i++) {
    const k = i / n, j = Math.sin(t * 23 + i * 2.7) * amp;
    c.lineTo(x0 + (x1 - x0) * k + j, y0 + (y1 - y0) * k + j * 0.4);
  }
  c.lineTo(x1, y1);
  c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.stroke();
}

// A peacock feather's eye (Peacock Fan, its darts, Hundred Eyes).
export function peacockEye(c, x, y, r, lit = null) {
  if (lit) glow(c, lit, 12);
  ellipse(c, x, y, r, r * 1.25, '#1f9e86');
  noGlow(c);
  c.fillStyle = GOLDEN; c.beginPath(); c.ellipse(x, y, r * 0.72, r * 0.9, 0, 0, TAU); c.fill();
  c.fillStyle = lit ?? '#2a57d8'; c.beginPath(); c.ellipse(x, y - r * 0.08, r * 0.5, r * 0.62, 0, 0, TAU); c.fill();
  c.fillStyle = '#10163a'; c.beginPath(); c.ellipse(x, y - r * 0.12, r * 0.26, r * 0.34, 0, 0, TAU); c.fill();
}

export const OLYMPUS_ART = {
  // Javelin (Zeus): a golden shaft wound with crackling blue lightning, a jagged lightning head.
  javelin(c, team, rdy, t = 0) {
    shape(c, () => c.rect(-0.05, 0.4, 0.1, -2.15), GOLDEN, 0.04, [-0.05, 0.05]);
    wrap(c, -0.065, 0.065, 0.16, -0.18, team);
    for (const y of [0.32, -0.26, -1.7]) rect(c, -0.075, y, 0.075, y - 0.06, '#e8eef6');
    glow(c, '#8fd8ff', 12);
    c.strokeStyle = 'rgba(143,216,255,0.85)'; c.lineWidth = 0.025;
    c.beginPath();
    for (let y = -0.3; y > -1.68; y -= 0.04) c.lineTo(Math.sin(y * 9 + t * 8) * 0.085, y);
    c.stroke();
    // the head: a forked bolt of lightning
    const head = rdy ?? '#bfe9ff';
    glow(c, head, 18);
    shape(c, () => {
      c.moveTo(-0.07, -1.76); c.lineTo(0.09, -1.76); c.lineTo(0.02, -1.92); c.lineTo(0.13, -1.92);
      c.lineTo(-0.02, -2.32); c.lineTo(0.02, -2.02); c.lineTo(-0.1, -2.02);
    }, head, 0.035, [-0.1, 0.13]);
    noGlow(c);
    bolt(c, 0, -1.8, 0.02, -2.2, 'rgba(255,255,255,0.9)', 0.02, t, 4, 0.02);
  },

  // Medusa Shield (Athena): a round bronze shield, a team-coloured ring, and Medusa's face with
  // snakes for hair; her eyes glow (in the ready ability's colour).
  medusaShield(c, team, rdy, t = 0) {
    const cy = -0.45;
    circle(c, 0, cy, 0.62, BRONZE);
    c.strokeStyle = darken(BRONZE, 0.3); c.lineWidth = 0.035;
    c.beginPath(); c.arc(0, cy, 0.54, 0, TAU); c.stroke();
    c.strokeStyle = team; c.lineWidth = 0.07;
    c.beginPath(); c.arc(0, cy, 0.46, 0, TAU); c.stroke();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; circle(c, Math.cos(a) * 0.58, cy + Math.sin(a) * 0.58, 0.025, '#f2d28a'); }
    // snakes
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.2, wob = Math.sin(t * 5 + i) * 0.04;
      const x0 = Math.cos(a) * 0.17, y0 = cy + Math.sin(a) * 0.17;
      const x1 = Math.cos(a + 0.35) * 0.36 + wob, y1 = cy + Math.sin(a + 0.35) * 0.36;
      c.strokeStyle = O; c.lineWidth = 0.065; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(Math.cos(a - 0.3) * 0.3, cy + Math.sin(a - 0.3) * 0.3, x1, y1); c.stroke();
      c.strokeStyle = '#4f9a4a'; c.lineWidth = 0.04;
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(Math.cos(a - 0.3) * 0.3, cy + Math.sin(a - 0.3) * 0.3, x1, y1); c.stroke();
      c.fillStyle = '#4f9a4a'; c.beginPath(); c.arc(x1, y1, 0.035, 0, TAU); c.fill();
    }
    // the face
    circle(c, 0, cy, 0.18, '#9fc79a');
    const eye = rdy ?? '#7dffb0';
    glow(c, eye, rdy ? 14 : 6);
    for (const x of [-0.065, 0.065]) { c.fillStyle = eye; c.beginPath(); c.ellipse(x, cy - 0.04, 0.035, 0.022, 0, 0, TAU); c.fill(); }
    noGlow(c);
    line(c, [[-0.05, cy + 0.09], [0, cy + 0.07], [0.05, cy + 0.09]], O, 0.02);
    // the owl on the rim
    const ox = 0.38, oy = cy - 0.46;
    ellipse(c, ox, oy, 0.09, 0.12, '#b58a52');
    for (const x of [-0.035, 0.035]) { circle(c, ox + x, oy - 0.035, 0.03, '#fff3c8'); c.fillStyle = O; c.beginPath(); c.arc(ox + x, oy - 0.035, 0.012, 0, TAU); c.fill(); }
    poly(c, [[ox - 0.015, oy], [ox + 0.015, oy], [ox, oy + 0.035]], '#f2a83a');
  },

  // Sun Disc (Apollo): a blazing golden disc ringed with turning rays; the core takes the ready colour.
  sunDisc(c, team, rdy, t = 0) {
    rect(c, -0.05, 0.08, 0.05, -0.06, team);
    const cy = -0.42;
    glow(c, '#ffb02e', 16);
    c.fillStyle = '#ffcf4a';
    c.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + t * 1.5, r = i % 2 ? 0.3 : 0.44;
      c.lineTo(Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    c.closePath(); c.fill(); c.strokeStyle = O; c.lineWidth = 0.035; c.stroke();
    noGlow(c);
    circle(c, 0, cy, 0.27, '#ffa62a');
    c.strokeStyle = team; c.lineWidth = 0.04; c.beginPath(); c.arc(0, cy, 0.22, 0, TAU); c.stroke();
    if (rdy) glow(c, rdy, 16);
    const g = c.createRadialGradient(-0.04, cy + 0.04, 0.01, 0, cy, 0.17);
    g.addColorStop(0, '#fffbe0'); g.addColorStop(1, rdy ?? '#ffd84a');
    c.fillStyle = g; c.beginPath(); c.arc(0, cy, 0.17, 0, TAU); c.fill();
    noGlow(c);
  },

  // Moonblades (Artemis): a knuckle grip and a silver crescent moon of a blade, glowing pale blue.
  moonblade(c, team, rdy) {
    glow(c, rdy ?? '#c4d4ff', rdy ? 16 : 8);
    shape(c, () => {
      c.moveTo(-0.08, -0.12);
      c.bezierCurveTo(-0.36, -0.35, -0.3, -0.75, 0.04, -0.9);
      c.bezierCurveTo(-0.12, -0.7, -0.14, -0.38, 0.06, -0.14);
    }, '#e6eeff', 0.035, [-0.36, 0.06]);
    noGlow(c);
    line(c, [[-0.12, -0.2], [-0.24, -0.5], [-0.14, -0.78]], rdy ?? 'rgba(255,255,255,0.85)', 0.02);
    shape(c, () => { c.moveTo(-0.16, 0.04); c.lineTo(-0.16, -0.12); c.quadraticCurveTo(0, -0.18, 0.16, -0.12); c.lineTo(0.16, 0.04); c.quadraticCurveTo(0, 0.1, -0.16, 0.04); }, '#9aa3ad', 0.04, [-0.16, 0.16]);
    for (const x of [-0.08, 0, 0.08]) ellipse(c, x, -0.04, 0.03, 0.025, team);
    circle(c, 0.12, -0.12, 0.035, '#f4f8ff');
  },

  // Forge Hammer (Hephaestus): a blackened iron sledge with cracks glowing from the forge.
  forgeHammer(c, team, rdy, t = 0) {
    rect(c, -0.06, 0.05, 0.06, -1.7, '#4a3020');
    wrap(c, -0.07, 0.07, 0.03, -0.42, team);
    rect(c, -0.08, -1.62, 0.08, -1.7, '#6c7380');
    shape(c, () => c.rect(-0.44, -1.67, 0.88, -0.56), '#3a3d46', 0.05, [-0.44, 0.44]);
    rect(c, -0.5, -1.7, -0.42, -2.2, '#2a2d34');
    rect(c, 0.42, -1.7, 0.5, -2.2, '#2a2d34');
    const hot = rdy ?? '#ff8a2a';
    const flick = 0.7 + 0.3 * Math.sin(t * 9);
    glow(c, hot, 14 * flick);
    for (const pts of [[[-0.3, -1.75], [-0.2, -1.88], [-0.26, -2.0], [-0.14, -2.12]], [[0.1, -1.72], [0.02, -1.9], [0.14, -2.02]], [[0.3, -1.95], [0.2, -2.1], [0.32, -2.18]]]) line(c, pts, hot, 0.035);
    noGlow(c);
    c.fillStyle = `rgba(255,${Math.round(180 * flick)},60,0.5)`;
    for (const [x, y] of [[-0.14, -2.12], [0.14, -2.02], [0.32, -2.18]]) { c.beginPath(); c.arc(x, y, 0.025, 0, TAU); c.fill(); }
  },

  // Peacock Fan (Hera): a gold handle and seven feathers fanned out, each ending in an eye; the
  // eyes light up in the ready colour.
  peacockFan(c, team, rdy) {
    const px = 0, py = -0.3;
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.36, len = 0.82 - Math.abs(i - 3) * 0.04;
      const tx = px + Math.cos(a) * len, ty = py + Math.sin(a) * len;
      line(c, [[px, py], [tx, ty]], '#1b6f62', 0.02);
      c.fillStyle = 'rgba(40,170,140,0.85)';
      c.beginPath(); c.ellipse((px + tx) / 2 + (tx - px) * 0.15, (py + ty) / 2 + (ty - py) * 0.15, 0.09, len * 0.38, -(a + Math.PI / 2), 0, TAU); c.fill();
      peacockEye(c, tx, ty, 0.085, rdy);
    }
    rect(c, -0.05, 0.06, 0.05, -0.3, GOLDEN);
    rect(c, -0.06, -0.06, 0.06, -0.16, team);
    circle(c, 0, -0.3, 0.06, GOLDEN);
  },

  // Mirror (Aphrodite): a rose-gold hand mirror in a scalloped shell frame, a heart on top.
  mirror(c, team, rdy) {
    shape(c, () => { c.moveTo(-0.05, 0.06); c.lineTo(-0.035, -0.42); c.lineTo(0.035, -0.42); c.lineTo(0.05, 0.06); }, '#e8a38c', 0.035, [-0.05, 0.05]);
    rect(c, -0.055, -0.14, 0.055, -0.22, team);
    const cy = -0.78;
    c.fillStyle = '#e8a38c'; c.strokeStyle = O; c.lineWidth = 0.035;
    c.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * TAU, wav = 1 + 0.07 * Math.cos(a * 10);
      c.lineTo(Math.cos(a) * 0.33 * wav, cy + Math.sin(a) * 0.4 * wav);
    }
    c.closePath(); c.fill(); c.stroke();
    const g = c.createLinearGradient(-0.25, cy + 0.3, 0.25, cy - 0.3);
    g.addColorStop(0, '#f4fbff'); g.addColorStop(0.5, rdy ? rdy : '#bfe3ff'); g.addColorStop(1, '#8fb8e8');
    if (rdy) glow(c, rdy, 14);
    c.fillStyle = g; c.beginPath(); c.ellipse(0, cy, 0.25, 0.31, 0, 0, TAU); c.fill(); c.stroke();
    noGlow(c);
    c.fillStyle = 'rgba(255,255,255,0.7)';
    c.beginPath(); c.moveTo(-0.17, cy - 0.05); c.lineTo(-0.05, cy + 0.2); c.lineTo(0.0, cy + 0.17); c.lineTo(-0.12, cy - 0.09); c.fill();
    // heart on top
    // (the art frame has +y toward the grip, so the heart's point is at +y)
    const hy = cy - 0.46;
    c.fillStyle = '#ff5a9a'; c.beginPath();
    c.moveTo(0, hy + 0.07); c.bezierCurveTo(-0.13, hy - 0.01, -0.07, hy - 0.12, 0, hy - 0.05); c.bezierCurveTo(0.07, hy - 0.12, 0.13, hy - 0.01, 0, hy + 0.07);
    c.fill(); c.stroke();
  },

  // Golden Sickle (Demeter): a wooden handle bound with a wheat sheaf and a golden crescent blade.
  goldenSickle(c, team, rdy) {
    shape(c, () => c.rect(-0.055, 0.06, 0.11, -0.62), '#a0663a', 0.04, [-0.055, 0.055]);
    wrap(c, -0.065, 0.065, 0.04, -0.24, team);
    for (const [x, a] of [[-0.06, -0.25], [0.06, 0.25]]) {
      line(c, [[x * 0.5, -0.3], [x * 2.2, -0.72]], '#c8a04a', 0.02);
      c.fillStyle = '#e8c15a';
      for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(x * 2.2 - x * 0.2 * k, -0.72 + k * 0.06, 0.022, 0.04, a, 0, TAU); c.fill(); }
    }
    rect(c, -0.075, -0.56, 0.075, -0.64, '#6c7380');
    if (rdy) glow(c, rdy, 14);
    shape(c, () => {
      c.moveTo(-0.04, -0.6);
      c.bezierCurveTo(-0.28, -0.82, -0.08, -1.28, 0.32, -1.16);
      c.bezierCurveTo(0.0, -1.12, -0.1, -0.86, 0.05, -0.62);
    }, '#f2c040', 0.035, [-0.28, 0.32]);
    noGlow(c);
    line(c, [[0.0, -0.66], [-0.12, -0.88], [0.02, -1.08], [0.28, -1.15]], rdy ?? 'rgba(255,255,255,0.75)', 0.02);
  },

  // Goblet (Dionysus): a golden cup of wine on a knotted stem, a team gem and a bunch of grapes.
  goblet(c, team, rdy, t = 0) {
    ellipse(c, 0, 0.0, 0.2, 0.05, GOLDEN);
    shape(c, () => { c.moveTo(-0.04, -0.02); c.lineTo(-0.03, -0.36); c.lineTo(0.03, -0.36); c.lineTo(0.04, -0.02); }, GOLDEN, 0.035, [-0.04, 0.04]);
    ellipse(c, 0, -0.2, 0.06, 0.045, GOLD);
    shape(c, () => {
      c.moveTo(-0.05, -0.36);
      c.bezierCurveTo(-0.24, -0.42, -0.27, -0.62, -0.25, -0.8);
      c.lineTo(0.25, -0.8);
      c.bezierCurveTo(0.27, -0.62, 0.24, -0.42, 0.05, -0.36);
    }, GOLDEN, 0.04, [-0.27, 0.27]);
    const wine = rdy ?? '#7a1f6a';
    if (rdy) glow(c, rdy, 12);
    ellipse(c, 0, -0.8, 0.25, 0.06, wine);
    noGlow(c);
    c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.ellipse(-0.08 + Math.sin(t * 2) * 0.03, -0.81, 0.06, 0.015, 0, 0, TAU); c.fill();
    circle(c, 0, -0.56, 0.05, team);
    for (const [x, y] of [[0.24, -0.5], [0.3, -0.42], [0.2, -0.4], [0.27, -0.33], [0.33, -0.5]]) circle(c, x, y, 0.045, '#8e3bbf');
    ellipse(c, 0.28, -0.58, 0.07, 0.035, '#5d9a3a', 0.4);
  },
};
