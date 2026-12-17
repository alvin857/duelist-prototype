import { COSMETIC } from './catalog.js';

// Cosmetic art (v19), Canvas 2D in world units (y up), so the PixiJS renderer draws the same code
// natively through its vector layer (src/render/pixi/vector.js): paths, fills, strokes and
// gradients only (no clip, text or images).
//   drawCape    behind the body: a rope of points simulated here, per fighter, from frame to frame
//               (render-side only, like the swing trails; physics never sees it)
//   drawHat     on the head, in head units (radius 1, x towards where the fighter faces, y up)
//   drawGloves  on both hand tips
//   drawLooksTrail  particles shed while moving fast (trail cosmetics)
//   drawCharm   v29: a charm on a short string from the hip, swinging on its own rope
// p: a fighter or any view of one (engine, online, interpolated): parts, facing, looks, color.

const OUTLINE = '#141826';
const TAU = Math.PI * 2;

const lookOf = (p, slot) => COSMETIC[p.looks?.[slot]]?.look ?? null;
const facingOf = (p) => (p.facing < 0 ? -1 : 1);

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// hsl → 'rgb(r,g,b)' (h in degrees, s / l 0..100): the vector layer reads rgb() directly.
function hslRgb(h, sat, l) {
  h = ((h % 360) + 360) % 360; sat /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = sat * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return `rgb(${f(0)},${f(8)},${f(4)})`;
}

// A short burst every `period` s: 0 outside it, rising and falling 0 → 1 → 0 within it.
const pulse = (time, period, length, offset = 0) => {
  const t = ((time + offset) % period + period) % period;
  return t < length ? Math.sin((t / length) * Math.PI) : 0;
};

// ---- Hats ---------------------------------------------------------------------------------------

export function drawHat(ctx, p, time) {
  const look = lookOf(p, 'hat');
  const draw = look && HATS[look.hat];
  if (!draw) return;
  const head = p.parts.head;
  const c = head.body.getPosition();
  const r = head.def.radius;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(head.body.getAngle());
  ctx.scale(facingOf(p) * r, r);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.16;
  draw(ctx, look, time + (p.id ?? 0) * 0.77, p.alive === false ? '#8c8f99' : p.color);
  ctx.restore();
}

const fillStroke = (ctx, fill) => { ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };

// (the vector layer has no roundRect)
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}

function star(ctx, x, y, r, inner = 0.35, points = 4, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i / (points * 2)) * TAU - Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    ctx.lineTo(x + Math.cos(a) * rr, y - Math.sin(a) * rr);
  }
  ctx.closePath();
}

