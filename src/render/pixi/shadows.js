import { ARENA_SCALE as A } from '../../game/constants.js';

// Soft contact shadows (Settings → Visual effects, medium and up): a dark soft ellipse on the top of the
// platform under each fighter, smaller and fainter the higher they are, cut off at the platform's
// edges. In world units inside the camera container, over the platforms and under the fighters.
// Ground is found from the drawn platform state (platformView), so it works the same online.

const K = 64; // built ×K and shown at 1/K (smooth ellipses at world scale)
const REACH = 10; // world units above the ground at which the shadow has faded out
const ALPHA = 0.42;

// Soft radial falloff, mapped onto each ellipse's box. Shared and never destroyed (as vector.js's
// gradients: PixiJS's global bind-group cache keeps Graphics fill textures bound).
let FILL = null;

export class FighterShadowLayer {
  constructor(PIXI) {
    this.g = new PIXI.Graphics({ label: 'fighter-shadows' });
    this.g.scale.set(1 / K);
    this.container = this.g;
    this.fill = FILL ??= new PIXI.FillGradient({
      type: 'radial', center: { x: 0.5, y: 0.5 }, innerRadius: 0, outerRadius: 0.5, textureSpace: 'local',
      colorStops: [{ offset: 0, color: 'rgba(0,0,0,1)' }, { offset: 0.5, color: 'rgba(0,0,0,0.75)' }, { offset: 1, color: 'rgba(0,0,0,0)' }],
    });
  }

  // f: the frame from render.js beginFrame.
  sync(f, enabled) {
    const g = this.g.clear();
    g.visible = enabled;
    if (!enabled) return;
    const plats = f.map.platformView.filter((p) => !(p.state === 2 && p.fall > 4));
    for (const p of f.engine.fighters ?? f.engine.players) {
      const feet = feetOf(p);
      if (!feet) continue;
      // highest platform top under the fighter that isn't above their feet
      let top = -Infinity, left = 0, right = 0;
      for (const q of plats) {
        const x0 = (q.x - q.hw) * A, x1 = (q.x + q.hw) * A, y = (q.y + q.hh) * A;
        if (feet.x < x0 || feet.x > x1 || y > feet.y + 0.4 || y <= top) continue;
        top = y; left = x0; right = x1;
      }
      if (top === -Infinity) continue;
      const k = 1 - Math.min(1, Math.max(0, feet.y - top) / REACH);
      if (k <= 0.02) continue;
      const rx = feet.size * (0.45 + 0.55 * k);
      const x0 = Math.max(feet.x - rx, left), x1 = Math.min(feet.x + rx, right);
      if (x1 - x0 < rx * 0.25) continue;
      const hw = (x1 - x0) / 2, ry = feet.size * 0.2 * (0.6 + 0.4 * k);
      g.ellipse(((x0 + x1) / 2) * K, top * K, hw * K, ry * K).fill({ fill: this.fill, alpha: ALPHA * k * (p.alive ? 1 : 0.6) });
    }
  }

  destroy() {
    if (!this.g.destroyed) this.g.destroy();
  }
}

// Lowest point of the legs, and a shadow size from the torso (follows enlarge / shrink).
function feetOf(p) {
  const parts = p.parts;
  if (!parts?.shinL || !parts.torsoUpper) return null;
  let y = Infinity;
  for (const key of ['shinL', 'shinR']) {
    const part = parts[key];
    if (!part) continue;
    for (const s of [-0.5, 0.5]) y = Math.min(y, part.body.getWorldPoint({ x: 0, y: s * part.def.len }).y);
  }
  const c = p.center;
  return { x: c.x, y, size: (parts.torsoUpper.def.len + (parts.torsoLower?.def.len ?? 0)) * 1.15 };
}
