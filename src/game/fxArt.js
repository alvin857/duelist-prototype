import { CHAR_SCALE as S } from './constants.js';
import { CHAIN } from './fx.js';
import { drawWeaponArt } from './weaponArt.js';
import { OLY_PROJ, OLY_SEG, OLY_ZONE, drawAnvil, drawOwl } from './fxArtOlympus.js';
import { GARDEN_PROJ, GARDEN_SEG, GARDEN_SUMMON, GARDEN_ZONE, drawBale } from './fxArtGarden.js';

// Drawing for ability entities (world coordinates, y up). Styles are keyed by the `style`
// strings used in weapons/*.js.
const O = '#141826';
const PORTAL_R = 2.4; // drawn half-height of a portal (matches PORTAL in weapons/special.js)

// The links of a chain drawn from a to b: every other stretch of the line.
export function chainLinks(a, b) {
  const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (0.34 * S)));
  const at = (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  return Array.from({ length: n }, (_, i) => [at((i + 0.18) / n), at((i + 0.72) / n)]);
}

const glowOn = (c, color, blur = 14) => { c.shadowColor = color; c.shadowBlur = blur; };
const glowOff = (c) => { c.shadowBlur = 0; };
const disc = (c, x, y, r, fill, stroke = O, lw = 0.04) => {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
};
const alpha = (hex, a) => {
  if (!hex?.startsWith('#')) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

function trail(c, e) {
  if (!e.trail?.length) return;
  c.beginPath();
  e.trail.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.strokeStyle = alpha(e.color, 0.45);
  c.lineWidth = (e.r ?? 0.2) * 1.2 * S * (e.ps ?? 1);
  c.lineCap = 'round';
  c.stroke();
}

// Bloodlust v35 (design-reference/blood_magic.jpg): a sphere of swirling blood, darker at the rim,
// bright veins churning inside and tendrils hanging off it. `a` scales its opacity (Crimson Staff's
// Bloodpact uses it see-through); `down` is the local direction the tendrils hang toward.
function bloodSphere(c, r, t, a = 1, down = [0, -1]) {
  c.save();
  c.globalAlpha *= a;
  const [dx, dy] = down;
  // tendrils and drips
  c.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const off = (i - 2) * 0.32 * r, len = r * (0.5 + ((i * 37) % 5) * 0.12) * (0.85 + 0.15 * Math.sin(t * 4 + i));
    const px = -dy, py = dx; // across the hanging direction
    const x0 = dx * r * 0.8 + px * off, y0 = dy * r * 0.8 + py * off;
    const sway = Math.sin(t * 3 + i * 1.7) * r * 0.12;
    c.strokeStyle = i % 2 ? '#8a0a1e' : '#c8102e'; c.lineWidth = r * (0.14 - i * 0.012);
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + dx * len * 0.5 + px * sway, y0 + dy * len * 0.5 + py * sway, x0 + dx * len, y0 + dy * len); c.stroke();
    disc(c, x0 + dx * (len + r * 0.12), y0 + dy * (len + r * 0.12), r * 0.06, '#e0142f', null);
  }
  glowOn(c, '#ff1a3a', 18);
  const g = c.createRadialGradient(-r * 0.25, r * 0.25, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#ff4a4a');
  g.addColorStop(0.55, '#c8102e');
  g.addColorStop(1, '#5a0010');
  disc(c, 0, 0, r, g, null);
  glowOff(c);
  // churning veins
  c.save();
  c.beginPath(); c.arc(0, 0, r * 0.96, 0, Math.PI * 2); c.clip();
  for (let i = 0; i < 6; i++) {
    const a0 = t * (1.4 + i * 0.25) + i * 1.05;
    c.strokeStyle = i % 2 ? 'rgba(255,110,110,0.7)' : 'rgba(110,0,20,0.6)'; c.lineWidth = r * 0.07;
    c.beginPath();
    c.moveTo(Math.cos(a0) * r * 0.9, Math.sin(a0) * r * 0.9);
    c.bezierCurveTo(Math.cos(a0 + 1.4) * r * 0.2, Math.sin(a0 + 1.4) * r * 0.6, Math.cos(a0 + 2.4) * r * 0.5, Math.sin(a0 + 2.6) * r * 0.1, Math.cos(a0 + 3.2) * r * 0.85, Math.sin(a0 + 3.2) * r * 0.85);
    c.stroke();
  }
  c.restore();
  c.strokeStyle = 'rgba(255,140,140,0.55)'; c.lineWidth = r * 0.05;
  c.beginPath(); c.arc(0, 0, r * 0.94, 0, Math.PI * 2); c.stroke();
  disc(c, -r * 0.35, r * 0.38, r * 0.16, 'rgba(255,220,220,0.45)', null);
  c.restore();
}

// Hemograsp's hand (design-reference/hemograsp_shoot .png, hemograsp_grabbed.png): a severed,
// semi-realistic hand seen from the back, brown skin with knuckle creases, a bloody stump at the
// wrist (toward −x), fingers reaching toward +x. close 0..1: open and spread (flying) → curled
// into a claw (grabbing). s: about half the hand's length.
function bloodHand(c, s, close = 0, t = 0) {
  const skin = '#9a6440', shade = '#6e4228', line = '#3a2214', hi = '#c08a62';
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round';
  // blood dripping off the stump
  for (let i = 0; i < 3; i++) {
    const k = (t * 1.6 + i / 3) % 1;
    disc(c, -s * (0.85 + k * 0.5), (i - 1) * s * 0.18, s * 0.05 * (1 - k * 0.6), alpha('#b0102a', 1 - k), null);
  }
  // fingers (drawn under the back of the hand): base y, length, outward spread
  const fingers = [[-0.27, 0.62, -0.32], [-0.09, 0.74, -0.1], [0.09, 0.72, 0.1], [0.27, 0.6, 0.3]];
  const finger = (bx, by, len, spread, w) => {
    const a1 = spread * (1 + close * 0.6);
    const l1 = len * s * 0.6, l2 = len * s * (0.55 - close * 0.05);
    const mx = bx + Math.cos(a1) * l1, my = by + Math.sin(a1) * l1;
    const a2 = a1 - Math.sign(spread || 0.01) * close * 1.5 + Math.sin(t * 6 + by) * 0.04 * (1 - close);
    const tx = mx + Math.cos(a2) * l2, ty = my + Math.sin(a2) * l2;
    for (const [col, lw] of [[line, w + s * 0.06], [skin, w]]) {
      c.strokeStyle = col; c.lineWidth = lw;
      c.beginPath(); c.moveTo(bx, by); c.lineTo(mx, my); c.lineTo(tx, ty); c.stroke();
    }
    c.strokeStyle = shade; c.lineWidth = s * 0.025; // knuckle crease
    c.beginPath(); c.moveTo(mx - Math.sin(a1) * w * 0.35, my + Math.cos(a1) * w * 0.35); c.lineTo(mx + Math.sin(a1) * w * 0.35, my - Math.cos(a1) * w * 0.35); c.stroke();
    c.strokeStyle = alpha(hi, 0.7); c.lineWidth = s * 0.03;
    c.beginPath(); c.moveTo(bx, by + w * 0.2); c.lineTo(mx, my + w * 0.2); c.stroke();
    disc(c, tx, ty, w * 0.32, '#d9b39a', null); // nail
  };
  for (const [y, len, spread] of fingers) finger(s * 0.12, y * s, len, spread, s * 0.135);
  // thumb, off the side of the hand
  finger(-s * 0.2, s * 0.3, 0.55, 0.6, s * 0.155);
  // back of the hand: narrow at the wrist, wide across the knuckles
  c.fillStyle = skin; c.strokeStyle = line; c.lineWidth = s * 0.06;
  c.beginPath();
  c.moveTo(-s * 0.78, -s * 0.24);
  c.quadraticCurveTo(-s * 0.3, -s * 0.3, s * 0.18, -s * 0.38);
  c.quadraticCurveTo(s * 0.3, 0, s * 0.18, s * 0.38);
  c.quadraticCurveTo(-s * 0.3, s * 0.3, -s * 0.78, s * 0.24);
  c.closePath(); c.fill(); c.stroke();
  // tendons and shading
  const g = c.createLinearGradient(0, -s * 0.38, 0, s * 0.38);
  g.addColorStop(0, alpha(hi, 0.45)); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, alpha(shade, 0.6));
  c.fillStyle = g; c.fill();
  c.strokeStyle = alpha(shade, 0.8); c.lineWidth = s * 0.03;
  for (const y of [-0.24, -0.08, 0.08, 0.24]) { c.beginPath(); c.moveTo(-s * 0.45, y * s * 0.6); c.quadraticCurveTo(-s * 0.1, y * s * 0.85, s * 0.14, y * s); c.stroke(); }
  // the bloody stump
  c.fillStyle = '#c8102e'; c.strokeStyle = '#5a0612'; c.lineWidth = s * 0.04;
  c.beginPath(); c.ellipse(-s * 0.78, 0, s * 0.09, s * 0.25, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  disc(c, -s * 0.8, -s * 0.06, s * 0.05, '#ff6a7a', null);
  c.restore();
}

