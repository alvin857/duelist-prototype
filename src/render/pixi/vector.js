// Native vector layer: a Canvas 2D-compatible drawing context whose paths become PixiJS Graphics
// (GPU geometry) instead of pixels. Art written for Canvas 2D (the map skies, background decor,
// foreground, hazard band and ambient particles in mapArt.js / render.js) draws through it
// unchanged, so the Canvas 2D fallback and the PixiJS renderer share one copy of the art.
//
// Supported: paths (moveTo, lineTo, arc, ellipse, quadratic / bezier curves, rect, closePath),
// fill / stroke / fillRect / strokeRect, save / restore and transforms, globalAlpha, solid colours,
// linear and radial gradients, line width / cap / join, and shadowBlur glows (soft shapes in the
// shadow colour, under the shape; see Glows). Points are transformed here and emitted in the layer's own
// coordinates (CSS pixels when drawn with an identity / CSS-pixel transform).
// Anything else (clip, text, images, dashes, other composite modes) marks the frame unsupported;
// the caller then draws that layer with Canvas 2D instead (see PixiGameRenderer).

const TAU = Math.PI * 2;
// Tessellation: max chord error of arcs / curves, in device pixels.
const CHORD = 0.25;
const GRAD_SIZE = 256;
const RADIAL_SIZE = 512; // (big soft halos band at 256)

// Art in world or map units is drawn this much larger, and its container scaled down: PixiJS picks how
// finely to round line joints from their size in the Graphics' own units.
export const UNIT = 16;

const CAPS = { butt: 'butt', round: 'round', square: 'square' };
const JOINS = { miter: 'miter', round: 'round', bevel: 'bevel' };

// ---- colours ------------------------------------------------------------------------------------
const named = new Map();
function parseColor(PIXI, s) {
  if (typeof s !== 'string') return null;
  if (s[0] === '#') {
    if (s.length === 7) return { color: parseInt(s.slice(1), 16), alpha: 1 };
    if (s.length === 4) { const n = parseInt(s.slice(1), 16); return { color: ((n >> 8) * 0x110000) | (((n >> 4) & 15) * 0x1100) | ((n & 15) * 0x11), alpha: 1 }; }
  } else if (s.startsWith('rgb')) {
    const a = s.indexOf('('), b = s.indexOf(')');
    const v = s.slice(a + 1, b).split(',');
    if (v.length >= 3) {
      const c = (i) => Math.max(0, Math.min(255, Math.round(+v[i])));
      return { color: (c(0) << 16) | (c(1) << 8) | c(2), alpha: v.length > 3 ? Math.max(0, Math.min(1, +v[3])) : 1 };
    }
  }
  let r = named.get(s);
  if (!r) {
    try { const c = new PIXI.Color(s); r = { color: c.toNumber(), alpha: c.alpha }; } catch { r = { color: 0, alpha: 1 }; }
    if (named.size > 256) named.clear();
    named.set(s, r);
  }
  return r;
}

// ---- gradients ----------------------------------------------------------------------------------
class Gradient {
  constructor(type, args) { this.type = type; this.args = args; this.stops = []; }
  addColorStop(offset, color) { this.stops.push([offset, color]); }
  // radial: the inner circle, as [x, y, radius] from the outer one's centre, in outer radii
  get inner() { const [x0, y0, r0, x1, y1, r1] = this.args; return [(x0 - x1) / r1, (y0 - y1) / r1, Math.max(0, r0 / r1)]; }
  get key() { return `${this.type}|${this.type === 'radial' ? this.inner.map((v) => v.toFixed(4)) : ''}|${this.stops.map((s) => s.join(':')).join(',')}`; }
}

