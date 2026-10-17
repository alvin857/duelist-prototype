// Drawing helpers shared by the weapon art modules (weaponArt.js, weaponArtHD.js).
export const O = '#141826';
export const STEEL = '#eef2f6';
export const STEEL2 = '#b9c4cf';
export const WOOD = '#7a4524';
export const WOOD2 = '#a0663a';
export const DARK = '#2a2e38';
export const GOLD = '#f2b632';

// Colour helpers for shading: parse #rgb / #rrggbb / rgb() / rgba(); k > 0 lightens, k < 0 darkens.
export function parseColor(c) {
  if (typeof c !== 'string') return null;
  if (c[0] === '#') {
    const h = c.length === 4 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1, 7);
    const n = parseInt(h, 16);
    return Number.isNaN(n) ? null : [n >> 16, (n >> 8) & 255, n & 255, 1];
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const v = m[1].split(',').map(Number);
  return [v[0], v[1], v[2], v[3] ?? 1];
}
export function shade(rgb, k) {
  const f = (v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgba(${f(rgb[0])},${f(rgb[1])},${f(rgb[2])},${rgb[3]})`;
}

// Every part is drawn through shape(): a solid fill gets cylinder-style shading across the
// part (lit from the upper left), a dark outline, and an inner bevel highlight. bounds = [x0, x1]
// of the part in local units, used to place the shading.
export function shape(ctx, build, fill, line = 0.045, bounds = [-0.3, 0.3]) {
  ctx.beginPath();
  build();
  ctx.closePath();
  const rgb = parseColor(fill);
  if (fill) {
    if (rgb && rgb[3] > 0.85) {
      const [x0, x1] = bounds;
      const g = ctx.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, shade(rgb, 0.4));
      g.addColorStop(0.3, shade(rgb, 0.12));
      g.addColorStop(0.62, shade(rgb, 0));
      g.addColorStop(1, shade(rgb, -0.32));
      ctx.fillStyle = g;
    } else ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.lineWidth = line;
  ctx.strokeStyle = O;
  ctx.stroke();
  if (rgb && rgb[3] > 0.85) {
    // Bevel: a soft light edge just inside the outline on the lit side.
    ctx.save();
    ctx.clip();
    const blur = ctx.shadowBlur;
    ctx.shadowBlur = 0;
    ctx.translate(0.035, -0.03);
    ctx.beginPath();
    build();
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = line * 1.3;
    ctx.stroke();
    ctx.shadowBlur = blur;
    ctx.restore();
  }
}
export const rect = (c, x0, y0, x1, y1, f) => shape(c, () => c.rect(x0, y0, x1 - x0, y1 - y0), f, 0.045, [Math.min(x0, x1), Math.max(x0, x1)]);
export const circle = (c, x, y, r, f) => shape(c, () => c.arc(x, y, r, 0, Math.PI * 2), f, 0.045, [x - r, x + r]);
export const ellipse = (c, x, y, rx, ry, f, a = 0) => shape(c, () => c.ellipse(x, y, rx, ry, a, 0, Math.PI * 2), f, 0.045, [x - rx, x + rx]);
export const poly = (c, pts, f) => {
  const xs = pts.map((q) => q[0]);
  return shape(c, () => pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))), f, 0.045, [Math.min(...xs), Math.max(...xs)]);
};
export const line = (c, pts, color, w) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.strokeStyle = color; c.lineWidth = w; c.stroke();
};
export const glow = (c, color, blur = 14) => { c.shadowColor = color; c.shadowBlur = blur; };
export const noGlow = (c) => { c.shadowBlur = 0; };
export const lighten = (hex, k = 0.45) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.round(v + (255 - v) * k);
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
};
export const grip = (c, team, y1 = -0.3, w = 0.065) => rect(c, -w, 0.04, w, y1, team);

