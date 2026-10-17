import { drawWeaponArt } from '../../game/weaponArt.js';

// Weapon art as PixiJS textures. The art is the existing Canvas 2D drawer (weaponArt.js), drawn in
// the weapon's local frame (grip at the origin, weapon toward −y), baked once per look
// (art, team colour, ready colour, tint) and resolution tier, cropped to what it draws.
// Looks that animate (rainbow glows, flickers, the 3D football…) are detected by drawing at two
// times; those get a per-weapon canvas that is redrawn every frame instead (WeaponCanvas).

const PROBE = 16; // px per local unit for bounds / animation probes
const PX0 = -3, PX1 = 3, PY0 = -6.5, PY1 = 2.5; // probed local area
// Resolution tiers (px per local unit), so zooming doesn't bake a new texture every frame.
const TIERS = [24, 36, 54, 81, 122, 182, 273];
// Art whose drawing depends on the on-screen rotation: always redrawn with the rotation applied,
// never rotated as an image. (The football used to be; it is now a shader mesh, fighters.js.)
export const ROTATION_DEPENDENT = new Set();

export const tierFor = (px) => TIERS.find((t) => t >= px) ?? TIERS[TIERS.length - 1];

export class WeaponTextures {
  constructor(PIXI, retire = (fn) => fn()) {
    this.PIXI = PIXI;
    this.retire = retire;
    this.bounds = new Map(); // art -> local bounds
    this.animated = new Map(); // look -> bool
    this.cache = new Map(); // look|res -> { texture, ax, ay, used }
    this.frame = 0;
    this.probeCanvas = document.createElement('canvas');
    this.probeCanvas.width = Math.ceil((PX1 - PX0) * PROBE);
    this.probeCanvas.height = Math.ceil((PY1 - PY0) * PROBE);
    this.probeCtx = this.probeCanvas.getContext('2d', { willReadFrequently: true });
  }

  shot(art, team, ready, tint, t) {
    const g = this.probeCtx, cv = this.probeCanvas;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    g.setTransform(PROBE, 0, 0, -PROBE, -PX0 * PROBE, PY1 * PROBE);
    g.lineCap = 'round'; g.lineJoin = 'round';
    drawWeaponArt(g, art, team, ready, t, tint);
    g.setTransform(1, 0, 0, 1, 0, 0);
    return g.getImageData(0, 0, cv.width, cv.height).data;
  }

  // Probe one look: its drawn bounds (merged per art) and whether it animates.
  probe(art, team, ready, tint) {
    const look = `${art}|${team}|${ready}|${tint}`;
    if (this.animated.has(look)) return look;
    const a = this.shot(art, team, ready, tint, 0.3), b = this.shot(art, team, ready, tint, 1.9);
    const W = this.probeCanvas.width, H = this.probeCanvas.height;
    let minX = W, minY = H, maxX = -1, maxY = -1, differs = false;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (a[i + 3] || b[i + 3]) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
        if (!differs && (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3])) differs = true;
      }
    }
    if (maxX < 0) { minX = minY = 0; maxX = maxY = 1; }
    const pad = 3 / PROBE;
    const bb = { x0: PX0 + minX / PROBE - pad, x1: PX0 + (maxX + 1) / PROBE + pad, y1: PY1 - minY / PROBE + pad, y0: PY1 - (maxY + 1) / PROBE - pad };
    const old = this.bounds.get(art);
    this.bounds.set(art, old ? { x0: Math.min(old.x0, bb.x0), x1: Math.max(old.x1, bb.x1), y0: Math.min(old.y0, bb.y0), y1: Math.max(old.y1, bb.y1) } : bb);
    this.animated.set(look, differs || ROTATION_DEPENDENT.has(art));
    return look;
  }

  isAnimated(art, team, ready, tint) {
    return this.animated.get(this.probe(art, team, ready, tint));
  }

  // Static texture for a look at a resolution tier: { texture, ax, ay } (anchor at the grip).
  get(art, team, ready, tint, res) {
    const look = this.probe(art, team, ready, tint);
    const key = `${look}|${res}`;
    let e = this.cache.get(key);
    if (!e) {
      const bb = this.bounds.get(art);
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil((bb.x1 - bb.x0) * res));
      cv.height = Math.max(1, Math.ceil((bb.y1 - bb.y0) * res));
      const g = cv.getContext('2d');
      g.setTransform(res, 0, 0, -res, -bb.x0 * res, bb.y1 * res);
      g.lineCap = 'round'; g.lineJoin = 'round';
      drawWeaponArt(g, art, team, ready, 0.6, tint);
      const source = new this.PIXI.CanvasSource({ resource: cv, autoGenerateMipmaps: true, scaleMode: 'linear' });
      e = { texture: new this.PIXI.Texture({ source }), ax: (-bb.x0 * res) / cv.width, ay: (bb.y1 * res) / cv.height };
      this.cache.set(key, e);
    }
    e.used = this.frame;
    return e;
  }

  // Once per frame: drop textures nobody has used for a while (weapons swapped, colours changed).
  tick() {
    this.frame++;
    if (this.frame % 120) return;
    for (const [key, e] of this.cache) {
      if (this.frame - e.used > 600) { this.retire(() => e.texture.destroy(true)); this.cache.delete(key); }
    }
  }

  destroy() {
    for (const e of this.cache.values()) e.texture.destroy(true);
    this.cache.clear();
  }
}

// A weapon whose art animates: its own canvas, redrawn every frame. Normally in the weapon's
// local frame (the sprite carries position, rotation and size); rotation-dependent art is drawn
// already rotated and scaled into a square around the grip instead.
export class WeaponCanvas {
  constructor(PIXI) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = 1;
    this.source = new PIXI.CanvasSource({ resource: this.canvas, scaleMode: 'linear' });
    this.texture = new PIXI.Texture({ source: this.source });
  }

  // Local frame: returns the anchor. bb: local bounds, res: px per local unit.
  drawLocal(bb, res, art, team, ready, t, tint) {
    const w = Math.max(1, Math.ceil((bb.x1 - bb.x0) * res)), h = Math.max(1, Math.ceil((bb.y1 - bb.y0) * res));
    const cv = this.canvas;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; this.source.resize(w, h, 1); }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.setTransform(res, 0, 0, -res, -bb.x0 * res, bb.y1 * res);
    g.lineCap = 'round'; g.lineJoin = 'round';
    drawWeaponArt(g, art, team, ready, t, tint);
    this.source.update();
    return { ax: (-bb.x0 * res) / w, ay: (bb.y1 * res) / h };
  }

  // Rotated: angle and scale applied while drawing; the sprite is axis aligned, centred on the
  // grip, `res` px per world unit.
  drawRotated(bb, res, angle, sw, sl, art, team, ready, t, tint) {
    const reach = Math.max(Math.hypot(bb.x0 * sw, bb.y0 * sl), Math.hypot(bb.x1 * sw, bb.y1 * sl), Math.hypot(bb.x0 * sw, bb.y1 * sl), Math.hypot(bb.x1 * sw, bb.y0 * sl));
    const size = Math.max(2, Math.ceil(reach * 2 * res));
    const cv = this.canvas;
    if (cv.width !== size || cv.height !== size) { cv.width = cv.height = size; this.source.resize(size, size, 1); }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    g.setTransform(res, 0, 0, -res, size / 2, size / 2);
    g.rotate(angle);
    g.scale(sw, sl);
    g.lineCap = 'round'; g.lineJoin = 'round';
    drawWeaponArt(g, art, team, ready, t, tint);
    this.source.update();
  }

  destroy() { this.texture.destroy(true); }
}
