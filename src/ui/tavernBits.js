import { O, TAU, disc, fill, lights, path, pic, soft } from './bits.js';
import { goodsArt } from './crowd.js';

// The tavern's changing pictures (game/tavern.js show): each is painted once, then only placed.
const pin = (ctx, x, y) => { disc(ctx, '#d9463c', x, y, 4, 2); disc(ctx, '#ff9d8c', x - 1.2, y - 1.2, 1.3); };

// state: 'open', 'done' (a wax stamp) or 'claimed' (only the corner under the pin is left)
const note = (state, i) => pic(`note ${state} ${i}`, 56, 68, (ctx) => {
  ctx.translate(28, 34); ctx.rotate([-0.05, 0.04, 0.06, -0.03][i]); ctx.translate(-28, -34);
  const c = ['#fff3cf', '#ffe9b8', '#f9efdb', '#ffeec4'][i];
  if (state === 'claimed') { path(ctx, 12, 6, 44, 6, 43, 14, 36, 19, 31, 14, 24, 20, 18, 15, 13, 17); fill(ctx, c); pin(ctx, 28, 9); return; }
  path(ctx, 6, 5, 50, 5, 50, 62, 6, 62); fill(ctx, c);
  ctx.strokeStyle = '#a88862'; ctx.lineWidth = 2.6; ctx.beginPath();
  for (const [y, w] of [[20, 30], [28, 34], [36, 22]]) { ctx.moveTo(12, y); ctx.lineTo(12 + w, y); }
  ctx.stroke();
  if (state === 'done') { disc(ctx, '#c8323c', 35, 48, 10, 2); disc(ctx, '#e5565c', 35, 48, 6.5); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4; path(ctx, 31, 48, 34, 51, 39.5, 45); ctx.stroke(); } else { disc(ctx, '#e0a800', 17, 50, 5, 1.6); disc(ctx, '#ffd23f', 17, 50, 3.4); }
  pin(ctx, 28, 8);
});

const lantern = (lit) => pic(`lantern ${lit}`, 60, 90, (ctx) => {
  if (lit) { const g = ctx.createRadialGradient(30, 54, 3, 30, 54, 30); g.addColorStop(0, 'rgba(255, 214, 120, 0.85)'); g.addColorStop(1, 'rgba(255, 200, 100, 0)'); ctx.fillStyle = g; ctx.fillRect(0, 20, 60, 70); }
  ctx.strokeStyle = '#3c2a35'; ctx.lineWidth = 2.5; path(ctx, 30, 0, 30, 26); ctx.stroke();
  path(ctx, 20, 38, 40, 38, 42, 66, 18, 66); fill(ctx, lit ? '#ffdf80' : '#6f6878');
  if (lit) { ctx.beginPath(); ctx.ellipse(30, 55, 3.6, 8, 0, 0, TAU); fill(ctx, '#ff9a32', 0); }
  ctx.strokeStyle = '#3c2a35'; ctx.lineWidth = 2; path(ctx, 30, 38, 30, 44); ctx.stroke();
  path(ctx, 17, 38, 43, 38, 30, 25); fill(ctx, '#4a4152'); path(ctx, 15, 66, 45, 66, 45, 71, 15, 71); fill(ctx, '#4a4152');
});

