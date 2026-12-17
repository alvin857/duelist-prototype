import { loadPixi } from '../game/pixiParticles.js';
import { ui } from '../audio/sound.js';
import { RARITIES } from '../game/cosmetics/catalog.js';
import { BULBS, DISC, PEGS, bake, bulbAt, crateGlow, paintCrate, paintWheel, slices } from './prizeArt.js';
import { paintWeapon } from './Previews.jsx';

// Opening a crate and spinning a wheel (v39), in PixiJS. prizes.jsx hosts them.
//   openScene(host, make, onDone)  → { skip(), close() } once running, or null without WebGL.
//     make: crateScene({ crate, weapon, pool }) or wheelScene({ wheel, odds, rarity }). onDone: the prize is out.
// One small renderer is shared by every opening (made for the first one, its ticker only runs while
// one is open). All the art is baked into textures up front, so a frame only moves sprites about.

let shared = null; // Promise<{ PIXI, app }>
function renderer() {
  return (shared ??= (async () => {
    const PIXI = await loadPixi();
    if (!PIXI) throw new Error('PixiJS failed to load');
    const app = new PIXI.Application();
    await app.init({ preference: 'webgl', backgroundAlpha: 0, antialias: true, autoStart: false, sharedTicker: false, resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true, width: 64, height: 64 });
    app.canvas.setAttribute('aria-hidden', 'true');
    app.canvas.addEventListener('webglcontextlost', () => { shared = null; app.ticker.stop(); });
    return { PIXI, app };
  })().catch((e) => { shared = null; throw e; }));
}

const TAU = Math.PI * 2;
const clamp = (v) => Math.max(0, Math.min(1, v));
const out3 = (k) => 1 - (1 - clamp(k)) ** 3;
const back = (k) => { const c = clamp(k) - 1; return 1 + 2.7 * c ** 3 + 1.7 * c ** 2; }; // overshoots, then settles
const rand = (a, b) => a + Math.random() * (b - a);
const num = (hex) => parseInt(hex.slice(1), 16);

export async function openScene(host, make, onDone, gone = () => false) {
  let PIXI, app;
  try { ({ PIXI, app } = await renderer()); } catch (e) { console.warn('[prizes] no WebGL, shown without the animation:', e.message); return null; }
  if (gone()) return null;
  const root = new PIXI.Container();
  const made = [];
  // kit: what the scenes build with
  const kit = {
    PIXI, root,
    sprite(canvas, parent = root, { anchor = 0.5, scale = 1, add = false, ...o } = {}) {
      let t = canvas.__texture;
      if (!t) { t = canvas.__texture = PIXI.Texture.from(new PIXI.CanvasSource({ resource: canvas, resolution: 1 })); made.push(canvas); }
      const s = new PIXI.Sprite({ texture: t, blendMode: add ? 'add' : 'normal', ...o });
      if (typeof anchor === 'number') s.anchor.set(anchor); else s.anchor.set(...anchor);
      s.scale.set(scale);
      parent.addChild(s);
      return s;
    },
    group(parent = root) { const c = new PIXI.Container(); parent.addChild(c); return c; },
  };
  const scene = make(kit);
  const bits = sparks(kit);
  scene.start(bits);
  app.stage.addChild(root);
  host.appendChild(app.canvas);
  let t = 0, done = false, W = 0, H = 0;
  const finish = () => { if (!done) { done = true; onDone(); } };
  const frame = (tk) => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    if (w !== W || h !== H) { W = w; H = h; app.renderer.resize(w, h); }
    const dt = Math.min(0.05, tk.deltaMS / 1000);
    t += dt;
    scene.frame(t, dt, W, H);
    bits.step(dt);
    if (t >= scene.length) finish();
  };
  app.ticker.add(frame);
  app.ticker.start();
  return {
    skip() { if (t < scene.length - 0.05) t = scene.length - 0.05; },
    close() {
      app.ticker.remove(frame);
      app.ticker.stop();
      app.canvas.remove();
      app.stage.removeChild(root);
      try { app.render(); } catch { /* context lost */ } // (an empty frame, so nothing is still using the textures)
      root.destroy({ children: true });
      for (const c of made) { c.__texture.destroy(true); c.__texture = null; }
    },
  };
}