const HATS = {
  cap(ctx, look) {
    const col = look.color;
    // brim towards the front, then the dome over it
    ctx.beginPath();
    ctx.moveTo(0.2, 0.42); ctx.lineTo(1.95, 0.4);
    ctx.quadraticCurveTo(2.15, 0.52, 1.9, 0.66); ctx.lineTo(0.2, 0.7); ctx.closePath();
    fillStroke(ctx, shade(col, -0.3));
    ctx.beginPath();
    ctx.moveTo(-1.2, 0.42);
    ctx.bezierCurveTo(-1.25, 1.9, 1.25, 1.9, 1.2, 0.42);
    ctx.closePath();
    fillStroke(ctx, col);
    ctx.beginPath(); ctx.moveTo(0.05, 1.5); ctx.quadraticCurveTo(0.45, 1.05, 0.55, 0.45);
    ctx.lineWidth = 0.08; ctx.strokeStyle = shade(col, -0.35); ctx.stroke();
    ctx.lineWidth = 0.16; ctx.strokeStyle = OUTLINE;
    ctx.beginPath(); ctx.arc(-0.05, 1.52, 0.16, 0, TAU); fillStroke(ctx, shade(col, -0.15));
  },

  crown(ctx, look, time) {
    const g = ctx.createLinearGradient(0, 0.75, 0, 2.3);
    g.addColorStop(0, '#c98a06'); g.addColorStop(0.45, '#f5c518'); g.addColorStop(1, '#fff3a0');
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(-1.0, 0.8); ctx.lineTo(1.0, 0.8);
      ctx.lineTo(1.08, 2.0); ctx.lineTo(0.52, 1.45); ctx.lineTo(0, 2.25); ctx.lineTo(-0.52, 1.45); ctx.lineTo(-1.08, 2.0);
      ctx.closePath();
    };
    shape(); fillStroke(ctx, g);
    ctx.beginPath(); ctx.rect(-1.0, 0.8, 2.0, 0.42); fillStroke(ctx, '#e0a90e');
    for (const [x, y] of [[-1.08, 2.0], [0, 2.25], [1.08, 2.0]]) { ctx.beginPath(); ctx.arc(x, y, 0.15, 0, TAU); fillStroke(ctx, '#fff3a0'); }
    ctx.lineWidth = 0.08;
    for (const [x, col] of [[-0.55, '#2f8bff'], [0, '#ff2e4d'], [0.55, '#2fe08c']]) { ctx.beginPath(); ctx.arc(x, 1.01, 0.13, 0, TAU); fillStroke(ctx, col); }
    // Glint: every few seconds the crown flashes and a sparkle runs along it.
    const k = pulse(time, 2.6, 0.7);
    if (k > 0) {
      ctx.globalAlpha = 0.35 * k;
      shape(); ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.globalAlpha = 1;
      const t = ((time % 2.6) + 2.6) % 2.6 / 0.7;
      star(ctx, -1.0 + 2.0 * t, 1.35 + 0.5 * Math.sin(t * Math.PI), 0.55 * k, 0.22, 4, t);
      ctx.fillStyle = '#ffffff'; ctx.fill();
    }
  },

  pirate(ctx) {
    // tricorne: brim swept up front and back, crown between
    ctx.beginPath();
    ctx.moveTo(-1.95, 1.25);
    ctx.quadraticCurveTo(-1.5, 0.45, 0, 0.55);
    ctx.quadraticCurveTo(1.5, 0.45, 2.0, 1.3);
    ctx.quadraticCurveTo(1.35, 1.2, 1.05, 1.55);
    ctx.bezierCurveTo(0.8, 2.45, -0.8, 2.45, -1.05, 1.55);
    ctx.quadraticCurveTo(-1.35, 1.15, -1.95, 1.25);
    ctx.closePath();
    fillStroke(ctx, '#1d1f27');
    ctx.beginPath();
    ctx.moveTo(-1.95, 1.25); ctx.quadraticCurveTo(-1.5, 0.45, 0, 0.55); ctx.quadraticCurveTo(1.5, 0.45, 2.0, 1.3);
    ctx.lineWidth = 0.14; ctx.strokeStyle = '#e8b62c'; ctx.stroke();
    // skull and crossbones
    ctx.lineWidth = 0.15; ctx.strokeStyle = '#f2f2ea';
    ctx.beginPath(); ctx.moveTo(-0.05, 0.95); ctx.lineTo(0.75, 1.5); ctx.moveTo(-0.05, 1.5); ctx.lineTo(0.75, 0.95); ctx.stroke();
    ctx.beginPath(); ctx.arc(0.35, 1.38, 0.3, 0, TAU); ctx.fillStyle = '#f2f2ea'; ctx.fill();
    ctx.fillStyle = '#1d1f27';
    ctx.beginPath(); ctx.arc(0.25, 1.4, 0.08, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0.47, 1.4, 0.08, 0, TAU); ctx.fill();
  },

  pumpkin(ctx, look, time) {
    // covers the head; the carved face glows with a flickering candle
    ctx.beginPath(); ctx.moveTo(0.05, 1.2); ctx.quadraticCurveTo(0.15, 1.7, -0.25, 1.85);
    ctx.lineWidth = 0.32; ctx.strokeStyle = OUTLINE; ctx.stroke();
    ctx.lineWidth = 0.18; ctx.strokeStyle = '#4c8a2a'; ctx.stroke();
    ctx.lineWidth = 0.16; ctx.strokeStyle = OUTLINE;
    const g = ctx.createRadialGradient(0.3, 0.35, 0.1, 0, 0.1, 1.5);
    g.addColorStop(0, '#ffb347'); g.addColorStop(1, '#e8630f');
    ctx.beginPath(); ctx.ellipse(0, 0.1, 1.5, 1.32, 0, 0, TAU); fillStroke(ctx, g);
    ctx.lineWidth = 0.09; ctx.strokeStyle = '#b8480a';
    for (const k of [-0.75, 0.75]) { ctx.beginPath(); ctx.ellipse(0, 0.1, Math.abs(k), 1.28, 0, Math.PI * 0.5, Math.PI * 1.5, k > 0); ctx.stroke(); }
    const flick = 0.75 + 0.25 * Math.sin(time * 17) * Math.sin(time * 5.3);
    ctx.fillStyle = `rgba(255,${Math.round(196 + 40 * flick)},${Math.round(60 * flick)},${0.7 + 0.3 * flick})`;
    ctx.strokeStyle = '#7a2f05'; ctx.lineWidth = 0.07;
    const tri = (x, y) => { ctx.beginPath(); ctx.moveTo(x - 0.22, y - 0.16); ctx.lineTo(x + 0.22, y - 0.16); ctx.lineTo(x, y + 0.22); ctx.closePath(); ctx.fill(); ctx.stroke(); };
    tri(0.25, 0.42); tri(0.95, 0.42);
    ctx.beginPath();
    ctx.moveTo(0.0, -0.2); ctx.lineTo(0.25, -0.35); ctx.lineTo(0.45, -0.22); ctx.lineTo(0.65, -0.38); ctx.lineTo(0.85, -0.22); ctx.lineTo(1.2, -0.12);
    ctx.quadraticCurveTo(0.95, -0.85, 0.15, -0.65);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  },

  crab(ctx, look, time) {
    const red = '#e8402e', dark = '#a8251a';
    const snap = pulse(time, 3.1, 0.45);
    const open = 0.5 - 0.45 * Math.abs(Math.sin(snap * Math.PI * 3));
    // legs
    ctx.lineWidth = 0.12; ctx.strokeStyle = dark;
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(s * (0.45 + i * 0.2), 1.1); ctx.lineTo(s * (0.95 + i * 0.22), 0.95 - i * 0.12); ctx.lineTo(s * (1.05 + i * 0.22), 0.7 - i * 0.12); ctx.stroke();
    }
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.16;
    // claws on raised arms
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * 0.7, 1.3); ctx.quadraticCurveTo(s * 1.35, 1.45, s * 1.3, 2.0);
      ctx.lineWidth = 0.28; ctx.strokeStyle = OUTLINE; ctx.stroke();
      ctx.lineWidth = 0.14; ctx.strokeStyle = red; ctx.stroke();
      ctx.lineWidth = 0.16; ctx.strokeStyle = OUTLINE;
      ctx.save(); ctx.translate(s * 1.3, 2.05); ctx.scale(s, 1);
      ctx.beginPath(); ctx.ellipse(0, 0.1, 0.3, 0.24, 0, 0, TAU); fillStroke(ctx, red);
      ctx.save(); ctx.rotate(open); ctx.beginPath(); ctx.moveTo(0.05, 0.2); ctx.quadraticCurveTo(0.35, 0.55, 0.05, 0.62); ctx.quadraticCurveTo(0.12, 0.4, -0.05, 0.25); ctx.closePath(); fillStroke(ctx, red); ctx.restore();
      ctx.save(); ctx.rotate(-open * 0.6); ctx.beginPath(); ctx.moveTo(-0.15, 0.2); ctx.quadraticCurveTo(-0.3, 0.55, -0.05, 0.6); ctx.quadraticCurveTo(-0.08, 0.4, 0.0, 0.25); ctx.closePath(); fillStroke(ctx, red); ctx.restore();
      ctx.restore();
    }
    // body and eyes on stalks
    ctx.beginPath(); ctx.ellipse(0, 1.38, 0.98, 0.5, 0, 0, TAU); fillStroke(ctx, red);
    ctx.lineWidth = 0.08;
    for (const x of [-0.28, 0.32]) {
      ctx.beginPath(); ctx.moveTo(x, 1.75); ctx.lineTo(x, 2.05); ctx.strokeStyle = OUTLINE; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, 2.12, 0.15, 0, TAU); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 0.05, 2.12, 0.07, 0, TAU); ctx.fillStyle = OUTLINE; ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0.12, 1.25, 0.2, 0.2, Math.PI - 0.2, true); ctx.lineWidth = 0.07; ctx.strokeStyle = dark; ctx.stroke();
  },

  skiMask(ctx, look, time, skin) {
    ctx.beginPath(); ctx.arc(0, 0, 1.22, 0, TAU); fillStroke(ctx, '#23262f');
    ctx.lineWidth = 0.07; ctx.strokeStyle = '#3a3f4d';
    for (const x of [-0.75, -0.25, 0.25]) { ctx.beginPath(); ctx.moveTo(x, 1.05 - Math.abs(x) * 0.3); ctx.lineTo(x - 0.05, -1.0 + Math.abs(x) * 0.3); ctx.stroke(); }
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.1;
    // eye slit and mouth hole show the fighter's colour
    ctx.beginPath();
    ctx.moveTo(0.05, 0.5); ctx.lineTo(1.0, 0.5); ctx.quadraticCurveTo(1.18, 0.3, 1.0, 0.08); ctx.lineTo(0.05, 0.08);
    ctx.quadraticCurveTo(-0.08, 0.3, 0.05, 0.5); ctx.closePath();
    fillStroke(ctx, skin);
    ctx.fillStyle = '#ffffff';
    for (const x of [0.38, 0.8]) { ctx.beginPath(); ctx.arc(x, 0.29, 0.13, 0, TAU); ctx.fill(); }
    ctx.fillStyle = OUTLINE;
    for (const x of [0.43, 0.85]) { ctx.beginPath(); ctx.arc(x, 0.29, 0.06, 0, TAU); ctx.fill(); }
    ctx.beginPath(); ctx.ellipse(0.72, -0.45, 0.24, 0.16, 0, 0, TAU); fillStroke(ctx, skin);
  },

  // Over-ear headphones as in design-reference/headphones.jpg: a thick band rising from the ear cup
  // over the top of the head, and a big rounded cup with a cushion line along its front edge.
  headphones(ctx, look) {
    // band: up from the cup, over the top of the head, leaning a little toward the face
    ctx.beginPath();
    ctx.moveTo(-0.46, 0.3);
    ctx.lineTo(-0.44, 1.15);
    ctx.quadraticCurveTo(-0.42, 1.66, -0.02, 1.64);
    ctx.quadraticCurveTo(0.2, 1.6, 0.17, 1.3);
    ctx.lineTo(0.14, 0.3);
    ctx.closePath();
    fillStroke(ctx, look.color);
    ctx.beginPath(); ctx.moveTo(-0.25, 0.45); ctx.lineTo(-0.24, 1.18); ctx.quadraticCurveTo(-0.22, 1.42, -0.04, 1.44);
    ctx.lineWidth = 0.07; ctx.strokeStyle = look.trim; ctx.stroke();
    ctx.lineWidth = 0.16; ctx.strokeStyle = OUTLINE;
    // cup over the ear, cushion line along its front edge
    roundRect(ctx, -0.62, -0.62, 0.92, 1.2, 0.4);
    fillStroke(ctx, look.color);
    ctx.beginPath(); ctx.moveTo(0.14, -0.42); ctx.quadraticCurveTo(0.24, -0.02, 0.14, 0.38);
    ctx.lineWidth = 0.07; ctx.strokeStyle = look.trim; ctx.stroke();
  },

  catEars(ctx, look, time) {
    const twitch = pulse(time, 3.7, 0.35) * 0.35;
    const ear = (x, tilt, back) => {
      ctx.save(); ctx.translate(x, 0.9); ctx.rotate(tilt);
      ctx.beginPath(); ctx.moveTo(-0.42, 0); ctx.lineTo(0.02, 1.0); ctx.lineTo(0.42, 0); ctx.closePath();
      fillStroke(ctx, back ? '#1d1f27' : '#2b2e3a');
      if (!back) { ctx.beginPath(); ctx.moveTo(-0.22, 0.12); ctx.lineTo(0.02, 0.68); ctx.lineTo(0.22, 0.12); ctx.closePath(); ctx.fillStyle = '#ff9ec7'; ctx.fill(); }
      ctx.restore();
    };
    ear(-0.55, 0.35, true);
    ear(0.5, -0.3 - twitch, false);
  },

  plunger(ctx, look, time) {
    // stuck on with a wobble every few seconds
    const wob = Math.sin(time * 14) * 0.16 * pulse(time, 3.4, 0.9);
    ctx.save(); ctx.translate(0, 0.9); ctx.rotate(0.12 + wob); ctx.translate(0, -0.9);
    roundRect(ctx, -0.13, 1.2, 0.26, 2.05, 0.1); fillStroke(ctx, '#c8894a');
    ctx.beginPath(); ctx.arc(0, 3.28, 0.17, 0, TAU); fillStroke(ctx, '#a86d34');
    ctx.beginPath(); ctx.moveTo(-0.95, 0.82); ctx.bezierCurveTo(-0.95, 1.78, 0.95, 1.78, 0.95, 0.82); ctx.closePath(); fillStroke(ctx, '#c4232f');
    ctx.beginPath(); ctx.ellipse(0, 0.82, 1.02, 0.17, 0, 0, TAU); fillStroke(ctx, '#8f1620');
    ctx.beginPath(); ctx.moveTo(-0.55, 1.05); ctx.quadraticCurveTo(-0.5, 1.35, -0.25, 1.48);
    ctx.lineWidth = 0.08; ctx.strokeStyle = '#ff6b6b'; ctx.stroke();
    ctx.restore();
  },

  witch(ctx) {
    // crooked cone bending back, purple band, gold buckle, wide brim
    ctx.beginPath();
    ctx.moveTo(-1.05, 0.95);
    ctx.quadraticCurveTo(-0.55, 1.9, -0.45, 2.5);
    ctx.quadraticCurveTo(-0.6, 3.0, -1.3, 3.05);
    ctx.quadraticCurveTo(-0.15, 3.1, 0.1, 2.35);
    ctx.quadraticCurveTo(0.45, 1.6, 1.0, 0.95);
    ctx.closePath();
    fillStroke(ctx, '#2a2238');
    ctx.beginPath(); ctx.moveTo(-1.0, 1.0); ctx.lineTo(0.97, 1.0); ctx.lineTo(0.8, 1.34); ctx.lineTo(-0.82, 1.34); ctx.closePath(); fillStroke(ctx, '#8a4fd6');
    ctx.beginPath(); ctx.ellipse(0, 0.88, 1.95, 0.3, 0, 0, TAU); fillStroke(ctx, '#2a2238');
    ctx.beginPath(); ctx.rect(0.05, 1.02, 0.34, 0.3); ctx.lineWidth = 0.08; ctx.strokeStyle = '#f5c518'; ctx.stroke();
  },

  wizard(ctx) {
    ctx.beginPath();
    ctx.moveTo(-1.0, 0.95);
    ctx.quadraticCurveTo(-0.35, 2.0, 0.2, 3.15);
    ctx.quadraticCurveTo(0.42, 2.0, 1.0, 0.95);
    ctx.closePath();
    fillStroke(ctx, '#2f47c8');
    star(ctx, -0.1, 1.55, 0.24, 0.45, 5); ctx.fillStyle = '#ffd23f'; ctx.fill();
    star(ctx, 0.3, 2.2, 0.15, 0.45, 5); ctx.fill();
    ctx.beginPath(); ctx.arc(0.5, 1.3, 0.17, 0.6, 5.7); ctx.arc(0.58, 1.3, 0.13, 5.4, 0.9, true); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 0.9, 1.75, 0.27, 0, 0, TAU); fillStroke(ctx, '#24399e');
  },

  viking(ctx) {
    const horn = (s) => {
      ctx.beginPath();
      ctx.moveTo(s * 0.78, 1.15);
      ctx.quadraticCurveTo(s * 1.6, 1.2, s * 1.75, 2.2);
      ctx.quadraticCurveTo(s * 1.35, 1.65, s * 0.92, 1.62);
      ctx.closePath();
      fillStroke(ctx, '#f1e6c8');
    };
    horn(-1);
    const g = ctx.createLinearGradient(0, 0.5, 0, 1.9);
    g.addColorStop(0, '#7d8696'); g.addColorStop(1, '#d7dde6');
    ctx.beginPath(); ctx.moveTo(-1.18, 0.55); ctx.bezierCurveTo(-1.2, 2.0, 1.2, 2.0, 1.18, 0.55); ctx.closePath(); fillStroke(ctx, g);
    ctx.beginPath(); ctx.moveTo(-0.1, 1.62); ctx.quadraticCurveTo(0.5, 1.5, 0.78, 0.7);
    ctx.lineWidth = 0.14; ctx.strokeStyle = '#b8862a'; ctx.stroke();
    ctx.lineWidth = 0.16; ctx.strokeStyle = OUTLINE;
    roundRect(ctx, -1.27, 0.4, 2.54, 0.32, 0.12); fillStroke(ctx, '#b8862a');
    ctx.fillStyle = '#f2d27a';
    for (const x of [-0.85, -0.3, 0.25, 0.8]) { ctx.beginPath(); ctx.arc(x, 0.56, 0.07, 0, TAU); ctx.fill(); }
    horn(1);
  },

  chef(ctx) {
    const puffs = [[-0.62, 1.62, 0.55], [0, 1.88, 0.68], [0.62, 1.62, 0.55]];
    ctx.lineWidth = 0.32;
    for (const [x, y, r] of puffs) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); }
    ctx.fillStyle = '#ffffff';
    for (const [x, y, r] of puffs) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
    ctx.fillRect(-0.95, 1.1, 1.9, 0.6);
    ctx.lineWidth = 0.16;
    roundRect(ctx, -0.98, 0.72, 1.96, 0.55, 0.12); fillStroke(ctx, '#ffffff');
    ctx.strokeStyle = '#c9d2df'; ctx.lineWidth = 0.06;
    for (const x of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.moveTo(x, 0.82); ctx.lineTo(x, 1.18); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-0.3, 1.95); ctx.quadraticCurveTo(-0.1, 2.2, 0.2, 2.1); ctx.stroke();
  },

  cone(ctx) {
    roundRect(ctx, -1.22, 0.68, 2.44, 0.26, 0.08); fillStroke(ctx, '#d9561b');
    const half = (y) => 0.95 - ((y - 0.9) / (2.85 - 0.9)) * (0.95 - 0.18);
    ctx.beginPath(); ctx.moveTo(-0.95, 0.9); ctx.lineTo(-0.18, 2.85); ctx.quadraticCurveTo(0, 2.97, 0.18, 2.85); ctx.lineTo(0.95, 0.9); ctx.closePath();
    fillStroke(ctx, '#ff7a1f');
    ctx.fillStyle = '#ffffff';
    for (const [y0, y1] of [[1.3, 1.62], [2.0, 2.28]]) {
      ctx.beginPath(); ctx.moveTo(-half(y0), y0); ctx.lineTo(half(y0), y0); ctx.lineTo(half(y1), y1); ctx.lineTo(-half(y1), y1); ctx.closePath(); ctx.fill();
    }
  },

  // design-reference/Sprouttransparent.webp: a curved stem with two leaves, the right one bigger
  sprout(ctx, look, time) {
    ctx.save(); ctx.translate(0, 1.1); ctx.rotate(Math.sin(time * 2.3) * 0.12); ctx.translate(0, -1.1);
    const stem = () => { ctx.beginPath(); ctx.moveTo(0, 1.05); ctx.quadraticCurveTo(0.18, 1.7, -0.04, 2.3); };
    stem(); ctx.lineWidth = 0.32; ctx.strokeStyle = OUTLINE; ctx.stroke();
    stem(); ctx.lineWidth = 0.17; ctx.strokeStyle = '#6b9a35'; ctx.stroke();
    ctx.lineWidth = 0.14; ctx.strokeStyle = OUTLINE;
    const leaf = (tipX, tipY, ctrl) => {
      ctx.beginPath(); ctx.moveTo(-0.04, 2.25);
      ctx.quadraticCurveTo(ctrl[0], ctrl[1], tipX, tipY);
      ctx.quadraticCurveTo(ctrl[2], ctrl[3], -0.04, 2.25);
      ctx.closePath();
    };
    const g = ctx.createLinearGradient(-0.9, 2.2, 1.3, 2.9);
    g.addColorStop(0, '#2f6d1f'); g.addColorStop(1, '#8cc265');
    leaf(-0.95, 2.6, [-0.4, 3.0, -0.6, 2.25]); fillStroke(ctx, g);
    leaf(1.3, 2.75, [0.45, 3.25, 0.95, 2.05]); fillStroke(ctx, g);
    ctx.lineWidth = 0.05; ctx.strokeStyle = 'rgba(20, 60, 15, 0.6)';
    ctx.beginPath(); ctx.moveTo(0, 2.3); ctx.quadraticCurveTo(0.6, 2.65, 1.15, 2.72); ctx.stroke();
    ctx.restore();
  },

  glasses(ctx, look) {
    const arm = () => { ctx.beginPath(); ctx.moveTo(0.52, 0.4); ctx.lineTo(-0.3, 0.46); };
    arm(); ctx.lineWidth = 0.2; ctx.strokeStyle = OUTLINE; ctx.stroke();
    arm(); ctx.lineWidth = 0.1; ctx.strokeStyle = look.color; ctx.stroke();
    roundRect(ctx, 0.48, 0.1, 0.66, 0.46, 0.15);
    ctx.fillStyle = 'rgba(180, 225, 255, 0.4)'; ctx.fill();
    ctx.lineWidth = 0.2; ctx.strokeStyle = OUTLINE; ctx.stroke();
    ctx.lineWidth = 0.1; ctx.strokeStyle = look.color; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.62, 0.42); ctx.lineTo(0.78, 0.24);
    ctx.lineWidth = 0.05; ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; ctx.stroke();
  },

  starGlasses(ctx, look, time) {
    ctx.beginPath(); ctx.moveTo(0.5, 0.38); ctx.lineTo(-0.3, 0.46);
    ctx.lineWidth = 0.2; ctx.strokeStyle = OUTLINE; ctx.stroke();
    ctx.lineWidth = 0.1; ctx.strokeStyle = '#b04dff'; ctx.stroke();
    const g = ctx.createLinearGradient(0.5, 0.75, 1.1, -0.1);
    g.addColorStop(0, '#e6b3ff'); g.addColorStop(1, '#8a2be2');
    star(ctx, 0.84, 0.3, 0.46, 0.48, 5);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 0.14; ctx.strokeStyle = '#5a1696'; ctx.stroke();
    const k = pulse(time, 2.2, 0.5);
    if (k > 0) { star(ctx, 1.05, 0.55, 0.32 * k, 0.22, 4); ctx.fillStyle = '#ffffff'; ctx.fill(); }
  },

  fangs(ctx) {
    ctx.beginPath(); ctx.moveTo(0.35, -0.3); ctx.quadraticCurveTo(0.7, -0.42, 1.05, -0.3);
    ctx.lineWidth = 0.08; ctx.strokeStyle = '#7a0d1a'; ctx.stroke();
    ctx.lineWidth = 0.06; ctx.strokeStyle = OUTLINE;
    for (const x of [0.52, 0.86]) {
      ctx.beginPath(); ctx.moveTo(x - 0.1, -0.35); ctx.lineTo(x + 0.1, -0.35); ctx.lineTo(x, -0.7); ctx.closePath();
      fillStroke(ctx, '#ffffff');
    }
  },
};

