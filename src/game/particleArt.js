import { mixRGB, particleBatch, rgbOf } from './pixiParticles.js';

// In-game particle look on the PixiJS layers (pixiParticles.js). Reads the same engine particle
// list as the 2D drawParticles in render.js (spawnSparks / stepParticle in engine.js), so local,
// online and replayed matches look the same; only the drawing changed:
//   spark  hot core that cools from white to its colour, with an additive halo
//   streak velocity-stretched, tapered streak with a soft additive trail
//   star   the 4-point star, spinning, with a halo and a flickering cross flare
//   dot    glowing ember
//   smoke  soft lumpy puff that grows, turns and fades
// Sizes are world units, matching the old shapes.

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Canvas 2D renderer: draws through the shared blit batch (pixiParticles.js) into ctx.
// sparkles: players whose special is ready (orbiting twinkles at the weapon tip).
// Returns false when Pixi isn't ready, so render.js falls back to the 2D particles.
export function drawGameParticles(ctx, list, sparkles, time) {
  const b = particleBatch(ctx);
  if (!b) return false;
  emitGameParticles(b.soft, b.glow, list, sparkles, time);
  b.flush();
  return true;
}

// The particle sprites, in world units, into a pair of sprite layers (normal + additive): the
// blit batch above, or the PixiJS game renderer's own layers (src/render/pixi/particles.js).
export function emitGameParticles(soft, glow, list, sparkles, time) {
  for (const pt of list) {
    const k = clamp01(pt.life / (pt.max ?? 0.5));
    const a = Math.min(1, k * 1.6);
    const rgb = rgbOf(pt.color);
    const seed = pt.seed ?? 0.5;
    switch (pt.shape) {
      case 'streak': {
        const v = Math.hypot(pt.vx, pt.vy);
        const ang = Math.atan2(pt.vy, pt.vx);
        const len = 0.1 + v * 0.05;
        const wd = 0.1 * (0.5 + k);
        glow.put('STREAK_SOFT', pt.x, pt.y, len * 1.4, wd * 3.4, ang, rgb, 0.5 * a, 0.92, 0.5);
        soft.put('STREAK', pt.x, pt.y, len, wd, ang, mixRGB(rgb, 0.55 * k), a, 0.95, 0.5);
        break;
      }
      case 'star': {
        const r = 0.16 * (0.4 + k);
        const rot = pt.spin * (1 - k) * 3;
        const flick = 0.6 + 0.4 * Math.sin(pt.life * 38 + seed * 20);
        glow.put('GLOW', pt.x, pt.y, r * 5, r * 5, 0, rgb, 0.45 * a);
        soft.put('STAR', pt.x, pt.y, r * 2, r * 2, rot, rgb, a);
        glow.put('TWINKLE', pt.x, pt.y, r * 4.4, r * 4.4, rot * 0.25 + seed * 3, mixRGB(rgb, 0.6), 0.75 * a * flick);
        break;
      }
      case 'smoke': {
        const r = (0.15 + (1 - k) * 0.45) * (0.85 + seed * 0.3);
        const rot = seed * 6.283 + (1 - k) * (pt.spin - 3) * 0.35;
        soft.put(seed < 0.5 ? 'SMOKE' : 'SMOKE2', pt.x, pt.y, r * 2.1, r * 2.1, rot, rgb, Math.min(1, k * 1.3) * 0.8);
        break;
      }
      case 'dot': {
        const r = 0.12 * k + 0.03;
        glow.put('GLOW', pt.x, pt.y, r * 6, r * 6, 0, rgb, 0.4 * a);
        soft.put('DOT', pt.x, pt.y, r * 2, r * 2, 0, mixRGB(rgb, 0.35 * k), a);
        break;
      }
      default: {
        const r = 0.09 * (0.8 + seed * 0.4);
        glow.put('GLOW', pt.x, pt.y, 0.7, 0.7, 0, rgb, 0.4 * a);
        soft.put('DOT', pt.x, pt.y, r * 2, r * 2, 0, mixRGB(rgb, 0.35 * k), a);
      }
    }
  }
  // Ready twinkles orbiting the weapon tip (same orbit as the 2D drawReadySparkle).
  for (const p of sparkles) {
    const tip = p.weaponTip;
    const rgb = rgbOf(p.readyColor);
    for (let i = 0; i < 3; i++) {
      const ang = time * 5 + (i * Math.PI * 2) / 3;
      const r = 0.35 + Math.sin(time * 7 + i) * 0.1;
      const s = Math.max(0.02, 0.07 + 0.04 * Math.sin(time * 11 + i * 2));
      const x = tip.x + Math.cos(ang) * r, y = tip.y + Math.sin(ang) * r;
      glow.put('GLOW', x, y, s * 9, s * 9, 0, rgb, 0.75);
      soft.put('DOT', x, y, s * 2, s * 2, 0, mixRGB(rgb, 0.4), 1);
      glow.put('TWINKLE', x, y, s * 7, s * 7, time * 3 + i, mixRGB(rgb, 0.6), 0.8);
    }
  }
}
