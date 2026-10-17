// PixiJS particle core, shared by the game scenes (engine sparks, ready twinkles, weapon preview
// bursts) and the UI overlay (src/ui/uiParticles.js).
//
// Particles are drawn with ParticleContainers (one draw call per layer) from a small procedural
// atlas of white shapes that the per-particle tint colours. Every scene uses two layers:
//   soft: normal blending (smoke, solid spark cores, confetti), so effects stay readable on bright
//         maps;
//   glow: additive (halos, hot streaks, twinkles).
// The game renders with Canvas 2D, so for game scenes the layers are rendered on one offscreen
// WebGL canvas and blitted into the 2D canvas where the old particles were drawn, keeping the
// draw order: soft with source-over, glow with 'lighter' so it really adds light to the scene.
// Pixi loads lazily; until it is ready, particleBatch() returns null and callers draw the old 2D
// particles.

let pixiMod = null;
let loading = null;
export function loadPixi() {
  if (!loading && typeof document !== 'undefined') {
    loading = import('pixi.js').then((m) => (pixiMod = m)).catch((err) => {
      console.warn('[particles] PixiJS unavailable, keeping the 2D particles', err);
      return null;
    });
  }
  return loading ?? Promise.resolve(null);
}

// ---- Atlas ---------------------------------------------------------------------------------------

// Frame rectangles in the 512x256 atlas, and each shape's nominal size in pixels (the extent that a
// world size maps onto; soft falloff may reach past it).
export const F = {
  GLOW: { x: 0, y: 0, w: 128, h: 128, nw: 128, nh: 128 },       // radial falloff to 0 at the edge
  DOT: { x: 128, y: 0, w: 128, h: 128, nw: 112, nh: 112 },      // solid disc
  STAR: { x: 256, y: 0, w: 128, h: 128, nw: 120, nh: 120 },     // 4-point star (the old spark star)
  TWINKLE: { x: 384, y: 0, w: 128, h: 128, nw: 124, nh: 124 },  // thin cross flare with a hot centre
  SMOKE: { x: 0, y: 128, w: 128, h: 128, nw: 120, nh: 120 },    // soft lumpy puff
  SMOKE2: { x: 128, y: 128, w: 128, h: 128, nw: 120, nh: 120 },
  STREAK: { x: 256, y: 128, w: 128, h: 32, nw: 120, nh: 20 },   // tapered streak, head at the right
  STREAK_SOFT: { x: 256, y: 168, w: 128, h: 48, nw: 120, nh: 24 },
  CONFETTI: { x: 384, y: 128, w: 64, h: 40, nw: 60, nh: 36 },
  SHARD: { x: 448, y: 128, w: 64, h: 64, nw: 56, nh: 56 },      // small diamond
};

function drawAtlas() {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff';
  const radial = (cx, cy, r, stops) => {
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    for (const [o, a] of stops) gr.addColorStop(o, `rgba(255,255,255,${a})`);
    g.fillStyle = gr;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  };
  // GLOW
  radial(64, 64, 63, [[0, 1], [0.18, 0.7], [0.45, 0.22], [0.75, 0.05], [1, 0]]);
  // DOT
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(192, 64, 56, 0, Math.PI * 2); g.fill();
  // STAR: 4 points, inner radius 0.35 (same outline as the 2D spark star)
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 21 : 60;
    g.lineTo(320 + Math.cos(a) * r, 64 + Math.sin(a) * r);
  }
  g.closePath(); g.fill();
  // TWINKLE: long thin diamonds crossed, plus a hot centre
  radial(448, 64, 30, [[0, 1], [0.4, 0.5], [1, 0]]);
  g.fillStyle = '#fff';
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    g.beginPath();
    g.moveTo(448 - dx * 62, 64 - dy * 62); g.lineTo(448 + dy * 5, 64 + dx * 5);
    g.lineTo(448 + dx * 62, 64 + dy * 62); g.lineTo(448 - dy * 5, 64 - dx * 5);
    g.closePath(); g.fill();
  }
  // SMOKE / SMOKE2: overlapping soft blobs
  const puff = (cx, cy, blobs) => {
    for (const [ox, oy, r, a] of blobs) radial(cx + ox, cy + oy, r, [[0, a], [0.55, a * 0.6], [1, 0]]);
  };
  puff(64, 192, [[0, 0, 58, 0.75], [-18, -12, 34, 0.6], [16, -16, 30, 0.55], [12, 16, 32, 0.5], [-14, 18, 26, 0.45]]);
  puff(192, 192, [[0, 0, 58, 0.7], [20, -6, 36, 0.6], [-16, 10, 34, 0.55], [-4, -22, 26, 0.5], [10, 22, 24, 0.45]]);
  // STREAK: tapered from a point at the left to a round head at the right, fading in toward the head
  {
    const y = 144, x0 = 260, x1 = 380, hw = 10;
    const gr = g.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.65, 'rgba(255,255,255,0.85)');
    gr.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x1 - hw, y - hw);
    g.arc(x1 - hw, y, hw, -Math.PI / 2, Math.PI / 2);
    g.lineTo(x0, y);
    g.fill();
  }
  // STREAK_SOFT: elliptical radial falloff (zero at every edge) near the head, faded toward the tail
  {
    const x0 = 258, y0 = 168, w = 124, h = 48;
    const tmp = document.createElement('canvas');
    tmp.width = w; tmp.height = h;
    const t = tmp.getContext('2d');
    const sx = 2.6;
    t.setTransform(sx, 0, 0, 1, 0, 0);
    const gr = t.createRadialGradient(72 / sx, h / 2, 0, 72 / sx, h / 2, 23);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.65, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    t.fillStyle = gr; t.fillRect(0, 0, w / sx, h);
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'destination-in';
    const hh = t.createLinearGradient(0, 0, w, 0);
    hh.addColorStop(0, 'rgba(255,255,255,0)'); hh.addColorStop(0.55, 'rgba(255,255,255,1)'); hh.addColorStop(1, 'rgba(255,255,255,1)');
    t.fillStyle = hh; t.fillRect(0, 0, w, h);
    g.drawImage(tmp, x0, y0);
  }
  // CONFETTI: rounded paper strip
  g.fillStyle = '#fff';
  g.beginPath(); g.roundRect(386, 130, 60, 36, 6); g.fill();
  // SHARD: diamond
  g.beginPath(); g.moveTo(480, 132); g.lineTo(504, 160); g.lineTo(480, 188); g.lineTo(456, 160); g.closePath(); g.fill();
  return cv;
}

