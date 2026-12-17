import { bridgeAt, windAt } from './hazards.js';
import { street } from './streetArt.js';
import { tavern } from './tavernArt.js';

// Art for the hazard arenas (Space Station, Desert Ruins, Moving Train, Volcano, Sky Islands,
// Frozen Peak, Factory, Graveyard). render.js calls, per theme:
//   sky(ctx, engine, w, h)          screen space (pixels, y down), behind everything
//   back(ctx, map, view)            map units (y up), behind platforms
//   platform(ctx, p, map)           one platform (already moved / shaken by render.js)
//   hazard                          colours for the water-style hazard band, or null (void)
//   rise                            colour of the sudden-death field on void maps
//   ambient(ctx, map, view, layer)  particles, 'back' (behind fighters) or 'front'
//   front(ctx, map, view)           extra foreground (bridge, poles) drawn over the fighters
// map: { arena (unscaled layout), time, roundTime, hazardY, detail (share of ambient particles
// drawn, Settings → Visual effects) }. view: { x0, x1 } visible map x range.
// Everything is a pure function of time so it looks identical online.

const O = '#141826';
const TAU = Math.PI * 2;
const fract = (v) => v - Math.floor(v);
const hash = (i, k = 1) => fract(Math.sin(i * 127.1 + k * 311.7) * 43758.5453);
const wrap = (v, m) => ((v % m) + m) % m;
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
function grad(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}
function radial(ctx, x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}
function skyGradient(ctx, w, h, stops) {
  ctx.fillStyle = grad(ctx, 0, 0, 0, h, stops);
  ctx.fillRect(0, 0, w, h);
}
// A silhouette ridge across the screen: heights from layered sines, scrolling with parallax.
// cap: { color, y } paints the part of the ridge above screen height y (snow caps).
function ridge(ctx, w, h, { base, amp, freq, seed, color, px, cap }) {
  // Drawn a little wider than the screen and moved into place, so the shape itself stays the same
  // while it scrolls and can be reused (render/pixi/vector.js).
  const page = 160, from = Math.floor(px / page) * page, end = Math.ceil((w + page) / 10) * 10;
  ctx.save();
  ctx.translate(from - px, 0);
  const ys = [];
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= end; x += 10) {
    const u = (x + from) / w;
    const y = h * base - amp * h * (0.55 * Math.sin(u * freq * TAU + seed) + 0.3 * Math.sin(u * freq * 2.3 * TAU + seed * 2) + 0.15 * Math.sin(u * freq * 5.1 * TAU + seed * 3));
    ys.push(y);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(end, h);
  ctx.closePath();
  ctx.fill();
  if (!cap) { ctx.restore(); return; }
  ctx.fillStyle = cap.color;
  ctx.beginPath();
  ctx.moveTo(0, cap.y);
  ys.forEach((y, i) => ctx.lineTo(i * 10, Math.min(y, cap.y)));
  ctx.lineTo(end, cap.y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
// Slab with a drop shadow (map units).
function slab(ctx, p, fill, shade, line = O) {
  const x0 = p.x - p.hw, y0 = p.y - p.hh, w = p.hw * 2, h = p.hh * 2;
  ctx.fillStyle = shade;
  ctx.fillRect(x0 + 0.15, y0 - 0.18, w - 0.3, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = line; ctx.lineWidth = 0.08;
  ctx.strokeRect(x0, y0, w, h);
  return { x0, y0, w, h };
}
// Jagged hairline cracks with small branches (marks a crumbling platform).
function cracks(ctx, p, color, n = 3) {
  ctx.strokeStyle = color; ctx.lineWidth = 0.045;
  for (let i = 0; i < n; i++) {
    let x = p.x - p.hw * 0.75 + (i * p.hw * 1.5) / Math.max(1, n - 1) + (hash(i, p.x) - 0.5) * 0.4;
    let y = p.y + p.hh;
    ctx.beginPath(); ctx.moveTo(x, y);
    const steps = 4;
    for (let k = 1; k <= steps; k++) {
      x += (hash(i * 7 + k, p.x) - 0.5) * 0.35;
      y -= (p.hh * 1.7) / steps;
      ctx.lineTo(x, y);
      if (k === 2) { ctx.moveTo(x, y); ctx.lineTo(x + (hash(i, k) > 0.5 ? 0.3 : -0.3), y - 0.08); ctx.moveTo(x, y); }
    }
    ctx.stroke();
  }
}
// Falling particles in map units, pure function of time.
function particles(ctx, map, view, layer, n, draw, { up = false, speed = 0.05, drift = 0.01 } = {}) {
  n = Math.round(n * (map.detail ?? 1)); // Settings → Visual effects
  const t = map.time;
  const top = 20, bottom = map.arena.deathY - 1, hgt = top - bottom;
  const x0 = view.x0 - 4, w = view.x1 - view.x0 + 8;
  for (let i = 0; i < n; i++) {
    const seed = i * 12.9898 + (layer === 'front' ? 78.233 : 0);
    const r1 = fract(Math.sin(seed) * 43758.5), r2 = fract(Math.sin(seed * 1.7) * 23421.6);
    const sp = 0.4 + r2 * 0.8;
    const x = x0 + fract(r1 + t * drift * (r2 - 0.5)) * w;
    const y = up ? bottom + fract(r2 + t * sp * speed) * hgt : top - fract(r2 + t * sp * speed) * hgt;
    const fade = Math.min(1, (y - bottom) / 2, (top - y) / 2);
    if (fade <= 0) continue;
    ctx.globalAlpha = fade * (layer === 'front' ? 0.85 : 0.5);
    draw(x, y, i, r1, r2);
  }
  ctx.globalAlpha = 1;
}

// ---- Space Station ----------------------------------------------------------------------------
const space = {
  hazard: null,
  rise: '#b06bff',
  sky(ctx, engine, w, h) {
    skyGradient(ctx, w, h, [[0, '#04030c'], [0.6, '#120c2e'], [1, '#2a1650']]);
    const px = engine.camera.x * 6;
    // nebula clouds
    for (const [x, y, r, c] of [[0.25, 0.3, 0.45, '#6a3cff'], [0.8, 0.55, 0.4, '#1fb8c8'], [0.5, 0.85, 0.5, '#ff3c8c']]) {
      ctx.fillStyle = radial(ctx, w * x - px * 0.04, h * y, 0, w * r, [[0, rgba(c, 0.22)], [1, rgba(c, 0)]]);
      ctx.fillRect(0, 0, w, h);
    }
    // stars (three depths, twinkling)
    for (let i = 0; i < 160; i++) {
      const depth = 0.02 + (i % 3) * 0.03;
      const x = wrap(hash(i) * w * 1.5 - px * depth, w);
      const y = hash(i, 2) * h;
      const tw = 0.55 + 0.45 * Math.sin(engine.time * (1 + hash(i, 3) * 3) + i);
      ctx.fillStyle = `rgba(255,255,255,${tw * (0.4 + (i % 3) * 0.25)})`;
      ctx.fillRect(x, y, 1 + (i % 3 === 2 ? 1 : 0), 1 + (i % 3 === 2 ? 1 : 0));
    }
    // ringed planet
    const cx = w * 0.8 - px * 0.05, cy = h * 0.3, r = Math.min(w, h) * 0.16;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(255,214,160,0.35)'; ctx.lineWidth = r * 0.12;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.9, r * 0.45, 0, Math.PI, TAU); ctx.stroke();
    ctx.fillStyle = radial(ctx, -r * 0.35, -r * 0.35, r * 0.1, r * 1.1, [[0, '#ffcf8a'], [0.6, '#e0745a'], [1, '#5a2a4a']]);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(120,50,60,0.35)'; ctx.lineWidth = r * 0.08;
    for (const k of [-0.35, 0.05, 0.4]) { ctx.beginPath(); ctx.ellipse(0, r * k, r * Math.sqrt(1 - k * k) * 0.98, r * 0.08, 0, 0, TAU); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,214,160,0.55)'; ctx.lineWidth = r * 0.12;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.9, r * 0.45, 0, 0, Math.PI); ctx.stroke();
    ctx.restore();
    // small moon
    ctx.fillStyle = radial(ctx, w * 0.15 - px * 0.03, h * 0.18, 2, Math.min(w, h) * 0.05, [[0, '#e8ecf5'], [1, '#7a8098']]);
    ctx.beginPath(); ctx.arc(w * 0.15 - px * 0.03, h * 0.18, Math.min(w, h) * 0.045, 0, TAU); ctx.fill();
    // shooting star now and then
    const st = fract(engine.time / 7);
    if (st < 0.12) {
      const k = st / 0.12, sx = w * (0.2 + hash(Math.floor(engine.time / 7)) * 0.6) + k * w * 0.25, sy = h * 0.1 + k * h * 0.15;
      ctx.strokeStyle = grad(ctx, sx, sy, sx - 80, sy - 40, [[0, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 80, sy - 40); ctx.stroke();
    }
  },
  back(ctx, map) {
    const main = map.arena.platforms[0];
    // truss below the main hull, fading into the void
    ctx.strokeStyle = '#3a4560'; ctx.lineWidth = 0.18;
    for (let x = main.x - main.hw + 0.8; x < main.x + main.hw; x += 2.2) {
      ctx.beginPath(); ctx.moveTo(x, main.y - main.hh); ctx.lineTo(x + 1.1, main.y - 6); ctx.lineTo(x + 2.2, main.y - main.hh); ctx.stroke();
    }
    ctx.fillStyle = grad(ctx, 0, main.y - 2, 0, main.y - 8, [[0, 'rgba(4,3,12,0)'], [1, 'rgba(4,3,12,1)']]);
    ctx.fillRect(main.x - main.hw - 1, main.y - 8, main.hw * 2 + 2, 6.5);
    // antenna mast with a blinking light
    ctx.fillStyle = '#5a6684';
    ctx.fillRect(main.x + main.hw - 1.5, main.y + main.hh, 0.15, 3.5);
    ctx.fillStyle = Math.sin(map.time * 4) > 0 ? '#ff3c5a' : '#5a1020';
    ctx.beginPath(); ctx.arc(main.x + main.hw - 1.42, main.y + main.hh + 3.6, 0.18, 0, TAU); ctx.fill();
  },
  platform(ctx, p, map) {
    const s = slab(ctx, p, '#3a4258', '#1c2132', '#0b0e18');
    // panel seams and rivets
    ctx.strokeStyle = '#2a3046'; ctx.lineWidth = 0.05;
    for (let x = s.x0 + 1.2; x < s.x0 + s.w; x += 1.2) { ctx.beginPath(); ctx.moveTo(x, s.y0); ctx.lineTo(x, s.y0 + s.h); ctx.stroke(); }
    ctx.fillStyle = '#8fa3c8';
    for (let x = s.x0 + 0.6; x < s.x0 + s.w; x += 1.2) { ctx.beginPath(); ctx.arc(x, p.y - p.hh * 0.4, 0.05, 0, TAU); ctx.fill(); }
    // glowing top strip
    ctx.shadowColor = '#5cf2ff'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#5cf2ff';
    ctx.fillRect(s.x0, p.y + p.hh - 0.09, s.w, 0.09);
    ctx.shadowBlur = 0;
    if (p.move) {
      // thrusters on the moving platforms, flaring as they move
      const flick = 0.7 + 0.3 * Math.sin(map.time * 30 + p.x);
      for (const sx of [-1, 1]) {
        const x = p.x + sx * (p.hw - 0.5);
        ctx.fillStyle = '#5a6684'; ctx.fillRect(x - 0.25, p.y - p.hh - 0.35, 0.5, 0.35);
        ctx.fillStyle = grad(ctx, x, p.y - p.hh - 0.35, x, p.y - p.hh - 1.6 * flick, [[0, 'rgba(160,240,255,0.95)'], [0.5, 'rgba(90,140,255,0.6)'], [1, 'rgba(90,60,255,0)']]);
        ctx.beginPath(); ctx.moveTo(x - 0.22, p.y - p.hh - 0.35); ctx.lineTo(x, p.y - p.hh - 1.6 * flick); ctx.lineTo(x + 0.22, p.y - p.hh - 0.35); ctx.fill();
      }
      if (p.hh < 0.28) {
        // solar wings on the top panel
        ctx.fillStyle = '#1f3a8a';
        for (const sx of [-1, 1]) {
          const x = p.x + sx * (p.hw + 1.2);
          ctx.fillRect(x - 1, p.y - 0.12, 2, 0.24);
          ctx.strokeStyle = '#5c8cff'; ctx.lineWidth = 0.03;
          for (let k = -0.75; k <= 0.75; k += 0.5) { ctx.beginPath(); ctx.moveTo(x + k, p.y - 0.12); ctx.lineTo(x + k, p.y + 0.12); ctx.stroke(); }
        }
      }
    }
  },
  ambient(ctx, map, view, layer) {
    particles(ctx, map, view, layer, layer === 'back' ? 14 : 5, (x, y, i, r1) => {
      ctx.fillStyle = i % 4 ? '#8a90a8' : '#c8d0ff';
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + map.time * (0.3 + r1); const rr = (0.08 + r1 * 0.18) * (0.8 + ((k * 7 + i) % 3) * 0.1); ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      ctx.fill();
    }, { speed: 0.012, drift: 0.04 });
  },
};

// ---- Desert Ruins -------------------------------------------------------------------------------
const desert = {
  hazard: { top: '#e6bd78', body: '#c9944c', deep: '#9a6630', foam: '#f6dca8' },
  sky(ctx, engine, w, h) {
    skyGradient(ctx, w, h, [[0, '#f2a65a'], [0.45, '#f8cf86'], [1, '#fbe6b4']]);
    const px = engine.camera.x * 6;
    // sun with a heat shimmer halo
    const sx = w * 0.72 - px * 0.03, sy = h * 0.22, sr = Math.min(w, h) * 0.08;
    ctx.fillStyle = radial(ctx, sx, sy, sr * 0.8, sr * 4, [[0, 'rgba(255,240,190,0.8)'], [1, 'rgba(255,240,190,0)']]);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff4cc'; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill();
    // pyramids on the horizon
    for (const [x, s, c] of [[0.18, 0.2, '#d89a55'], [0.3, 0.13, '#cf904c'], [0.58, 0.16, '#d4975a']]) {
      const bx = wrap(w * x - px * 0.06, w * 1.2) - w * 0.1, base = h * 0.62;
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(bx - s * w * 0.6, base); ctx.lineTo(bx, base - s * h * 1.1); ctx.lineTo(bx + s * w * 0.6, base); ctx.fill();
      ctx.fillStyle = 'rgba(120,70,30,0.25)';
      ctx.beginPath(); ctx.moveTo(bx, base - s * h * 1.1); ctx.lineTo(bx + s * w * 0.6, base); ctx.lineTo(bx + s * w * 0.1, base); ctx.fill();
    }
    ridge(ctx, w, h, { base: 0.66, amp: 0.05, freq: 1.3, seed: 1, color: '#e2ac64', px: px * 0.1 });
    ridge(ctx, w, h, { base: 0.76, amp: 0.06, freq: 1.8, seed: 4, color: '#d29a52', px: px * 0.2 });
    // sandstorm haze during gusts
    const wind = Math.abs(windAt(engine.arena, engine.roundTime ?? 0)) / (engine.arena.wind?.strength ?? 1);
    if (wind > 0.05) { ctx.fillStyle = `rgba(214,160,90,${0.35 * wind})`; ctx.fillRect(0, 0, w, h); }
  },
  back(ctx, map) {
    // broken columns and a carved wall behind the top platform
    const top = map.arena.platforms[5];
    ctx.fillStyle = '#c99257';
    ctx.fillRect(top.x - top.hw + 0.3, top.y - top.hh - 6, top.hw * 2 - 0.6, 6);
    ctx.fillStyle = '#a8743a';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
      const x = top.x - top.hw + 0.9 + c * 1.25, y = top.y - top.hh - 5.3 + r * 1.3;
      ctx.fillRect(x, y, 0.5, 0.5 + ((r + c) % 3) * 0.15);
    }
    for (const x of [-16, -6.5, 6.5, 16].map((v) => v * (map.arena.widen ?? 1))) {
      const hgt = 3 + hash(x) * 4;
      ctx.fillStyle = '#d4a061'; ctx.fillRect(x - 0.55, -3, 1.1, hgt);
      ctx.fillStyle = '#b07a40';
      for (let y = -3; y < -3 + hgt; y += 0.9) ctx.fillRect(x - 0.55, y, 1.1, 0.08);
      ctx.fillStyle = '#e3b57a'; ctx.fillRect(x - 0.75, -3 + hgt, 1.5, 0.35);
    }
  },
  platform(ctx, p) {
    const s = slab(ctx, p, '#d9a55f', '#9c6a34', '#5a3818');
    ctx.strokeStyle = '#a87440'; ctx.lineWidth = 0.05;
    for (let x = s.x0 + 1.4; x < s.x0 + s.w - 0.2; x += 1.4) { ctx.beginPath(); ctx.moveTo(x, s.y0); ctx.lineTo(x, s.y0 + s.h); ctx.stroke(); }
    if (s.h > 0.7) { ctx.beginPath(); ctx.moveTo(s.x0, p.y); ctx.lineTo(s.x0 + s.w, p.y); ctx.stroke(); }
    ctx.fillStyle = '#f2cf8a'; ctx.fillRect(s.x0, p.y + p.hh - 0.12, s.w, 0.12);
    // drifted sand on top
    ctx.fillStyle = '#f0d39a';
    ctx.beginPath(); ctx.ellipse(p.x - p.hw * 0.4, p.y + p.hh, p.hw * 0.35, 0.18, 0, 0, Math.PI); ctx.fill();
    if (p.crumble) cracks(ctx, p, '#6a4220', 3);
  },
  ambient(ctx, map, view, layer) {
    const wind = windAt(map.arena, map.roundTime ?? 0);
    const n = Math.round(((layer === 'back' ? 18 : 8) + Math.abs(wind) * 4) * (map.detail ?? 1));
    const t = map.time;
    const x0 = view.x0 - 6, w = view.x1 - view.x0 + 12;
    ctx.strokeStyle = '#f8e2b0'; ctx.lineWidth = 0.05;
    for (let i = 0; i < n; i++) {
      const sp = 3 + Math.abs(wind) * 2.5 + hash(i) * 3;
      const dir = wind ? Math.sign(wind) : 1;
      const x = x0 + wrap(hash(i, 2) * w + dir * t * sp, w);
      const y = -2 + hash(i, 3) * 16 + Math.sin(t * 2 + i) * 0.3;
      const len = 0.3 + Math.abs(wind) * 0.12 + hash(i, 4) * 0.4;
      ctx.globalAlpha = (layer === 'front' ? 0.6 : 0.35) * (0.4 + Math.min(1, Math.abs(wind) / 6) * 0.6);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - dir * len, y + 0.02); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },
};

// ---- Moving Train -------------------------------------------------------------------------------
const TRAIN_SPEED = 40; // map units / s the scenery rushes past
const train = {
  hazard: null,
  rise: '#ff7a3c',
  sky(ctx, engine, w, h) {
    skyGradient(ctx, w, h, [[0, '#3c2a6a'], [0.5, '#c8607a'], [0.8, '#ff9a5a'], [1, '#ffc87a']]);
    const t = engine.time;
    ctx.fillStyle = radial(ctx, w * 0.3, h * 0.72, 4, h * 0.5, [[0, 'rgba(255,220,150,0.9)'], [0.15, 'rgba(255,190,120,0.5)'], [1, 'rgba(255,170,110,0)']]);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffe2a8'; ctx.beginPath(); ctx.arc(w * 0.3, h * 0.72, Math.min(w, h) * 0.07, 0, TAU); ctx.fill();
    // scenery scrolls by itself: the train is moving
    ridge(ctx, w, h, { base: 0.74, amp: 0.12, freq: 1.2, seed: 2, color: '#5a3a6a', px: t * 30 });
    ridge(ctx, w, h, { base: 0.82, amp: 0.07, freq: 2.1, seed: 5, color: '#3a2a4a', px: t * 120 });
    // trees whizzing past on the near hills
    ctx.fillStyle = '#2a1e36';
    for (let i = 0; i < 9; i++) {
      const x = wrap(hash(i) * w * 1.3 - t * 380, w * 1.3) - w * 0.15, y = h * 0.86;
      const s = 18 + hash(i, 2) * 22;
      ctx.beginPath(); ctx.moveTo(x - s * 0.4, y); ctx.lineTo(x, y - s * 1.6); ctx.lineTo(x + s * 0.4, y); ctx.fill();
    }
  },
  back(ctx, map) {
    // carriages under the roofs: bodies, windows, wheels; the middle one is the locomotive
    const t = map.time;
    map.arena.platforms.forEach((p, i) => {
      const loco = i === 1;
      const top = p.y - p.hh, bottom = map.arena.deathY + 1.6;
      const body = loco ? '#2a4a8a' : '#a8343a';
      ctx.fillStyle = body;
      ctx.fillRect(p.x - p.hw + 0.3, bottom, p.hw * 2 - 0.6, top - bottom);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(p.x - p.hw + 0.3, bottom, p.hw * 2 - 0.6, 0.6);
      ctx.fillStyle = '#e8c868'; ctx.fillRect(p.x - p.hw + 0.3, top - 0.7, p.hw * 2 - 0.6, 0.18);
      if (loco) {
        // boiler front and chimney
        ctx.fillStyle = '#1a2a4a'; ctx.fillRect(p.x + p.hw - 2, p.y + p.hh, 0.9, 1.6);
        ctx.fillStyle = '#3a3a3a'; ctx.fillRect(p.x + p.hw - 2.15, p.y + p.hh + 1.5, 1.2, 0.3);
        ctx.fillStyle = '#ffe9a0';
        ctx.beginPath(); ctx.arc(p.x + p.hw - 0.2, (top + bottom) / 2 + 0.6, 0.45, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#ffe9b0';
      for (let x = p.x - p.hw + 1.2; x < p.x + p.hw - 1.4; x += 1.8) {
        ctx.fillRect(x, top - 2.2, 1.1, 1.1);
        ctx.fillStyle = 'rgba(80,60,40,0.4)'; ctx.fillRect(x, top - 1.65, 1.1, 0.55); ctx.fillStyle = '#ffe9b0';
      }
      // wheels turning
      for (let x = p.x - p.hw + 1.4; x < p.x + p.hw - 0.8; x += p.hw - 0.4) {
        ctx.save(); ctx.translate(x, bottom); ctx.rotate(-t * 18);
        ctx.fillStyle = '#2a2a30'; ctx.beginPath(); ctx.arc(0, 0, 0.7, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#8a8a98'; ctx.lineWidth = 0.1;
        for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-0.6 * Math.cos(k), -0.6 * Math.sin(k)); ctx.lineTo(0.6 * Math.cos(k), 0.6 * Math.sin(k)); ctx.stroke(); }
        ctx.restore();
      }
      ctx.strokeStyle = O; ctx.lineWidth = 0.08; ctx.strokeRect(p.x - p.hw + 0.3, bottom, p.hw * 2 - 0.6, top - bottom);
    });
    // couplers between carriages
    ctx.fillStyle = '#3a3a40';
    const ps = map.arena.platforms;
    for (let i = 0; i < ps.length - 1; i++) ctx.fillRect(ps[i].x + ps[i].hw - 0.4, map.arena.deathY + 2.2, ps[i + 1].x - ps[i + 1].hw - ps[i].x - ps[i].hw + 0.8, 0.3);
  },
  platform(ctx, p) {
    const s = slab(ctx, p, '#5a5a66', '#33333c', '#1a1a20');
    ctx.fillStyle = '#7a7a88'; ctx.fillRect(s.x0, p.y + p.hh - 0.1, s.w, 0.1);
    ctx.strokeStyle = '#46464f'; ctx.lineWidth = 0.05;
    for (let x = s.x0 + 0.8; x < s.x0 + s.w; x += 0.8) { ctx.beginPath(); ctx.moveTo(x, s.y0 + 0.05); ctx.lineTo(x, s.y0 + s.h - 0.12); ctx.stroke(); }
  },
  // The ground rushing past under the train: gravel, sleepers and rails.
  drawHazard(ctx, map, view) {
    const top = map.hazardY + 0.4, t = map.time;
    ctx.fillStyle = '#4a3a34'; ctx.fillRect(view.x0 - 2, top - 30, view.x1 - view.x0 + 4, 30);
    ctx.fillStyle = '#6a5a50'; ctx.fillRect(view.x0 - 2, top - 0.5, view.x1 - view.x0 + 4, 0.5);
    ctx.fillStyle = '#3a2a22';
    for (let x = view.x0 - 2 + wrap(-t * TRAIN_SPEED, 1.6); x < view.x1 + 2; x += 1.6) ctx.fillRect(x, top - 0.45, 0.6, 0.3);
    ctx.fillStyle = '#b8b8c4'; ctx.fillRect(view.x0 - 2, top - 0.2, view.x1 - view.x0 + 4, 0.12);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    for (let i = 0; i < 30; i++) ctx.fillRect(view.x0 + wrap(hash(i) * 60 - t * TRAIN_SPEED, view.x1 - view.x0 + 4) - 2, top - 0.9 - hash(i, 2) * 3, 0.5, 0.05);
  },
  ambient(ctx, map, view, layer) {
    const t = map.time;
    if (layer === 'back') {
      // locomotive smoke puffs trailing backward
      const loco = map.arena.platforms[1];
      for (let i = 0; i < 9; i++) {
        const k = fract(t * 0.6 + i / 9);
        const x = loco.x + loco.hw - 1.55 - k * 22, y = loco.y + loco.hh + 2 + k * 4 + Math.sin(i * 3 + t) * 0.3;
        ctx.globalAlpha = 0.45 * (1 - k);
        ctx.fillStyle = '#e8e0e8';
        ctx.beginPath(); ctx.arc(x, y, 0.5 + k * 1.8, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // speed lines
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.04;
    for (let i = 0; i < Math.round((layer === 'back' ? 10 : 5) * (map.detail ?? 1)); i++) {
      const x = view.x0 + wrap(hash(i, 5) * 80 - t * 60, view.x1 - view.x0 + 8) - 4, y = hash(i, 6) * 14 - 1;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 2.5, y); ctx.stroke();
    }
  },
  front(ctx, map, view) {
    const t = map.time;
    // telegraph poles flashing past in the foreground
    ctx.fillStyle = 'rgba(26,18,30,0.55)';
    const gap = 46;
    for (let x = view.x0 - 2 + wrap(-t * TRAIN_SPEED * 1.6, gap); x < view.x1 + 2; x += gap) {
      ctx.fillRect(x, map.arena.deathY - 2, 0.7, 26);
      ctx.fillRect(x - 1.2, map.arena.deathY + 21, 3.1, 0.3);
    }
    // the low bridge girder and its warning sign
    const b = bridgeAt(map.arena, map.roundTime ?? 0);
    if (!b) return;
    const br = map.arena.bridge;
    if (b.warn > 0) {
      // flashing LOW BRIDGE sign at the right edge, at the girder's height
      if (Math.sin(t * 16) > -0.2) {
        const x = view.x1 - 2.6, y = br.y + 0.4;
        ctx.fillStyle = '#ffd23c'; ctx.strokeStyle = O; ctx.lineWidth = 0.1;
        ctx.beginPath(); ctx.moveTo(x, y + 1.3); ctx.lineTo(x + 1.4, y - 1); ctx.lineTo(x - 1.4, y - 1); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = O; ctx.fillRect(x - 0.09, y - 0.45, 0.18, 1); ctx.fillRect(x - 0.09, y - 0.8, 0.18, 0.18);
        ctx.strokeStyle = 'rgba(255,210,60,0.6)'; ctx.lineWidth = 0.12;
        ctx.beginPath(); ctx.moveTo(x - 2.2, y - 1.6); ctx.lineTo(view.x0, y - 1.6); ctx.stroke();
      }
      return;
    }
    // a road bridge seen side-on: steel girder deck, road and railings on top, lamp posts
    const x0 = b.x, x1 = b.x + br.length, yb = br.y, yt = br.y + 1.6;
    ctx.fillStyle = '#4a4f5a'; ctx.fillRect(x0, yb, x1 - x0, yt - yb);
    ctx.strokeStyle = '#2a2e36'; ctx.lineWidth = 0.12;
    ctx.beginPath();
    for (let x = x0; x < x1 - 0.1; x += 1) { ctx.moveTo(x, yb); ctx.lineTo(x + 0.5, yt); ctx.lineTo(x + 1, yb); }
    ctx.stroke();
    ctx.strokeRect(x0, yb, x1 - x0, yt - yb);
    ctx.fillStyle = '#ffd23c';
    for (let x = x0; x < x1; x += 0.6) ctx.fillRect(x, yb, 0.3, 0.22);
    ctx.fillStyle = '#2e3138'; ctx.fillRect(x0 - 0.2, yt, x1 - x0 + 0.4, 0.35);
    ctx.strokeStyle = '#8a909c'; ctx.lineWidth = 0.08;
    ctx.beginPath(); ctx.moveTo(x0, yt + 1); ctx.lineTo(x1, yt + 1);
    for (let x = x0 + 0.3; x < x1; x += 0.7) { ctx.moveTo(x, yt + 0.35); ctx.lineTo(x, yt + 1); }
    ctx.stroke();
    for (const x of [x0 + 0.8, x1 - 0.8]) {
      ctx.fillStyle = '#3a3e48'; ctx.fillRect(x - 0.06, yt + 0.35, 0.12, 2.2);
      ctx.fillStyle = '#ffe9a0'; ctx.shadowColor = '#ffe9a0'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(x + 0.2, yt + 2.5, 0.15, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    }
  },
};

// ---- Volcano ------------------------------------------------------------------------------------
const volcano = {
  hazard: { top: '#ffcf3a', body: '#ff6a1f', deep: '#c8201a', foam: '#ffe9a0' },
  sky(ctx, engine, w, h) {
    skyGradient(ctx, w, h, [[0, '#1a0606'], [0.55, '#4a1208'], [1, '#a8340f']]);
    const px = engine.camera.x * 6, t = engine.time;
    // the volcano with a glowing crater and lava runs
    const cx = w * 0.55 - px * 0.05, base = h * 0.9, top = h * 0.38, hw = w * 0.42;
    ctx.fillStyle = '#2a120e';
    ctx.beginPath(); ctx.moveTo(cx - hw, base); ctx.lineTo(cx - w * 0.07, top); ctx.lineTo(cx + w * 0.07, top); ctx.lineTo(cx + hw, base); ctx.fill();
    ctx.fillStyle = radial(ctx, cx, top, 4, w * 0.18, [[0, 'rgba(255,170,60,0.9)'], [1, 'rgba(255,90,30,0)']]);
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ff7a1f'; ctx.lineWidth = 3; ctx.shadowColor = '#ff7a1f'; ctx.shadowBlur = 12;
    for (const [dx, k] of [[-0.03, 1], [0.025, -1], [0, 0.4]]) {
      ctx.beginPath(); ctx.moveTo(cx + w * dx, top + 4);
      for (let y = top; y < base; y += 12) ctx.lineTo(cx + w * dx + k * (y - top) * 0.35 + Math.sin(y * 0.05 + t) * 4, y);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    // eruption plume
    for (let i = 0; i < 8; i++) {
      const k = fract(t * 0.25 + i / 8);
      ctx.fillStyle = `rgba(70,40,40,${0.5 * (1 - k)})`;
      ctx.beginPath(); ctx.arc(cx + Math.sin(i * 2 + t * 0.3) * 30 * k, top - k * h * 0.4, 20 + k * 70, 0, TAU); ctx.fill();
    }
    ridge(ctx, w, h, { base: 0.92, amp: 0.05, freq: 2.2, seed: 7, color: '#1e0a08', px: px * 0.25 });
  },
  back(ctx, map) {
    // basalt columns under the main rock
    const main = map.arena.platforms[0];
    for (let x = main.x - main.hw + 0.4; x < main.x + main.hw - 0.4; x += 1.05) {
      ctx.fillStyle = Math.floor(x) % 2 ? '#2e2424' : '#382c2a';
      ctx.fillRect(x, map.arena.deathY - 1, 1, main.y - main.hh - map.arena.deathY + 1 - hash(x) * 0.6);
    }
  },
  platform(ctx, p, map) {
    slab(ctx, p, '#3a2e2e', '#1e1616', '#0e0808');
    ctx.fillStyle = '#5a4a44'; ctx.fillRect(p.x - p.hw, p.y + p.hh - 0.14, p.hw * 2, 0.14);
    // glowing lava veins running along the rock, pulsing
    const glow = 0.55 + 0.45 * Math.sin(map.time * 3 + p.x);
    ctx.strokeStyle = `rgba(255,140,40,${glow})`; ctx.lineWidth = 0.07; ctx.shadowColor = '#ff7a1f'; ctx.shadowBlur = 8;
    ctx.beginPath();
    let x = p.x - p.hw + 0.3, y = p.y - p.hh * 0.3;
    ctx.moveTo(x, y);
    while (x < p.x + p.hw - 0.4) {
      x += 0.5 + hash(x, p.y) * 0.6;
      y = p.y + (hash(x, 3) - 0.5) * p.hh * 1.1;
      ctx.lineTo(x, y);
      if (hash(x, 9) > 0.65) { ctx.lineTo(x + 0.2, y - p.hh * 0.6); ctx.moveTo(x, y); }
    }
    ctx.stroke(); ctx.shadowBlur = 0;
    if (p.crumble) cracks(ctx, p, '#ff9a3a', 2);
  },
  ambient(ctx, map, view, layer) {
    particles(ctx, map, view, layer, layer === 'back' ? 26 : 10, (x, y, i, r1) => {
      ctx.fillStyle = i % 2 ? '#ffb21a' : '#ff5a1f';
      ctx.shadowColor = '#ff8a1a'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(x, y, 0.06 + r1 * 0.08, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
    }, { up: true, speed: 0.08 });
    particles(ctx, map, view, layer, 10, (x, y) => { ctx.fillStyle = '#5a4a4a'; ctx.fillRect(x, y, 0.1, 0.1); }, { speed: 0.03 });
  },
};

// ---- Sky Islands --------------------------------------------------------------------------------
const sky = {
  hazard: null,
  rise: '#4a5a7a',
  sky(ctx, engine, w, h) {
    skyGradient(ctx, w, h, [[0, '#4aa8f0'], [0.6, '#9ad4ff'], [1, '#e8f6ff']]);
    const px = engine.camera.x * 6, t = engine.time;
    ctx.fillStyle = radial(ctx, w * 0.2, h * 0.15, 4, h * 0.6, [[0, 'rgba(255,255,230,0.7)'], [1, 'rgba(255,255,230,0)']]);
    ctx.fillRect(0, 0, w, h);
    // distant floating islands
    for (let i = 0; i < 4; i++) {
      const x = wrap(hash(i) * w * 1.4 - px * 0.05 + t * 3, w * 1.4) - w * 0.2, y = h * (0.35 + hash(i, 2) * 0.3), s = 18 + hash(i, 3) * 30;
      ctx.fillStyle = 'rgba(110,150,190,0.55)';
      ctx.beginPath(); ctx.moveTo(x - s * 1.5, y); ctx.lineTo(x + s * 1.5, y); ctx.lineTo(x, y + s * 1.6); ctx.fill();
      ctx.fillStyle = 'rgba(120,180,140,0.6)'; ctx.fillRect(x - s * 1.5, y - s * 0.2, s * 3, s * 0.25);
    }
    // cloud banks drifting
    for (let i = 0; i < 9; i++) {
      const x = wrap(hash(i, 4) * w * 1.5 - px * (0.08 + (i % 3) * 0.05) + t * (6 + i), w * 1.5) - w * 0.25, y = h * (0.55 + (i % 3) * 0.14), s = 40 + hash(i, 5) * 60;
      ctx.fillStyle = `rgba(255,255,255,${0.55 + (i % 3) * 0.15})`;
      for (const [dx, dy, k] of [[-0.8, 0.1, 0.7], [0, -0.2, 1], [0.8, 0.05, 0.75], [0.3, 0.3, 0.8]]) { ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, s * k * 0.6, 0, TAU); ctx.fill(); }
    }
    // birds
    ctx.strokeStyle = 'rgba(40,60,90,0.6)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const x = wrap(hash(i, 6) * w + t * 25, w + 60) - 30, y = h * (0.2 + hash(i, 7) * 0.2) + Math.sin(t * 2 + i) * 6, f = Math.sin(t * 8 + i) * 4;
      ctx.beginPath(); ctx.moveTo(x - 7, y - f); ctx.quadraticCurveTo(x - 3, y - 4, x, y); ctx.quadraticCurveTo(x + 3, y - 4, x + 7, y - f); ctx.stroke();
    }
  },
  back(ctx, map) {
    // waterfalls pouring off the islands into the sky below
    const t = map.time;
    for (const p of map.arena.platforms) {
      if (p.hh < 0.45) continue;
      const x = p.x + p.hw * 0.55, y = p.y - p.hh * 2;
      ctx.fillStyle = grad(ctx, 0, y, 0, y - 14, [[0, 'rgba(180,230,255,0.85)'], [1, 'rgba(180,230,255,0)']]);
      ctx.fillRect(x - 0.35, y - 14, 0.7, 14);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.06;
      for (let k = 0; k < 4; k++) { const yy = y - wrap(t * 6 + k * 3.5, 14); ctx.beginPath(); ctx.moveTo(x - 0.25, yy); ctx.lineTo(x - 0.25, yy - 1); ctx.stroke(); }
    }
    // a cloud sea far below
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 18; i++) { ctx.beginPath(); ctx.arc(-26 + i * 3.1, map.arena.deathY + 3.5 + Math.sin(i * 1.7 + t * 0.5) * 0.4, 2.2, 0, TAU); ctx.fill(); }
  },
  platform(ctx, p) {
    if (p.hh <= 0.3) {
      // a solid cloud
      ctx.fillStyle = '#c8d8ec';
      for (let x = p.x - p.hw; x <= p.x + p.hw; x += 0.8) { ctx.beginPath(); ctx.arc(x, p.y - 0.1, 0.55, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#ffffff';
      for (let x = p.x - p.hw + 0.4; x <= p.x + p.hw - 0.2; x += 0.8) { ctx.beginPath(); ctx.arc(x, p.y + 0.15, 0.55, 0, TAU); ctx.fill(); }
      return;
    }
    // an island: rocky underside tapering to a point, earth band, grass top with tufts
    ctx.fillStyle = '#6a5a4e';
    ctx.beginPath(); ctx.moveTo(p.x - p.hw, p.y - p.hh); ctx.lineTo(p.x + p.hw, p.y - p.hh);
    ctx.lineTo(p.x + p.hw * 0.4, p.y - p.hh - p.hw * 0.6); ctx.lineTo(p.x - p.hw * 0.15, p.y - p.hh - p.hw * 0.9); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = O; ctx.lineWidth = 0.08; ctx.stroke();
    ctx.fillStyle = '#4a3e36';
    ctx.beginPath(); ctx.moveTo(p.x + p.hw * 0.1, p.y - p.hh); ctx.lineTo(p.x + p.hw * 0.4, p.y - p.hh - p.hw * 0.6); ctx.lineTo(p.x - p.hw * 0.15, p.y - p.hh - p.hw * 0.9); ctx.closePath(); ctx.fill();
    slab(ctx, p, '#8a5a3a', '#5a3a24', O);
    ctx.fillStyle = '#6fcf4a'; ctx.fillRect(p.x - p.hw - 0.1, p.y + p.hh - 0.3, p.hw * 2 + 0.2, 0.3);
    ctx.fillStyle = '#4aa830';
    for (let x = p.x - p.hw; x < p.x + p.hw; x += 0.45) { ctx.beginPath(); ctx.moveTo(x, p.y + p.hh); ctx.lineTo(x + 0.12, p.y + p.hh + 0.28 + hash(x) * 0.15); ctx.lineTo(x + 0.24, p.y + p.hh); ctx.fill(); }
    // hanging roots
    ctx.strokeStyle = '#4a7a2a'; ctx.lineWidth = 0.06;
    for (let k = 0; k < 3; k++) { const x = p.x - p.hw * 0.6 + k * p.hw * 0.5; ctx.beginPath(); ctx.moveTo(x, p.y - p.hh); ctx.quadraticCurveTo(x + 0.3, p.y - p.hh - 0.8, x, p.y - p.hh - 1.4 - hash(x) * 0.8); ctx.stroke(); }
  },
  ambient(ctx, map, view, layer) {
    particles(ctx, map, view, layer, layer === 'back' ? 8 : 4, (x, y, i) => {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(x, y, 0.4 + (i % 3) * 0.2, 0, TAU); ctx.arc(x + 0.5, y + 0.1, 0.35, 0, TAU); ctx.fill();
    }, { speed: 0.004, drift: 0.08 });
  },
};

// ---- Frozen Peak --------------------------------------------------------------------------------
const frozen = {
  hazard: { top: '#d8f6ff', body: '#5ab0d8', deep: '#2a6a98', foam: '#ffffff' },
  sky(ctx, engine, w, h) {
    skyGradient(ctx, w, h, [[0, '#0e1a3a'], [0.55, '#2a4a7a'], [1, '#7aa8d0']]);
    const px = engine.camera.x * 6, t = engine.time;
    // aurora ribbons
    for (const [c, y0, k] of [['#3cffa8', 0.18, 1], ['#a86bff', 0.28, -0.7]]) {
      ctx.fillStyle = grad(ctx, 0, h * (y0 - 0.12), 0, h * (y0 + 0.12), [[0, rgba(c, 0)], [0.5, rgba(c, 0.35)], [1, rgba(c, 0)]]);
      ctx.beginPath(); ctx.moveTo(0, h * y0);
      for (let x = 0; x <= w; x += 20) ctx.lineTo(x, h * y0 + Math.sin(x * 0.006 * k + t * 0.4) * h * 0.06 - h * 0.08);
      for (let x = w; x >= 0; x -= 20) ctx.lineTo(x, h * y0 + Math.sin(x * 0.006 * k + t * 0.4 + 0.6) * h * 0.06 + h * 0.08);
      ctx.fill();
    }
    for (let i = 0; i < 70; i++) { ctx.fillStyle = `rgba(255,255,255,${0.3 + hash(i, 9) * 0.5})`; ctx.fillRect(wrap(hash(i) * w - px * 0.02, w), hash(i, 2) * h * 0.5, 1.5, 1.5); }
    // snowy peaks with white caps
    const peaks = (base, amp, color, cap, par, seed) => {
      ridge(ctx, w, h, { base, amp, freq: 1.5, seed, color, px: px * par, cap: { color: cap, y: h * (base - amp * 0.4) } });
    };
    peaks(0.62, 0.2, '#4a6a98', 'rgba(230,245,255,0.85)', 0.05, 3);
    ridge(ctx, w, h, { base: 0.78, amp: 0.08, freq: 2.4, seed: 6, color: '#2a4a6a', px: px * 0.15 });
    // pine trees
    ctx.fillStyle = '#1a3048';
    for (let i = 0; i < 14; i++) {
      const x = wrap(hash(i, 3) * w * 1.4 - px * 0.2, w * 1.4) - w * 0.2, y = h * (0.82 + hash(i, 4) * 0.06), s = 14 + hash(i, 5) * 16;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x - s * (0.5 - k * 0.1), y - k * s * 0.5); ctx.lineTo(x, y - (k + 1.6) * s * 0.5); ctx.lineTo(x + s * (0.5 - k * 0.1), y - k * s * 0.5); ctx.fill(); }
    }
  },
  back() {},
  platform(ctx, p, map) {
    const s = slab(ctx, p, 'rgba(178,226,246,0.95)', '#5a90b8', '#2a5a80');
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(s.x0 + 0.3, s.y0 + 0.1); ctx.lineTo(s.x0 + 1.2, s.y0 + 0.1); ctx.lineTo(s.x0 + 0.6, s.y0 + s.h - 0.15); ctx.fill();
    // snow cap with lumps
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(s.x0 - 0.05, p.y + p.hh - 0.16, s.w + 0.1, 0.16);
    for (let x = s.x0 + 0.3; x < s.x0 + s.w; x += 0.9) { ctx.beginPath(); ctx.ellipse(x, p.y + p.hh, 0.4, 0.14 + hash(x) * 0.1, 0, 0, Math.PI); ctx.fill(); }
    // icicles
    ctx.fillStyle = 'rgba(210,240,255,0.95)';
    for (let x = s.x0 + 0.4; x < s.x0 + s.w - 0.2; x += 0.7) {
      const len = 0.3 + hash(x, 2) * 0.7 + Math.sin(map.time + x) * 0.03;
      ctx.beginPath(); ctx.moveTo(x - 0.12, s.y0); ctx.lineTo(x, s.y0 - len); ctx.lineTo(x + 0.12, s.y0); ctx.fill();
    }
    if (p.crumble) cracks(ctx, p, '#ffffff', 3);
  },
  // Ice floes bobbing on the freezing water (drawn over the hazard band).
  afterHazard(ctx, map, view) {
    const top = map.hazardY + 0.4;
    ctx.fillStyle = 'rgba(235,250,255,0.9)';
    for (let i = 0; i < 8; i++) {
      const x = view.x0 + wrap(hash(i) * 50 + map.time * 0.4, view.x1 - view.x0 + 6) - 3, w = 0.8 + hash(i, 2) * 1.2;
      ctx.beginPath(); ctx.ellipse(x, top - 0.05 + Math.sin(map.time * 1.5 + i) * 0.08, w, 0.18, 0, 0, TAU); ctx.fill();
    }
  },
  ambient(ctx, map, view, layer) {
    particles(ctx, map, view, layer, layer === 'back' ? 34 : 14, (x, y, i, r1) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x + Math.sin(map.time + i) * 0.4, y, 0.05 + r1 * 0.07, 0, TAU); ctx.fill();
    }, { speed: 0.03 });
  },
};

// ---- Factory ------------------------------------------------------------------------------------
function gear(ctx, x, y, r, teeth, angle, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) { const a = (i / (teeth * 2)) * TAU; const rr = i % 2 ? r : r * 1.18; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
  // hub, spokes and axle (painted, not cut out: the canvas must stay opaque)
  ctx.fillStyle = 'rgba(30,33,40,0.9)';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, TAU); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = r * 0.16;
  for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62); ctx.stroke(); }
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, TAU); ctx.fill();
  ctx.restore();
}
const factory = {
  hazard: { top: '#c8ff5a', body: '#5ad82a', deep: '#2a8a1a', foam: '#f0ffc0' },
  sky(ctx, engine, w, h) {
    skyGradient(ctx, w, h, [[0, '#1e2128'], [1, '#3e4450']]);
    const px = engine.camera.x * 6, t = engine.time;
    // tall windows with light shafts
    for (let i = 0; i < 5; i++) {
      const x = wrap(i * w * 0.28 - px * 0.08, w * 1.4) - w * 0.2;
      ctx.fillStyle = 'rgba(160,190,220,0.18)'; ctx.fillRect(x, h * 0.08, w * 0.1, h * 0.35);
      ctx.strokeStyle = 'rgba(20,24,30,0.8)'; ctx.lineWidth = 3;
      ctx.strokeRect(x, h * 0.08, w * 0.1, h * 0.35);
      ctx.beginPath(); ctx.moveTo(x + w * 0.05, h * 0.08); ctx.lineTo(x + w * 0.05, h * 0.43); ctx.moveTo(x, h * 0.25); ctx.lineTo(x + w * 0.1, h * 0.25); ctx.stroke();
      ctx.fillStyle = 'rgba(200,220,255,0.06)';
      ctx.beginPath(); ctx.moveTo(x, h * 0.43); ctx.lineTo(x + w * 0.1, h * 0.43); ctx.lineTo(x + w * 0.22, h); ctx.lineTo(x + w * 0.08, h); ctx.fill();
    }
    // big turning gears and pipes
    gear(ctx, w * 0.15 - px * 0.1, h * 0.7, h * 0.16, 12, t * 0.3, 'rgba(80,86,98,0.9)');
    gear(ctx, w * 0.15 - px * 0.1 + h * 0.3, h * 0.55, h * 0.1, 9, -t * 0.48, 'rgba(70,76,88,0.9)');
    gear(ctx, w * 0.85 - px * 0.1, h * 0.78, h * 0.2, 14, -t * 0.25, 'rgba(80,86,98,0.9)');
    ctx.strokeStyle = '#5a4a3a'; ctx.lineWidth = h * 0.03;
    ctx.beginPath(); ctx.moveTo(0, h * 0.5); ctx.lineTo(w * 0.4 - px * 0.12, h * 0.5); ctx.lineTo(w * 0.4 - px * 0.12, h * 0.95); ctx.stroke();
    ctx.strokeStyle = '#4a5a6a';
    ctx.beginPath(); ctx.moveTo(w, h * 0.35); ctx.lineTo(w * 0.62 - px * 0.12, h * 0.35); ctx.lineTo(w * 0.62 - px * 0.12, h); ctx.stroke();
  },
  back(ctx, map) {
    const t = map.time;
    // hazard-striped pit walls
    const W = map.arena.widen ?? 1;
    for (const sx of [-1, 1]) {
      const x = sx * 14 * W;
      ctx.fillStyle = '#2e3138'; ctx.fillRect(x - 0.8, map.arena.deathY - 1, 1.6, 4);
      for (let y = map.arena.deathY; y < map.arena.deathY + 3; y += 0.6) { ctx.fillStyle = (y * 10) % 12 < 6 ? '#ffd23c' : '#1a1a1a'; ctx.fillRect(x - 0.8, y, 1.6, 0.3); }
    }
    // the crane rail and the piston's hydraulic column
    const ps = map.arena.platforms, crane = map.platformView?.[3] ?? ps[3], piston = map.platformView?.[2] ?? ps[2];
    ctx.fillStyle = '#3a3e48'; ctx.fillRect(-14 * W, ps[3].y + 3.4, 28 * W, 0.5);
    ctx.strokeStyle = '#1e2026'; ctx.lineWidth = 0.08;
    ctx.beginPath(); ctx.moveTo(crane.x, ps[3].y + 3.4); ctx.lineTo(crane.x, crane.y + crane.hh); ctx.stroke();
    ctx.fillStyle = '#ffd23c'; ctx.fillRect(crane.x - 0.5, ps[3].y + 3.2, 1, 0.5);
    ctx.fillStyle = '#7a808c'; ctx.fillRect(piston.x - 0.45, map.arena.deathY - 1, 0.9, piston.y - piston.hh - map.arena.deathY + 1);
    ctx.fillStyle = '#9aa0ac'; ctx.fillRect(piston.x - 0.3, map.arena.deathY - 1, 0.18, piston.y - piston.hh - map.arena.deathY + 1);
    // steam from vents
    for (let i = 0; i < 6; i++) {
      const k = fract(t * 0.5 + i / 6);
      ctx.fillStyle = `rgba(220,225,235,${0.35 * (1 - k)})`;
      ctx.beginPath(); ctx.arc((-14 + (i % 2) * 28) * W + Math.sin(i + t) * 0.4, map.arena.deathY + 3 + k * 6, 0.5 + k * 1.5, 0, TAU); ctx.fill();
    }
  },
  platform(ctx, p, map) {
    if (p.conveyor) {
      const s = slab(ctx, p, '#2a2c32', '#16171b', '#0a0a0c');
      // rollers at both ends and moving chevrons showing the belt direction
      ctx.fillStyle = '#6a707c';
      for (const x of [s.x0 + 0.35, s.x0 + s.w - 0.35]) { ctx.beginPath(); ctx.arc(x, p.y, p.hh * 0.85, 0, TAU); ctx.fill(); }
      ctx.save();
      ctx.beginPath(); ctx.rect(s.x0 + 0.7, s.y0, s.w - 1.4, s.h); ctx.clip();
      // round clock: the belt (and its chevrons) only start at "GO!"
      const dir = Math.sign(p.conveyor), off = wrap(map.roundTime * p.conveyor * 0.5, 1.2);
      ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = 0.1;
      for (let x = s.x0 - 1.2 + off; x < s.x0 + s.w + 1.2; x += 1.2) { ctx.beginPath(); ctx.moveTo(x - dir * 0.25, p.y + 0.25); ctx.lineTo(x + dir * 0.1, p.y); ctx.lineTo(x - dir * 0.25, p.y - 0.25); ctx.stroke(); }
      ctx.restore();
      ctx.fillStyle = '#4a4e58'; ctx.fillRect(s.x0, p.y + p.hh - 0.1, s.w, 0.1);
      return;
    }
    const s = slab(ctx, p, '#7a808c', '#4a4e58', '#22252c');
    for (let x = s.x0; x < s.x0 + s.w; x += 0.6) { ctx.fillStyle = Math.round((x - s.x0) / 0.6) % 2 ? '#ffd23c' : '#1a1a1a'; ctx.fillRect(x, s.y0, Math.min(0.6, s.x0 + s.w - x), 0.12); }
    ctx.fillStyle = '#b8bec8'; ctx.fillRect(s.x0, p.y + p.hh - 0.08, s.w, 0.08);
    if (p.move?.dx) {
      // crane hook under the hanging platform
      ctx.strokeStyle = '#2a2c32'; ctx.lineWidth = 0.12;
      ctx.beginPath(); ctx.arc(p.x, p.y - p.hh - 0.5, 0.35, -0.2, Math.PI + 0.6); ctx.stroke();
    }
  },
  afterHazard(ctx, map, view) {
    // bubbles popping in the acid
    const top = map.hazardY + 0.4;
    ctx.fillStyle = 'rgba(230,255,190,0.8)';
    for (let i = 0; i < 10; i++) {
      const k = fract(map.time * 0.7 + hash(i));
      const x = view.x0 + hash(i, 2) * (view.x1 - view.x0);
      ctx.beginPath(); ctx.arc(x, top - 1.5 + k * 1.4, 0.08 + k * 0.12, 0, TAU); ctx.fill();
    }
  },
  ambient(ctx, map, view, layer) {
    // welding sparks dripping from the crane rail
    particles(ctx, map, view, layer, layer === 'back' ? 10 : 6, (x, y, i) => {
      ctx.fillStyle = i % 2 ? '#ffd23c' : '#ff9a2a';
      ctx.fillRect(x, y, 0.06, 0.2);
    }, { speed: 0.12, drift: 0.002 });
  },
};

// ---- Graveyard ----------------------------------------------------------------------------------
function lightning(t) {
  // a strike every ~8 s: returns 0..1 brightness
  const k = fract(t / 8.3);
  return k < 0.02 ? 1 : k < 0.035 ? 0.3 : k < 0.05 ? 0.8 : 0;
}
const graveyard = {
  hazard: null,
  rise: '#5aff9a',
  sky(ctx, engine, w, h) {
    skyGradient(ctx, w, h, [[0, '#07081a'], [0.6, '#1e1a3e'], [1, '#3a2a5a']]);
    const px = engine.camera.x * 6, t = engine.time;
    for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(255,255,255,${0.2 + hash(i, 8) * 0.5})`; ctx.fillRect(wrap(hash(i) * w - px * 0.02, w), hash(i, 2) * h * 0.5, 1.2, 1.2); }
    // full moon with craters and a halo
    const mx = w * 0.75 - px * 0.03, my = h * 0.22, mr = Math.min(w, h) * 0.09;
    ctx.fillStyle = radial(ctx, mx, my, mr, mr * 4, [[0, 'rgba(220,230,255,0.35)'], [1, 'rgba(220,230,255,0)']]);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#eef0ff'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(160,170,200,0.45)';
    for (const [dx, dy, r] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [0.05, 0.4, 0.12]]) { ctx.beginPath(); ctx.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU); ctx.fill(); }
    // church and dead trees on the hill
    ridge(ctx, w, h, { base: 0.8, amp: 0.06, freq: 1.4, seed: 9, color: '#110f22', px: px * 0.1 });
    const cx = wrap(w * 0.25 - px * 0.1, w * 1.3) - w * 0.15, cy = h * 0.74;
    ctx.fillStyle = '#110f22';
    ctx.fillRect(cx - 40, cy - 60, 80, 60); ctx.fillRect(cx - 12, cy - 120, 24, 60);
    ctx.beginPath(); ctx.moveTo(cx - 16, cy - 120); ctx.lineTo(cx, cy - 160); ctx.lineTo(cx + 16, cy - 120); ctx.fill();
    ctx.fillRect(cx - 2, cy - 178, 4, 22); ctx.fillRect(cx - 8, cy - 170, 16, 4);
    ctx.fillStyle = 'rgba(255,210,120,0.6)'; ctx.fillRect(cx - 4, cy - 100, 8, 12);
    ctx.strokeStyle = '#110f22'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const tx of [0.55, 0.92]) {
      const x = wrap(w * tx - px * 0.12, w * 1.3) - w * 0.15, y = h * 0.8;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 6, y - 90); ctx.moveTo(x + 4, y - 50); ctx.lineTo(x - 30, y - 85); ctx.moveTo(x + 6, y - 70); ctx.lineTo(x + 40, y - 100); ctx.moveTo(x - 18, y - 70); ctx.lineTo(x - 26, y - 100); ctx.stroke();
    }
    // bats crossing the moon
    ctx.fillStyle = '#05050f';
    for (let i = 0; i < 5; i++) {
      const x = wrap(hash(i, 4) * w + t * (30 + i * 8), w + 80) - 40, y = h * (0.15 + hash(i, 5) * 0.25) + Math.sin(t * 3 + i) * 10, f = Math.sin(t * 14 + i) * 5;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 9, y - 3 - f); ctx.lineTo(x - 5, y + 1); ctx.lineTo(x, y + 2); ctx.lineTo(x + 5, y + 1); ctx.lineTo(x + 9, y - 3 - f); ctx.closePath(); ctx.fill();
    }
    // lightning: a bolt and a flash
    const L = lightning(t);
    if (L > 0) {
      const seed = Math.floor(t / 8.3);
      ctx.strokeStyle = `rgba(230,235,255,${L})`; ctx.lineWidth = 3;
      ctx.beginPath(); let x = w * (0.2 + hash(seed) * 0.6), y = 0; ctx.moveTo(x, y);
      while (y < h * 0.7) { x += (hash(seed, y) - 0.5) * 60; y += 30 + hash(seed, y + 1) * 30; ctx.lineTo(x, y); }
      ctx.stroke();
      ctx.fillStyle = `rgba(200,210,255,${L * 0.35})`; ctx.fillRect(0, 0, w, h);
    }
  },
  back(ctx, map) {
    const ps = map.arena.platforms;
    // tombstones and crosses on the two grounds
    for (const p of [ps[0], ps[1]]) {
      for (let i = 0; i < 4; i++) {
        const x = p.x - p.hw + 1 + i * (p.hw * 2 - 2) / 3, y = p.y + p.hh;
        ctx.save(); ctx.translate(x, y); ctx.rotate((hash(x) - 0.5) * 0.2);
        ctx.fillStyle = '#5a5a6e'; ctx.strokeStyle = O; ctx.lineWidth = 0.07;
        if (i % 2) { ctx.fillRect(-0.12, 0, 0.24, 1.6); ctx.fillRect(-0.5, 1.0, 1, 0.22); }
        else { ctx.beginPath(); ctx.moveTo(-0.5, 0); ctx.lineTo(-0.5, 1.1); ctx.arc(0, 1.1, 0.5, Math.PI, 0, true); ctx.lineTo(0.5, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#3a3a4a'; ctx.fillRect(-0.25, 0.8, 0.5, 0.06); ctx.fillRect(-0.25, 0.6, 0.5, 0.06); }
        ctx.restore();
      }
    }
    // the crypt under the top platform
    const top = ps[ps.length - 1];
    ctx.fillStyle = '#3e3a4e'; ctx.fillRect(top.x - top.hw + 0.4, ps[0].y + ps[0].hh - 9, top.hw * 2 - 0.8, top.y - top.hh - (ps[0].y + ps[0].hh - 9));
    ctx.fillStyle = '#1a1626'; ctx.beginPath(); ctx.arc(top.x, top.y - top.hh - 3.6, 1.2, Math.PI, 0, true); ctx.fill();
    ctx.fillRect(top.x - 1.2, top.y - top.hh - 3.6, 2.4, -3);
    // bridge ropes between the two grounds (sagging)
    ctx.strokeStyle = '#8a6a4a'; ctx.lineWidth = 0.08;
    for (const dy of [0, 1.2]) { ctx.beginPath(); ctx.moveTo(ps[0].x + ps[0].hw, ps[0].y + ps[0].hh + dy); ctx.quadraticCurveTo(0, -0.4 + dy, ps[1].x - ps[1].hw, ps[1].y + ps[1].hh + dy); ctx.stroke(); }
    // the open grave: darkness and ghost-green mist
    ctx.fillStyle = grad(ctx, 0, -1, 0, map.arena.deathY, [[0, 'rgba(10,8,20,0)'], [1, 'rgba(10,8,20,1)']]);
    const W = map.arena.widen ?? 1;
    ctx.fillRect(-6 * W, map.arena.deathY - 6, 12 * W, 5 - map.arena.deathY);
  },
  platform(ctx, p) {
    if (p.plank) {
      slab(ctx, p, '#7a5a3a', '#4a3424', '#2a1a10');
      ctx.strokeStyle = '#5a3e26'; ctx.lineWidth = 0.04;
      ctx.beginPath(); ctx.moveTo(p.x - p.hw, p.y); ctx.lineTo(p.x + p.hw, p.y); ctx.stroke();
      ctx.fillStyle = '#2a2a2a'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(p.x + sx * (p.hw - 0.2), p.y + 0.05, 0.05, 0, TAU); ctx.fill(); }
      return;
    }
    const s = slab(ctx, p, '#3a3044', '#221c2a', O);
    ctx.fillStyle = '#3f5a3a'; ctx.fillRect(s.x0, p.y + p.hh - 0.18, s.w, 0.18);
    ctx.fillStyle = '#2e4a2c';
    for (let x = s.x0; x < s.x0 + s.w; x += 0.35) { ctx.beginPath(); ctx.moveTo(x, p.y + p.hh); ctx.lineTo(x + 0.1, p.y + p.hh + 0.2 + hash(x) * 0.15); ctx.lineTo(x + 0.2, p.y + p.hh); ctx.fill(); }
  },
  ambient(ctx, map, view, layer) {
    const t = map.time;
    // drifting fog wisps
    for (let i = 0; i < Math.round((layer === 'back' ? 6 : 3) * (map.detail ?? 1)); i++) {
      const x = view.x0 + wrap(hash(i, 3) * 60 + t * (0.6 + hash(i) * 0.6), view.x1 - view.x0 + 12) - 6, y = -1 + hash(i, 4) * 3;
      ctx.fillStyle = radial(ctx, x, y, 0, 4, [[0, 'rgba(160,255,200,0.12)'], [1, 'rgba(160,255,200,0)']]);
      ctx.fillRect(x - 4, y - 4, 8, 8);
    }
    // will-o'-wisps
    particles(ctx, map, view, layer, layer === 'back' ? 8 : 3, (x, y, i) => {
      ctx.shadowColor = '#5aff9a'; ctx.shadowBlur = 10;
      ctx.fillStyle = i % 3 ? '#9affc8' : '#c8a8ff';
      ctx.beginPath(); ctx.arc(x + Math.sin(t * 2 + i) * 0.6, y, 0.09, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
    }, { up: true, speed: 0.02 });
  },
  // a white flash over everything during a lightning strike
  flash: (t) => lightning(t) * 0.25,
};

// ---- Testing range (the Weapons screen): a blue lab with a tiled wall, lamps and a marked floor ----
const range = {
  hazard: null,
  rise: '#3fb6ff',
  sky(ctx, engine, w, h) { skyGradient(ctx, w, h, [[0, '#1466c4'], [0.6, '#2b8ff2'], [1, '#0f57ad']]); },
  back(ctx, map, view) {
    const x0 = Math.floor(view.x0 / 2) * 2;
    // wall tiles, with a darker wainscot
    ctx.fillStyle = 'rgba(6, 34, 92, 0.35)';
    ctx.fillRect(view.x0, 0, view.x1 - view.x0, 2);
    ctx.strokeStyle = 'rgba(160, 215, 255, 0.2)'; ctx.lineWidth = 0.05;
    ctx.beginPath();
    for (let x = x0; x <= view.x1; x += 2) { ctx.moveTo(x, 0); ctx.lineTo(x, 22); }
    for (let y = 2; y <= 22; y += 2) { ctx.moveTo(view.x0, y); ctx.lineTo(view.x1, y); }
    ctx.stroke();
    // a target painted on the wall behind each end, and a hazard stripe along the skirting
    for (const x of [-9, 9]) {
      [['#ffffff', 2.2], ['#2b8ff2', 1.7], ['#ffffff', 1.2], ['#ffd23f', 0.65]].forEach(([c, r]) => {
        ctx.globalAlpha = 0.28; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, 4.6, r, 0, TAU); ctx.fill();
      });
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(view.x0, 0.12, view.x1 - view.x0, 0.22);
    ctx.fillStyle = '#0b3f8f';
    for (let x = x0; x <= view.x1; x += 1) { ctx.beginPath(); ctx.moveTo(x, 0.12); ctx.lineTo(x + 0.4, 0.12); ctx.lineTo(x + 0.6, 0.34); ctx.lineTo(x + 0.2, 0.34); ctx.fill(); }
    // strip lamps and their light
    for (const x of [-12, -4, 4, 12]) {
      ctx.fillStyle = grad(ctx, 0, 9, 0, 0, [[0, 'rgba(200, 235, 255, 0.3)'], [1, 'rgba(200, 235, 255, 0)']]);
      ctx.beginPath(); ctx.moveTo(x - 1.6, 9); ctx.lineTo(x + 1.6, 9); ctx.lineTo(x + 3.6, 0); ctx.lineTo(x - 3.6, 0); ctx.fill();
      ctx.fillStyle = '#eaf7ff'; ctx.fillRect(x - 1.6, 9, 3.2, 0.22);
    }
  },
  platform(ctx, p) {
    const x0 = p.x - p.hw, top = p.y + p.hh;
    ctx.fillStyle = '#0b3f8f'; ctx.fillRect(x0, p.y - p.hh, p.hw * 2, p.hh * 2);
    if (p.hw < 1) { ctx.fillStyle = '#46bcff'; ctx.fillRect(p.x < 0 ? x0 + p.hw * 2 - 0.12 : x0, p.y - p.hh, 0.12, p.hh * 2); return; }
    ctx.fillStyle = '#134fae'; ctx.fillRect(x0, top - 0.9, p.hw * 2, 0.9);
    ctx.fillStyle = '#8fe9ff'; ctx.fillRect(x0, top - 0.12, p.hw * 2, 0.12);
    // distance marks from the middle: a long one every 5
    ctx.fillStyle = 'rgba(200, 235, 255, 0.75)';
    for (let i = -15; i <= 15; i++) { const long = i % 5 === 0; ctx.fillRect(i - 0.04, top - (long ? 0.65 : 0.38), 0.08, long ? 0.5 : 0.22); }
  },
  ambient() {},
  front() {},
};

// ---- Fitting room (the Skins screen): a plain grey prototype grid ----
const fitting = {
  hazard: null,
  rise: '#9aa0a8',
  sky(ctx, engine, w, h) { ctx.fillStyle = '#8b9098'; ctx.fillRect(0, 0, w, h); },
  back(ctx, map, view) {
    const grid = (step, width, color) => {
      ctx.strokeStyle = color; ctx.lineWidth = width;
      ctx.beginPath();
      for (let x = Math.ceil(view.x0 / step) * step; x <= view.x1; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, 22); }
      for (let y = step; y <= 22; y += step) { ctx.moveTo(view.x0, y); ctx.lineTo(view.x1, y); }
      ctx.stroke();
    };
    grid(0.5, 0.015, 'rgba(255, 255, 255, 0.16)');
    grid(2, 0.035, 'rgba(255, 255, 255, 0.34)');
  },
  platform(ctx, p) {
    const x0 = p.x - p.hw, y0 = p.y - p.hh, w = p.hw * 2, top = p.y + p.hh;
    ctx.fillStyle = '#5f646c'; ctx.fillRect(x0, y0, w, p.hh * 2);
    if (p.hw < 1) return;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let x = Math.ceil(x0); x <= x0 + w; x += 1) ctx.fillRect(x - 0.01, y0, 0.02, p.hh * 2);
    for (let y = top - 1; y > y0; y -= 1) ctx.fillRect(x0, y - 0.01, w, 0.02);
    ctx.fillStyle = '#c9cdd3'; ctx.fillRect(x0, top - 0.05, w, 0.05);
  },
  ambient() {},
  front() {},
};

export const MAP_ART = { range, fitting, street, tavern, space, desert, train, volcano, sky, frozen, factory, graveyard };
