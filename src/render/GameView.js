import { render } from '../game/render.js';
import { autoRes } from './autoRes.js';
import { displayPrefs } from './prefs.js';

// The game's drawing surface inside a host element. Draws with the Canvas 2D renderer
// (render.js) right away and switches to the PixiJS renderer (src/render/pixi) once it has
// started; if PixiJS is turned off, can't start (no WebGL) or loses its WebGL context, the
// Canvas 2D renderer carries on. Either way the game, physics and input are unaffected.
//
// Choosing the renderer: ?renderer=2d / ?renderer=pixi in the URL, else Settings → "PixiJS
// renderer" (on by default).

function wantPixi() {
  const q = new URLSearchParams(location.search).get('renderer');
  if (q) return q !== '2d';
  try { return JSON.parse(localStorage.getItem('settings'))?.PixiRenderer !== false; } catch { return true; }
}

export class GameView {
  constructor(host, { pixi = wantPixi() } = {}) {
    this.host = host;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'game-canvas';
    host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.pixi = null;
    this.pending = pixi; // PixiJS renderer requested and still starting
    this.disposed = false;
    this.setKind('2d');
    autoRes.reset(performance.now());
    if (pixi) {
      import('./pixi/PixiGameRenderer.js')
        .then(({ PixiGameRenderer }) => PixiGameRenderer.create(host))
        .then((r) => {
          if (this.disposed) { r.destroy(); return; }
          this.pixi = r;
          this.pending = false;
          r.onLost = () => this.fallback('WebGL context lost');
          this.canvas.style.display = 'none';
          this.setKind('pixi');
        })
        .catch((err) => { this.pending = false; console.warn('[render] PixiJS renderer unavailable, using Canvas 2D:', err?.message ?? err); });
    }
  }

  setKind(kind) {
    this.kind = kind;
    this.host.dataset.renderer = kind;
  }

  fallback(reason) {
    console.warn(`[render] ${reason}; switching to Canvas 2D`);
    const r = this.pixi;
    this.pixi = null;
    this.canvas.style.display = '';
    this.setKind('2d');
    try { r?.destroy(); } catch { /* context already gone */ }
  }

  // world: engine, RemoteWorld or an interpolated view (src/render/interp.js).
  render(world, opts) {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    // resolution capped by Settings → Visual effects, and lowered while frames run slow (autoRes.js)
    const prefs = displayPrefs();
    const full = Math.min(window.devicePixelRatio || 1, prefs.tier.maxDpr);
    const share = autoRes.frame(performance.now());
    const dpr = prefs.autoRes ? full * share : full;
    if (this.pixi) {
      try { this.pixi.render(world, w, h, dpr, opts, full); return; } catch (err) { console.warn(err); this.fallback(`PixiJS frame failed (${err?.message ?? err})`); }
    }
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    render(this.ctx, world, w, h, dpr, this.pending ? { ...opts, pixiParticles: false } : opts);
  }

  dispose() {
    this.disposed = true;
    try { this.pixi?.destroy(); } catch { /* ignore */ }
    this.pixi = null;
    this.canvas.remove();
    delete this.host.dataset.renderer;
  }
}