export function makeAtlas(PIXI) {
  const { Texture, Rectangle } = PIXI;
  const base = Texture.from(drawAtlas());
  base.source.scaleMode = 'linear';
  const frames = {};
  for (const [k, f] of Object.entries(F)) {
    frames[k] = { tex: new Texture({ source: base.source, frame: new Rectangle(f.x, f.y, f.w, f.h) }), nw: f.nw, nh: f.nh };
  }
  return { base, frames };
}

// ---- Colours -------------------------------------------------------------------------------------

const rgbCache = new Map();
// CSS colour → [r, g, b] in 0..255 (cached; any format Pixi's Color understands).
export function rgbOf(color) {
  if (Array.isArray(color)) return color;
  let v = rgbCache.get(color);
  if (v) return v;
  if (typeof color === 'string' && color[0] === '#' && (color.length === 7 || color.length === 4)) {
    const h = color.length === 4 ? color.slice(1).split('').map((x) => x + x).join('') : color.slice(1);
    const n = parseInt(h, 16);
    if (!Number.isNaN(n)) v = [n >> 16, (n >> 8) & 255, n & 255];
  }
  if (!v && pixiMod) {
    try { const [r, g, b] = new pixiMod.Color(color).toArray(); v = [r * 255, g * 255, b * 255]; } catch { /* bad colour */ }
  }
  if (!v) return [255, 255, 255]; // not cached: may parse once Pixi has loaded
  if (rgbCache.size > 512) rgbCache.clear();
  rgbCache.set(color, v);
  return v;
}
// Mix toward white (k > 0) or black (k < 0).
export function mixRGB(rgb, k) {
  if (k >= 0) return [rgb[0] + (255 - rgb[0]) * k, rgb[1] + (255 - rgb[1]) * k, rgb[2] + (255 - rgb[2]) * k];
  return [rgb[0] * (1 + k), rgb[1] * (1 + k), rgb[2] * (1 + k)];
}

// ---- Sprite layer: a pooled ParticleContainer ----------------------------------------------------