// ---- shared effects ----
const dot = (px, ...stops) => bake([px, px], 1, (ctx) => { const g = ctx.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2); stops.forEach(([o, c]) => g.addColorStop(o, c)); ctx.fillStyle = g; ctx.fillRect(0, 0, px, px); });
const glowArt = () => dot(128, [0, 'rgba(255,255,255,0.9)'], [0.35, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']);
// Light rays fanning out, fading with distance.
const raysArt = () => bake([256, 256], 2, (ctx) => {
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, w = i % 2 ? 0.1 : 0.16; ctx.beginPath(); ctx.moveTo(128, 128); ctx.arc(128, 128, 128, a - w, a + w); ctx.fill(); }
});
const starPath = (ctx, r) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, q = i % 2 ? r * 0.45 : r; ctx[i ? 'lineTo' : 'moveTo'](16 + Math.cos(a) * q, 16 + Math.sin(a) * q); } ctx.closePath(); };

// Little sprites thrown about: burst(x, y, { colors, n, speed, up, spread, art, size, g, life }).
function sparks(kit) {
  const art = {
    star: bake([32, 32], 2, (ctx) => { starPath(ctx, 14); ctx.fillStyle = '#fff'; ctx.fill(); }),
    paper: bake([16, 24], 2, (ctx) => { ctx.fillStyle = '#fff'; ctx.fillRect(1, 1, 14, 22); }),
    puff: dot(64, [0, 'rgba(255,255,255,0.8)'], [0.6, 'rgba(255,255,255,0.4)'], [1, 'rgba(255,255,255,0)']),
    chip: bake([24, 8], 2, (ctx) => { ctx.beginPath(); ctx.moveTo(0, 3); ctx.lineTo(18, 0); ctx.lineTo(24, 5); ctx.lineTo(4, 8); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); }),
  };
  const back = kit.group(), front = kit.group();
  const live = [];
  return {
    back, front,
    burst(x, y, { colors, n = 20, speed = 300, up = 0, spread = Math.PI, kind = 'star', size = 0.3, g = 500, life = 1, behind = false, drag = 1.2 }) {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + rand(-spread, spread), v = speed * rand(0.35, 1);
        const s = kit.sprite(art[kind], behind ? back : front, { x, y, tint: num(colors[i % colors.length]), scale: size * rand(0.5, 1.1), rotation: rand(0, TAU) });
        live.push({ s, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, spin: rand(-7, 7), life: life * rand(0.6, 1.1), age: 0, g, drag, size: s.scale.x, kind, flip: rand(4, 11) });
      }
    },
    step(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i], { s } = p;
        p.age += dt;
        if (p.age >= p.life) { s.destroy(); live.splice(i, 1); continue; }
        p.vx *= 1 - p.drag * dt; p.vy = p.vy * (1 - p.drag * dt) + p.g * dt;
        s.x += p.vx * dt; s.y += p.vy * dt; s.rotation += p.spin * dt;
        const k = p.age / p.life;
        s.alpha = Math.min(1, (1 - k) * 2.5) * (p.kind === 'puff' ? 0.5 : 1);
        if (p.kind === 'puff') s.scale.set(p.size * (1 + k * 1.6)); else if (p.kind === 'paper') s.scale.set(p.size, p.size * Math.cos(p.age * p.flip));
      }
    },
  };
}

