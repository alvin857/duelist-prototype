import { useEffect, useRef } from 'react';
import { RIG } from '../game/constants.js';
import { COLORS } from '../game/engine.js';
import { capeRope, drawCape, drawCharm, drawGloves, drawHat } from '../game/cosmetics/draw.js';
import { drawStickman } from '../game/render.js';

// Cosmetic previews (v19): a posed stickman (no physics) wearing an outfit, drawn with the game's
// own drawStickman so it looks exactly as in a match. Cosmetics the player doesn't own are drawn
// as black silhouettes.
//   looks   { hat, cape, gloves, trail }
//   focus   'hat' | 'gloves' | 'cape' | 'charm' | 'full': what the camera frames
//   locked  black out the cosmetics
//   animate idle breathing and a fluttering cape (detail views); otherwise drawn once

// A limb body hanging from `top` at angle a (radians, 0 = straight down, + swings forward).
function limbBody(top, a, len) {
  const dx = Math.sin(a), dy = -Math.cos(a);
  const c = { x: top.x + (dx * len) / 2, y: top.y + (dy * len) / 2 };
  const ang = a; // local +y points from the bottom to the top end
  const cs = Math.cos(ang), sn = Math.sin(ang);
  return {
    body: {
      getPosition: () => c,
      getAngle: () => ang,
      getWorldPoint: (l) => ({ x: c.x + cs * l.x - sn * l.y, y: c.y + sn * l.x + cs * l.y }),
    },
    end: { x: top.x + dx * len, y: top.y + dy * len },
  };
}

// Pose angles; t (s) breathes it a little.
function mannequin(looks, t = 0) {
  const P = RIG.parts;
  const bob = Math.sin(t * 2.2) * 0.04;
  const parts = {};
  const put = (name, top, a) => { const L = limbBody(top, a, P[name].len); parts[name] = { body: L.body, def: P[name] }; return L.end; };
  const neck = { x: 0, y: P.torsoUpper.y + P.torsoUpper.len / 2 + bob };
  const waist = put('torsoUpper', neck, 0);
  const hip = put('torsoLower', waist, 0.02);
  const kneeL = put('thighL', hip, 0.32), kneeR = put('thighR', hip, -0.28);
  put('shinL', kneeL, 0.12); put('shinR', kneeR, -0.1);
  const shoulder = { x: 0, y: P.armL.y + P.armL.len / 2 + bob };
  const sway = Math.sin(t * 1.6) * 0.08;
  const elbowL = put('armL', shoulder, 0.75 + sway), elbowR = put('armR', shoulder, -0.45 - sway);
  put('handL', elbowL, 1.75 + sway); put('handR', elbowR, 0.15 - sway * 0.5);
  const head = { x: 0, y: P.head.y + bob };
  parts.head = { body: { getPosition: () => head, getAngle: () => 0, getWorldPoint: (l) => ({ x: head.x + l.x, y: head.y + l.y }) }, def: P.head };
  return parts;
}

const FRAMES = {
  full: { x: -0.2, y: 2.95, span: 7.4 },
  hat: { x: 0.05, y: 5.2, span: 3.6 },
  gloves: { x: 0.55, y: 3.4, span: 3.6 },
  cape: { x: -0.4, y: 3.3, span: 4.8 },
  charm: { x: 0.3, y: 2.85, span: 3.2 },
};

// Paint into a 2D context of w × h CSS pixels at dpr.
export function paintLook(ctx, w, h, dpr, { looks = {}, focus = 'full', locked = false, color = COLORS[0], time = 0, figure }) {
  const f = FRAMES[focus] ?? FRAMES.full;
  const s = h / f.span;
  const xf = [dpr * s, 0, 0, -dpr * s, dpr * (w / 2 - f.x * s), dpr * (h / 2 + f.y * s)];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const p = figure ?? { id: 0 };
  Object.assign(p, {
    parts: mannequin(looks, time), looks, color, facing: 1, alive: true, hp: 1, drawScale: 1, weaponIsHidden: true, has: () => false,
  });
  p.center = p.parts.torsoLower.body.getPosition();
  p.headPos = p.parts.head.body.getPosition();
  // ground shadow
  ctx.setTransform(...xf);
  ctx.fillStyle = 'rgba(0, 20, 60, 0.28)';
  ctx.beginPath(); ctx.ellipse(0, 0.62, 1.3, 0.16, 0, 0, Math.PI * 2); ctx.fill();
  // cosmetics on their own layer (blacked out when locked), the cape behind the body
  const layer = (draw) => {
    const off = layerCanvas(ctx.canvas.width, ctx.canvas.height);
    const o = off.getContext('2d');
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, off.width, off.height);
    o.setTransform(...xf);
    draw(o);
    if (locked) {
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.globalCompositeOperation = 'source-in';
      o.fillStyle = '#081226';
      o.fillRect(0, 0, off.width, off.height);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(off, 0, 0);
  };
  layer((o) => drawCape(o, p, time));
  ctx.setTransform(...xf);
  p.looks = {}; // the body alone
  drawStickman(ctx, p, time);
  p.looks = looks;
  layer((o) => { drawHat(o, p, time); drawCharm(o, p, time); drawGloves(o, p); });
}

let spare = null;
function layerCanvas(w, h) {
  spare ??= document.createElement('canvas');
  if (spare.width !== w || spare.height !== h) { spare.width = w; spare.height = h; }
  return spare;
}

export default function LookPreview({ looks, focus = 'full', locked = false, animate = false, className = '' }) {
  const ref = useRef(null);
  const key = JSON.stringify(looks);
  useEffect(() => {
    const c = ref.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth, h = c.clientHeight;
    c.width = Math.max(1, Math.round(w * dpr));
    c.height = Math.max(1, Math.round(h * dpr));
    const ctx = c.getContext('2d');
    const figure = { id: 0 };
    // Let the cape settle before the first picture.
    const pose = { parts: mannequin(looks, 0), looks, facing: 1 };
    for (let t = 0; t < 2; t += 1 / 30) { capeRope(Object.assign(figure, pose), t); capeRope(figure, t, 'tail'); capeRope(figure, t, 'charm'); }
    if (!animate) { paintLook(ctx, w, h, dpr, { looks, focus, locked, time: 2, figure }); return undefined; }
    let raf = 0;
    const t0 = performance.now() / 1000 - 2;
    const frame = () => {
      paintLook(ctx, w, h, dpr, { looks, focus, locked, time: performance.now() / 1000 - t0, figure });
      raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [key, focus, locked, animate]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className={`look-preview ${className}`} aria-hidden="true" />;
}