// Gradient textures by colour stops (and, for radial ones, the inner circle), shared by every use and every
// renderer; the placement is a per-use matrix (texture pixels → layer coordinates). They are
// never destroyed: PixiJS keeps large Graphics' texture bind groups in a global cache that never
// lets go of them (destroying one only triggers a "still bound" warning), and the art uses a small
// fixed set of gradients.
const GRADIENTS = new Map();
const gradients = {
  get(PIXI, g) {
    const key = g.key;
    let fill = GRADIENTS.get(key);
    if (!fill) {
      const [ix, iy, ir] = g.inner ?? [0, 0, 0];
      const sorted = [...g.stops].sort((a, b) => a[0] - b[0]);
      const colorStops = sorted.map(([offset, color]) => ({ offset: Math.max(0, Math.min(1, offset)), color }));
      if (!colorStops.length) colorStops.push({ offset: 0, color: 'rgba(0,0,0,0)' });
      const opts = g.type === 'radial'
        ? { type: 'radial', center: { x: 0.5 + ix / 2, y: 0.5 + iy / 2 }, innerRadius: ir / 2, outerCenter: { x: 0.5, y: 0.5 }, outerRadius: 0.5, colorStops, textureSpace: 'global', textureSize: RADIAL_SIZE }
        : { type: 'linear', start: { x: 0, y: 0 }, end: { x: 1, y: 0 }, colorStops, textureSpace: 'global', textureSize: GRAD_SIZE };
      fill = new PIXI.FillGradient(opts);
      fill.buildGradient();
      if (GRADIENTS.size > 512) GRADIENTS.clear(); // (only if some art made gradients endlessly)
      GRADIENTS.set(key, fill);
    }
    return fill;
  },
  // a circle's glow (see Glows): R is its radius in standard deviations
  glow(PIXI, key, color, R) {
    const hex = (a) => `#${color.toString(16).padStart(6, '0')}${Math.round(a * 255).toString(16).padStart(2, '0')}`;
    return this.get(PIXI, { key, type: 'radial', args: [0, 0, 0, 0, 0, 1], stops: discStops(R).map(([t, a]) => [t, hex(a)]) });
  },
};

// ---- the context --------------------------------------------------------------------------------
const STATE_KEYS = ['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'globalAlpha', 'globalCompositeOperation', 'shadowColor', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY', 'font', 'textAlign', 'textBaseline'];

class VectorContext {
  constructor(layer) {
    this.layer = layer;
    this.canvas = layer.canvasStub;
    this.m = [1, 0, 0, 1, 0, 0];
    this.stack = [];
    this.sub = [];
    this.fillStyle = '#000000';
    this.strokeStyle = '#000000';
    this.lineWidth = 1;
    this.lineCap = 'butt';
    this.lineJoin = 'miter';
    this.miterLimit = 10;
    this.globalAlpha = 1;
    this.globalCompositeOperation = 'source-over';
    this.shadowColor = 'rgba(0,0,0,0)';
    this.shadowBlur = 0;
    this.shadowOffsetX = 0;
    this.shadowOffsetY = 0;
    this.font = '10px sans-serif';
    this.textAlign = 'start';
    this.textBaseline = 'alphabetic';
    this.imageSmoothingEnabled = true;
  }

