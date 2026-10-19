import { CHAR_SCALE as S, CONTROL } from '../../game/constants.js';
import { clawShape, fistShape, quakePath, showNumber } from '../../game/render.js';

// Native world-space effects (world units, inside the camera container), drawn like render.js
// drawEffects / drawShieldRing / drawNumbers:
//   blast    expanding ring with a faint fill            ring    shockwave (flat on the water)
//   slash    fading stroke                                text    K.O. callouts (K.O.!, RING OUT!)
//   fist     Barrage's ghost punches                      quake   Dribble Quake's rolling waves
//   shields  energy-shield charge ring closing around a fighter
//   numbers  floating damage numbers
// Effects are the engine's (or the online world's) effect records; text objects are kept per
// record while it lives.

const OUTLINE = 0x141826;
const FONT = "'Lilita One', 'Arial Rounded MT Bold', sans-serif";
const FS = 96; // px the texts are rasterised at (then scaled to world units)
const K = 64; // graphics built ×K and shown at 1/K (smooth circles at world scale)

// Centre a Text vertically the way canvas textBaseline 'middle' does. PixiJS draws the first
// line's alphabetic baseline at padding + stroke / 2 + its measured ascent; the canvas offset
// between the 'middle' line and the alphabetic baseline is measured in this browser directly.
let measurer = null;
function middlePivot(PIXI, t, stroke, padding) {
  // (the exact font string PixiJS uses, so its cached metrics are the ones it draws with)
  const font = PIXI.fontStringFromTextStyle(t.style);
  measurer ??= document.createElement('canvas').getContext('2d');
  measurer.font = font;
  measurer.textBaseline = 'alphabetic';
  const alpha = measurer.measureText(t.text).actualBoundingBoxAscent;
  measurer.textBaseline = 'middle';
  const mid = measurer.measureText(t.text).actualBoundingBoxAscent;
  const ascent = PIXI.CanvasTextMetrics.measureFont(font).ascent;
  t.anchor.set(0.5, 0);
  t.pivot.y = padding + stroke / 2 + ascent - (alpha - mid);
}

export class EffectLayer {
  constructor(PIXI, retire = (fn) => fn()) {
    this.PIXI = PIXI;
    this.retire = retire;
    this.container = new PIXI.Container({ label: 'effects' });
    this.gfx = new PIXI.Graphics();
    this.gfx.scale.set(1 / K);
    this.texts = new PIXI.Container();
    this.shieldGlow = new PIXI.Graphics();
    this.shieldGlow.scale.set(1 / K);
    this.shieldGlow.filters = [new PIXI.BlurFilter({ strength: 0.35 * 12, quality: 3 })];
    this.shields = new PIXI.Graphics();
    this.shields.scale.set(1 / K);
    this.numbers = new PIXI.Container();
    this.container.addChild(this.gfx, this.texts, this.shieldGlow, this.shields, this.numbers);
    this.live = new Map(); // effect record -> display object
  }

  sync(world) {
    const g = this.gfx.clear();
    const seen = new Set();
    for (const fx of world.effects) {
      const k = fx.life / fx.max;
      if (fx.kind === 'blast') {
        const r = fx.r * (1 - k * 0.6);
        // stroke, then the faint fill over it (render.js order)
        g.circle(fx.x * K, fx.y * K, r * K).stroke({ color: fx.color, alpha: k, width: (0.15 * k + 0.03) * K });
        g.circle(fx.x * K, fx.y * K, r * K).fill({ color: fx.color, alpha: k * 0.25 });
      } else if (fx.kind === 'ring') {
        const r = fx.r * (1 - k * k * 0.85 + 0.15);
        if (fx.flat) g.ellipse(fx.x * K, fx.y * K, r * K, r * 0.25 * K); else g.circle(fx.x * K, fx.y * K, r * K);
        g.stroke({ color: fx.color, alpha: k, width: (0.25 * k + 0.04) * K });
      } else if (fx.kind === 'slash') {
        g.moveTo(fx.a.x * K, fx.a.y * K).lineTo(fx.b.x * K, fx.b.y * K)
          .stroke({ color: fx.color, alpha: k, width: Math.max(0.0001, 0.35 * k) * K, cap: 'round' });
      } else if (fx.kind === 'fist') {
        const s = fistShape(fx, k);
        for (const [a, b] of s.lines) g.moveTo(a.x * K, a.y * K).lineTo(b.x * K, b.y * K);
        g.stroke({ color: 0xffffff, alpha: 0.8 * s.alpha, width: 0.05 * S * K, cap: 'round' });
        g.circle(s.x * K, s.y * K, s.r * K).fill({ color: fx.color, alpha: s.alpha }).stroke({ color: OUTLINE, alpha: s.alpha, width: 0.05 * S * K });
        g.circle((s.x - s.r * 0.3) * K, (s.y + s.r * 0.3) * K, s.r * 0.3 * K).fill({ color: 0xffffff, alpha: 0.45 * s.alpha });
      } else if (fx.kind === 'claw') {
        const c = clawShape(fx, k);
        for (const pts of c.polys) g.poly(pts.flatMap((q) => [q.x * K, q.y * K])).fill({ color: fx.color, alpha: c.alpha }).stroke({ color: 0xffffff, alpha: c.alpha, width: 0.04 * K });
      } else if (fx.kind === 'quake') {
        const pts = quakePath(fx, k).flatMap((q) => [q.x * K, q.y * K]);
        const a = Math.min(1, k * 2);
        g.poly(pts).fill({ color: fx.color, alpha: a }).stroke({ color: OUTLINE, alpha: a, width: 0.05 * S * K });
      } else if (fx.kind === 'text') {
        seen.add(fx);
        this.callout(fx, k);
      } else if (fx.kind === 'num' && showNumber(fx)) {
        seen.add(fx);
        this.number(fx, k);
      }
    }
    for (const [fx, obj] of this.live) {
      if (seen.has(fx)) continue;
      obj.parent?.removeChild(obj);
      this.retire(() => obj.destroy({ children: true }));
      this.live.delete(fx);
    }
    this.drawShields(world.players);
  }

