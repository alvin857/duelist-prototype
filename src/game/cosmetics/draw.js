import { COSMETIC } from './catalog.js';

// Cosmetic art (v19), Canvas 2D in world units (y up), so the PixiJS renderer draws the same code
// natively through its vector layer (src/render/pixi/vector.js): paths, fills, strokes and
// gradients only (no clip, text or images).
//   drawCape    behind the body: a rope of points simulated here, per fighter, from frame to frame
//               (render-side only, like the swing trails; physics never sees it)
//   drawHat     on the head, in head units (radius 1, x towards where the fighter faces, y up)
//   drawGloves  on both hand tips
//   drawLooksTrail  particles shed while moving fast (trail cosmetics)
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

  headphones(ctx, look) {
    ctx.beginPath(); ctx.arc(-0.12, 0.05, 1.36, Math.PI * 0.08, Math.PI * 0.92, false);
    ctx.lineWidth = 0.42; ctx.strokeStyle = OUTLINE; ctx.stroke();
    ctx.lineWidth = 0.24; ctx.strokeStyle = look.color; ctx.stroke();
    ctx.lineWidth = 0.16; ctx.strokeStyle = OUTLINE;
    roundRect(ctx, -0.6, -0.55, 0.78, 1.1, 0.32);
    fillStroke(ctx, look.color);
    ctx.beginPath(); ctx.ellipse(-0.21, 0, 0.22, 0.36, 0, 0, TAU); ctx.fillStyle = look.trim; ctx.fill();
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
};

// ---- Gloves -------------------------------------------------------------------------------------

export function drawGloves(ctx, p) {
  const look = lookOf(p, 'gloves');
  if (!look) return;
  const col = p.alive === false ? shade(look.color, -0.35) : look.color;
  ctx.save();
  ctx.lineCap = 'round';
  for (const name of ['handR', 'handL']) {
    const { body, def } = p.parts[name];
    const tip = body.getWorldPoint({ x: 0, y: -def.len / 2 });
    const cuff = body.getWorldPoint({ x: 0, y: -def.len / 2 + 0.2 });
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.36;
    ctx.beginPath(); ctx.moveTo(cuff.x, cuff.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    ctx.fillStyle = OUTLINE;
    ctx.beginPath(); ctx.arc(tip.x, tip.y, 0.24, 0, TAU); ctx.fill();
    ctx.strokeStyle = shade(col, -0.2); ctx.lineWidth = 0.24;
    ctx.beginPath(); ctx.moveTo(cuff.x, cuff.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(tip.x, tip.y, 0.18, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ---- Capes --------------------------------------------------------------------------------------
// A chain of points hanging from the neck (verlet integration with distance constraints), swept
// back as the fighter moves; it settles a little behind the back.

const CAPE_POINTS = 8;
const CAPE_SEG = 0.36;
const GRAVITY = -26;
const capes = new WeakMap(); // fighter view → { pts, t }

function neckOf(p) {
  const { body, def } = p.parts.torsoUpper;
  return body.getWorldPoint({ x: -facingOf(p) * 0.16, y: def.len / 2 - 0.02 });
}

export function capeRope(p, time) {
  const anchor = neckOf(p);
  const face = facingOf(p);
  let s = capes.get(p);
  if (!s || Math.hypot(s.pts[0].x - anchor.x, s.pts[0].y - anchor.y) > 4) {
    s = { pts: Array.from({ length: CAPE_POINTS }, (_, i) => ({ x: anchor.x - face * 0.05 * i, y: anchor.y - CAPE_SEG * i, px: anchor.x - face * 0.05 * i, py: anchor.y - CAPE_SEG * i })), t: time };
    capes.set(p, s);
  }
  const dt = Math.max(0, Math.min(1 / 30, time - s.t));
  s.t = time;
  if (dt > 0) {
    const steps = 2, h = dt / steps;
    for (let k = 0; k < steps; k++) {
      const pts = s.pts;
      pts[0].x = pts[0].px = anchor.x; pts[0].y = pts[0].py = anchor.y;
      for (let i = 1; i < pts.length; i++) {
        const q = pts[i];
        const vx = (q.x - q.px) * 0.97, vy = (q.y - q.py) * 0.97;
        q.px = q.x; q.py = q.y;
        // a little lift behind the back, plus a flutter that grows down the cape
        const flutter = Math.sin(time * 7 + i * 0.9) * 1.6 * (i / pts.length);
        q.x += vx + (-face * 7 + flutter) * h * h;
        q.y += vy + GRAVITY * h * h;
      }
      for (let it = 0; it < 4; it++) {
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          const dx = b.x - a.x, dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 1e-6;
          const f = (d - CAPE_SEG) / d;
          if (i === 1) { b.x -= dx * f; b.y -= dy * f; } else { a.x += dx * f * 0.5; a.y += dy * f * 0.5; b.x -= dx * f * 0.5; b.y -= dy * f * 0.5; }
        }
        pts[0].x = anchor.x; pts[0].y = anchor.y;
      }
    }
  }
  return s.pts;
}

// Ribbon edges along the rope: narrow at the neck, wider at the hem.
function ribbon(pts) {
  const left = [], right = [];
  pts.forEach((q, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    const w = 0.24 + 0.36 * (i / (pts.length - 1));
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
  const pts = capeRope(p, time);
  const { left, right } = ribbon(pts);
  const outline = [...left, ...right.slice().reverse()];
  const dim = p.alive === false;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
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
const HAT_TOP = { cap: 1.7, crown: 2.4, pirate: 2.4, pumpkin: 1.9, crab: 2.3, skiMask: 1.25, headphones: 1.6, catEars: 1.95 };
export const hatTop = (p) => HAT_TOP[lookOf(p, 'hat')?.hat] ?? 1;

export const wearsAnything = (p) => !!(p.looks && (p.looks.hat || p.looks.cape || p.looks.gloves || p.looks.trail));