// ---- Gloves -------------------------------------------------------------------------------------

// v35.5: look.cuff (a two-tone cuff), look.glove 'spikes' | 'gold' | 'flame' | 'storm' (animated with time).
export function drawGloves(ctx, p, time = 0) {
  const look = lookOf(p, 'gloves');
  if (!look) return;
  const dim = p.alive === false;
  const col = dim ? shade(look.color, -0.35) : look.color;
  ctx.save();
  ctx.lineCap = 'round';
  ['handR', 'handL'].forEach((name, side) => {
    const { body, def } = p.parts[name];
    const tip = body.getWorldPoint({ x: 0, y: -def.len / 2 });
    const cuff = body.getWorldPoint({ x: 0, y: -def.len / 2 + 0.2 });
    const dx = tip.x - cuff.x, dy = tip.y - cuff.y, dl = Math.hypot(dx, dy) || 1;
    const ux = dx / dl, uy = dy / dl; // along the hand, toward the tip
    if (look.glove === 'flame' && !dim) {
      // flickering tongues of fire rising off each fist (behind it)
      for (let k = 0; k < 5; k++) {
        const ph = time * 9 + k * 1.7 + side * 2.3;
        const h = 0.34 + 0.14 * Math.sin(ph);
        const ox = (k - 2) * 0.07;
        ctx.fillStyle = k % 2 ? '#ffd23f' : '#ff5a1f';
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.moveTo(tip.x + ox - 0.08, tip.y);
        ctx.quadraticCurveTo(tip.x + ox + Math.sin(ph) * 0.08, tip.y + h * 0.6, tip.x + ox + Math.sin(ph * 1.3) * 0.06, tip.y + h);
        ctx.quadraticCurveTo(tip.x + ox + 0.04, tip.y + h * 0.4, tip.x + ox + 0.08, tip.y);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (look.glove === 'storm' && !dim) {
      // a glow round each fist
      const g = ctx.createRadialGradient(tip.x, tip.y, 0.05, tip.x, tip.y, 0.55);
      g.addColorStop(0, 'rgba(127,232,255,0.55)'); g.addColorStop(1, 'rgba(127,232,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tip.x, tip.y, 0.55, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.36;
    ctx.beginPath(); ctx.moveTo(cuff.x, cuff.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    ctx.fillStyle = OUTLINE;
    ctx.beginPath(); ctx.arc(tip.x, tip.y, look.glove === 'gold' ? 0.27 : 0.24, 0, TAU); ctx.fill();
    ctx.strokeStyle = look.cuff ? (dim ? shade(look.cuff, -0.35) : look.cuff) : shade(col, -0.2); ctx.lineWidth = 0.24;
    ctx.beginPath(); ctx.moveTo(cuff.x, cuff.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    if (look.glove === 'gold') {
      const g = ctx.createLinearGradient(tip.x - 0.2, tip.y + 0.2, tip.x + 0.2, tip.y - 0.2);
      g.addColorStop(0, dim ? '#8a7a40' : '#fff3a8'); g.addColorStop(0.5, col); g.addColorStop(1, dim ? '#4a4020' : '#a8780a');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(tip.x, tip.y, 0.21, 0, TAU); ctx.fill();
      const glint = pulse(time, 2.4, 0.5, side * 1.2);
      if (glint > 0 && !dim) { ctx.fillStyle = '#ffffff'; star(ctx, tip.x - 0.06, tip.y + 0.07, 0.16 * glint, 0.3, 4, 0); ctx.fill(); }
    } else {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(tip.x, tip.y, 0.18, 0, TAU); ctx.fill();
    }
    if (look.glove === 'spikes') {
      // three silver studs across the knuckles
      for (const a of [-0.9, 0, 0.9]) {
        const c = Math.cos(a), s2 = Math.sin(a);
        const nx = ux * c - uy * s2, ny = ux * s2 + uy * c;
        const bx = tip.x + nx * 0.16, by = tip.y + ny * 0.16;
        ctx.beginPath(); ctx.moveTo(bx - ny * 0.07, by + nx * 0.07); ctx.lineTo(bx + nx * 0.16, by + ny * 0.16); ctx.lineTo(bx + ny * 0.07, by - nx * 0.07); ctx.closePath();
        ctx.fillStyle = dim ? '#7a808a' : '#d8dee6'; ctx.fill();
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.03; ctx.stroke();
      }
    }
    if (look.glove === 'storm' && !dim) {
      // little arcs of lightning jumping off the fist, re-rolled a few times a second
      const seed = Math.floor(time * 8) + side * 17;
      const rnd = (n) => { const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
      ctx.strokeStyle = '#e6fbff'; ctx.lineWidth = 0.045; ctx.lineJoin = 'round';
      for (let k = 0; k < 2; k++) {
        let a = rnd(k) * TAU, x = tip.x + Math.cos(a) * 0.2, y = tip.y + Math.sin(a) * 0.2;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let j = 1; j <= 3; j++) { a += (rnd(k * 7 + j) - 0.5) * 1.4; x += Math.cos(a) * 0.12; y += Math.sin(a) * 0.12; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(tip.x - 0.05, tip.y + 0.05, 0.06, 0, TAU); ctx.fill();
    }
  });
  ctx.restore();
}

// ---- Capes --------------------------------------------------------------------------------------
// A chain of points hanging from the neck (verlet integration with distance constraints), swept
// back as the fighter moves; it settles a little behind the back.

// Rope kinds: points, segment length, where it hangs from, and the steady push on each point
// (world units / s², on top of gravity) besides a flutter that grows down the rope.
const GRAVITY = -26;
const ROPES = {
  cape: {
    points: 8, seg: 0.36,
    anchor: (p, face) => { const { body, def } = p.parts.torsoUpper; return body.getWorldPoint({ x: -face * 0.16, y: def.len / 2 - 0.02 }); },
    push: (i, n, face) => [-face * 7, 0],
    flutter: 1.6,
  },
  // a cat's tail: rises from the hip and hooks over at the tip
  tail: {
    points: 7, seg: 0.24,
    anchor: (p, face) => { const { body, def } = p.parts.torsoLower; return body.getWorldPoint({ x: -face * 0.12, y: -def.len / 2 + 0.12 }); },
    push: (i, n, face) => [i >= n - 1 ? face * 6 : -face * 34, i < n / 2 ? 18 : 38],
    flutter: 3,
  },
  // a charm (v29): a short pendulum from the front of the hip, barely damped so it swings
  charm: {
    points: 5, seg: 0.15, damp: 0.993,
    anchor: (p, face) => { const { body, def } = p.parts.torsoLower; return body.getWorldPoint({ x: face * 0.17, y: -def.len / 2 + 0.14 }); },
    push: () => [0, 0],
    flutter: 0,
  },
};
const ropes = new WeakMap(); // fighter view → { [kind]: { pts, t } }

export function capeRope(p, time, kind = 'cape') {
  const R = ROPES[kind];
  const face = facingOf(p);
  const anchor = R.anchor(p, face);
  let all = ropes.get(p);
  if (!all) { all = {}; ropes.set(p, all); }
  let s = all[kind];
  if (!s || Math.hypot(s.pts[0].x - anchor.x, s.pts[0].y - anchor.y) > 4) {
    const pt = (i) => ({ x: anchor.x - face * 0.05 * i, y: anchor.y - R.seg * i });
    s = all[kind] = { pts: Array.from({ length: R.points }, (_, i) => ({ ...pt(i), px: pt(i).x, py: pt(i).y })), t: time };
  }
  const dt = Math.max(0, Math.min(1 / 30, time - s.t));
  s.t = time;
  if (dt > 0) {
    const steps = 2, h = dt / steps;
    const pts = s.pts, n = pts.length;
    for (let k = 0; k < steps; k++) {
      pts[0].x = pts[0].px = anchor.x; pts[0].y = pts[0].py = anchor.y;
      for (let i = 1; i < n; i++) {
        const q = pts[i];
        const damp = R.damp ?? 0.97;
        const vx = (q.x - q.px) * damp, vy = (q.y - q.py) * damp;
        q.px = q.x; q.py = q.y;
        const [ax, ay] = R.push(i, n, face);
        const flutter = Math.sin(time * 7 + i * 0.9) * R.flutter * (i / n);
        q.x += vx + (ax + flutter) * h * h;
        q.y += vy + (GRAVITY + ay) * h * h;
      }
      for (let it = 0; it < 4; it++) {
        for (let i = 1; i < n; i++) {
          const a = pts[i - 1], b = pts[i];
          const dx = b.x - a.x, dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 1e-6;
          const f = (d - R.seg) / d;
          if (i === 1) { b.x -= dx * f; b.y -= dy * f; } else { a.x += dx * f * 0.5; a.y += dy * f * 0.5; b.x -= dx * f * 0.5; b.y -= dy * f * 0.5; }
        }
        pts[0].x = anchor.x; pts[0].y = anchor.y;
      }
    }
  }
  return s.pts;
}

// Ribbon edges along a rope, its half-width going from w0 at the top to w1 at the end.
function ribbon(pts, w0 = 0.24, w1 = 0.6) {
  const left = [], right = [];
  pts.forEach((q, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    const w = w0 + (w1 - w0) * (i / (pts.length - 1));
    left.push({ x: q.x - (dy / d) * w, y: q.y + (dx / d) * w });
    right.push({ x: q.x + (dy / d) * w, y: q.y - (dx / d) * w });
  });
  return { left, right };
}

const polyPath = (ctx, list) => { ctx.beginPath(); list.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); };

const TOWEL = ['#35c6d9', '#ffffff', '#ffd23f', '#ffffff', '#ff6f91', '#ffffff'];

export function drawCape(ctx, p, time) {
  const look = lookOf(p, 'cape');
  if (!look) return;
  if (look.cape === 'tail') { drawTail(ctx, p, time); return; }
  const pts = capeRope(p, time);
  const { left, right } = ribbon(pts);
  const outline = [...left, ...right.slice().reverse()];
  const dim = p.alive === false;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (look.cape === 'ghost') {
    // Semi-transparent, slowly fading between faint and half there, with a wavy hem.
    const fade = 0.32 + 0.24 * Math.sin(time * 1.1 + (p.id ?? 0));
    const hem = [];
    const a = left[left.length - 1], b = right[right.length - 1];
    const end = pts[pts.length - 1], prev = pts[pts.length - 2];
    const ex = end.x - prev.x, ey = end.y - prev.y, el = Math.hypot(ex, ey) || 1;
    for (let k = 1; k < 6; k++) {
      const x = a.x + ((b.x - a.x) * k) / 6, y = a.y + ((b.y - a.y) * k) / 6;
      const out = k % 2 ? 0.22 : -0.02;
      hem.push({ x: x + (ex / el) * out, y: y + (ey / el) * out });
    }
    ctx.globalAlpha = fade;
    polyPath(ctx, [...left, ...hem, ...right.slice().reverse()]);
    ctx.fillStyle = '#eef4ff'; ctx.fill();
    ctx.globalAlpha = fade * 0.9;
    ctx.strokeStyle = '#b9c8e8'; ctx.lineWidth = 0.08; ctx.stroke();
    ctx.restore();
    return;
  }
  // dark rim under everything
  polyPath(ctx, outline);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.16; ctx.stroke();
  if (look.cape === 'towel') {
    for (let i = 0; i < pts.length - 1; i++) {
      polyPath(ctx, [left[i], left[i + 1], right[i + 1], right[i]]);
      ctx.fillStyle = TOWEL[i % TOWEL.length]; ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.02; ctx.stroke(); // no seams between bands
    }
    // fringe along the hem
    const a = left[left.length - 1], b = right[right.length - 1];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    const nx = -dy / d, ny = dx / d;
    const out = (pts[pts.length - 1].x - pts[pts.length - 2].x) * nx + (pts[pts.length - 1].y - pts[pts.length - 2].y) * ny < 0 ? -1 : 1;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.05;
    ctx.beginPath();
    for (let k = 0; k <= 5; k++) {
      const x = a.x + (dx * k) / 5, y = a.y + (dy * k) / 5;
      ctx.moveTo(x, y); ctx.lineTo(x + nx * out * 0.14, y + ny * out * 0.14);
    }
    ctx.stroke();
  } else if (look.cape === 'plain') {
    // v35.5 Hero / Midnight cape: one colour, lighter at the shoulders, a darker hem band
    const top = pts[0], end = pts[pts.length - 1];
    const g = ctx.createLinearGradient(top.x, top.y, end.x, end.y);
    g.addColorStop(0, dim ? shade(look.color, -0.3) : shade(look.color, 0.15));
    g.addColorStop(1, dim ? shade(look.color, -0.6) : shade(look.color, -0.3));
    polyPath(ctx, outline); ctx.fillStyle = g; ctx.fill();
    const n = pts.length;
    polyPath(ctx, [left[n - 2], left[n - 1], right[n - 1], right[n - 2]]);
    ctx.fillStyle = shade(look.color, dim ? -0.65 : -0.45); ctx.fill();
  } else if (look.cape === 'checker') {
    // v35.5 Checkered Flag: black and white squares, two across, a band per rope segment
    for (let i = 0; i < pts.length - 1; i++) {
      const lm = { x: (left[i].x + right[i].x) / 2, y: (left[i].y + right[i].y) / 2 };
      const lm2 = { x: (left[i + 1].x + right[i + 1].x) / 2, y: (left[i + 1].y + right[i + 1].y) / 2 };
      const dark = dim ? '#3a3c44' : '#1d1f27', light = dim ? '#9aa0a8' : '#f4f6fa';
      polyPath(ctx, [left[i], left[i + 1], lm2, lm]); ctx.fillStyle = i % 2 ? dark : light; ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.02; ctx.stroke();
      polyPath(ctx, [lm, lm2, right[i + 1], right[i]]); ctx.fillStyle = i % 2 ? light : dark; ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.02; ctx.stroke();
    }
  } else if (look.cape === 'royal') {
    // v35.5 Royal Cape: velvet purple, a white ermine trim with black tails, a gold clasp
    const top = pts[0], end = pts[pts.length - 1];
    const g = ctx.createLinearGradient(top.x, top.y, end.x, end.y);
    g.addColorStop(0, dim ? '#4a3a5a' : '#7d3fe0'); g.addColorStop(1, dim ? '#2a2236' : '#3c1680');
    polyPath(ctx, outline); ctx.fillStyle = g; ctx.fill();
    const n = pts.length;
    ctx.strokeStyle = dim ? '#c8c8cc' : '#ffffff'; ctx.lineWidth = 0.13;
    for (const side of [left, right]) { ctx.beginPath(); side.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(left[n - 1].x, left[n - 1].y); ctx.lineTo(right[n - 1].x, right[n - 1].y); ctx.lineWidth = 0.16; ctx.stroke();
    ctx.fillStyle = OUTLINE;
    for (let i = 1; i < n; i += 2) for (const side of [left, right]) { ctx.beginPath(); ctx.arc(side[i].x, side[i].y, 0.035, 0, TAU); ctx.fill(); }
    ctx.beginPath(); ctx.arc(top.x, top.y, 0.11, 0, TAU); ctx.fillStyle = OUTLINE; ctx.fill();
    ctx.beginPath(); ctx.arc(top.x, top.y, 0.075, 0, TAU); ctx.fillStyle = dim ? '#8a8060' : '#f5c518'; ctx.fill();
  } else if (look.cape === 'galaxy') {
    // v35.5 Galaxy Cape: deep space with a nebula glow and twinkling stars along the cloth
    const top = pts[0], end = pts[pts.length - 1];
    const g = ctx.createLinearGradient(top.x, top.y, end.x, end.y);
    g.addColorStop(0, dim ? '#1a1c2a' : '#0b0f2e'); g.addColorStop(0.55, dim ? '#2a2440' : '#3a1a6a'); g.addColorStop(1, dim ? '#1a2030' : '#0e4a7a');
    polyPath(ctx, outline); ctx.fillStyle = g; ctx.fill();
    const mid = pts[Math.floor(pts.length * 0.6)];
    const neb = ctx.createRadialGradient(mid.x, mid.y, 0.02, mid.x, mid.y, 0.55);
    neb.addColorStop(0, dim ? 'rgba(160,120,200,0.15)' : 'rgba(255,110,220,0.45)'); neb.addColorStop(1, 'rgba(255,110,220,0)');
    polyPath(ctx, outline); ctx.fillStyle = neb; ctx.fill();
    if (!dim) {
      ctx.fillStyle = '#ffffff';
      const spots = [[0.2, 0.5], [0.35, -0.4], [0.5, 0.2], [0.62, -0.6], [0.75, 0.55], [0.88, -0.1], [0.45, -0.75], [0.95, 0.4]];
      spots.forEach(([k, side], idx) => {
        const j = Math.min(pts.length - 1, Math.round(k * (pts.length - 1)));
        const q = pts[j], a = left[j];
        const x = q.x + (a.x - q.x) * side, y = q.y + (a.y - q.y) * side;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 2.2 + idx * 1.9));
        if (idx % 3 === 0) { star(ctx, x, y, 0.09 * tw + 0.02, 0.3, 4, 0); ctx.fill(); } else { ctx.beginPath(); ctx.arc(x, y, 0.025 + 0.02 * tw, 0, TAU); ctx.fill(); }
      });
    }
  } else if (look.cape === 'flame') {
    // v35.5 Inferno Cape: dark red at the shoulders burning to orange, a hem of flickering flames
    const top = pts[0], end = pts[pts.length - 1];
    const g = ctx.createLinearGradient(top.x, top.y, end.x, end.y);
    g.addColorStop(0, dim ? '#3a1a1a' : '#5a0a0a'); g.addColorStop(0.6, dim ? '#5a2a1a' : '#d8341a'); g.addColorStop(1, dim ? '#6a4a2a' : '#ff8a1a');
    polyPath(ctx, outline); ctx.fillStyle = g; ctx.fill();
    if (!dim) {
      const n = pts.length;
      const a = left[n - 1], b = right[n - 1], e = pts[n - 1], pr = pts[n - 2];
      const ex = e.x - pr.x, ey = e.y - pr.y, el = Math.hypot(ex, ey) || 1;
      for (const [col, k0] of [['#ff5a1f', 1], ['#ffd23f', 0.6]]) {
        ctx.beginPath(); ctx.moveTo(a.x, a.y);
        for (let k = 1; k <= 6; k++) {
          const t = k / 6, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
          const tx = a.x + (b.x - a.x) * (t - 1 / 12), ty = a.y + (b.y - a.y) * (t - 1 / 12);
          const h = (0.22 + 0.12 * Math.sin(time * 10 + k * 1.9)) * k0;
          ctx.lineTo(tx + (ex / el) * h, ty + (ey / el) * h); ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.fillStyle = col; ctx.fill();
      }
    }
  } else if (look.cape === 'aurora') {
    // v35.5 Aurora Cape (mythic): bands of green, teal and violet that drift down the cloth
    const n = pts.length;
    for (let i = 0; i < n - 1; i++) {
      const hue = 150 + 70 * Math.sin(time * 1.3 - i * 0.55) + (i * 18);
      polyPath(ctx, [left[i], left[i + 1], right[i + 1], right[i]]);
      ctx.fillStyle = dim ? hslRgb(hue, 15, 30) : hslRgb(hue, 85, 48 + 8 * Math.sin(time * 2 + i)); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.02; ctx.stroke();
    }
    if (!dim) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.05;
      for (const side of [left, right]) { ctx.beginPath(); side.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); }
      const k = (time * 0.6) % 1, j = Math.min(n - 1, Math.floor(k * n));
      ctx.fillStyle = '#ffffff'; star(ctx, pts[j].x, pts[j].y, 0.12, 0.3, 4, time); ctx.fill();
    }
  } else if (look.cape === 'season') {
    // v31 ranked season cape: the season's colour fading darker, gold edging, a gold laurel star
    const top = pts[0], end = pts[pts.length - 1];
    const g = ctx.createLinearGradient(top.x, top.y, end.x, end.y);
    g.addColorStop(0, dim ? shade(look.color, -0.45) : look.color);
    g.addColorStop(1, dim ? '#2a2c38' : shade(look.color, -0.55));
    polyPath(ctx, outline);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = dim ? '#a89a70' : '#f5c518'; ctx.lineWidth = 0.08;
    for (const side of [left, right]) { ctx.beginPath(); side.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); }
    const j = Math.floor(pts.length * 0.5);
    const m = pts[j], n = pts[j + 1];
    const ang = Math.atan2(n.x - m.x, m.y - n.y);
    ctx.beginPath(); ctx.arc(m.x, m.y, 0.26, 0, TAU);
    ctx.fillStyle = OUTLINE; ctx.fill();
    ctx.beginPath(); ctx.arc(m.x, m.y, 0.2, 0, TAU);
    ctx.fillStyle = dim ? '#8a8060' : '#f5c518'; ctx.fill();
    star(ctx, m.x, m.y, 0.15, 0.45, 5, ang);
    ctx.fillStyle = dim ? '#5a5650' : shade(look.color, -0.2); ctx.fill();
  } else if (look.cape === 'booster') {
    // Server Booster: pink-to-violet with a gem and twinkling sparkles
    const top = pts[0], end = pts[pts.length - 1];
    const g = ctx.createLinearGradient(top.x, top.y, end.x, end.y);
    g.addColorStop(0, dim ? '#7a5a80' : '#ff7cf5');
    g.addColorStop(1, dim ? '#4a3f6a' : '#6a4dff');
    polyPath(ctx, outline);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = dim ? '#b9a8c8' : '#ffd9fb'; ctx.lineWidth = 0.06;
    for (const side of [left, right]) { ctx.beginPath(); side.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); }
    const i0 = Math.floor(pts.length * 0.45);
    const m = pts[i0], n = pts[i0 + 1];
    const ang = Math.atan2(n.x - m.x, m.y - n.y);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const at = (x, y) => ({ x: m.x + x * ca - y * sa, y: m.y + x * sa + y * ca });
    polyPath(ctx, [at(0, 0.24), at(0.17, 0.04), at(0, -0.22), at(-0.17, 0.04)]);
    ctx.fillStyle = OUTLINE; ctx.lineWidth = 0.1; ctx.strokeStyle = OUTLINE; ctx.stroke();
    ctx.fillStyle = dim ? '#c9b8d8' : '#ffc6ff'; ctx.fill();
    polyPath(ctx, [at(0, 0.24), at(0.17, 0.04), at(0, 0.04), at(-0.17, 0.04)]);
    ctx.fillStyle = dim ? '#e6dcef' : '#ffffff'; ctx.fill();
    if (!dim) {
      ctx.fillStyle = '#ffffff';
      [[0.3, 0.2, 0], [0.62, -0.18, 0.7], [0.8, 0.22, 1.4]].forEach(([k, side, off]) => {
        const r = 0.13 * pulse(time, 2.1, 0.9, off + (p.id ?? 0) * 0.37);
        if (r < 0.02) return;
        const j = Math.min(pts.length - 1, Math.round(k * (pts.length - 1)));
        const q = pts[j], a = left[j], b = right[j];
        star(ctx, q.x + (side > 0 ? a.x - q.x : b.x - q.x) * Math.abs(side) * 2, q.y + (side > 0 ? a.y - q.y : b.y - q.y) * Math.abs(side) * 2, r, 0.3, 4, 0);
        ctx.fill();
      });
    }
  } else {
    // Early Tester: deep red, gold edging and a gold star
    polyPath(ctx, outline);
    ctx.fillStyle = dim ? '#5a2a30' : '#8e1424'; ctx.fill();
    ctx.strokeStyle = '#f5c518'; ctx.lineWidth = 0.07;
    for (const side of [left, right]) { ctx.beginPath(); side.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); }
    const m = pts[Math.floor(pts.length * 0.55)];
    const n = pts[Math.floor(pts.length * 0.55) + 1];
    star(ctx, m.x, m.y, 0.2, 0.45, 5, Math.atan2(n.x - m.x, m.y - n.y));
    ctx.fillStyle = '#f5c518'; ctx.fill();
  }
  ctx.restore();
}

// Black cat tail: a soft curve through the rope, thick at the base and rounded at the tip.
function drawTail(ctx, p, time) {
  const pts = capeRope(p, time, 'tail');
  const curve = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  };
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  curve(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.34; ctx.stroke();
  curve(); ctx.strokeStyle = p.alive === false ? '#3a3c45' : '#22232b'; ctx.lineWidth = 0.22; ctx.stroke();
  ctx.restore();
}

// ---- Charms (v29) -------------------------------------------------------------------------------

// A heart with its point towards (dx, dy) (unit), its top at (x, y), r across.
function heartPath(ctx, x, y, r, dx, dy) {
  const nx = -dy, ny = dx; // across
  const P = (u, v) => [x + nx * u * r + dx * v * r, y + ny * u * r + dy * v * r]; // u across, v down
  ctx.beginPath();
  ctx.moveTo(...P(0, 0.35));
  ctx.bezierCurveTo(...P(-0.15, -0.25), ...P(-1.15, -0.2), ...P(-0.95, 0.55));
  ctx.bezierCurveTo(...P(-0.8, 1.0), ...P(-0.25, 1.25), ...P(0, 1.7));
  ctx.bezierCurveTo(...P(0.25, 1.25), ...P(0.8, 1.0), ...P(0.95, 0.55));
  ctx.bezierCurveTo(...P(1.15, -0.2), ...P(0.15, -0.25), ...P(0, 0.35));
  ctx.closePath();
}

export function drawCharm(ctx, p, time) {
  const look = lookOf(p, 'charm');
  if (!look) return;
  const pts = capeRope(p, time, 'charm');
  const dim = p.alive === false;
  const end = pts[pts.length - 1], prev = pts[pts.length - 2];
  const el = Math.hypot(end.x - prev.x, end.y - prev.y) || 1;
  const dx = (end.x - prev.x) / el, dy = (end.y - prev.y) / el;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // the string
  const line = () => { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); };
  line(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.12; ctx.stroke();
  line(); ctx.strokeStyle = dim ? '#b8b2a8' : '#fff1c2'; ctx.lineWidth = 0.06; ctx.stroke();
  const nx = -dy, ny = dx;
  if (look.charm !== 'friendship') {
    // v31 charms: drawn upright-ish around a centre a little below the string's end
    const r = 0.27;
    const cx = end.x + dx * r, cy = end.y + dy * r;
    const ang = Math.atan2(dx, -dy); // the charm's up points back along the string
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    drawCharmShape(ctx, look, r, dim, time, p);
    ctx.restore();
    return;
  }
  // two hearts, side by side and overlapping, the back one a little lower
  const hearts = [
    { u: 0.15, v: 0.12, r: 0.24, col: dim ? '#a09a80' : '#ffd23f' },
    { u: -0.13, v: 0, r: 0.26, col: dim ? '#a08890' : '#ff5d8f' },
  ];
  for (const h of hearts) {
    const x = end.x + nx * h.u + dx * h.v, y = end.y + ny * h.u + dy * h.v;
    heartPath(ctx, x, y, h.r, dx, dy);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.12; ctx.stroke();
    ctx.fillStyle = h.col; ctx.fill();
  }
  // a glint on the front heart
  const f = hearts[1];
  const gx = end.x + nx * (f.u - 0.12) + dx * (f.v + 0.16), gy = end.y + ny * (f.u - 0.12) + dy * (f.v + 0.16);
  ctx.fillStyle = '#ffffff'; ctx.globalAlpha = dim ? 0.3 : 0.85;
  ctx.beginPath(); ctx.arc(gx, gy, 0.055, 0, TAU); ctx.fill();
  ctx.restore();
}

// v31 charm shapes, centred at (0, 0), r across, +y up the string (world y is up).
function drawCharmShape(ctx, look, r, dim, time, p) {
  const ink = () => { ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.1; ctx.stroke(); };
  const col = (c, d = '#8a8478') => (dim ? d : c);
  const kind = look.charm;
  if (kind === 'star') {
    star(ctx, 0, 0, r * 1.15, 0.45, 5, Math.PI / 2);
    ink(); ctx.fillStyle = col('#ffd23f'); ctx.fill();
    star(ctx, -r * 0.15, r * 0.2, r * 0.3, 0.35, 4, time * 2);
    ctx.fillStyle = '#ffffff'; ctx.globalAlpha = dim ? 0.3 : 0.6 + 0.4 * Math.sin(time * 5 + (p.id ?? 0)); ctx.fill(); ctx.globalAlpha = 1;
  } else if (kind === 'skull') {
    ctx.beginPath(); ctx.arc(0, r * 0.12, r * 0.95, 0, TAU);
    ctx.rect(-r * 0.55, -r * 0.95, r * 1.1, r * 0.6);
    ink(); ctx.fillStyle = col('#f4f1e8'); ctx.fill();
    ctx.fillStyle = OUTLINE;
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * r * 0.38, r * 0.1, r * 0.25, 0, TAU); ctx.fill(); }
    ctx.beginPath(); ctx.moveTo(0, -r * 0.18); ctx.lineTo(-r * 0.12, -r * 0.4); ctx.lineTo(r * 0.12, -r * 0.4); ctx.fill();
    ctx.lineWidth = 0.05; ctx.strokeStyle = OUTLINE;
    for (const sx of [-0.25, 0, 0.25]) { ctx.beginPath(); ctx.moveTo(sx * r, -r * 0.62); ctx.lineTo(sx * r, -r * 0.95); ctx.stroke(); }
  } else if (kind === 'dice') {
    const face = 1 + (Math.floor(time * 0.7 + (p.id ?? 0) * 3) % 6);
    ctx.beginPath(); ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.35);
    ink(); ctx.fillStyle = col('#ffffff'); ctx.fill();
    const pip = { 1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, 1], [1, 1], [-1, -1], [1, -1]], 5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]], 6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]] }[face];
    ctx.fillStyle = col('#e0313b', '#444');
    for (const [u, v] of pip) { ctx.beginPath(); ctx.arc(u * r * 0.5, v * r * 0.5, r * 0.17, 0, TAU); ctx.fill(); }
  } else if (kind === 'sword') {
    // hilt at the string, blade hanging down
    ctx.beginPath(); ctx.moveTo(-r * 0.22, -r * 0.2); ctx.lineTo(r * 0.22, -r * 0.2); ctx.lineTo(r * 0.22, -r * 2.1); ctx.lineTo(0, -r * 2.5); ctx.lineTo(-r * 0.22, -r * 2.1); ctx.closePath();
    ink(); ctx.fillStyle = col('#dfe6f0'); ctx.fill();
    ctx.beginPath(); ctx.rect(-r * 0.75, -r * 0.32, r * 1.5, r * 0.3); ink(); ctx.fillStyle = col('#f5c518'); ctx.fill();
    ctx.beginPath(); ctx.rect(-r * 0.15, -r * 0.02, r * 0.3, r * 0.7); ink(); ctx.fillStyle = col('#8a4b2a'); ctx.fill();
    ctx.beginPath(); ctx.arc(0, r * 0.75, r * 0.2, 0, TAU); ink(); ctx.fillStyle = col('#f5c518'); ctx.fill();
  } else if (kind === 'bell') {
    const ring = dim ? 0 : Math.sin(time * 9 + (p.id ?? 0)) * 0.12;
    ctx.rotate(ring);
    ctx.beginPath(); ctx.moveTo(-r * 1.0, -r * 0.7); ctx.quadraticCurveTo(-r * 0.85, r * 0.9, 0, r * 0.95); ctx.quadraticCurveTo(r * 0.85, r * 0.9, r * 1.0, -r * 0.7); ctx.closePath();
    ink(); ctx.fillStyle = col('#ffc23c'); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -r * 0.82, r * 0.25, 0, TAU); ink(); ctx.fillStyle = col('#b8860b'); ctx.fill();
  } else if (kind === 'clover') {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      heartPath(ctx, 0, 0, r * 0.55, Math.cos(a), Math.sin(a));
      ink(); ctx.fillStyle = col(i % 2 ? '#3ddc6a' : '#2fb85a'); ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(r * 0.3, -r * 0.6, r * 0.1, -r * 1.1);
    ctx.strokeStyle = col('#2a8a44'); ctx.lineWidth = 0.07; ctx.stroke();
  } else if (kind === 'flame') {
    const f = dim ? 0 : Math.sin(time * 11 + (p.id ?? 0)) * 0.08;
    const blob = (k, c) => {
      ctx.beginPath(); ctx.moveTo(0, r * (1.4 + f) * k);
      ctx.bezierCurveTo(r * 0.9 * k, r * 0.3 * k, r * 0.8 * k, -r * 0.9 * k, 0, -r * k);
      ctx.bezierCurveTo(-r * 0.8 * k, -r * 0.9 * k, -r * 0.9 * k, r * 0.3 * k, 0, r * (1.4 + f) * k);
      ctx.fillStyle = c;
    };
    blob(1, col('#ff5a1f')); ink(); ctx.fill();
    blob(0.62, col('#ffb02e', '#9a9080')); ctx.fill();
    blob(0.3, col('#fff27a', '#bbb')); ctx.fill();
  } else if (kind === 'lantern') {
    const glow = dim ? 0 : 0.3 + Math.sin(time * 5 + (p.id ?? 0)) * 0.06;
    if (glow) { ctx.beginPath(); ctx.arc(0, -r * 0.55, r * 1.7, 0, TAU); ctx.fillStyle = `rgba(255, 200, 90, ${glow.toFixed(3)})`; ctx.fill(); }
    ctx.beginPath(); ctx.arc(0, r * 0.35, r * 0.3, 0, Math.PI); ctx.strokeStyle = col('#4a4152'); ctx.lineWidth = r * 0.16; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-r * 0.5, 0); ctx.lineTo(r * 0.5, 0); ctx.lineTo(r * 0.62, -r * 1.15); ctx.lineTo(-r * 0.62, -r * 1.15); ctx.closePath();
    ink(); ctx.fillStyle = col('#ffd66b'); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -r * 0.65, r * 0.17, r * 0.34, 0, 0, TAU); ctx.fillStyle = col('#ff8a2a', '#9a9080'); ctx.fill();
    ctx.fillStyle = col('#4a4152');
    ctx.beginPath(); ctx.moveTo(-r * 0.66, -r * 0.02); ctx.lineTo(r * 0.66, -r * 0.02); ctx.lineTo(0, r * 0.45); ctx.closePath(); ctx.fill();
    ctx.fillRect(-r * 0.74, -r * 1.35, r * 1.48, r * 0.24);
  } else if (kind === 'medal') {
    // season medal: ribbon in the season's colour, gold disc, the season number
    ctx.beginPath(); ctx.moveTo(-r * 0.5, r * 0.2); ctx.lineTo(r * 0.5, r * 0.2); ctx.lineTo(r * 0.3, -r * 0.4); ctx.lineTo(-r * 0.3, -r * 0.4); ctx.closePath();
    ink(); ctx.fillStyle = col(look.color); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -r * 0.8, r * 0.75, 0, TAU); ink(); ctx.fillStyle = col('#f5c518'); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -r * 0.8, r * 0.52, 0, TAU); ctx.strokeStyle = col('#b8860b'); ctx.lineWidth = 0.05; ctx.stroke();
    ctx.strokeStyle = col('#7a5200', '#555'); ctx.lineWidth = r * 0.15;
    number(ctx, look.n ?? '', 0, -r * 0.8, r * 0.6);
  }
}

