// Profile pictures (v27): a cosmetic chosen on the Profile tab, shown on the in-game fighter
// plate, in online lobbies, on the profile and on leaderboard profiles. Worn as looks.avatar, so
// it travels with the rest of the outfit (cleanLooks keeps it). Every account owns the starter
// set; later ones can come from level rewards (src/game/levels.js).
//   bg: [top, bottom] background gradient; paintAvatar draws the face for each key.

export const AVATARS = [
  { key: 'smile', name: 'Smiley', bg: ['#46bcff', '#1a5ea8'] },
  { key: 'grin', name: 'Grinner', bg: ['#ffd23f', '#e08a12'] },
  { key: 'angry', name: 'Furious', bg: ['#ff6b6b', '#a5162a'] },
  { key: 'cool', name: 'Too Cool', bg: ['#8fe9ff', '#2b8ff2'] },
  { key: 'sleepy', name: 'Sleepy', bg: ['#b9a7ff', '#5a3fc0'] },
  { key: 'ninja', name: 'Ninja', bg: ['#4a5160', '#14171f'] },
  { key: 'skull', name: 'Skull', bg: ['#3a404e', '#0d0f15'] },
  { key: 'ghost', name: 'Ghost', bg: ['#6b7cff', '#23206b'] },
  { key: 'cat', name: 'Cat', bg: ['#ff9ad5', '#c33f8a'] },
  { key: 'alien', name: 'Alien', bg: ['#8fe07c', '#2d7a20'] },
  { key: 'pumpkin', name: 'Pumpkin', bg: ['#4b2a6b', '#1b0d2a'] },
  { key: 'robot', name: 'Robot', bg: ['#9aa0a8', '#4a5160'] },
];
export const AVATAR = Object.fromEntries(AVATARS.map((a) => [a.key, a]));
export const DEFAULT_AVATAR = 'smile';
export const BOT_AVATAR = 'robot'; // CPUs
export const avatarKey = (k) => (AVATAR[k] ? k : DEFAULT_AVATAR);

const INK = '#141826';

