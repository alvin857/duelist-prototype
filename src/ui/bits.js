import { displayPrefs } from '../render/prefs.js';

// Painting the small pictures that move in the tavern and the market street (tavernBits.js,
// streetBits.js): each is painted once, then only placed (cutouts, game/render.js drawCutouts).
export const O = '#1c1a2a';
export const TAU = Math.PI * 2;
const made = new Map();
// key: what it's kept under; n: frames side by side, paint(ctx, frame)
export function pic(key, w, h, paint, n = 1) {
  if (!made.has(key)) {
    const img = document.createElement('canvas'), k = 3;
    img.width = w * n * k; img.height = h * k;
    const ctx = img.getContext('2d');
    ctx.scale(k, k); ctx.lineJoin = ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) { ctx.save(); ctx.translate(i * w, 0); paint(ctx, i); ctx.restore(); }
    made.set(key, n > 1 ? { img, n } : img);
  }
  return made.get(key);
}
export const path = (ctx, ...p) => { ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); };
export const fill = (ctx, c, line = 2.5) => { ctx.closePath(); if (line) { ctx.strokeStyle = O; ctx.lineWidth = line; ctx.stroke(); } ctx.fillStyle = c; ctx.fill(); };
export const disc = (ctx, c, x, y, r, line = 0) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); fill(ctx, c, line); };

// A soft round light, to add to what's under it.
export const soft = (key, c) => pic(`soft ${key}`, 64, 64, (ctx) => { const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [o, a] of [[0, 1], [0.25, 0.62], [0.5, 0.28], [0.75, 0.08], [1, 0]]) g.addColorStop(o, `rgba(${c}, ${a})`); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); });
export const lights = () => displayPrefs().tier.mapGlow; // lower Visual effects go without