  // state and transforms
  save() {
    const s = { m: this.m.slice() };
    for (const k of STATE_KEYS) s[k] = this[k];
    this.stack.push(s);
  }
  restore() {
    const s = this.stack.pop();
    if (!s) return;
    this.m = s.m;
    for (const k of STATE_KEYS) this[k] = s[k];
  }
  setTransform(a, b, c, d, e, f) {
    if (typeof a === 'object') ({ a, b, c, d, e, f } = a);
    this.m = [a, b, c, d, e, f];
  }
  resetTransform() { this.m = [1, 0, 0, 1, 0, 0]; }
  getTransform() { const [a, b, c, d, e, f] = this.m; return new DOMMatrix([a, b, c, d, e, f]); }
  transform(a, b, c, d, e, f) {
    const m = this.m;
    this.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]];
  }
  translate(x, y) { const m = this.m; m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; }
  scale(x, y) { const m = this.m; m[0] *= x; m[1] *= x; m[2] *= y; m[3] *= y; }
  rotate(a) { const c = Math.cos(a), s = Math.sin(a); this.transform(c, s, -s, c, 0, 0); }

  // linear size of the current transform (stroke widths, radii, tessellation)
  get k() { const m = this.m; return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])); }

  // paths: points are stored transformed except for the translation, which each subpath keeps as
  // tx, ty (so a shape that only moves stays the same shape; see Reuse)
  beginPath() { this.sub = []; }
  start(pts = [], closed = false) { const s = { pts, closed, tx: this.m[4], ty: this.m[5] }; this.sub.push(s); return s; }
  add(s, x, y) {
    const m = this.m;
    s.pts.push(m[0] * x + m[2] * y + (m[4] - s.tx), m[1] * x + m[3] * y + (m[5] - s.ty));
  }
  cur() { return this.sub[this.sub.length - 1]; }
  pt(x, y) { const m = this.m; return [m[0] * x + m[2] * y, m[1] * x + m[3] * y]; }
  moveTo(x, y) { this.start(this.pt(x, y)); }
  lineTo(x, y) {
    const s = this.cur();
    if (!s || s.closed) { this.moveTo(x, y); return; }
    this.add(s, x, y);
    s.circle = null;
  }
  closePath() {
    const s = this.cur();
    if (!s || s.closed) return;
    s.closed = true;
    this.sub.push({ pts: [s.pts[0], s.pts[1]], closed: false, tx: s.tx, ty: s.ty });
  }
  roundRect(x, y, w, h, r = 0) { // (one radius for every corner)
    const q = Math.max(0, Math.min(Array.isArray(r) ? r[0] : r, Math.abs(w) / 2, Math.abs(h) / 2)), R = Math.PI / 2;
    this.moveTo(x + q, y);
    this.lineTo(x + w - q, y); this.arc(x + w - q, y + q, q, -R, 0);
    this.lineTo(x + w, y + h - q); this.arc(x + w - q, y + h - q, q, 0, R);
    this.lineTo(x + q, y + h); this.arc(x + q, y + h - q, q, R, 2 * R);
    this.lineTo(x, y + q); this.arc(x + q, y + q, q, 2 * R, 3 * R);
    this.closePath();
  }
  box(x, y, w, h) { return [...this.pt(x, y), ...this.pt(x + w, y), ...this.pt(x + w, y + h), ...this.pt(x, y + h)]; }
  rect(x, y, w, h) {
    this.start(this.box(x, y, w, h), true);
    this.start(this.pt(x, y));
  }
  // Points along a curve in user space: append to the current subpath (a line joins them, as in
  // Canvas 2D) or start one.
  addPoints(user) {
    let s = this.cur();
    if (!s || s.closed) s = this.start();
    s.circle = null;
    for (let i = 0; i < user.length; i += 2) this.add(s, user[i], user[i + 1]);
  }
  segs(rpx, sweep) {
    const r = Math.max(0.01, rpx * this.layer.px * this.layer.dpr);
    const full = Math.max(8, Math.ceil(Math.PI * Math.sqrt(r / (2 * CHORD))));
    return Math.max(2, Math.min(512, Math.ceil(full * Math.abs(sweep) / TAU)));
  }
  arc(x, y, r, a0, a1, ccw = false) { this.ellipse(x, y, r, r, 0, a0, a1, ccw); }
  ellipse(x, y, rx, ry, rot, a0, a1, ccw = false) {
    if (rx < 0 || ry < 0) return;
    let sweep;
    if (!ccw) sweep = a1 - a0 >= TAU ? TAU : ((a1 - a0) % TAU + TAU) % TAU;
    else sweep = a0 - a1 >= TAU ? -TAU : -(((a0 - a1) % TAU + TAU) % TAU);
    const n = this.segs(Math.max(rx, ry) * this.k, sweep);
    // A whole circle after other points: its own subpath. (Canvas 2D joins it with a line, which
    // encloses no area; the union is what gets filled. Overlapping subpaths would confuse the
    // triangulation.)
    const whole = Math.abs(sweep) >= TAU;
    if (whole && this.cur()?.pts.length >= 2) this.start();
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const out = new Array((n + 1) * 2);
    for (let i = 0; i <= n; i++) {
      const a = a0 + (sweep * i) / n;
      const ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
      out[i * 2] = x + ex * cr - ey * sr;
      out[i * 2 + 1] = y + ex * sr + ey * cr;
    }
    this.addPoints(out);
    if (whole && rx === ry && this.cur().pts.length === out.length) { // (glows draw circles their own way)
      const s = this.cur(), [cx, cy] = this.pt(x, y);
      s.circle = { x: cx + (this.m[4] - s.tx), y: cy + (this.m[5] - s.ty), r: rx * this.k };
    }
  }
  lastUser() {
    // current point back in user space (curves are sampled in user space)
    const s = this.cur();
    if (!s) return null;
    const px = s.pts[s.pts.length - 2] + s.tx, py = s.pts[s.pts.length - 1] + s.ty;
    const [a, b, c, d, e, f] = this.m;
    const det = a * d - b * c || 1e-12;
    const x = px - e, y = py - f;
    return [(d * x - c * y) / det, (a * y - b * x) / det];
  }
  quadraticCurveTo(cx, cy, x, y) {
    const p0 = this.lastUser() ?? [cx, cy];
    const len = (Math.hypot(cx - p0[0], cy - p0[1]) + Math.hypot(x - cx, y - cy)) * this.k * this.layer.px * this.layer.dpr;
    const n = Math.max(2, Math.min(256, Math.ceil(Math.sqrt(len) * 1.5)));
    const out = [];
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push(u * u * p0[0] + 2 * u * t * cx + t * t * x, u * u * p0[1] + 2 * u * t * cy + t * t * y);
    }
    if (!this.cur()) this.moveTo(p0[0], p0[1]);
    this.addPoints(out);
  }
  bezierCurveTo(c1x, c1y, c2x, c2y, x, y) {
    const p0 = this.lastUser() ?? [c1x, c1y];
    const len = (Math.hypot(c1x - p0[0], c1y - p0[1]) + Math.hypot(c2x - c1x, c2y - c1y) + Math.hypot(x - c2x, y - c2y)) * this.k * this.layer.px * this.layer.dpr;
    const n = Math.max(2, Math.min(256, Math.ceil(Math.sqrt(len) * 1.5)));
    const out = [];
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
      out.push(a * p0[0] + b * c1x + c * c2x + d * x, a * p0[1] + b * c1y + c * c2y + d * y);
    }
    if (!this.cur()) this.moveTo(p0[0], p0[1]);
    this.addPoints(out);
  }

  // painting
  fill() { this.layer.paint(this, this.sub, true); }
  stroke() { this.layer.paint(this, this.sub, false); }
  fillRect(x, y, w, h) {
    if (!w || !h) return;
    this.layer.paint(this, [{ pts: this.box(x, y, w, h), closed: true, tx: this.m[4], ty: this.m[5] }], true);
  }
  strokeRect(x, y, w, h) {
    this.layer.paint(this, [{ pts: this.box(x, y, w, h), closed: true, tx: this.m[4], ty: this.m[5] }], false);
  }
  createLinearGradient(x0, y0, x1, y1) { return new Gradient('linear', [x0, y0, x1, y1]); }
  createRadialGradient(x0, y0, r0, x1, y1, r1) {
    return new Gradient('radial', [x0, y0, r0, x1, y1, r1]);
  }

  // not supported natively: the caller redraws this layer with Canvas 2D
  clip() { this.layer.unsupported('clip'); }
  clearRect() { this.layer.unsupported('clearRect'); }
  fillText() { this.layer.unsupported('fillText'); }
  strokeText() { this.layer.unsupported('strokeText'); }
  measureText(t) { this.layer.unsupported('measureText'); return { width: String(t).length * 6 }; }
  drawImage() { this.layer.unsupported('drawImage'); }
  createPattern() { this.layer.unsupported('createPattern'); return null; }
  getImageData() { this.layer.unsupported('getImageData'); return { data: new Uint8ClampedArray(4) }; }
  putImageData() { this.layer.unsupported('putImageData'); }
  setLineDash(d) { if (d?.length) this.layer.unsupported('setLineDash'); }
  getLineDash() { return []; }
  isPointInPath() { return false; }
}

