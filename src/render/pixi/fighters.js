import { CHAR_SCALE as S, RIG, WEAPON_SCALE } from '../../game/constants.js';
import { rainbowRGB } from '../../game/pixiFootball.js';
import { FootballMesh } from './football.js';
import { ROTATION_DEPENDENT, WeaponCanvas, WeaponTextures, tierFor } from './weaponTextures.js';

// Native fighters: each stickman is PixiJS graphics and sprites that follow its (interpolated)
// physics bodies every frame, drawn exactly like render.js drawStickman / drawTrail /
// drawStatus / drawEnergyBall:
//   trail      fading ribbon behind the weapon tip on fast swings (all fighters, under everyone)
//   glow       outline silhouette in the glow colour, blurred: invulnerable (white), flying
//              (orange), or the red danger pulse below 30 % health
//   body       outline pass (limbs + head), then the colour pass
//   weapons    sprites with the weapon art (weaponTextures.js) on each weapon body, a soft yellow
//              glow while dashing / spinning, and the specular glint sweeping down the main weapon
//   status     stun stars, bind ring, slow arc
//   ball       the energy-ball form (replaces the body while active)
// All positions are world units straight from the bodies (the parent container carries the
// camera); nothing here touches physics.

const LIMBS = ['armR', 'handR', 'thighR', 'shinR', 'torsoUpper', 'torsoLower', 'thighL', 'shinL', 'armL', 'handL'];
const OUTLINE = 0x141826;
const DEAD = '#8c8f99';
// Graphics are built in world units × K and shown at 1/K: PixiJS picks how finely to tessellate
// circles and arcs from their size in local units, and heads are only ~0.4 world units across.
const K = 64;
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
      type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0.05, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.5, textureSpace: 'local',
      colorStops: [{ offset: 0, color: '#ffffff' }, { offset: 0.35, color: '#d8c8ff' }, { offset: 0.7, color: '#8c5cff' }, { offset: 1, color: 'rgba(90,40,200,0.15)' }],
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
    this.container.addChild(this.trailGfx);
    this.textures = new WeaponTextures(PIXI, retire);
    this.views = new Map(); // fighter (stable view object) -> FighterView
    this.trails = new WeakMap();
  }

  sync(world, time, pxPerUnit) {
    this.textures.tick();
    const seen = new Set();
    this.trailGfx.clear();
    for (const p of world.players) this.trail(p);
    for (const p of world.players) {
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
    this.status = fine(PIXI);
    this.ball = fine(PIXI);
    this.ballGlow = fine(PIXI);
    this.ballGlow.filters = [new PIXI.BlurFilter({ strength: BLUR * 30, quality: 3 })];
    this.inner.addChild(this.glow, this.body, this.weapons);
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
    this.drawStatus(p, time);
  }

  syncWeapons(p, time, pxPerUnit, team) {
    const PIXI = this.PIXI;
    const list = p.weaponIsHidden ? [] : p.weaponBodies;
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
      if (slot.football) slot.football.mesh.visible = false;
      if (!wb) return;
      const art = wb.art ?? p.weaponKey;
      const ready = p.alive ? p.readyColor ?? null : null;
      const tint = p.artTint ?? null;
      const sc = wb.loose ? { l: S * WEAPON_SCALE, w: S * WEAPON_SCALE } : p.artScale;
      const pos = wb.body.getPosition(), angle = wb.body.getAngle();
      const res = tierFor(pxPerUnit * Math.max(sc.l, sc.w));
      const T = this.textures;
      const sprite = slot.sprite;
      if (art === 'football') {
        // The held ball: the shader mesh (weaponArt.football draws it at (0, −0.3), radius 0.32).
        if (!slot.football) { slot.football = new FootballMesh(PIXI); this.weapons.addChildAt(slot.football.mesh, this.weapons.getChildIndex(slot.sprite)); }
        const c = wb.body.getWorldPoint({ x: 0, y: -0.3 * sc.l });
        slot.football.set(c.x, c.y, 0.32 * Math.sqrt(sc.w * sc.l), angle, team, ready ? rainbowRGB(time) : null, pxPerUnit);
        sprite.visible = slot.glowSprite.visible = false;
        const cyc = (time + p.id * 0.83) % 3;
        this.drawGlint(slot.glint, p.alive && i === 0 && cyc < 0.35 ? cyc / 0.35 : 0, pos, angle, sc);
        return;
      }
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
    if (p.has('slow')) {
      const a0 = time * 2;
      g.moveTo((h.x + Math.cos(a0) * 0.75 * S) * K, (h.y + Math.sin(a0) * 0.75 * S) * K);
      g.arc(h.x * K, h.y * K, 0.75 * S * K, a0, a0 + 4).stroke({ color: 'rgba(60,255,106,0.8)', width: 0.05 * S * K });
    }
  }

  drawBall(p, time) {
    const c = p.center;
    const r = 1.25 * S;
    this.ballGlow.clear().circle(c.x * K, c.y * K, r * 1.05 * K).fill({ color: '#a07cff', alpha: 0.5 }); // the canvas shadow of a disc fading to 15 % at its rim
    const g = this.ball.clear();
    g.circle(c.x * K, c.y * K, r * K).fill(gradients(this.PIXI).ball);
    g.circle(c.x * K, c.y * K, r * 0.92 * K).stroke({ color: p.color, width: 0.1 * S * K });
    for (let k = 0; k < 4; k++) {
      const a0 = time * (3 + k) + k * 1.7;
      for (let i = 0; i <= 6; i++) {
        const a = a0 + i * 0.35, rr = r * (0.55 + 0.45 * Math.abs(Math.sin(time * 20 + i * 2.1 + k)));
        const x = (c.x + Math.cos(a) * rr) * K, y = (c.y + Math.sin(a) * rr) * K;
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
    }
    g.stroke({ color: 0xffffff, width: 0.05 * S * K, cap: 'round', join: 'round' });
  }

  destroy(retire) {
    if (!this.root.destroyed) this.root.destroy({ children: true });
    for (const s of this.slots) if (s.canvas) retire(() => s.canvas.destroy());
    for (const s of this.slots) s.football?.destroy();
  }
}
