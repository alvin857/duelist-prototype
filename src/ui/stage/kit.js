import { rgbOf } from '../../game/pixiParticles.js';

// Shared look for the PixiJS UI stage: the duelist palette (ink outlines, white rims, the blue
// menu, Lilita One lettering) pushed toward a platform-fighter presentation (skewed panels, light
// rays, halftone dots, hot damage numbers).

export const INK = 0x141826;
export const NAVY = 0x16295a;
export const FONT = "'Lilita One', 'Arial Rounded MT Bold', sans-serif";
export const SKEW = -0.2; // text / panel slant (radians-ish skew, as Pixi skew.x)

export const toNum = (c) => { const [r, g, b] = rgbOf(c); return (r << 16) | (g << 8) | b; };
export const rgba = (c, a) => { const [r, g, b] = rgbOf(c); return `rgba(${r | 0},${g | 0},${b | 0},${a})`; };
export function mix(c1, c2, k) {
  const a = rgbOf(c1), b = rgbOf(c2);
  return ((a[0] + (b[0] - a[0]) * k) << 16) | ((a[1] + (b[1] - a[1]) * k) << 8) | (a[2] + (b[2] - a[2]) * k);
}

// Damage colour: white when fresh, through yellow and orange to red, deep crimson near a KO.
const HEAT = [[0, '#ffffff'], [30, '#fff38a'], [55, '#ffb02e'], [75, '#ff5a2e'], [90, '#e8203a'], [100, '#a8102a']];
export function heat(pct) {
  for (let i = 1; i < HEAT.length; i++) {
    if (pct <= HEAT[i][0]) {
      const [p0, c0] = HEAT[i - 1], [p1, c1] = HEAT[i];
      return mix(c0, c1, (pct - p0) / (p1 - p0));
    }
  }
  return toNum(HEAT[HEAT.length - 1][1]);
}

export const ease = {
  out: (t) => 1 - (1 - t) ** 3,
  in: (t) => t * t * t,
  back: (t) => { const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
};
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ---- Procedural textures (drawn once with Canvas 2D) ---------------------------------------------

function canvasTex(PIXI, w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  return PIXI.Texture.from(cv);
}

export function makeTextures(PIXI) {
  return {
    // Backdrop: soft blue centre to a deep navy rim.
    bg: canvasTex(PIXI, 256, 256, (g, w, h) => {
      const gr = g.createRadialGradient(w * 0.5, h * 0.58, 0, w * 0.5, h * 0.58, w * 0.78);
      gr.addColorStop(0, '#2f7fcc'); gr.addColorStop(0.45, '#1c4f93'); gr.addColorStop(1, '#0a1838');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }),
    // Light burst: 28 alternating rays fading out from the centre.
    rays: canvasTex(PIXI, 512, 512, (g, w) => {
      const c = w / 2;
      const gr = g.createRadialGradient(c, c, 0, c, c, c);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      const n = 28;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = a0 + (Math.PI / n) * (0.55 + 0.4 * ((i * 7) % 3) / 2);
        g.beginPath(); g.moveTo(c, c); g.arc(c, c, c, a0, a1); g.closePath(); g.fill();
      }
    }),
    // Halftone dot tile.
    dots: canvasTex(PIXI, 24, 24, (g) => {
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(6, 6, 2.6, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(18, 18, 2.6, 0, Math.PI * 2); g.fill();
    }),
    // Vertical fade (opaque at the bottom) for player slots and bands.
    fadeUp: canvasTex(PIXI, 4, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0.95)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }),
    // Horizontal fade (opaque at the left) for plate colour bands.
    fadeRight: canvasTex(PIXI, 256, 4, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }),
    // Soft round glow.
    glow: canvasTex(PIXI, 128, 128, (g, w) => {
      const c = w / 2;
      const gr = g.createRadialGradient(c, c, 0, c, c, c);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
    }),
  };
}

// Outlined game lettering, slanted like the rest of the stage.
export function label(PIXI, text, size, { fill = '#ffffff', stroke = size / 6, shadow = true, slant = true, anchor = 0.5 } = {}) {
  const t = new PIXI.Text({
    text,
    style: {
      fontFamily: FONT, fontSize: size, fill, padding: Math.ceil(size * 0.25),
      stroke: { color: INK, width: stroke, join: 'round' },
      dropShadow: shadow ? { color: INK, alpha: 0.9, blur: 0, distance: Math.max(2, size / 14), angle: Math.PI / 2 } : false,
    },
  });
  if (typeof anchor === 'number') t.anchor.set(anchor); else t.anchor.set(anchor[0], anchor[1]);
  if (slant) t.skew.x = SKEW;
  return t;
}

// Parallelogram with its top edge shifted right by `slant` px.
export function para(g, x, y, w, h, slant) {
  return g.poly([x + slant, y, x + w + slant, y, x + w, y + h, x, y + h]);
}

// ---- v13 sleek look (matches the .sl-* menus): condensed caps, flat dark panels ---------------

export const SLEEK_FONT = "'Barlow Condensed', 'Arial Narrow', sans-serif";
export const PANEL = 0x22145a;
export const GOLD = 0xffd23f;
export const DIM = '#a99fd6';

// Condensed caps without the ink outline: a soft shadow keeps it readable over the game.
export function sleekText(PIXI, text, size, { fill = '#ffffff', weight = '800', spacing = 0, anchor = 0.5, shadow = true } = {}) {
  const t = new PIXI.Text({
    text,
    style: {
      fontFamily: SLEEK_FONT, fontSize: size, fontWeight: weight, fill, letterSpacing: spacing, padding: Math.ceil(size * 0.3),
      dropShadow: shadow ? { color: 0x000000, alpha: 0.55, blur: Math.max(2, size / 10), distance: Math.max(1, size / 24), angle: Math.PI / 2 } : false,
    },
  });
  if (typeof anchor === 'number') t.anchor.set(anchor); else t.anchor.set(anchor[0], anchor[1]);
  return t;
}

// Panel with the top-right and bottom-left corners cut off (the menus' clip-path shape).
export function clipped(g, x, y, w, h, cut) {
  return g.poly([x, y, x + w - cut, y, x + w, y + cut, x + w, y + h, x + cut, y + h, x, y + h - cut]);
}
