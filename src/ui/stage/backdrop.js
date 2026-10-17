import { INK, SKEW, clamp01, label, para, toNum } from './kit.js';

// Animated screen backdrops for the UI stage.
//   menu    over the live CPU battle: slanted ink bands top and bottom with bright edge stripes,
//           halftone dots in the bottom band, a slow light burst behind the title, speed streaks
//   select  menu-blue radial backdrop, rotating light burst, drifting halftone, slanted accent
//           bands, speed streaks; optional player slots (team-coloured slabs in the bottom corners
//           with a big "P1" / "CPU" watermark)
//   none    nothing (in game; the HUD and announcer take over)
// spec: { kind, accent, slots: [{ side: 'left' | 'right', color, label }] }

export class Backdrop {
  constructor(PIXI, tex, reduced) {
    this.PIXI = PIXI;
    this.tex = tex;
    this.reduced = reduced;
    this.container = new PIXI.Container();
    this.scene = null;
    this.old = [];
    this.key = '';
  }

  set(spec) {
    const key = JSON.stringify(spec ?? { kind: 'none' });
    if (key === this.key) return;
    this.key = key;
    if (this.scene) this.old.push(this.scene);
    this.scene = spec && spec.kind !== 'none' ? this.build(spec) : null;
    if (this.scene) {
      this.scene.root.alpha = 0;
      this.container.addChild(this.scene.root);
    }
  }

  build(spec) {
    const { PIXI, tex } = this;
    const root = new PIXI.Container();
    const s = { spec, root, t: 0, w: 0, h: 0, streaks: [], nextStreak: 0.4 };
    const accent = toNum(spec.accent ?? '#ffd34d');
    if (spec.kind === 'select') {
      s.bg = new PIXI.Sprite(tex.bg);
      s.rays = new PIXI.Sprite({ texture: tex.rays, anchor: 0.5, alpha: 0.1, blendMode: 'add' });
      s.dots = new PIXI.TilingSprite({ texture: tex.dots, width: 64, height: 64, alpha: 0.1 });
      s.bands = new PIXI.Graphics();
      s.bands.alpha = 0.9;
      root.addChild(s.bg, s.rays, s.dots, s.bands);
      s.slots = (spec.slots ?? []).map((slot) => {
        const c = new PIXI.Container();
        const slab = new PIXI.Graphics();
        const fade = new PIXI.Sprite({ texture: tex.fadeUp, tint: toNum(slot.color), alpha: 0.55 });
        fade.mask = slab;
        const mark = label(PIXI, slot.label, 200, { stroke: 0, shadow: false, fill: '#ffffff' });
        mark.alpha = 0.13;
        const edge = new PIXI.Graphics();
        c.addChild(slab, fade, mark, edge);
        root.addChild(c);
        return { ...slot, c, slab, fade, mark, edge };
      });
    } else {
      // menu: bands over the battle
      s.top = new PIXI.Graphics();
      s.bottom = new PIXI.Graphics();
      s.dotsMask = new PIXI.Graphics();
      s.dots = new PIXI.TilingSprite({ texture: tex.dots, width: 64, height: 64, alpha: 0.16 });
      s.dots.mask = s.dotsMask;
      s.rays = new PIXI.Sprite({ texture: tex.rays, anchor: 0.5, alpha: 0.12, blendMode: 'add' });
      root.addChild(s.rays, s.top, s.bottom, s.dotsMask, s.dots);
    }
    s.streakLayer = new PIXI.Graphics();
    s.streakLayer.blendMode = 'add';
    root.addChild(s.streakLayer);
    s.accent = accent;
    return s;
  }

