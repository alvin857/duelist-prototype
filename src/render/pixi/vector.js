// Native vector layer: a Canvas 2D-compatible drawing context whose paths become PixiJS Graphics
// (GPU geometry) instead of pixels. Art written for Canvas 2D (the map skies, background decor,
// foreground, hazard band and ambient particles in mapArt.js / render.js) draws through it
// unchanged, so the Canvas 2D fallback and the PixiJS renderer share one copy of the art.
//
// Supported: paths (moveTo, lineTo, arc, ellipse, quadratic / bezier curves, rect, closePath),
// fill / stroke / fillRect / strokeRect, save / restore and transforms, globalAlpha, solid colours,
// linear and radial gradients, line width / cap / join, and shadowBlur glows (blurred copies in the
// shadow colour, under the shape). Points are transformed here and emitted in the layer's own
// coordinates (CSS pixels when drawn with an identity / CSS-pixel transform).
// Anything else (clip, text, images, dashes, other composite modes) marks the frame unsupported;
// the caller then draws that layer with Canvas 2D instead (see PixiGameRenderer).

const TAU = Math.PI * 2;
// BlurFilter strength matching a canvas shadowBlur (as in fighters.js).
const BLUR = 0.35;
// Tessellation: max chord error of arcs / curves, in device pixels.
const CHORD = 0.25;
const GRAD_SIZE = 256;
const RADIAL_SIZE = 512; // (big soft halos band at 256)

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
  get key() { return `${this.type}|${this.type === 'radial' ? (this.args[2] / this.args[5]).toFixed(4) : ''}|${this.stops.map((s) => s.join(':')).join(',')}`; }
}

