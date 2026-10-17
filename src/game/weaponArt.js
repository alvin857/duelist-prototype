// Procedural art for all 67 weapons, drawn after the community wiki's renders and appearance
// notes (flat cartoon style, dark outline, team-coloured parts, parts that light up in the
// colour of the ready ability). Drawn in the weapon body's local frame: grip at the origin,
// weapon extending toward -y, matching the physics pieces in weapons/*.js.

import {
  DARK, GOLD, O, STEEL, STEEL2, WOOD, WOOD2, circle, ellipse, glow, grip, lighten, line, noGlow, parseColor, poly, rect, shade, shape,
} from './artKit.js';
import { HD } from './weaponArtHD.js';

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
    // Side view, sole toward -y (the ground when worn), toe toward +x.
    poly(c, [[-0.17, 0.14], [0.11, 0.14], [0.13, -0.06], [0.3, -0.1], [0.36, -0.2], [0.34, -0.27], [-0.2, -0.27], [-0.21, -0.05]], team);
    rect(c, -0.22, -0.22, 0.36, -0.31, rdy ?? '#f4f4f4');
    for (const x of [-0.12, 0.0, 0.12, 0.24]) line(c, [[x, -0.24], [x + 0.03, -0.29]], '#9aa3ad', 0.02);
    rect(c, -0.19, 0.14, 0.13, 0.05, '#ffffff');
    line(c, [[-0.02, 0.02], [0.08, -0.04]], '#ffffff', 0.03);
    line(c, [[-0.04, -0.06], [0.1, -0.1]], '#ffffff', 0.03);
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
    // Waffle cone from the hand up to a scoop that sits in it, with drips, sprinkles and a cherry.
    poly(c, [[0, 0.14], [0.25, -0.6], [-0.25, -0.6]], '#e0a85a');
    c.save();
    c.beginPath(); c.moveTo(0, 0.14); c.lineTo(0.25, -0.6); c.lineTo(-0.25, -0.6); c.closePath(); c.clip();
    for (let i = -4; i <= 4; i++) {
      line(c, [[i * 0.09 - 0.4, -0.6], [i * 0.09 + 0.4, 0.2]], '#b5803a', 0.02);
      line(c, [[i * 0.09 + 0.4, -0.6], [i * 0.09 - 0.4, 0.2]], '#b5803a', 0.02);
    }
    c.restore();
    const cream = rdy ?? '#ffd0e8';
    shape(c, () => {
      c.moveTo(-0.3, -0.62);
      c.quadraticCurveTo(-0.22, -0.5, -0.16, -0.6); c.quadraticCurveTo(-0.12, -0.46, -0.04, -0.58);
      c.quadraticCurveTo(0.04, -0.48, 0.1, -0.59); c.quadraticCurveTo(0.18, -0.44, 0.22, -0.58);
      c.quadraticCurveTo(0.3, -0.54, 0.31, -0.64);
      c.arc(0, -0.86, 0.33, 0.73, Math.PI - 0.73, true);
    }, cream, 0.045, [-0.33, 0.33]);
    circle(c, 0.12, -1.1, 0.15, lighten(team, 0.55));
    const sprinkle = ['#ff3c3c', '#3cd8ff', '#ffe23c', '#3cff6a', '#b06bff'];
    [[-0.15, -0.8, 0.5], [0.05, -0.95, -0.4], [-0.05, -0.72, 1.2], [0.18, -0.78, 0.1], [-0.2, -0.98, -1], [0.08, -0.68, 0.7]]
      .forEach(([x, y, a], i) => line(c, [[x, y], [x + Math.cos(a) * 0.06, y + Math.sin(a) * 0.06]], sprinkle[i % 5], 0.035));
    line(c, [[0.05, -1.22], [0.12, -1.38]], '#3a7a2a', 0.03);
    circle(c, 0.04, -1.22, 0.08, '#ff3c3c');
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
    // Jousting lance: leather grip and pommel, a flared steel vamplate guarding the hand, then a
    // long tapering shaft spiral-striped in the team colour, capped with a steel point that
    // lights up in the ready ability's colour.
    rect(c, -0.075, 0.32, 0.075, -0.6, '#6a4224');
    c.strokeStyle = 'rgba(30,18,8,0.55)'; c.lineWidth = 0.035;
    for (let y = 0.2; y > -0.55; y -= 0.13) { c.beginPath(); c.moveTo(-0.075, y); c.lineTo(0.075, y - 0.07); c.stroke(); }
    circle(c, 0, 0.36, 0.1, '#c8ced8');
    // shaft (cone) with spiral stripes clipped to it
    const shaft = () => { c.moveTo(-0.2, -0.95); c.lineTo(0.2, -0.95); c.lineTo(0.035, -2.6); c.lineTo(-0.035, -2.6); };
    shape(c, shaft, '#f2ead8', 0.045, [-0.2, 0.2]);
    c.save();
    c.beginPath(); shaft(); c.closePath(); c.clip();
    c.fillStyle = team;
    for (let y = -1.05; y > -2.7; y -= 0.34) { c.beginPath(); c.moveTo(-0.3, y); c.lineTo(0.3, y - 0.2); c.lineTo(0.3, y - 0.34); c.lineTo(-0.3, y - 0.14); c.closePath(); c.fill(); }
    c.restore();
    c.beginPath(); shaft(); c.closePath(); c.strokeStyle = O; c.lineWidth = 0.045; c.stroke();
    // steel point
    glow(c, rdy ?? '#ffffff', rdy ? 16 : 0);
    poly(c, [[-0.06, -2.55], [0.06, -2.55], [0, -2.98]], rdy ?? STEEL);
    noGlow(c);
    // vamplate: a bell-shaped guard
    shape(c, () => { c.moveTo(-0.08, -0.55); c.quadraticCurveTo(-0.18, -0.75, -0.42, -0.98); c.lineTo(0.42, -0.98); c.quadraticCurveTo(0.18, -0.75, 0.08, -0.55); }, '#b9c4cf', 0.05, [-0.42, 0.42]);
    rect(c, -0.44, -0.94, 0.44, -1.02, '#8a94a0');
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
    rect(c, -0.06, 0.05, 0.06, -1.5, WOOD2);
    for (const y of [-0.15, -0.3]) line(c, [[-0.06, y], [0.06, y - 0.04]], '#6a4626', 0.03);
    // Pick head arches away from the hand with both points curving back toward it.
    shape(c, () => {
      c.moveTo(-0.78, -1.28);
      c.quadraticCurveTo(-0.5, -1.62, 0, -1.68);
      c.quadraticCurveTo(0.5, -1.62, 0.78, -1.28);
      c.quadraticCurveTo(0.45, -1.46, 0, -1.48);
      c.quadraticCurveTo(-0.45, -1.46, -0.78, -1.28);
    }, rdy ?? '#5ce8e0', 0.045, [-0.78, 0.78]);
    rect(c, -0.13, -1.42, 0.13, -1.7, DARK);
    rect(c, -0.08, -1.48, 0.08, -1.64, team);
  },
  rapier(c, team, rdy) {
    rect(c, -0.05, 0.04, 0.05, -0.32, '#1b1b22');
    c.strokeStyle = GOLD; c.lineWidth = 0.05;
    c.beginPath(); c.arc(0.06, -0.22, 0.18, -1.3, 1.6); c.stroke();
    rect(c, -0.16, -0.32, 0.16, -0.37, rdy ?? team);
    poly(c, [[-0.035, -0.37], [0.035, -0.37], [0.01, -1.95], [0, -2.02], [-0.01, -1.95]], STEEL);
  },
  scythe(c, team, rdy) {
    rect(c, -0.05, 0.05, 0.05, -2.66, team);
    rect(c, -0.08, -0.05, 0.08, -0.2, '#c9ccd2');
    rect(c, -0.09, -1.15, 0.09, -1.28, '#c9ccd2');
    // Wide crescent blade: thick at the snath, sweeping out to a point.
    shape(c, () => {
      c.moveTo(-0.02, -2.78);
      c.quadraticCurveTo(0.9, -3.05, 1.6, -2.3);
      c.quadraticCurveTo(0.95, -2.5, 0.02, -2.4);
    }, '#c9d2dc', 0.045, [0, 1.6]);
    // Sharpened edge
    c.strokeStyle = '#ffffff'; c.lineWidth = 0.05;
    c.beginPath(); c.moveTo(0.06, -2.44); c.quadraticCurveTo(0.95, -2.53, 1.52, -2.33); c.stroke();
    rect(c, -0.1, -2.36, 0.1, -2.8, '#3a3d43');
    if (rdy) { glow(c, rdy); circle(c, 0, -2.58, 0.07, rdy); noGlow(c); }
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
  bomb(c, team, rdy, t = 0) {
    // Cartoon bomb: glossy black ball with a team-coloured band, a metal cap on its shoulder,
    // a curling fuse and a fizzing spark (lit in the ready ability's colour).
    const cy = -0.36, r = 0.34;
    circle(c, 0, cy, r, '#2c303a');
    c.save();
    c.beginPath(); c.arc(0, cy, r - 0.025, 0, Math.PI * 2); c.clip();
    c.translate(0, cy); c.rotate(-0.65);
    c.fillStyle = team; c.fillRect(-0.4, 0.1, 0.8, 0.09);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(-0.4, 0.1, 0.8, 0.025);
    c.restore();
    // Gloss: a soft window highlight and a small sparkle.
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.beginPath(); c.ellipse(-0.13, cy - 0.12, 0.09, 0.05, -0.75, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath(); c.arc(-0.2, cy - 0.04, 0.025, 0, Math.PI * 2); c.fill();
    // Cap and fuse, pointing out from the shoulder.
    c.save();
    c.translate(0.6 * r * 0.92, cy - 0.8 * r * 0.92); c.rotate(0.64);
    rect(c, -0.1, 0.05, 0.1, -0.09, '#9aa3ad');
    c.strokeStyle = 'rgba(20,24,38,0.5)'; c.lineWidth = 0.02;
    c.beginPath(); c.moveTo(-0.1, -0.02); c.lineTo(0.1, -0.02); c.stroke();
    const fuse = () => { c.beginPath(); c.moveTo(0, -0.09); c.bezierCurveTo(0.12, -0.18, -0.1, -0.26, 0.04, -0.36); };
    c.lineCap = 'round';
    fuse(); c.strokeStyle = O; c.lineWidth = 0.075; c.stroke();
    fuse(); c.strokeStyle = '#d8b070'; c.lineWidth = 0.04; c.stroke();
    c.setLineDash([0.03, 0.04]); fuse(); c.strokeStyle = '#9a7240'; c.lineWidth = 0.04; c.stroke(); c.setLineDash([]);
    // Spark: a flickering star at the fuse tip.
    const sp = rdy ?? '#ffb02e';
    const fl = 0.85 + 0.15 * Math.sin(t * 40);
    glow(c, sp, 16);
    c.fillStyle = sp;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + t * 6;
      const rr = (i % 2 ? 0.05 : 0.15) * fl;
      c.lineTo(0.04 + Math.cos(a) * rr, -0.38 + Math.sin(a) * rr);
    }
    c.closePath(); c.fill();
    c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(0.04, -0.38, 0.045, 0, Math.PI * 2); c.fill();
    noGlow(c);
    c.restore();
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
    // Open war fan: slats, painted paper with a wave and the team colour, metal ribs.
    shape(c, () => { c.moveTo(0, 0); c.arc(0, 0, 0.72, -Math.PI * 0.86, -Math.PI * 0.14); }, '#f6f1e4', 0.045, [-0.7, 0.7]);
    c.save();
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 0.7, -Math.PI * 0.86, -Math.PI * 0.14); c.closePath(); c.clip();
    c.fillStyle = team;
    c.beginPath(); c.arc(0, 0, 0.7, -Math.PI * 0.86, -Math.PI * 0.14); c.arc(0, 0, 0.56, -Math.PI * 0.14, -Math.PI * 0.86, true); c.fill();
    c.strokeStyle = rdy ?? '#3c8cff'; c.lineWidth = 0.035;
    for (const r of [0.34, 0.44]) { c.beginPath(); for (let a = -0.86; a <= -0.14; a += 0.02) { const rr = r + Math.sin(a * 40) * 0.02; c.lineTo(Math.cos(a * Math.PI) * rr, Math.sin(a * Math.PI) * rr); } c.stroke(); }
    c.restore();
    for (let i = 0; i <= 7; i++) { const a = -Math.PI * 0.86 + (i / 7) * Math.PI * 0.72; line(c, [[0, 0], [Math.cos(a) * 0.7, Math.sin(a) * 0.7]], '#5a3a24', 0.022); }
    rect(c, -0.05, 0.12, 0.05, -0.05, WOOD);
    circle(c, 0, -0.02, 0.06, GOLD);
  },
  flashlight(c, team, rdy) {
    rect(c, -0.12, 0.1, 0.12, -0.5, '#3a3d43');
    poly(c, [[-0.12, -0.5], [0.12, -0.5], [0.2, -0.7], [-0.2, -0.7]], '#6c7380');
    glow(c, rdy ?? '#fff7a0'); rect(c, -0.18, -0.68, 0.18, -0.72, lighten(rdy ?? '#fff7a0', 0.3)); noGlow(c);
    rect(c, -0.12, -0.1, 0.12, -0.2, team);
  },
  // Strictly flat 2D, drawn like the Basketball: a white ball with black panels and thin seams.
  football(c, team, rdy, t) {
    const cy = -0.3, R = 0.32;
    if (rdy) { glow(c, rainbow(t), 16); circle(c, 0, cy, R + 0.01, rainbow(t)); noGlow(c); }
    circle(c, 0, cy, R, '#f6f6f2');
    const pent = (x, y, r, rot = 0) => { const p = []; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - Math.PI / 2 + rot; p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } return p; };
    c.save();
    c.beginPath(); c.arc(0, cy, R - 0.02, 0, Math.PI * 2); c.clip();
    // centre panel, five half-hidden panels round the rim, seams joining them
    const mid = pent(0, cy, 0.105);
    c.fillStyle = O;
    c.beginPath(); mid.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
    c.strokeStyle = O; c.lineWidth = 0.025;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const ox = Math.cos(a) * 0.3, oy = cy + Math.sin(a) * 0.3;
      const outer = pent(ox, oy, 0.1, Math.PI);
      c.beginPath(); outer.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(mid[i][0], mid[i][1]); c.lineTo(mid[i][0] * 2.05, cy + (mid[i][1] - cy) * 2.05); c.stroke();
    }
    c.restore();
    c.strokeStyle = O; c.lineWidth = 0.045;
    c.beginPath(); c.arc(0, cy, R, 0, Math.PI * 2); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(-0.11, cy + 0.12, 0.07, 0.04, -0.6, 0, Math.PI * 2); c.fill();
  },
  gun(c, team, rdy) {
    // Compact pistol, side view: slide along -y (muzzle at the far end), grip angled back at -x.
    poly(c, [[-0.06, 0.18], [-0.08, -0.04], [-0.46, 0.05], [-0.5, 0.24], [-0.44, 0.31], [-0.1, 0.24]], '#2b2e35');
    poly(c, [[-0.13, 0.08], [-0.15, 0.0], [-0.4, 0.07], [-0.43, 0.2], [-0.38, 0.24]], team);
    for (const y of [0.05, 0.12, 0.19]) line(c, [[-0.2, y - 0.02], [-0.38, y + 0.03]], 'rgba(0,0,0,0.35)', 0.018);
    // trigger guard + trigger
    c.strokeStyle = '#2b2e35'; c.lineWidth = 0.05;
    c.beginPath(); c.moveTo(-0.1, -0.04); c.lineTo(-0.25, -0.08); c.quadraticCurveTo(-0.29, -0.3, -0.1, -0.36); c.stroke();
    line(c, [[-0.1, -0.15], [-0.18, -0.21]], '#15171c', 0.035);
    rect(c, -0.12, 0.1, -0.04, -0.52, '#33363e');
    rect(c, -0.06, 0.17, 0.1, -0.6, '#3d414a');
    for (const y of [0.04, 0.08, 0.12]) line(c, [[-0.05, y], [0.09, y]], '#20232a', 0.015);
    rect(c, 0.04, -0.12, 0.1, -0.27, '#15171c');
    rect(c, 0.1, -0.52, 0.13, -0.57, '#20232a');
    rect(c, 0.1, 0.08, 0.13, 0.13, '#20232a');
    circle(c, 0.02, -0.6, 0.035, '#0c0d10');
    if (rdy) { glow(c, rdy); rect(c, -0.05, -0.3, 0.09, -0.36, rdy); noGlow(c); }
  },
  kunai(c, team, rdy) {
    rect(c, -0.045, 0.05, 0.045, -0.3, '#1b1b22');
    circle(c, 0, 0.1, 0.06, 'rgba(0,0,0,0)');
    poly(c, [[-0.08, -0.3], [0.08, -0.3], [0, -0.75]], STEEL);
    rect(c, -0.03, -0.05, 0.03, -0.25, rdy ?? '#ff3c3c');
  },
  laptop(c, team, rdy) {
    // Open laptop seen from the front: keyboard deck at the hand, screen facing you above it.
    poly(c, [[-0.52, 0.08], [0.52, 0.08], [0.44, -0.06], [-0.44, -0.06]], '#a7b0ba');
    for (let r = 0; r < 2; r++) for (let k = 0; k < 8; k++) {
      const x = -0.38 + k * 0.1 + r * 0.03;
      rect(c, x, 0.04 - r * 0.05, x + 0.07, 0.0 - r * 0.05, '#5f6670');
    }
    rect(c, -0.47, -0.05, 0.47, -0.7, '#23262d');
    const scr = rdy ? lighten(rdy, 0.25) : '#3c9cff';
    rect(c, -0.41, -0.1, 0.41, -0.64, scr);
    rect(c, -0.3, -0.18, 0.2, -0.46, '#f4f7fb');
    rect(c, -0.3, -0.42, 0.2, -0.46, team);
    for (const y of [-0.24, -0.29, -0.34]) line(c, [[-0.25, y], [0.08, y]], '#9aa3ad', 0.02);
    poly(c, [[0.16, -0.24], [0.16, -0.38], [0.2, -0.34], [0.24, -0.41], [0.26, -0.4], [0.22, -0.33], [0.27, -0.33]], '#ffffff');
    circle(c, 0, -0.675, 0.015, '#5f6670');
  },
  plasmaGun(c, team, rdy) {
    // Sci-fi blaster: white shell, emitter at the far end, glowing coils, team-coloured grip.
    const glowC = rdy ?? '#ffe23c';
    poly(c, [[-0.06, 0.14], [-0.08, -0.02], [-0.4, 0.06], [-0.42, 0.22], [-0.1, 0.24]], team);
    poly(c, [[-0.1, 0.16], [0.12, 0.16], [0.16, -0.1], [0.11, -0.42], [-0.08, -0.42], [-0.12, -0.1]], '#e8ecf2');
    poly(c, [[-0.05, -0.42], [0.08, -0.42], [0.05, -0.6], [-0.02, -0.6]], '#9aa3ad');
    poly(c, [[0.12, 0.02], [0.24, -0.06], [0.22, -0.26], [0.13, -0.28]], '#c8d0da');
    glow(c, glowC, 14);
    for (const y of [-0.1, -0.2, -0.3]) ellipse(c, 0.02, y, 0.14, 0.035, lighten(glowC, 0.25));
    circle(c, 0.015, -0.61, 0.05, lighten(glowC, 0.4));
    noGlow(c);
  },
  shell(c, team, rdy, t, tint) {
    // Kart-racer shell, side view: domed top with raised hex plates, white rim, cream belly.
    // Colour = equipped type (tint) or the projectile's colour (green / red / blue).
    const col = tint ?? rdy ?? '#3cff6a';
    const rgb = parseColor(col) ?? [60, 255, 106, 1];
    ellipse(c, 0, -0.17, 0.37, 0.13, '#f6e7b8');
    const dome = () => { c.ellipse(0, -0.21, 0.38, 0.38, 0, Math.PI, Math.PI * 2); };
    shape(c, dome, col, 0.045, [-0.38, 0.38]);
    c.save();
    c.beginPath(); dome(); c.closePath(); c.clip();
    const hex = (x, y, r) => {
      c.beginPath();
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
      c.closePath();
      c.fillStyle = shade(rgb, 0.35); c.fill();
      c.strokeStyle = shade(rgb, -0.45); c.lineWidth = 0.03; c.stroke();
    };
    hex(0, -0.42, 0.13); hex(-0.27, -0.3, 0.12); hex(0.27, -0.3, 0.12); hex(-0.13, -0.6, 0.1); hex(0.13, -0.6, 0.1);
    c.restore();
    shape(c, () => c.roundRect(-0.41, -0.25, 0.82, 0.09, 0.045), '#ffffff', 0.04, [-0.41, 0.41]);
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.beginPath(); c.ellipse(-0.14, -0.48, 0.07, 0.035, -0.5, 0, Math.PI * 2); c.fill();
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
  snowball(c, team, rdy) {
    // Packed snowball: a soft, gently lumpy round with a cool shaded side, pressed-snow dimples
    // and clumps, a bright lit side and a twinkle (the ready ability's colour when one is ready).
    const cy = -0.31;
    const edge = () => {
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const r = 0.31 + Math.sin(a * 5 + 0.7) * 0.005 + Math.sin(a * 9 + 2) * 0.004;
        const x = Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.closePath();
    };
    c.beginPath(); edge();
    const g = c.createRadialGradient(-0.1, cy - 0.1, 0.02, 0, cy, 0.34);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#eef6fd'); g.addColorStop(1, '#c6dcef');
    c.fillStyle = g; c.fill();
    c.save();
    c.clip();
    // Shaded crescent on the far side.
    c.fillStyle = 'rgba(122,168,212,0.45)';
    c.beginPath(); c.arc(0, cy, 0.4, 0, Math.PI * 2); c.arc(-0.07, cy - 0.06, 0.33, 0, Math.PI * 2, true); c.fill('evenodd');
    // Dimples (shadowed below, lit above) and raised clumps.
    for (const [x, y, rr] of [[0.1, -0.2, 0.045], [0.16, -0.38, 0.03], [-0.05, -0.12, 0.025], [0.02, -0.46, 0.025], [0.2, -0.27, 0.022]]) {
      c.fillStyle = 'rgba(150,190,226,0.4)'; c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(x - rr * 0.3, y - rr * 0.35, rr * 0.55, 0, Math.PI * 2); c.fill();
    }
    for (const [x, y, rr] of [[-0.16, -0.25, 0.05], [-0.04, -0.33, 0.04], [0.07, -0.08, 0.035]]) {
      c.fillStyle = 'rgba(160,196,226,0.6)'; c.beginPath(); c.arc(x + 0.012, y + 0.012, rr, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); c.fill();
    }
    c.restore();
    c.beginPath(); edge(); c.lineWidth = 0.032; c.strokeStyle = '#2b4a6b'; c.stroke();
    // Twinkle on the lit side.
    const tw = rdy ?? '#ffffff';
    if (rdy) glow(c, rdy, 12);
    c.fillStyle = tw;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = i % 2 ? 0.018 : 0.07;
      c.lineTo(-0.15 + Math.cos(a) * rr, -0.42 + Math.sin(a) * rr);
    }
    c.closePath(); c.fill();
    noGlow(c);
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
    // Electric guitar held by the neck: headstock at the hand, double-cutaway body at the far end.
    poly(c, [[-0.1, 0.32], [0.1, 0.32], [0.07, 0.0], [-0.07, 0.0]], '#2a1c12');
    for (const y of [0.06, 0.14, 0.22]) { circle(c, -0.12, y, 0.035, '#c8c8c8'); circle(c, 0.12, y, 0.035, '#c8c8c8'); }
    rect(c, -0.06, 0.0, 0.06, -1.15, '#5a3a22');
    for (let i = 0; i < 7; i++) line(c, [[-0.06, -0.1 - i * 0.15], [0.06, -0.1 - i * 0.15]], '#d8d0b8', 0.015);
    for (const y of [-0.32, -0.62, -0.92]) circle(c, 0, y, 0.015, '#f4f4f4');
    const body = rdy ?? '#d8343a';
    shape(c, () => {
      c.moveTo(-0.12, -1.08);
      c.quadraticCurveTo(-0.32, -0.95, -0.36, -1.18);
      c.quadraticCurveTo(-0.52, -1.42, -0.38, -1.62);
      c.quadraticCurveTo(-0.52, -1.95, -0.2, -2.05);
      c.lineTo(0.2, -2.05);
      c.quadraticCurveTo(0.52, -1.95, 0.38, -1.62);
      c.quadraticCurveTo(0.52, -1.42, 0.36, -1.18);
      c.quadraticCurveTo(0.32, -0.95, 0.12, -1.08);
    }, body, 0.045, [-0.5, 0.5]);
    poly(c, [[-0.2, -1.12], [0.14, -1.12], [0.24, -1.4], [0.2, -1.62], [-0.16, -1.62]], '#f4f4f4');
    rect(c, -0.13, -1.25, 0.13, -1.33, '#1b1b22');
    rect(c, -0.13, -1.45, 0.13, -1.53, '#1b1b22');
    rect(c, -0.12, -1.72, 0.12, -1.8, '#9aa3ad');
    for (const x of [-0.04, 0, 0.04]) line(c, [[x, 0], [x, -1.76]], 'rgba(240,240,240,0.7)', 0.008);
    circle(c, 0.28, -1.82, 0.04, team);
    circle(c, 0.3, -1.95, 0.04, team);
  },
  harp(c, team, rdy) {
    // Concert harp: straight pillar, scrolled neck curving over the top, angled soundboard, strings.
    shape(c, () => {
      c.moveTo(-0.28, -0.06); c.lineTo(0.3, -0.62); c.lineTo(0.38, -0.56); c.lineTo(-0.16, 0.04);
    }, '#c98a3a', 0.045, [-0.28, 0.38]);
    shape(c, () => {
      c.moveTo(-0.34, -0.98);
      c.bezierCurveTo(-0.1, -1.1, 0.05, -0.72, 0.3, -0.78);
      c.quadraticCurveTo(0.46, -0.78, 0.42, -0.62);
      c.lineTo(0.34, -0.64);
      c.quadraticCurveTo(0.34, -0.7, 0.28, -0.7);
      c.bezierCurveTo(0.05, -0.64, -0.12, -1.0, -0.3, -0.88);
    }, GOLD, 0.045, [-0.34, 0.46]);
    const strings = rdy ?? '#f4f4f4';
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.7) / 8;
      const bx = -0.28 + t * 0.58, by = -0.06 - t * 0.56;
      const top = -0.98 + 0.25 * t + Math.sin(t * Math.PI) * 0.12;
      line(c, [[bx, by], [bx, top]], i % 3 === 0 ? '#ff6a6a' : strings, 0.016);
    }
    rect(c, -0.4, 0.1, -0.26, -0.96, team);
    circle(c, -0.33, -1.02, 0.08, GOLD);
    rect(c, -0.44, 0.12, -0.12, 0.04, GOLD);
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
    // Round-bottomed flask held by the neck: cork at the hand, glowing liquid, bubbles, label.
    const liquid = rdy ?? '#b06bff';
    rect(c, -0.08, 0.12, 0.08, -0.04, '#b5803a');
    line(c, [[-0.05, 0.08], [0.05, 0.08]], '#7a5230', 0.02);
    const flask = () => { c.moveTo(-0.08, -0.04); c.lineTo(0.08, -0.04); c.lineTo(0.08, -0.22); c.arc(0, -0.5, 0.29, 1.3, Math.PI - 1.3, true); c.lineTo(-0.08, -0.04); };
    shape(c, flask, 'rgba(220,240,255,0.35)', 0.045);
    c.save();
    c.beginPath(); flask(); c.closePath(); c.clip();
    glow(c, liquid, 12);
    c.fillStyle = liquid;
    c.beginPath(); c.rect(-0.4, -0.95, 0.8, 0.52); c.fill();
    noGlow(c);
    c.fillStyle = lighten(liquid, 0.45);
    c.beginPath(); c.ellipse(0, -0.43, 0.26, 0.03, 0, 0, Math.PI * 2); c.fill();
    for (const [x, y, r] of [[-0.08, -0.58, 0.04], [0.1, -0.66, 0.03], [0.02, -0.74, 0.025], [-0.12, -0.7, 0.02]]) {
      c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 0.015; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
    c.lineWidth = 0.045; c.strokeStyle = O; c.beginPath(); flask(); c.closePath(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(-0.16, -0.56, 0.04, 0.11, 0.35, 0, Math.PI * 2); c.fill();
    rect(c, -0.11, -0.3, 0.11, -0.4, team);
  },
  scepter(c, team, rdy) {
    rect(c, -0.05, 0.05, 0.05, -1.8, team);
    rect(c, -0.08, 0.05, 0.08, -0.1, '#e8e8e8');
    const p = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const r = i % 2 ? 0.1 : 0.26; p.push([Math.cos(a) * r, -1.98 + Math.sin(a) * r]); }
    glow(c, rdy ?? '#ffffff', rdy ? 14 : 0); poly(c, p, rdy ? lighten(rdy, 0.4) : '#ffffff'); noGlow(c);
  },
  shovel(c, team, rdy) {
    // D-grip at the hand, wooden shaft, and a big spade blade with a step on top.
    shape(c, () => { c.moveTo(-0.16, 0.24); c.lineTo(0.16, 0.24); c.lineTo(0.16, 0.06); c.lineTo(-0.16, 0.06); }, team, 0.045, [-0.16, 0.16]);
    rect(c, -0.1, 0.18, 0.1, 0.12, '#2a2e38');
    rect(c, -0.05, 0.06, 0.05, -1.45, WOOD2);
    rect(c, -0.08, -1.32, 0.08, -1.55, '#7d858f');
    shape(c, () => {
      c.moveTo(-0.34, -1.52); c.lineTo(0.34, -1.52);
      c.lineTo(0.34, -2.12);
      c.quadraticCurveTo(0.3, -2.42, 0, -2.56);
      c.quadraticCurveTo(-0.3, -2.42, -0.34, -2.12);
    }, '#a7b0ba', 0.045, [-0.34, 0.34]);
    line(c, [[0, -1.6], [0, -2.35]], '#7d858f', 0.04);
    rect(c, -0.36, -1.5, 0.36, -1.6, rdy ?? team);
    c.fillStyle = 'rgba(122,82,48,0.55)';
    c.beginPath(); c.ellipse(-0.12, -2.3, 0.1, 0.06, 0.4, 0, Math.PI * 2); c.ellipse(0.14, -2.18, 0.07, 0.05, -0.3, 0, Math.PI * 2); c.fill();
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
    // Bar of soap with an engraved band, a foam cap and iridescent bubbles drifting off it.
    shape(c, () => c.roundRect(-0.32, -0.42, 0.64, 0.4, 0.12), '#ffc6e2', 0.045, [-0.32, 0.32]);
    shape(c, () => c.roundRect(-0.24, -0.34, 0.48, 0.24, 0.07), '#ffe0f0', 0.03, [-0.24, 0.24]);
    rect(c, -0.16, -0.19, 0.16, -0.25, rdy ?? team);
    for (const [x, y, r] of [[-0.22, -0.44, 0.08], [-0.08, -0.48, 0.1], [0.08, -0.46, 0.08], [0.22, -0.43, 0.07]]) circle(c, x, y, r, '#ffffff');
    for (const [x, y, r] of [[-0.12, -0.72, 0.1], [0.14, -0.66, 0.07], [0.02, -0.92, 0.06]]) {
      const g = c.createRadialGradient(x - r * 0.3, y + r * 0.3, r * 0.1, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.1)');
      g.addColorStop(0.7, 'rgba(160,220,255,0.35)');
      g.addColorStop(1, 'rgba(255,150,230,0.7)');
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 0.015; c.stroke();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x - r * 0.35, y + r * 0.35, r * 0.18, 0, Math.PI * 2); c.fill();
    }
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

// The detailed redraws replace the first-style drawers of the same name.
Object.assign(ART, HD);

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

// tint: an optional colour some art uses for its main part (the equipped shell type).
export function drawWeaponArt(ctx, key, team, ready, t = 0, tint = null) {
  (ART[key] ?? ART.sword)(ctx, team, ready, t, tint);
}

export function drawWeapon(ctx, key, body, team, { ready = null, tint = null, scale = { l: 1, w: 1 }, t = 0, glint = 0 } = {}) {
  const p = body.getPosition();
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(body.getAngle());
  ctx.scale(scale.w, scale.l);
  drawWeaponArt(ctx, key, team, ready, t, tint);
  if (glint > 0) drawGlint(ctx, glint);
  ctx.restore();
}

// Specular glint that sweeps down the weapon (phase 0..1), with a twinkle at the far end.
export function drawGlint(ctx, phase, len = 1.8) {
  const y = -0.2 - phase * len;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(0, y + 0.25, 0, y - 0.25);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-0.12, y - 0.25, 0.24, 0.5);
  const s = Math.sin(phase * Math.PI) * 0.22;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + phase * 2;
    const r = i % 2 ? s * 0.25 : s;
    ctx.lineTo(Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.fill();
  ctx.restore();
}