// ---- Glows (shadowBlur) --------------------------------------------------------------------------
// A canvas shadow is the shape blurred by a Gaussian. Blur filters cost several extra render passes
// each, so the falloff is drawn as geometry instead, right under its shape: a circle's glow is one
// square with a radial gradient; any other shape's is a few outlines, each wider and fainter.
const REACH = 2.4; // how far out a glow is drawn, in standard deviations

// Normal distribution function (Zelen & Severo), good to 1e-5.
function phi(x) {
  const t = 1 / (1 + 0.33267 * Math.abs(x));
  const q = 0.39894228 * Math.exp(-x * x / 2) * t * (0.4361836 + t * (-0.1201676 + t * 0.937298));
  return x >= 0 ? 1 - q : q;
}

// Outlines for a glow: [[width added on each side, alpha], ...], widest first. sd: the blur's
// standard deviation; thick: the shape's thickness (a thin line glows less); n: how many.
export function glowRings(sd, thick, alpha, n) {
  const step = (REACH * sd) / n;
  const at = (i) => { const d = (i + 0.5) * step / sd; return alpha * (phi(d + thick / sd) - phi(d)); };
  const out = [];
  let outer = 0; // opacity the wider ones already add up to
  for (let i = n - 1; i >= 0; i--) {
    const want = at(i);
    out.push([(i + 1) * step, Math.max(0, 1 - (1 - want) / (1 - outer))]);
    outer = want;
  }
  return out;
}

