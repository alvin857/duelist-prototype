import { CHAR_SCALE as S, RIG, WEAPON_SCALE } from '../../game/constants.js';
import { VEIL_ALPHA, drunkBubbles, fireTongues, flailChain, instinctEyes } from '../../game/render.js';
import { ROTATION_DEPENDENT, WeaponCanvas, WeaponTextures, tierFor } from './weaponTextures.js';
import { drawCape, drawCharm, drawGloves, drawHat, drawLooksTrail, wearsAnything } from '../../game/cosmetics/draw.js';
import { VectorLayer } from './vector.js';

// Native fighters: each stickman is PixiJS graphics and sprites that follow its (interpolated)
// physics bodies every frame, drawn exactly like render.js drawStickman / drawTrail /
// drawStatus / drawFireball:
//   trail      fading ribbon behind the weapon tip on fast swings (all fighters, under everyone)
//   glow       outline silhouette in the glow colour, blurred: invulnerable (white), flying
//              (orange), or the red danger pulse below 30 % health
//   body       outline pass (limbs + head), then the colour pass
//   weapons    sprites with the weapon art (weaponTextures.js) on each weapon body, a soft yellow
//              glow while dashing / spinning, and the specular glint sweeping down the main weapon
//   status     stun stars, bind ring, slow arc
//   chain      the Flail's chain from the handle to its spiked head
//   ball       the Fireball form (replaces the body while active)
//   cosmetics  (v19) cape behind the body, hat on it, gloves over the weapon grip, trail particles
//              under everyone: the Canvas 2D art of cosmetics/draw.js through vector layers
// All positions are world units straight from the bodies (the parent container carries the
// camera); nothing here touches physics.

const LIMBS = ['armR', 'handR', 'thighR', 'shinR', 'torsoUpper', 'torsoLower', 'thighL', 'shinL', 'armL', 'handL'];
const OUTLINE = 0x141826;
const DEAD = '#8c8f99';
// Graphics are built in world units × K and shown at 1/K: PixiJS picks how finely to tessellate
// circles, arcs and line joints from their size in local units, and heads are only ~0.4 world units
// across. (12 is smooth at any zoom; much more only makes triangles nobody can see.)
const K = 12;
// BlurFilter strength matching a canvas shadowBlur (measured: best fit 0.35 × shadowBlur, both in
// device pixels).
const BLUR = 0.35;
const fine = (PIXI) => { const g = new PIXI.Graphics(); g.scale.set(1 / K); return g; };

// Shared gradients (in each shape's local box, so one of each serves every fighter).
let GRADS = null;
function gradients(PIXI) {
  GRADS ??= {
    glint: new PIXI.FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local',
      colorStops: [{ offset: 0, color: 'rgba(255,255,255,0)' }, { offset: 0.5, color: 'rgba(255,255,255,0.55)' }, { offset: 1, color: 'rgba(255,255,255,0)' }],
    }),
    ball: new PIXI.FillGradient({
      type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0.025, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.5, textureSpace: 'local',
      colorStops: [{ offset: 0, color: '#ffffff' }, { offset: 0.3, color: '#fff3a0' }, { offset: 0.65, color: '#ffb02e' }, { offset: 1, color: '#ff5a1f' }],
    }),
  };
  return GRADS;
}

export class FighterLayer {
  constructor(PIXI, retire = (fn) => fn()) {
    this.PIXI = PIXI;
    this.retire = retire;
    this.container = new PIXI.Container({ label: 'fighters' });
    this.trailGfx = fine(PIXI);
    this.looksTrail = new VectorLayer(PIXI, { label: 'looks-trail' });
    this.container.addChild(this.trailGfx, this.looksTrail.container);
    this.textures = new WeaponTextures(PIXI, retire);
    this.views = new Map(); // fighter (stable view object) -> FighterView
    this.trails = new WeakMap();
  }

  sync(world, time, pxPerUnit) {
    this.textures.tick();
    const seen = new Set();
    this.trailGfx.clear();
    const fighters = world.fighters ?? world.players; // players and their clones
    for (const p of fighters) this.trail(p);
    const vt = looksPass(this.looksTrail, pxPerUnit);
    for (const p of fighters) if (p.looks?.trail) drawLooksTrail(vt, p, time);
    this.looksTrail.end();
    for (const p of fighters) {
      let v = this.views.get(p);
      if (!v) { v = new FighterView(this.PIXI, this.textures); this.views.set(p, v); this.container.addChild(v.root); }
      seen.add(p);
      v.sync(p, time, pxPerUnit);
    }
    for (const [p, v] of this.views) if (!seen.has(p)) { v.destroy(this.retire); this.views.delete(p); }
  }

