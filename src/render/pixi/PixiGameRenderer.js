import { ARENA_SCALE as A } from '../../game/constants.js';
import { fxArt } from '../../game/fxArt.js';
import { beginFrame, drawAmbientFront, drawBack, drawBackDecor, drawMapFront, drawSkyLayer, drawUnder, hasUnder, readySparkles, worldTransform } from '../../game/render.js';
import { loadPixi, releaseParticles } from '../../game/pixiParticles.js';
import { CanvasLayer } from './canvasLayer.js';
import { CutoutLayer } from './cutouts.js';
import { EffectLayer } from './effects.js';
import { EntityLayer } from './entities.js';
import { FighterLayer } from './fighters.js';
import { FlashLayer } from './flashes.js';
import { OverlayLayer } from './overlay.js';
import { ParticleLayer } from './particles.js';
import { PlatformLayer } from './platforms.js';
import { displayPrefs } from '../prefs.js';
import { FighterShadowLayer } from './shadows.js';
import { UNIT, VectorLayer } from './vector.js';

// PixiJS game renderer. Reads the same world view as the Canvas 2D renderer (render.js): the
// engine, the online RemoteWorld, or an interpolated view of either (src/render/interp.js), and
// never writes to physics.
//
// Coordinates: the `world` container carries the camera transform of render.js exactly
// (centre at (w/2, 0.58·h), `scale` px per world unit, y up, shake), so everything inside it is
// placed in Planck world units (meters) straight from body positions; map art authored in
// unscaled map units is placed at ×ARENA_SCALE. Screen-space layers use CSS pixels.
//
// Layer stack (bottom → top):
//   sky        screen-space sky                            native vector art (vector.js: the
//                                                          Canvas 2D art drawn as Graphics), with
//                                                          depth: it eases a little with the
//                                                          camera's zoom and height
//   back       background decor, back ambient              native vector art
//              (both on the back bridge instead if the art needs Canvas 2D)
//   world      camera transform
//     platforms                                            native: soft shadows (high), baked
//                                                          sprites following platformView,
//                                                          animated ones as vector art
//     cutouts                                              native: the market street's crowd
//     fighter shadows                                      native (medium, high)
//   under      zones / barriers behind the fighters        bridge, only when there are any
//   world2     camera transform
//     fighters                                             native: trails, stickmen, weapons
//     entities                                             native: projectiles, summons, ropes,
//                                                          aim guides (art in per-entity canvases)
//   front      entities that draw themselves (lava rocks,  bridge, only when there are any
//              the dragon)
//   front map  map foreground, hazard band, front ambient   native vector art
//   world3     camera transform
//     effects                                              native: rings, blasts, slashes, K.O. text
//     impact flashes                                       native (medium, high)
//     particles                                            native: sparks, smoke, ready twinkles
//     shields, numbers                                     native
//   overlay    screen space                                native: tags, K.O. beams, off-screen
//                                                          bubbles, flashes
// (Effects and particles now draw over the map foreground / hazard / front ambient, which used
// to sit between them; everything else keeps render.js order.)
// Bridge layers keep unported art drawing with its existing Canvas 2D code, in the right place.
// The vector layers fall back to their bridge (for the rest of that arena) if the art ever uses
// something they can't draw natively.
// Settings → Visual effects (src/render/prefs.js) picks the extras: shadows, flashes, sky depth, map
// glows; the particle share and resolution are applied where the particles and frame are drawn.

// Destroy a renderer without releasing PixiJS's global resource pools: the UI stage, the UI
// overlay and other game views share them (destroy(true) would break those still running).
const KEEP_GLOBALS = { removeView: true, releaseGlobalResources: false };

