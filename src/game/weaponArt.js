// Procedural art for all 67 weapons, drawn after the community wiki's renders and appearance
// notes (flat cartoon style, dark outline, team-coloured parts, parts that light up in the
// colour of the ready ability). Drawn in the weapon body's local frame: grip at the origin,
// weapon extending toward -y, matching the physics pieces in weapons/*.js.

const O = '#141826';
const STEEL = '#eef2f6';
const STEEL2 = '#b9c4cf';
const WOOD = '#7a4524';
const WOOD2 = '#a0663a';
const DARK = '#2a2e38';
const GOLD = '#f2b632';

function shape(ctx, build, fill, line = 0.045) {
  ctx.beginPath();
  build();
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.lineWidth = line;
  ctx.strokeStyle = O;
  ctx.stroke();
}
const rect = (c, x0, y0, x1, y1, f) => shape(c, () => c.rect(x0, y0, x1 - x0, y1 - y0), f);
const circle = (c, x, y, r, f) => shape(c, () => c.arc(x, y, r, 0, Math.PI * 2), f);
const ellipse = (c, x, y, rx, ry, f, a = 0) => shape(c, () => c.ellipse(x, y, rx, ry, a, 0, Math.PI * 2), f);
const poly = (c, pts, f) => shape(c, () => pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))), f);
const line = (c, pts, color, w) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.strokeStyle = color; c.lineWidth = w; c.stroke();
};
const glow = (c, color, blur = 14) => { c.shadowColor = color; c.shadowBlur = blur; };
const noGlow = (c) => { c.shadowBlur = 0; };
const lighten = (hex, k = 0.45) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.round(v + (255 - v) * k);
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
};
const grip = (c, team, y1 = -0.3, w = 0.065) => rect(c, -w, 0.04, w, y1, team);

