import { winter } from '../game/season.js';
import { O, TAU, disc, fill, lights, path, pic, soft } from './bits.js';

// What moves about the market street besides its people (game/bazaar.js show).
const smoke = () => pic('smoke', 40, 40, (ctx) => { for (const [x, y, r] of [[14, 23, 11], [25, 24, 12], [20, 14, 11]]) disc(ctx, '#f4ecea', x, y, r); });

// A leaf or a petal (4 frames each), turning over as it falls.
const leaf = () => pic('leaf', 20, 20, (ctx, i) => {
  ctx.translate(10, 10); ctx.rotate(i * 0.8); ctx.scale(1, [1, 0.6, 0.25, 0.6][i % 4]);
  ctx.beginPath(); ctx.moveTo(-8, 0); ctx.quadraticCurveTo(0, -8, 8, 0); ctx.quadraticCurveTo(0, 8, -8, 0); fill(ctx, i < 4 ? '#f2a65a' : '#f3b0c8', 0);
}, 8);

// Standing, and pecking (2 frames).
const pigeon = () => pic('pigeon', 62, 52, (ctx, i) => {
  const down = [0, 15, 19][i], hx = 44 + down * 0.35, hy = 17 + down * 1.25;
  for (const x of [28, 35]) { ctx.strokeStyle = '#e0785f'; ctx.lineWidth = 2.6; path(ctx, x, 38, x + 1, 50, x + 6, 50); ctx.stroke(); }
  path(ctx, 14, 26, 1, 34, 16, 36); fill(ctx, '#6f7890', 4);
  ctx.strokeStyle = O; ctx.lineWidth = 15; path(ctx, 37, 29, hx, hy); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(28, 31, 17, 11, -0.15, 0, TAU); fill(ctx, '#98a2bb', 4);
  ctx.strokeStyle = '#6fa39c'; ctx.lineWidth = 11; path(ctx, 37, 29, hx, hy); ctx.stroke();
  path(ctx, hx + 4, hy - 3, hx + 14, hy + 2 + down * 0.3, hx + 4, hy + 4); fill(ctx, '#f0b45a', 3);
  disc(ctx, '#8f9bb8', hx, hy, 7, 4); disc(ctx, '#8f9bb8', hx, hy, 7); disc(ctx, O, hx + 2, hy - 1, 1.6);
  ctx.beginPath(); ctx.ellipse(24, 30, 11, 6.5, -0.1, 0, TAU); fill(ctx, '#b9c1d4', 0); ctx.strokeStyle = '#6f7890'; ctx.lineWidth = 2; path(ctx, 16, 33, 30, 33); ctx.stroke();
}, 3);

const flake = () => pic('flake', 16, 16, (ctx) => { disc(ctx, 'rgba(150, 180, 220, 0.5)', 8, 8, 7.5); disc(ctx, '#ffffff', 8, 8, 6); });

export const streetBits = () => ({ smoke: smoke(), leaf: leaf(), pigeon: pigeon(), ...(winter() && { flake: flake() }), ...(lights() && { light: soft('lamp', '255, 205, 120') }) });