// Brightness of a blurred disc of radius R (in standard deviations), d from its centre.
function discAt(R, d) {
  const N = 24, M = 16;
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const r = ((i + 0.5) / N) * R;
    for (let j = 0; j < M; j++) {
      const a = ((j + 0.5) / M) * Math.PI;
      sum += r * Math.exp(-(r * r + d * d - 2 * r * d * Math.cos(a)) / 2);
    }
  }
  return Math.min(1, (sum * R) / (N * M));
}
const discs = new Map(); // size class -> falloff
function discStops(R) {
  let f = discs.get(R);
  if (!f) {
    f = Array.from({ length: 9 }, (_, i) => [i / 8, i === 8 ? 0 : discAt(R, (i / 8) * (R + REACH))]);
    discs.set(R, f);
  }
  return f;
}

// ---- Reuse ---------------------------------------------------------------------------------------
// Turning paths into triangles is most of the cost of a layer, and most scenery is the same every
// frame. So the shapes of a frame are collected first, and any run of shapes that hasn't changed for
// a few frames keeps its Graphics (and its buffers on the GPU); only the rest is built again.
// Nothing has to be marked as still: a shape is told by its points, before the translation of the
// transform it was drawn with, and its colours. For that to work under a moving camera, the art is
// drawn in its own units and the layer's container carries the camera (PixiGameRenderer).
const STILL = 3;     // frames a shape must stay the same
const MIN_RUN = 60;  // coordinates a run needs to be worth its own Graphics
const KEEP = 90;     // frames an unused run is kept

const f32 = new Float32Array(1), bits = new Int32Array(f32.buffer);
class Hash {
  reset() { this.a = 0x811c9dc5; this.b = 0x9e3779b9; return this; }
  int(v) {
    this.a = Math.imul(this.a ^ v, 0x01000193); this.a ^= this.a >>> 15;
    this.b = Math.imul(this.b + v, 0x85ebca6b); this.b ^= this.b >>> 13;
    return this;
  }
  num(v) { f32[0] = v; return this.int(bits[0]); }
  key(v) { return this.int(v | 0).int(Math.floor(v / 4294967296)); } // another hash's value
  str(s) { for (let i = 0; i < s.length; i++) this.int(s.charCodeAt(i)); return this; }
  get value() { return (this.a >>> 0) * 0x200000 + (this.b >>> 11); } // 53 bits
}
const hash = new Hash();

