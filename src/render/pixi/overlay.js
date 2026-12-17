import { hatTop } from '../../game/cosmetics/draw.js';
import { hpBarParts } from '../hpBar.js';
import { drawAbilityPanels, drawStickman, emoteState, screenFlashes, tagLabel, worldToScreen } from '../../game/render.js';

// Native screen-space overlay (CSS pixels), drawn like render.js drawScreenOverlay:
//   tags      overhead HP / special / charge bars, name, your bobbing YOU / P1 marker (v31: ALLY
//             over teammates) and emote bubbles
//   koblast   Smash-style K.O. beam shooting in from the nearest screen edge
//   bubbles   off-screen fighters magnified in a bubble at the edge (the fighter itself is the
//             Canvas 2D stickman drawn into a small canvas)
//   panels    the 2D ability panel, only while the stage HUD is off (small canvas strip)
//   flashes   lightning strikes and 'flash' effects over the whole screen

const OUTLINE = 0x141826;
const FONT = "'Lilita One', 'Arial Rounded MT Bold', sans-serif";
let measurer = null;
// Text advance width as canvas measureText gives it (render.js sizes the YOU chip from it).
function textWidth(text, size) {
  measurer ??= document.createElement('canvas').getContext('2d');
  measurer.font = `${size}px ${FONT}`;
  return measurer.measureText(text).width;
}

export class OverlayLayer {
  constructor(PIXI, retire = (fn) => fn()) {
    this.PIXI = PIXI;
    this.retire = retire;
    this.container = new PIXI.Container({ label: 'overlay' });
    this.tagGfx = new PIXI.Graphics();
    this.tagText = new PIXI.Container();
    this.blasts = new PIXI.Container();
    this.bubbleGfx = new PIXI.Graphics();
    this.bubbleArt = new PIXI.Container();
    this.panel = null; // { canvas, source, sprite }
    this.flashGfx = new PIXI.Graphics();
    this.container.addChild(this.tagGfx, this.tagText, this.blasts, this.bubbleGfx, this.bubbleArt, this.flashGfx);
    this.labels = new Map(); // fighter -> { name, label }
    this.bubbles = new Map(); // fighter -> { canvas, source, sprite }
    this.grads = new Map(); // colour -> FillGradient (K.O. beams)
  }

  sync(f, dpr, opts = {}) {
    const { engine } = f;
    this.drawTags(engine, opts);
    this.drawBlasts(engine, f.w, f.h);
    this.drawBubbles(engine, f.w, f.h, dpr);
    this.drawPanels(f, dpr, opts);
    const g = this.flashGfx.clear();
    for (const fl of screenFlashes(f)) g.rect(0, 0, f.w, f.h).fill({ color: fl.color, alpha: fl.alpha });
  }

  text(size, stroke) {
    const t = new this.PIXI.Text({ text: '', style: { fontFamily: FONT, fontSize: size, fill: '#ffffff', stroke: { color: OUTLINE, width: stroke, join: 'round' } } });
    t.anchor.set(0.5, 0);
    // Canvas text is placed by its alphabetic baseline: keep the offset from the texture top to it.
    const m = this.PIXI.CanvasTextMetrics.measureFont(this.PIXI.fontStringFromTextStyle(t.style));
    t.baseline = m.ascent + stroke / 2;
    this.tagText.addChild(t);
    return t;
  }

