import { displayPrefs } from '../../render/prefs.js';
import { INK, PANEL, clamp01, ease, sleekText, toNum } from './kit.js';

// Big match calls on the UI stage, over the game and under the DOM HUD:
// v14: bold rounded caps on navy bands, like the menus.
//   ready   "READY?" punches in on a dark band
//   go      "GO!" zooms through with a hot gradient, a light burst and a shock ring
//   sudden  "SUDDEN DEATH!" in red on a red band
//   band    a message (round winner, Gun Game step) on a team-coloured band that sweeps through
//   game    "GAME!" at the end of a match: white flash, burst, held until the results come up
// plus a results backdrop (winner-coloured burst and dimming) behind the GG overlay.

const GRAD = {
  go: ['#fff9c4', '#ffe23c', '#ff9a1a'],
  ready: ['#ffffff', '#e8f4ff', '#9fd0ff'],
  sudden: ['#ffe0e0', '#ff5a5a', '#c0102a'],
  game: ['#ffffff', '#fff38a', '#ffb02e'],
};

export class Announcer {
  constructor(PIXI, tex, reduced) {
    this.PIXI = PIXI;
    this.tex = tex;
    this.reduced = reduced;
    this.container = new PIXI.Container();
    this.results = new PIXI.Container();
    this.container.addChild(this.results);
    this.items = [];
    this.res = null;
  }

  // Anything on screen?
  get active() { return !!this.res || this.items.length > 0; }

