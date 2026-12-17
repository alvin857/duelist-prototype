// The Shop screen's market street (game/bazaar.js): a humble village market late in the afternoon.
// Same calls as mapArt.js. Nothing in it moves, so the PixiJS renderer draws it just once (still);
// the life comes from the crowd (ui/crowd.js). Map units, y up, the cobbles' top at 0.
const O = '#1c1a2a';
const TAU = Math.PI * 2;
const rnd = (i, k = 1) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

const rect = (ctx, c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const disc = (ctx, c, x, y, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
function shape(ctx, c, pts, line = 0, stroke = O) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]);
  ctx.closePath();
  if (line) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
  ctx.fillStyle = c; ctx.fill();
}
const box = (ctx, c, x, y, w, h, line = 0.1) => shape(ctx, c, [x, y, x + w, y, x + w, y + h, x, y + h], line);
function line(ctx, c, w, ...pts) {
  ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]);
  ctx.stroke();
}

// ---- the village behind ----
function cottage(ctx, x, i) {
  const w = 5.6 + rnd(i) * 1.2, h = 4.7 + rnd(i, 2) * 1.2, l = x - w / 2;
  const wall = ['#b9a58a', '#a99c94', '#c0a684', '#9fa39a'][i % 4], roof = ['#7a4b46', '#5d5570', '#80583f'][i % 3];
  rect(ctx, wall, l, 0, w, h);
  rect(ctx, '#85807e', l, 0, w, 0.9); // stone foot
  const beam = '#6a5044';
  for (const k of [0, 0.5, 1]) rect(ctx, beam, l + k * (w - 0.24), 0.9, 0.24, h - 0.9);
  rect(ctx, beam, l, 3.1, w, 0.22); rect(ctx, beam, l, h - 0.22, w, 0.22);
  line(ctx, beam, 0.18, l + 0.2, 3.2, l + w * 0.24, h - 0.2);
  line(ctx, beam, 0.18, l + w - 0.2, 3.2, l + w * 0.76, h - 0.2);
  shape(ctx, roof, [l - 0.6, h, l + w + 0.6, h, l + w - 0.8, h + 2.6, l + 0.8, h + 2.6]);
  ctx.strokeStyle = 'rgba(20, 14, 34, 0.22)'; ctx.lineWidth = 0.07; ctx.beginPath();
  for (let k = 1; k < 4; k++) { const y = h + k * 0.65, s = k * 0.35; ctx.moveTo(l - 0.6 + s, y); ctx.lineTo(l + w + 0.6 - s, y); }
  ctx.stroke();
  rect(ctx, '#7c7374', l + w * 0.68, h + 1.6, 0.8, 1.9); rect(ctx, '#5f585c', l + w * 0.68 - 0.1, h + 3.4, 1, 0.25);
  // lit windows with shutters, and a flower box
  for (const k of [0.25, 0.75]) {
    const wx = l + w * k, wy = 3.6;
    rect(ctx, '#4a6f78', wx - 0.95, wy, 0.4, 1.1); rect(ctx, '#4a6f78', wx + 0.55, wy, 0.4, 1.1);
    rect(ctx, beam, wx - 0.55, wy - 0.06, 1.1, 1.22); rect(ctx, '#ffcf7a', wx - 0.45, wy + 0.04, 0.9, 1);
    rect(ctx, beam, wx - 0.04, wy, 0.08, 1.1); rect(ctx, beam, wx - 0.45, wy + 0.5, 0.9, 0.08);
    rect(ctx, '#77503a', wx - 0.6, wy - 0.3, 1.2, 0.26);
    for (let j = 0; j < 5; j++) disc(ctx, ['#e06a7a', '#f2c45a', '#d98adf'][(i + j) % 3], wx - 0.45 + j * 0.22, wy + 0.02, 0.1);
  }
}

// ---- the stalls ----
const LOOK = {
  offers: { cloth: ['#e2574c', '#fff1dc'], wood: '#a9713f' },
  weapons: { cloth: ['#4f9d58', '#f4ecd0'], wood: '#9a6a3c' },
  cosmetics: { cloth: ['#8a5fd0', '#f6e6ff'], wood: '#a1693f' },
  market: { cloth: ['#e0883a', '#f3d9a4', '#5aa6a0', '#c95d6b'], wood: '#8f6238' },
  coins: { cloth: ['#2f86d8', '#ffe08a'], wood: '#a5743f' },
};
const W = 2.9; // half the stall's width
export const COUNTER = 1.35; // its counter's height (the keepers stand behind it: ui/crowd.js)

