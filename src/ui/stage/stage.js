import { loadPixi } from '../../game/pixiParticles.js';
import { Announcer } from './announcer.js';
import { Backdrop } from './backdrop.js';
import { Hud } from './hud.js';
import { makeTextures } from './kit.js';

// The PixiJS UI stage: one transparent full-screen canvas that the current screen hosts behind its
// DOM controls (StageMount.jsx moves it between screens). It draws the animated backdrops, the
// in-game damage plates and the match announcer; buttons, inputs and text stay in the DOM.
// Everything is optional: until Pixi is ready (or without WebGL) the screens fall back to their
// CSS backgrounds and the DOM HUD.

const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let app = null;
let backdrop = null;
let hud = null;
let announcer = null;
let starting = false;
let failed = false;
let host = null;
const listeners = new Set();
// Requests made before the stage was ready, applied on init.
const want = { backdrop: null, hud: null, results: null };

export const stageReady = () => !!app;
export const stageFailed = () => failed;
export function onStageReady(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function initStage() {
  if (starting || typeof document === 'undefined') return;
  starting = true;
  loadPixi().then(async (PIXI) => {
    if (!PIXI) { failed = true; return; }
    // Wait (briefly) for the web fonts so text doesn't render in a fallback.
    const fonts = Promise.all(["64px 'Lilita One'", "800 64px 'Barlow Condensed'", "600 64px 'Barlow Condensed'"].map((f) => document.fonts?.load(f)));
    await Promise.race([fonts, new Promise((r) => setTimeout(r, 2000))]).catch(() => {});
    const a = new PIXI.Application();
    await a.init({
      backgroundAlpha: 0, resizeTo: window, antialias: true, preference: 'webgl',
      resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true,
    });
    a.canvas.className = 'ui-stage';
    a.canvas.setAttribute('aria-hidden', 'true');
    const tex = makeTextures(PIXI);
    backdrop = new Backdrop(PIXI, tex, reduced);
    hud = new Hud(PIXI, tex);
    announcer = new Announcer(PIXI, tex, reduced);
    a.stage.addChild(backdrop.container, hud.container, announcer.container);
    let time = 0;
    a.ticker.add((tk) => {
      const dt = Math.min(0.05, tk.deltaMS / 1000);
      time += dt;
      const { width: w, height: h } = a.screen;
      backdrop.update(dt, w, h);
      hud.update(dt, w, h, time);
      announcer.update(dt, w, h);
    });
    app = a;
    if (host) host.appendChild(a.canvas);
    backdrop.set(want.backdrop);
    hud.setSource(want.hud);
    announcer.setResults(want.results);
    for (const fn of listeners) fn();
  }).catch((err) => { failed = true; console.warn('[stage] PixiJS UI stage disabled', err); for (const fn of listeners) fn(); });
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

export function setBackdrop(spec) {
  want.backdrop = spec;
  backdrop?.set(spec);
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