// Gradient placement: texture pixels → user space (as the canvas defines the gradient) → layer.
function gradientMatrix(C, g) {
  let T;
  if (g.type === 'linear') {
    const [x0, y0, x1, y1] = g.args;
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (!len) return null;
    T = [dx / GRAD_SIZE, dy / GRAD_SIZE, -dy / len, dx / len, x0, y0];
  } else {
    const [, , , cx, cy, r1] = g.args;
    if (!(r1 > 0)) return null;
    const s = (2 * r1) / RADIAL_SIZE;
    T = [s, 0, 0, s, cx - r1, cy - r1];
  }
  return [ // (without the translation of C)
    C[0] * T[0] + C[2] * T[1], C[1] * T[0] + C[3] * T[1],
    C[0] * T[2] + C[2] * T[3], C[1] * T[2] + C[3] * T[3],
    C[0] * T[4] + C[2] * T[5], C[1] * T[4] + C[3] * T[5],
  ];
}

// One drawing surface: runs of shapes, each a Graphics, in drawing order.
export class VectorLayer {
  constructor(PIXI, { label = 'vector' } = {}) {
    this.PIXI = PIXI;
    this.container = new PIXI.Container({ label });
    this.canvasStub = { width: 0, height: 0 };
    this.ctx = new VectorContext(this);
    this.dpr = 1;
    this.px = 1; // screen px (CSS) per unit drawn
    this.glowDpr = 0; // the resolution glow sizes are meant for (0: the one drawn at)
    this.glows = true; // shadowBlur glows (off at the low effects level)
    this.shapes = [];
    this.ages = new Map(); // shape -> frames it has been the same
    this.runs = new Map(); // run -> { g, used }
    this.loose = []; // Graphics for the shapes that change, reused every frame
    this.frame = 0;
  }

  // Start a frame: like clearing a canvas (transform, alpha and composite reset; the rest of the
  // state carries over, as on a canvas context reused every frame). Returns the context.
  // px: how large a unit is shown, if the container is scaled. clip: the visible x range, if known.
  begin(w, h, dpr, px = 1, clip = null) {
    this.clip = clip;
    this.dpr = dpr;
    // (followed loosely, so zooming the camera doesn't rebuild curves and glows every frame)
    if (px === 1 || px > this.px * 1.2 || px < this.px / 1.2) this.px = px;
    this.canvasStub.width = w; this.canvasStub.height = h;
    this.shapes.length = 0;
    this.bad = null;
    const c = this.ctx;
    c.stack.length = 0;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.beginPath();
    return c;
  }

  // Finish the frame. Returns false if something could not be drawn natively.
  end() {
    this.container.visible = !this.bad;
    if (this.bad) return false;
    this.frame++;
    const ages = new Map(), order = [];
    let used = 0, open = null, run = null; // open: the Graphics taking the changing shapes
    const flush = () => {
      if (run && run.size >= MIN_RUN) { order.push(this.kept(run)); open = null; }
      else if (run) for (const s of run.list) loose(s); // (not worth a Graphics of its own)
      run = null;
    };
    const loose = (s) => {
      if (this.outside(s)) return;
      if (!open) {
        open = this.loose[used++] ??= new this.PIXI.Graphics();
        open.clear();
        order.push(open);
      }
      this.build(open, s, s.tx, s.ty);
    };
    for (const s of this.shapes) {
      const age = (this.ages.get(s.key) ?? 0) + 1, form = (this.ages.get(-s.form) ?? 0) + 1;
      ages.set(s.key, age); ages.set(-s.form, form);
      if (age >= STILL) {
        if (run && (run.tx !== s.tx || run.ty !== s.ty)) flush();
        run ??= { tx: s.tx, ty: s.ty, size: 0, list: [] };
        run.list.push(s);
        run.size += s.size;
      } else {
        flush();
        // only its opacity changes
        if (form >= STILL && s.size >= MIN_RUN) { order.push(this.kept({ tx: s.tx, ty: s.ty, list: [s], alpha: s.style.alpha })); open = null; }
        else loose(s);
      }
    }
    flush();
    this.ages = ages;
    // put the Graphics in order (usually they already are)
    const kids = this.container.children;
    for (let i = 0; i < order.length; i++) {
      if (kids[i] !== order[i]) this.container.addChildAt(order[i], Math.min(i, kids.length));
    }
    while (kids.length > order.length) this.container.removeChildAt(kids.length - 1);
    for (const [k, r] of this.runs) if (this.frame - r.used > KEEP) { r.g.destroy(); this.runs.delete(k); }
    return true;
  }