function stallBack(ctx, x, { wood }) {
  rect(ctx, 'rgba(24, 16, 34, 0.5)', x - W + 0.2, 0, W * 2 - 0.4, 4.2); // the shade inside
  for (const s of [-1, 1]) box(ctx, wood, x + s * (W - 0.15) - 0.12, 0, 0.24, 4.5, 0.08);
  rect(ctx, '#6d4726', x - W + 0.3, 3, W * 2 - 0.6, 0.14); // a shelf
}
function counter(ctx, x, { wood }) {
  box(ctx, wood, x - W, 0.06, W * 2, COUNTER - 0.2);
  ctx.strokeStyle = 'rgba(40, 20, 10, 0.4)'; ctx.lineWidth = 0.06; ctx.beginPath();
  for (let k = 1; k < 8; k++) { const px = x - W + (k * W) / 4; ctx.moveTo(px, 0.1); ctx.lineTo(px, COUNTER - 0.16); }
  ctx.stroke();
  box(ctx, '#d2a066', x - W - 0.14, COUNTER - 0.16, W * 2 + 0.28, 0.2, 0.08);
}
function awning(ctx, x, { cloth }) {
  const n = 8, y0 = 4.1, y1 = 5.3, top = W - 0.5, low = W + 0.35;
  const at = (k, half) => x - half + (k / n) * half * 2;
  shape(ctx, cloth[0], [x - low, y0, x + low, y0, x + top, y1, x - top, y1], 0.2);
  for (let k = 0; k < n; k++) {
    const c = cloth[k % cloth.length], a = at(k, low), b = at(k + 1, low);
    shape(ctx, c, [a, y0, b, y0, at(k + 1, top), y1, at(k, top), y1]);
    ctx.beginPath(); ctx.arc((a + b) / 2, y0, (b - a) / 2, Math.PI, TAU); ctx.strokeStyle = O; ctx.lineWidth = 0.1; ctx.stroke(); ctx.fillStyle = c; ctx.fill();
  }
  shape(ctx, 'rgba(255, 255, 255, 0.16)', [x - low, y0, x + low, y0, x + low - 0.2, y0 + 0.25, x - low + 0.2, y0 + 0.25]);
}
function crate(ctx, x, y, s, wood = '#c98d48', frame = '#8a5a2a') {
  box(ctx, wood, x, y, s, s, 0.09);
  line(ctx, frame, s * 0.13, x + s * 0.12, y + s * 0.12, x + s * 0.88, y + s * 0.88);
  ctx.strokeStyle = frame; ctx.lineWidth = s * 0.13; ctx.strokeRect(x + s * 0.08, y + s * 0.08, s * 0.84, s * 0.84);
}
function barrel(ctx, x, y = 0, s = 1) {
  shape(ctx, '#9b6a3a', [x - 0.42 * s, y, x + 0.42 * s, y, x + 0.54 * s, y + 0.6 * s, x + 0.42 * s, y + 1.2 * s, x - 0.42 * s, y + 1.2 * s, x - 0.54 * s, y + 0.6 * s], 0.09);
  rect(ctx, '#5f6672', x - 0.48 * s, y + 0.24 * s, 0.96 * s, 0.1 * s); rect(ctx, '#5f6672', x - 0.48 * s, y + 0.86 * s, 0.96 * s, 0.1 * s);
}
function sack(ctx, x, c, s = 1) {
  ctx.beginPath(); ctx.ellipse(x, 0.42 * s, 0.5 * s, 0.46 * s, 0, 0, TAU); ctx.strokeStyle = O; ctx.lineWidth = 0.09; ctx.stroke(); ctx.fillStyle = '#c9ab7c'; ctx.fill();
  for (const [dx, dy] of [[-0.22, 0.78], [0, 0.86], [0.22, 0.78], [-0.1, 0.98], [0.12, 0.98]]) disc(ctx, c, x + dx * s, dy * s, 0.15 * s);
}
// The sign over each awning: its picture says what the stall sells.
const SIGN = {
  offers(ctx, x, y) { ctx.strokeStyle = '#e2574c'; ctx.lineWidth = 0.11; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * 0.24, y - s * 0.22, 0.15, 0, TAU); ctx.stroke(); } line(ctx, '#e2574c', 0.11, x - 0.28, y - 0.32, x + 0.28, y + 0.32); },
  weapons(ctx, x, y) { for (const s of [-1, 1]) { line(ctx, '#5f6672', 0.12, x - s * 0.36, y - 0.34, x + s * 0.36, y + 0.38); line(ctx, '#8a5a2a', 0.12, x - s * 0.36, y - 0.02, x - s * 0.08, y - 0.26); } },
  cosmetics(ctx, x, y) { wheel(ctx, x, y, 0.42, 0.05); },
  market(ctx, x, y) { shape(ctx, '#c95d6b', [x - 0.42, y - 0.36, x + 0.42, y - 0.36, x + 0.3, y + 0.14, x - 0.3, y + 0.14]); ctx.beginPath(); ctx.arc(x, y + 0.12, 0.2, 0, Math.PI); ctx.strokeStyle = '#c95d6b'; ctx.lineWidth = 0.1; ctx.stroke(); },
  coins(ctx, x, y) { disc(ctx, '#c48a00', x, y, 0.42); disc(ctx, '#ffd23f', x, y, 0.35); disc(ctx, '#e0a800', x, y, 0.2); },
};
function sign(ctx, x, key) {
  for (const s of [-1, 1]) line(ctx, '#6d4726', 0.07, x + s * 0.6, 5.3, x + s * 0.6, 5.65);
  box(ctx, '#f3e2bd', x - 1, 5.6, 2, 1.15, 0.2);
  SIGN[key]?.(ctx, x, 6.17);
}
const SLICES = ['#b9c0c9', '#5fc46a', '#3d9be8', '#a45fe0', '#f5c518', '#e2574c', '#5fc46a', '#3d9be8'];
function wheel(ctx, x, y, r, edge = 0.1) {
  disc(ctx, O, x, y, r + edge);
  SLICES.forEach((c, i) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, (i / 8) * TAU, ((i + 1) / 8) * TAU); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); });
  disc(ctx, '#f3e2bd', x, y, r * 0.2);
}
const coins = (ctx, x, y, n) => { for (let j = 0; j < n; j++) { box(ctx, j % 2 ? '#ffd23f' : '#f2bd2a', x - 0.2, y + j * 0.11, 0.4, 0.1, 0.05); } };
const card = (ctx, x, y, c) => { box(ctx, c, x - 0.28, y, 0.56, 0.8, 0.08); disc(ctx, 'rgba(255, 255, 255, 0.85)', x, y + 0.4, 0.13); };

