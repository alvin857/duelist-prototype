import { ARENA_SCALE as A } from '../../game/constants.js';
import { drawPlatformArt } from '../../game/render.js';
import { UNIT, VectorLayer } from './vector.js';

// Native platform layer: one sprite per platform in world units, following the live platform
// state every frame (moving platforms from their kinematic bodies via platformView, crumbling
// shake / fall / fade). The art itself is the existing Canvas 2D drawer for the arena theme,
// baked once into a texture (cropped to what it actually draws). Platforms whose art animates
// (glowing rock, thrusters, icicles…) are detected at bake time and drawn as native vector art
// every frame instead (vector.js), over the baked ones; if their art needs something the vector
// layer can't draw (the conveyor belts' clip), they are redrawn into their texture each frame.

const PROBE = 8; // px per map unit for the bounds / animation probe
const MARGIN = 6; // map units probed around each platform
const MAX_TEX = 4096;
// Soft drop shadow (Settings → Visual effects, high): offset in world units, opacity, blur (filter px).
const SHADOW = { x: 0.3, y: -0.7, alpha: 0.3, blur: 10 };

export class PlatformLayer {
  constructor(PIXI, retire = (fn) => fn()) {
    this.PIXI = PIXI;
    this.retire = retire;
    this.container = new PIXI.Container({ label: 'platforms' });
    this.sprites = new PIXI.Container({ label: 'baked' });
    this.vec = new VectorLayer(PIXI, { label: 'animated' });
    // each platform's silhouette, blurred, under all of them
    this.shadows = new PIXI.Container({ label: 'shadows' });
    this.shadows.alpha = SHADOW.alpha;
    this.shadows.filters = [new PIXI.BlurFilter({ strength: SHADOW.blur, quality: 3 })];
    this.container.addChild(this.shadows, this.sprites, this.vec.container);
    this.items = [];
    this.arena = null;
  }

  // f: the frame from render.js beginFrame (theme art, map state). pxPerUnit: screen device pixels
  // per map unit, so textures are baked at about the resolution they are shown at.
  // res: the renderer resolution (device px per CSS px). shadows: soft drop shadows on.
  sync(f, pxPerUnit, res = 1, shadows = false) {
    const raw = f.map.arena;
    if (this.arena !== raw) this.build(f, pxPerUnit);
    const vector = this.vector(f, pxPerUnit, res);
    this.shadows.visible = shadows;
    f.map.platformView.forEach((pv, i) => {
      const it = this.items[i];
      if (!it) return;
      // Re-bake sharper if the camera zooms in well past the baked resolution.
      if (!it.dynamic && pxPerUnit > it.res * 1.5 && it.res < it.maxRes) this.bake(it, f, pxPerUnit);
      const gone = pv.state === 2 && pv.fall > 4; // dropped out of sight
      it.sprite.visible = !gone && !(it.dynamic && vector);
      it.shadow.visible = !gone && shadows;
      if (gone) return;
      if (it.sprite.visible && it.dynamic) this.paint(it, f, f.map.time);
      let dx = pv.x - it.p.x, dy = pv.y - it.p.y;
      if (pv.state === 1 && it.sprite.visible) { dx += (Math.random() - 0.5) * 0.12 * (0.3 + pv.shake); dy += (Math.random() - 0.5) * 0.05; }
      const alpha = pv.state === 2 ? Math.max(0, 1 - pv.fall / 4) : 1;
      const x = (it.bx0 + dx) * A, y = (it.by1 + dy) * A;
      it.sprite.alpha = alpha;
      it.sprite.position.set(x, y);
      if (shadows) {
        // (animated platforms drawn as vector art keep their first baked shape for the shadow)
        it.shadow.texture = it.sprite.texture;
        it.shadow.scale.copyFrom(it.sprite.scale);
        it.shadow.position.set(x + SHADOW.x, y + SHADOW.y);
        it.shadow.alpha = alpha;
      }
    });
  }

  // Animated platforms as vector art, drawn like render.js drawPlatforms (moved, shaken, fading).
  // Returns false if they are drawn into their textures instead.
  vector(f, pxPerUnit, res) {
    const vec = this.vec;
    if (this.vectorOff || !this.items.some((it) => it.dynamic)) { vec.container.visible = false; return false; }
    const css = pxPerUnit / res; // CSS px per map unit
    const c = vec.begin(0, 0, res, css / UNIT);
    c.setTransform(UNIT, 0, 0, UNIT, 0, 0);
    c.lineCap = 'round'; c.lineJoin = 'round';
    try {
      f.map.platformView.forEach((p, i) => {
        if (!this.items[i]?.dynamic || (p.state === 2 && p.fall > 4)) return;
        c.save();
        if (p.state === 2) c.globalAlpha = Math.max(0, 1 - p.fall / 4);
        if (p.state === 1) c.translate((Math.random() - 0.5) * 0.12 * (0.3 + p.shake), (Math.random() - 0.5) * 0.05);
        drawPlatformArt(c, p, f);
        c.restore();
      });
    } catch (err) { vec.unsupported(`error: ${err?.message ?? err}`); }
    if (!vec.end()) {
      this.vectorOff = vec.bad;
      console.info(`[pixi] animated platforms drawn into textures: ${vec.bad}`);
      vec.container.visible = false;
      return false;
    }
    // map units × UNIT → world units
    vec.container.scale.set(A / UNIT);
    return true;
  }