// A number in strokes, centred on x, y (map units, y up), h tall. (The game's WebGL layers draw paths
// only, not text.) Each digit: lines through points in a box 0.6 wide and 1 high.
const DIGITS = {
  0: [[0.1, 0.1, 0.5, 0.1, 0.6, 0.3, 0.6, 0.7, 0.5, 0.9, 0.1, 0.9, 0, 0.7, 0, 0.3, 0.1, 0.1]],
  1: [[0.08, 0.75, 0.32, 0.95, 0.32, 0.05], [0.08, 0.05, 0.56, 0.05]],
  2: [[0, 0.75, 0.12, 0.93, 0.45, 0.95, 0.6, 0.75, 0.55, 0.55, 0, 0.05, 0.6, 0.05]],
  3: [[0, 0.95, 0.58, 0.95, 0.28, 0.58, 0.5, 0.52, 0.6, 0.32, 0.5, 0.1, 0.2, 0.04, 0, 0.16]],
  4: [[0.45, 0.05, 0.45, 0.95, 0, 0.32, 0.62, 0.32]],
  5: [[0.55, 0.95, 0.07, 0.95, 0.04, 0.56, 0.4, 0.6, 0.6, 0.42, 0.55, 0.15, 0.3, 0.04, 0, 0.12]],
  6: [[0.5, 0.95, 0.15, 0.7, 0, 0.35, 0.1, 0.1, 0.35, 0.04, 0.58, 0.18, 0.58, 0.42, 0.38, 0.55, 0.05, 0.45]],
  7: [[0, 0.95, 0.6, 0.95, 0.2, 0.05]],
  8: [[0.3, 0.54, 0.06, 0.7, 0.1, 0.9, 0.3, 0.97, 0.5, 0.9, 0.54, 0.7, 0.3, 0.54, 0, 0.32, 0.08, 0.1, 0.3, 0.03, 0.52, 0.1, 0.6, 0.32, 0.3, 0.54]],
  9: [[0.1, 0.05, 0.45, 0.3, 0.6, 0.65, 0.5, 0.9, 0.25, 0.96, 0.02, 0.82, 0.02, 0.58, 0.22, 0.45, 0.55, 0.55]],
};
function number(ctx, n, x, y, h) {
  const s = String(n), gap = 0.85;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  [...s].forEach((d, i) => {
    const x0 = x + (i * gap - ((s.length - 1) * gap + 0.6) / 2) * h;
    for (const l of DIGITS[d] ?? []) for (let k = 0; k < l.length; k += 2) ctx[k ? 'lineTo' : 'moveTo'](x0 + l[k] * h, y + (l[k + 1] - 0.5) * h);
  });
  ctx.stroke();
}

