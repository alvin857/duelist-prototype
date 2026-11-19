import {
  GOLD, O, STEEL, WOOD, WOOD2, circle, ellipse, glow, line, noGlow, parseColor, poly, rect, shade, shape,
} from './artKit.js';

// Detailed redraws of the weapons that were still in the first flat style, in the look of the
// later redraws (Lance, Bomb, Snowball): every part shaded and outlined, metal edges catching the
// light, team-colour wraps / paint, and the part that lights up in the ready ability's colour.
// Same frame as weaponArt.js: grip at the origin, weapon extending toward -y, sized to match its
// physics pieces. Merged over ART in weaponArt.js.

const TAU = Math.PI * 2;
// Shading that accepts any colour format the team / ability colours come in.
const darken = (col, k = 0.35) => { const rgb = parseColor(col); return rgb ? shade(rgb, -k) : col; };
const lighten = (col, k = 0.45) => { const rgb = parseColor(col); return rgb ? shade(rgb, k) : col; };
// Leather / cord wrapping a handle: team-coloured base with diagonal wraps.
function wrap(c, x0, x1, y0, y1, color, step = 0.11) {
  rect(c, x0, y0, x1, y1, color);
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.03;
  for (let y = y0 - 0.02; y > y1; y -= step) { c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y - step * 0.55); c.stroke(); }
  c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 0.015;
  for (let y = y0 - 0.06; y > y1; y -= step) { c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y - step * 0.55); c.stroke(); }
}
// Wooden shaft with grain lines.
function shaft(c, x, y0, y1, w = 0.055, color = WOOD2) {
  rect(c, x - w, y0, x + w, y1, color);
  c.strokeStyle = 'rgba(60,30,10,0.35)'; c.lineWidth = 0.015;
  for (let k = -1; k <= 1; k += 2) {
    c.beginPath(); c.moveTo(x + k * w * 0.4, y0);
    for (let y = y0; y > y1; y -= 0.3) c.lineTo(x + k * w * 0.4 + Math.sin(y * 7) * w * 0.15, y);
    c.stroke();
  }
}
// A bright edge highlight along a polyline.
const edge = (c, pts, w = 0.03, a = 0.75) => line(c, pts, `rgba(255,255,255,${a})`, w);
// Small round rivet.
const rivet = (c, x, y, r = 0.035) => { circle(c, x, y, r, '#c8ced8'); };
// Glowing gem.
function gem(c, x, y, r, color, lit) {
  if (lit) glow(c, color, 16);
  poly(c, [[x, y + r], [x + r * 0.8, y], [x, y - r], [x - r * 0.8, y]], color);
  noGlow(c);
  c.fillStyle = 'rgba(255,255,255,0.7)';
  c.beginPath(); c.moveTo(x - r * 0.3, y + r * 0.45); c.lineTo(x, y + r * 0.7); c.lineTo(x - r * 0.05, y + r * 0.2); c.fill();
}
// Energy blade (laser sword / saber): coloured glow, white core.
function beam(c, y0, y1, w, color) {
  glow(c, color, 22);
  shape(c, () => { c.moveTo(-w, y0); c.lineTo(w, y0); c.lineTo(w, y1 + w); c.arc(0, y1 + w, w, 0, Math.PI, true); }, lighten(color, 0.25), 0.0001, [-w, w]);
  noGlow(c);
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.beginPath(); c.moveTo(-w * 0.45, y0); c.lineTo(w * 0.45, y0); c.lineTo(w * 0.45, y1 + w); c.arc(0, y1 + w, w * 0.45, 0, Math.PI, true); c.closePath(); c.fill();
}
// Metal hilt with grip ridges (energy weapons).
function hilt(c, y0, y1, w, team, rdy) {
  rect(c, -w, y0, w, y1, '#5a606c');
  for (let y = y0 - 0.06; y > y1 + 0.04; y -= 0.07) rect(c, -w - 0.01, y, w + 0.01, y - 0.03, '#2a2e38');
  rect(c, -w * 1.25, y1 + 0.02, w * 1.25, y1 - 0.06, '#c8ced8');
  rect(c, -w * 0.5, y0 - 0.05, w * 0.5, y0 - 0.14, rdy ?? team);
}