const PROJ = {
  orb(c, e) { glowOn(c, e.color); disc(c, 0, 0, e.r, e.color, null); disc(c, 0, 0, e.r * 0.5, '#ffffff', null); glowOff(c); },
  bubble(c, e) { disc(c, 0, 0, e.r, alpha(e.color, 0.35), e.color, 0.05); disc(c, -e.r * 0.35, e.r * 0.35, e.r * 0.2, 'rgba(255,255,255,0.7)', null); },
  // A crackling bolt; drawScale stretches it lengthwise (Electric Discharge's long bolts).
  lightning(c, e) {
    const L = 0.6 * (e.o?.drawScale ?? 1);
    glowOn(c, e.color);
    c.strokeStyle = e.color; c.lineWidth = 0.08; c.beginPath(); c.moveTo(-L, 0);
    const n = Math.max(6, Math.round(L * 10));
    for (let i = 1; i <= n; i++) c.lineTo(-L + (i * 2 * L) / n, (Math.random() - 0.5) * 0.3);
    c.stroke(); glowOff(c);
  },
  lightningball(c, e) { glowOn(c, e.color, 20); disc(c, 0, 0, e.r, '#ffffff', e.color, 0.06); PROJ.lightning(c, e); glowOff(c); },
  flame(c, e) { glowOn(c, e.color, 12); disc(c, 0, 0, e.r * (1 + e.age), alpha(e.color, Math.max(0, 0.8 - e.age)), null); glowOff(c); },
  dragon(c, e) {
    c.save(); c.rotate(0);
    disc(c, 0, 0, e.r, '#3c8cff');
    c.fillStyle = '#ffd23c'; c.beginPath(); c.moveTo(e.r, 0); c.lineTo(e.r * 1.6, 0.12); c.lineTo(e.r * 1.6, -0.12); c.fill();
    disc(c, e.r * 0.3, e.r * 0.35, 0.06, '#ffffff');
    c.restore();
  },
  snowflake(c, e) { c.strokeStyle = e.color; c.lineWidth = 0.05; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + e.age * 6; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 0.25, Math.sin(a) * 0.25); c.stroke(); } },
  weapon(c, e) {
    const s = e.o.drawScale ?? 1;
    c.scale(s, s);
    c.rotate(Math.PI / 2);
    c.translate(0, 0.6);
    drawWeaponArt(c, e.o.artKey, e.owner.color, null, e.age);
  },
  // Soul orb: a ghostly wisp with hollow eyes and a flickering tail streaming behind it.
  soul(c, e) {
    const r = e.r, t = e.age;
    glowOn(c, e.color, 22);
    c.fillStyle = alpha(e.color, 0.45);
    c.beginPath();
    c.moveTo(r * 0.2, r);
    for (let i = 0; i <= 8; i++) { const k = i / 8; c.lineTo(-r * (0.4 + k * 1.6), r * (1 - 2 * k) * (1 - k * 0.5) + Math.sin(t * 14 + k * 6) * r * 0.18); }
    c.lineTo(r * 0.2, -r); c.closePath(); c.fill();
    disc(c, 0, 0, r, alpha('#e6d8ff', 0.9), null);
    disc(c, 0, 0, r * 0.82, alpha(e.color, 0.85), null);
    glowOff(c);
    c.fillStyle = '#1a1030';
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(r * 0.28, s * r * 0.3, r * 0.17, r * 0.24, 0, 0, Math.PI * 2); c.fill(); }
    c.beginPath(); c.ellipse(r * 0.55, 0, r * 0.12, r * 0.08 + Math.abs(Math.sin(t * 9)) * r * 0.08, 0, 0, Math.PI * 2); c.fill();
    disc(c, -r * 0.3, r * 0.4, r * 0.14, 'rgba(255,255,255,0.6)', null);
  },
  // Vibration Wave: a glowing sonic front that trembles as it travels, ripples trailing behind,
  // over a faint fan of displaced air.
  wave(c, e) {
    const r = e.r, t = e.age;
    const arc = (k, amp, w, col) => {
      c.strokeStyle = col; c.lineWidth = w;
      c.beginPath();
      for (let i = 0; i <= 24; i++) {
        const a = -1 + (i / 24) * 2;
        const rr = r * k + Math.sin(a * 14 + t * 60 + k * 9) * amp;
        c.lineTo(-r + Math.cos(a) * rr, Math.sin(a) * rr);
      }
      c.stroke();
    };
    c.fillStyle = alpha(e.color, 0.18);
    c.beginPath(); c.moveTo(-r, 0); c.arc(-r, 0, r, -1, 1); c.closePath(); c.fill();
    glowOn(c, e.color, 18);
    arc(1, 0.06, 0.16, e.color);
    glowOff(c);
    arc(1, 0.06, 0.06, '#ffffff');
    arc(0.78, 0.045, 0.07, alpha(e.color, 0.75));
    arc(0.56, 0.03, 0.05, alpha(e.color, 0.5));
  },
  thrust(c, e) { glowOn(c, e.color); c.fillStyle = alpha(e.color, 0.6); c.fillRect(-0.6, -0.08, 1.2, 0.16); glowOff(c); },
  bullet(c, e) { c.fillStyle = e.color ?? '#ffe8a0'; c.fillRect(-0.18, -0.05, 0.36, 0.1); },
  bomb(c, e) { disc(c, 0, 0, e.r, e.color ?? '#30343e'); disc(c, -e.r * 0.3, e.r * 0.3, e.r * 0.2, 'rgba(255,255,255,0.4)', null); glowOn(c, '#ffb02e'); disc(c, 0, e.r + 0.08, 0.06, Math.random() > 0.5 ? '#ffe23c' : '#ff6a2a', null); glowOff(c); },
  megabomb(c, e) { glowOn(c, e.color, 22); disc(c, 0, 0, e.r, '#2a6bd8'); disc(c, 0, 0, e.r * 0.6, alpha('#9ff3ff', 0.7), null); glowOff(c); },
  banana(c) { c.beginPath(); c.arc(0, -0.15, 0.3, 0.3, Math.PI - 0.3); c.strokeStyle = O; c.lineWidth = 0.18; c.stroke(); c.strokeStyle = '#ffe23c'; c.lineWidth = 0.12; c.stroke(); },
  // Bloodlust v35: Blood Magic's bolt, Bloodclot and Hemograsp's hand; Crimson Staff's bolt.
  bloodbolt(c, e) {
    glowOn(c, '#ff1a3a', 12);
    c.fillStyle = '#c8102e'; c.beginPath(); c.moveTo(e.r * 1.6, 0); c.quadraticCurveTo(0, e.r * 1.1, -e.r * 1.4, 0); c.quadraticCurveTo(0, -e.r * 1.1, e.r * 1.6, 0); c.fill();
    glowOff(c);
    disc(c, e.r * 0.4, 0, e.r * 0.45, '#ff8a8a', null);
  },
  // (local frame: +x is the way it flies, so the tendrils stream back along −x)
  bloodclot(c, e) { bloodSphere(c, e.r, e.age, 1, [-1, 0]); },
  hand(c, e) { bloodHand(c, e.r * 1.4, 0, e.age); },
  crimsonbolt(c, e) {
    glowOn(c, '#ff2d4a', 14);
    c.fillStyle = '#ff2d4a'; c.fillRect(-0.7, -e.r * 0.6, 1.0, e.r * 1.2);
    glowOff(c);
    c.fillStyle = '#ffe0e4'; c.fillRect(-0.4, -e.r * 0.25, 0.7, e.r * 0.5);
    disc(c, 0.3, 0, e.r * 0.9, '#ffffff', null);
  },
  // Bloodlust (v23): Rose's spiky ball, its thorns and the leaping rose.
  spikeball(c, e) {
    c.fillStyle = '#3d5e2c'; c.strokeStyle = O; c.lineWidth = 0.03;
    c.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const r = i % 2 ? e.r * 0.8 : e.r * 1.45; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.fill(); c.stroke();
    disc(c, 0, 0, e.r * 0.85, e.color, O, 0.03);
    disc(c, -e.r * 0.3, e.r * 0.3, e.r * 0.25, 'rgba(255,255,255,0.35)', null);
  },
  thorn(c) { c.fillStyle = '#5d7a2e'; c.strokeStyle = O; c.lineWidth = 0.03; c.beginPath(); c.moveTo(0.3, 0); c.lineTo(-0.2, 0.08); c.lineTo(-0.12, 0); c.lineTo(-0.2, -0.08); c.closePath(); c.fill(); c.stroke(); },
  rose(c, e) {
    c.strokeStyle = '#4f7a3a'; c.lineWidth = 0.06; c.beginPath(); c.moveTo(-0.45, 0); c.lineTo(-0.1, 0); c.stroke();
    glowOn(c, '#ff4f7a', 12);
    disc(c, 0, 0, e.r, '#d8323c', O, 0.035);
    glowOff(c);
    disc(c, 0.02, 0, e.r * 0.6, '#a01e2a', null);
    c.strokeStyle = '#ff6a6a'; c.lineWidth = 0.025; c.beginPath(); c.arc(0.02, 0, e.r * 0.35, 0.4, 5.4); c.stroke();
  },
  chakram(c, e) { disc(c, 0, 0, e.r, '#b9c4cf'); disc(c, 0, 0, e.r * 0.55, e.owner.color); disc(c, 0, 0, e.r * 0.2, O, null); },
  card(c, e) { c.fillStyle = '#ffffff'; c.strokeStyle = O; c.lineWidth = 0.03; c.fillRect(-0.15, -0.1, 0.3, 0.2); c.strokeRect(-0.15, -0.1, 0.3, 0.2); c.fillStyle = e.color; c.fillRect(-0.1, -0.06, 0.2, 0.12); },
  arrow(c, e) { c.strokeStyle = '#8a5a34'; c.lineWidth = 0.05; c.beginPath(); c.moveTo(-0.35, 0); c.lineTo(0.3, 0); c.stroke(); c.fillStyle = '#d0d6dc'; c.beginPath(); c.moveTo(0.42, 0); c.lineTo(0.28, 0.07); c.lineTo(0.28, -0.07); c.fill(); c.fillStyle = e.owner.color; c.fillRect(-0.38, -0.06, 0.12, 0.12); },
  kunai(c, e) { c.fillStyle = '#d0d6dc'; c.beginPath(); c.moveTo(0.28, 0); c.lineTo(0.05, 0.06); c.lineTo(0.05, -0.06); c.fill(); c.fillStyle = '#1b1b22'; c.fillRect(-0.25, -0.03, 0.3, 0.06); c.fillStyle = e.color; c.fillRect(-0.2, -0.04, 0.1, 0.08); disc(c, -0.28, 0, 0.05, null, '#9aa3ad', 0.02); },
  // Goal net: frame + mesh, opening up (scaling) over its first 0.3 s of flight.
  net(c, e) {
    const k = (e.o.drawScale ?? 1) * Math.min(1, 0.4 + e.age * 2);
    c.scale(k, k);
    c.strokeStyle = 'rgba(20,24,38,0.5)'; c.lineWidth = 0.05;
    c.strokeRect(-0.7, -0.45, 1.4, 0.9);
    c.strokeStyle = '#f4f4f4'; c.lineWidth = 0.025;
    for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 0.2, -0.45); c.lineTo(i * 0.2 + Math.sin(e.age * 9 + i) * 0.03, 0.45); c.stroke(); c.beginPath(); c.moveTo(-0.7, i * 0.14); c.lineTo(0.7, i * 0.14); c.stroke(); }
    c.strokeStyle = '#ff3c3c'; c.lineWidth = 0.06; c.strokeRect(-0.7, -0.45, 1.4, 0.9);
  },
  // Centred on the physics circle (the held art sits 0.3 up its weapon frame).
  football(c, e) { c.translate(0, 0.3); drawWeaponArt(c, 'football', e.owner.color, null, e.age); },
  shell(c, e) { c.translate(0, 0.3); drawWeaponArt(c, 'shell', e.owner.color, e.color, e.age); },
  blueshell(c, e) { c.translate(0, 0.3); drawWeaponArt(c, 'shell', e.owner.color, '#3c8cff', e.age); c.fillStyle = '#ffffff'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 0.32, -0.15, 0.18, 0.08, s * 0.5, 0, Math.PI * 2); c.fill(); } },
  shuriken(c, e) { c.translate(0, 0.25); drawWeaponArt(c, 'shuriken', e.owner.color, null, e.age); },
  rocket(c) { c.fillStyle = '#d8343a'; c.fillRect(-0.2, -0.08, 0.35, 0.16); c.beginPath(); c.moveTo(0.15, 0.08); c.lineTo(0.3, 0); c.lineTo(0.15, -0.08); c.fill(); glowOn(c, "#ffb02e"); disc(c, -0.25, 0, 0.07, "#ffb02e", null); glowOff(c); },
  pebble(c) { disc(c, 0, 0, 0.12, '#8a8f99'); },
  boulder(c, e) { c.beginPath(); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const r = e.r * (0.85 + ((i * 37) % 5) * 0.04); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fillStyle = '#7d7468'; c.fill(); c.strokeStyle = O; c.lineWidth = 0.05; c.stroke(); },
  snowball(c, e) { const r = 0.25 * e.scale; disc(c, 0, 0, r, '#f4fbff'); disc(c, -r * 0.3, r * 0.2, r * 0.15, '#d8eaf5', null); },
  meteor(c, e) { glowOn(c, e.color, 18); disc(c, 0, 0, e.r, '#6a3a8a'); disc(c, 0.05, 0.05, e.r * 0.5, e.color, null); glowOff(c); },
  note(c, e) { glowOn(c, e.color, 10); c.fillStyle = e.color; c.beginPath(); c.ellipse(0, 0, 0.16, 0.12, -0.4, 0, Math.PI * 2); c.fill(); c.fillRect(0.11, 0, 0.05, 0.4); glowOff(c); },
  hook(c) { c.fillStyle = '#b9c4cf'; c.beginPath(); c.moveTo(0.3, 0); c.lineTo(0, 0.15); c.lineTo(0.05, 0); c.lineTo(0, -0.15); c.closePath(); c.fill(); c.strokeStyle = O; c.lineWidth = 0.03; c.stroke(); },
  paint(c, e) { disc(c, 0, 0, e.r, e.color, null); },
  dirt(c) { disc(c, 0, 0, 0.16, '#7a5230'); },
  icespike(c, e) { c.fillStyle = e.color; c.strokeStyle = '#5cb8d8'; c.lineWidth = 0.03; c.beginPath(); c.moveTo(0.28, 0); c.lineTo(-0.25, 0.08); c.lineTo(-0.25, -0.08); c.closePath(); c.fill(); c.stroke(); },
  water(c, e) { disc(c, 0, 0, 0.12, alpha(e.color, 0.8), null); },
  fish(c) { c.fillStyle = '#b06bff'; c.beginPath(); c.ellipse(0, 0, 0.45, 0.25, 0, 0, Math.PI * 2); c.fill(); c.beginPath(); c.moveTo(-0.4, 0); c.lineTo(-0.7, 0.2); c.lineTo(-0.7, -0.2); c.fill(); disc(c, 0.25, 0.08, 0.06, '#ffffff', null); c.fillStyle = "#9aa3ad"; c.fillRect(-0.3, 0.25, 0.6, 0.08); },
  spring(c, e) { c.translate(0, 0.3); drawWeaponArt(c, 'spring', e.owner.color, null, e.age); },
  bottle(c, e) { c.translate(0, 0.35); drawWeaponArt(c, 'potion', e.owner.color, e.color, e.age); },
  trash(c, e) { c.fillStyle = '#9aa3ad'; c.fillRect(-e.r * 0.8, -e.r, e.r * 1.6, e.r * 1.8); c.strokeStyle = O; c.lineWidth = 0.04; c.strokeRect(-e.r * 0.8, -e.r, e.r * 1.6, e.r * 1.8); c.fillStyle = '#6c7380'; c.fillRect(-e.r * 0.9, e.r * 0.75, e.r * 1.8, 0.12); },
  // Fan gust: a translucent half-disc of air with its round side leading, a bright rim and
  // wind streaks racing back through it. Fades out at the end of its flight.
  gust(c, e) {
    const fade = Math.max(0, Math.min(1, (0.85 - e.age) / 0.25)) * Math.min(1, e.age / 0.06 + 0.3);
    c.globalAlpha *= fade;
    const R = 1.3, x0 = -0.75; // half-disc: centre at x0, round side toward +x (travel)
    const half = () => { c.beginPath(); c.arc(x0, 0, R, -Math.PI / 2, Math.PI / 2); c.closePath(); };
    const g = c.createRadialGradient(x0, 0, R * 0.15, x0, 0, R);
    g.addColorStop(0, 'rgba(232,244,255,0.04)');
    g.addColorStop(0.7, 'rgba(232,244,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0.5)');
    half(); c.fillStyle = g; c.fill();
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(20,24,38,0.2)'; c.lineWidth = 0.11;
    c.beginPath(); c.arc(x0, 0, R, -1.45, 1.45); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 0.06;
    c.beginPath(); c.arc(x0, 0, R, -1.45, 1.45); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 0.03;
    c.beginPath(); c.arc(x0, 0, R * 0.78, -1.3, 1.3); c.stroke();
    // Wind streaks streaming backward inside the half-disc.
    c.save(); half(); c.clip();
    for (let i = 0; i < 11; i++) {
      const y = (i / 10 - 0.5) * 2.1;
      const ph = (e.age * 3.2 + i * 0.37) % 1;
      const reach = Math.sqrt(Math.max(0, R * R - y * y));
      const x = x0 + reach - ph * (reach + 0.3);
      const len = 0.22 + (i % 3) * 0.08;
      c.strokeStyle = `rgba(255,255,255,${0.8 * (1 - ph)})`;
      c.lineWidth = 0.04;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - len / 2, y + 0.06 * Math.sin(i * 1.7), x - len, y); c.stroke();
    }
    c.restore();
  },
  // White gusts with a dark under-stroke so they stay visible against light skies.
  wind(c, e) {
    for (const [col, w] of [['rgba(20,24,38,0.55)', 0.13], ['#ffffff', 0.07]]) {
      c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
      for (const k of [-0.18, 0, 0.18]) { c.beginPath(); c.moveTo(-0.45, k); c.quadraticCurveTo(0, k + 0.14, 0.4, k); c.stroke(); }
    }
  },
};