  // Swing trail, as render.js drawTrail (render-side history per fighter).
  trail(p) {
    let tr = this.trails.get(p);
    if (!tr) { tr = []; this.trails.set(p, tr); }
    if (!p.alive || p.weaponIsHidden || !p.weaponBodies?.length) { tr.length = 0; return; }
    const tip = p.weaponTip;
    const mid = p.weaponBodies[0].body.getWorldPoint({ x: 0, y: -0.9 * (p.artScale?.l ?? 1) });
    tr.push({ tip: { x: tip.x, y: tip.y }, mid: { x: mid.x, y: mid.y } });
    if (tr.length > 7) tr.shift();
    if (tr.length < 3) return;
    const a = tr[0].tip, b = tr[tr.length - 1].tip;
    const speed = Math.hypot(b.x - a.x, b.y - a.y) / tr.length;
    if (speed < 0.12) return;
    const color = p.readyColor ?? (p.has?.('dash') || p.has?.('spin') ? '#fff3a0' : p.color);
    const g = this.trailGfx;
    const pts = [];
    for (const q of tr) pts.push(q.tip.x * K, q.tip.y * K);
    for (let i = tr.length - 1; i >= 0; i--) pts.push(tr[i].mid.x * K, tr[i].mid.y * K);
    g.poly(pts).fill({ color, alpha: Math.min(0.55, speed * 1.2) });
    const last = tr.slice(-4);
    g.moveTo(last[0].tip.x * K, last[0].tip.y * K);
    for (const q of last.slice(1)) g.lineTo(q.tip.x * K, q.tip.y * K);
    g.stroke({ color: 0xffffff, width: 0.06 * K, alpha: Math.min(0.9, speed * 2), cap: 'round', join: 'round' });
  }

  destroy() {
    const now = (fn) => fn();
    for (const v of this.views.values()) v.destroy(now);
    this.views.clear();
    this.textures.destroy();
    this.looksTrail.destroy();
    if (!this.container.destroyed) this.container.destroy({ children: true });
  }
}

class FighterView {
  constructor(PIXI, textures) {
    this.PIXI = PIXI;
    this.textures = textures;
    this.root = new PIXI.Container();
    this.inner = new PIXI.Container(); // drawScale around the centre
    this.glow = fine(PIXI);
    this.glowBlur = new PIXI.BlurFilter({ strength: 8, quality: 3 });
    this.glow.filters = [this.glowBlur];
    this.body = fine(PIXI);
    this.weapons = new PIXI.Container();
    this.chain = fine(PIXI);
    this.status = fine(PIXI);
    this.ball = fine(PIXI);
    this.ballGlow = fine(PIXI);
    this.ballGlow.filters = [new PIXI.BlurFilter({ strength: BLUR * 30, quality: 3 })];
    this.inner.addChild(this.glow, this.body, this.chain, this.weapons);
    this.looks = null; // { cape, hat, charm, gloves } vector layers, made for the first cosmetic worn
    this.root.addChild(this.ballGlow, this.ball, this.inner, this.status);
    this.slots = [];
  }