// Each drawer: (ctx, team colour, ready ability colour | null, time).
export const ART = {
  // ---------------- Melee ----------------
  axe(c, team, rdy) {
    rect(c, -0.06, 0.05, 0.06, -1.6, team);
    rect(c, -0.08, 0.05, 0.08, -0.15, '#c9ccd2');
    for (const s of [1, -1]) poly(c, [[0.08 * s, -1.22], [0.45 * s, -1.08], [0.55 * s, -1.45], [0.45 * s, -1.82], [0.08 * s, -1.68]], STEEL2);
    rect(c, -0.3, -1.24, 0.3, -1.66, rdy ?? team);
    for (const [x, y] of [[-0.2, -1.32], [0.2, -1.32], [-0.2, -1.58], [0.2, -1.58]]) circle(c, x, y, 0.035, O);
  },
  boot(c, team, rdy) {
    poly(c, [[-0.16, 0.12], [0.12, 0.12], [0.14, -0.08], [0.32, -0.12], [0.32, -0.28], [-0.2, -0.28]], team);
    rect(c, -0.22, -0.22, 0.34, -0.3, rdy ?? '#f4f4f4');
    rect(c, -0.18, 0.12, 0.14, 0.04, '#ffffff');
  },
  glove(c, team, rdy) {
    rect(c, -0.18, 0.1, 0.18, -0.04, '#f4f4f4');
    ellipse(c, 0, -0.22, 0.29, 0.26, rdy === '#ff3b3b' ? '#ff3b3b' : team);
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.beginPath(); c.ellipse(0.12, -0.32, 0.06, 0.1, 0.5, 0, Math.PI * 2); c.fill();
    if (rdy) { glow(c, rdy); rect(c, -0.12, 0.1, 0.12, 0.16, rdy); noGlow(c); }
  },
  circularSaw(c, team, rdy, t) {
    rect(c, -0.05, 0.05, 0.05, -0.85, '#8d939b');
    c.save(); c.translate(0, -1.2); c.rotate(t * 20);
    const teeth = [];
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const r = i % 2 ? 0.34 : 0.44; teeth.push([Math.cos(a) * r, Math.sin(a) * r]); }
    poly(c, teeth, STEEL2);
    circle(c, 0, 0, 0.22, rdy ?? team);
    circle(c, 0, 0, 0.07, DARK);
    c.restore();
  },
  dagger(c, team, rdy) {
    rect(c, -0.06, 0.04, 0.06, -0.3, '#1b1b22');
    rect(c, -0.15, -0.27, 0.15, -0.35, rdy ?? team);
    poly(c, [[-0.07, -0.35], [0.07, -0.35], [0.06, -0.8], [0, -0.97], [-0.04, -0.8]], STEEL);
  },
  saber(c, team, rdy) {
    rect(c, -0.07, 0.04, 0.07, -0.28, '#9aa3ad');
    rect(c, -0.08, -0.08, 0.08, -0.12, DARK);
    glow(c, rdy ?? team, 16);
    rect(c, -0.06, -0.28, 0.06, -1.6, lighten(rdy ?? team, 0.55));
    noGlow(c);
  },
  saberstaff(c, team, rdy) {
    glow(c, rdy ?? team, 16);
    rect(c, -0.06, 1.6, 0.06, 0.15, lighten(rdy ?? team, 0.55));
    rect(c, -0.06, -0.45, 0.06, -1.2, lighten(rdy ?? team, 0.55));
    noGlow(c);
    rect(c, -0.07, 0.15, 0.07, -0.45, '#9aa3ad');
  },
  flail(c, team, rdy) {
    rect(c, -0.06, 0.05, 0.06, -0.8, WOOD);
    line(c, [[0, -0.8], [0.04, -0.95], [-0.03, -1.05]], '#9aa3ad', 0.06);
    const spikes = [];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const r = i % 2 ? 0.3 : 0.42; spikes.push([Math.cos(a) * r, -1.35 + Math.sin(a) * r]); }
    poly(c, spikes, '#6c7380');
    circle(c, 0, -1.35, 0.26, rdy ?? team);
  },
  hammer(c, team, rdy) {
    rect(c, -0.06, 0.05, 0.06, -1.7, '#8d939b');
    rect(c, -0.08, 0.05, 0.08, -0.35, '#5f646b');
    const k = 0.1;
    poly(c, [[-0.42 + k, -1.66], [0.42 - k, -1.66], [0.42, -1.66 - k], [0.42, -2.24 + k], [0.42 - k, -2.24], [-0.42 + k, -2.24], [-0.42, -2.24 + k], [-0.42, -1.66 - k]], '#3a3d43');
    rect(c, -0.12, -1.8, 0.12, -2.1, '#9aa3ad');
    c.strokeStyle = rdy ?? team; c.lineWidth = 0.07;
    c.beginPath(); c.moveTo(-0.42, -1.95); c.lineTo(-0.12, -1.95); c.moveTo(0.42, -1.95); c.lineTo(0.12, -1.95); c.stroke();
  },
  iceCream(c, team, rdy) {
    poly(c, [[-0.16, -0.05], [0.16, -0.05], [0, 0.65]], '#e0a85a');
    line(c, [[-0.1, 0.1], [0.06, 0.4]], '#b5803a', 0.03);
    circle(c, 0, -0.9, 0.3, rdy ?? '#ffd0e8');
    circle(c, -0.1, -0.68, 0.14, '#ffd0e8');
    circle(c, 0.12, -0.7, 0.12, lighten(team));
    circle(c, 0.04, -1.18, 0.06, '#ff3c3c');
  },
  ironHand(c, team, rdy) {
    rect(c, -0.16, 0.08, 0.16, -0.25, '#c8302a');
    rect(c, -0.18, -0.25, 0.18, -0.45, GOLD);
    for (const x of [-0.12, -0.04, 0.04, 0.12]) rect(c, x - 0.035, -0.45, x + 0.035, -0.58, '#c8302a');
    glow(c, rdy ?? '#9ff3ff'); circle(c, 0, -0.32, 0.08, lighten(rdy ?? '#9ff3ff', 0.4)); noGlow(c);
  },
  katana(c, team, rdy) {
    poly(c, [[-0.06, -0.6], [0.07, -0.6], [0.16, -1.6], [0.3, -2.55], [0.14, -2.3], [-0.02, -1.55]], rdy ? lighten(rdy, 0.5) : STEEL);
    rect(c, -0.07, 0.06, 0.07, -0.58, '#1b1b22');
    for (const y of [-0.08, -0.26, -0.44]) poly(c, [[0, y + 0.06], [0.05, y], [0, y - 0.06], [-0.05, y]], '#ffffff');
    rect(c, -0.15, -0.56, 0.15, -0.64, team);
  },
  lance(c, team, rdy) {
    rect(c, -0.06, 0.3, 0.06, -2.15, '#e8e0d0');
    glow(c, rdy ?? team, rdy ? 14 : 0); rect(c, -0.08, 0.3, 0.08, 0.1, rdy ?? team); noGlow(c);
    poly(c, [[-0.32, -0.95], [0.32, -0.95], [0.12, -0.6], [-0.12, -0.6]], '#9aa3ad');
    poly(c, [[-0.17, -2.1], [0.17, -2.1], [0, -2.95]], STEEL);
    line(c, [[0, -2.2], [0, -2.8]], rdy ?? team, 0.06);
  },
  laserSword(c, team, rdy) {
    rect(c, -0.075, 0.04, 0.075, -0.4, '#9aa3ad');
    rect(c, -0.09, -0.1, 0.09, -0.14, DARK);
    rect(c, -0.09, -0.3, 0.09, -0.34, DARK);
    glow(c, team, 18);
    rect(c, -0.07, -0.4, 0.07, -2.0, '#ffffff');
    noGlow(c);
    line(c, [[0, -0.42], [0, -1.98]], lighten(team, 0.3), 0.05);
    if (rdy) { glow(c, rdy); circle(c, 0, -0.2, 0.05, rdy); noGlow(c); }
  },
  lollipop(c, team, rdy) {
    rect(c, -0.04, 0.05, 0.04, -1.32, '#f4f4f4');
    circle(c, 0, -1.75, 0.45, '#ff8fd0');
    c.strokeStyle = rdy ?? team; c.lineWidth = 0.09;
    c.beginPath();
    for (let a = 0; a < Math.PI * 5; a += 0.2) { const r = 0.05 + a * 0.024; const x = Math.cos(a) * r, y = -1.75 + Math.sin(a) * r; a ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
  },
  nunchucks(c, team, rdy) {
    rect(c, -0.07, 0.05, 0.07, -0.8, rdy ?? lighten(team, 0.15));
    circle(c, 0, -0.8, 0.05, '#c8c8c8');
  },
  nunchuckStick(c, team, rdy) {
    rect(c, -0.07, 0.4, 0.07, -0.4, rdy ?? lighten(team, 0.15));
  },
  pickaxe(c, team, rdy) {
    rect(c, -0.06, 0.05, 0.06, -1.42, WOOD2);
    poly(c, [[-0.66, -1.62], [-0.4, -1.4], [0.4, -1.4], [0.66, -1.62], [0.4, -1.52], [-0.4, -1.52]], rdy ?? '#5ce8e0');
    rect(c, -0.12, -1.38, 0.12, -1.6, DARK);
  },
  rapier(c, team, rdy) {
    rect(c, -0.05, 0.04, 0.05, -0.32, '#1b1b22');
    c.strokeStyle = GOLD; c.lineWidth = 0.05;
    c.beginPath(); c.arc(0.06, -0.22, 0.18, -1.3, 1.6); c.stroke();
    rect(c, -0.16, -0.32, 0.16, -0.37, rdy ?? team);
    poly(c, [[-0.035, -0.37], [0.035, -0.37], [0.01, -1.95], [0, -2.02], [-0.01, -1.95]], STEEL);
  },
  scythe(c, team, rdy) {
    rect(c, -0.05, 0.05, 0.05, -2.62, team);
    rect(c, -0.08, -0.05, 0.08, -0.2, '#c9ccd2');
    shape(c, () => { c.moveTo(-0.05, -2.48); c.quadraticCurveTo(0.8, -2.85, 1.45, -2.4); c.quadraticCurveTo(0.8, -2.6, 0.02, -2.64); }, STEEL);
    if (rdy) { glow(c, rdy); circle(c, 0, -2.56, 0.07, rdy); noGlow(c); }
  },
  shield(c, team, rdy) {
    circle(c, 0, -0.4, 0.55, '#d8343a');
    circle(c, 0, -0.4, 0.42, '#f4f4f4');
    circle(c, 0, -0.4, 0.3, rdy ?? '#d8343a');
    circle(c, 0, -0.4, 0.18, team);
    const st = [];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2; const r = i % 2 ? 0.07 : 0.16; st.push([Math.cos(a) * r, -0.4 + Math.sin(a) * r]); }
    poly(c, st, '#ffffff');
  },
  spear(c, team, rdy) {
    rect(c, -0.05, 0.5, 0.05, -2.7, WOOD);
    rect(c, -0.07, 0.5, 0.07, 0.35, '#dcdcdc');
    poly(c, [[-0.12, -2.62], [0.12, -2.62], [0, -3.2]], STEEL);
    rect(c, -0.08, -2.5, 0.08, -2.63, '#e0b65a');
    poly(c, [[-0.05, -2.5], [-0.3, -2.2], [-0.12, -2.25], [-0.2, -1.95], [0, -2.3], [0.2, -1.95], [0.12, -2.25], [0.3, -2.2], [0.05, -2.5]], rdy ?? team);
  },
  staff(c, team, rdy) {
    rect(c, -0.06, 0.2, 0.06, -2.0, '#c8302a');
    for (const y of [0.2, -2.0]) rect(c, -0.08, y + 0.08, 0.08, y - 0.12, GOLD);
    if (rdy) { glow(c, rdy); rect(c, -0.07, -0.85, 0.07, -1.0, rdy); noGlow(c); }
  },
  sword(c, team, rdy) {
    rect(c, -0.06, 0.12, 0.06, -0.24, team);
    circle(c, 0, 0.16, 0.07, '#dfe5ea');
    poly(c, [[-0.1, -2.05], [-0.1, -0.26], [0.1, -0.26], [0.1, -2.05], [0, -2.32]], STEEL);
    rect(c, -0.03, -0.32, 0.03, -2.02, rdy ?? team);
    poly(c, [[-0.1, -0.2], [-0.32, -0.02], [-0.26, -0.3]], team);
    poly(c, [[0.1, -0.2], [0.32, -0.02], [0.26, -0.3]], team);
    circle(c, 0, -0.24, 0.12, team);
  },
  yoyo(c, team, rdy) {
    circle(c, 0, -0.35, 0.32, rdy ?? '#e8e8e8');
    circle(c, 0, -0.35, 0.18, team);
    circle(c, 0, -0.35, 0.05, O);
    line(c, [[0, 0], [0, -0.05]], '#ffffff', 0.03);
  },

  // ---------------- Ranged ----------------
  armCannon(c, team, rdy) {
    rect(c, -0.22, 0.1, 0.22, -0.65, '#3a7ad8');
    rect(c, -0.25, -0.55, 0.25, -0.8, '#2a5aa8');
    glow(c, rdy ?? team); circle(c, 0, -0.68, 0.12, lighten(rdy ?? team, 0.35)); noGlow(c);
    rect(c, -0.22, 0.1, 0.22, -0.05, team);
  },
  bazooka(c, team, rdy) {
    rect(c, -0.18, 1.0, 0.18, -0.4, '#5c7a3a');
    rect(c, -0.2, -0.3, 0.2, -0.42, '#3e5426');
    rect(c, -0.2, 1.0, 0.2, 0.88, '#3e5426');
    rect(c, 0.1, 0.2, 0.32, 0.05, rdy ?? '#ffe23c');
    rect(c, -0.06, 0.15, 0.06, -0.15, team);
  },
  chakram(c, team, rdy) {
    circle(c, 0, -0.25, 0.3, STEEL2);
    c.fillStyle = 'rgba(0,0,0,0)';
    circle(c, 0, -0.25, 0.18, rdy ?? team);
    circle(c, 0, -0.25, 0.08, '#141826');
  },
  bomb(c, team, rdy) {
    circle(c, 0, -0.35, 0.35, '#30343e');
    rect(c, -0.1, 0.02, 0.1, -0.06, '#6c7380');
    line(c, [[0, 0.02], [0.08, 0.15], [0.02, 0.24]], '#c8a060', 0.04);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(-0.12, -0.45, 0.06, 0.1, 0.4, 0, Math.PI * 2); c.fill();
    if (rdy) { glow(c, rdy); circle(c, 0.02, 0.26, 0.05, rdy); noGlow(c); }
    rect(c, -0.06, -0.3, 0.06, -0.4, team);
  },
  boomerang(c, team, rdy) {
    poly(c, [[-0.45, -0.25], [0, -0.42], [0.45, -0.25], [0.4, -0.15], [0, -0.28], [-0.4, -0.15]], rdy ?? '#c88a3a');
    rect(c, -0.06, -0.24, 0.06, -0.36, team);
  },
  bow(c, team, rdy) {
    shape(c, () => { c.moveTo(-0.02, 0.8); c.quadraticCurveTo(0.55, 0.1, -0.02, -0.6); c.quadraticCurveTo(0.4, 0.1, -0.02, 0.8); }, WOOD2);
    line(c, [[-0.02, 0.8], [-0.02, -0.6]], '#f4f4f4', 0.025);
    rect(c, 0.05, 0.25, 0.18, -0.05, rdy ?? team);
  },
  cards(c, team, rdy) {
    for (const [dx, a] of [[-0.08, -0.25], [0, 0], [0.08, 0.25]]) {
      c.save(); c.translate(dx, -0.2); c.rotate(a);
      rect(c, -0.13, 0.18, 0.13, -0.18, '#ffffff');
      rect(c, -0.09, 0.14, 0.09, -0.14, rdy ?? team);
      c.restore();
    }
  },
  crossbow(c, team, rdy) {
    rect(c, -0.06, 0.1, 0.06, -0.55, WOOD);
    shape(c, () => { c.moveTo(-0.38, -0.2); c.quadraticCurveTo(0, -0.62, 0.38, -0.2); c.lineTo(0.32, -0.16); c.quadraticCurveTo(0, -0.5, -0.32, -0.16); }, '#3a3d43');
    line(c, [[-0.36, -0.19], [0, -0.05], [0.36, -0.19]], '#f4f4f4', 0.02);
    rect(c, -0.03, -0.1, 0.03, -0.62, rdy ?? team);
  },
  fan(c, team, rdy) {
    shape(c, () => { c.moveTo(0, 0); c.arc(0, 0, 0.7, -Math.PI * 0.85, -Math.PI * 0.15); }, '#f4f0e6');
    for (let i = 0; i <= 6; i++) { const a = -Math.PI * 0.85 + (i / 6) * Math.PI * 0.7; line(c, [[0, 0], [Math.cos(a) * 0.68, Math.sin(a) * 0.68]], '#3a3d43', 0.02); }
    c.strokeStyle = rdy ?? '#3c8cff'; c.lineWidth = 0.06; c.beginPath(); c.arc(0, 0, 0.68, -Math.PI * 0.85, -Math.PI * 0.15); c.stroke();
    circle(c, 0, -0.08, 0.08, O);
  },
  flashlight(c, team, rdy) {
    rect(c, -0.12, 0.1, 0.12, -0.5, '#3a3d43');
    poly(c, [[-0.12, -0.5], [0.12, -0.5], [0.2, -0.7], [-0.2, -0.7]], '#6c7380');
    glow(c, rdy ?? '#fff7a0'); rect(c, -0.18, -0.68, 0.18, -0.72, lighten(rdy ?? '#fff7a0', 0.3)); noGlow(c);
    rect(c, -0.12, -0.1, 0.12, -0.2, team);
  },
  football(c, team, rdy, t) {
    circle(c, 0, -0.3, 0.32, '#ffffff');
    const pent = (x, y, r) => { const p = []; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - Math.PI / 2; p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } poly(c, p, O); };
    pent(0, -0.3, 0.1);
    if (rdy) { glow(c, rainbow(t)); circle(c, 0, -0.3, 0.33, 'rgba(0,0,0,0)'); noGlow(c); }
  },
  gun(c, team, rdy) {
    rect(c, -0.1, 0.07, 0.1, -0.57, '#3a3d43');
    rect(c, -0.12, 0.07, 0.12, -0.05, team);
    rect(c, -0.04, -0.5, 0.04, -0.6, DARK);
    if (rdy) { glow(c, rdy); rect(c, 0.1, -0.2, 0.14, -0.4, rdy); noGlow(c); }
  },
  kunai(c, team, rdy) {
    rect(c, -0.045, 0.05, 0.045, -0.3, '#1b1b22');
    circle(c, 0, 0.1, 0.06, 'rgba(0,0,0,0)');
    poly(c, [[-0.08, -0.3], [0.08, -0.3], [0, -0.75]], STEEL);
    rect(c, -0.03, -0.05, 0.03, -0.25, rdy ?? '#ff3c3c');
  },
  laptop(c, team, rdy) {
    rect(c, -0.42, 0.0, 0.42, -0.5, '#3a3d43');
    rect(c, -0.36, -0.05, 0.36, -0.44, rdy ? lighten(rdy, 0.3) : '#5cb8ff');
    rect(c, -0.45, -0.5, 0.45, -0.6, '#9aa3ad');
    rect(c, -0.1, -0.2, 0.1, -0.3, team);
  },
  plasmaGun(c, team, rdy) {
    poly(c, [[-0.12, 0.08], [0.12, 0.08], [0.15, -0.35], [0.06, -0.55], [-0.06, -0.55], [-0.15, -0.35]], '#8a5a34');
    glow(c, rdy ?? '#ffe23c'); circle(c, 0, -0.3, 0.08, lighten(rdy ?? '#ffe23c', 0.3)); noGlow(c);
  },
  shell(c, team, rdy) {
    ellipse(c, 0, -0.3, 0.35, 0.3, rdy ?? '#3cff6a');
    c.strokeStyle = O; c.lineWidth = 0.03;
    c.beginPath(); c.moveTo(-0.35, -0.3); c.lineTo(0.35, -0.3); c.moveTo(0, -0.02); c.lineTo(0, -0.58); c.stroke();
    ellipse(c, 0, -0.3, 0.37, 0.1, '#f4f0e6');
  },
  shuriken(c, team, rdy) {
    c.save(); c.translate(0, -0.25);
    const p = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const r = i % 2 ? 0.09 : 0.3; p.push([Math.cos(a) * r, Math.sin(a) * r]); }
    poly(c, p, STEEL2);
    circle(c, 0, 0, 0.06, rdy ?? team);
    c.restore();
    if (rdy) { glow(c, '#ff6a2a', 18); circle(c, 0, 0.05, 0.12, '#ff9a2a'); noGlow(c); }
  },
  slingshot(c, team, rdy) {
    rect(c, -0.05, 0.05, 0.05, -0.3, WOOD2);
    rect(c, -0.07, -0.05, 0.07, -0.16, '#d8343a');
    line(c, [[0, -0.3], [-0.25, -0.62]], WOOD2, 0.09);
    line(c, [[0, -0.3], [0.25, -0.62]], WOOD2, 0.09);
    for (const x of [-0.25, 0.25]) circle(c, x, -0.62, 0.06, rdy ?? '#c8c8c8');
  },
  sniper(c, team, rdy) {
    rect(c, -0.08, 0.25, 0.08, -1.3, '#3a3d43');
    rect(c, -0.12, 0.25, 0.12, -0.05, WOOD);
    rect(c, 0.08, -0.25, 0.22, -0.65, DARK);
    glow(c, rdy ?? 'transparent', rdy ? 12 : 0); circle(c, 0.15, -0.67, 0.05, rdy ?? '#5cb8ff'); noGlow(c);
    rect(c, -0.1, -0.05, 0.1, -0.15, team);
  },
  snowball(c) {
    circle(c, 0, -0.3, 0.3, '#f4fbff');
    for (const [x, y] of [[-0.1, -0.2], [0.12, -0.35], [-0.05, -0.45], [0.1, -0.15], [-0.15, -0.36]]) circle(c, x, y, 0.04, '#d8eaf5');
  },
  thunderbolt(c, team, rdy) {
    glow(c, rdy ?? '#ffe23c', 12);
    poly(c, [[0.05, 0.1], [-0.18, -0.4], [0, -0.4], [-0.12, -0.9], [0.2, -0.3], [0.02, -0.3], [0.16, 0.1]], lighten(rdy ?? '#ffe23c', 0.2));
    noGlow(c);
  },

  // ---------------- Special ----------------
  anchor(c, team, rdy) {
    rect(c, -0.06, 0.05, 0.06, -1.4, '#6c7380');
    circle(c, 0, 0.12, 0.1, 'rgba(0,0,0,0)');
    rect(c, -0.3, -0.25, 0.3, -0.35, '#6c7380');
    shape(c, () => { c.moveTo(-0.48, -1.0); c.quadraticCurveTo(0, -1.75, 0.48, -1.0); c.lineTo(0.38, -1.05); c.quadraticCurveTo(0, -1.55, -0.38, -1.05); }, rdy ?? '#4a5260');
    for (const s of [-1, 1]) poly(c, [[0.48 * s, -1.0], [0.6 * s, -0.86], [0.38 * s, -0.92]], '#4a5260');
  },
  atom(c, team, rdy, t) {
    for (let i = 0; i < 3; i++) {
      c.save(); c.translate(0, -0.4); c.rotate((i * Math.PI) / 3 + t * 0.6);
      c.strokeStyle = rdy ?? lighten(team); c.lineWidth = 0.04; c.beginPath(); c.ellipse(0, 0, 0.4, 0.14, 0, 0, Math.PI * 2); c.stroke();
      circle(c, Math.cos(t * 3 + i * 2) * 0.4, Math.sin(t * 3 + i * 2) * 0.14, 0.05, rdy ?? '#ffffff');
      c.restore();
    }
    glow(c, rdy ?? team); circle(c, 0, -0.4, 0.12, lighten(rdy ?? team, 0.3)); noGlow(c);
  },
  battleAxe(c, team, rdy) {
    rect(c, -0.055, 0.1, 0.055, -2.25, WOOD);
    rect(c, -0.07, -1.45, 0.07, -1.55, '#c49a6c');
    poly(c, [[0.05, -1.6], [0.5, -1.45], [0.62, -1.9], [0.5, -2.35], [0.05, -2.2]], '#8f97a3');
    poly(c, [[0.05, -1.72], [0.36, -1.66], [0.42, -1.9], [0.36, -2.14], [0.05, -2.08]], rdy ?? team);
    poly(c, [[-0.05, -1.75], [-0.3, -1.85], [-0.3, -1.98], [-0.05, -2.05]], '#8f97a3');
  },
  basketball(c, team, rdy) {
    circle(c, 0, -0.33, 0.33, '#f28a2e');
    c.strokeStyle = O; c.lineWidth = 0.025;
    c.beginPath(); c.moveTo(-0.33, -0.33); c.lineTo(0.33, -0.33); c.moveTo(0, 0); c.lineTo(0, -0.66); c.stroke();
    c.beginPath(); c.arc(-0.42, -0.33, 0.3, -0.9, 0.9); c.stroke();
    c.beginPath(); c.arc(0.42, -0.33, 0.3, Math.PI - 0.9, Math.PI + 0.9); c.stroke();
    if (rdy) { poly(c, [[0, 0.25], [0.1, 0.12], [-0.1, 0.12]], rdy); }
  },
  grapple(c, team, rdy) {
    rect(c, -0.2, 0.1, 0.2, -0.45, '#2a3a6a');
    circle(c, 0, -0.05, 0.1, O);
    poly(c, [[-0.18, -0.45], [0.18, -0.45], [0, -0.75]], STEEL2);
    line(c, [[-0.2, -0.2], [0.2, -0.3]], '#9aa3ad', 0.04);
    if (rdy) rect(c, -0.05, 0.06, 0.05, -0.02, rdy);
  },
  gauntlet(c, team, rdy) {
    rect(c, -0.18, 0.08, 0.18, -0.3, GOLD);
    for (const x of [-0.12, -0.04, 0.04, 0.12]) rect(c, x - 0.035, -0.3, x + 0.035, -0.5, GOLD);
    const stones = ['#ff3c3c', '#ff9a2a', '#3cff6a', '#b06bff', '#3c8cff'];
    stones.forEach((s, i) => { if (s === rdy) glow(c, s, 16); circle(c, -0.12 + i * 0.06, -0.38 + (i === 2 ? 0.2 : 0), i === 2 ? 0.06 : 0.025, s); noGlow(c); });
  },
  guitar(c, team, rdy) {
    rect(c, -0.05, 0.05, 0.05, -1.15, '#3a2a1a');
    for (let i = 0; i < 5; i++) line(c, [[-0.05, -0.15 - i * 0.2], [0.05, -0.15 - i * 0.2]], '#c8c8c8', 0.015);
    shape(c, () => { c.moveTo(-0.15, -1.1); c.quadraticCurveTo(-0.45, -1.2, -0.35, -1.5); c.quadraticCurveTo(-0.45, -1.85, -0.1, -1.95); c.lineTo(0.2, -1.95); c.quadraticCurveTo(0.45, -1.8, 0.35, -1.5); c.quadraticCurveTo(0.45, -1.2, 0.15, -1.1); }, '#d8343a');
    rect(c, -0.1, -1.45, 0.1, -1.6, rdy ?? '#ffffff');
    rect(c, -0.08, -0.02, 0.08, 0.1, team);
  },
  harp(c, team, rdy) {
    shape(c, () => { c.moveTo(-0.3, 0.05); c.quadraticCurveTo(0.4, -0.1, 0.3, -0.85); c.lineTo(-0.3, -0.85); }, GOLD);
    for (let i = 0; i < 5; i++) line(c, [[-0.25 + i * 0.11, -0.8], [-0.25 + i * 0.11, -0.05 - i * 0.04]], rdy ?? '#f4f4f4', 0.02);
    rect(c, -0.35, 0.08, -0.25, -0.88, team);
  },
  hoverboard(c, team, rdy) {
    shape(c, () => { c.moveTo(-0.55, -0.15); c.lineTo(0.5, -0.15); c.quadraticCurveTo(0.62, -0.25, 0.5, -0.35); c.lineTo(-0.55, -0.35); c.quadraticCurveTo(-0.62, -0.25, -0.55, -0.15); }, '#3a3d43');
    rect(c, -0.45, -0.22, 0.45, -0.28, team);
    glow(c, rdy ?? '#3cd8ff'); for (const x of [-0.35, 0.35]) circle(c, x, -0.38, 0.06, lighten(rdy ?? '#3cd8ff', 0.3)); noGlow(c);
  },
  lantern(c, team, rdy) {
    c.strokeStyle = O; c.lineWidth = 0.04; c.beginPath(); c.arc(0, 0.02, 0.12, Math.PI, 0); c.stroke();
    rect(c, -0.2, -0.05, 0.2, -0.12, '#3a3d43');
    glow(c, rdy ?? '#ffcf5a', 18); rect(c, -0.17, -0.12, 0.17, -0.6, lighten(rdy ?? '#ffcf5a', 0.35)); noGlow(c);
    for (const x of [-0.17, 0, 0.17]) line(c, [[x, -0.12], [x, -0.6]], '#3a3d43', 0.03);
    rect(c, -0.22, -0.6, 0.22, -0.7, team);
  },
  wheel(c, team, rdy, t) {
    c.save(); c.translate(0, -0.15); c.rotate(t * 8);
    circle(c, 0, 0, 0.3, '#2a2e38');
    circle(c, 0, 0, 0.16, '#9aa3ad');
    line(c, [[-0.16, 0], [0.16, 0]], O, 0.03); line(c, [[0, -0.16], [0, 0.16]], O, 0.03);
    c.restore();
    if (rdy) { c.strokeStyle = rdy; c.lineWidth = 0.05; c.beginPath(); c.arc(0, -0.15, 0.36, 0, Math.PI * 2); c.stroke(); }
  },
  magnet(c, team, rdy) {
    shape(c, () => { c.moveTo(-0.32, -0.6); c.lineTo(-0.32, -0.2); c.arc(0, -0.2, 0.32, Math.PI, 0, true); c.lineTo(0.32, -0.6); c.lineTo(0.14, -0.6); c.lineTo(0.14, -0.2); c.arc(0, -0.2, 0.14, 0, Math.PI, false); c.lineTo(-0.14, -0.6); }, '#d8343a');
    rect(c, -0.32, -0.48, -0.14, -0.62, rdy ?? '#e8e8e8');
    rect(c, 0.14, -0.48, 0.32, -0.62, rdy ?? '#e8e8e8');
  },
  paintBrush(c, team, rdy) {
    rect(c, -0.05, 0.05, 0.05, -1.45, WOOD2);
    rect(c, -0.1, -1.45, 0.1, -1.6, '#9aa3ad');
    poly(c, [[-0.16, -1.6], [0.16, -1.6], [0.12, -1.95], [0, -2.02], [-0.12, -1.95]], rdy ?? team);
  },
  portalGun(c, team, rdy) {
    rect(c, -0.18, 0.1, 0.18, -0.4, '#f4f4f4');
    rect(c, -0.12, -0.4, 0.12, -0.7, '#3a3d43');
    glow(c, rdy ?? '#3c8cff'); circle(c, 0, -0.2, 0.09, lighten(rdy ?? '#3c8cff', 0.35)); noGlow(c);
    rect(c, -0.2, 0.1, 0.2, 0.0, team);
  },
  potion(c, team, rdy) {
    rect(c, -0.06, 0.05, 0.06, -0.12, '#a07040');
    shape(c, () => { c.moveTo(-0.07, -0.12); c.lineTo(0.07, -0.12); c.lineTo(0.08, -0.25); c.arc(0, -0.45, 0.22, -1.2, Math.PI + 1.2); c.lineTo(-0.08, -0.25); }, rdy ?? '#b06bff');
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(-0.08, -0.48, 0.04, 0.08, 0.3, 0, Math.PI * 2); c.fill();
  },
  scepter(c, team, rdy) {
    rect(c, -0.05, 0.05, 0.05, -1.8, team);
    rect(c, -0.08, 0.05, 0.08, -0.1, '#e8e8e8');
    const p = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const r = i % 2 ? 0.1 : 0.26; p.push([Math.cos(a) * r, -1.98 + Math.sin(a) * r]); }
    glow(c, rdy ?? '#ffffff', rdy ? 14 : 0); poly(c, p, rdy ? lighten(rdy, 0.4) : '#ffffff'); noGlow(c);
  },
  shovel(c, team, rdy) {
    rect(c, -0.05, 0.05, 0.05, -1.75, WOOD2);
    rect(c, -0.12, 0.08, 0.12, -0.05, '#9aa3ad');
    shape(c, () => { c.moveTo(-0.25, -1.72); c.lineTo(0.25, -1.72); c.lineTo(0.25, -2.05); c.quadraticCurveTo(0, -2.35, -0.25, -2.05); }, '#9aa3ad');
    rect(c, -0.25, -1.72, 0.25, -1.82, rdy ?? team);
  },
  snowflake(c, team, rdy) {
    c.save(); c.translate(0, -0.35);
    c.strokeStyle = rdy ?? '#bff4ff'; c.lineWidth = 0.08; c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * 0.35, y = Math.sin(a) * 0.35;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(x, y);
      c.moveTo(x * 0.6, y * 0.6); c.lineTo(x * 0.6 + Math.cos(a + 0.8) * 0.1, y * 0.6 + Math.sin(a + 0.8) * 0.1);
      c.moveTo(x * 0.6, y * 0.6); c.lineTo(x * 0.6 + Math.cos(a - 0.8) * 0.1, y * 0.6 + Math.sin(a - 0.8) * 0.1);
      c.stroke();
    }
    circle(c, 0, 0, 0.06, team);
    c.restore();
  },
  soap(c, team, rdy) {
    shape(c, () => c.roundRect(-0.3, -0.38, 0.6, 0.36, 0.1), '#ffd0e8');
    rect(c, -0.18, -0.16, 0.18, -0.24, rdy ?? team);
    circle(c, 0.25, -0.05, 0.07, 'rgba(255,255,255,0.7)');
  },
  spring(c, team, rdy) {
    rect(c, -0.28, 0.02, 0.28, -0.08, '#3a3d43');
    c.strokeStyle = '#c8c8c8'; c.lineWidth = 0.05; c.beginPath();
    for (let i = 0; i <= 8; i++) { const x = i % 2 ? 0.2 : -0.2; const y = -0.08 - i * 0.05; i ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
    rect(c, -0.3, -0.48, 0.3, -0.6, rdy ?? team);
  },
  trident(c, team, rdy) {
    rect(c, -0.05, 0.1, 0.05, -2.45, rdy ? lighten(rdy, 0.5) : '#f4f4f4');
    shape(c, () => { c.moveTo(-0.3, -2.45); c.lineTo(0.3, -2.45); c.lineTo(0.3, -2.75); c.lineTo(0.22, -2.75); c.lineTo(0.22, -2.55); c.lineTo(0.05, -2.55); c.lineTo(0.05, -3.0); c.lineTo(-0.05, -3.0); c.lineTo(-0.05, -2.55); c.lineTo(-0.22, -2.55); c.lineTo(-0.22, -2.75); c.lineTo(-0.3, -2.75); }, rdy ? lighten(rdy, 0.5) : '#f4f4f4');
    for (const x of [-0.26, 0, 0.26]) poly(c, [[x - 0.05, -2.75 - (x ? 0 : 0.25)], [x + 0.05, -2.75 - (x ? 0 : 0.25)], [x, -2.95 - (x ? 0 : 0.2)]], '#ffffff');
  },
  umbrella(c, team, rdy) {
    rect(c, -0.04, 0.05, 0.04, -1.75, WOOD2);
    c.strokeStyle = '#1b1b22'; c.lineWidth = 0.06; c.beginPath(); c.arc(0.1, 0.05, 0.1, Math.PI, 0, true); c.stroke();
    shape(c, () => { c.moveTo(-0.6, -1.7); c.quadraticCurveTo(0, -2.35, 0.6, -1.7); c.quadraticCurveTo(0.45, -1.78, 0.3, -1.7); c.quadraticCurveTo(0.15, -1.78, 0, -1.7); c.quadraticCurveTo(-0.15, -1.78, -0.3, -1.7); c.quadraticCurveTo(-0.45, -1.78, -0.6, -1.7); }, rdy ? lighten(rdy, 0.35) : '#ffffff');
  },
  wrench(c, team, rdy) {
    rect(c, -0.07, 0.05, 0.07, -1.35, '#9aa3ad');
    shape(c, () => { c.moveTo(-0.28, -1.35); c.lineTo(0.28, -1.35); c.lineTo(0.28, -1.78); c.lineTo(0.1, -1.78); c.lineTo(0.1, -1.55); c.lineTo(-0.1, -1.55); c.lineTo(-0.1, -1.78); c.lineTo(-0.28, -1.78); }, '#9aa3ad');
    glow(c, rdy ?? 'transparent', rdy ? 12 : 0);
    for (const [x, y] of [[-0.19, -1.7], [0.19, -1.7], [0, -1.42]]) circle(c, x, y, 0.04, rdy ?? DARK);
    noGlow(c);
    rect(c, -0.08, -0.1, 0.08, -0.3, team);
  },
};

// Aliases: catalog keys that share a drawer, and attachment-specific art.
ART.boots = ART.boot;
ART.boxingGloves = ART.glove;
ART.dualSaber = ART.saber;
ART.blades = ART.chakram;
ART.plasmaGuns = ART.plasmaGun;
ART.lightWheels = ART.wheel;

function rainbow(t) {
  return `hsl(${(t * 120) % 360} 90% 60%)`;
}

export function drawWeaponArt(ctx, key, team, ready, t = 0) {
  (ART[key] ?? ART.sword)(ctx, team, ready, t);
}

export function drawWeapon(ctx, key, body, team, { ready = null, scale = { l: 1, w: 1 }, t = 0 } = {}) {
  const p = body.getPosition();
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(body.getAngle());
  ctx.scale(scale.w, scale.l);
  drawWeaponArt(ctx, key, team, ready, t);
  ctx.restore();
}
