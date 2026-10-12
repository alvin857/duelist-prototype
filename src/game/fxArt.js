import { CHAR_SCALE as S } from './constants.js';
import { drawWeaponArt } from './weaponArt.js';

// Drawing for ability entities (world coordinates, y up). Styles are keyed by the `style`
// strings used in weapons/*.js.
const O = '#141826';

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
  c.lineWidth = (e.r ?? 0.2) * 1.2 * S;
  c.lineCap = 'round';
  c.stroke();
}

const PROJ = {
  orb(c, e) { glowOn(c, e.color); disc(c, 0, 0, e.r, e.color, null); disc(c, 0, 0, e.r * 0.5, '#ffffff', null); glowOff(c); },
  bubble(c, e) { disc(c, 0, 0, e.r, alpha(e.color, 0.35), e.color, 0.05); disc(c, -e.r * 0.35, e.r * 0.35, e.r * 0.2, 'rgba(255,255,255,0.7)', null); },
  lightning(c, e) {
    glowOn(c, e.color);
    c.strokeStyle = e.color; c.lineWidth = 0.08; c.beginPath(); c.moveTo(-0.6, 0);
    for (let i = 1; i <= 6; i++) c.lineTo(-0.6 + i * 0.2, (Math.random() - 0.5) * 0.3);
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
  soul(c, e) { glowOn(c, e.color, 18); disc(c, 0, 0, e.r, alpha(e.color, 0.8), null); disc(c, 0.08, 0.06, 0.06, '#ffffff', null); glowOff(c); },
  wave(c, e) { c.strokeStyle = e.color; c.lineWidth = 0.1; for (const k of [0.6, 0.85, 1]) { c.beginPath(); c.arc(-e.r, 0, e.r * k, -0.9, 0.9); c.stroke(); } },
  thrust(c, e) { glowOn(c, e.color); c.fillStyle = alpha(e.color, 0.6); c.fillRect(-0.6, -0.08, 1.2, 0.16); glowOff(c); },
  bullet(c, e) { c.fillStyle = e.color ?? '#ffe8a0'; c.fillRect(-0.18, -0.05, 0.36, 0.1); },
  bomb(c, e) { disc(c, 0, 0, e.r, e.color ?? '#30343e'); disc(c, -e.r * 0.3, e.r * 0.3, e.r * 0.2, 'rgba(255,255,255,0.4)', null); glowOn(c, '#ffb02e'); disc(c, 0, e.r + 0.08, 0.06, Math.random() > 0.5 ? '#ffe23c' : '#ff6a2a', null); glowOff(c); },
  megabomb(c, e) { glowOn(c, e.color, 22); disc(c, 0, 0, e.r, '#2a6bd8'); disc(c, 0, 0, e.r * 0.6, alpha('#9ff3ff', 0.7), null); glowOff(c); },
  banana(c) { c.beginPath(); c.arc(0, -0.15, 0.3, 0.3, Math.PI - 0.3); c.strokeStyle = O; c.lineWidth = 0.18; c.stroke(); c.strokeStyle = '#ffe23c'; c.lineWidth = 0.12; c.stroke(); },
  chakram(c, e) { disc(c, 0, 0, e.r, '#b9c4cf'); disc(c, 0, 0, e.r * 0.55, e.owner.color); disc(c, 0, 0, e.r * 0.2, O, null); },
  card(c, e) { c.fillStyle = '#ffffff'; c.strokeStyle = O; c.lineWidth = 0.03; c.fillRect(-0.15, -0.1, 0.3, 0.2); c.strokeRect(-0.15, -0.1, 0.3, 0.2); c.fillStyle = e.color; c.fillRect(-0.1, -0.06, 0.2, 0.12); },
  arrow(c, e) { c.strokeStyle = '#8a5a34'; c.lineWidth = 0.05; c.beginPath(); c.moveTo(-0.35, 0); c.lineTo(0.3, 0); c.stroke(); c.fillStyle = '#d0d6dc'; c.beginPath(); c.moveTo(0.42, 0); c.lineTo(0.28, 0.07); c.lineTo(0.28, -0.07); c.fill(); c.fillStyle = e.owner.color; c.fillRect(-0.38, -0.06, 0.12, 0.12); },
  kunai(c, e) { c.fillStyle = '#d0d6dc'; c.beginPath(); c.moveTo(0.28, 0); c.lineTo(0.05, 0.06); c.lineTo(0.05, -0.06); c.fill(); c.fillStyle = '#1b1b22'; c.fillRect(-0.25, -0.03, 0.3, 0.06); c.fillStyle = e.color; c.fillRect(-0.2, -0.04, 0.1, 0.08); disc(c, -0.28, 0, 0.05, null, '#9aa3ad', 0.02); },
  net(c) { c.strokeStyle = '#e8e8e8'; c.lineWidth = 0.025; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 0.2, -0.45); c.lineTo(i * 0.2, 0.45); c.stroke(); c.beginPath(); c.moveTo(-0.7, i * 0.14); c.lineTo(0.7, i * 0.14); c.stroke(); } },
  football(c, e) { drawWeaponArt(c, 'football', e.owner.color, null, e.age); },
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
  wind(c, e) { c.strokeStyle = e.color; c.lineWidth = 0.06; for (const k of [-0.15, 0, 0.15]) { c.beginPath(); c.moveTo(-0.4, k); c.quadraticCurveTo(0, k + 0.12, 0.35, k); c.stroke(); } },
};

