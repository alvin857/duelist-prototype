import { uiAnimate } from '../uiParticles.js';

// Screen transition on the top overlay: a slanted navy panel led by gold and white stripes slashes
// in from the right to cover the screen, `swap` runs underneath, then it carries on out to the left
// trailing a blue band and a gold stripe. Without the overlay (no WebGL, reduced motion) `swap`
// just runs.

const IN = 0.24, HOLD = 0.05, OUT = 0.32;
let busy = false;

export function wipe(swap) {
  if (busy) { swap(); return; }
  let g = null;
  let t = 0;
  let swapped = false;
  const ok = uiAnimate((dt, layer, PIXI) => {
    if (!g) { g = new PIXI.Graphics(); layer.addChild(g); }
    t += dt;
    if (!swapped && t >= IN) { swapped = true; swap(); }
    const w = window.innerWidth, h = window.innerHeight;
    const sl = h * 0.4;
    const body = w + 2 * sl;
    const tail = w * 0.12;
    // P: the navy panel's left (bottom) edge. In: w → -sl. Out: -sl → fully past the left edge.
    const a = Math.min(1, t / IN);
    const b = Math.min(1, Math.max(0, (t - IN - HOLD) / OUT));
    const P = w - (w + sl) * (1 - (1 - a) ** 3) - (body + tail + 40) * (b * b * (3 - 2 * b));
    const bands = [
      [P - 74, P - 50, 0xffd34d],
      [P - 42, P - 30, 0xffffff],
      [P, P + body, 0x16295a],
      [P + body, P + body + tail, 0x2f8fe0],
      [P + body + tail + 10, P + body + tail + 24, 0xffd34d],
    ];
    g.clear();
    for (const [L, R, color] of bands) {
      if (R + sl < 0 || L > w) continue;
      g.poly([L + sl, 0, R + sl, 0, R, h, L, h]).fill(color);
    }
    if (t >= IN + HOLD + OUT) { g.destroy(); busy = false; return false; }
    return true;
  });
  if (ok) busy = true; else swap();
}
