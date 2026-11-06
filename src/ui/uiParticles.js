import { SpriteLayer, loadPixi, makeAtlas, mixRGB, rgbOf } from '../game/pixiParticles.js';

// UI particles: one transparent PixiJS canvas over the whole app (pointer-events: none) with its
// own small particle simulation in CSS pixels.
//   uiBurst(x, y, opts)    spray of sparks / stars at a screen point (button presses, score pops,
//                          banners, the classic menu's sword clash)
//   uiAmbient(on)          a few faint motes drifting up over the menu screens
//   setMenuParticles(on)   the Menu particles setting: the motes and the button sparks
//   uiConfetti(colors)     winner confetti (cannon bursts, then a fluttering rain); returns stop()
// Pressing any enabled <button> sprays sparks in the button's colour. The ticker only runs while
// something is alive. Off when the viewer prefers reduced motion.

const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let app = null;
let soft = null;
let glow = null;
let failed = false;
let started = false;
const parts = [];
let ambient = false;
let ambientWanted = false; // on a menu screen
let menuParticles = true;
let ambientAcc = 0;
const confetti = new Set(); // active sessions: { colors, t }
const MAX = 1400;
// Scripted overlay animations (screen wipes): fn(dt, layer, PIXI) → false when finished.
let fxLayer = null;
let pixi = null;
let anims = [];

// Run an animation on the top overlay. Returns false (and runs nothing) when the overlay is off.
export function uiAnimate(fn) {
  if (!app) return false;
  anims.push(fn);
  wake();
  return true;
}

export function uiParticlesActive() { return !reduced && !failed && typeof document !== 'undefined'; }

export function initUiParticles() {
  if (started || !uiParticlesActive()) return;
  started = true;
  loadPixi().then(async (PIXI) => {
    if (!PIXI) { failed = true; return; }
    const a = new PIXI.Application();
    await a.init({
      backgroundAlpha: 0, resizeTo: window, antialias: false, autoStart: false, preference: 'webgl',
      resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true,
    });
    const cv = a.canvas;
    cv.className = 'ui-particles';
    cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    const atlas = makeAtlas(PIXI);
    soft = new SpriteLayer(PIXI, atlas, 'normal');
    glow = new SpriteLayer(PIXI, atlas, 'add');
    fxLayer = new PIXI.Container();
    a.stage.addChild(soft.pc, glow.pc, fxLayer);
    pixi = PIXI;
    a.ticker.add((tk) => frame(Math.min(0.05, tk.deltaMS / 1000)));
    app = a;
    document.addEventListener('pointerdown', onPress, { capture: true, passive: true });
    wake();
  }).catch((err) => { failed = true; console.warn('[ui particles] disabled', err); });
}

function wake() {
  if (app && !app.ticker.started) app.ticker.start();
}

// ---- Emitters ------------------------------------------------------------------------------------

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

function add(p) {
  if (parts.length >= MAX) parts.shift();
  parts.push(p);
}

// opts: { colors, n, speed, stars, up }
export function uiBurst(x, y, { colors = ['#ffe23c', '#ffffff'], n = 16, speed = 520, stars = 0.25, up = false } = {}) {
  if (!uiParticlesActive()) return;
  initUiParticles();
  for (let i = 0; i < n; i++) {
    const ang = up ? -Math.PI / 2 + rand(-0.9, 0.9) : rand(0, Math.PI * 2);
    const s = speed * rand(0.35, 1);
    const star = Math.random() < stars;
    const life = star ? rand(0.5, 0.85) : rand(0.3, 0.6);
    add({
      kind: star ? 'star' : 'spark', x, y, vx: Math.cos(ang) * s, vy: Math.sin(ang) * s,
      life, max: life, rgb: rgbOf(pick(colors)), size: rand(0.7, 1.3), rot: rand(0, 6.28), vr: rand(-8, 8),
      g: star ? 300 : 1100, drag: star ? 3.5 : 2.2, seed: Math.random(),
    });
  }
  wake();
}

function syncAmbient() {
  ambient = ambientWanted && menuParticles;
  if (ambient) wake();
  else for (const p of parts) if (p.kind === 'mote') p.life = 0;
}

export function uiAmbient(on) {
  ambientWanted = !!on;
  if (ambientWanted) initUiParticles(); // screen wipes need the overlay even with the motes off
  syncAmbient();
}

export function setMenuParticles(on) {
  menuParticles = !!on;
  syncAmbient();
}

export function uiConfetti(colors) {
  if (!uiParticlesActive()) return () => {};
  initUiParticles();
  const s = { colors, t: 0, cannons: false };
  confetti.add(s);
  wake();
  return () => confetti.delete(s);
}

function confettiPiece(x, y, vx, vy, colors) {
  const life = rand(4, 6);
  add({
    kind: 'confetti', x, y, vx, vy, life, max: life, rgb: rgbOf(pick(colors)),
    size: rand(0.8, 1.25), rot: rand(0, 6.28), vr: rand(-6, 6), flip: rand(0, 6.28), vf: rand(6, 13),
    sway: rand(0, 6.28), g: 520, drag: 1.6, seed: Math.random(),
  });
}

