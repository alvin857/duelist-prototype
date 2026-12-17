import { useEffect, useRef } from 'react';
import { RIG } from '../game/constants.js';
import { COLORS } from '../game/engine.js';
import { capeRope, drawCape, drawCharm, drawGloves, drawHat } from '../game/cosmetics/draw.js';
import { COSMETIC } from '../game/cosmetics/catalog.js';
import { drawStickman } from '../game/render.js';

// Cosmetic previews (v19): a posed stickman (no physics) wearing an outfit, drawn with the game's
// own drawStickman so it looks exactly as in a match. Cosmetics the player doesn't own are drawn
// as black silhouettes.
//   looks   { hat, cape, gloves, trail }
//   focus   'hat' | 'gloves' | 'cape' | 'charm' | 'full': what the camera frames
//   locked  black out the cosmetics
//   bare    just the cosmetic, without the stickman (worn items only)
//   animate idle breathing and a fluttering cape (detail views); otherwise drawn once
//   v31: looks.pose strikes that victory pose; focus 'emote' / 'finisher' draws the emote bubble
//   or the finisher burst instead of a stickman. color: the fighter's colour.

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

// Victory poses (v31): limb angles (0 = hanging straight down, + swings forward) and lean (the
// upper body tipping forward from the waist).
const STAND = { armL: 0.75, handL: 1.75, armR: -0.45, handR: 0.15, thighL: 0.32, thighR: -0.28, shinL: 0.12, shinR: -0.1, lean: 0 };
const POSES = {
  cheer: { armL: 2.65, handL: 2.9, armR: -2.65, handR: -2.9, thighL: 0.34, thighR: -0.34, shinL: 0.05, shinR: -0.05, lean: -0.05 },
  flex: { armL: 1.6, handL: 3.05, armR: -1.6, handR: -3.05, thighL: 0.42, thighR: -0.42, shinL: 0, shinR: 0, lean: 0 },
  point: { armL: 2.05, handL: 2.05, armR: -0.55, handR: 0.75, thighL: 0.36, thighR: -0.18, shinL: 0.05, shinR: -0.05, lean: 0.08 },
  bow: { armL: 0.25, handL: 1.25, armR: -0.75, handR: -0.35, thighL: 0.08, thighR: -0.12, shinL: 0, shinR: 0, lean: 0.95 },
  dab: { armL: 2.25, handL: 2.25, armR: 1.75, handR: -2.35, thighL: 0.3, thighR: -0.3, shinL: 0.05, shinR: -0.05, lean: 0.3 },
};

// Pose angles; t (s) breathes it a little. angles: a pose of the caller's own (ui/crowd.js).
export function mannequin(looks, t = 0, angles = null) {
  const P = RIG.parts;
  const pose = angles ?? POSES[COSMETIC[looks?.pose]?.look.pose];
  const A = pose ?? STAND;
  const bob = Math.sin(t * 2.2) * 0.04;
  const parts = {};
  const put = (name, top, a) => { const L = limbBody(top, a, P[name].len); parts[name] = { body: L.body, def: P[name] }; return L.end; };
  const neck0 = { x: 0, y: P.torsoUpper.y + P.torsoUpper.len / 2 + bob };
  const waist = { x: 0, y: neck0.y - P.torsoUpper.len };
  // the upper body tips forward about the waist
  const tip = (y0) => { const d = y0 - waist.y; return { x: Math.sin(A.lean) * d, y: waist.y + Math.cos(A.lean) * d }; };
  const neck = tip(neck0.y);
  put('torsoUpper', neck, -A.lean);
  const hip = put('torsoLower', waist, 0.02);
  const kneeL = put('thighL', hip, A.thighL), kneeR = put('thighR', hip, A.thighR);
  put('shinL', kneeL, A.shinL); put('shinR', kneeR, A.shinR);
  const shoulder = tip(P.armL.y + P.armL.len / 2 + bob);
  const sway = Math.sin(t * 1.6) * 0.08 * (pose ? 0.35 : 1);
  const elbowL = put('armL', shoulder, A.armL + sway), elbowR = put('armR', shoulder, A.armR - sway);
  put('handL', elbowL, A.handL + sway); put('handR', elbowR, A.handR - sway * 0.5);
  const head = tip(P.head.y + bob);
  parts.head = { body: { getPosition: () => head, getAngle: () => -A.lean * 0.6, getWorldPoint: (l) => ({ x: head.x + l.x, y: head.y + l.y }) }, def: P.head };
  return parts;
}

const FRAMES = {
  full: { x: -0.2, y: 2.95, span: 7.4 },
  hat: { x: 0.05, y: 5.2, span: 3.6 },
  gloves: { x: 0.55, y: 3.4, span: 3.6 },
  cape: { x: -0.4, y: 3.3, span: 4.8 },
  charm: { x: 0.3, y: 2.85, span: 3.2 },
};

// On their own the pieces are framed closer.
const BARE = { hat: { x: 0.05, y: 5.15, span: 2.5 }, gloves: { x: 0.45, y: 3.15, span: 2.6 }, cape: { x: -0.5, y: 3.1, span: 3.2 }, charm: { x: 0.17, y: 2.2, span: 1.5 } };