// ---- Trails -------------------------------------------------------------------------------------
// look.trail: { colors: [...], shape: 'dot' | 'star' } (no trail cosmetics yet).

const trails = new WeakMap(); // fighter view → { list, t, x, y }

export function drawLooksTrail(ctx, p, time) {
  const look = lookOf(p, 'trail');
  if (!look) return;
  const c = p.center;
  let s = trails.get(p);
  if (!s) { s = { list: [], t: time, x: c.x, y: c.y, acc: 0 }; trails.set(p, s); }
  const dt = Math.max(0, Math.min(0.1, time - s.t));
  s.t = time;
  if (dt > 0) {
    const speed = Math.hypot(c.x - s.x, c.y - s.y) / dt;
    if (speed < 40 && p.alive !== false) {
      s.acc += Math.max(0, speed - 3) * dt * 6;
      while (s.acc >= 1) {
        s.acc -= 1;
        const k = Math.random();
        s.list.push({ x: s.x + (c.x - s.x) * k + (Math.random() - 0.5) * 0.4, y: s.y + (c.y - s.y) * k + (Math.random() - 0.5) * 0.6, life: 0.6, color: look.trail.colors[Math.floor(Math.random() * look.trail.colors.length)], spin: Math.random() * TAU });
      }
    }
    for (const q of s.list) { q.life -= dt; q.y += 0.6 * dt; }
    s.list = s.list.filter((q) => q.life > 0).slice(-80);
  }
  s.x = c.x; s.y = c.y;
  ctx.save();
  for (const q of s.list) {
    const k = q.life / 0.6;
    ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.fillStyle = q.color;
    if (look.trail.shape === 'star') star(ctx, q.x, q.y, 0.18 * (0.5 + k), 0.4, 4, q.spin);
    else { ctx.beginPath(); ctx.arc(q.x, q.y, 0.12 * (0.4 + k), 0, TAU); }
    ctx.fill();
  }
  ctx.restore();
}

// How far the worn hat reaches above the head's centre, in head radii (1: no hat), so overhead tags
// sit above it.
const HAT_TOP = {
  cap: 1.7, crown: 2.4, pirate: 2.4, pumpkin: 1.9, crab: 2.3, skiMask: 1.25, headphones: 1.7, catEars: 1.95,
  plunger: 3.5, witch: 3.15, wizard: 3.2, viking: 2.25, chef: 2.6, cone: 3.0, sprout: 3.0,
};
export const hatTop = (p) => HAT_TOP[lookOf(p, 'hat')?.hat] ?? 1;

export const wearsAnything = (p) => !!(p.looks && (p.looks.hat || p.looks.cape || p.looks.gloves || p.looks.trail || p.looks.charm));