export class SpriteLayer {
  constructor(PIXI, atlas, blendMode) {
    this.atlas = atlas;
    this.PIXI = PIXI;
    this.pc = new PIXI.ParticleContainer({
      texture: atlas.base,
      blendMode,
      boundsArea: new PIXI.Rectangle(-1e6, -1e6, 2e6, 2e6),
      dynamicProperties: { vertex: true, position: true, rotation: true, uvs: true, color: true },
    });
    this.pool = [];
    this.n = 0;
  }
  begin() { this.n = 0; }
  // Draw frame `f` (key of F) centred on (x, y) at w × h in the layer's units, rotated, tinted with
  // an [r, g, b] (0..255) and alpha. ax, ay: anchor in the frame (0.5 = centre).
  put(f, x, y, w, h, rot, rgb, alpha, ax = 0.5, ay = 0.5) {
    if (alpha <= 0.004) return;
    const fr = this.atlas.frames[f];
    let p = this.pool[this.n];
    if (!p) p = this.pool[this.n] = new this.PIXI.Particle({ texture: fr.tex });
    this.n++;
    p.texture = fr.tex;
    p.x = x; p.y = y;
    p.scaleX = w / fr.nw; p.scaleY = h / fr.nh;
    p.anchorX = ax; p.anchorY = ay;
    p.rotation = rot;
    // Particle.color is BGR with alpha in the top byte (what the tint / alpha setters write).
    p.color = ((rgb[2] & 255) << 16 | (rgb[1] & 255) << 8 | (rgb[0] & 255)) + (((alpha > 1 ? 1 : alpha) * 255 | 0) << 24);
  }
  end() {
    const kids = this.pc.particleChildren;
    for (let i = 0; i < this.n; i++) kids[i] = this.pool[i];
    kids.length = this.n;
  }
}

// ---- Blit renderer for 2D-canvas scenes ----------------------------------------------------------

let core = null; // { PIXI, renderer, soft, glow, softRoot, glowRoot, m }
let coreStarting = false;
let coreGen = 0;

function startCore() {
  if (coreStarting) return;
  coreStarting = true;
  const gen = coreGen;
  loadPixi().then(async (PIXI) => {
    if (!PIXI) return;
    const renderer = await PIXI.autoDetectRenderer({
      preference: 'webgl', width: 64, height: 64, resolution: 1,
      backgroundAlpha: 0, antialias: false, preserveDrawingBuffer: true,
    });
    if (gen !== coreGen) { renderer.destroy({ removeView: true, releaseGlobalResources: false }); return; } // released while starting
    const atlas = makeAtlas(PIXI);
    const soft = new SpriteLayer(PIXI, atlas, 'normal');
    const glow = new SpriteLayer(PIXI, atlas, 'add');
    const softRoot = new PIXI.Container();
    const glowRoot = new PIXI.Container();
    softRoot.addChild(soft.pc);
    glowRoot.addChild(glow.pc);
    core = { PIXI, renderer, soft, glow, softRoot, glowRoot, m: new PIXI.Matrix() };
  }).catch((err) => console.warn('[particles] WebGL particle renderer failed, keeping the 2D particles', err));
}

// True once Pixi particles can be drawn (starts loading on first call).
// start: begin loading the renderer if it isn't running (false: only report).
export function particlesReady(start = true) {
  if (!core && start) startCore();
  return !!core;
}

// Free this renderer (the PixiJS game renderer draws its particles itself); it starts again the next
// time the Canvas 2D path needs it.
export function releaseParticles() {
  coreGen++;
  coreStarting = false;
  if (!core) return;
  const c = core;
  core = null;
  try { c.renderer.destroy({ removeView: true, releaseGlobalResources: false }); } catch { /* already gone */ }
}

// Start a batch for a 2D context: add sprites in the context's current (local) coordinates with
// batch.soft.put(...) / batch.glow.put(...), then batch.flush() blits them into the context.
// Returns null until Pixi is ready.
export function particleBatch(ctx) {
  if (!particlesReady()) return null;
  core.soft.begin();
  core.glow.begin();
  return {
    soft: core.soft,
    glow: core.glow,
    flush: () => flush(ctx),
  };
}

function flush(ctx) {
  const { renderer, soft, glow, softRoot, glowRoot, m } = core;
  soft.end();
  glow.end();
  if (!soft.n && !glow.n) return;
  const cv = ctx.canvas;
  // Render at up to 1.5 px per CSS pixel: soft glows don't need the full retina resolution.
  const dpr = cv.clientWidth ? cv.width / cv.clientWidth : 1;
  const k = Math.min(1, 1.5 / dpr);
  const w = Math.max(1, Math.ceil(cv.width * k)), h = Math.max(1, Math.ceil(cv.height * k));
  if (renderer.width !== w || renderer.height !== h) renderer.resize(w, h, 1);
  const t = ctx.getTransform();
  m.set(t.a * k, t.b * k, t.c * k, t.d * k, t.e * k, t.f * k);
  softRoot.setFromMatrix(m);
  glowRoot.setFromMatrix(m);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  ctx.imageSmoothingEnabled = true;
  if (soft.n) {
    renderer.render(softRoot);
    ctx.drawImage(renderer.canvas, 0, 0, w, h, 0, 0, cv.width, cv.height);
  }
  if (glow.n) {
    renderer.render(glowRoot);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(renderer.canvas, 0, 0, w, h, 0, 0, cv.width, cv.height);
  }
  ctx.restore();
}