  // Big pop-up callout: punches in, holds, floats up and fades (render.js drawEffects 'text').
  callout(fx, k) {
    let c = this.live.get(fx);
    if (!c) {
      const PIXI = this.PIXI;
      c = new PIXI.Container();
      const style = { fontFamily: FONT, fontSize: FS, padding: 20 };
      const wb = (0.42 / 1.7) * FS, wr = (0.08 / 1.7) * FS;
      const base = new PIXI.Text({ text: fx.text, style: { ...style, fill: '#ffffff', stroke: { color: OUTLINE, width: wb, join: 'round' } } });
      const rim = new PIXI.Text({ text: fx.text, style: { ...style, fill: 'rgba(0,0,0,0)', stroke: { color: fx.color, width: wr, join: 'round' } } });
      middlePivot(PIXI, base, wb, 20);
      middlePivot(PIXI, rim, wr, 20);
      c.addChild(base, rim);
      this.texts.addChild(c);
      this.live.set(fx, c);
    }
    const t = 1 - k;
    const pop = t < 0.15 ? 0.4 + (t / 0.15) * 0.9 : t < 0.25 ? 1.3 - ((t - 0.15) / 0.1) * 0.3 : 1;
    const u = (1.7 / FS) * pop;
    c.position.set(fx.x, fx.y + t * 1.2);
    c.scale.set(u, -u);
    c.rotation = -Math.sin(t * 20) * 0.04; // (rotation after the y flip in render.js)
    c.alpha = Math.min(1, k * 3);
  }

  number(fx, k) {
    let n = this.live.get(fx);
    if (!n) {
      const base = fx.big ? 0.95 : 0.7;
      const sw = (0.16 / base) * FS;
      n = new this.PIXI.Text({
        text: fx.text,
        style: { fontFamily: FONT, fontSize: FS, padding: 12, fill: fx.fill ?? (fx.big ? '#ffe23c' : '#ffffff'), stroke: { color: OUTLINE, width: sw, join: 'round' } },
      });
      middlePivot(this.PIXI, n, sw, 12);
      this.numbers.addChild(n);
      this.live.set(fx, n);
    }
    const size = (fx.big ? 0.95 : 0.7) * (1 + (1 - k) * 0.15);
    n.position.set(fx.x, fx.y + (1 - k) * 1.2);
    n.scale.set(size / FS, -size / FS);
    n.alpha = Math.min(1, k * 2);
  }

  // Energy-shield charge: a ring closing around the fighter, glowing in their colour.
  drawShields(players) {
    const g = this.shields.clear();
    const gg = this.shieldGlow.clear();
    for (const p of players) {
      if (!p.alive || !(p.shieldCharge > 0)) continue;
      const c = p.center, q = p.shieldCharge;
      const r = CONTROL.shieldRadius * S * (1.25 - 0.25 * q) * K;
      const a0 = Math.PI / 2, a1 = a0 + Math.PI * 2 * q;
      for (const gr of [gg, g]) {
        gr.moveTo(c.x * K + Math.cos(a0) * r, c.y * K + Math.sin(a0) * r);
        gr.arc(c.x * K, c.y * K, r, a0, a1).stroke({ color: p.color, alpha: 0.35 + 0.5 * q, width: 0.08 * S * K });
      }
    }
  }

  destroy() {
    this.live.clear();
    if (!this.container.destroyed) this.container.destroy({ children: true });
  }
}