// Gradient textures by colour stops (and inner/outer radius ratio), shared by every use and every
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
      const sorted = [...g.stops].sort((a, b) => a[0] - b[0]);
      const colorStops = sorted.map(([offset, color]) => ({ offset: Math.max(0, Math.min(1, offset)), color }));
      if (!colorStops.length) colorStops.push({ offset: 0, color: 'rgba(0,0,0,0)' });
      const opts = g.type === 'radial'
        ? { type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0.5 * Math.max(0, g.args[2] / g.args[5]), outerRadius: 0.5, colorStops, textureSpace: 'global', textureSize: RADIAL_SIZE }
        : { type: 'linear', start: { x: 0, y: 0 }, end: { x: 1, y: 0 }, colorStops, textureSpace: 'global', textureSize: GRAD_SIZE };
      fill = new PIXI.FillGradient(opts);
      fill.buildGradient();
      if (GRADIENTS.size > 512) GRADIENTS.clear(); // (only if some art made gradients endlessly)
      GRADIENTS.set(key, fill);
    }
    return fill;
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

  // paths (points stored already transformed)
  beginPath() { this.sub = []; }
  cur() { return this.sub[this.sub.length - 1]; }
  pt(x, y) { const m = this.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  moveTo(x, y) { const [px, py] = this.pt(x, y); this.sub.push({ pts: [px, py], closed: false }); }
  lineTo(x, y) {
    const s = this.cur();
    if (!s || s.closed) { this.moveTo(x, y); return; }
    const [px, py] = this.pt(x, y);
    s.pts.push(px, py);
  }
  closePath() {
    const s = this.cur();
    if (!s || s.closed) return;
    s.closed = true;
    this.sub.push({ pts: [s.pts[0], s.pts[1]], closed: false });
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
  rect(x, y, w, h) {
    const p = [...this.pt(x, y), ...this.pt(x + w, y), ...this.pt(x + w, y + h), ...this.pt(x, y + h)];
    this.sub.push({ pts: p, closed: true });
    this.sub.push({ pts: this.pt(x, y), closed: false });
  }
  // Points along a curve in user space: append to the current subpath (a line joins them, as in
  // Canvas 2D) or start one.
  addPoints(user) {
    const m = this.m;
    let s = this.cur();
    if (!s || s.closed) { s = { pts: [], closed: false }; this.sub.push(s); }
    for (let i = 0; i < user.length; i += 2) s.pts.push(m[0] * user[i] + m[2] * user[i + 1] + m[4], m[1] * user[i] + m[3] * user[i + 1] + m[5]);
  }
  segs(rpx, sweep) {
    const r = Math.max(0.01, rpx * this.layer.dpr);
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
    if (Math.abs(sweep) >= TAU && this.cur()?.pts.length >= 2) this.sub.push({ pts: [], closed: false });
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const out = new Array((n + 1) * 2);
    for (let i = 0; i <= n; i++) {
      const a = a0 + (sweep * i) / n;
      const ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
      out[i * 2] = x + ex * cr - ey * sr;
      out[i * 2 + 1] = y + ex * sr + ey * cr;
    }
    this.addPoints(out);
  }
  lastUser() {
    // current point back in user space (curves are sampled in user space)
    const s = this.cur();
    if (!s) return null;
    const px = s.pts[s.pts.length - 2], py = s.pts[s.pts.length - 1];
    const [a, b, c, d, e, f] = this.m;
    const det = a * d - b * c || 1e-12;
    const x = px - e, y = py - f;
    return [(d * x - c * y) / det, (a * y - b * x) / det];
  }
  quadraticCurveTo(cx, cy, x, y) {
    const p0 = this.lastUser() ?? [cx, cy];
    const len = (Math.hypot(cx - p0[0], cy - p0[1]) + Math.hypot(x - cx, y - cy)) * this.k * this.layer.dpr;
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
    const len = (Math.hypot(c1x - p0[0], c1y - p0[1]) + Math.hypot(c2x - c1x, c2y - c1y) + Math.hypot(x - c2x, y - c2y)) * this.k * this.layer.dpr;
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
    this.layer.paint(this, [{ pts: [...this.pt(x, y), ...this.pt(x + w, y), ...this.pt(x + w, y + h), ...this.pt(x, y + h)], closed: true }], true);
  }
  strokeRect(x, y, w, h) {
    this.layer.paint(this, [{ pts: [...this.pt(x, y), ...this.pt(x + w, y), ...this.pt(x + w, y + h), ...this.pt(x, y + h)], closed: true }], false);
  }
  createLinearGradient(x0, y0, x1, y1) { return new Gradient('linear', [x0, y0, x1, y1]); }
  createRadialGradient(x0, y0, r0, x1, y1, r1) {
    // Only concentric radial gradients (all the art uses) are drawn natively.
    if (Math.abs(x0 - x1) > 1e-9 || Math.abs(y0 - y1) > 1e-9) this.layer.unsupported('createRadialGradient (offset centres)');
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

// One drawing surface: a container of Graphics segments rebuilt every frame. Glows go into their
// own blurred segments, placed under the shapes that cast them, keeping the drawing order.
export class VectorLayer {
  constructor(PIXI, { label = 'vector' } = {}) {
    this.PIXI = PIXI;
    this.container = new PIXI.Container({ label });
    this.segments = [];
    this.canvasStub = { width: 0, height: 0 };
    this.ctx = new VectorContext(this);
    this.dpr = 1;
    this.glows = true; // shadowBlur glows (off at the low effects level)
  }

  // Start a frame: like clearing a canvas (transform, alpha and composite reset; the rest of the
  // state carries over, as on a canvas context reused every frame). Returns the context.
  begin(w, h, dpr) {
    this.dpr = dpr;
    this.canvasStub.width = w; this.canvasStub.height = h;
    this.used = 0;
    this.main = null;
    this.glow = null; // the open glow segment and what was drawn after it
    this.after = [];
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
    for (let i = 0; i < this.segments.length; i++) {
      const s = this.segments[i];
      if (i >= this.used) { if (s.g.visible) { s.g.clear(); s.g.visible = false; } }
    }
    this.container.visible = !this.bad;
    return !this.bad;
  }

  unsupported(what) { this.bad ??= what; }

  segment(glow) {
    let s = this.segments[this.used];
    if (!s) {
      s = { g: new this.PIXI.Graphics(), blur: null, glowing: false };
      this.container.addChild(s.g);
      this.segments.push(s);
    }
    s.g.clear();
    s.g.visible = true;
    if (glow) {
      // Glows are soft: blurred at half resolution (a fraction of the cost, same look).
      s.blur ??= new this.PIXI.BlurFilter({ strength: 1, quality: 3, resolution: 0.5 * this.dpr });
      s.blur.strength = BLUR * glow;
      if (!s.glowing) { s.g.filters = [s.blur]; s.glowing = true; }
    } else if (s.glowing) { s.g.filters = null; s.glowing = false; }
    this.used++;
    return s;
  }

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
    let alpha = ga;
    if (src instanceof Gradient) {
      const fill = this.gradientFill(c, src);
      if (!fill) return;
      style = { fill, alpha: ga };
    } else {
      const col = parseColor(this.PIXI, src);
      if (!col) { this.unsupported(`${isFill ? 'fill' : 'stroke'}Style ${typeof src}`); return; }
      alpha = col.alpha * ga;
      if (alpha <= 0) return;
      style = { color: col.color, alpha };
    }
    let width = 0;
    if (!isFill) {
      width = c.lineWidth * c.k;
      if (!(width > 0)) return;
      Object.assign(style, { width, cap: CAPS[c.lineCap] ?? 'butt', join: JOINS[c.lineJoin] ?? 'miter', miterLimit: c.miterLimit });
    }

    // bounds (for glow ordering)
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of paths) for (let i = 0; i < s.pts.length; i += 2) {
      const x = s.pts[i], y = s.pts[i + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const pad = width / 2;
    const box = [x0 - pad, y0 - pad, x1 + pad, y1 + pad];

    // shadowBlur glow: a blurred copy in the shadow colour, under the shape
    const sc = this.glows && c.shadowBlur > 0 ? parseColor(this.PIXI, c.shadowColor) : null;
    if (sc && sc.alpha > 0) {
      const blur = c.shadowBlur;
      const reach = blur * 1.5 / this.dpr;
      const gbox = [box[0] - reach, box[1] - reach, box[2] + reach, box[3] + reach];
      // Reuse the open glow segment if this glow covers nothing drawn since that doesn't glow
      // itself (same look, fewer filter passes: glowing sparks that overlap only swap which glow is
      // on top); otherwise open a new one after what has been drawn.
      let gs = this.glow;
      if (!gs || gs.blurPx !== blur || this.after.length > 256 || this.after.some((b) => !b.glowed && overlaps(b, gbox))) {
        gs = this.segment(blur);
        gs.blurPx = blur;
        this.glow = gs;
        this.after = [];
        this.main = null;
      }
      const gstyle = { color: sc.color, alpha: sc.alpha * style.alpha };
      if (!isFill) Object.assign(gstyle, { width: style.width, cap: style.cap, join: style.join, miterLimit: style.miterLimit });
      emit(gs.g, paths, isFill, gstyle);
    }

    if (!this.main) this.main = this.segment(0);
    emit(this.main.g, paths, isFill, style);
    if (this.glow) { box.glowed = !!(sc && sc.alpha > 0 && c.shadowBlur === this.glow.blurPx); this.after.push(box); }
  }

  // Gradient placement: texture pixels → user space (as the canvas defines the gradient) → layer.
  gradientFill(c, g) {
    let T;
    if (g.type === 'linear') {
      const [x0, y0, x1, y1] = g.args;
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
      if (!len) return null;
      T = [dx / GRAD_SIZE, dy / GRAD_SIZE, -dy / len, dx / len, x0, y0];
    } else {
      const [cx, cy, , , , r1] = g.args;
      if (!(r1 > 0)) return null;
      const s = (2 * r1) / RADIAL_SIZE;
      T = [s, 0, 0, s, cx - r1, cy - r1];
    }
    const C = c.m;
    const fill = gradients.get(this.PIXI, g);
    // FillGradient keeps its (shared) texture; each use gets its own placement matrix.
    fill.transform = new this.PIXI.Matrix(
      C[0] * T[0] + C[2] * T[1], C[1] * T[0] + C[3] * T[1],
      C[0] * T[2] + C[2] * T[3], C[1] * T[2] + C[3] * T[3],
      C[0] * T[4] + C[2] * T[5] + C[4], C[1] * T[4] + C[3] * T[5] + C[5],
    );
    return fill;
  }

  destroy() {
    if (!this.container.destroyed) this.container.destroy({ children: true });
  }
}

const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

function emit(g, paths, isFill, style) {
  for (const s of paths) g.poly(s.pts, isFill || s.closed);
  if (isFill) g.fill(style); else g.stroke(style);
}