export class PixiGameRenderer {
  // Resolves to a renderer, or rejects if WebGL is unavailable (the caller keeps Canvas 2D).
  static async create(host) {
    const PIXI = await loadPixi();
    if (!PIXI) throw new Error('PixiJS failed to load');
    // Native texts (callouts, numbers, tags) are rasterised in Lilita One: wait for it (briefly).
    await Promise.race([document.fonts?.load("20px 'Lilita One'"), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
    const app = new PIXI.Application();
    await app.init({
      preference: 'webgl', antialias: true, autoStart: false, sharedTicker: false,
      backgroundColor: 0x141826, resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true,
      width: Math.max(1, host.clientWidth), height: Math.max(1, host.clientHeight),
    });
    if (app.renderer.type !== PIXI.RendererType.WEBGL) { app.destroy(KEEP_GLOBALS); throw new Error(`no WebGL (got ${app.renderer.name})`); }
    app.ticker.stop(); // rendered by the game loop, in step with physics
    // The Canvas 2D path's particle renderer isn't needed while this one runs.
    releaseParticles();
    return new PixiGameRenderer(PIXI, app, host);
  }

  constructor(PIXI, app, host) {
    this.PIXI = PIXI;
    this.app = app;
    this.canvas = app.canvas;
    this.canvas.classList.add('game-canvas');
    host.appendChild(this.canvas);
    this.onLost = null;
    // (destroy() loses the context on purpose; only a real loss switches renderers)
    this.canvas.addEventListener('webglcontextlost', (e) => { if (this.destroyed) return; e.preventDefault(); this.lost = true; this.onLost?.(); });

    // GPU resources replaced mid-game (re-baked textures, finished texts) are destroyed only after
    // the next frame has been drawn without them, so no cached bind group still points at them.
    this.retired = [];
    this.retiring = [];
    const retire = (fn) => this.retired.push(fn);

    this.back = new CanvasLayer(PIXI, { maxDpr: 1.5, label: 'back' });
    this.skyVec = new VectorLayer(PIXI, { label: 'sky-vector' });
    this.backVec = new VectorLayer(PIXI, { label: 'back-vector' });
    this.world = new PIXI.Container({ label: 'world' });
    this.platforms = new PlatformLayer(PIXI, retire);
    this.shadows = new FighterShadowLayer(PIXI);
    this.cutouts = new CutoutLayer(PIXI);
    this.world.addChild(this.platforms.container, this.cutouts.container, this.shadows.container);
    this.under = new CanvasLayer(PIXI, { maxDpr: 2, label: 'under' });
    this.world2 = new PIXI.Container({ label: 'world2' });
    this.fighters = new FighterLayer(PIXI, retire);
    this.entities = new EntityLayer(PIXI, retire);
    this.world2.addChild(this.fighters.container, this.entities.container);
    this.front = new CanvasLayer(PIXI, { maxDpr: 2, label: 'front' });
    this.frontVec = new VectorLayer(PIXI, { label: 'front-vector' });
    this.vectorOff = {}; // layer -> reason it is drawn with Canvas 2D (this arena)
    this.arena = null;
    this.stills = {}; // layer -> what it was last drawn for (art that never moves)
    this.world3 = new PIXI.Container({ label: 'world3' });
    this.effects = new EffectLayer(PIXI, retire);
    this.particles = new ParticleLayer(PIXI);
    this.flashes = new FlashLayer(PIXI);
    this.world3.addChild(this.effects.container, this.flashes.container, this.particles.container);
    // shields and numbers draw over the particles
    this.world3.addChild(this.effects.shieldGlow, this.effects.shields, this.effects.numbers);
    this.overlay = new OverlayLayer(PIXI, retire);
    app.stage.addChild(this.back.sprite, this.skyVec.container, this.backVec.container, this.world, this.under.sprite, this.world2, this.front.sprite, this.frontVec.container, this.world3, this.overlay.container);
  }

  // full: the resolution before it is lowered automatically (autoRes.js); glows keep the size they
  // have at that one.
  render(world, w, h, dpr, opts = {}, full = dpr) {
    if (this.lost) return;
    const r = this.app.renderer;
    const res = Math.min(2, dpr);
    if (r.width !== w || r.height !== h || r.resolution !== res) r.resize(w, h, res);

    [this.retiring, this.retired] = [this.retired, this.retiring];
    const f = beginFrame(world, w, h);
    const tier = displayPrefs().tier;
    if (this.arena !== f.map.arena) { this.arena = f.map.arena; this.vectorOff = {}; this.stills = {}; }
    for (const v of [this.skyVec, this.backVec, this.frontVec, this.platforms.vec]) { v.glows = tier.mapGlow; v.glowDpr = full; }
    // The world layers are drawn without the camera, which their container has instead: that way their
    // scenery is the same every frame and can be reused (vector.js).
    const still = { ...f, w: 0, h: 0, sx: 0, sy: 0, cv: { x: 0, y: 0 }, scale: UNIT };
    // sky, then decor + back ambient (native vector art; both on the Canvas 2D bridge if either
    // needs it, keeping their order)
    const native = this.vector('sky', this.skyVec, (v) => drawSkyLayer(v, f, 1), w, h, res, null, f.art?.still && f.cv.x.toFixed(2))
      && this.vector('back', this.backVec, (v) => drawBackDecor(v, still, 1), w, h, res, f, f.art?.still);
    if (native) this.skyDepth(f, tier.skyDepth);
    else {
      this.vectorOff.sky ??= this.vectorOff.back;
      this.vectorOff.back ??= this.vectorOff.sky;
      this.skyVec.container.visible = this.backVec.container.visible = false;
      const b = this.back.begin(w, h, dpr);
      drawBack(b.ctx, f, b.dpr);
    }
    this.back.end(w, h);
    // world: camera transform, native layers in world units
    for (const c of [this.world, this.world2, this.world3]) {
      c.position.set(w / 2 + f.sx, h * 0.58 + f.sy);
      c.scale.set(f.scale, -f.scale);
      c.pivot.set(f.cv.x, f.cv.y);
    }
    this.platforms.sync(f, f.scale * A * res, res, tier.platformShadows);
    this.cutouts.sync(world.cutouts);
    this.shadows.sync(f, tier.fighterShadows);
    // under: zones / barriers behind the fighters (Canvas 2D bridge, skipped when there are none)
    if (hasUnder(world)) {
      const u = this.under.begin(w, h, dpr);
      drawUnder(u.ctx, f, u.dpr);
    }
    this.under.end(w, h);
    // fighters and front entities: native
    this.fighters.sync(world, world.time, f.scale * res);
    const direct = this.entities.sync(world, f.scale * res);
    // front: entities that draw themselves (Canvas 2D bridge, when there are any), then the map
    // foreground, hazard and front ambient (native vector art, or the bridge)
    let fr = null;
    const bridge = () => {
      if (!fr) { fr = this.front.begin(w, h, dpr); worldTransform(fr.ctx, f, fr.dpr); }
      return fr.ctx;
    };
    for (const e of direct) e.draw(bridge(), fxArt);
    const mapFront = (c) => { drawMapFront(c, f); drawAmbientFront(c, f); };
    if (!this.vector('front', this.frontVec, (v) => { worldTransform(v, still, 1); mapFront(v); }, w, h, res, f, f.art?.still)) mapFront(bridge());
    this.front.end(w, h);
    // effects, particles, shields, numbers, overlay: native
    this.effects.sync(world);
    this.flashes.sync(world, tier.impactFlash && !displayPrefs().calm);
    this.particles.sync(world, readySparkles(world));
    this.overlay.sync(f, dpr, opts);

    r.render(this.app.stage);
    for (const fn of this.retiring) fn();
    this.retiring.length = 0;
  }

  // Sky depth: the sky (screen space) zooms in slightly as the camera does and drifts a little
  // with its height, as if it were far behind the stage. Scaled ≥ 1.03 so its edges stay
  // off-screen.
  skyDepth(f, on) {
    const c = this.skyVec.container;
    if (!on) { c.scale.set(1); c.pivot.set(0, 0); c.position.set(0, 0); return; }
    const arena = f.engine.arena;
    if (this.depthArena !== arena) {
      this.depthArena = arena;
      const ps = arena.raw.platforms;
      this.depthY = (ps.reduce((a, p) => a + p.y + p.hh, 0) / ps.length) * A;
    }
    const min = arena.minSpan ?? 20, max = Math.max(min + 1, arena.fullSpan ?? min * 2);
    const zoom = Math.max(0, Math.min(1, (max - f.span) / (max - min))); // 1: zoomed all the way in
    const s = 1.03 + 0.06 * zoom;
    const room = (s - 1) * f.h * 0.5 * 0.9;
    const dy = Math.max(-room, Math.min(room, (f.cv.y - this.depthY) * f.scale * 0.05));
    c.pivot.set(f.w / 2, f.h / 2);
    c.position.set(f.w / 2, f.h / 2 + dy);
    c.scale.set(s);
  }

  // Draw a layer as native vector art. Returns false (layer hidden) if it is on Canvas 2D for this
  // arena, or the art just used something the vector layer can't draw.
  // still: set for art that never moves (art.still); for the sky, where the camera is.
  // f: the frame, for a layer drawn in world units (× UNIT) under the camera.
  vector(name, layer, draw, w, h, res, f = null, still = null) {
    if (!this.vectorOff[name]) {
      const s = f ? f.scale / UNIT : 1;
      if (f) { layer.container.scale.set(s); layer.container.position.set(w / 2 + f.sx - f.cv.x * f.scale, h * 0.58 + f.sy + f.cv.y * f.scale); }
      // Art that says it's still is drawn again only when its size changes, or (the sky) the camera moves.
      if (still) {
        const key = f ? `${res}|${Math.round(Math.log2(s) * 3)}` : `${res}|${w}|${h}|${still}`;
        if (this.stills[name] === key) return true;
        this.stills[name] = key;
      }
      const mid = f ? f.cv.x * UNIT : 0, half = f ? (w / 2 + 8) / s : 0; // (8 px to spare for screen shake)
      const v = layer.begin(w, h, res, s, f && !f.sx && !still ? [mid - half, mid + half] : null);
      try { draw(v); } catch (err) { layer.unsupported(`error: ${err?.message ?? err}`); }
      if (layer.end()) return true;
      this.vectorOff[name] = layer.bad;
      console.info(`[pixi] ${name} map layer drawn with Canvas 2D: ${layer.bad}`);
    }
    layer.container.visible = false;
    return false;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    // Scene first (nothing drawn binds the textures any more), then the textures it used.
    this.canvas.remove();
    this.app.destroy(KEEP_GLOBALS, { children: true });
    for (const fn of [...this.retiring, ...this.retired]) fn();
    for (const layer of [this.platforms, this.cutouts, this.shadows, this.fighters, this.entities, this.effects, this.flashes, this.particles, this.overlay, this.under, this.back, this.front, this.skyVec, this.backVec, this.frontVec]) layer.destroy();
  }
}
