import { loadPixi } from '../../game/pixiParticles.js';
import { Announcer } from './announcer.js';
import { Hud } from './hud.js';
import { makeTextures } from './kit.js';

// The PixiJS UI stage: one transparent canvas that the current screen hosts behind its
// DOM controls (StageMount.jsx moves it between screens). It only covers what it shows: the strip
// with the plates during a match, the whole screen for a match call, and nothing otherwise (a clear
// full-screen canvas still costs the GPU several ms a frame). It draws the in-game HUD plates and the
// match announcer; buttons, inputs and text stay in the DOM. Everything is optional: until Pixi is
// ready (or without WebGL) the game falls back to the DOM HUD.

const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let app = null;
let hud = null;
let announcer = null;
let starting = false;
let failed = false;
let host = null;
const listeners = new Set();
// Requests made before the stage was ready, applied on init.
const want = { hud: null, results: null };

export const stageReady = () => !!app;
export const stageFailed = () => failed;
export function onStageReady(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function initStage() {
  if (starting || typeof document === 'undefined') return;
  starting = true;
  loadPixi().then(async (PIXI) => {
    if (!PIXI) { failed = true; return; }
    // Wait (briefly) for the web fonts so text doesn't render in a fallback.
    const fonts = Promise.all(["64px 'Lilita One'", "900 64px 'Rubik'", "800 64px 'Rubik'", "600 64px 'Rubik'"].map((f) => document.fonts?.load(f)));
    await Promise.race([fonts, new Promise((r) => setTimeout(r, 2000))]).catch(() => {});
    const a = new PIXI.Application();
    await a.init({
      backgroundAlpha: 0, width: 1, height: 1, antialias: true, preference: 'webgl',
      resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true,
    });
    a.canvas.className = 'ui-stage';
    a.canvas.setAttribute('aria-hidden', 'true');
    a.canvas.style.display = 'none';
    a.ticker.remove(a.render, a); // rendered below, when there is something to show
    const tex = makeTextures(PIXI);
    hud = new Hud(PIXI, tex);
    announcer = new Announcer(PIXI, tex, reduced);
    a.stage.addChild(hud.container, announcer.container);
    let time = 0;
    a.ticker.add((tk) => {
      const dt = Math.min(0.05, tk.deltaMS / 1000);
      time += dt;
      const w = window.innerWidth, h = window.innerHeight;
      hud.update(dt, w, h, time);
      announcer.update(dt, w, h);
      const full = announcer.active;
      show(a, full || hud.plates.length ? { w, y: full ? 0 : hud.strip.y, h: full ? h : hud.strip.h } : null);
    });
    app = a;
    if (host) host.appendChild(a.canvas);
    hud.setSource(want.hud);
    announcer.setResults(want.results);
    for (const fn of listeners) fn();
  }).catch((err) => { failed = true; console.warn('[stage] PixiJS UI stage disabled', err); for (const fn of listeners) fn(); });
}

// Show the canvas over one band of the screen (null: hide it), and draw it.
function show(a, box) {
  const { canvas: cv, renderer: r, stage } = a;
  const display = box && host ? 'block' : 'none';
  if (cv.style.display !== display) cv.style.display = display;
  if (display === 'none') return;
  const res = Math.min(2, window.devicePixelRatio || 1);
  if (r.width !== box.w || r.height !== box.h || r.resolution !== res) r.resize(box.w, box.h, res);
  if (stage.y !== -box.y || !cv.style.top) { stage.y = -box.y; cv.style.top = `${box.y}px`; }
  a.render();
}

// Host the canvas in a screen's mount element (the last mounted screen wins).
export function mountStage(el) {
  host = el;
  initStage();
  if (app && el) el.appendChild(app.canvas);
}
export function unmountStage(el) {
  if (host === el) host = null;
}

export function setHudSource(src) {
  want.hud = src;
  hud?.setSource(src);
}
export function stageAnnounce(kind, text, color) {
  if (!announcer) return false;
  announcer.show(kind, text, color);
  return true;
}
export function setResults(color) {
  want.results = color;
  announcer?.setResults(color);
}