  layout(s, w, h) {
    s.w = w; s.h = h;
    const accent = s.accent;
    if (s.spec.kind === 'select') {
      s.bg.width = w; s.bg.height = h;
      s.rays.position.set(w * 0.5, h * 0.62);
      s.rays.scale.set(Math.hypot(w, h) / 380);
      s.dots.width = w; s.dots.height = h;
      const g = s.bands.clear();
      // Three slanted accent bands across the screen (the drift is applied in update()).
      const sl = h * 0.5;
      for (const [x, wd, a, col] of [[-0.1, 0.08, 0.1, accent], [0.32, 0.03, 0.14, 0xffffff], [0.7, 0.14, 0.07, accent]]) {
        para(g, x * w - sl, 0, wd * w, h, sl).fill({ color: col, alpha: a });
      }
      for (const slot of s.slots) {
        const left = slot.side === 'left';
        const sw = Math.min(w * 0.42, 560), top = h * 0.3, sk = h * 0.18;
        const x0 = left ? -sk : w - sw;
        slot.slab.clear();
        para(slot.slab, x0, top, sw, h - top, sk).fill(0xffffff);
        slot.fade.position.set(Math.min(x0, x0 + sk), top);
        slot.fade.width = sw + sk; slot.fade.height = h - top;
        slot.mark.style.fontSize = Math.min(h * 0.32, 260);
        slot.mark.position.set(left ? sw * 0.38 : w - sw * 0.42, h - Math.min(h * 0.32, 260) * 0.52);
        slot.edge.clear();
        // bright rim along the slab's slanted inner edge
        const ex = left ? x0 + sw : x0;
        slot.edge.moveTo(ex + sk, top).lineTo(ex, h).stroke({ color: toNum(slot.color), width: 6, alpha: 0.9 });
        slot.edge.moveTo(ex + sk + (left ? 10 : -10), top).lineTo(ex + (left ? 10 : -10), h).stroke({ color: 0xffffff, width: 2, alpha: 0.55 });
      }
    } else {
      const t = s.top.clear();
      t.poly([0, 0, w, 0, w, h * 0.06, 0, h * 0.17]).fill({ color: INK, alpha: 0.5 });
      t.moveTo(0, h * 0.17).lineTo(w, h * 0.06).stroke({ color: 0xffffff, width: 3, alpha: 0.7 });
      t.moveTo(0, h * 0.17 + 7).lineTo(w * 0.6, h * 0.17 + 7 - (h * 0.11) * 0.6).stroke({ color: accent, width: 3, alpha: 0.9 });
      const b = s.bottom.clear();
      const y0 = h * 0.7, y1 = h * 0.82;
      b.poly([0, y1, w, y0, w, h, 0, h]).fill({ color: INK, alpha: 0.55 });
      b.moveTo(0, y1).lineTo(w, y0).stroke({ color: 0xffffff, width: 4, alpha: 0.75 });
      b.moveTo(w * 0.35, y1 - 8 - (y1 - y0) * 0.35).lineTo(w, y0 - 8).stroke({ color: accent, width: 4, alpha: 0.95 });
      s.dotsMask.clear().poly([0, y1, w, y0, w, h, 0, h]).fill(0xffffff);
      s.dots.width = w; s.dots.height = h;
      s.rays.position.set(w * 0.5, h * 0.02);
      s.rays.scale.set(Math.max(w, h) / 420);
    }
  }

  update(dt, w, h) {
    for (const o of this.old) {
      o.root.alpha -= dt * 4;
      if (o.root.alpha <= 0) { o.root.destroy({ children: true }); o.dead = true; }
    }
    this.old = this.old.filter((o) => !o.dead);
    const s = this.scene;
    if (!s) return;
    s.root.alpha = Math.min(1, s.root.alpha + dt * 4);
    if (s.w !== w || s.h !== h) this.layout(s, w, h);
    const m = this.reduced ? 0 : 1;
    s.t += dt * m;
    s.rays.rotation = s.t * 0.035;
    s.dots.tilePosition.set(s.t * 14, s.t * -9);
    if (s.bands) s.bands.x = ((s.t * 18) % (w * 0.5)) - w * 0.1;
    for (const slot of s.slots ?? []) {
      // watermark breathes slightly
      slot.mark.alpha = 0.11 + 0.03 * Math.sin(s.t * 1.6 + (slot.side === 'left' ? 0 : 2));
    }
    // Speed streaks: thin bright slashes racing up-right across the screen.
    if (m) {
      s.nextStreak -= dt;
      if (s.nextStreak <= 0) {
        s.nextStreak = 0.5 + Math.random() * 1.4;
        const y = h * (0.25 + Math.random() * 0.7);
        s.streaks.push({ x: -400, y, v: 1800 + Math.random() * 1400, len: 180 + Math.random() * 320, th: 1.5 + Math.random() * 2.5, a: 0.25 + Math.random() * 0.35 });
      }
    }
    const g = s.streakLayer.clear();
    for (const k of s.streaks) {
      k.x += k.v * dt;
      const dx = k.len, dy = -k.len * 0.28;
      g.poly([k.x, k.y, k.x + dx, k.y + dy, k.x + dx, k.y + dy + k.th, k.x, k.y + k.th * 2.4]).fill({ color: 0xffffff, alpha: k.a * clamp01(1 - k.x / (w + 200)) });
    }
    s.streaks = s.streaks.filter((k) => k.x < w + 100);
  }
}

export { SKEW };