  // Overhead tags, as render.js drawTag (screen pixels, readable at any zoom).
  drawTags(engine, opts) {
    const g = this.tagGfx.clear();
    const show = opts.tags !== false;
    const names = opts.names ?? true;
    const seen = new Set();
    engine.players.forEach((p, i) => {
      let L = this.labels.get(p);
      if (!L) { L = { name: this.text(13, 4), label: this.text(14, 3), emote: this.text(26, 0) }; this.labels.set(p, L); }
      seen.add(p);
      L.name.visible = L.label.visible = L.emote.visible = false;
      if (!show || !p.alive) return;
      const hd = p.headPos;
      const s = worldToScreen(engine, { x: hd.x, y: hd.y + p.parts.head.def.radius * hatTop(p) * (p.drawScale ?? 1) });
      if (!s) return;
      const w = 58, h = 7;
      const x = Math.round(s.x - w / 2), y = Math.round(s.y - 18);
      const bare = opts.tags === 'emotes'; // just the emote bubble
      if (!bare) {
      const bar = hpBarParts(p, w, h); // v27: drag, flash, shake, chips (src/render/hpBar.js)
      const bx = x + bar.dx, by = y + bar.dy;
      g.rect(bx - 2, by - 2, w + 4, h + 4).fill(bar.low ? { color: 0xff3a3a, alpha: 0.35 + 0.5 * bar.pulse } : OUTLINE);
      if (bar.low) g.rect(bx - 1, by - 1, w + 2, h + 2).fill(OUTLINE);
      for (const r of bar.parts) g.rect(bx + r.x, by + r.y, r.w, r.h).fill({ color: r.color, alpha: r.alpha });
      // special recharge, in the ready ability's colour once ready
      const charge = p.readyColor ? 1 : p.charge ?? 0;
      g.rect(x - 2, y + h + 1, w + 4, 5).fill(OUTLINE);
      g.rect(x, y + h + 2, w * charge, 3).fill(p.readyColor ?? '#a8893a');
      if (p.jumpCharge > 0) g.rect(x, y - 6, w * p.jumpChargeRatio, 3).fill('#ffffff');
      if (p.shieldCharge > 0) g.rect(x, y - 6, w * p.shieldCharge, 3).fill('#7fe8ff');
      }
      let top = y - (p.jumpCharge > 0 || p.shieldCharge > 0 ? 9 : 5);
      const label = bare ? null : tagLabel(i, opts.local, opts.allies);
      // (skip the name when the marker already says it, e.g. "You" / "P1")
      if (!bare && names && p.name && p.name.toUpperCase() !== label) {
        const t = L.name;
        if (t.text !== p.name) t.text = p.name;
        t.style.fill = p.color;
        t.position.set(s.x, top - t.baseline);
        t.visible = true;
        top -= 15;
      }
      if (label) {
        // your marker: a label chip with a pointer, bobbing gently
        const t = L.label;
        if (t.text !== label) t.text = label;
        const bob = Math.sin(engine.time * 5) * 2.5;
        const tw = textWidth(label, 14) + 14;
        const cy = top - 14 + bob;
        g.roundRect(s.x - tw / 2, cy - 11, tw, 18, 6)
          .poly([s.x - 6, cy + 7, s.x, cy + 14, s.x + 6, cy + 7])
          .fill(p.color);
        g.roundRect(s.x - tw / 2, cy - 11, tw, 18, 6).stroke({ color: OUTLINE, width: 2.5 });
        g.moveTo(s.x - 6, cy + 7).lineTo(s.x, cy + 14).lineTo(s.x + 6, cy + 7).stroke({ color: OUTLINE, width: 2.5, join: 'round' });
        g.rect(s.x - 5, cy + 5, 10, 3).fill(p.color); // hide the seam between chip and pointer
        t.position.set(s.x, cy + 3 - t.baseline);
        t.visible = true;
        top -= 30;
      }
      // v31: emote bubble (pops in, floats up a little, fades)
      const em = emoteState(p, engine.time);
      if (em) {
        const t = L.emote;
        if (t.text !== em.icon) { t.text = em.icon; t.style.fontSize = em.icon.length > 2 ? 20 : 26; t.style.fill = em.icon === 'GG' ? '#38f2ff' : '#ffffff'; t.style.stroke = { color: OUTLINE, width: em.icon === 'GG' ? 4 : 0, join: 'round' }; }
        const bw = Math.max(44, t.width + 18) * em.scale, bh = 40 * em.scale;
        const cy = top - 24 - em.rise;
        g.roundRect(s.x - bw / 2, cy - bh / 2, bw, bh, 14 * em.scale).poly([s.x - 7, cy + bh / 2 - 1, s.x, cy + bh / 2 + 9, s.x + 7, cy + bh / 2 - 1])
          .fill({ color: 0xffffff, alpha: em.alpha }).stroke({ color: OUTLINE, width: 3, alpha: em.alpha, join: 'round' });
        t.scale.set(em.scale);
        t.alpha = em.alpha;
        t.position.set(s.x, cy - (t.height) / 2);
        t.visible = true;
      }
    });
    for (const [p, L] of this.labels) {
      if (seen.has(p)) continue;
      for (const t of [L.name, L.label, L.emote]) { t.parent?.removeChild(t); this.retire(() => t.destroy()); }
      this.labels.delete(p);
    }
  }