const ZONE = {
  none() {},
  ring(c, z, r) { c.strokeStyle = alpha(z.color, 0.8); c.lineWidth = 0.08; c.setLineDash([0.3, 0.2]); disc(c, 0, 0, r, alpha(z.color, 0.12), alpha(z.color, 0.8), 0.08); c.setLineDash([]); },
  orbfill(c, z, r) { glowOn(c, z.color, 16); disc(c, 0, 0, r, alpha(z.color, 0.3), z.color, 0.06); glowOff(c); },
  bubblefill(c, z, r) { disc(c, 0, 0, r, alpha(z.color, 0.25), alpha('#ffffff', 0.8), 0.05); disc(c, -r * 0.4, r * 0.4, r * 0.15, 'rgba(255,255,255,0.6)', null); },
  foam(c, z, r) { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + z.age * 5; disc(c, Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, 0.25, alpha(z.color, 0.7), null); } },
  smoke(c, z, r) { for (let i = 0; i < 7; i++) { const a = i * 1.7 + z.age; disc(c, Math.cos(a) * r * 0.5, Math.sin(a * 1.3) * r * 0.4, r * 0.45, alpha(z.color, 0.22 * Math.min(1, z.life)), null); } },
  tornado(c, z) { if (z.delay > 0) { disc(c, 0, 0, 0.4, null, alpha(z.color, 0.6), 0.04); return; } c.strokeStyle = alpha(z.color, 0.75); c.lineWidth = 0.08; for (let i = 0; i < 6; i++) { const y = -1.4 + i * 0.6; const w = 0.4 + i * 0.25; c.beginPath(); c.ellipse(Math.sin(z.age * 8 + i) * 0.15, y, w, 0.15, 0, 0, Math.PI * 2); c.stroke(); } },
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
  whirlpool(c, z, r) { c.strokeStyle = alpha(z.color, 0.6); c.lineWidth = 0.08; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(0, 0, r * (0.4 + i * 0.25), z.age * 8 + i, z.age * 8 + i + 4); c.stroke(); } },
  portal(c, z) {
    const r = 0.8;
    glowOn(c, z.color, 20);
    c.beginPath(); c.ellipse(0, 0, r * 0.55, r, 0, 0, Math.PI * 2);
    c.fillStyle = z.linked ? '#05060a' : alpha(z.color, 0.35); c.fill();
    c.strokeStyle = z.color; c.lineWidth = 0.12; c.stroke();
    glowOff(c);
  },
  card(c, z) { PROJ.card(c, { color: z.color }); },
};

const SEGMENT = {
  pillar: { width: (z) => z.o.width * 2, color: (z) => alpha(z.color, 0.4), glow: true },
  wire: { width: () => 0.06, color: (z) => z.color, glow: true, jitter: true },
  windtrail: { width: (z) => z.o.width * 1.4, color: (z) => alpha(z.color, 0.25) },
  laser: { width: () => 0.18, color: (z) => z.color, glow: true },
  bolt: { width: () => 0.12, color: (z) => '#ffffff', glow: true, jitter: true },
};

export const fxArt = {
  projectile(c, e) {
    if (e.trail?.length) trail(c, e);
    const p = e.pos;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(e.body.getAngle());
    c.scale(S, S);
    (PROJ[e.style] ?? PROJ.orb)(c, e);
    c.restore();
  },

  zone(c, z) {
    if (z.style === 'none') return;
    const o = z.o;
    if (o.seg) {
      const [a, b] = o.seg.map((f) => (typeof f === 'function' ? f() : f));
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
    if (b.o.poly) {
      c.beginPath(); b.o.poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
      c.fillStyle = alpha('#bff4ff', 0.85); c.fill(); c.strokeStyle = '#5cb8d8'; c.lineWidth = 0.06; c.stroke();
      c.restore();
      return;
    }
    const w = b.w, h = b.h;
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
    c.strokeStyle = t.color;
    c.lineWidth = 0.06 * S;
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  },

  summon(c, s) {
    const p = s.pos;
    c.save();
    c.translate(p.x, p.y);
    c.scale(S, S);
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
        disc(c, 0, -0.25, 0.45, '#f4fbff'); disc(c, 0, 0.4, 0.3, '#f4fbff');
        disc(c, -0.1, 0.45, 0.04, O, null); disc(c, 0.1, 0.45, 0.04, O, null);
        c.fillStyle = '#ff9a2a'; c.beginPath(); c.moveTo(0, 0.38); c.lineTo(0.22, 0.35); c.lineTo(0, 0.32); c.fill();
        c.strokeStyle = '#7a4524'; c.lineWidth = 0.05;
        const swing = Math.sin(s.age * 6) * 0.5;
        c.beginPath(); c.moveTo(-0.35, 0); c.lineTo(-0.7, 0.2 + swing); c.moveTo(0.35, 0); c.lineTo(0.7, 0.2 - swing); c.stroke();
        c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(-0.5, 0.85, 1, 0.14);
        c.fillStyle = '#35d84a'; c.fillRect(-0.5, 0.85, Math.max(0, s.hp / s.maxHp), 0.14);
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
    c.restore();
  },
};