  // Entirely off the screen (clip: the visible x range, in the layer's units)?
  outside({ paths, style, glow, tx }) {
    if (!this.clip) return false;
    const pad = (style.width ?? 0) * 2 + (glow ? (REACH * glow.sd) / this.px : 0);
    const a = this.clip[0] - pad - tx, b = this.clip[1] + pad - tx;
    let left = true, right = true;
    for (const { pts } of paths) for (let i = 0; i < pts.length; i += 2) {
      if (pts[i] >= a) left = false;
      if (pts[i] <= b) right = false;
      if (!left && !right) return false;
    }
    return true;
  }

  // The Graphics of a run that has stopped changing.
  kept(run) {
    hash.reset();
    const fading = run.alpha !== undefined;
    for (const s of run.list) hash.key(fading ? -s.form : s.key);
    let key = hash.value;
    let r = this.runs.get(key);
    while (r?.used === this.frame) r = this.runs.get(++key); // the same run twice in a frame
    if (!r) {
      r = { g: new this.PIXI.Graphics() };
      for (const s of run.list) this.build(r.g, s, 0, 0, fading ? 1 : undefined);
      this.runs.set(key, r);
    }
    r.used = this.frame;
    r.g.position.set(run.tx, run.ty);
    r.g.alpha = run.alpha ?? 1;
    return r.g;
  }

  unsupported(what) { this.bad ??= what; }

  // Paint subpaths with the context's current fill / stroke state.
  paint(c, subs, isFill) {
    if (this.bad) return;
    if (c.globalCompositeOperation !== 'source-over') { this.unsupported(`globalCompositeOperation ${c.globalCompositeOperation}`); return; }
    if (c.shadowOffsetX || c.shadowOffsetY) { this.unsupported('shadowOffset'); return; }
    const paths = subs.filter((s) => s.pts.length >= (isFill ? 6 : 4));
    if (!paths.length) return;
    const ga = Math.max(0, Math.min(1, c.globalAlpha));
    if (ga <= 0) return;
    const src = isFill ? c.fillStyle : c.strokeStyle;
    let style;
    const { tx, ty } = paths[0];
    for (const s of paths) if (s.tx !== tx || s.ty !== ty) { // (moved while the path was being drawn)
      s.pts = s.pts.map((v, i) => v + (i % 2 ? s.ty - ty : s.tx - tx));
      if (s.circle) s.circle = { x: s.circle.x + s.tx - tx, y: s.circle.y + s.ty - ty, r: s.circle.r };
      s.tx = tx; s.ty = ty;
    }
    hash.reset().int(isFill ? 1 : 2);
    if (src instanceof Gradient) {
      const at = gradientMatrix(c.m, src);
      if (!at) return;
      at[4] += c.m[4] - tx; at[5] += c.m[5] - ty;
      style = { gradient: src, at, alpha: ga };
      hash.str(src.key);
      for (const v of at) hash.num(v);
    } else {
      const col = parseColor(this.PIXI, src);
      if (!col) { this.unsupported(`${isFill ? 'fill' : 'stroke'}Style ${typeof src}`); return; }
      const alpha = col.alpha * ga;
      if (alpha <= 0) return;
      style = { color: col.color, alpha };
      hash.int(col.color);
    }
    let width = 0;
    if (!isFill) {
      width = c.lineWidth * c.k;
      if (!(width > 0)) return;
      Object.assign(style, { width, cap: CAPS[c.lineCap] ?? 'butt', join: JOINS[c.lineJoin] ?? 'miter', miterLimit: c.miterLimit });
      hash.num(width).str(style.cap).str(style.join);
    }
    let size = 0;
    for (const { pts, closed } of paths) {
      size += pts.length;
      hash.int(closed ? pts.length : -pts.length);
      for (let i = 0; i < pts.length; i++) hash.num(pts[i]);
    }
    const sc = this.glows && c.shadowBlur > 0 ? parseColor(this.PIXI, c.shadowColor) : null;
    const glow = sc && sc.alpha > 0 ? { color: sc.color, alpha: sc.alpha, sd: c.shadowBlur / 2 / (this.glowDpr || this.dpr) } : null; // (shadowBlur is in device pixels)
    if (glow) { size *= 5; hash.int(glow.color).num(glow.alpha).num(glow.sd / this.px); }
    const form = hash.value; // everything but its opacity
    this.shapes.push({ paths, isFill, style, glow, tx, ty, size, form, key: hash.num(style.alpha).value });
  }