const GOODS = {
  offers(ctx, x) {
    [-2.3, -1.65, -1, 1.1, 1.75, 2.4].forEach((dx, i) => card(ctx, x + dx, COUNTER + 0.04, i % 2 ? '#2b8ff2' : '#1a5fc0'));
    [-1.9, -0.9, 0.9, 1.9].forEach((dx, i) => box(ctx, ['#c95d6b', '#5aa6a0', '#e0883a', '#8a5fd0'][i], x + dx - 0.3, 3.16, 0.6, 0.5, 0.08));
    sack(ctx, x + 3.5, '#d9463c'); sack(ctx, x + 4.3, '#f2c45a', 0.85);
  },
  weapons(ctx, x) {
    crate(ctx, x - 2.5, COUNTER + 0.04, 0.85); crate(ctx, x + 1.1, COUNTER + 0.04, 0.8, '#a8d87a', '#c8703c'); crate(ctx, x + 2, COUNTER + 0.04, 0.8, '#e9e2d2', '#d9ae48');
    crate(ctx, x - 4.7, 0, 1.25); crate(ctx, x - 3.35 - 0.1, 0, 1.05, '#8e2a2e', '#c0424a'); crate(ctx, x - 4.35, 1.25, 1, '#a8d87a', '#c8703c');
    for (const dx of [-1.6, 0, 1.6]) { line(ctx, '#aeb8c4', 0.14, x + dx - 0.5, 3.25, x + dx + 0.4, 3.75); line(ctx, '#6d4726', 0.16, x + dx - 0.7, 3.14, x + dx - 0.46, 3.27); }
  },
  cosmetics(ctx, x) {
    line(ctx, '#6d4726', 0.2, x + 3.5, 0, x + 4.1, 1.9, x + 4.7, 0);
    wheel(ctx, x + 4.1, 2, 1.15, 0.14); shape(ctx, '#fff', [x + 3.92, 3.45, x + 4.28, 3.45, x + 4.1, 3.02], 0.1);
    wheel(ctx, x - 2, COUNTER + 0.62, 0.5, 0.08); wheel(ctx, x + 1.9, COUNTER + 0.55, 0.44, 0.08);
    for (const [dx, c] of [[-1.8, '#f0b7d8'], [-0.6, '#8fd8ff'], [0.6, '#ffe08a'], [1.8, '#b6f0a0']]) disc(ctx, c, x + dx, 3.42, 0.26);
  },
  // (what's listed right now stands on the counter and shelf: bazaar.js setGoods)
  market(ctx, x) {
    for (const [dx, c] of [[-2.3, '#5aa6a0'], [-0.85, '#c95d6b'], [0.85, '#e0883a'], [2.3, '#8a5fd0']]) { box(ctx, c, x + dx - 0.2, 3.16, 0.4, 0.42, 0.08); box(ctx, '#f3d9a4', x + dx - 0.15, 3.58, 0.3, 0.12, 0.06); }
    barrel(ctx, x - 3.7); barrel(ctx, x - 4.7, 0, 0.85);
    shape(ctx, '#c95d6b', [x + 3.1, 0.02, x + 5, 0.02, x + 4.8, 0.2, x + 3.3, 0.2], 0.06); // a rug with odds and ends
    shape(ctx, '#f3d9a4', [x + 3.5, 0.2, x + 4, 0.2, x + 3.9, 0.75, x + 3.6, 0.75], 0.08); disc(ctx, '#5aa6a0', x + 4.5, 0.45, 0.26);
  },
  coins(ctx, x) {
    [-2.4, -1.9, -1.4].forEach((dx, i) => coins(ctx, x + dx, COUNTER + 0.06, 3 + i * 2)); coins(ctx, x + 2.4, COUNTER + 0.06, 6); coins(ctx, x + 1.9, COUNTER + 0.06, 3);
    // a little chest, open
    box(ctx, '#8a5a2a', x + 3.3, 0, 1.5, 0.75, 0.1); ctx.beginPath(); ctx.ellipse(x + 4.05, 0.78, 0.68, 0.3, 0, 0, Math.PI); ctx.fillStyle = '#ffd23f'; ctx.fill();
    shape(ctx, '#a5743f', [x + 3.3, 0.95, x + 4.8, 0.95, x + 5, 1.6, x + 3.5, 1.6], 0.1); rect(ctx, '#ffd23f', x + 3.95, 0.4, 0.2, 0.3);
    for (const dx of [-1.6, 0, 1.6]) { barrel(ctx, x + dx, 3.16, 0.5); }
  },
};