const ZONE = {
  none() {},
  // Cross's Mark: a slowly turning blood-red sigil over the cursed fighter's head.
  // (dark outline under a bright crimson, so it reads on any team colour)
  curse(c, z, r) {
    const col = '#ff2d55';
    c.save(); c.rotate(z.age * 1.6);
    const sigil = (stroke, w) => {
      c.strokeStyle = stroke; c.lineWidth = w;
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(0, r * 0.8); c.lineTo(0, -r * 0.8); c.moveTo(-r * 0.5, r * 0.25); c.lineTo(r * 0.5, r * 0.25); c.stroke();
    };
    sigil(O, 0.16);
    glowOn(c, col, 10);
    sigil(col, 0.07);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; disc(c, Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2, 0.07, col, O, 0.03); }
    glowOff(c);
    c.restore();
  },
  // Bloodlust v35. Bloodclot's pool: a churning disc of blood, spattering, fading as it ends.
  bloodpool(c, z, r) {
    const k = Math.min(1, z.age / 0.12), fade = Math.min(1, Math.max(0, z.life) / 0.25 + 0.2);
    c.globalAlpha *= fade;
    const g = c.createRadialGradient(0, 0, r * 0.1, 0, 0, r * k);
    g.addColorStop(0, 'rgba(255,60,70,0.55)');
    g.addColorStop(0.7, 'rgba(200,16,46,0.4)');
    g.addColorStop(1, 'rgba(90,0,16,0.15)');
    disc(c, 0, 0, r * k, g, alpha('#e0142f', 0.8), 0.06);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + z.age * (i % 2 ? 2.2 : -1.6), d = r * k * (0.3 + ((i * 29) % 7) / 10);
      disc(c, Math.cos(a) * d, Math.sin(a) * d, 0.12 + (i % 3) * 0.05, alpha(i % 2 ? '#ff3a4f' : '#7a0618', 0.75), null);
    }
  },
  // Hemograsp: the hand clamped round the fighter, fingers closed, gently squeezing.
  grasp(c, z) {
    const close = Math.min(1, z.age / 0.15);
    c.save();
    // clamped down over the fighter from above, wrist up, fingers clawed round their body
    // (v35.1: twice the size, the hemograsp_grabbed.png pose)
    const size = 3 + Math.sin(z.age * 12) * 0.08;
    c.rotate(-Math.PI / 2 + Math.sin(z.age * 9) * 0.04);
    c.translate(-size * 0.15, 0);
    c.globalAlpha *= Math.min(1, Math.max(0, z.life) / 0.2);
    bloodHand(c, size, close, z.age);
    c.restore();
  },
  // Crimson Staff's Bloodpact: Bloodclot's sphere, see-through, wrapped round the shielded fighter.
  pactbubble(c, z, r) {
    const pop = Math.min(1, z.age / 0.15), fade = Math.min(1, Math.max(0, z.life) / 0.3);
    bloodSphere(c, r * pop, z.age, 0.32 * fade);
  },
  // Siphon: a drop of blood hanging over the fighter's head, slowly draining with dripping streaks.
  siphon(c, z, r) {
    const fade = Math.min(1, z.age / 0.2, Math.max(0, z.life) / 0.3);
    c.save(); c.globalAlpha *= fade;
    c.strokeStyle = alpha('#c8102e', 0.6); c.lineWidth = 0.06; c.setLineDash([0.18, 0.14]);
    c.beginPath(); c.arc(0, 0, r * 1.25, z.age * 1.5, z.age * 1.5 + Math.PI * 2); c.stroke(); c.setLineDash([]);
    c.translate(0, 2.4);
    glowOn(c, '#ff1a3a', 10);
    c.fillStyle = '#c8102e'; c.strokeStyle = O; c.lineWidth = 0.05;
    c.beginPath(); c.moveTo(0, 0.38); c.bezierCurveTo(0.08, 0.2, 0.24, 0.04, 0.24, -0.1); c.arc(0, -0.1, 0.24, 0, Math.PI, true); c.bezierCurveTo(-0.24, 0.04, -0.08, 0.2, 0, 0.38); c.fill(); c.stroke();
    glowOff(c);
    disc(c, -0.08, -0.04, 0.06, 'rgba(255,220,220,0.6)', null);
    for (let i = 0; i < 2; i++) { const k = (z.age * 1.2 + i * 0.5) % 1; disc(c, (i ? 0.06 : -0.05), -0.4 - k * 0.6, 0.05 * (1 - k), alpha('#e0142f', 1 - k), null); }
    c.restore();
  },
  // Rose's Vinely Execute: thorny vines spiralling in around the fighter.
  vines(c, z, r) {
    const grow = Math.min(1, z.age / 0.35);
    c.strokeStyle = '#3d5e2c'; c.lineWidth = 0.09; c.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      for (let i = 0; i <= 24 * grow; i++) {
        const t = i / 24, a = t * Math.PI * 4 + k * 2.1;
        const x = Math.cos(a) * r * (1.1 - t * 0.4), y = -r * 1.4 + t * r * 2.8;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.stroke();
    }
    c.fillStyle = '#5d7a2e';
    for (let i = 0; i < 10 * grow; i++) { const a = i * 1.9; const x = Math.cos(a) * r * 0.9, y = -r * 1.2 + (i / 10) * r * 2.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 0.12, y + 0.05); c.lineTo(x + 0.02, y + 0.14); c.fill(); }
    disc(c, 0, r * 1.25, 0.16 * grow, '#d8323c', O, 0.03);
  },
  ring(c, z, r) { c.strokeStyle = alpha(z.color, 0.8); c.lineWidth = 0.08; c.setLineDash([0.3, 0.2]); disc(c, 0, 0, r, alpha(z.color, 0.12), alpha(z.color, 0.8), 0.08); c.setLineDash([]); },
  orbfill(c, z, r) { glowOn(c, z.color, 16); disc(c, 0, 0, r, alpha(z.color, 0.3), z.color, 0.06); glowOff(c); },
  bubblefill(c, z, r) { disc(c, 0, 0, r, alpha(z.color, 0.25), alpha('#ffffff', 0.8), 0.05); disc(c, -r * 0.4, r * 0.4, r * 0.15, 'rgba(255,255,255,0.6)', null); },
  foam(c, z, r) { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + z.age * 5; disc(c, Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, 0.25, alpha(z.color, 0.7), null); } },
  smoke(c, z, r) { for (let i = 0; i < 7; i++) { const a = i * 1.7 + z.age; disc(c, Math.cos(a) * r * 0.5, Math.sin(a * 1.3) * r * 0.4, r * 0.45, alpha(z.color, 0.22 * Math.min(1, z.life)), null); } },
  tornado(c, z) {
    if (z.delay > 0) { disc(c, 0, 0, 0.4, null, alpha(z.color, 0.6), 0.04); return; }
    for (const [col, w] of [['rgba(20,24,38,0.4)', 0.15], ['#ffffff', 0.08]]) {
      c.strokeStyle = col; c.lineWidth = w;
      for (let i = 0; i < 6; i++) { const y = -1.4 + i * 0.6; const ww = 0.4 + i * 0.25; c.beginPath(); c.ellipse(Math.sin(z.age * 8 + i) * 0.15, y, ww, 0.15, 0, 0, Math.PI * 2); c.stroke(); }
    }
  },
  fire(c, z, r) { glowOn(c, '#ff6a2a', 24); disc(c, 0, 0, r * 0.8, alpha('#ff6a2a', 0.55), null); disc(c, 0, 0, r * 0.45, alpha('#ffe23c', 0.6), null); glowOff(c); },
  notes(c, z, r) { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + z.age * 2; c.save(); c.translate(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8); PROJ.note(c, { color: z.color }); c.restore(); } },
  blackhole(c, z, r) { glowOn(c, z.color, 30); disc(c, 0, 0, 0.7, '#05060a', z.color, 0.08); glowOff(c); c.strokeStyle = alpha(z.color, 0.35); c.lineWidth = 0.05; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(0, 0, r * (0.3 + ((z.age * 0.8 + i / 3) % 1) * 0.7), 0, Math.PI * 2); c.stroke(); } },
  magnetfield(c, z, r) { c.strokeStyle = alpha(z.color, 0.3); c.lineWidth = 0.05; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(0, 0, r * (1 - ((z.age * 0.7 + i / 3) % 1)), 0, Math.PI * 2); c.stroke(); } },
  magnet(c, z) { c.save(); c.translate(0, 0.35); drawWeaponArt(c, 'magnet', z.owner.color, z.color, z.age); c.restore(); },
  atomfield(c, z, r) { disc(c, 0, 0, r, alpha(z.color, 0.1), alpha(z.color, 0.6), 0.06); },
  hexshield(c, z, r) {
    const hp = z.hp ?? 6;
    c.lineWidth = 0.12;
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI * 2 + z.age * 0.8, a1 = ((i + 1) / 6) * Math.PI * 2 + z.age * 0.8;
      if (i >= hp) continue;
      c.strokeStyle = i >= hp - 1 && hp < 6 ? '#ff3c3c' : '#c8d0da';
      c.setLineDash([0.12, 0.06]);
      c.beginPath(); c.moveTo(Math.cos(a0) * r, Math.sin(a0) * r); c.lineTo(Math.cos(a1) * r, Math.sin(a1) * r); c.stroke();
    }
    c.setLineDash([]);
  },
  // Drop Anchor (v40): the ground the chains reach over.
  mooring(c, z, r) {
    disc(c, 0, 0, r, alpha(z.color, 0.07));
    c.strokeStyle = alpha(z.color, 0.75); c.lineWidth = 0.09;
    c.setLineDash([0.34, 0.2]); c.lineDashOffset = -z.age * 0.8;
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]); c.lineDashOffset = 0;
  },
  // Arrow Rain (v40): where the volley is about to land.
  rainmark(c, z, r) {
    c.strokeStyle = alpha(z.color, 0.5 + 0.35 * Math.sin(z.age * 14)); c.lineWidth = 0.1;
    c.beginPath(); c.ellipse(0, 0.1, r, r * 0.22, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.ellipse(0, 0.1, r * 0.55, r * 0.12, 0, 0, Math.PI * 2); c.stroke();
  },
  whirlpool(c, z, r) { c.strokeStyle = alpha(z.color, 0.6); c.lineWidth = 0.08; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(0, 0, r * (0.4 + i * 0.25), z.age * 8 + i, z.age * 8 + i + 4); c.stroke(); } },
  // Portal: a tall glowing oval (half again a fighter's height), swirling inside; black once linked.
  portal(c, z) {
    const r = PORTAL_R;
    glowOn(c, z.color, 28);
    c.beginPath(); c.ellipse(0, 0, r * 0.6, r, 0, 0, Math.PI * 2);
    c.fillStyle = z.linked ? '#05060a' : alpha(z.color, 0.35); c.fill();
    c.strokeStyle = z.color; c.lineWidth = 0.2; c.stroke();
    glowOff(c);
    c.save();
    c.beginPath(); c.ellipse(0, 0, r * 0.6, r, 0, 0, Math.PI * 2); c.clip();
    c.strokeStyle = alpha(z.linked ? z.color : '#ffffff', 0.45); c.lineWidth = 0.07;
    for (let i = 0; i < 3; i++) {
      const k = 1 - ((z.age * 0.7 + i / 3) % 1);
      c.beginPath(); c.ellipse(0, 0, r * 0.6 * k, r * k, 0, z.age * 3 + i * 2, z.age * 3 + i * 2 + 4); c.stroke();
    }
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 0.06;
    c.beginPath(); c.ellipse(0, 0, r * 0.6 - 0.12, r - 0.12, 0, 2.2, 3.4); c.stroke();
  },
  card(c, z) { PROJ.card(c, { color: z.color }); },
  // A caught player wrapped in the goal net.
  netwrap(c, z, r) {
    c.strokeStyle = 'rgba(20,24,38,0.45)'; c.lineWidth = 0.08;
    c.beginPath(); c.ellipse(0, 0, r * 0.7, r, 0, 0, Math.PI * 2); c.stroke();
    c.save(); c.beginPath(); c.ellipse(0, 0, r * 0.7, r, 0, 0, Math.PI * 2); c.clip();
    c.strokeStyle = '#f4f4f4'; c.lineWidth = 0.035;
    for (let i = -6; i <= 6; i++) {
      c.beginPath(); c.moveTo(i * 0.22 - r, -r); c.lineTo(i * 0.22 + r, r); c.stroke();
      c.beginPath(); c.moveTo(i * 0.22 + r, -r); c.lineTo(i * 0.22 - r, r); c.stroke();
    }
    c.restore();
    c.strokeStyle = '#ff3c3c'; c.lineWidth = 0.06; c.beginPath(); c.ellipse(0, 0, r * 0.7, r, 0, 0, Math.PI * 2); c.stroke();
  },
};