  // Add a shape to a Graphics, moved by ox, oy. alpha: in place of its own.
  build(g, { paths, isFill, style, glow }, ox, oy, alpha = style.alpha) {
    const moved = ox || oy ? paths.map((s) => ({
      closed: s.closed, pts: s.pts.map((v, i) => v + (i % 2 ? oy : ox)),
      circle: s.circle && { x: s.circle.x + ox, y: s.circle.y + oy, r: s.circle.r },
    })) : paths;
    if (glow) this.glow(g, moved, isFill, style, glow, alpha);
    const { gradient, at, ...rest } = style;
    rest.alpha = alpha;
    if (gradient) {
      // FillGradient keeps its (shared) texture; each use gets its own placement matrix.
      rest.fill = gradients.get(this.PIXI, gradient);
      rest.fill.transform = new this.PIXI.Matrix(at[0], at[1], at[2], at[3], at[4] + ox, at[5] + oy);
    }
    emit(g, moved, isFill, rest);
  }

  glow(g, paths, isFill, style, sc, opacity) {
    const sd = sc.sd / this.px;
    const alpha = sc.alpha * opacity;
    if (isFill && paths.every((s) => s.circle)) {
      for (const { circle: { x, y, r } } of paths) {
        // Sizes in steps of 15%, so a screen of sparks shares a few gradients.
        const R = 1.15 ** Math.round(Math.log(Math.max(0.05, r / sd)) / Math.log(1.15));
        const half = r + REACH * sd;
        const key = `glow|${sc.color}|${R.toFixed(3)}`;
        const fill = gradients.glow(this.PIXI, key, sc.color, R);
        const k = (2 * half) / RADIAL_SIZE;
        fill.transform = new this.PIXI.Matrix(k, 0, 0, k, x - half, y - half);
        g.rect(x - half, y - half, half * 2, half * 2).fill({ fill, alpha });
      }
      return;
    }
    let thick = style.width;
    if (isFill) { // area over half the outline: the width of a thin strip
      let area = 0, len = 0;
      for (const { pts } of paths) for (let i = 0, n = pts.length; i < n; i += 2) {
        const x = pts[i], y = pts[i + 1], X = pts[(i + 2) % n], Y = pts[(i + 3) % n];
        area += (x * Y - X * y) / 2; len += Math.hypot(X - x, Y - y);
      }
      thick = (2 * Math.abs(area)) / (len || 1);
    }
    const n = Math.max(3, Math.min(6, Math.ceil((REACH * sc.sd * this.dpr) / 3)));
    for (const [d, a] of glowRings(sd, thick, alpha, n)) {
      if (a < 0.004) continue;
      for (const s of paths) g.poly(s.pts, isFill || s.closed);
      g.stroke({ color: sc.color, alpha: a, width: d * 2 + (isFill ? 0 : style.width), cap: 'square', join: isFill ? 'round' : 'bevel' }); // (round joints on long faint lines only cost time)
    }
  }

  destroy() {
    if (this.container.destroyed) return;
    this.container.destroy({ children: true });
    for (const g of [...this.loose, ...[...this.runs.values()].map((r) => r.g)]) if (!g.destroyed) g.destroy();
  }
}


function emit(g, paths, isFill, style) {
  for (const s of paths) g.poly(s.pts, isFill || s.closed);
  if (isFill) g.fill(style); else g.stroke(style);
}
