import { O, STEEL, circle, ellipse, glow, line, noGlow, parseColor, rect, shade, shape } from './artKit.js';

// Held art for the Garden set (v37, weapons/garden.js), in the shaded style of weaponArtHD.js.
// Same frame as weaponArt.js: grip at the origin, the weapon extending toward -y, sized to match its
// physics pieces. `rdy` is the ready ability's colour (the part that lights up), `t` the time for
// animated parts. Merged over ART in weaponArt.js. The shapes the effects share are exported.

const TAU = Math.PI * 2;
const ASH = '#b98a52';
const IRON = '#8d97a3';
const GREEN = '#5fae46';

// A leaf from (x, y) pointing along angle a, with its midrib.
export function leaf(c, x, y, len, w, a, fill = GREEN, lw = 0.03) {
  c.save(); c.translate(x, y); c.rotate(a);
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * 0.4, w, len, 0); c.quadraticCurveTo(len * 0.4, -w, 0, 0); c.closePath();
  c.fillStyle = fill; c.fill(); c.strokeStyle = O; c.lineWidth = lw; c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = lw * 0.6; c.beginPath(); c.moveTo(len * 0.12, 0); c.lineTo(len * 0.8, 0); c.stroke();
  c.restore();
}

// A small bright point (poly() outlines are too heavy for these).
function spike(c, pts, fill) {
  c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
  c.fillStyle = fill; c.fill(); c.strokeStyle = O; c.lineWidth = 0.025; c.lineJoin = 'round'; c.stroke();
}

// Wooden shaft with a team-coloured grip wrap near the hand.
function handle(c, team, y1, w = 0.055) {
  rect(c, -w, 0.1, w, y1, ASH);
  c.strokeStyle = 'rgba(80,45,15,0.4)'; c.lineWidth = 0.015;
  c.beginPath(); c.moveTo(-w * 0.3, 0.05); c.lineTo(-w * 0.2, y1); c.moveTo(w * 0.4, 0); c.lineTo(w * 0.3, y1); c.stroke();
  rect(c, -w - 0.015, 0.02, w + 0.015, -0.3, team);
  c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 0.02;
  for (let y = -0.04; y > -0.28; y -= 0.07) { c.beginPath(); c.moveTo(-w, y); c.lineTo(w, y - 0.04); c.stroke(); }
}

// A tomato of radius r round the origin, its star of sepals toward `up` (+1 / -1 in y).
export function drawTomato(c, r, color, up = 1) {
  const rgb = parseColor(color);
  const g = c.createRadialGradient(-r * 0.35, up * r * 0.35, r * 0.1, 0, 0, r * 1.15);
  g.addColorStop(0, shade(rgb, 0.45)); g.addColorStop(0.45, color); g.addColorStop(1, shade(rgb, -0.4));
  c.fillStyle = g; c.strokeStyle = O; c.lineWidth = 0.04;
  c.beginPath(); c.ellipse(0, 0, r * 1.06, r * 0.94, 0, 0, TAU); c.fill(); c.stroke();
  c.strokeStyle = shade(rgb, -0.25); c.lineWidth = 0.02;
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * r * 0.15, up * r * 0.75); c.quadraticCurveTo(s * r * 0.7, up * r * 0.3, s * r * 0.55, -up * r * 0.5); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.ellipse(-r * 0.45, up * r * 0.35, r * 0.13, r * 0.22, up * 0.6, 0, TAU); c.fill();
  for (let i = 0; i < 5; i++) leaf(c, 0, up * r * 0.82, r * 0.62, r * 0.2, up * (Math.PI / 2 + (i - 2) * 0.85), '#4f9a3a', 0.02);
  c.strokeStyle = '#3d6e2a'; c.lineWidth = r * 0.16; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0, up * r * 0.85); c.quadraticCurveTo(r * 0.05, up * r * 1.1, r * 0.18, up * r * 1.25); c.stroke();
}

// A carrot's root with its point at (0, tip) and shoulder at (0, top), half-width w.
export function carrotRoot(c, top, tip, w, color = '#ff8a2a') {
  const d = tip - top;
  shape(c, () => {
    c.moveTo(-w * 0.7, top); c.quadraticCurveTo(-w * 1.1, top + d * 0.05, -w, top + d * 0.16);
    c.quadraticCurveTo(-w * 0.62, top + d * 0.6, 0, tip);
    c.quadraticCurveTo(w * 0.62, top + d * 0.6, w, top + d * 0.16);
    c.quadraticCurveTo(w * 1.1, top + d * 0.05, w * 0.7, top);
  }, color, 0.045, [-w, w]);
  c.strokeStyle = 'rgba(150,60,0,0.55)'; c.lineWidth = Math.max(0.02, w * 0.12);
  for (const [k, s, l] of [[0.2, -1, 0.75], [0.34, 1, 0.7], [0.48, -1, 0.5], [0.62, 1, 0.42], [0.76, -1, 0.22]]) {
    const y = top + d * k;
    c.beginPath(); c.moveTo(s * w * l, y); c.quadraticCurveTo(s * w * l * 0.5, y + d * 0.015, s * w * l * 0.15, y); c.stroke();
  }
}