// Energy shield bubble: translucent team-coloured dome with a drifting hex lattice, a bright
// rim, a glassy highlight, and a white flash when it blocks a hit.
function energyShield(c, b) {
  const r = b.r ?? 2;
  const col = b.color;
  const g = c.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
  g.addColorStop(0, alpha(col, 0.04));
  g.addColorStop(0.75, alpha(col, 0.14));
  g.addColorStop(1, alpha(col, 0.38));
  glowOn(c, col, 22);
  disc(c, 0, 0, r, g, alpha(col, 0.95), 0.09);
  glowOff(c);
  c.save();
  c.beginPath(); c.arc(0, 0, r * 0.97, 0, Math.PI * 2); c.clip();
  // Hex lattice, slowly drifting upward.
  const hs = 0.42;
  const dy = (b.age * 0.25) % (hs * Math.sqrt(3));
  c.strokeStyle = alpha('#ffffff', 0.16); c.lineWidth = 0.035;
  c.beginPath();
  for (let row = -8; row <= 8; row++) {
    for (let col2 = -6; col2 <= 6; col2++) {
      const cx = col2 * hs * 1.5, cy = row * hs * Math.sqrt(3) + (col2 % 2 ? hs * Math.sqrt(3) / 2 : 0) + dy;
      if (Math.hypot(cx, cy) > r + hs) continue;
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const x = cx + Math.cos(a) * hs * 0.95, y = cy + Math.sin(a) * hs * 0.95;
        if (k) c.lineTo(x, y); else c.moveTo(x, y);
      }
    }
  }
  c.stroke();
  // A shimmer band sweeping across.
  const sweep = ((b.age * 0.6) % 1.6 - 0.3) * 2 * r - r;
  const sg = c.createLinearGradient(sweep - 0.5, sweep - 0.5, sweep + 0.5, sweep + 0.5);
  sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.18)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = sg; c.fillRect(-r, -r, 2 * r, 2 * r);
  if (b.flash > 0) { c.fillStyle = `rgba(255,255,255,${Math.min(0.6, b.flash * 4)})`; c.fillRect(-r, -r, 2 * r, 2 * r); }
  c.restore();
  // Glassy highlight on the upper left, and a thin inner rim.
  c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 0.07; c.lineCap = 'round';
  c.beginPath(); c.arc(0, 0, r * 0.84, Math.PI * 0.58, Math.PI * 0.86); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.03;
  c.beginPath(); c.arc(0, 0, r * 0.93, 0, Math.PI * 2); c.stroke();
}