function spawn(dt) {
  const w = window.innerWidth, h = window.innerHeight;
  if (ambient) {
    ambientAcc += dt * Math.min(2, (w * h) / 450000);
    while (ambientAcc > 1) {
      ambientAcc -= 1;
      const life = rand(5, 9);
      add({
        kind: 'mote', x: rand(0, w), y: rand(h * 0.25, h + 10), vx: rand(-8, 8), vy: rand(-38, -14),
        life, max: life, rgb: rgbOf(pick(['#ffffff', '#9fd8ff', '#ffe9a0', '#b8f0ff'])), size: rand(0.6, 1.4),
        rot: 0, vr: 0, g: 0, drag: 0, sway: rand(0, 6.28), seed: Math.random(),
      });
    }
  }
  for (const s of confetti) {
    if (!s.cannons) {
      // Two cannons from the bottom corners, then a steady rain from the top.
      s.cannons = true;
      for (let i = 0; i < 70; i++) {
        const left = i % 2 === 0;
        const off = rand(0.15, 0.6); // angle from straight up, leaning in toward the middle
        const sp = rand(800, 1400);
        confettiPiece(left ? -10 : w + 10, h + 10, (left ? 1 : -1) * Math.sin(off) * sp, -Math.cos(off) * sp, s.colors);
      }
    }
    s.t += dt * Math.min(40, w / 30);
    while (s.t > 1) {
      s.t -= 1;
      confettiPiece(rand(0, w), -20, rand(-40, 40), rand(40, 140), s.colors);
    }
  }
}

// ---- Simulation + drawing ------------------------------------------------------------------------

function frame(dt) {
  spawn(dt);
  soft.begin();
  glow.begin();
  let alive = 0;
  for (const p of parts) {
    p.life -= dt;
    if (p.life <= 0) continue;
    parts[alive++] = p;
    const damp = Math.exp(-p.drag * dt);
    p.vx *= damp; p.vy *= damp;
    p.vy += p.g * dt;
    if (p.kind === 'confetti') p.vy = Math.min(p.vy, 170); // paper hits terminal velocity fast
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.rot += p.vr * dt;
    if (p.kind === 'mote') p.sway += dt * (1.2 + p.seed);
    else if (p.kind === 'confetti') { p.flip += p.vf * dt; p.sway += dt * 2; p.vx += Math.sin(p.sway) * 300 * dt; }
    draw(p);
  }
  parts.length = alive;
  soft.end();
  glow.end();
  anims = anims.filter((fn) => fn(dt, fxLayer, pixi) !== false);
  app.render();
  if (!alive && !ambient && !confetti.size && !anims.length) app.ticker.stop();
}

function draw(p) {
  const k = p.life / p.max;
  const a = Math.min(1, k * 1.8);
  switch (p.kind) {
    case 'spark': {
      const v = Math.hypot(p.vx, p.vy);
      const ang = Math.atan2(p.vy, p.vx);
      const len = 6 + v * 0.035;
      const wd = (2.2 + 2.6 * k) * p.size;
      glow.put('STREAK_SOFT', p.x, p.y, len * 1.5, wd * 3.6, ang, p.rgb, 0.55 * a, 0.92, 0.5);
      soft.put('STREAK', p.x, p.y, len, wd, ang, mixRGB(p.rgb, 0.55 * k), a, 0.95, 0.5);
      break;
    }
    case 'star': {
      const r = 7 * p.size * (0.5 + k);
      const flick = 0.6 + 0.4 * Math.sin(p.life * 40 + p.seed * 20);
      glow.put('GLOW', p.x, p.y, r * 5, r * 5, 0, p.rgb, 0.5 * a);
      soft.put('STAR', p.x, p.y, r * 2, r * 2, p.rot, p.rgb, a);
      glow.put('TWINKLE', p.x, p.y, r * 4.5, r * 4.5, p.seed * 3, mixRGB(p.rgb, 0.6), 0.8 * a * flick);
      break;
    }
    case 'mote': {
      // Fade in and out, sway sideways while drifting up.
      const fade = Math.min(1, (1 - k) * 5, k * 3);
      const x = p.x + Math.sin(p.sway) * 14;
      const tw = 0.7 + 0.3 * Math.sin(p.life * 3 + p.seed * 9);
      glow.put('GLOW', x, p.y, 14 * p.size, 14 * p.size, 0, p.rgb, 0.1 * fade * tw);
      soft.put('DOT', x, p.y, 2.4 * p.size, 2.4 * p.size, 0, p.rgb, 0.25 * fade);
      break;
    }
    case 'confetti': {
      // Paper flips around its long axis: squash the height and shade the back side darker.
      const c = Math.cos(p.flip);
      const fade = Math.min(1, k * 4);
      soft.put('CONFETTI', p.x, p.y, 13 * p.size, 8 * p.size * Math.max(0.12, Math.abs(c)), p.rot, mixRGB(p.rgb, c > 0 ? 0.12 * c : 0.35 * c), fade);
      break;
    }
    default:
  }
}

// ---- Button presses ------------------------------------------------------------------------------

function onPress(e) {
  const btn = e.target.closest?.('button');
  if (!menuParticles || !btn || btn.disabled) return;
  const cs = getComputedStyle(btn);
  const bg = cs.backgroundColor;
  const clear = !bg || bg === 'transparent' || /rgba\(.*,\s*0\)$/.test(bg);
  const base = clear ? '#ffe23c' : bg;
  uiBurst(e.clientX, e.clientY, { colors: [base, '#ffffff', base], n: 14, speed: 460, stars: 0.2 });
}