export const GARDEN_ART = {
  // Seed: a big striped seed, split at the top by the sprout growing out of it.
  seed(c, team, rdy, t = 0) {
    rect(c, -0.07, 0.07, 0.07, -0.06, team);
    shape(c, () => {
      c.moveTo(0, 0); c.bezierCurveTo(-0.36, -0.1, -0.36, -0.46, 0, -0.7);
      c.bezierCurveTo(0.36, -0.46, 0.36, -0.1, 0, 0);
    }, '#c08a4a', 0.045, [-0.28, 0.28]);
    for (const x of [-0.14, 0, 0.14]) {
      c.strokeStyle = '#6a4420'; c.lineWidth = 0.035; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x * 0.35, -0.07); c.quadraticCurveTo(x * 1.7, -0.32, x * 0.3, -0.6); c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.ellipse(-0.17, -0.34, 0.03, 0.1, 0.12, 0, TAU); c.fill();
    const sway = Math.sin(t * 2.4) * 0.05;
    if (rdy) glow(c, rdy, 14);
    line(c, [[0, -0.66], [0.02 + sway * 0.5, -0.8], [sway, -0.92]], O, 0.075);
    line(c, [[0, -0.66], [0.02 + sway * 0.5, -0.8], [sway, -0.92]], rdy ?? '#7ed957', 0.045);
    leaf(c, sway, -0.9, 0.3, 0.12, -0.5 + sway, rdy ?? '#7ed957');
    leaf(c, sway, -0.9, 0.24, 0.1, Math.PI + 0.6 + sway, rdy ?? '#69c443');
    noGlow(c);
  },

  // Pitchfork: an ash handle, an iron socket and three curved tines with bright points.
  pitchfork(c, team, rdy) {
    handle(c, team, -1.5);
    rect(c, -0.075, -1.42, 0.075, -1.6, '#5c6570');
    for (const [col, w] of [[O, 0.125], [IRON, 0.075], ['rgba(255,255,255,0.4)', 0.018]]) {
      c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, -1.58); c.quadraticCurveTo(s * 0.27, -1.6, s * 0.23, -1.85); c.lineTo(s * 0.21, -2.12); c.stroke(); }
      c.beginPath(); c.moveTo(0, -1.58); c.lineTo(0, -2.16); c.stroke();
    }
    if (rdy) glow(c, rdy, 14);
    for (const [x, y] of [[-0.21, -2.06], [0, -2.1], [0.21, -2.06]]) spike(c, [[x - 0.06, y], [x + 0.06, y], [x, y - 0.24]], rdy ?? STEEL);
    noGlow(c);
    // a few straws caught in the tines
    c.lineCap = 'round';
    line(c, [[-0.16, -1.72], [0.1, -1.66]], '#e2b84a', 0.025); line(c, [[0.02, -1.78], [0.24, -1.7]], '#f0cf6a', 0.025); line(c, [[-0.1, -1.62], [-0.26, -1.74]], '#f0cf6a', 0.02);
  },

  // Shovel (v37 redraw): a D-grip in the team colour, ash shaft, and a broad steel blade still caked
  // with earth, a little sprout riding on it.
  shovel(c, team, rdy) {
    c.lineJoin = 'round';
    for (const [col, w] of [[O, 0.12], [team, 0.07]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(0, -0.06); c.lineTo(-0.14, 0.06); c.lineTo(-0.14, 0.22); c.lineTo(0.14, 0.22); c.lineTo(0.14, 0.06); c.closePath(); c.stroke(); }
    rect(c, -0.055, -0.04, 0.055, -1.42, ASH);
    line(c, [[-0.02, -0.1], [-0.012, -1.36]], 'rgba(80,45,15,0.4)', 0.015);
    rect(c, -0.08, -1.28, 0.08, -1.58, '#5c6570');
    for (const y of [-1.36, -1.48]) circle(c, 0, y, 0.025, '#c8ced8');
    const blade = () => { c.moveTo(-0.34, -1.54); c.lineTo(0.34, -1.54); c.lineTo(0.33, -2.12); c.quadraticCurveTo(0.24, -2.42, 0, -2.58); c.quadraticCurveTo(-0.24, -2.42, -0.33, -2.12); };
    shape(c, blade, '#a9b4c0', 0.045, [-0.34, 0.34]);
    c.save(); c.beginPath(); blade(); c.closePath(); c.clip();
    c.fillStyle = '#7a4a26'; c.beginPath(); c.moveTo(-0.4, -2.2); c.quadraticCurveTo(-0.2, -2.06, -0.05, -2.2); c.quadraticCurveTo(0.12, -2.3, 0.4, -2.12); c.lineTo(0.4, -2.7); c.lineTo(-0.4, -2.7); c.closePath(); c.fill();
    c.fillStyle = '#9a6538'; for (const [x, y, r] of [[-0.14, -2.28, 0.035], [0.08, -2.38, 0.03], [0.19, -2.25, 0.025]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
    c.restore();
    rect(c, -0.37, -1.52, 0.37, -1.61, '#5c6570');
    line(c, [[0, -1.66], [0, -2.1]], 'rgba(255,255,255,0.45)', 0.03);
    if (rdy) { glow(c, rdy, 16); line(c, [[-0.31, -2.16], [-0.2, -2.4], [0, -2.53], [0.2, -2.4], [0.31, -2.16]], rdy, 0.045); noGlow(c); }
    leaf(c, -0.1, -2.14, 0.17, 0.07, 0.7, '#7ed957', 0.022);
    leaf(c, -0.1, -2.14, 0.15, 0.06, 2.3, '#69c443', 0.022);
  },

  // Rake: a long handle and a wide iron bar with seven curled teeth.
  rake(c, team, rdy) {
    handle(c, team, -1.66);
    line(c, [[-0.3, -1.74], [0, -1.46], [0.3, -1.74]], O, 0.085); line(c, [[-0.3, -1.74], [0, -1.46], [0.3, -1.74]], IRON, 0.045);
    rect(c, -0.07, -1.4, 0.07, -1.54, '#5c6570');
    const tooth = rdy ?? '#cdd5de';
    if (rdy) glow(c, rdy, 12);
    for (const [col, w] of [[O, 0.095], [tooth, 0.05]]) {
      c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
      for (let i = -3; i <= 3; i++) { const x = i * 0.13; c.beginPath(); c.moveTo(x, -1.78); c.quadraticCurveTo(x + 0.015, -1.92, x - 0.045, -2.0); c.stroke(); }
    }
    noGlow(c);
    rect(c, -0.46, -1.7, 0.46, -1.81, '#c0492f');
    line(c, [[-0.4, -1.73], [0.4, -1.73]], 'rgba(255,255,255,0.35)', 0.02);
    leaf(c, 0.2, -1.9, 0.2, 0.08, -0.5, '#d88a2e', 0.02);
  },

  // Carrot: held by its leafy top, point out.
  carrot(c, team, rdy, t = 0) {
    const sway = Math.sin(t * 2.2) * 0.06;
    for (const [a, l] of [[0.75, 0.42], [1.2, 0.52], [1.57, 0.58], [1.95, 0.52], [2.4, 0.42]]) leaf(c, 0, -0.1, l, 0.12, a + sway, a === 1.57 ? '#7ed957' : GREEN);
    carrotRoot(c, -0.2, -1.52, 0.19);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(-0.1, -0.55, 0.025, 0.16, 0.07, 0, TAU); c.fill();
    rect(c, -0.09, 0.02, 0.09, -0.2, team);
    if (rdy) { glow(c, rdy, 16); spike(c, [[-0.075, -1.14], [0.075, -1.14], [0, -1.53]], rdy); noGlow(c); }
  },

  // Tomato: ripens from green to red in the hand (tint, kit.tint).
  tomato(c, team, rdy, t = 0, tint = null) {
    const red = tint ?? '#e8352a';
    if (rdy) glow(c, rdy, 16);
    c.save(); c.translate(0, -0.38); drawTomato(c, 0.32, red, -1); c.restore();
    noGlow(c);
    rect(c, -0.09, 0.05, 0.09, -0.07, team);
  },

  // Vines: two green coils round the fist, thorns and leaves, with a tendril feeling its way out.
  vines(c, team, rdy, t = 0) {
    const tip = rdy ?? '#8fe070';
    const tendril = (w, col) => {
      c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -0.2);
      for (let i = 1; i <= 14; i++) { const k = i / 14; c.lineTo(Math.sin(k * 6 + t * 3) * 0.15 * k, -0.2 - k * 0.85); }
      c.stroke();
    };
    if (rdy) glow(c, rdy, 14);
    tendril(0.1, O); tendril(0.06, '#4fae4a');
    const tx = Math.sin(6 + t * 3) * 0.15;
    circle(c, tx, -1.05, 0.055, tip);
    noGlow(c);
    for (const k of [0.4, 0.72]) leaf(c, Math.sin(k * 6 + t * 3) * 0.15 * k, -0.2 - k * 0.85, 0.2, 0.08, k < 0.5 ? 0.4 : Math.PI - 0.4, '#69c443', 0.022);
    rect(c, -0.1, 0.12, 0.1, 0.02, team);
    for (const [col, w] of [[O, 0.125], ['#3f8f3c', 0.08], ['rgba(190,240,150,0.45)', 0.02]]) {
      c.strokeStyle = col; c.lineWidth = w;
      for (const [y, r, a] of [[-0.04, 0.2, 0.25], [-0.17, 0.24, -0.2], [-0.31, 0.19, 0.2]]) { c.beginPath(); c.ellipse(0, y, r, 0.085, a, 0, TAU); c.stroke(); }
    }
    for (const [x, y, a] of [[-0.22, -0.1, 3.4], [0.24, -0.2, -0.3], [-0.16, -0.36, 3.9], [0.16, -0.02, 0.5]]) { c.save(); c.translate(x, y); c.rotate(a); spike(c, [[0, -0.045], [0, 0.045], [0.12, 0]], '#d8e8b0'); c.restore(); }
    leaf(c, 0.2, -0.28, 0.22, 0.09, -0.7, '#7ed957');
  },
};