// Ice Mountain: a faceted glacier peak (lit and shaded faces, snow cap, crevasse lines,
// twinkling glints, frosty mist at the base) that rises out of the ground when it appears.
function iceMountain(c, b) {
  const [, [bw], [, h]] = b.o.poly; // poly: base left, base right, peak
  const rise = Math.min(1, b.age / 0.22);
  c.scale(1, 0.25 + 0.75 * (1 - (1 - rise) * (1 - rise)) + Math.sin(Math.min(1, b.age / 0.35) * Math.PI) * 0.06);
  const P = (x, y) => [x * bw, y * h]; // normalised -1..1 across the base, 0..1 up
  const path = (pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  const peak = P(0, 1), ridgeFoot = P(0.18, 0);
  // Silhouette with a soft cold glow.
  glowOn(c, '#9feaff', 26);
  path([P(-1, 0), P(1, 0), peak]); c.fillStyle = '#7cc8ec'; c.fill();
  glowOff(c);
  // Lit left face and shaded right face, split along the main ridge.
  let g = c.createLinearGradient(-bw, 0, 0, h);
  g.addColorStop(0, '#bfeeff'); g.addColorStop(0.6, '#e6faff'); g.addColorStop(1, '#ffffff');
  path([P(-1, 0), ridgeFoot, peak]); c.fillStyle = g; c.fill();
  g = c.createLinearGradient(bw, 0, 0, h);
  g.addColorStop(0, '#2f7fbf'); g.addColorStop(0.55, '#5aa9de'); g.addColorStop(1, '#a8e2fb');
  path([ridgeFoot, P(1, 0), peak]); c.fillStyle = g; c.fill();
  // Lesser peaks in front, each with its own lit / shaded faces.
  for (const [x0, x1, top, ridge] of [[-0.85, -0.05, 0.42, -0.42], [0.25, 0.95, 0.34, 0.62]]) {
    const tp = P(ridge, top), base = P((x0 + x1) / 2 + 0.08, 0);
    path([P(x0, 0), base, tp]); c.fillStyle = 'rgba(222,248,255,0.92)'; c.fill();
    path([base, P(x1, 0), tp]); c.fillStyle = 'rgba(72,150,208,0.9)'; c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 0.04;
    c.beginPath(); c.moveTo(...tp); c.lineTo(...base); c.stroke();
  }
  // Snow cap with a jagged hem.
  path([P(-0.3, 0.68), P(-0.17, 0.62), P(-0.07, 0.7), P(0.04, 0.6), P(0.13, 0.67), P(0.24, 0.63), peak]);
  c.fillStyle = '#ffffff'; c.fill();
  // Ridge and crevasse lines.
  c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 0.05; c.lineCap = 'round';
  c.beginPath(); c.moveTo(...peak); c.lineTo(...ridgeFoot); c.stroke();
  c.strokeStyle = 'rgba(30,90,150,0.45)'; c.lineWidth = 0.035;
  c.beginPath();
  c.moveTo(...P(0.45, 0.35)); c.lineTo(...P(0.36, 0.22)); c.lineTo(...P(0.42, 0.1));
  c.moveTo(...P(-0.5, 0.28)); c.lineTo(...P(-0.38, 0.18));
  c.moveTo(...P(0.15, 0.5)); c.lineTo(...P(0.24, 0.4));
  c.stroke();
  // Outline.
  path([P(-1, 0), P(1, 0), peak]); c.strokeStyle = '#1d4f7a'; c.lineWidth = 0.07; c.lineJoin = 'round'; c.stroke();
  // Twinkling glints.
  for (const [x, y, ph] of [[-0.35, 0.45, 0], [0.12, 0.82, 1.7], [-0.62, 0.15, 3.1], [0.5, 0.22, 4.4]]) {
    const k = Math.max(0, Math.sin(b.age * 3 + ph));
    if (k < 0.2) continue;
    const [gx, gy] = P(x, y), sz = 0.22 * k;
    c.fillStyle = `rgba(255,255,255,${0.9 * k})`;
    c.beginPath(); c.moveTo(gx, gy + sz); c.lineTo(gx + sz * 0.22, gy); c.lineTo(gx, gy - sz); c.lineTo(gx - sz * 0.22, gy); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(gx - sz, gy); c.lineTo(gx, gy + sz * 0.22); c.lineTo(gx + sz, gy); c.lineTo(gx, gy - sz * 0.22); c.closePath(); c.fill();
  }
  // Frosty mist hugging the base; meltwater drips as it fades out.
  for (let i = 0; i < 5; i++) {
    const x = (-0.9 + i * 0.45) * bw + Math.sin(b.age * 1.5 + i) * 0.15;
    c.fillStyle = 'rgba(235,250,255,0.35)';
    c.beginPath(); c.ellipse(x, 0.05, 0.6, 0.22, 0, 0, Math.PI * 2); c.fill();
  }
  if (b.life < 0.8) {
    c.fillStyle = 'rgba(150,215,245,0.8)';
    for (let i = 0; i < 4; i++) {
      const x = (-0.6 + i * 0.4) * bw, y = h * (0.3 + 0.1 * (i % 2)) - ((b.age * 2 + i * 0.3) % 1) * h * 0.3;
      c.beginPath(); c.ellipse(x * (1 - y / h), y, 0.06, 0.1, 0, 0, Math.PI * 2); c.fill();
    }
  }
}

const SEGMENT = {
  pillar: { width: (z) => z.o.width * 2, color: (z) => alpha(z.color, 0.4), glow: true },
  wire: { width: () => 0.06, color: (z) => z.color, glow: true, jitter: true },
  windtrail: { width: (z) => z.o.width * 1.4, color: (z) => alpha(z.color, 0.45), glow: true },
  laser: { width: () => 0.18, color: (z) => z.color, glow: true },
  bolt: { width: () => 0.12, color: (z) => '#ffffff', glow: true, jitter: true },
};

// Katana Dragon: a serpentine eastern dragon whose body follows the projectile's trail, with
// scales, a gold dorsal crest and belly, a horned head, flowing whiskers and a glowing eye.
function drawDragon(c, e) {
  const pts = [...(e.trail ?? []), e.pos];
  const k = S * (e.ps ?? 1);
  const n = pts.length;
  if (n < 2) return;
  const width = (i) => (0.2 + 0.42 * Math.pow(i / (n - 1), 0.7)) * k;
  // body: back to front, overlapping scaled segments
  for (let i = 0; i < n - 1; i++) {
    const p = pts[i], q = pts[i + 1];
    const a = Math.atan2(q.y - p.y, q.x - p.x);
    const wv = width(i);
    // serpentine sway across the path, fading to nothing at the head
    const sway = Math.sin(i * 0.55 - e.age * 9) * 0.55 * k * (1 - i / (n - 1));
    c.save(); c.translate(p.x - Math.sin(a) * sway, p.y + Math.cos(a) * sway); c.rotate(a);
    disc(c, 0, 0, wv, i % 2 ? '#3a8cff' : '#2f78e6', O, 0.03 * k);
    c.fillStyle = '#ffd23c';
    c.beginPath(); c.ellipse(0, -wv * 0.55, wv * 0.7, wv * 0.32, 0, 0, Math.PI * 2); c.fill(); // belly
    c.fillStyle = '#ff9a2a';
    c.beginPath(); c.moveTo(-wv * 0.5, wv * 0.8); c.lineTo(0, wv * 1.45); c.lineTo(wv * 0.5, wv * 0.8); c.fill(); // crest
    c.restore();
  }
  // head
  // head faces the flight direction (the projectile body turns with its velocity)
  const h = pts[n - 1];
  const ang = e.body.getAngle();
  const hk = k * 1.9;
  c.save(); c.translate(h.x, h.y); c.rotate(ang); c.scale(hk, Math.cos(ang) < 0 ? -hk : hk);
  glowOn(c, '#5cc8ff', 18);
  c.fillStyle = '#3a8cff'; c.strokeStyle = O; c.lineWidth = 0.035;
  c.beginPath(); c.moveTo(-0.32, 0.3); c.quadraticCurveTo(0.2, 0.36, 0.62, 0.12); c.lineTo(0.66, -0.02); c.quadraticCurveTo(0.3, -0.12, 0.18, -0.26); c.quadraticCurveTo(-0.1, -0.3, -0.32, -0.22); c.closePath(); c.fill(); c.stroke();
  glowOff(c);
  // open jaw and teeth
  c.fillStyle = '#c8203a'; c.beginPath(); c.moveTo(0.18, -0.06); c.lineTo(0.62, -0.02); c.lineTo(0.5, -0.2); c.closePath(); c.fill();
  c.fillStyle = '#ffffff'; for (const x of [0.32, 0.44]) { c.beginPath(); c.moveTo(x, -0.05); c.lineTo(x + 0.04, -0.12); c.lineTo(x + 0.08, -0.04); c.fill(); }
  // horns and mane
  c.fillStyle = '#ffd23c';
  c.beginPath(); c.moveTo(-0.1, 0.28); c.quadraticCurveTo(-0.35, 0.6, -0.62, 0.62); c.quadraticCurveTo(-0.32, 0.42, -0.22, 0.24); c.fill(); c.stroke();
  c.fillStyle = '#ff9a2a';
  for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-0.3 + i * 0.05, 0.22); c.lineTo(-0.6 - i * 0.08, 0.1 - i * 0.12 + Math.sin(e.age * 12 + i) * 0.04); c.lineTo(-0.28 + i * 0.05, 0.05); c.fill(); }
  // eye
  glowOn(c, '#ffe23c', 10); disc(c, 0.22, 0.12, 0.06, '#ffe23c', O, 0.02); glowOff(c);
  disc(c, 0.235, 0.12, 0.025, O, null);
  // whiskers trailing back
  c.strokeStyle = '#ffd23c'; c.lineWidth = 0.03;
  for (const s of [1, -1]) {
    c.beginPath(); c.moveTo(0.5, 0.05 * s);
    c.bezierCurveTo(0.2, 0.3 * s + Math.sin(e.age * 9) * 0.1, -0.3, 0.1 * s, -0.75, 0.25 * s + Math.sin(e.age * 9 + 1) * 0.12);
    c.stroke();
  }
  c.restore();
}