// ---- the wheel ----
// It turns back a touch, spins, and slows until the pointer clicks over its last pegs. Then it moves
// over for the prize (shown by prizes.jsx).
export const wheelScene = ({ wheel, odds, rarity }) => (kit) => {
  const SPIN = 4.3, TURNS = 6, tint = num(RARITIES[rarity].color);
  const p = slices(odds).find((x) => x.rarity === rarity);
  const land = 360 * TURNS + 360 - (p.from + (p.to - p.from) * rand(0.18, 0.82));
  const angle = (t) => { // degrees; a wind-up, then out ever slower
    if (t < 0.35) return -9 * Math.sin((t / 0.35) * Math.PI * 0.5);
    const k = clamp((t - 0.35) / (SPIN - 0.35));
    return -9 + (land + 9) * (1 - (1 - k) ** 3.3);
  };
  const px = 3, U = [200, 200];
  const art = { disc: bake(U, px, (c) => paintWheel(c, wheel, 'disc', odds)), rim: bake(U, px, (c) => paintWheel(c, wheel, 'rim')), pointer: bake(U, px, (c) => paintWheel(c, wheel, 'pointer')) };
  const glow = glowArt();
  const halo = kit.sprite(glow, kit.root, { add: true, tint, alpha: 0 });
  const rays = kit.sprite(raysArt(), kit.root, { add: true, tint, alpha: 0 });
  const prize = kit.group(); // light where the prize comes out
  const prizeRays = kit.sprite(rays.texture.source.resource, prize, { add: true, tint }), prizeGlow = kit.sprite(glow, prize, { add: true, tint });
  prize.alpha = 0;
  const box = kit.group();
  const shadow = kit.sprite(glow, box, { tint: 0x02061a, alpha: 0.5, scale: 2.1, y: 10 });
  const at = { scale: 1 / px };
  const disc = kit.sprite(art.disc, box, at);
  const ghosts = [0.22, 0.12].map((alpha) => kit.sprite(art.disc, box, { ...at, alpha })); // motion blur
  const win = new kit.PIXI.Graphics(); // the winning slice, lit up
  const a0 = ((p.from - 90) * Math.PI) / 180, a1 = ((p.to - 90) * Math.PI) / 180;
  if (p.to - p.from < 359.9) win.moveTo(0, 0);
  win.arc(0, 0, DISC, a0, a1).closePath().fill(0xffffff);
  win.blendMode = 'add'; win.alpha = 0; box.addChild(win);
  kit.sprite(art.rim, box, at);
  const bulbs = Array.from({ length: BULBS }, (_, i) => { const [x, y] = bulbAt(i); return kit.sprite(glow, box, { x: x - 100, y: y - 100, add: true, scale: 0.14, tint: 0xffe9a0 }); });
  const pointer = kit.sprite(art.pointer, box, { ...at, anchor: [0.5, 14 / 200], y: -86 });
  let bits, last = 0, swing = 0, peg = 0, clicked = 0, landed = 0, cx = null, cy, size;
  return {
    length: SPIN + 0.15,
    start(b) { bits = b; shadow.scale.y = 2; },
    frame(t, dt, w, h) {
      const wide = w > 460, over = out3((t - SPIN - 0.1) / 0.55); // moving over for the prize
      const fit = Math.min(h * 0.94, w * 0.94) / 206, small = wide ? fit * 0.94 : fit * 0.62;
      size = fit + (small - fit) * over;
      cx = w / 2 + (wide ? w * 0.29 - w / 2 : 0) * over; cy = h / 2 + (wide ? 0 : h * 0.3 - h / 2) * over;
      box.position.set(cx, cy); box.scale.set(size * Math.min(1, back(t / 0.3)));
      const a = angle(t), speed = (a - last) / Math.max(dt, 0.001); last = a;
      disc.rotation = win.rotation = (a * Math.PI) / 180;
      ghosts.forEach((g, i) => { g.rotation = ((a - speed * 0.011 * (i + 1)) * Math.PI) / 180; g.visible = speed > 200; });
      // the pointer is knocked aside by each peg, and springs back
      const n = Math.floor(a / (360 / PEGS));
      if (n !== peg) { peg = n; swing = Math.min(0.5, swing + 0.34); if (t - clicked > 0.045 && t < SPIN) { clicked = t; ui('hover'); } }
      swing *= Math.exp(-dt * 13);
      pointer.rotation = -swing;
      const on = t >= SPIN, beat = 0.5 + 0.5 * Math.sin((t - SPIN) * 11);
      bulbs.forEach((b, i) => {
        const lit = on ? (i % 2 ? beat : 1 - beat) : (i + Math.floor(t * 14)) % 4 === 0 ? 1 : 0.15;
        b.alpha = lit * 0.6; b.tint = on ? tint : 0xffe9a0; b.scale.set(0.12 + lit * 0.1);
      });
      if (!on) { halo.alpha = 0.25 * clamp(t * 2); halo.position.set(cx, cy); halo.scale.set(size * 2.3); return; }
      if (!landed) { landed = t; bits.burst(cx, cy - 78 * size, { colors: [RARITIES[rarity].color, '#ffffff', '#ffd23f'], n: 26, speed: 420, up: 120, size: 0.42 }); }
      const e = t - landed;
      win.alpha = 0.2 * Math.max(0, 1 - e) + 0.07 * beat;
      rays.position.set(cx, cy); rays.rotation = t * 0.25; rays.alpha = 0.2 * clamp(e * 2); rays.scale.set((size * 270) / 512);
      halo.position.set(cx, cy); halo.alpha = 0.5; halo.scale.set(size * 2.5);
      prize.position.set(wide ? w * 0.75 : w / 2, wide ? h / 2 : h * 0.775); prize.alpha = clamp((e - 0.2) * 2.5);
      const ps = Math.min(w * 0.5, h * (wide ? 1.1 : 0.62)); prizeRays.rotation = -t * 0.3; prizeRays.scale.set(ps / 512); prizeGlow.scale.set((ps * 0.95) / 128); prizeGlow.alpha = 0.55;
    },
  };
};