  sync(p, time, pxPerUnit) {
    const ballMode = p.alive && p.has('ball');
    this.inner.visible = !ballMode;
    this.ball.visible = this.ballGlow.visible = ballMode;
    if (ballMode) { this.drawBall(p, time); this.status.clear(); return; }

    const c = p.center;
    const k = p.drawScale;
    this.inner.alpha = p.alive && p.has('veil') ? VEIL_ALPHA : 1; // v36 Moonlit Hunt
    this.inner.position.set(c.x, c.y);
    this.inner.pivot.set(c.x, c.y);
    this.inner.scale.set(k);

    const alive = p.alive;
    const color = alive ? p.color : DEAD;
    const t = RIG.thickness * 1.15;
    const head = p.parts.head;
    const hp = head.body.getPosition();
    const ends = LIMBS.map((n) => {
      const { body, def } = p.parts[n];
      return [body.getWorldPoint({ x: 0, y: def.len / 2 }), body.getWorldPoint({ x: 0, y: -def.len / 2 })];
    });
    const limbs = (g, width, col, headR) => {
      for (const [a, b] of ends) g.moveTo(a.x * K, a.y * K).lineTo(b.x * K, b.y * K);
      g.stroke({ color: col, width: width * K, cap: 'round', join: 'round' });
      g.circle(hp.x * K, hp.y * K, headR * K).fill(col);
    };

    // Glow under the outline (shadowBlur on the outline pass in render.js).
    let glowColor = null, blur = 0;
    if (p.has('invuln') || p.has('fly')) { glowColor = p.has('fly') ? '#ff9a2a' : '#ffffff'; blur = 22; }
    else if (alive && p.hp < 0.3) { glowColor = '#ff2a2a'; blur = 10 + 10 * Math.sin(time * 10); }
    this.glow.clear();
    this.glow.visible = !!glowColor && blur > 0.5;
    if (this.glow.visible) {
      limbs(this.glow, t + 0.2 * S, glowColor, head.def.radius + 0.1 * S);
      this.glowBlur.strength = BLUR * blur;
    }

    const g = this.body.clear();
    limbs(g, t + 0.2 * S, OUTLINE, head.def.radius + 0.1 * S);
    limbs(g, t, p.has('freeze') ? '#bfe9ff' : color, head.def.radius);

    this.syncWeapons(p, time, pxPerUnit, color);
    this.syncLooks(p, time, pxPerUnit);
    this.drawStatus(p, time);
  }