  gradient(color) {
    let gr = this.grads.get(color);
    if (!gr) {
      gr = new this.PIXI.FillGradient({
        type: 'linear', start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 }, textureSpace: 'local',
        colorStops: [{ offset: 0, color }, { offset: 0.6, color }, { offset: 1, color: 'rgba(0,0,0,0)' }],
      });
      this.grads.set(color, gr);
    }
    return gr;
  }

  // K.O. blast from the screen edge nearest the fall (render.js drawKoBlast).
  drawBlasts(engine, w, h) {
    const list = engine.effects.filter((fx) => fx.kind === 'koblast');
    while (this.blasts.children.length < list.length) this.blasts.addChild(new this.PIXI.Graphics());
    this.blasts.children.forEach((g, i) => {
      g.clear();
      const fx = list[i];
      if (!fx) return;
      const s = worldToScreen(engine, fx);
      if (!s) return;
      let x = Math.max(0, Math.min(w, s.x)), y = Math.max(0, Math.min(h, s.y));
      const edge = Math.min(x, w - x, y, h - y);
      if (edge === x) x = 0; else if (edge === w - x) x = w; else if (edge === y) y = 0; else y = h;
      const t = 1 - fx.life / fx.max;
      const len = Math.max(w, h) * (0.35 + 0.75 * Math.min(1, t * 4));
      const wid = Math.min(w, h) * 0.32 * (1 - t) ** 1.5;
      if (wid < 1) return;
      g.position.set(x, y);
      g.rotation = Math.atan2(h / 2 - y, w / 2 - x);
      g.poly([0, -wid, len, 0, 0, wid]).fill({ fill: this.gradient(fx.color), alpha: 0.9 });
      g.poly([0, -wid * 0.35, len * 0.75, 0, 0, wid * 0.35]).fill({ color: 0xffffff, alpha: 0.9 * 0.9 });
      // spikes fanning out around the beam
      for (let k = 0; k < 7; k++) {
        const a = (k / 6 - 0.5) * 2.2, l = len * (0.3 + ((k * 37) % 5) * 0.08);
        const c = Math.cos(a), sn = Math.sin(a), q = wid * 0.12;
        g.poly([-sn * -q, c * -q, c * l, sn * l, -sn * q, c * q]).fill({ color: fx.color, alpha: 0.9 });
      }
    });
  }

  // Off-screen bubbles (render.js drawOffscreen): pointer and bubble here, the fighter drawn by the
  // Canvas 2D stickman code into a small canvas.
  drawBubbles(engine, w, h, dpr) {
    const g = this.bubbleGfx.clear();
    const seen = new Set();
    const m = 48;
    for (const p of engine.players) {
      if (!p.alive) continue;
      const s = worldToScreen(engine, p.center);
      if (!s || (s.x > -10 && s.x < w + 10 && s.y > -10 && s.y < h + 10)) continue;
      const bx = Math.max(m, Math.min(w - m, s.x)), by = Math.max(m, Math.min(h - m, s.y));
      const dist = Math.hypot(s.x - bx, s.y - by);
      const R = 34 * Math.max(0.55, Math.min(1, 1 - dist / 900));
      const ang = Math.atan2(s.y - by, s.x - bx);
      g.poly([
        bx + Math.cos(ang) * (R + 14), by + Math.sin(ang) * (R + 14),
        bx + Math.cos(ang + 0.45) * (R + 2), by + Math.sin(ang + 0.45) * (R + 2),
        bx + Math.cos(ang - 0.45) * (R + 2), by + Math.sin(ang - 0.45) * (R + 2),
      ]).fill(p.color);
      g.circle(bx, by, R).fill({ color: 0x0a0e1c, alpha: 0.72 }).stroke({ color: p.color, width: 4 });
      // the fighter, magnified inside
      seen.add(p);
      let b = this.bubbles.get(p);
      if (!b) {
        const canvas = document.createElement('canvas');
        const source = new this.PIXI.CanvasSource({ resource: canvas });
        b = { canvas, source, sprite: new this.PIXI.Sprite(new this.PIXI.Texture({ source })) };
        this.bubbleArt.addChild(b.sprite);
        this.bubbles.set(p, b);
      }
      const px = Math.ceil(R * 2 * dpr);
      if (b.canvas.width !== px) { b.canvas.width = b.canvas.height = px; b.source.resize(px, px, 1); }
      const ctx = b.canvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, px, px);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.beginPath(); ctx.arc(R, R, R, 0, Math.PI * 2); ctx.clip();
      const k = R / 2.7;
      ctx.translate(R, R);
      ctx.scale(k, -k);
      const c = p.center;
      ctx.translate(-c.x, -c.y - 0.5);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      drawStickman(ctx, p, engine.time);
      b.source.update();
      b.sprite.position.set(bx - R, by - R);
      b.sprite.width = b.sprite.height = R * 2;
      b.sprite.visible = true;
    }
    for (const [p, b] of this.bubbles) {
      if (seen.has(p)) continue;
      b.sprite.visible = false;
      if (!engine.players.includes(p)) {
        b.sprite.parent?.removeChild(b.sprite);
        this.retire(() => b.sprite.destroy({ texture: true, textureSource: true }));
        this.bubbles.delete(p);
      }
    }
  }

  // The 2D ability panel (only while the stage HUD plates are off): a canvas strip at the panel's row.
  drawPanels(f, dpr, opts) {
    const on = !opts.plates && (opts.local ?? []).some((i) => f.engine.players[i]);
    if (!on) { if (this.panel) this.panel.sprite.visible = false; return; }
    if (!this.panel) {
      const canvas = document.createElement('canvas');
      const source = new this.PIXI.CanvasSource({ resource: canvas });
      this.panel = { canvas, source, sprite: new this.PIXI.Sprite(new this.PIXI.Texture({ source })) };
      this.container.addChildAt(this.panel.sprite, this.container.getChildIndex(this.flashGfx));
    }
    const P = this.panel;
    const H = 80;
    const y0 = (opts.panelTop ? 116 : f.h - 16) - H + 12;
    const pw = Math.ceil(f.w * dpr), ph = Math.ceil(H * dpr);
    if (P.canvas.width !== pw || P.canvas.height !== ph) { P.canvas.width = pw; P.canvas.height = ph; P.source.resize(pw, ph, 1); }
    const ctx = P.canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pw, ph);
    // drawAbilityPanel works in screen pixels: shift it so its row lands in the strip.
    ctx.setTransform(dpr, 0, 0, dpr, 0, -y0 * dpr);
    drawAbilityPanels(ctx, f, opts);
    P.source.update();
    P.sprite.position.set(0, y0);
    P.sprite.width = f.w;
    P.sprite.height = H;
    P.sprite.visible = true;
  }

  destroy() {
    this.labels.clear();
    this.bubbles.clear();
    for (const gr of this.grads.values()) gr.destroy();
    if (!this.container.destroyed) this.container.destroy({ children: true });
  }
}