// ---- the crate ----
// It drops in, rattles, and its lid flies off. What you could have had rises out of it in a beam of
// light, slower and slower; the last one is yours, and stays.
const SHOWN = 9;
export const crateScene = ({ crate, weapon, pool, colors }) => (kit) => {
  const LAND = 0.34, OPEN = 1.35, light = crateGlow(crate), tint = num(light);
  const others = pool.filter((k) => k !== weapon).sort(() => Math.random() - 0.5);
  const keys = [...Array.from({ length: Math.min(SHOWN, others.length * 3) }, (_, i) => others[i % others.length]), weapon];
  // when each leaves the crate: the gaps grow
  let at = OPEN + 0.12;
  const rise = keys.map((key, i) => { const k = i / Math.max(1, keys.length - 1), o = { key, t: at, time: 0.5 + 0.35 * k }; at += 0.14 + 0.24 * k * k; return o; });
  const FINAL = rise.at(-1).t, END = FINAL + 0.65;
  const px = 4, U = [120, 110], part = (name) => bake(U, px, (c) => paintCrate(c, crate, name));
  const glow = glowArt();
  const rays = kit.sprite(raysArt(), kit.root, { add: true, tint, alpha: 0 });
  const halo = kit.sprite(glow, kit.root, { add: true, tint, alpha: 0 });
  const floor = kit.sprite(glow, kit.root, { tint: 0x02061a, alpha: 0 });
  const box = kit.group();
  const o = { scale: 1 / px, anchor: [0.5, 102 / 110] };
  const inside = kit.sprite(part('inside'), box, o);
  // the beam, wider at the top
  const beam = kit.sprite(bake([120, 160], 2, (ctx) => { const g = ctx.createLinearGradient(0, 160, 0, 0); g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.filter = 'blur(3px)'; ctx.beginPath(); ctx.moveTo(28, 158); ctx.lineTo(92, 158); ctx.lineTo(116, 0); ctx.lineTo(4, 0); ctx.fill(); }), box, { add: true, tint, alpha: 0, anchor: [0.5, 1], y: -70, scale: 0.5 });
  const things = kit.group(box);
  const icons = new Map();
  for (const key of new Set(keys)) { // at its own bigger size for the prize
    const size = key === weapon ? 360 : 180;
    icons.set(key, bake([size, size], 1, (ctx) => paintWeapon(ctx, size, size, 1, key, '#2fb4ff', null, -1, { backdrop: false })));
  }
  const flying = rise.map((r) => { const c = kit.group(things); kit.sprite(glow, c, { add: true, tint, alpha: 0.5, scale: 0.42 }); const s = kit.sprite(icons.get(r.key), c); s.scale.set(44 / s.texture.width); c.visible = false; return c; });
  const front = kit.sprite(part('front'), box, o);
  const seam = kit.sprite(bake([120, 60], 2, (ctx) => { ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.filter = 'blur(2px)'; ctx.beginPath(); ctx.moveTo(9, 14); ctx.lineTo(60, 38); ctx.lineTo(111, 14); ctx.stroke(); }), box, { add: true, tint, alpha: 0, y: -44.5, scale: 0.5 });
  const lid = kit.sprite(part('lid'), box, { scale: 1 / px, anchor: [0.5, 31 / 110], y: -71 });
  const flash = kit.sprite(glow, kit.root, { add: true, alpha: 0 });
  let bits, landed = false, opened = false, out = false, knock = 0;
  return {
    length: END,
    start(b) { bits = b; },
    frame(t, dt, w, h) {
      const s = Math.min(h / 178, w / 170), x = w / 2, y = h - 8 * s;
      // dropping in, a squash as it lands, then three rattles, each harder
      const drop = t < LAND ? (1 - (t / LAND) ** 2) * (h + 60) : 0, squash = t < LAND ? -0.06 : 0.16 * Math.exp(-(t - LAND) * 9) * Math.cos((t - LAND) * 24);
      let shake = 0, hop = 0;
      [0.62, 0.88, 1.1].forEach((r, i) => { const e = t - r; if (e > 0 && e < 0.2 && t < OPEN) { shake = Math.sin(e * 75) * (0.035 + i * 0.022) * (1 - e / 0.2); hop = Math.sin((e / 0.2) * Math.PI) * (2 + i * 2); if (knock <= i) { knock = i + 1; ui('hover'); bits.burst(x, y - 70 * s, { colors: [light, '#ffffff'], n: 5 + i * 3, speed: 150, up: 60, spread: 1.4, size: 0.2, life: 0.6 }); } } });
      box.position.set(x, y - drop - hop * s); box.rotation = shake; box.scale.set(s * (1 + squash), s * (1 - squash));
      floor.position.set(x, y - 20 * s); floor.scale.set(s * 1.15, s * 0.42); floor.alpha = 0.7 * clamp(t / LAND);
      if (!landed && t >= LAND) { landed = true; bits.burst(x, y - 8 * s, { colors: ['#d9cfc0', '#b7ab9a'], n: 16, speed: 230, spread: 1.5, kind: 'puff', size: 0.55, g: -30, life: 0.7, drag: 3 }); }
      const e = t - OPEN;
      seam.alpha = e < 0 ? clamp((t - 0.6) * 1.5) * (0.6 + 0.4 * Math.sin(t * 26)) : 0;
      halo.position.set(x, y - 70 * s); halo.scale.set(s * 1.9); halo.alpha = e < 0 ? seam.alpha * 0.3 : 0.4;
      lid.visible = e < 0.9; inside.visible = e > 0;
      if (e > 0) {
        const k = e / 0.9; lid.position.set(70 * out3(k), -71 - 150 * Math.sin(Math.min(1, k * 1.1) * Math.PI * 0.62) + 60 * k * k); lid.rotation = k * 3.6; lid.alpha = clamp((1 - k) * 3);
        if (!opened) { opened = true; ui('ability'); bits.burst(x, y - 72 * s, { colors: [...colors, light], n: 30, speed: 460, up: 160, spread: 0.9, size: 0.34, life: 1.1 }); bits.burst(x, y - 70 * s, { colors, n: 12, speed: 380, up: 80, spread: 1.2, kind: 'chip', size: 0.5, life: 0.9, g: 900 }); }
      }
      beam.alpha = clamp(e * 5) * (0.42 + 0.06 * Math.sin(t * 9)) * (t > FINAL ? 0.8 : 1); beam.scale.set(0.5 + 0.03 * Math.sin(t * 7), 0.62);
      // up out of the crate; all but the prize fade out at the top
      rise.forEach((r, i) => {
        const c = flying[i], last = i === rise.length - 1, k = (t - r.t) / r.time;
        c.visible = k > 0 && (last || k < 1);
        if (!c.visible) return;
        const top = -122;
        if (last) { c.position.set(0, -58 + (top + 58) * back(Math.min(1, k * 0.95))); c.scale.set(0.5 + 1.0 * back(k)); c.y += Math.sin(t * 2.2) * 1.6 * clamp(k - 1); c.alpha = clamp(k * 4); }
        else { c.position.set(Math.sin(i * 2.4) * 5 * k, -58 + (top - 22 + 58) * (k * (1.6 - 0.6 * k))); c.scale.set(0.55 + 0.45 * Math.min(1, k * 2)); c.alpha = clamp(k * 5) * clamp((1 - k) * 3.2); c.rotation = Math.sin(i * 1.7) * 0.2 * k; }
      });
      const f = t - FINAL;
      if (f > 0.3 && !out) { out = true; bits.burst(x, y - 122 * s, { colors: [...colors, light], n: 34, speed: 480, size: 0.36, life: 1.2, g: 320 }); bits.burst(x, y - 122 * s, { colors, n: 26, speed: 420, up: 180, kind: 'paper', size: 0.36, life: 2.2, g: 260, drag: 1.8 }); }
      rays.position.set(x, y - 122 * s); rays.rotation = t * 0.3; rays.scale.set((s * 190) / 512); rays.alpha = 0.6 * clamp((f - 0.2) * 3);
      flash.position.set(x, f > 0 ? y - 122 * s : y - 70 * s); flash.scale.set(s * 2.4); flash.alpha = 0.8 * Math.max(e > 0 ? Math.max(0, 1 - e * 5) : 0, f > 0.3 ? Math.max(0, 1 - (f - 0.3) * 4) : 0);
      front.visible = true;
    },
  };
};