// Projectile art in its own frame (origin at the projectile, x along its rotation, units of
// CHAR_SCALE × its size): what fxArt.projectile draws after placing it. The dragon is drawn in
// world space by fxArt.projectile itself.
// Pickaxe blocks in the pickaxe's pixel style: an 8×8 grid of shaded cells.
const cellHash = (i, j, k) => { const v = Math.sin(i * 12.9898 + j * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
function pixelBlock(c, b, w, h) {
  const N = 8, cw = w / N, ch = h / N;
  const team = b.owner?.color ?? '#ffffff';
  const cell = (i, j, col) => { c.fillStyle = col; c.fillRect(-w / 2 + i * cw, -h / 2 + j * ch, cw + 0.002, ch + 0.002); };
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const r = cellHash(i, j, b.style.length);
      let col;
      if (b.style === 'stone') col = r < 0.3 ? '#7d838b' : r < 0.75 ? '#8d939b' : '#a3a9b1';
      else if (b.style === 'piston') col = j >= N - 2 ? (r < 0.5 ? '#c8935a' : '#b07a44') : r < 0.4 ? '#7d838b' : '#8d939b';
      else col = j >= 3 && j <= 4 ? '#f4f4f4' : r < 0.5 ? '#d8343a' : '#c22a30';
      cell(i, j, col);
    }
  }
  if (b.style === 'tnt') {
    // "TNT" in pixels across the white band
    c.fillStyle = O;
    const px = cw * 0.5;
    const glyphs = ['111 010 010', '101 111 101', '111 010 010']; // T N T (3×3 each)
    glyphs.forEach((g, k) => g.split(' ').forEach((row, y) => [...row].forEach((v, x) => { if (v === '1') c.fillRect(-w / 2 + cw * 1 + k * px * 4 + x * px, -h / 2 + ch * 3 + y * (ch * 2 / 3), px, ch * 2 / 3); })));
    // fuse on top
    c.fillStyle = '#5a4a3a'; c.fillRect(-cw * 0.25, h / 2, cw * 0.5, ch * 0.9);
    c.fillStyle = Math.random() < 0.5 ? '#ffe23c' : '#ff8a2a'; c.fillRect(-cw * 0.3, h / 2 + ch * 0.9, cw * 0.6, ch * 0.45);
  }
  if (b.style === 'piston') {
    // the pushing face in the owner's colour, on the side it moves toward
    const dir = Math.sign(b.o?.vel?.x ?? 1) || 1;
    c.fillStyle = team; c.fillRect(dir > 0 ? w / 2 - cw : -w / 2, -h / 2 + ch, cw, h - ch * 2);
  }
  if (b.style === 'stone') {
    // team-coloured spike underneath
    c.fillStyle = team;
    c.beginPath(); c.moveTo(-cw * 1.5, -h / 2); c.lineTo(0, -h / 2 - ch * 3); c.lineTo(cw * 1.5, -h / 2); c.fill();
  }
  c.strokeStyle = O; c.lineWidth = 0.05; c.strokeRect(-w / 2, -h / 2, w, h);
}