// Paint into a 2D context of w × h CSS pixels at dpr.
export function paintLook(ctx, w, h, dpr, { looks = {}, focus = 'full', locked = false, bare = false, color = COLORS[0], time = 0, figure }) {
  const f = (bare && BARE[focus]) || (FRAMES[focus] ?? FRAMES.full);
  const s = (bare ? Math.min(w, h) : h) / f.span;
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
  if (!bare) {
    ctx.fillStyle = 'rgba(0, 20, 60, 0.28)';
    ctx.beginPath(); ctx.ellipse(0, 0.62, 1.3, 0.16, 0, 0, Math.PI * 2); ctx.fill();
  }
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
  if (!bare) drawStickman(ctx, p, time);
  p.looks = looks;
  layer((o) => { drawHat(o, p, time); drawCharm(o, p, time); drawGloves(o, p, time); });
}

let spare = null;
function layerCanvas(w, h) {
  spare ??= document.createElement('canvas');
  if (spare.width !== w || spare.height !== h) { spare.width = w; spare.height = h; }
  return spare;
}

export default function LookPreview(props) {
  if (props.focus === 'emote') return <EmoteArt {...props} />;
  if (props.focus === 'finisher') return <FinisherArt {...props} />;
  return <FigurePreview {...props} />;
}

// An emote's bubble.
function EmoteArt({ looks, locked = false, className = '' }) {
  const icon = COSMETIC[looks?.emote]?.look.emote ?? '…';
  return (
    <div className={`look-preview emote-art ${locked ? 'locked' : ''} ${className}`} aria-hidden="true">
      <span className={`emote-bubble ${icon === 'GG' ? 'gg' : ''}`}>{icon}</span>
    </div>
  );
}

// A finisher's burst, painted on a canvas (animated: it pops again and again).
function FinisherArt({ looks, locked = false, animate = false, className = '' }) {
  const ref = useRef(null);
  const look = COSMETIC[looks?.finisher]?.look;
  useEffect(() => {
    const c = ref.current;
    if (!c || !look) return undefined;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth, h = c.clientHeight;
    c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
    const ctx = c.getContext('2d');
    const paint = (k) => paintFinisher(ctx, w, h, dpr, look, k, locked);
    if (!animate) { paint(0.55); return undefined; }
    let raf = 0;
    const t0 = performance.now();
    const frame = (now) => { paint(((now - t0) / 1400) % 1); raf = requestAnimationFrame(frame); };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [look, locked, animate]);
  return <canvas ref={ref} className={`look-preview finisher-art ${className}`} aria-hidden="true" />;
}

// k: 0–1 through the burst.
function paintFinisher(ctx, w, h, dpr, look, k, locked) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h * 0.55, R = Math.min(w, h) * 0.42;
  const cols = locked ? ['#081226'] : look.colors;
  const out = 0.25 + 0.75 * (1 - (1 - k) ** 3);
  const fade = Math.min(1, (1 - k) * 2.2);
  const rnd = (i) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
  ctx.globalAlpha = fade;
  if (look.finisher === 'void') {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * out);
    g.addColorStop(0, locked ? '#081226' : look.colors[1]); g.addColorStop(0.7, locked ? '#081226' : look.colors[0]); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * out, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineWidth = 3; ctx.strokeStyle = cols[0];
  ctx.beginPath(); ctx.arc(cx, cy, R * out * 0.8, 0, Math.PI * 2); ctx.globalAlpha = fade * 0.6; ctx.stroke(); ctx.globalAlpha = fade;
  const n = look.finisher === 'lightning' ? 7 : 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd(i) * 0.6 - (look.finisher === 'flames' ? 0 : 0);
    const r = R * out * (0.45 + rnd(i + 9) * 0.55);
    let x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (look.finisher === 'flames') { x = cx + (rnd(i) - 0.5) * R * 1.3; y = cy - r * (0.4 + rnd(i + 3)) * 0.9 + R * 0.3; }
    ctx.fillStyle = cols[i % cols.length];
    ctx.save(); ctx.translate(x, y);
    const s = Math.min(w, h) * 0.06 * (0.7 + rnd(i + 4) * 0.6);
    if (look.finisher === 'confetti') { ctx.rotate(a * 3 + k * 6); ctx.fillRect(-s * 0.6, -s * 0.3, s * 1.2, s * 0.6); }
    else if (look.finisher === 'hearts') {
      ctx.scale(s / 10, s / 10);
      ctx.beginPath(); ctx.moveTo(0, 3); ctx.bezierCurveTo(-10, -5, -4, -12, 0, -6); ctx.bezierCurveTo(4, -12, 10, -5, 0, 3); ctx.fill();
    } else if (look.finisher === 'flames') {
      ctx.beginPath(); ctx.moveTo(0, -s * 1.6); ctx.quadraticCurveTo(s, 0, 0, s * 0.7); ctx.quadraticCurveTo(-s, 0, 0, -s * 1.6); ctx.fill();
    } else if (look.finisher === 'lightning') {
      ctx.rotate(a + Math.PI / 2); ctx.strokeStyle = cols[i % cols.length]; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -s * 2); ctx.lineTo(s * 0.6, -s * 0.4); ctx.lineTo(-s * 0.5, s * 0.2); ctx.lineTo(0, s * 2); ctx.stroke();
    } else { ctx.beginPath(); ctx.arc(0, 0, s * 0.45, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function FigurePreview({ looks, focus = 'full', locked = false, bare = false, animate = false, className = '', color = COLORS[0] }) {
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
    if (!animate) { paintLook(ctx, w, h, dpr, { looks, focus, locked, bare, time: 2, figure, color }); return undefined; }
    let raf = 0;
    const t0 = performance.now() / 1000 - 2;
    const frame = () => {
      paintLook(ctx, w, h, dpr, { looks, focus, locked, bare, time: performance.now() / 1000 - t0, figure, color });
      raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [key, focus, locked, bare, animate, color]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className={`look-preview ${className}`} aria-hidden="true" />;
}