export const HD = {
  // ================================ Melee ================================
  sword(c, team, rdy) {
    circle(c, 0, 0.09, 0.075, GOLD);
    wrap(c, -0.06, 0.06, 0.03, -0.27, team, 0.08);
    // crossguard with curled tips
    shape(c, () => {
      c.moveTo(-0.34, -0.25); c.quadraticCurveTo(-0.4, -0.31, -0.33, -0.36); c.lineTo(0.33, -0.36);
      c.quadraticCurveTo(0.4, -0.31, 0.34, -0.25); c.lineTo(0.08, -0.29); c.lineTo(-0.08, -0.29);
    }, GOLD, 0.045, [-0.4, 0.4]);
    circle(c, 0, -0.31, 0.045, rdy ?? team);
    // blade with a fuller, ricasso and edge highlight
    poly(c, [[-0.1, -0.36], [0.1, -0.36], [0.1, -2.02], [0, -2.32], [-0.1, -2.02]], STEEL);
    if (rdy) glow(c, rdy, 14);
    line(c, [[0, -0.5], [0, -1.95]], rdy ?? '#9aa6b4', 0.045);
    noGlow(c);
    edge(c, [[-0.075, -0.42], [-0.075, -2.0], [0, -2.26]], 0.025);
    line(c, [[0.1, -0.36], [0.1, -0.5]], '#9aa6b4', 0.02);
  },
  katana(c, team, rdy) {
    // kashira cap, ito-wrapped tsuka with diamond gaps, round tsuba, gold habaki, curved blade
    rect(c, -0.065, 0.04, 0.065, -0.02, '#2a2e38');
    rect(c, -0.06, -0.02, 0.06, -0.58, '#f2ead8');
    c.fillStyle = team;
    for (let y = -0.04; y > -0.56; y -= 0.1) { c.beginPath(); c.moveTo(-0.06, y); c.lineTo(0.06, y - 0.05); c.lineTo(-0.06, y - 0.1); c.closePath(); c.fill(); c.beginPath(); c.moveTo(0.06, y); c.lineTo(-0.06, y - 0.05); c.lineTo(0.06, y - 0.1); c.closePath(); c.fill(); }
    c.strokeStyle = O; c.lineWidth = 0.04; c.strokeRect(-0.06, -0.02, 0.12, -0.56);
    ellipse(c, 0, -0.61, 0.17, 0.045, '#2a2e38');
    rect(c, -0.065, -0.64, 0.065, -0.72, GOLD);
    // back (-x) straight-ish, edge (+x) following the curve, kissaki angled at the tip
    const blade = () => {
      c.moveTo(-0.06, -0.72); c.quadraticCurveTo(-0.04, -1.7, 0.06, -2.42); c.lineTo(0.13, -2.58);
      c.quadraticCurveTo(0.12, -2.44, 0.17, -2.36); c.quadraticCurveTo(0.09, -1.62, 0.07, -0.72);
    };
    shape(c, blade, STEEL, 0.04, [-0.06, 0.17]);
    // temper line: a soft band along the edge, frosted when the ability is ready
    c.save(); c.beginPath(); blade(); c.closePath(); c.clip();
    if (rdy) glow(c, rdy, 12);
    c.strokeStyle = rdy ?? 'rgba(160,178,200,0.8)'; c.lineWidth = 0.022;
    c.beginPath(); c.moveTo(0.02, -0.76); c.quadraticCurveTo(0.03, -1.62, 0.115, -2.36); c.stroke();
    noGlow(c); c.restore();
    edge(c, [[0.06, -0.8], [0.08, -1.62], [0.15, -2.34]], 0.022, 0.85);
    line(c, [[0.06, -2.42], [0.16, -2.37]], '#9aa6b4', 0.018);
  },
  dagger(c, team, rdy) {
    circle(c, 0, 0.07, 0.06, '#c8ced8');
    wrap(c, -0.06, 0.06, 0.03, -0.27, team, 0.08);
    shape(c, () => { c.moveTo(-0.2, -0.27); c.quadraticCurveTo(0, -0.35, 0.2, -0.27); c.lineTo(0.18, -0.33); c.quadraticCurveTo(0, -0.39, -0.18, -0.33); }, '#9aa3ad', 0.04, [-0.2, 0.2]);
    poly(c, [[-0.08, -0.34], [0.08, -0.34], [0.1, -0.6], [0, -0.98], [-0.1, -0.6]], STEEL);
    if (rdy) glow(c, rdy, 14);
    line(c, [[0, -0.38], [0, -0.85]], rdy ?? '#9aa6b4', 0.03);
    noGlow(c);
    edge(c, [[-0.065, -0.38], [-0.085, -0.6], [0, -0.92]], 0.02);
  },
  axe(c, team, rdy) {
    shaft(c, 0, 0.06, -1.62, 0.06);
    wrap(c, -0.065, 0.065, -0.05, -0.38, team, 0.09);
    // bearded single-bit head (+x) with a back spike (-x), riveted to the haft
    shape(c, () => {
      c.moveTo(0.06, -1.22); c.lineTo(0.22, -1.24); c.quadraticCurveTo(0.42, -1.1, 0.54, -1.18);
      c.quadraticCurveTo(0.62, -1.45, 0.54, -1.74); c.quadraticCurveTo(0.38, -1.66, 0.22, -1.7); c.lineTo(0.06, -1.7);
    }, '#b9c4cf', 0.045, [0.06, 0.6]);
    if (rdy) glow(c, rdy, 14);
    line(c, [[0.52, -1.2], [0.58, -1.45], [0.52, -1.72]], rdy ?? '#f4f7fa', 0.05);
    noGlow(c);
    poly(c, [[-0.06, -1.32], [-0.36, -1.44], [-0.06, -1.6]], '#8d97a3');
    rect(c, -0.08, -1.2, 0.08, -1.72, '#6a727e');
    rivet(c, 0, -1.33); rivet(c, 0, -1.58);
  },
  hammer(c, team, rdy) {
    shaft(c, 0, 0.06, -1.7, 0.06);
    wrap(c, -0.065, 0.065, -0.04, -0.45, team, 0.09);
    rect(c, -0.09, -1.55, 0.09, -1.7, '#6a727e');
    // forged head: steel block, banded, with team-painted faces and corner studs
    rect(c, -0.42, -1.67, 0.42, -2.23, '#8d97a3');
    rect(c, -0.42, -1.67, -0.3, -2.23, rdy ?? team);
    rect(c, 0.3, -1.67, 0.42, -2.23, rdy ?? team);
    rect(c, -0.3, -1.78, 0.3, -1.86, '#5a626e');
    rect(c, -0.3, -2.04, 0.3, -2.12, '#5a626e');
    for (const x of [-0.18, 0, 0.18]) for (const y of [-1.72, -2.18]) rivet(c, x, y, 0.03);
    edge(c, [[-0.4, -2.2], [0.4, -2.2]], 0.03, 0.5);
    if (rdy) { glow(c, rdy, 18); rect(c, -0.06, -1.9, 0.06, -2.02, rdy); noGlow(c); }
  },
  // Held part of the flail (the head is its own body on a chain: flailHead).
  flailHandle(c, team, rdy) {
    shaft(c, 0, 0.06, -0.78, 0.065);
    wrap(c, -0.07, 0.07, -0.02, -0.4, team, 0.09);
    rect(c, -0.08, -0.72, 0.08, -0.82, '#8d97a3');
    c.strokeStyle = O; c.lineWidth = 0.05; c.beginPath(); c.ellipse(0, -0.86, 0.04, 0.045, 0, 0, TAU); c.stroke();
    c.strokeStyle = '#c8ced8'; c.lineWidth = 0.025; c.stroke();
    if (rdy) { glow(c, rdy, 14); rect(c, -0.05, -0.74, 0.05, -0.8, rdy); noGlow(c); }
  },
  // The flail's spiked ball, centred on its own body.
  flailHead(c, team, rdy) {
    const spikes = [];
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; const r = i % 2 ? 0.3 : 0.42; spikes.push([Math.cos(a) * r, Math.sin(a) * r]); }
    poly(c, spikes, '#5a626e');
    circle(c, 0, 0, 0.27, '#3a3f4a');
    if (rdy) glow(c, rdy, 16);
    circle(c, 0, 0, 0.1, rdy ?? team);
    noGlow(c);
    c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.ellipse(-0.1, 0.11, 0.07, 0.04, -0.6, 0, TAU); c.fill();
  },
  flail(c, team, rdy) {
    shaft(c, 0, 0.06, -0.78, 0.065);
    wrap(c, -0.07, 0.07, -0.02, -0.4, team, 0.09);
    rect(c, -0.08, -0.72, 0.08, -0.82, '#8d97a3');
    // chain links down to the ball
    for (let i = 0; i < 4; i++) {
      const y = -0.86 - i * 0.07;
      c.strokeStyle = O; c.lineWidth = 0.05; c.beginPath(); c.ellipse(0, y, i % 2 ? 0.025 : 0.04, 0.045, 0, 0, TAU); c.stroke();
      c.strokeStyle = '#c8ced8'; c.lineWidth = 0.025; c.stroke();
    }
    const spikes = [];
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; const r = i % 2 ? 0.3 : 0.42; spikes.push([Math.cos(a) * r, -1.35 + Math.sin(a) * r]); }
    poly(c, spikes, '#5a626e');
    circle(c, 0, -1.35, 0.27, '#3a3f4a');
    if (rdy) glow(c, rdy, 16);
    circle(c, 0, -1.35, 0.1, rdy ?? team);
    noGlow(c);
    c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.ellipse(-0.1, -1.24, 0.07, 0.04, -0.6, 0, TAU); c.fill();
  },
  // A reaper's scythe held backwards (v10.1): a dark, gently bent snath with bone grips and a
  // long black-steel crescent hooking back toward the wielder (−x), its edge glowing violet.
  scythe(c, team, rdy) {
    shape(c, () => { c.moveTo(0.05, 0.05); c.quadraticCurveTo(-0.08, -1.3, 0.0, -2.64); c.lineTo(-0.1, -2.64); c.quadraticCurveTo(-0.18, -1.3, -0.05, 0.05); }, '#2a2236', 0.04, [-0.18, 0.05]);
    wrap(c, -0.07, 0.06, -0.05, -0.32, team, 0.09);
    rect(c, -0.26, -1.08, -0.02, -1.16, '#e8e0cc'); // bone nib grip
    circle(c, -0.26, -1.12, 0.05, '#e8e0cc');
    // collar where the blade meets the snath, with a small skull
    rect(c, -0.14, -2.46, 0.06, -2.72, '#4a4058');
    circle(c, -0.04, -2.59, 0.075, '#e8e0cc');
    circle(c, -0.065, -2.6, 0.017, O); circle(c, -0.015, -2.6, 0.017, O);
    const lit = rdy ?? '#b06bff';
    glow(c, lit, rdy ? 22 : 12);
    shape(c, () => {
      c.moveTo(-0.08, -2.5); c.quadraticCurveTo(-0.85, -2.34, -1.62, -2.9); c.quadraticCurveTo(-0.98, -2.62, -0.1, -2.74);
    }, '#3a3446', 0.045, [-1.62, 0]);
    noGlow(c);
    // glowing cutting edge along the inside of the crescent
    line(c, [[-0.18, -2.52], [-0.9, -2.44], [-1.55, -2.86]], lighten(lit, 0.35), 0.045);
    edge(c, [[-0.25, -2.69], [-0.95, -2.6]], 0.02, 0.35);
  },
  spear(c, team, rdy) {
    shaft(c, 0, 0.5, -2.66, 0.05, WOOD);
    rect(c, -0.06, 0.52, 0.06, 0.44, '#8d97a3');
    for (const y of [-1.0, -2.4]) wrap(c, -0.06, 0.06, y, y - 0.18, team, 0.06);
    // socket, binding, leaf-shaped head with a mid-rib
    rect(c, -0.065, -2.6, 0.065, -2.72, '#8d97a3');
    poly(c, [[-0.065, -2.7], [0.065, -2.7], [0.14, -2.86], [0, -3.2], [-0.14, -2.86]], STEEL);
    if (rdy) glow(c, rdy, 14);
    line(c, [[0, -2.72], [0, -3.12]], rdy ?? '#9aa6b4', 0.03);
    noGlow(c);
    edge(c, [[-0.11, -2.86], [0, -3.15]], 0.02);
    // tassel
    c.strokeStyle = team; c.lineWidth = 0.03;
    for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(0, -2.62); c.quadraticCurveTo(0.12 + k * 0.03, -2.5, 0.16 + k * 0.04, -2.32); c.stroke(); }
  },
  trident(c, team, rdy) {
    shaft(c, 0, 0.1, -2.5, 0.05, '#2a6b8a');
    for (const y of [-0.1, -1.2]) wrap(c, -0.06, 0.06, y, y - 0.2, team, 0.06);
    const metal = rdy ?? GOLD;
    if (rdy) glow(c, rdy, 14);
    // crossbar and three barbed prongs
    shape(c, () => { c.moveTo(-0.3, -2.42); c.quadraticCurveTo(0, -2.56, 0.3, -2.42); c.lineTo(0.3, -2.52); c.quadraticCurveTo(0, -2.64, -0.3, -2.52); }, metal, 0.04, [-0.3, 0.3]);
    for (const x of [-0.27, 0, 0.27]) {
      const top = x === 0 ? -3.1 : -2.92;
      poly(c, [[x - 0.035, -2.5], [x + 0.035, -2.5], [x + 0.035, top + 0.12], [x + 0.09, top + 0.16], [x, top], [x - 0.09, top + 0.16], [x - 0.035, top + 0.12]], metal);
    }
    noGlow(c);
    rect(c, -0.07, -2.46, 0.07, -2.62, '#2a6b8a');
  },
  staff(c, team, rdy) {
    shaft(c, 0, 0.2, -2.0, 0.06, WOOD);
    // iron end caps that glow when ready, team wraps at both grips and the middle
    for (const [y0, y1] of [[0.22, 0.08], [-1.86, -2.02]]) {
      if (rdy) glow(c, rdy, 14);
      rect(c, -0.075, y0, 0.075, y1, rdy ?? '#8d97a3');
      noGlow(c);
    }
    for (const y of [-0.05, -0.8, -1.55]) wrap(c, -0.065, 0.065, y, y - 0.22, team, 0.07);
  },
  rapier(c, team, rdy) {
    circle(c, 0, 0.07, 0.065, '#c8ced8');
    wrap(c, -0.055, 0.055, 0.03, -0.3, team, 0.07);
    // swept hilt: knuckle bow and curled quillons
    c.strokeStyle = O; c.lineWidth = 0.07;
    const bow = () => { c.beginPath(); c.moveTo(0, -0.34); c.quadraticCurveTo(0.24, -0.15, 0.06, 0.08); c.moveTo(-0.22, -0.4); c.quadraticCurveTo(0, -0.3, 0.22, -0.4); c.moveTo(-0.22, -0.4); c.arc(-0.22, -0.46, 0.06, -Math.PI / 2, Math.PI); c.stroke(); };
    bow(); c.strokeStyle = GOLD; c.lineWidth = 0.035; bow();
    ellipse(c, 0, -0.37, 0.13, 0.04, '#c8ced8');
    // long thin blade
    poly(c, [[-0.035, -0.4], [0.035, -0.4], [0.02, -1.9], [0, -2.02], [-0.02, -1.9]], STEEL);
    if (rdy) { glow(c, rdy, 12); line(c, [[0, -0.5], [0, -1.8]], rdy, 0.025); noGlow(c); }
  },
  // Always a red blade (v10.1), so it reads apart from the Dual Saber's team-coloured ones.
  laserSword(c, team, rdy) {
    hilt(c, 0.04, -0.4, 0.065, team, rdy);
    beam(c, -0.42, -2.02, 0.07, '#ff2a2a');
  },
  saber(c, team, rdy) {
    hilt(c, 0.04, -0.28, 0.06, team, rdy);
    beam(c, -0.3, -1.62, 0.06, rdy ?? team);
  },
  saberstaff(c, team, rdy) {
    beam(c, 0.48, 1.6, 0.06, rdy ?? team);
    beam(c, -0.48, -1.62, 0.06, rdy ?? team);
    rect(c, -0.07, 0.48, 0.07, -0.48, '#5a606c');
    for (let y = 0.4; y > -0.42; y -= 0.09) rect(c, -0.075, y, 0.075, y - 0.035, '#2a2e38');
    rect(c, -0.05, 0.06, 0.05, -0.06, rdy ?? team);
  },
  lollipop(c, team, rdy) {
    rect(c, -0.035, 0.05, 0.035, -1.32, '#f8f4ea');
    line(c, [[-0.01, 0], [-0.01, -1.3]], 'rgba(0,0,0,0.12)', 0.015);
    // swirl candy: alternating team / white bands spiralling in, glossy shine, cellophane twist
    circle(c, 0, -1.75, 0.45, '#ffffff');
    c.save(); c.beginPath(); c.arc(0, -1.75, 0.43, 0, TAU); c.clip();
    c.strokeStyle = rdy ?? team; c.lineWidth = 0.11;
    c.beginPath();
    for (let a = 0; a < TAU * 3.2; a += 0.1) { const r = 0.42 - (a / (TAU * 3.2)) * 0.4; c.lineTo(Math.cos(a) * r, -1.75 + Math.sin(a) * r); }
    c.stroke(); c.restore();
    c.strokeStyle = O; c.lineWidth = 0.045; c.beginPath(); c.arc(0, -1.75, 0.45, 0, TAU); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(-0.17, -1.6, 0.1, 0.06, -0.6, 0, TAU); c.fill();
    poly(c, [[-0.05, -1.3], [0.05, -1.3], [0.16, -1.22], [-0.16, -1.22]], 'rgba(220,240,255,0.85)');
  },
  nunchuckStick(c, team, rdy) {
    // octagonal wooden stick with metal caps and a team grip wrap
    rect(c, -0.075, 0.4, 0.075, -0.4, WOOD2);
    c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(-0.06, 0.38, 0.03, -0.76);
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0.035, 0.38, 0.03, -0.76);
    rect(c, -0.08, 0.4, 0.08, 0.32, '#8d97a3');
    rect(c, -0.08, -0.32, 0.08, -0.4, '#8d97a3');
    wrap(c, -0.075, 0.075, 0.1, -0.2, rdy ?? team, 0.07);
  },
  nunchucks(c, team, rdy) {
    HD.nunchuckStick(c, team, rdy);
    c.save(); c.translate(0, -0.4);
    for (let i = 0; i < 3; i++) { const y = -0.05 - i * 0.07; c.strokeStyle = O; c.lineWidth = 0.05; c.beginPath(); c.ellipse(0, y, 0.03, 0.045, 0, 0, TAU); c.stroke(); c.strokeStyle = '#c8ced8'; c.lineWidth = 0.025; c.stroke(); }
    c.restore();
  },
  pickaxe(c, team, rdy) {
    // blocky (pixel) pickaxe: stepped wooden handle and a gem-coloured head
    const px = 0.12;
    const H = rdy ?? '#4ad8e8';
    for (let i = 0; i < 12; i++) rect(c, -px / 2, -i * px, px / 2, -(i + 1) * px, i % 3 === 0 ? WOOD : WOOD2);
    wrap(c, -px / 2, px / 2, -0.02, -0.34, team, 0.06);
    // head: a two-pixel-thick arch stepping down to the points (Minecraft style)
    const hp = 0.1, B = -1.5;
    if (rdy) glow(c, rdy, 14);
    for (let ix = -7; ix <= 7; ix++) {
      const top = 2 - Math.floor(Math.abs(ix) / 2);
      for (const iy of [top, top - 1]) {
        const x = ix * hp, y = B - iy * hp;
        rect(c, x - hp / 2, y, x + hp / 2, y - hp, iy === top && Math.abs(ix) < 6 ? lighten(H, 0.35) : H);
      }
    }
    noGlow(c);
    rect(c, -px / 2, -1.36, px / 2, -1.36 - 2 * px, '#7a8794');
  },
  shield(c, team, rdy) {
    // round star shield: bevelled metal rings, team centre, five-point star, rim rivets, shine
    circle(c, 0, -0.4, 0.56, '#c8202c');
    circle(c, 0, -0.4, 0.43, '#f4f4f4');
    circle(c, 0, -0.4, 0.31, rdy ?? '#c8202c');
    circle(c, 0, -0.4, 0.2, team);
    const st = [];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2; const r = i % 2 ? 0.075 : 0.18; st.push([Math.cos(a) * r, -0.4 - Math.sin(a) * r]); }
    poly(c, st, '#ffffff');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; rivet(c, Math.cos(a) * 0.5, -0.4 + Math.sin(a) * 0.5, 0.025); }
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.beginPath(); c.ellipse(-0.2, -0.2, 0.18, 0.08, -0.7, 0, TAU); c.fill();
  },
  yoyo(c, team, rdy) {
    // string to the hand, then two halves (team caps, white rims) with a glowing axle
    line(c, [[0, 0.02], [0, -0.1]], '#f4f4f4', 0.02);
    circle(c, 0, -0.35, 0.33, '#f4f4f4');
    circle(c, 0, -0.35, 0.26, team);
    c.fillStyle = darken(team, 0.25);
    c.beginPath(); c.arc(0, -0.35, 0.26, 0, Math.PI); c.fill();
    if (rdy) glow(c, rdy, 16);
    circle(c, 0, -0.35, 0.08, rdy ?? '#c8ced8');
    noGlow(c);
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(-0.12, -0.24, 0.07, 0.035, -0.6, 0, TAU); c.fill();
  },
  glove(c, team, rdy) {
    // padded boxing glove: cuff with laces, big fist, thumb, shine; glows red for Rocket Gloves
    const body = rdy === '#ff3b3b' ? '#ff3b3b' : team;
    rect(c, -0.19, 0.12, 0.19, -0.05, '#f4f4f4');
    line(c, [[-0.06, 0.1], [0.06, 0.0]], '#c8ced8', 0.025); line(c, [[0.06, 0.1], [-0.06, 0.0]], '#c8ced8', 0.025);
    shape(c, () => { c.moveTo(-0.2, -0.04); c.quadraticCurveTo(-0.34, -0.3, -0.18, -0.5); c.quadraticCurveTo(0, -0.6, 0.2, -0.48); c.quadraticCurveTo(0.33, -0.28, 0.2, -0.04); }, body, 0.045, [-0.34, 0.34]);
    ellipse(c, 0.21, -0.16, 0.08, 0.13, darken(body, 0.15), -0.3);
    line(c, [[-0.12, -0.42], [0.1, -0.44]], 'rgba(0,0,0,0.25)', 0.025);
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(-0.1, -0.36, 0.06, 0.1, 0.4, 0, TAU); c.fill();
    if (rdy) { glow(c, rdy); rect(c, -0.13, 0.12, 0.13, 0.17, rdy); noGlow(c); }
  },
  boot(c, team, rdy) {
    // high-top sneaker, side view: sole toward -y, toe toward +x
    shape(c, () => { c.moveTo(-0.17, 0.15); c.lineTo(0.11, 0.15); c.lineTo(0.13, -0.05); c.quadraticCurveTo(0.32, -0.08, 0.37, -0.2); c.lineTo(0.35, -0.26); c.lineTo(-0.21, -0.26); c.lineTo(-0.22, -0.04); }, team, 0.045, [-0.22, 0.37]);
    rect(c, -0.23, -0.22, 0.38, -0.32, rdy ?? '#f4f4f4');
    for (const x of [-0.14, -0.02, 0.1, 0.22]) line(c, [[x, -0.25], [x + 0.03, -0.3]], '#9aa3ad', 0.02);
    rect(c, -0.19, 0.15, 0.13, 0.06, '#ffffff');
    for (const y of [0.02, -0.06]) line(c, [[-0.03, y], [0.1, y - 0.05]], '#ffffff', 0.03);
    shape(c, () => { c.moveTo(0.16, -0.1); c.quadraticCurveTo(0.3, -0.12, 0.34, -0.2); c.lineTo(0.16, -0.2); }, '#f4f4f4', 0.03, [0.16, 0.34]);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(-0.1, -0.08, 0.04, 0.12, 0, 0, TAU); c.fill();
  },
  ironHand(c, team, rdy) {
    // armoured repulsor gauntlet: red plates, gold knuckles, glowing palm emitter
    rect(c, -0.2, 0.06, 0.2, -0.12, '#a8202a');
    rect(c, -0.2, -0.12, 0.2, -0.36, '#c8303a');
    for (const x of [-0.15, -0.05, 0.05, 0.15]) rect(c, x - 0.045, -0.36, x + 0.045, -0.48, GOLD);
    rect(c, -0.2, -0.02, 0.2, -0.06, GOLD);
    if (rdy) glow(c, rdy, 18); else glow(c, '#9ff3ff', 12);
    circle(c, 0, -0.22, 0.09, rdy ?? '#e8fbff');
    noGlow(c);
    circle(c, 0, -0.22, 0.04, '#ffffff');
    edge(c, [[-0.18, -0.14], [-0.18, -0.34]], 0.025, 0.5);
    rect(c, -0.06, 0.06, 0.06, 0.0, team);
  },
  circularSaw(c, team, rdy, t = 0) {
    shaft(c, 0, 0.06, -0.85, 0.055, '#5a606c');
    wrap(c, -0.065, 0.065, -0.02, -0.4, team, 0.08);
    // spinning toothed disc with cut-outs, a hub, and a guard over the top
    c.save(); c.translate(0, -1.2); c.rotate(t * 20);
    const teeth = [];
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; teeth.push([Math.cos(a) * 0.43, Math.sin(a) * 0.43], [Math.cos(a + 0.13) * 0.36, Math.sin(a + 0.13) * 0.36]); }
    poly(c, teeth, '#c8ced8');
    circle(c, 0, 0, 0.33, '#dfe5eb');
    c.fillStyle = 'rgba(90,100,115,0.5)';
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; c.beginPath(); c.arc(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.05, 0, TAU); c.fill(); }
    if (rdy) glow(c, rdy, 16);
    circle(c, 0, 0, 0.09, rdy ?? team);
    noGlow(c);
    c.restore();
    shape(c, () => { c.moveTo(-0.3, -0.86); c.quadraticCurveTo(-0.45, -1.0, -0.47, -1.2); c.lineTo(-0.38, -1.2); c.quadraticCurveTo(-0.36, -1.0, -0.25, -0.92); }, '#ffb02e', 0.035, [-0.47, -0.25]);
  },

  // ================================ Ranged ===============================
  armCannon(c, team, rdy) {
    // arm buster: armoured sleeve, team bands, barrel with a glowing muzzle
    rect(c, -0.22, 0.12, 0.22, -0.5, team);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(-0.18, 0.1, 0.06, -0.58);
    rect(c, -0.23, -0.08, 0.23, -0.16, darken(team, 0.3));
    rect(c, -0.23, -0.32, 0.23, -0.4, darken(team, 0.3));
    rect(c, -0.16, -0.5, 0.16, -0.78, '#8d97a3');
    rect(c, -0.18, -0.74, 0.18, -0.82, '#5a606c');
    if (rdy) glow(c, rdy, 18); else glow(c, '#9ff3ff', 10);
    ellipse(c, 0, -0.82, 0.12, 0.04, rdy ?? '#c8f8ff');
    noGlow(c);
  },
  bazooka(c, team, rdy) {
    // olive launcher tube with bands, flared muzzle, rear venturi, sight and grips
    rect(c, -0.17, 0.42, 0.17, -0.98, '#5c6b3a');
    c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(-0.13, 0.4, 0.05, -1.36);
    for (const y of [0.25, -0.35, -0.8]) rect(c, -0.18, y, 0.18, y - 0.07, '#3e4a26');
    poly(c, [[-0.17, -0.95], [0.17, -0.95], [0.22, -1.06], [-0.22, -1.06]], '#3e4a26');
    poly(c, [[-0.17, 0.42], [0.17, 0.42], [0.21, 0.5], [-0.21, 0.5]], '#3e4a26');
    rect(c, 0.17, -0.2, 0.3, -0.32, '#2a2e38');
    rect(c, -0.3, 0.05, -0.17, -0.06, team);
    rect(c, -0.32, -0.25, -0.17, -0.34, '#2a2e38');
    if (rdy) { glow(c, rdy, 16); ellipse(c, 0, -1.06, 0.14, 0.04, rdy); noGlow(c); }
    // warhead peeking out
    poly(c, [[-0.09, -1.06], [0.09, -1.06], [0, -1.24]], '#d8343a');
  },
  chakram(c, team, rdy, t = 0) {
    // bladed ring with eight points, a team grip bar across the middle
    c.save(); c.translate(0, -0.25); c.rotate(t * 2);
    const pts = [];
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; const r = i % 2 ? 0.27 : 0.36; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    poly(c, pts, '#c8ced8');
    circle(c, 0, 0, 0.22, rdy ?? '#8d97a3');
    circle(c, 0, 0, 0.15, '#2a2e38');
    c.restore();
    rect(c, -0.16, -0.21, 0.16, -0.29, team);
  },
  boomerang(c, team, rdy) {
    // wooden V with painted team bands and dots
    shape(c, () => { c.moveTo(-0.47, -0.2); c.quadraticCurveTo(-0.2, -0.3, 0, -0.44); c.quadraticCurveTo(0.2, -0.3, 0.47, -0.2); c.lineTo(0.42, -0.12); c.quadraticCurveTo(0.2, -0.2, 0, -0.32); c.quadraticCurveTo(-0.2, -0.2, -0.42, -0.12); }, '#c88a3a', 0.045, [-0.47, 0.47]);
    for (const s of [-1, 1]) {
      line(c, [[s * 0.18, -0.24], [s * 0.24, -0.34]], rdy ?? team, 0.045);
      line(c, [[s * 0.32, -0.18], [s * 0.37, -0.27]], rdy ?? team, 0.045);
    }
    circle(c, 0, -0.38, 0.035, '#ffffff');
  },
  bow(c, team, rdy) {
    // recurve bow: laminated limbs with tips that curl forward, team grip, taut string
    const limb = () => { c.moveTo(0.02, 0.82); c.quadraticCurveTo(0.12, 0.7, 0.1, 0.55); c.quadraticCurveTo(0.42, 0.15, 0.16, 0.05); c.lineTo(0.16, -0.05); c.quadraticCurveTo(0.42, -0.15, 0.1, -0.5); c.quadraticCurveTo(0.12, -0.65, 0.02, -0.62); c.quadraticCurveTo(0.08, -0.55, 0.0, -0.5); c.quadraticCurveTo(0.3, -0.15, 0.06, -0.05); c.lineTo(0.06, 0.05); c.quadraticCurveTo(0.3, 0.15, 0.0, 0.55); c.quadraticCurveTo(0.08, 0.7, 0.02, 0.82); };
    shape(c, limb, WOOD2, 0.04, [0, 0.42]);
    line(c, [[0.02, 0.8], [0.02, -0.6]], rdy ?? '#f4f4f4', 0.022);
    wrap(c, 0.04, 0.2, 0.1, -0.1, team, 0.06);
    if (rdy) { glow(c, rdy, 12); line(c, [[0.02, 0.8], [0.02, -0.6]], rdy, 0.03); noGlow(c); }
  },
  cards(c, team, rdy) {
    // a fanned hand: three white cards with suits, the back card in team colour
    const card = (dx, a, face, suit) => {
      c.save(); c.translate(dx, -0.2); c.rotate(a);
      rect(c, -0.14, 0.2, 0.14, -0.2, face ? '#ffffff' : team);
      if (face) {
        c.fillStyle = suit === 'h' || suit === 'd' ? '#d8343a' : '#1a1a22';
        c.beginPath();
        if (suit === 'h') { c.arc(-0.04, -0.02, 0.045, Math.PI, 0); c.arc(0.04, -0.02, 0.045, Math.PI, 0); c.lineTo(0, 0.09); }
        else if (suit === 's') { c.moveTo(0, -0.1); c.quadraticCurveTo(0.12, 0.02, 0, 0.06); c.quadraticCurveTo(-0.12, 0.02, 0, -0.1); }
        else { c.moveTo(0, -0.1); c.lineTo(0.07, 0); c.lineTo(0, 0.1); c.lineTo(-0.07, 0); }
        c.fill();
      } else { c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 0.02; c.strokeRect(-0.1, 0.16, 0.2, -0.32); }
      c.restore();
    };
    card(-0.1, -0.3, false); card(0, 0, true, 's'); card(0.1, 0.3, true, rdy ? 'd' : 'h');
    if (rdy) { glow(c, rdy, 14); circle(c, 0.12, -0.46, 0.04, rdy); noGlow(c); }
  },
  crossbow(c, team, rdy) {
    // stock along y, bowed steel prod across x, string drawn back, bolt loaded
    rect(c, -0.07, 0.32, 0.07, -0.55, WOOD2);
    rect(c, -0.09, 0.3, 0.09, 0.08, team);
    shape(c, () => { c.moveTo(-0.38, -0.3); c.quadraticCurveTo(0, -0.58, 0.38, -0.3); c.lineTo(0.38, -0.24); c.quadraticCurveTo(0, -0.5, -0.38, -0.24); }, '#8d97a3', 0.04, [-0.38, 0.38]);
    line(c, [[-0.37, -0.28], [0, -0.12], [0.37, -0.28]], '#f4f4f4', 0.02);
    line(c, [[0, -0.1], [0, -0.66]], '#8a5a34', 0.04);
    poly(c, [[-0.04, -0.62], [0.04, -0.62], [0, -0.74]], rdy ?? '#c8ced8');
    rect(c, -0.03, 0.02, 0.03, 0.12, '#2a2e38');
    if (rdy) { glow(c, rdy, 14); circle(c, 0, -0.74, 0.03, rdy); noGlow(c); }
  },
  flashlight(c, team, rdy) {
    // knurled metal torch with a flared head and a glowing lens
    rect(c, -0.1, 0.12, 0.1, -0.42, '#3a3f4a');
    for (let y = 0.06; y > -0.38; y -= 0.06) line(c, [[-0.1, y], [0.1, y - 0.03]], 'rgba(255,255,255,0.18)', 0.015);
    rect(c, -0.11, -0.1, 0.11, -0.16, team);
    poly(c, [[-0.1, -0.42], [0.1, -0.42], [0.16, -0.66], [-0.16, -0.66]], '#5a606c');
    rect(c, -0.17, -0.64, 0.17, -0.7, '#c8ced8');
    glow(c, rdy ?? '#fff7a0', 20);
    ellipse(c, 0, -0.7, 0.14, 0.035, rdy ?? '#fffbe0');
    noGlow(c);
    rect(c, 0.1, -0.2, 0.14, -0.28, '#d8343a');
  },
  kunai(c, team, rdy) {
    // ring pommel, cord-wrapped handle, diamond blade with a ridge
    c.strokeStyle = O; c.lineWidth = 0.06; c.beginPath(); c.arc(0, 0.06, 0.07, 0, TAU); c.stroke();
    c.strokeStyle = '#9aa3ad'; c.lineWidth = 0.03; c.stroke();
    wrap(c, -0.045, 0.045, -0.01, -0.3, team, 0.06);
    poly(c, [[-0.05, -0.3], [0.05, -0.3], [0.12, -0.5], [0, -0.82], [-0.12, -0.5]], '#5a606c');
    line(c, [[0, -0.32], [0, -0.78]], rdy ?? '#c8ced8', 0.025);
    edge(c, [[-0.1, -0.5], [0, -0.78]], 0.02, 0.6);
    if (rdy) { glow(c, rdy, 14); circle(c, 0, -0.5, 0.035, rdy); noGlow(c); }
  },
  plasmaGun(c, team, rdy) {
    // sci-fi pistol: white shell, team panels, glowing plasma coil along the barrel
    shape(c, () => { c.moveTo(-0.08, 0.2); c.lineTo(-0.12, 0.02); c.lineTo(-0.4, 0.08); c.lineTo(-0.42, 0.22); c.lineTo(-0.1, 0.26); }, '#e8ecf2', 0.045, [-0.42, -0.08]);
    rect(c, -0.12, 0.2, 0.14, -0.5, '#e8ecf2');
    rect(c, -0.12, 0.14, -0.04, -0.4, team);
    glow(c, rdy ?? '#5cf2ff', 16);
    for (let y = -0.05; y > -0.45; y -= 0.08) ellipse(c, 0.07, y, 0.06, 0.025, rdy ?? '#9ff8ff');
    noGlow(c);
    rect(c, -0.06, -0.5, 0.12, -0.58, '#5a606c');
  },
  shuriken(c, team, rdy, t = 0) {
    // four-pointed throwing star with a hollow centre and a team inlay
    c.save(); c.translate(0, -0.25); c.rotate(t * 3);
    const pts = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const r = i % 2 ? 0.09 : 0.3; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    poly(c, pts, '#c8ced8');
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; line(c, [[Math.cos(a) * 0.08, Math.sin(a) * 0.08], [Math.cos(a) * 0.26, Math.sin(a) * 0.26]], 'rgba(255,255,255,0.7)', 0.02); }
    circle(c, 0, 0, 0.07, rdy ?? team);
    circle(c, 0, 0, 0.03, '#1a1a22');
    c.restore();
  },
  slingshot(c, team, rdy) {
    // forked branch, rubber bands to a leather pouch holding a stone
    shape(c, () => { c.moveTo(-0.05, 0.1); c.lineTo(-0.05, -0.2); c.quadraticCurveTo(-0.28, -0.3, -0.28, -0.62); c.lineTo(-0.18, -0.62); c.quadraticCurveTo(-0.18, -0.36, 0, -0.3); c.quadraticCurveTo(0.18, -0.36, 0.18, -0.62); c.lineTo(0.28, -0.62); c.quadraticCurveTo(0.28, -0.3, 0.05, -0.2); c.lineTo(0.05, 0.1); }, WOOD2, 0.045, [-0.28, 0.28]);
    wrap(c, -0.055, 0.055, 0.08, -0.15, team, 0.06);
    line(c, [[-0.23, -0.6], [-0.05, -0.42], [0.05, -0.42], [0.23, -0.6]], rdy ?? '#d8a060', 0.03);
    ellipse(c, 0, -0.42, 0.08, 0.04, '#7a4a2a');
    circle(c, 0, -0.42, 0.045, '#8a8f99');
  },
  sniper(c, team, rdy) {
    // long rifle along y: stock, receiver, scope with lenses, long barrel, muzzle brake, bipod
    shape(c, () => { c.moveTo(-0.08, 0.28); c.lineTo(0.08, 0.28); c.lineTo(0.06, 0.0); c.lineTo(-0.1, 0.0); }, team, 0.04, [-0.1, 0.08]);
    rect(c, -0.07, 0.0, 0.07, -0.42, '#2a2e38');
    rect(c, 0.07, -0.08, 0.14, -0.18, '#15171c');
    rect(c, -0.04, -0.42, 0.04, -1.3, '#3a3f4a');
    rect(c, -0.06, -1.24, 0.06, -1.36, '#2a2e38');
    // scope
    rect(c, -0.2, -0.05, -0.08, -0.45, '#15171c');
    glow(c, rdy ?? '#5cc8ff', rdy ? 14 : 6);
    ellipse(c, -0.14, -0.46, 0.05, 0.02, rdy ?? '#7fd8ff');
    noGlow(c);
    line(c, [[0.04, -0.85], [0.18, -0.95]], '#2a2e38', 0.025); line(c, [[0.04, -0.85], [0.16, -0.75]], '#2a2e38', 0.025);
  },
  thunderbolt(c, team, rdy) {
    // Zeus's bolt: a jagged gold bolt crackling with light, held by a wrapped grip
    wrap(c, -0.06, 0.06, 0.1, -0.2, team, 0.06);
    glow(c, rdy ?? '#ffe23c', 18);
    poly(c, [[-0.06, -0.2], [0.12, -0.2], [0.02, -0.42], [0.18, -0.42], [-0.12, -0.92], [-0.02, -0.56], [-0.16, -0.56]], rdy ? lighten(rdy, 0.3) : '#ffe23c');
    noGlow(c);
    line(c, [[0.06, -0.24], [-0.02, -0.42], [0.1, -0.44], [-0.06, -0.76]], 'rgba(255,255,255,0.85)', 0.025);
  },

  // =============================== Special ===============================
  anchor(c, team, rdy) {
    // ring, stock bar, shank and curved arms ending in flukes; rope wound round the shank
    c.strokeStyle = O; c.lineWidth = 0.08; c.beginPath(); c.arc(0, 0.08, 0.1, 0, TAU); c.stroke();
    c.strokeStyle = '#5a606c'; c.lineWidth = 0.045; c.stroke();
    rect(c, -0.06, 0.0, 0.06, -1.42, '#5a606c');
    rect(c, -0.3, -0.18, 0.3, -0.26, '#5a606c');
    wrap(c, -0.07, 0.07, -0.3, -0.6, team, 0.07);
    shape(c, () => { c.moveTo(-0.45, -1.0); c.quadraticCurveTo(-0.45, -1.5, 0, -1.5); c.quadraticCurveTo(0.45, -1.5, 0.45, -1.0); c.lineTo(0.37, -1.02); c.quadraticCurveTo(0.35, -1.4, 0, -1.4); c.quadraticCurveTo(-0.35, -1.4, -0.37, -1.02); }, '#6a727e', 0.045, [-0.45, 0.45]);
    for (const s of [-1, 1]) poly(c, [[s * 0.41, -0.92], [s * 0.53, -1.08], [s * 0.33, -1.06]], rdy ?? '#8d97a3');
    if (rdy) { glow(c, rdy, 14); circle(c, 0, -1.48, 0.06, rdy); noGlow(c); }
  },
  atom(c, team, rdy, t = 0) {
    // glowing nucleus with three tilted electron orbits; electrons race around them
    const cy = -0.4;
    glow(c, rdy ?? team, 16);
    circle(c, 0, cy, 0.12, lighten(rdy ?? team, 0.2));
    noGlow(c);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI;
      c.save(); c.translate(0, cy); c.rotate(a);
      c.strokeStyle = O; c.lineWidth = 0.05; c.beginPath(); c.ellipse(0, 0, 0.38, 0.13, 0, 0, TAU); c.stroke();
      c.strokeStyle = '#8fe8ff'; c.lineWidth = 0.025; c.stroke();
      const e = t * 4 + k * 2;
      circle(c, Math.cos(e) * 0.38, Math.sin(e) * 0.13, 0.04, '#ffffff');
      c.restore();
    }
  },
  grapple(c, team, rdy) {
    // grappling gun: body, grip, coiled rope drum and a three-pronged hook in the muzzle
    rect(c, -0.16, 0.18, 0.16, -0.36, '#3a3f4a');
    rect(c, -0.12, 0.12, 0.12, -0.08, team);
    circle(c, 0.2, -0.05, 0.1, '#8a6a4a');
    c.strokeStyle = '#5a4630'; c.lineWidth = 0.015; for (const r of [0.04, 0.07]) { c.beginPath(); c.arc(0.2, -0.05, r, 0, TAU); c.stroke(); }
    rect(c, -0.06, 0.18, 0.06, 0.32, '#2a2e38');
    const hook = rdy ?? '#c8ced8';
    poly(c, [[-0.03, -0.36], [0.03, -0.36], [0.03, -0.55], [-0.03, -0.55]], hook);
    for (const s of [-1, 0, 1]) { c.strokeStyle = O; c.lineWidth = 0.06; c.beginPath(); c.moveTo(0, -0.52); c.quadraticCurveTo(s * 0.18, -0.62, s * 0.14, -0.48 + (s ? 0 : -0.16)); c.stroke(); c.strokeStyle = hook; c.lineWidth = 0.035; c.stroke(); }
  },
  gauntlet(c, team, rdy) {
    // golden gauntlet with segmented fingers and a row of glowing gems; the centre gem is yours
    rect(c, -0.2, 0.06, 0.2, -0.32, GOLD);
    c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(-0.17, 0.04, 0.05, -0.34);
    for (const x of [-0.15, -0.05, 0.05, 0.15]) { rect(c, x - 0.045, -0.32, x + 0.045, -0.42, '#d89a24'); rect(c, x - 0.04, -0.42, x + 0.04, -0.5, GOLD); }
    const gems = ['#b06bff', '#3c8cff', rdy ?? team, '#ff3c3c', '#3cff6a'];
    gems.forEach((g, i) => gem(c, -0.15 + i * 0.075, -0.19, 0.055, g, i === 2 && !!rdy));
    rect(c, -0.21, 0.06, 0.21, 0.0, '#d89a24');
  },
  hoverboard(c, team, rdy) {
    // sleek deck with a team racing stripe, grip tape, and glowing hover pads underneath
    shape(c, () => { c.moveTo(-0.55, -0.15); c.lineTo(0.5, -0.15); c.quadraticCurveTo(0.64, -0.25, 0.5, -0.35); c.lineTo(-0.55, -0.35); c.quadraticCurveTo(-0.64, -0.25, -0.55, -0.15); }, '#3a3d43', 0.045, [-0.64, 0.64]);
    rect(c, -0.48, -0.17, 0.46, -0.21, '#1a1c20');
    rect(c, -0.45, -0.23, 0.45, -0.28, team);
    glow(c, rdy ?? '#3cd8ff', 16);
    for (const x of [-0.35, 0.35]) ellipse(c, x, -0.37, 0.1, 0.035, lighten(rdy ?? '#3cd8ff', 0.3));
    noGlow(c);
  },
  lantern(c, team, rdy) {
    // iron lantern: bail handle, cap, glass panes around a flame, base
    c.strokeStyle = O; c.lineWidth = 0.05; c.beginPath(); c.arc(0, 0.02, 0.12, Math.PI, 0); c.stroke();
    c.strokeStyle = '#5a606c'; c.lineWidth = 0.025; c.stroke();
    poly(c, [[-0.12, -0.04], [0.12, -0.04], [0.22, -0.14], [-0.22, -0.14]], '#3a3d43');
    glow(c, rdy ?? '#ffcf5a', 20);
    rect(c, -0.18, -0.14, 0.18, -0.6, lighten(rdy ?? '#ffcf5a', 0.45));
    noGlow(c);
    ellipse(c, 0, -0.42, 0.06, 0.12, rdy ?? '#ff9a2a');
    ellipse(c, 0, -0.44, 0.03, 0.07, '#fff6c8');
    for (const x of [-0.18, 0, 0.18]) line(c, [[x, -0.14], [x, -0.6]], '#3a3d43', 0.035);
    rect(c, -0.23, -0.6, 0.23, -0.7, team);
  },
  wheel(c, team, rdy, t = 0) {
    // tyre with tread, team rim, spokes and hub, turning
    c.save(); c.translate(0, -0.15); c.rotate(t * 8);
    circle(c, 0, 0, 0.31, '#22252c');
    c.strokeStyle = '#3a3f4a'; c.lineWidth = 0.04;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; c.beginPath(); c.moveTo(Math.cos(a) * 0.26, Math.sin(a) * 0.26); c.lineTo(Math.cos(a) * 0.31, Math.sin(a) * 0.31); c.stroke(); }
    circle(c, 0, 0, 0.19, team);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; line(c, [[0, 0], [Math.cos(a) * 0.17, Math.sin(a) * 0.17]], '#c8ced8', 0.035); }
    circle(c, 0, 0, 0.06, '#c8ced8');
    c.restore();
    if (rdy) { glow(c, rdy, 14); c.strokeStyle = rdy; c.lineWidth = 0.05; c.beginPath(); c.arc(0, -0.15, 0.36, 0, TAU); c.stroke(); noGlow(c); }
  },
  magnet(c, team, rdy) {
    // horseshoe magnet: red body with shine, silver poles, a team grip band and field lines
    shape(c, () => { c.moveTo(-0.33, -0.62); c.lineTo(-0.33, -0.2); c.arc(0, -0.2, 0.33, Math.PI, 0, true); c.lineTo(0.33, -0.62); c.lineTo(0.14, -0.62); c.lineTo(0.14, -0.2); c.arc(0, -0.2, 0.14, 0, Math.PI, false); c.lineTo(-0.14, -0.62); }, '#d8343a', 0.045, [-0.33, 0.33]);
    for (const s of [-1, 1]) rect(c, s * 0.33, -0.48, s * 0.14, -0.64, rdy ?? '#e8ecf2');
    rect(c, -0.2, 0.1, 0.2, 0.02, team);
    if (rdy) {
      glow(c, rdy, 10); c.strokeStyle = rdy; c.lineWidth = 0.025;
      for (const r of [0.12, 0.2]) { c.beginPath(); c.arc(0, -0.66, r, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
      noGlow(c);
    }
  },
  paintBrush(c, team, rdy) {
    // lacquered handle, crimped ferrule, bristles loaded with paint (dripping)
    shape(c, () => { c.moveTo(-0.04, 0.05); c.lineTo(0.04, 0.05); c.lineTo(0.06, -1.45); c.lineTo(-0.06, -1.45); }, '#d8343a', 0.04, [-0.06, 0.06]);
    c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(-0.03, 0.0, 0.02, -1.4);
    rect(c, -0.09, -1.42, 0.09, -1.6, '#c8ced8');
    line(c, [[-0.09, -1.48], [0.09, -1.5]], '#8d97a3', 0.02);
    const paint = rdy ?? team;
    shape(c, () => { c.moveTo(-0.15, -1.6); c.lineTo(0.15, -1.6); c.quadraticCurveTo(0.17, -1.85, 0.0, -2.02); c.quadraticCurveTo(-0.17, -1.85, -0.15, -1.6); }, '#e8d8b0', 0.04, [-0.17, 0.17]);
    shape(c, () => { c.moveTo(-0.15, -1.72); c.lineTo(0.15, -1.72); c.quadraticCurveTo(0.17, -1.85, 0.0, -2.02); c.quadraticCurveTo(-0.17, -1.85, -0.15, -1.72); }, paint, 0.04, [-0.17, 0.17]);
    ellipse(c, 0.08, -1.7, 0.03, 0.06, paint);
  },
  portalGun(c, team, rdy) {
    // white device with a team band, a glowing fluid chamber on top and a pronged emitter
    shape(c, () => { c.moveTo(-0.16, 0.16); c.lineTo(0.16, 0.16); c.lineTo(0.18, -0.4); c.lineTo(-0.18, -0.4); }, '#eef2f6', 0.045, [-0.18, 0.18]);
    rect(c, -0.19, -0.02, 0.19, -0.1, team);
    glow(c, rdy ?? '#3cff6a', 16);
    shape(c, () => { c.moveTo(-0.1, 0.14); c.lineTo(0.1, 0.14); c.lineTo(0.1, 0.34); c.quadraticCurveTo(0, 0.42, -0.1, 0.34); }, rdy ? lighten(rdy, 0.2) : '#7aff8a', 0.04, [-0.1, 0.1]);
    noGlow(c);
    rect(c, -0.12, -0.4, 0.12, -0.5, '#5a606c');
    for (const x of [-0.09, 0.09]) poly(c, [[x - 0.03, -0.5], [x + 0.03, -0.5], [x, -0.62]], '#c8ced8');
    glow(c, rdy ?? '#3cff6a', 12); circle(c, 0, -0.52, 0.04, rdy ?? '#7aff8a'); noGlow(c);
  },
  scepter(c, team, rdy) {
    // gilded rod with rings, a crown-like setting and a big glowing orb
    rect(c, -0.05, 0.05, 0.05, -1.72, GOLD);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(-0.035, 0.0, 0.02, -1.7);
    for (const y of [-0.1, -0.7, -1.3]) rect(c, -0.075, y, 0.075, y - 0.07, '#d89a24');
    wrap(c, -0.055, 0.055, -0.2, -0.5, team, 0.07);
    poly(c, [[-0.18, -1.72], [0.18, -1.72], [0.26, -1.86], [0.12, -1.8], [0, -1.92], [-0.12, -1.8], [-0.26, -1.86]], GOLD);
    const orb = rdy ?? team;
    glow(c, orb, 22);
    circle(c, 0, -2.0, 0.2, lighten(orb, 0.25));
    noGlow(c);
    c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(-0.07, -1.93, 0.06, 0.035, -0.6, 0, TAU); c.fill();
    poly(c, [[-0.03, -2.18], [0.03, -2.18], [0, -2.3]], GOLD);
  },
  shovel(c, team, rdy) {
    // D-grip, wooden shaft, steel socket and a pointed spade blade with a footrest lip
    c.strokeStyle = O; c.lineWidth = 0.07; c.beginPath(); c.moveTo(-0.12, 0.05); c.lineTo(-0.12, 0.2); c.lineTo(0.12, 0.2); c.lineTo(0.12, 0.05); c.stroke();
    c.strokeStyle = team; c.lineWidth = 0.04; c.stroke();
    shaft(c, 0, 0.06, -1.52, 0.05);
    rect(c, -0.06, -1.38, 0.06, -1.56, '#6a727e');
    shape(c, () => { c.moveTo(-0.34, -1.54); c.lineTo(0.34, -1.54); c.lineTo(0.32, -2.2); c.quadraticCurveTo(0.2, -2.46, 0, -2.58); c.quadraticCurveTo(-0.2, -2.46, -0.32, -2.2); }, '#9aa3ad', 0.045, [-0.34, 0.34]);
    rect(c, -0.36, -1.52, 0.36, -1.6, '#6a727e');
    line(c, [[0, -1.62], [0, -2.4]], 'rgba(255,255,255,0.4)', 0.03);
    if (rdy) { glow(c, rdy, 16); line(c, [[-0.3, -2.22], [-0.18, -2.42], [0, -2.54], [0.18, -2.42], [0.3, -2.22]], rdy, 0.045); noGlow(c); }
  },
  snowflake(c, team, rdy, t = 0) {
    // crystalline flake: six branched arms in a frosty gradient, a team core, slowly turning
    c.save(); c.translate(0, -0.35); c.rotate(t * 0.6);
    const ice = rdy ?? '#bff4ff';
    if (rdy) glow(c, rdy, 14);
    for (let i = 0; i < 6; i++) {
      c.save(); c.rotate((i / 6) * TAU);
      for (const [col, w] of [[O, 0.09], [ice, 0.05]]) {
        c.strokeStyle = col; c.lineWidth = w; c.beginPath();
        c.moveTo(0, 0); c.lineTo(0.34, 0);
        c.moveTo(0.14, 0); c.lineTo(0.22, 0.08); c.moveTo(0.14, 0); c.lineTo(0.22, -0.08);
        c.moveTo(0.24, 0); c.lineTo(0.3, 0.06); c.moveTo(0.24, 0); c.lineTo(0.3, -0.06);
        c.stroke();
      }
      c.restore();
    }
    noGlow(c);
    poly(c, Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU) * 0.09, Math.sin((i / 6) * TAU) * 0.09]), team);
    c.restore();
  },
  spring(c, team, rdy) {
    // a steel coil with front / back turns shaded differently, team end plates
    rect(c, -0.3, 0.02, 0.3, -0.06, team);
    rect(c, -0.3, -0.56, 0.3, -0.64, rdy ?? team);
    for (let i = 0; i < 6; i++) {
      const y = -0.08 - i * 0.08;
      c.strokeStyle = O; c.lineWidth = 0.075; c.beginPath(); c.ellipse(0, y - 0.04, 0.26, 0.05, 0, Math.PI, TAU); c.stroke();
      c.strokeStyle = '#7a8794'; c.lineWidth = 0.04; c.stroke();
      c.strokeStyle = O; c.lineWidth = 0.075; c.beginPath(); c.ellipse(0, y - 0.04, 0.26, 0.05, 0, 0, Math.PI); c.stroke();
      c.strokeStyle = '#d8dee6'; c.lineWidth = 0.04; c.stroke();
    }
  },
  umbrella(c, team, rdy) {
    // J-hook handle, thin shaft, and an open canopy of alternating team / white panels
    c.strokeStyle = O; c.lineWidth = 0.08; c.beginPath(); c.moveTo(0, -0.1); c.lineTo(0, 0.1); c.arc(0.1, 0.1, 0.1, Math.PI, 0, true); c.stroke();
    c.strokeStyle = '#7a4524'; c.lineWidth = 0.045; c.stroke();
    rect(c, -0.025, -0.1, 0.025, -1.85, '#5a606c');
    const panels = 6;
    for (let i = 0; i < panels; i++) {
      const x0 = -0.56 + (i * 1.12) / panels, x1 = x0 + 1.12 / panels;
      shape(c, () => { c.moveTo(x0, -1.72 + Math.abs(x0) * 0.05); c.quadraticCurveTo((x0 + x1) / 2, -1.8, x1, -1.72 + Math.abs(x1) * 0.05); c.lineTo(0, -2.02); }, i % 2 ? '#f4f4f4' : rdy ?? team, 0.035, [x0, x1]);
    }
    poly(c, [[-0.025, -2.0], [0.025, -2.0], [0, -2.12]], '#5a606c');
  },
  wrench(c, team, rdy) {
    // forged handle with a team grip and an open jaw with an adjuster worm
    rect(c, -0.065, 0.06, 0.065, -1.38, '#8d97a3');
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(-0.045, 0.04, 0.02, -1.4);
    wrap(c, -0.07, 0.07, 0.02, -0.5, team, 0.08);
    // open-end head: a round jaw with a slot facing out along the handle
    const g = Math.asin(0.1 / 0.26);
    shape(c, () => { c.moveTo(0.1, -1.5); c.lineTo(0.1, -1.56 - 0.24); c.arc(0, -1.56, 0.26, -Math.PI / 2 + g, Math.PI * 1.5 - g); c.lineTo(-0.1, -1.5); }, '#9aa3ad', 0.045, [-0.26, 0.26]);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(0, -1.56, 0.2, Math.PI * 0.75, Math.PI * 1.25); c.lineTo(0, -1.56); c.fill();
    if (rdy) { glow(c, rdy, 14); circle(c, 0, -1.42, 0.04, rdy); noGlow(c); }
  },

  // ---- Bloodlust v35 ----
  // Blood Magic (design-reference/blood_magic.jpg): no object, just blood magic gathered at the
  // hand: a dark crimson glow, droplets orbiting in streaks and drips falling away. Animated (t),
  // so it is redrawn every frame; the core takes the ready ability's colour.
  bloodMagic(c, team, rdy, t = 0) {
    c.save();
    c.scale(2, 2); // (v35.1: twice the size)
    const cy = -0.16;
    const dot = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
    const g = c.createRadialGradient(0, cy, 0.02, 0, cy, 0.38);
    g.addColorStop(0, 'rgba(255,90,100,0.85)');
    g.addColorStop(0.45, 'rgba(200,16,46,0.5)');
    g.addColorStop(1, 'rgba(120,0,20,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, cy, 0.38, 0, TAU); c.fill();
    // blood streaks swirling round the hand
    c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = t * (3 + (i % 3)) + (i * TAU) / 6, r = 0.14 + (i % 3) * 0.06;
      const pt = (da) => [Math.cos(a - da) * r, cy + Math.sin(a - da) * r * 0.8];
      c.strokeStyle = i % 2 ? 'rgba(224,20,47,0.9)' : 'rgba(138,10,30,0.9)'; c.lineWidth = 0.03 + (i % 2) * 0.015;
      c.beginPath(); const [x0, y0] = pt(0.9); c.moveTo(x0, y0);
      for (let k = 1; k <= 6; k++) { const [x, y] = pt(0.9 - k * 0.15); c.lineTo(x, y); }
      c.stroke();
      const [hx, hy] = pt(0);
      dot(hx, hy, 0.032, '#ff3a4f');
    }
    // drips falling from the hand (the weapon frame points up the arm, so they fall toward +y)
    for (let i = 0; i < 4; i++) {
      const k = (t * 0.9 + i / 4) % 1;
      c.globalAlpha = 1 - k;
      c.fillStyle = '#b0102a';
      c.beginPath(); c.ellipse(Math.sin(i * 2.3) * 0.16, cy + 0.12 + k * 0.42, 0.024, 0.04, 0, 0, TAU); c.fill();
      c.globalAlpha = 1;
    }
    glow(c, rdy ?? '#ff1a3a', 16);
    dot(0, cy, 0.075, rdy ?? '#ff4f6a');
    noGlow(c);
    dot(-0.02, cy + 0.02, 0.03, 'rgba(255,230,230,0.8)');
    c.restore();
  },

  // Crimson Staff (design-reference/Crimson_Staff.webp): a black, gently twisting shaft with
  // leather binding under the head, a cluster of dark red roses, and a glossy red crescent horn
  // wound with black ribbon. The hearts of the roses light up in the ready ability's colour.
  crimsonStaff(c, team, rdy) {
    const black = '#22222a';
    // twisting shaft
    shape(c, () => {
      c.moveTo(-0.05, 0.3);
      c.bezierCurveTo(-0.1, -0.3, 0.06, -0.7, -0.02, -1.0);
      c.bezierCurveTo(-0.09, -1.2, 0.0, -1.35, -0.05, -1.5);
      c.lineTo(0.05, -1.5);
      c.bezierCurveTo(0.1, -1.35, 0.01, -1.2, 0.08, -1.0);
      c.bezierCurveTo(0.16, -0.7, 0.0, -0.3, 0.05, 0.3);
    }, black, 0.04, [-0.1, 0.16]);
    wrap(c, -0.065, 0.065, 0.12, -0.12, team, 0.08); // team-coloured grip
    // leather binding under the head
    rect(c, -0.075, -1.3, 0.085, -1.55, '#2e2a2c');
    c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 0.015;
    for (let y = -1.33; y > -1.55; y -= 0.05) { c.beginPath(); c.moveTo(-0.07, y); c.lineTo(0.08, y - 0.025); c.stroke(); }
    // crescent horn: from behind the roses, curving up and over to the right
    const horn = '#e8261e';
    shape(c, () => {
      c.moveTo(-0.16, -1.62);
      c.bezierCurveTo(-0.34, -1.95, -0.2, -2.38, 0.38, -2.42);
      c.bezierCurveTo(0.0, -2.28, -0.1, -2.0, 0.04, -1.66);
    }, horn, 0.04, [-0.3, 0.38]);
    c.strokeStyle = O; c.lineWidth = 0.035;
    for (const [x, y] of [[-0.24, -1.78], [-0.24, -1.94], [-0.19, -2.1], [-0.08, -2.24], [0.08, -2.33]]) {
      c.beginPath(); c.moveTo(x - 0.06, y + 0.05); c.lineTo(x + 0.1, y - 0.06); c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(-0.17, -1.95, 0.02, 0.12, 0.1, 0, TAU); c.fill();
    // the small back horn on the right
    shape(c, () => { c.moveTo(0.18, -1.6); c.quadraticCurveTo(0.34, -1.72, 0.36, -1.9); c.quadraticCurveTo(0.28, -1.74, 0.12, -1.66); }, horn, 0.035, [0.12, 0.36]);
    // leaves and buds
    for (const [x, y, a] of [[-0.28, -1.58, -0.6], [0.3, -1.52, 0.5], [0.05, -1.82, 0.1]]) ellipse(c, x, y, 0.07, 0.14, '#3d5e2c', a);
    for (const [x, y] of [[-0.3, -1.8], [0.34, -1.62]]) { ellipse(c, x, y, 0.055, 0.08, '#9a0f22'); poly(c, [[x - 0.05, y + 0.05], [x, y + 0.11], [x + 0.05, y + 0.05]], '#4f7a3a'); }
    // the rose cluster
    const rose = (x, y, r) => {
      circle(c, x, y, r, '#8e0d1f');
      c.strokeStyle = '#5a0612'; c.lineWidth = 0.022;
      c.beginPath(); c.arc(x, y, r * 0.65, 0.4, 5.3); c.stroke();
      c.beginPath(); c.arc(x + r * 0.08, y - r * 0.05, r * 0.32, 1.2, 6.1); c.stroke();
      if (rdy) glow(c, rdy, 12);
      circle(c, x + r * 0.05, y - r * 0.02, r * 0.18, rdy ?? '#c81a32');
      noGlow(c);
    };
    rose(-0.16, -1.6, 0.15);
    rose(0.17, -1.58, 0.14);
    rose(0.0, -1.7, 0.16);
  },

  // ---- Bloodlust set (v23) ----
  // Rose (design-reference/rose.jpeg): layered red petals on a thorny stem with two leaves, a
  // ribbon in the team colour; the heart of the bloom lights up in the ready ability's colour.
  rose(c, team, rdy) {
    const stem = '#4f7a3a', leaf = '#8fae5e';
    shape(c, () => { c.moveTo(-0.035, 0.08); c.quadraticCurveTo(0.05, -0.45, 0.02, -0.98); c.lineTo(0.075, -0.98); c.quadraticCurveTo(0.105, -0.45, 0.035, 0.08); }, stem, 0.035, [-0.04, 0.11]);
    for (const [x, y, s] of [[0.06, -0.2, 1], [0.02, -0.52, -1], [0.07, -0.78, 1]]) poly(c, [[x + s * 0.02, y], [x + s * 0.12, y - 0.03], [x + s * 0.02, y - 0.07]], '#3d5e2c');
    for (const [y, s] of [[-0.36, 1], [-0.64, -1]]) {
      shape(c, () => { c.moveTo(0.04, y); c.quadraticCurveTo(0.04 + s * 0.16, y - 0.02, 0.04 + s * 0.3, y - 0.12); c.quadraticCurveTo(0.04 + s * 0.16, y - 0.18, 0.04, y); }, leaf, 0.03, [-0.3, 0.34]);
      line(c, [[0.04, y], [0.04 + s * 0.24, y - 0.1]], darken(leaf, 0.25), 0.015);
    }
    rect(c, -0.075, -0.06, 0.15, -0.14, team);
    poly(c, [[0.15, -0.08], [0.24, -0.02], [0.22, -0.15]], darken(team, 0.2));
    // sepals, then the bloom: outer petals, inner cup, swirl
    poly(c, [[-0.12, -0.98], [0.04, -0.9], [0.2, -0.98], [0.04, -1.04]], '#3d5e2c');
    const red = '#d8323c', deep = '#a01e2a', hi = '#ff6a6a';
    shape(c, () => { c.moveTo(-0.22, -1.02); c.quadraticCurveTo(-0.32, -1.24, -0.12, -1.34); c.quadraticCurveTo(0.04, -1.42, 0.2, -1.34); c.quadraticCurveTo(0.38, -1.22, 0.28, -1.02); c.quadraticCurveTo(0.04, -0.94, -0.22, -1.02); }, red, 0.04, [-0.32, 0.38]);
    shape(c, () => { c.moveTo(-0.16, -1.08); c.quadraticCurveTo(-0.18, -1.3, 0.04, -1.32); c.quadraticCurveTo(0.24, -1.3, 0.22, -1.08); c.quadraticCurveTo(0.04, -1.02, -0.16, -1.08); }, deep, 0.03, [-0.18, 0.24]);
    if (rdy) glow(c, rdy, 16);
    ellipse(c, 0.03, -1.2, 0.11, 0.08, rdy ?? red);
    noGlow(c);
    c.strokeStyle = deep; c.lineWidth = 0.025;
    c.beginPath(); c.arc(0.03, -1.2, 0.06, 0.3, 5.2); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(-0.12, -1.18, 0.04, 0.09, 0.4, 0, TAU); c.fill();
    line(c, [[-0.2, -1.05], [0.26, -1.05]], hi, 0.02);
  },

  // Claws (design-reference/claws.jpg): a knuckle grip with team-coloured inlays and rivets, three
  // long curved blades with the notched backs; their edges light up when a special is ready.
  claw(c, team, rdy) {
    const blade = (x, w, len, bend) => {
      shape(c, () => {
        c.moveTo(x - w, -0.12);
        c.quadraticCurveTo(x - w + bend * 0.5, -0.12 - len * 0.6, x + bend, -0.12 - len);
        c.quadraticCurveTo(x + w + bend * 0.45, -0.12 - len * 0.55, x + w, -0.12);
      }, STEEL, 0.035, [x - w, x + w + bend]);
      c.fillStyle = 'rgba(20,24,38,0.55)';
      for (const k of [0.3, 0.55]) { c.beginPath(); c.ellipse(x - w + 0.012 + bend * k * 0.5, -0.12 - len * k, 0.014, 0.05, 0, 0, TAU); c.fill(); }
      if (rdy) { glow(c, rdy, 14); line(c, [[x + w * 0.4, -0.16], [x + w + bend * 0.45, -0.12 - len * 0.55], [x + bend, -0.12 - len]], rdy, 0.025); noGlow(c); }
      else edge(c, [[x + w * 0.4, -0.18], [x + w * 0.5 + bend * 0.45, -0.12 - len * 0.55]], 0.02, 0.8);
    };
    blade(-0.12, 0.05, 0.62, 0.1);
    blade(0.0, 0.055, 0.74, 0.12);
    blade(0.12, 0.05, 0.64, 0.1);
    shape(c, () => { c.moveTo(-0.2, 0.04); c.lineTo(-0.2, -0.1); c.quadraticCurveTo(0, -0.18, 0.2, -0.1); c.lineTo(0.2, 0.04); c.quadraticCurveTo(0, 0.1, -0.2, 0.04); }, '#9aa3ad', 0.04, [-0.2, 0.2]);
    rect(c, -0.15, 0.0, 0.15, -0.09, '#2a2d36');
    for (const x of [-0.1, 0, 0.1]) { ellipse(c, x, -0.045, 0.035, 0.03, team); }
    for (const x of [-0.16, 0.16]) rivet(c, x, -0.04, 0.025);
  },

  // Cross: a heavy wooden cross, team-coloured grip wrap, iron caps, and a gem at the crossing
  // that lights up in the ready ability's colour.
  cross(c, team, rdy) {
    shaft(c, 0, 0.06, -1.44, 0.07, WOOD2);
    shape(c, () => c.rect(-0.37, -0.99, 0.74, -0.13), WOOD2, 0.045, [-0.37, 0.37]);
    c.strokeStyle = 'rgba(60,30,10,0.35)'; c.lineWidth = 0.015;
    c.beginPath(); c.moveTo(-0.34, -1.04); c.lineTo(0.34, -1.04); c.moveTo(-0.34, -1.08); c.lineTo(0.34, -1.06); c.stroke();
    wrap(c, -0.075, 0.075, 0.04, -0.34, team, 0.09);
    for (const [x0, y0, x1, y1] of [[-0.09, -1.38, 0.09, -1.46], [-0.4, -0.98, -0.34, -1.14], [0.34, -0.98, 0.4, -1.14], [-0.09, 0.08, 0.09, 0.02]]) rect(c, x0, y0, x1, y1, '#6c7380');
    gem(c, 0, -1.06, 0.09, rdy ?? '#c8102e', !!rdy);
  },
};