// v36: the Olympus set's ability art (fxArtOlympus.js).
Object.assign(PROJ, OLY_PROJ);
Object.assign(ZONE, OLY_ZONE);
// v37: the Garden set's (fxArtGarden.js).
Object.assign(PROJ, GARDEN_PROJ);
Object.assign(ZONE, GARDEN_ZONE);
const SEG_ART = { ...OLY_SEG, ...GARDEN_SEG };

export function projectileBody(c, e) {
  (PROJ[e.style] ?? PROJ.orb)(c, e);
}

export const fxArt = {
  projectile(c, e) {
    if (e.style === 'dragon') { drawDragon(c, e); return; }
    if (e.trail?.length) trail(c, e);
    // Yoyo: the string back to the thrower's hand.
    const from = e.stringFrom;
    if (from) { c.strokeStyle = 'rgba(244,244,244,0.9)'; c.lineWidth = 0.04 * S; c.beginPath(); c.moveTo(from.x, from.y); c.lineTo(e.pos.x, e.pos.y); c.stroke(); }
    const p = e.pos;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(e.body.getAngle());
    c.scale(S * (e.ps ?? 1), S * (e.ps ?? 1));
    (PROJ[e.style] ?? PROJ.orb)(c, e);
    c.restore();
  },

  zone(c, z) {
    if (z.style === 'none') return;
    const o = z.o;
    if (o.seg) {
      const [a, b] = o.seg.map((f) => (typeof f === 'function' ? f() : f));
      if (SEG_ART[z.style]) { SEG_ART[z.style](c, z, a, b); return; }
      const st = SEGMENT[z.style] ?? SEGMENT.wire;
      if (st.glow) glowOn(c, z.color, 16);
      c.strokeStyle = st.color(z);
      c.lineWidth = st.width(z) * S;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(a.x, a.y);
      if (st.jitter) {
        for (let i = 1; i < 8; i++) { const t = i / 8; c.lineTo(a.x + (b.x - a.x) * t + (Math.random() - 0.5) * 0.25, a.y + (b.y - a.y) * t + (Math.random() - 0.5) * 0.25); }
      }
      c.lineTo(b.x, b.y);
      c.stroke();
      glowOff(c);
      return;
    }
    const p = z.pos;
    if (o.cone) {
      const dir = typeof o.cone.dir === 'function' ? o.cone.dir() : o.cone.dir;
      const a = Math.atan2(dir.y, dir.x);
      const flicker = 0.25 + Math.random() * 0.35;
      c.fillStyle = alpha(z.color, flicker);
      c.beginPath(); c.moveTo(p.x, p.y); c.arc(p.x, p.y, o.cone.range * S, a - o.cone.angle, a + o.cone.angle); c.closePath(); c.fill();
      return;
    }
    const r = typeof o.r === 'function' ? o.r(z) : o.r ?? 2;
    c.save();
    c.translate(p.x, p.y);
    c.scale(S, S);
    if (z.delay > 0 && z.style !== 'tornado') c.globalAlpha = 0.4;
    (ZONE[z.style] ?? ZONE.ring)(c, z, r);
    c.restore();
  },

  barrier(c, b) {
    const p = b.pos;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(b.body.getAngle());
    c.scale(S, S);
    const fade = Math.min(1, b.life * 2);
    c.globalAlpha = fade;
    if (b.style === 'energyshield') { energyShield(c, b); c.restore(); return; }
    if (b.o.poly && b.style === 'ice') { iceMountain(c, b); c.restore(); return; }
    if (b.o.poly) {
      c.beginPath(); b.o.poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
      c.fillStyle = alpha('#bff4ff', 0.85); c.fill(); c.strokeStyle = '#5cb8d8'; c.lineWidth = 0.06; c.stroke();
      c.restore();
      return;
    }
    const w = b.w, h = b.h;
    if (b.style === 'hay') { drawBale(c, w, h); c.restore(); return; }
    if (b.style === 'anvil') { drawAnvil(c, w, h, b.owner?.color); c.restore(); return; }
    if (b.style === 'stone' || b.style === 'piston' || b.style === 'tnt') { pixelBlock(c, b, w, h); c.restore(); return; }
    const fills = { stone: '#8d939b', piston: '#a87a4a', tnt: '#d8343a', steel: '#9aa3ad', crate: '#a0703c', prison: alpha(b.color, 0.55), energy: alpha(b.color, 0.6), wall: alpha(b.color, 0.6) };
    if (b.style === 'energy' || b.style === 'prison') glowOn(c, b.color, 16);
    c.fillStyle = fills[b.style] ?? fills.wall;
    c.fillRect(-w / 2, -h / 2, w, h);
    c.strokeStyle = O; c.lineWidth = 0.05; c.strokeRect(-w / 2, -h / 2, w, h);
    glowOff(c);
    if (b.style === 'tnt') { c.fillStyle = '#ffffff'; c.fillRect(-w / 2, -0.12, w, 0.24); c.fillStyle = O; c.fillRect(-0.25, -0.06, 0.5, 0.12); }
    if (b.style === 'crate') { c.strokeStyle = '#6a4626'; c.lineWidth = 0.06; c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(w / 2, h / 2); c.moveTo(w / 2, -h / 2); c.lineTo(-w / 2, h / 2); c.stroke(); }
    if (b.style === 'stone') { c.fillStyle = b.owner.color; c.beginPath(); c.moveTo(-0.2, -h / 2); c.lineTo(0, -h / 2 - 0.35); c.lineTo(0.2, -h / 2); c.fill(); }
    if (b.style === 'piston') { c.fillStyle = b.owner.color; c.fillRect(w / 2 - 0.15, -0.15, 0.3, 0.3); }
    c.restore();
  },

  tether(c, t) {
    const a = t.a(), b = t.b();
    if (t.color === CHAIN) {
      const line = (w, col, segs) => { c.lineCap = 'round'; c.lineWidth = w * S; c.strokeStyle = col; c.beginPath(); for (const [p, q] of segs) { c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); } c.stroke(); };
      line(0.2, O, [[a, b]]);
      line(0.1, CHAIN, chainLinks(a, b));
      return;
    }
    c.strokeStyle = t.color;
    c.lineWidth = 0.06 * S;
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  },

  summon(c, s) {
    const p = s.pos;
    c.save();
    c.translate(p.x, p.y);
    c.scale(S, S);
    summonBody(c, s);
    c.restore();
  },
};