export const street = {
  still: true, // (nothing here may depend on the time or the view, except the sky on the camera's x)
  hazard: null,
  rise: '#ffd23f',
  sky(ctx, engine, w, h) {
    const g = ctx.createLinearGradient(0, 0, 0, h * 0.75);
    [[0, '#3f8fdc'], [0.5, '#8cc6ee'], [0.8, '#ffe0b0'], [1, '#ffc78a']].forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // hills and far roofs, sliding by more slowly than the street
    const u = h / 100, cx = engine.camera?.view?.x ?? engine.camera?.x ?? 0;
    ctx.save();
    ctx.translate(w / 2 - cx * u * 0.3, 0);
    for (let i = -7; i <= 7; i++) { ctx.beginPath(); ctx.ellipse(i * 44 * u, 66 * u, 38 * u, (15 + rnd(i + 9) * 9) * u, 0, 0, TAU); ctx.fillStyle = i % 2 ? '#8fb6b4' : '#9dc0b6'; ctx.fill(); }
    for (let i = -5; i <= 5; i++) { // clouds
      const x = (i * 52 + rnd(i + 20) * 20) * u, y = (10 + rnd(i + 30) * 18) * u;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'; ctx.beginPath();
      for (const [dx, dy, r] of [[0, 0, 4], [5, -2, 5], [10, 0, 4], [-4, 1, 2.6], [14, 1, 2.6]]) { ctx.moveTo(x + (dx + r) * u, y + dy * u); ctx.arc(x + dx * u, y + dy * u, r * u, 0, TAU); }
      ctx.fill();
    }
    ctx.restore();
  },
  back(ctx, map) {
    const { stalls, platforms } = map.arena, end = platforms[0].hw;
    for (let x = -end + 2, i = 0; x < end + 3; x += 6.6, i++) cottage(ctx, x, i);
    rect(ctx, 'rgba(60, 70, 110, 0.28)', -end - 2, 0, end * 2 + 4, 12); // evening shade: the stalls stand out from it
    // lamp posts between the stalls, with bunting strung from one to the next
    const posts = [stalls[0].x - 4.25 - 1.2, ...stalls.slice(1).map((s) => s.x - 4.25), stalls.at(-1).x + 4.25 + 1.2];
    posts.forEach((x, i) => {
      if (i) {
        const a = posts[i - 1], n = 11, dip = (k) => 7.3 - 4 * 0.75 * (k / n) * (1 - k / n);
        ctx.strokeStyle = '#4a3b4e'; ctx.lineWidth = 0.05; ctx.beginPath();
        for (let k = 0; k <= n; k++) ctx[k ? 'lineTo' : 'moveTo'](a + ((x - a) * k) / n, dip(k));
        ctx.stroke();
        for (let k = 0; k < n; k++) {
          const px = a + ((x - a) * (k + 0.5)) / n, y = (dip(k) + dip(k + 1)) / 2;
          shape(ctx, ['#e2574c', '#ffd23f', '#4f9d58', '#2f86d8', '#e98ab8'][k % 5], [px - 0.24, y, px + 0.24, y, px, y - 0.52]);
        }
      }
    });
    for (const x of posts) {
      box(ctx, '#4a4152', x - 0.09, 0, 0.18, 7.5, 0.06); box(ctx, '#4a4152', x - 0.25, 0, 0.5, 0.3, 0.06);
      const g = ctx.createRadialGradient(x, 6.5, 0.1, x, 6.5, 1.7);
      g.addColorStop(0, 'rgba(255, 214, 130, 0.65)'); g.addColorStop(1, 'rgba(255, 214, 130, 0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, 6.5, 1.7, 0, TAU); ctx.fill();
      box(ctx, '#ffe7a8', x - 0.24, 6.2, 0.48, 0.62, 0.1); shape(ctx, '#4a4152', [x - 0.36, 6.82, x + 0.36, 6.82, x, 7.15]);
    }
    for (const { key, x } of stalls) {
      const look = LOOK[key];
      stallBack(ctx, x, look); counter(ctx, x, look); GOODS[key]?.(ctx, x); awning(ctx, x, look); sign(ctx, x, key);
    }
  },
  platform(ctx, p) {
    const x0 = p.x - p.hw, top = p.y + p.hh, w = p.hw * 2;
    if (p.hw < 1) { rect(ctx, '#6d6470', x0, p.y - p.hh, w, p.hh * 2); return; }
    rect(ctx, '#5b5262', x0, p.y - p.hh, w, p.hh * 2);
    // cobbles, in rows that darken towards the bottom
    for (let r = 0; r < 4; r++) {
      const y = top - 0.5 - r * 0.5;
      for (let x = x0 + (r % 2 ? -0.4 : 0), i = 0; x < x0 + w; i++) {
        const cw = 0.7 + rnd(i, r + 3) * 0.5, l = Math.max(x0, x + 0.04), e = Math.min(x0 + w, x + cw - 0.04);
        if (e > l) { ctx.fillStyle = ['#a79ca6', '#988d9c', '#b3a7aa'][Math.floor(rnd(i, r + 7) * 3)]; ctx.beginPath(); ctx.roundRect(l, y + 0.04, e - l, 0.42, 0.14); ctx.fill(); }
        x += cw;
      }
      rect(ctx, `rgba(40, 30, 60, ${0.12 * r})`, x0, y, w, 0.5);
    }
    rect(ctx, '#c9bcb8', x0, top - 0.06, w, 0.06);
  },
  ambient() {},
  front() {},
};