// Draw avatar `key` into a size × size square at (0, 0) (the canvas's current transform).
// round: clip to a circle.
export function paintAvatar(ctx, size, key, { round = true } = {}) {
  const a = AVATAR[avatarKey(key)];
  const s = size / 100;
  ctx.save();
  if (round) { ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); ctx.clip(); }
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, a.bg[0]); g.addColorStop(1, a.bg[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // soft shine
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath(); ctx.ellipse(32 * s, 18 * s, 40 * s, 22 * s, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.scale(s, s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  FACES[a.key](ctx);
  ctx.restore();
}

// ---- Faces (drawn in a 100 × 100 box) ---------------------------------------------------------
const head = (ctx, fill = '#ffffff', r = 30, y = 54) => {
  ctx.fillStyle = fill; ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(50, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // neck / shoulders peeking in at the bottom
  ctx.beginPath(); ctx.moveTo(50, y + r); ctx.lineTo(50, 100); ctx.stroke();
};
const dot = (ctx, x, y, r = 4.2, c = INK) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
const line = (ctx, pts, w = 4.5, c = INK) => {
  ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
};
const arc = (ctx, x, y, r, a0, a1, w = 4.5, c = INK) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.stroke(); };

const FACES = {
  smile(ctx) { head(ctx); dot(ctx, 40, 48); dot(ctx, 60, 48); arc(ctx, 50, 56, 12, 0.25 * Math.PI, 0.75 * Math.PI); },
  grin(ctx) {
    head(ctx); line(ctx, [[35, 47], [40, 43], [45, 47]]); line(ctx, [[55, 47], [60, 43], [65, 47]]);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(34, 57); ctx.quadraticCurveTo(50, 80, 66, 57); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(39, 58, 22, 5);
  },
  angry(ctx) {
    head(ctx); line(ctx, [[34, 40], [46, 46]], 5); line(ctx, [[66, 40], [54, 46]], 5);
    dot(ctx, 42, 51); dot(ctx, 58, 51); arc(ctx, 50, 74, 11, 1.2 * Math.PI, 1.8 * Math.PI);
    line(ctx, [[74, 30], [80, 24]], 3, '#ffffff'); line(ctx, [[80, 32], [86, 28]], 3, '#ffffff');
  },
  cool(ctx) {
    head(ctx); ctx.fillStyle = INK;
    ctx.beginPath(); ctx.roundRect(28, 41, 20, 12, 4); ctx.roundRect(52, 41, 20, 12, 4); ctx.fill();
    line(ctx, [[46, 45], [54, 45]], 4); line(ctx, [[22, 44], [28, 44]], 3.5); line(ctx, [[72, 44], [78, 44]], 3.5);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(31, 43, 6, 3); ctx.fillRect(55, 43, 6, 3);
    line(ctx, [[42, 66], [52, 68], [60, 63]], 4.5);
  },
  sleepy(ctx) {
    head(ctx); arc(ctx, 40, 47, 6, 0.1 * Math.PI, 0.9 * Math.PI, 4); arc(ctx, 60, 47, 6, 0.1 * Math.PI, 0.9 * Math.PI, 4);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(50, 66, 5, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 16px Rubik, sans-serif'; ctx.fillText('z', 72, 30); ctx.font = '900 11px Rubik, sans-serif'; ctx.fillText('z', 83, 20);
  },
  ninja(ctx) {
    head(ctx, '#23262f');
    ctx.fillStyle = '#f4f6fa'; ctx.beginPath(); ctx.roundRect(24, 40, 52, 16, 6); ctx.fill();
    dot(ctx, 40, 48, 4); dot(ctx, 60, 48, 4);
    line(ctx, [[34, 43], [45, 46]], 3.5); line(ctx, [[66, 43], [55, 46]], 3.5);
    ctx.fillStyle = '#e8323c'; ctx.fillRect(20, 32, 60, 6);
    line(ctx, [[78, 35], [92, 28]], 5, '#e8323c'); line(ctx, [[78, 36], [90, 42]], 5, '#e8323c');
  },
  skull(ctx) {
    head(ctx, '#eef0f4');
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.ellipse(39, 50, 8, 9, 0, 0, Math.PI * 2); ctx.ellipse(61, 50, 8, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(50, 58); ctx.lineTo(45, 66); ctx.lineTo(55, 66); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 4; i++) line(ctx, [[40 + i * 7, 72], [40 + i * 7, 80]], 3);
    line(ctx, [[36, 72], [64, 72]], 3);
  },
  ghost(ctx) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(22, 92); ctx.lineTo(22, 50); ctx.arc(50, 50, 28, Math.PI, 0); ctx.lineTo(78, 92);
    for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(78 - i * 14 - 7, 82, 78 - (i + 1) * 14, 92);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(40, 50, 5, 8, 0, 0, Math.PI * 2); ctx.ellipse(60, 50, 5, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(50, 68, 6, 7, 0, 0, Math.PI * 2); ctx.fill();
  },
  cat(ctx) {
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(50 + d * 12, 30); ctx.lineTo(50 + d * 28, 14); ctx.lineTo(50 + d * 29, 40); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    head(ctx);
    ctx.fillStyle = '#ff7ac0'; ctx.beginPath(); ctx.moveTo(46, 58); ctx.lineTo(54, 58); ctx.lineTo(50, 63); ctx.closePath(); ctx.fill();
    dot(ctx, 39, 49); dot(ctx, 61, 49);
    arc(ctx, 45, 63, 5, 0.1 * Math.PI, 0.9 * Math.PI, 3.5); arc(ctx, 55, 63, 5, 0.1 * Math.PI, 0.9 * Math.PI, 3.5);
    for (const d of [-1, 1]) { line(ctx, [[50 + d * 16, 60], [50 + d * 34, 56]], 2.5); line(ctx, [[50 + d * 16, 64], [50 + d * 34, 66]], 2.5); }
  },
  alien(ctx) {
    line(ctx, [[38, 30], [30, 12]], 4); line(ctx, [[62, 30], [70, 12]], 4); dot(ctx, 30, 12, 5, '#ffd23f'); dot(ctx, 70, 12, 5, '#ffd23f');
    ctx.fillStyle = '#b4f0a4'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(50, 54, 30, 32, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    line(ctx, [[50, 86], [50, 100]], 5);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(38, 52, 9, 13, -0.4, 0, Math.PI * 2); ctx.ellipse(62, 52, 9, 13, 0.4, 0, Math.PI * 2); ctx.fill();
    dot(ctx, 35, 47, 2.5, '#ffffff'); dot(ctx, 59, 47, 2.5, '#ffffff');
    line(ctx, [[45, 74], [55, 74]], 3.5);
  },
  pumpkin(ctx) {
    ctx.fillStyle = '#ff8a1a'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(50, 58, 34, 28, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    arc(ctx, 50, 58, 28, -0.42 * Math.PI, 0.42 * Math.PI, 3, '#c25a0a'); arc(ctx, 50, 58, 28, 0.58 * Math.PI, 1.42 * Math.PI, 3, '#c25a0a');
    line(ctx, [[50, 30], [54, 18]], 6, '#3c7a2a');
    ctx.fillStyle = '#ffe23c';
    ctx.beginPath(); ctx.moveTo(32, 54); ctx.lineTo(42, 44); ctx.lineTo(46, 56); ctx.closePath(); ctx.moveTo(68, 54); ctx.lineTo(58, 44); ctx.lineTo(54, 56); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(30, 66); ctx.lineTo(38, 72); ctx.lineTo(44, 66); ctx.lineTo(50, 74); ctx.lineTo(56, 66); ctx.lineTo(62, 72); ctx.lineTo(70, 66); ctx.lineTo(62, 78); ctx.lineTo(38, 78); ctx.closePath(); ctx.fill();
  },
  robot(ctx) {
    line(ctx, [[50, 24], [50, 12]], 4); dot(ctx, 50, 11, 5, '#ff3a3a');
    ctx.fillStyle = '#d7dce4'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.roundRect(22, 24, 56, 54, 12); ctx.fill(); ctx.stroke();
    line(ctx, [[50, 78], [50, 100]], 5);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(29, 36, 42, 18, 6); ctx.fill();
    dot(ctx, 40, 45, 4.5, '#3fb6ff'); dot(ctx, 60, 45, 4.5, '#3fb6ff');
    for (let i = 0; i < 4; i++) { ctx.fillStyle = INK; ctx.fillRect(36 + i * 8, 62, 5, 8); }
    ctx.fillStyle = '#9aa0a8'; ctx.fillRect(14, 42, 8, 16); ctx.fillRect(78, 42, 8, 16);
  },
};