  gradient(kind) {
    const [a, b, c] = GRAD[kind] ?? GRAD.ready;
    return new this.PIXI.FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local',
      colorStops: [{ offset: 0.15, color: a }, { offset: 0.55, color: b }, { offset: 1, color: c }],
    });
  }

  show(kind, text, color = '#2fb4ff') {
    const { PIXI, tex } = this;
    // A new call replaces whatever is still on screen.
    for (const it of this.items) it.t = Math.max(it.t, it.dur - 0.12);
    const c = new PIXI.Container();
    const band = new PIXI.Graphics();
    const rays = new PIXI.Sprite({ texture: tex.rays, anchor: 0.5, blendMode: 'add', alpha: 0 });
    const ring = new PIXI.Graphics();
    const flash = new PIXI.Graphics();
    const big = kind === 'go' || kind === 'game';
    const size = big ? 150 : kind === 'band' ? 50 : 104;
    const word = sleekText(PIXI, text.toUpperCase(), size, {
      fill: kind === 'band' ? '#ffffff' : this.gradient(kind), spacing: Math.round(size * 0.02),
    });
    c.addChild(flash, rays, band, ring, word);
    this.container.addChild(c);
    const dur = { ready: 1.15, go: 0.95, sudden: 1.6, band: 1.9, game: 2.2 }[kind] ?? 1.4;
    this.items.push({ kind, c, band, rays, ring, flash, word, color, t: 0, dur });
  }

  setResults(color) {
    if (this.res && this.res.color === color) return;
    if (this.res) this.res.leaving = true;
    if (!color) return;
    const { PIXI, tex } = this;
    const c = new PIXI.Container();
    const dim = new PIXI.Graphics();
    const rays = new PIXI.Sprite({ texture: tex.rays, anchor: 0.5, blendMode: 'add', tint: toNum(color), alpha: 0.5 });
    const rays2 = new PIXI.Sprite({ texture: tex.rays, anchor: 0.5, blendMode: 'add', alpha: 0.18 });
    c.addChild(dim, rays, rays2);
    c.alpha = 0;
    this.results.addChild(c);
    this.res = { color, c, dim, rays, rays2, t: 0 };
  }

  update(dt, w, h) {
    const r = this.res;
    if (r) {
      r.t += dt;
      r.c.alpha = clamp01(r.leaving ? r.c.alpha - dt * 4 : r.c.alpha + dt * 3);
      if (r.leaving && r.c.alpha <= 0) { r.c.destroy({ children: true }); this.res = null; }
      else {
        r.dim.clear().rect(0, 0, w, h).fill({ color: INK, alpha: 0.35 });
        const sc = Math.hypot(w, h) / 360;
        r.rays.position.set(w / 2, h * 0.42); r.rays.scale.set(sc); r.rays.rotation = this.reduced ? 0 : r.t * 0.08;
        r.rays2.position.set(w / 2, h * 0.42); r.rays2.scale.set(sc * 0.7); r.rays2.rotation = this.reduced ? 0 : -r.t * 0.13;
      }
    }

    for (const it of this.items) {
      it.t += dt;
      const k = it.t / it.dur;
      const cx = w / 2, cy = h * 0.4;
      const fit = Math.min(1, (w * 0.86) / Math.max(1, it.word.width / it.word.scale.x));
      const out = clamp01((it.t - (it.dur - 0.22)) / 0.22); // exit phase 0 → 1
      it.c.alpha = 1 - out;
      const band = it.band.clear();
      if (it.kind === 'band' || it.kind === 'sudden' || it.kind === 'ready') {
        // Slanted band: opens vertically, the text sweeps in from the right and out to the left.
        const open = ease.out(clamp01(it.t / 0.18));
        const bh = (it.kind === 'band' ? 96 : 150) * open * (1 - out * 0.6);
        const col = it.kind === 'sudden' ? 0xc0102a : it.kind === 'band' ? toNum(it.color) : PANEL;
        band.rect(0, cy - bh / 2, w, bh).fill({ color: col, alpha: it.kind === 'ready' ? 0.72 : 0.85 });
        const edge = it.kind === 'ready' ? 0x8cc8ff : 0xffffff;
        band.rect(0, cy - bh / 2, w, 2).fill({ color: edge, alpha: 0.5 * open });
        band.rect(0, cy + bh / 2 - 2, w, 2).fill({ color: edge, alpha: 0.5 * open });
        const inT = ease.back(clamp01(it.t / 0.3));
        const sweep = it.kind === 'ready' ? 0 : (1 - inT) * w * 0.7 - out * w * 0.7;
        it.word.position.set(cx + sweep, cy);
        const sc = it.kind === 'ready' ? (2.4 - 1.4 * inT) : 1;
        it.word.scale.set(sc * fit);
        if (it.kind === 'sudden' && !this.reduced) it.word.position.x += (Math.random() - 0.5) * 6 * (1 - k);
      } else {
        // GO! / GAME!: zoom through, burst, shock ring.
        const z = it.t < 0.16 ? 0.25 + ease.out(it.t / 0.16) * 1.0 : 1.25 - 0.25 * ease.out(clamp01((it.t - 0.16) / 0.25));
        it.word.scale.set(z * fit * (1 + out * 0.4));
        it.word.position.set(cx, cy);
        const rs = Math.hypot(w, h) / 300;
        it.rays.position.set(cx, cy);
        it.rays.scale.set(rs * (0.6 + 0.4 * ease.out(clamp01(it.t / 0.3))));
        it.rays.rotation = it.t * 0.6;
        it.rays.tint = it.kind === 'game' ? toNum(it.color) : 0xffe23c;
        it.rays.alpha = 0.55 * (1 - out);
        const rk = clamp01(it.t / 0.45);
        it.ring.clear().circle(cx, cy, 40 + rk * Math.max(w, h) * 0.55).stroke({ color: 0xffffff, width: 18 * (1 - rk) + 1, alpha: 0.85 * (1 - rk) });
        const fl = displayPrefs().calm ? 0 : it.kind === 'game' ? clamp01(1 - it.t / 0.25) : clamp01(1 - it.t / 0.12) * 0.6;
        it.flash.clear();
        if (fl > 0) it.flash.rect(0, 0, w, h).fill({ color: 0xffffff, alpha: fl * 0.8 });
      }
    }
    for (const it of this.items) if (it.t >= it.dur) it.c.destroy({ children: true });
    this.items = this.items.filter((it) => it.t < it.dur);
  }
}