  build(f, pxPerUnit) {
    this.clear();
    this.arena = f.map.arena;
    this.vectorOff = null;
    this.items = f.map.arena.platforms.map((p) => {
      const it = { p, sprite: new this.PIXI.Sprite(), shadow: new this.PIXI.Sprite({ tint: 0x000000 }), canvas: document.createElement('canvas'), res: 0, maxRes: 0 };
      this.probe(it, f);
      this.sprites.addChild(it.sprite);
      this.shadows.addChild(it.shadow);
      this.bake(it, f, pxPerUnit);
      return it;
    });
  }

  // Find the drawn extent (map units) and whether the art changes over time.
  probe(it, f) {
    const { p } = it;
    const x0 = p.x - p.hw - MARGIN, y1 = p.y + p.hh + MARGIN;
    const wu = (p.hw + MARGIN) * 2, hu = (p.hh + MARGIN) * 2;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(wu * PROBE); cv.height = Math.ceil(hu * PROBE);
    const g = cv.getContext('2d', { willReadFrequently: true });
    const shot = (time) => {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      g.setTransform(PROBE, 0, 0, -PROBE, -x0 * PROBE, y1 * PROBE);
      g.lineCap = 'round'; g.lineJoin = 'round';
      drawPlatformArt(g, p, { ...f, map: { ...f.map, time, roundTime: time } });
      return g.getImageData(0, 0, cv.width, cv.height).data;
    };
    const a = shot(3.1), b = shot(4.47);
    let minX = cv.width, minY = cv.height, maxX = -1, maxY = -1, differs = false;
    for (let y = 0; y < cv.height; y++) {
      for (let x = 0; x < cv.width; x++) {
        const i = (y * cv.width + x) * 4;
        if (a[i + 3] || b[i + 3]) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
        if (!differs && (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3])) differs = true;
      }
    }
    if (maxX < 0) { minX = minY = 0; maxX = maxY = 1; }
    const pad = 2 / PROBE;
    it.bx0 = x0 + minX / PROBE - pad;
    it.bx1 = x0 + (maxX + 1) / PROBE + pad;
    it.by1 = y1 - minY / PROBE + pad;
    it.by0 = y1 - (maxY + 1) / PROBE - pad;
    it.dynamic = differs;
    it.maxRes = Math.max(4, Math.floor(MAX_TEX / Math.max(it.bx1 - it.bx0, it.by1 - it.by0)));
  }

  bake(it, f, pxPerUnit) {
    // Dynamic art is redrawn every frame, so keep its texture a bit smaller.
    it.res = Math.max(4, Math.min(it.maxRes, Math.ceil(pxPerUnit * (it.dynamic ? 1 : 1.25))));
    const cv = it.canvas;
    cv.width = Math.ceil((it.bx1 - it.bx0) * it.res);
    cv.height = Math.ceil((it.by1 - it.by0) * it.res);
    this.paint(it, f, f.map.time, false);
    const old = it.sprite.texture;
    const source = new this.PIXI.CanvasSource({ resource: cv, autoGenerateMipmaps: !it.dynamic, scaleMode: 'linear' });
    it.sprite.texture = new this.PIXI.Texture({ source });
    if (old && old !== this.PIXI.Texture.EMPTY) this.retire(() => old.destroy(true));
    // Texture pixels → world units (meters), flipped so the y-down texture stands upright in the
    // y-up world container.
    it.sprite.scale.set(A / it.res, -A / it.res);
  }

  paint(it, f, time, upload = true) {
    const cv = it.canvas;
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    g.setTransform(it.res, 0, 0, -it.res, -it.bx0 * it.res, it.by1 * it.res);
    g.lineCap = 'round'; g.lineJoin = 'round';
    drawPlatformArt(g, it.p, { ...f, map: { ...f.map, time } });
    if (upload) it.sprite.texture.source.update();
  }

  clear() {
    for (const it of this.items) {
      const tex = it.sprite.texture;
      if (!it.sprite.destroyed) it.sprite.destroy();
      if (!it.shadow.destroyed) it.shadow.destroy();
      this.retire(() => tex?.destroy(true));
    }
    this.items = [];
    this.arena = null;
  }

  destroy() {
    this.retire = (fn) => fn();
    this.clear();
    this.vec.destroy();
    if (!this.container.destroyed) this.container.destroy({ children: true });
  }
}