// Summon art in its own frame (origin at the summon, units of CHAR_SCALE): fxArt.summon, and the
// PixiJS renderer, which draws each summon into its own sprite.
export function summonBody(c, s) {
  if (GARDEN_SUMMON[s.style]) { GARDEN_SUMMON[s.style](c, s); return; }
  switch (s.style) {
    case 'cursor': {
      const k = s.data.flash > 0 ? 0.85 : 1;
      c.scale(k, k);
      c.fillStyle = '#ffffff'; c.strokeStyle = O; c.lineWidth = 0.05;
      c.beginPath(); c.moveTo(0, 0.4); c.lineTo(0, -0.25); c.lineTo(0.14, -0.12); c.lineTo(0.26, -0.38); c.lineTo(0.34, -0.33); c.lineTo(0.22, -0.08); c.lineTo(0.4, -0.08); c.closePath(); c.fill(); c.stroke();
      break;
    }
    case 'grabber': {
      c.fillStyle = '#ffffff'; c.strokeStyle = O; c.lineWidth = 0.05;
      c.beginPath(); c.roundRect(-0.3, -0.3, 0.6, 0.5, 0.15); c.fill(); c.stroke();
      for (const x of [-0.2, -0.07, 0.06, 0.19]) { c.beginPath(); c.roundRect(x - 0.05, 0.15, 0.1, 0.25, 0.05); c.fill(); c.stroke(); }
      break;
    }
    case 'snowman': {
      const k = s.data.size ?? 1;
      c.scale(k, k);
      const face = (s.data.vx ?? 0) < 0 ? -1 : 1;
      // Three stacked snowballs, coal buttons and eyes, carrot nose, scarf in the owner's colour.
      disc(c, 0, -0.32, 0.42, '#f4fbff'); disc(c, 0, 0.22, 0.32, '#f4fbff'); disc(c, 0, 0.66, 0.22, '#f4fbff');
      for (const y of [-0.2, -0.38]) disc(c, 0, y, 0.035, O, null);
      disc(c, 0.07 * face - 0.06, 0.71, 0.03, O, null); disc(c, 0.07 * face + 0.06, 0.71, 0.03, O, null);
      c.fillStyle = '#ff9a2a'; c.beginPath(); c.moveTo(0.04 * face, 0.66); c.lineTo(0.26 * face, 0.62); c.lineTo(0.04 * face, 0.6); c.fill();
      c.fillStyle = s.owner.color; c.fillRect(-0.24, 0.42, 0.48, 0.09); c.fillRect(0.08 * face, 0.27, 0.09, 0.17);
      c.fillStyle = '#2a2e38'; c.fillRect(-0.18, 0.84, 0.36, 0.05); c.fillRect(-0.12, 0.88, 0.24, 0.16);
      c.strokeStyle = '#7a4524'; c.lineWidth = 0.05;
      const swing = Math.sin(s.age * 6) * 0.3;
      const throwArm = (s.data.arm ?? 0) > 0 ? 0.9 : 0;
      c.beginPath(); c.moveTo(-0.3 * face, 0.22); c.lineTo(-0.66 * face, 0.4 + swing); c.moveTo(0.3 * face, 0.22); c.lineTo(0.66 * face, 0.4 - swing + throwArm); c.stroke();
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(-0.5, 1.12, 1, 0.12);
      c.fillStyle = '#35d84a'; c.fillRect(-0.5, 1.12, Math.max(0, s.hp / s.maxHp), 0.12);
      break;
    }
    case 'cloud': {
      for (const [x, y, r] of [[-0.5, 0, 0.45], [0, 0.15, 0.55], [0.5, 0, 0.45], [0, -0.15, 0.45]]) disc(c, x, y, r, '#5a6478', null);
      disc(c, 0, -0.05, 0.3, '#7a849a', null);
      break;
    }
    case 'springtrap': {
      c.rotate(Math.sin(s.age * 2) * 0.2);
      drawWeaponArt(c, 'spring', s.owner.color, '#b06bff', s.age);
      break;
    }
    case 'rosebud': {
      // Rose's planted rose: a closed bud while it arms, then open and pulsing, ready to leap.
      const open = s.data.primed ? 1 : 0;
      const sway = Math.sin(s.age * 3) * 0.08;
      c.scale(2, 2); // (2× the v23 size)
      c.rotate(sway);
      c.strokeStyle = '#4f7a3a'; c.lineWidth = 0.07; c.beginPath(); c.moveTo(0, -0.35); c.quadraticCurveTo(0.06, -0.05, 0, 0.25); c.stroke();
      c.fillStyle = '#8fae5e';
      c.beginPath(); c.ellipse(0.12, -0.12, 0.12, 0.05, -0.5, 0, Math.PI * 2); c.fill();
      if (open) { glowOn(c, '#ff4f7a', 10 + Math.sin(s.age * 8) * 6); disc(c, 0, 0.38, 0.24, '#d8323c', O, 0.035); glowOff(c); disc(c, 0, 0.38, 0.13, '#a01e2a', null); }
      else {
        c.fillStyle = '#d8323c'; c.strokeStyle = O; c.lineWidth = 0.03;
        c.beginPath(); c.moveTo(-0.1, 0.24); c.quadraticCurveTo(-0.12, 0.45, 0, 0.55); c.quadraticCurveTo(0.12, 0.45, 0.1, 0.24); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#3d5e2c'; c.beginPath(); c.moveTo(-0.11, 0.22); c.lineTo(0, 0.34); c.lineTo(0.11, 0.22); c.fill();
      }
      break;
    }
    case 'owl': {
      drawOwl(c, s.age, (s.data?.vx ?? s.v?.x ?? 1) < 0 ? -1 : 1);
      break;
    }
    case 'turret': {
      const rings = ['#ffffff', '#ff8fd0', '#ff9a2a', '#ff3c3c'];
      const hits = Math.max(0, s.maxHp - s.hp);
      const aim = s.data.aim ?? { x: 1, y: 0 };
      c.save(); c.rotate(Math.atan2(aim.y, aim.x));
      c.fillStyle = '#3a3d43'; c.fillRect(0, -0.09, 0.6, 0.18); c.restore();
      disc(c, 0, 0, 0.45, '#6c7380');
      disc(c, 0, 0, 0.34, null, rings[Math.min(3, hits)], 0.1);
      disc(c, 0, 0, 0.14, s.owner.color, null);
      break;
    }
    default:
      disc(c, 0, 0, 0.4, s.color);
  }
}