  syncWeapons(p, time, pxPerUnit, team) {
    const PIXI = this.PIXI;
    const list = p.weaponIsHidden ? [] : p.weaponBodies;
    // Flail chain (render.js drawChain)
    const ch = this.chain.clear();
    const head = list.find((wb) => wb.art === 'flailHead');
    if (head) {
      const pts = flailChain(p, head);
      pts.forEach((q, i) => (i ? ch.lineTo(q.x * K, q.y * K) : ch.moveTo(q.x * K, q.y * K)));
      ch.stroke({ color: OUTLINE, width: 0.12 * S * K, cap: 'round', join: 'round' });
      for (let i = 0; i < pts.length - 1; i += 2) ch.moveTo(pts[i].x * K, pts[i].y * K).lineTo(pts[i + 1].x * K, pts[i + 1].y * K);
      ch.stroke({ color: '#c8ced8', width: 0.06 * S * K, cap: 'round' });
    }
    while (this.slots.length < list.length) {
      // Silhouette in the glow colour, blurred, under the art (a canvas shadow, as in render.js).
      const glowSprite = new PIXI.Sprite();
      const silhouette = new PIXI.ColorMatrixFilter();
      silhouette.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0xf3 / 255, 0, 0, 0, 0, 0xa0 / 255, 0, 0, 0, 1, 0];
      glowSprite.filters = [silhouette, new PIXI.BlurFilter({ strength: BLUR * 18, quality: 3 })];
      const slot = { sprite: new PIXI.Sprite(), glowSprite, glint: new PIXI.Graphics(), canvas: null };
      slot.glint.blendMode = 'add';
      this.weapons.addChild(slot.glowSprite, slot.sprite, slot.glint);
      this.slots.push(slot);
    }
    this.slots.forEach((slot, i) => {
      const wb = list[i];
      slot.sprite.visible = slot.glowSprite.visible = slot.glint.visible = !!wb;
      if (!wb) return;
      const art = wb.art ?? p.weaponKey;
      const ready = p.alive ? p.readyColor ?? null : null;
      const tint = p.artTint ?? null;
      const sc = wb.loose ? { l: S * WEAPON_SCALE, w: S * WEAPON_SCALE } : p.artScale;
      const pos = wb.body.getPosition(), angle = wb.body.getAngle();
      const res = tierFor(pxPerUnit * Math.max(sc.l, sc.w));
      const T = this.textures;
      const sprite = slot.sprite;
      if (T.isAnimated(art, team, ready, tint)) {
        slot.canvas ??= new WeaponCanvas(PIXI);
        const bb = T.bounds.get(art);
        sprite.texture = slot.canvas.texture;
        if (ROTATION_DEPENDENT.has(art)) {
          const r = pxPerUnit; // px per world unit
          slot.canvas.drawRotated(bb, r, angle, sc.w, sc.l, art, team, ready, time, tint);
          sprite.anchor.set(0.5);
          sprite.position.set(pos.x, pos.y);
          sprite.rotation = 0;
          sprite.scale.set(1 / r, -1 / r);
        } else {
          const { ax, ay } = slot.canvas.drawLocal(bb, res, art, team, ready, time, tint);
          sprite.anchor.set(ax, ay);
          this.place(sprite, pos, angle, sc, res);
        }
      } else {
        const e = T.get(art, team, ready, tint, res);
        sprite.texture = e.texture;
        sprite.anchor.set(e.ax, e.ay);
        this.place(sprite, pos, angle, sc, res);
      }
      // Dash / spin: a soft yellow glow around the weapon (shadowBlur in render.js).
      const glowing = p.has('dash') || p.has('spin');
      slot.glowSprite.visible = glowing;
      if (glowing) {
        slot.glowSprite.texture = sprite.texture;
        slot.glowSprite.anchor.copyFrom(sprite.anchor);
        slot.glowSprite.position.copyFrom(sprite.position);
        slot.glowSprite.rotation = sprite.rotation;
        slot.glowSprite.scale.copyFrom(sprite.scale);
      }
      // Glint sweeping down the main weapon every 3 s (render.js drawStickman / drawGlint).
      const cyc = (time + p.id * 0.83) % 3;
      const phase = p.alive && i === 0 && cyc < 0.35 ? cyc / 0.35 : 0;
      this.drawGlint(slot.glint, phase, pos, angle, sc);
    });
  }

  // Cosmetics (v19): the Canvas 2D art drawn into vector layers placed in the stickman's stack.
  syncLooks(p, time, pxPerUnit) {
    if (!this.looks) {
      if (!wearsAnything(p)) return;
      const L = (label) => new VectorLayer(this.PIXI, { label });
      this.looks = { cape: L('cape'), hat: L('hat'), charm: L('charm'), gloves: L('gloves') };
      this.inner.addChildAt(this.looks.cape.container, 0);
      this.inner.addChildAt(this.looks.hat.container, this.inner.getChildIndex(this.body) + 1);
      this.inner.addChildAt(this.looks.charm.container, this.inner.getChildIndex(this.looks.hat.container) + 1);
      this.inner.addChild(this.looks.gloves.container);
    }
    for (const [slot, draw] of LOOKS) {
      const layer = this.looks[slot];
      draw(looksPass(layer, pxPerUnit), p, time);
      // Art the vector layer can't draw would just be missing, so say so (once per piece).
      if (!layer.end() && !untold.has(p.looks[slot])) { untold.add(p.looks[slot]); console.warn(`[pixi] ${slot} ${p.looks[slot]} can't be drawn: ${layer.bad}`); }
    }
  }

  place(sprite, pos, angle, sc, res) {
    sprite.position.set(pos.x, pos.y);
    sprite.rotation = angle;
    sprite.scale.set(sc.w / res, -sc.l / res);
  }

  drawGlint(g, phase, pos, angle, sc) {
    g.clear();
    g.visible = phase > 0;
    if (!g.visible) return;
    g.position.set(pos.x, pos.y);
    g.rotation = angle;
    g.scale.set(sc.w, sc.l);
    const y = -0.2 - phase * 1.8;
    g.rect(-0.12, y - 0.25, 0.24, 0.5).fill(gradients(this.PIXI).glint);
    const s = Math.sin(phase * Math.PI) * 0.22;
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + phase * 2;
      const r = i % 2 ? s * 0.25 : s;
      pts.push(Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.poly(pts).fill({ color: 0xffffff, alpha: 0.9 });
  }

  drawStatus(p, time) {
    const g = this.status.clear();
    if (!p.alive) return;
    const h = p.headPos;
    if (p.has('instinct')) {
      for (const e of instinctEyes(p, time)) {
        g.circle(e.x * K, e.y * K, e.glow * K).fill({ color: 0xff7814, alpha: 0.35 });
        g.circle(e.x * K, e.y * K, e.core * K).fill(0xffb347);
        g.circle(e.x * K, e.y * K, e.core * 0.45 * K).fill(0xfff3d0);
      }
    }
    if (p.has('stun')) {
      for (let i = 0; i < 3; i++) {
        const a = time * 6 + (i * Math.PI * 2) / 3;
        g.circle((h.x + Math.cos(a) * 0.6 * S) * K, (h.y + (0.6 + Math.sin(a) * 0.15) * S) * K, 0.09 * S * K).fill('#ffe23c');
      }
    }
    if (p.has('bind')) {
      // dashed ellipse (setLineDash in render.js)
      const c = p.center, rx = 0.8 * S, ry = 1.6 * S, dash = 0.15 * S, gap = 0.1 * S;
      const n = 120;
      let acc = 0, on = true, prev = null;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const q = { x: c.x + Math.cos(a) * rx, y: c.y + Math.sin(a) * ry };
        if (prev) {
          acc += Math.hypot(q.x - prev.x, q.y - prev.y);
          if (on) g.lineTo(q.x * K, q.y * K);
          const lim = on ? dash : gap;
          if (acc >= lim) { acc = 0; on = !on; if (on) g.moveTo(q.x * K, q.y * K); }
        } else g.moveTo(q.x * K, q.y * K);
        prev = q;
      }
      g.stroke({ color: '#b06bff', width: 0.06 * S * K, cap: 'butt' });
    }
    if (p.has('drunk')) {
      for (const b of drunkBubbles(p, time)) {
        g.circle(b.x * K, b.y * K, b.r * K).fill({ color: '#b04fd0', alpha: b.a });
        g.circle((b.x - b.r * 0.3) * K, (b.y + b.r * 0.3) * K, b.r * 0.3 * K).fill({ color: 0xffffff, alpha: 0.6 * b.a });
      }
    }
    if (p.has('slow')) {
      const a0 = time * 2;
      g.moveTo((h.x + Math.cos(a0) * 0.75 * S) * K, (h.y + Math.sin(a0) * 0.75 * S) * K);
      g.arc(h.x * K, h.y * K, 0.75 * S * K, a0, a0 + 4).stroke({ color: 'rgba(60,255,106,0.8)', width: 0.05 * S * K });
    }
  }

  // Fireball (render.js drawFireball): flame tongues round a white-hot core, team-colour rim.
  drawBall(p, time) {
    const c = p.center;
    const r = 1.2 * S;
    const tongues = [];
    for (const { a, len } of fireTongues(time)) {
      tongues.push((c.x + Math.cos(a - 0.22) * r * 0.85) * K, (c.y + Math.sin(a - 0.22) * r * 0.85) * K);
      tongues.push((c.x + Math.cos(a) * r * len) * K, (c.y + Math.sin(a) * r * len) * K);
      tongues.push((c.x + Math.cos(a + 0.22) * r * 0.85) * K, (c.y + Math.sin(a + 0.22) * r * 0.85) * K);
    }
    this.ballGlow.clear().poly(tongues).fill({ color: '#ff7a1f', alpha: 0.6 });
    const g = this.ball.clear();
    g.poly(tongues).fill('#ff5a1f');
    g.circle(c.x * K, c.y * K, r * K).fill(gradients(this.PIXI).ball);
    g.circle(c.x * K, c.y * K, r * 0.95 * K).stroke({ color: p.color, width: 0.1 * S * K });
  }

  destroy(retire) {
    if (!this.root.destroyed) this.root.destroy({ children: true });
    if (this.looks) for (const l of Object.values(this.looks)) l.destroy();
    for (const s of this.slots) if (s.canvas) retire(() => s.canvas.destroy());
    for (const s of this.slots) s.football?.destroy();
  }
}

const LOOKS = [['cape', drawCape], ['hat', drawHat], ['charm', drawCharm], ['gloves', drawGloves]];
const untold = new Set(); // pieces already warned about

// Start a cosmetics frame on a vector layer: world units in, device pixels out (so curves are
// tessellated for their size on screen), shown back at world scale.
function looksPass(layer, pxPerUnit) {
  const c = layer.begin(1, 1, 1);
  c.setTransform(pxPerUnit, 0, 0, pxPerUnit, 0, 0);
  layer.container.scale.set(1 / pxPerUnit);
  return c;
}