// state: 'shut', 'ready' (it shines) or 'open'
const chest = (state) => pic(`chest ${state}`, 100, 92, (ctx) => {
  if (state !== 'shut') { const g = ctx.createRadialGradient(50, 46, 4, 50, 46, 48); g.addColorStop(0, 'rgba(255, 214, 90, 0.7)'); g.addColorStop(1, 'rgba(255, 214, 90, 0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 100, 92); }
  const top = state === 'open' ? 14 : 34;
  ctx.beginPath(); ctx.moveTo(14, top + 20); ctx.lineTo(14, top + 10); ctx.quadraticCurveTo(14, top - 6, 32, top - 6); ctx.lineTo(68, top - 6); ctx.quadraticCurveTo(86, top - 6, 86, top + 10); ctx.lineTo(86, top + 20); fill(ctx, '#a5743f', 3.5);
  if (state === 'open') { path(ctx, 16, 36, 84, 36, 84, 56, 16, 56); fill(ctx, '#3a2218', 3); }
  path(ctx, 14, 54, 86, 54, 84, 89, 16, 89); fill(ctx, '#8a5a2a', 3.5);
  ctx.fillStyle = '#e0a53a'; for (const x of [24, 68]) { ctx.fillRect(x, 54, 8, 34); if (state !== 'open') ctx.fillRect(x, 30, 8, 24); }
  ctx.fillRect(14, 53, 72, 4);
  if (state !== 'open') { path(ctx, 42, 48, 58, 48, 58, 64, 42, 64); fill(ctx, '#ffd23f'); disc(ctx, O, 50, 55, 2.6); }
});

const fire = () => pic('fire', 60, 70, (ctx, i) => {
  const a = (i / 6) * TAU;
  for (const [c, k] of [['#ff5a1f', 1], ['#ffa02e', 0.66], ['#fff0a0', 0.34]]) {
    for (const [x, h, s] of [[17, 36, 0], [30, 56, 2], [43, 34, 4]]) {
      const top = 66 - h * k * (1 + 0.16 * Math.sin(a + s)), sway = 3 * Math.sin(a + s * 1.7);
      ctx.beginPath(); ctx.moveTo(x - 11 * k, 66); ctx.quadraticCurveTo(x - 13 * k, 66 - h * k * 0.4, x + sway, top); ctx.quadraticCurveTo(x + 13 * k, 66 - h * k * 0.4, x + 11 * k, 66); fill(ctx, c, 0);
    }
  }
}, 6);

const flame = () => pic('flame', 22, 36, (ctx, i) => {
  const s = [0, 1.6, 0.4, -1.4][i], h = [30, 27, 31, 28][i];
  for (const [c, k] of [['#ff9a32', 1], ['#fff2b0', 0.52]]) { ctx.beginPath(); ctx.moveTo(11, 35); ctx.bezierCurveTo(11 - 11 * k, 35 - h * k * 0.1, 11 - 5 * k, 35 - h * k * 0.6, 11 + s * k, 35 - h * k); ctx.bezierCurveTo(11 + 6 * k, 35 - h * k * 0.6, 11 + 11 * k, 35 - h * k * 0.1, 11, 35); fill(ctx, c, 0); }
}, 4);

// The barkeep's cat, asleep on the mantelpiece. It knows nothing about any lantern. (Frames: its tail
// hanging, swinging twice, and an ear.)
const cat = () => pic('cat', 72, 60, (ctx, i) => {
  const sway = [0, 4, 8, 0][i], F = '#5a5266';
  const tail = () => { ctx.beginPath(); ctx.moveTo(60, 50); ctx.quadraticCurveTo(70, 52, 66 + sway * 0.3, 59); };
  tail(); ctx.strokeStyle = O; ctx.lineWidth = 8; ctx.stroke(); tail(); ctx.strokeStyle = F; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(40, 45, 23, 14, 0, 0, TAU); fill(ctx, F, 4);
  const ear = i === 3 ? -3 : 0;
  path(ctx, 9, 36, 10 + ear, 22, 19, 29); fill(ctx, F, 4); path(ctx, 21, 29, 29, 22, 31, 36); fill(ctx, F, 4);
  ctx.beginPath(); ctx.ellipse(20, 41, 13, 11.5, 0, 0, TAU); fill(ctx, F, 4);
  path(ctx, 10, 36, 11 + ear, 26, 18, 31); fill(ctx, F, 0); path(ctx, 22, 31, 28, 26, 30, 36); fill(ctx, F, 0);
  ctx.strokeStyle = '#f7ead2'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(14.5, 40, 2.8, 0.2, Math.PI - 0.2); ctx.moveTo(27.8, 40.6); ctx.arc(25, 40, 2.8, 0.2, Math.PI - 0.2); ctx.stroke();
  disc(ctx, '#f0a3a0', 20, 45, 1.6); disc(ctx, '#6d6479', 46, 41, 7);
}, 4);

// Light (added to what's under it, so these are dim): a warm pool, the moon through the window, dust.
const moon = () => pic('moon', 68, 104, (ctx) => { const g = ctx.createLinearGradient(10, 4, 44, 104); g.addColorStop(0, 'rgba(150, 190, 255, 0.75)'); g.addColorStop(1, 'rgba(150, 190, 255, 0)'); ctx.fillStyle = g; for (const [a, b, c, d] of [[3, 15, 24, 42], [17, 29, 46, 64]]) { path(ctx, a, 4, b, 4, d, 104, c, 104); ctx.closePath(); ctx.fill(); } });

const poster = (c, won) => pic(`poster ${c.key} ${won}`, 95, 130, (ctx) => {
  path(ctx, 6, 7, 89, 5, 90, 124, 70, 121, 50, 126, 28, 122, 5, 125); fill(ctx, '#f3dfb2', 3);
  ctx.fillStyle = '#5a3524'; ctx.textAlign = 'center'; ctx.font = '900 15px Georgia, serif'; ctx.fillText(won ? 'CAUGHT' : 'WANTED', 47.5, 28);
  ctx.fillStyle = '#d9b982'; ctx.fillRect(14, 36, 67, 62);
  ctx.drawImage(goodsArt(c), 17, 37, 60, 60);
  ctx.fillStyle = '#a88862'; ctx.fillRect(20, 106, 55, 4); ctx.fillRect(28, 113, 39, 3);
  if (won) { ctx.save(); ctx.translate(47.5, 68); ctx.rotate(-0.25); ctx.strokeStyle = '#c8323c'; ctx.lineWidth = 4; ctx.strokeRect(-32, -12, 64, 24); ctx.fillStyle = '#c8323c'; ctx.font = '900 14px Georgia, serif'; ctx.fillText('YOURS', 0, 6); ctx.restore(); }
  pin(ctx, 47.5, 9);
});

// notes: each board's note states; lit: how many of the seven lanterns burn; posters: [[cosmetic, won]]; told: the tale is over
export const tavernBits = ({ daily, weekly, lit, chest: c, posters, told }) => ({
  daily: daily.map(note), weekly: weekly.map(note), chest: chest(c), fire: fire(), flame: flame(), cat: cat(),
  ...(lights() && { light: soft('light', '255, 160, 70'), moon: moon(), mote: soft('mote', '255, 226, 170'), lit }),
  lanterns: Array.from({ length: 7 }, (_, i) => lantern(i < lit)),
  hook: told && lantern(true),
  posters: posters.map(([k, won]) => poster(k, won)),
});
