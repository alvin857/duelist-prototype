import { useEffect, useRef, useState } from 'react';
import { ARENAS } from '../game/arenas.js';
import { Engine } from '../game/engine.js';
import { render } from '../game/render.js';
import { mixRGB, particleBatch, rgbOf } from '../game/pixiParticles.js';
import { drawWeaponArt } from '../game/weaponArt.js';
import { WEAPONS } from '../game/weapons/index.js';
import { DiceIcon } from './icons.jsx';

// "Random weapon" icon: a die that bobs idly and tumbles / shakes while its card is hovered.
export function RandomPreview() {
  return (
    <div className="dice-preview" aria-label="Random weapon">
      <div className="dice-spin"><DiceIcon size={64} /></div>
      <span className="dice-q">?</span>
    </div>
  );
}

function useCanvas(draw, deps) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    const dpr = window.devicePixelRatio || 1;
    c.width = c.clientWidth * dpr;
    c.height = c.clientHeight * dpr;
    draw(c.getContext('2d'), c.clientWidth, c.clientHeight, dpr);
  }, deps);
  return ref;
}

// Local-space bounding box of a weapon's main attachment (grip at origin, weapon toward -y).
// Art that reaches past its physics shape (pistol grips, headstocks, cherries) frames by these.
const ART_BOUNDS = {
  flail: { x0: -0.44, x1: 0.44, y0: -1.8, y1: 0.08 },
  gun: { x0: -0.5, x1: 0.14, y0: -0.62, y1: 0.32 },
  plasmaGun: { x0: -0.42, x1: 0.24, y0: -0.64, y1: 0.24 },
  laptop: { x0: -0.52, x1: 0.52, y0: -0.7, y1: 0.08 },
  guitar: { x0: -0.5, x1: 0.5, y0: -2.05, y1: 0.32 },
  harp: { x0: -0.44, x1: 0.46, y0: -1.1, y1: 0.12 },
  iceCream: { x0: -0.33, x1: 0.33, y0: -1.38, y1: 0.14 },
  soap: { x0: -0.32, x1: 0.32, y0: -0.98, y1: 0.0 },
  potion: { x0: -0.3, x1: 0.3, y0: -0.8, y1: 0.12 },
  bomb: { x0: -0.36, x1: 0.6, y0: -1.05, y1: 0.0 },
};

function bounds(key) {
  const att = WEAPONS[key].attach[0];
  const icon = WEAPONS[key].icon; // art drawn whole in menus (the Flail: handle, chain and head)
  const fixed = ART_BOUNDS[icon ?? att.art ?? key];
  if (fixed) return { ...fixed, art: icon ?? att.art ?? key };
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (const p of att.pieces) {
    const hx = p.hx ?? p.r, hy = p.hy ?? p.r, ox = p.ox ?? 0;
    x0 = Math.min(x0, ox - hx); x1 = Math.max(x1, ox + hx);
    y0 = Math.min(y0, -p.cy - hy); y1 = Math.max(y1, -p.cy + hy);
  }
  return { x0, x1, y0, y1, art: att.art ?? key };
}

// Menu orientation overrides (radians) for art whose natural "up" differs from its in-hand
// direction: boots sole-down, guitar body-down, potion cork-up, pistols barrel-right.
const PREVIEW_ROT = { boots: 0, boot: 0, wheel: 0, guitar: -Math.PI / 4, potion: 0, gun: Math.PI / 2, plasmaGun: Math.PI / 2 };

const ease = (x) => 1 - (1 - x) * (1 - x);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// How the hover preview animates a weapon, from its arcade primary attack.
function animKind(key) {
  const p = WEAPONS[key].kit?.primary;
  if (!p) return 'slash';
  return p.anim ?? (p.poke ? 'thrust' : p.melee ? 'slash' : 'shoot');
}

// Swing angle over one loop (radians): wind-up, fast sweep, slow recovery.
function swingAngle(t) {
  if (t < 0) return 0;
  if (t < 0.22) return -0.7 * ease(t / 0.22);
  if (t < 0.38) return -0.7 + 2.7 * ease((t - 0.22) / 0.16);
  return 2.0 * (1 - ease(clamp01((t - 0.38) / 0.5)));
}

// Exported for the stage HUD portraits (backdrop: false skips the glow and floor shadow).
export function paintWeapon(ctx, w, h, dpr, key, color, ready, t, { backdrop = true } = {}) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const b = bounds(key);
  const def = WEAPONS[key];
  const special = def.kit?.specials?.[0]?.color ?? '#ffe23c';
  const len = b.y1 - b.y0;
  // Weapons worn in pairs (gloves, boots, plasma guns, chakrams, wheels) show both.
  const dual = def.attach.length > 1 && def.attach.every((at) => (at.art ?? key) === b.art);
  const wid = (b.x1 - b.x0) * (dual ? 1.6 : 1);
  const diagonal = len > 1.3;
  const fit = diagonal ? (len + wid) * 0.72 : Math.max(len, wid) * 1.1;
  const anim = t >= 0;
  const s = (Math.min(w, h) / (fit + 0.5)) * 0.88;

  // Backdrop: soft glow in the special's colour while animating, and a floor shadow.
  if (backdrop) paintBackdrop(ctx, w, h, anim, special);
  ctx.translate(w / 2, h / 2);
  ctx.scale(s, -s);
  ctx.rotate(PREVIEW_ROT[b.art] ?? (diagonal ? (3 * Math.PI) / 4 : Math.PI));
  ctx.translate(-(b.x0 + b.x1) / 2 - (dual ? (b.x1 - b.x0) * 0.3 : 0), -(b.y0 + b.y1) / 2);
  paintAnimated(ctx, { b, key, color, ready, t, anim, special, dual, len });
}

function paintBackdrop(ctx, w, h, anim, special) {
  const glow = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.min(w, h) * 0.55);
  glow.addColorStop(0, anim ? `${special}55` : 'rgba(255,255,255,0.22)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(10,20,50,0.18)';
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.9, w * 0.3, h * 0.04, 0, 0, Math.PI * 2);
  ctx.fill();
}

function paintAnimated(ctx, { b, key, color, ready, t, anim, special, dual, len }) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const tipY = b.y0;
  const kind = animKind(key);
  const lit = anim && t > 0.45 ? special : ready;
  const art = (alpha) => drawWeaponArt(ctx, b.art, color, alpha < 1 ? null : lit, anim ? t * 2 : 0.6);
  const draw = (alpha = 1) => {
    ctx.globalAlpha = alpha;
    if (dual) { ctx.save(); ctx.translate((b.x1 - b.x0) * 0.6, 0.12); ctx.rotate(-0.12); art(alpha); ctx.restore(); }
    art(alpha);
    ctx.globalAlpha = 1;
  };

  if (!anim) { draw(); return; }
  // Bursts and twinkles go through the PixiJS particle layers when they're loaded (flushed in this
  // frame at the end), else the 2D shapes.
  const fx = particleBatch(ctx);
  // Pivot the animation around the middle of the weapon so it stays in frame.
  const pivot = (b.y0 + b.y1) / 2;
  if (kind === 'slash') {
    const at = (tt) => { ctx.save(); ctx.translate(0, pivot); ctx.rotate(swingAngle(tt)); ctx.translate(0, -pivot); };
    // Arc of the swing at the tip, then ghost copies trailing the blade.
    if (t > 0.22 && t < 0.6) {
      const k = 1 - clamp01((t - 0.38) / 0.22);
      ctx.save();
      ctx.translate(0, pivot);
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * k})`;
      ctx.lineWidth = 0.14;
      ctx.beginPath();
      const r = Math.abs(tipY - pivot);
      ctx.arc(0, 0, r, -Math.PI / 2 - 0.7, -Math.PI / 2 + swingAngle(Math.min(t, 0.38)));
      ctx.stroke();
      ctx.restore();
      for (let i = 4; i >= 1; i--) { at(t - i * 0.025); draw(0.12 * (5 - i) * k); ctx.restore(); }
    }
    at(t); draw(); ctx.restore();
  } else if (kind === 'thrust') {
    const d = t < 0.15 ? 0.25 * ease(t / 0.15) : t < 0.3 ? 0.25 - 0.85 * ease((t - 0.15) / 0.15) : -0.6 * (1 - ease(clamp01((t - 0.3) / 0.5)));
    if (t > 0.15 && t < 0.5) {
      const k = 1 - clamp01((t - 0.3) / 0.2);
      ctx.strokeStyle = `rgba(255,255,255,${0.7 * k})`;
      ctx.lineWidth = 0.06;
      for (const x of [-0.25, 0, 0.25]) { ctx.beginPath(); ctx.moveTo(x, tipY + d + 0.9); ctx.lineTo(x, tipY + d + 0.2); ctx.stroke(); }
      burst(ctx, fx, 0, tipY + d - 0.1, k, special);
    }
    ctx.save(); ctx.translate(0, d); draw(); ctx.restore();
  } else if (kind === 'throw' || kind === 'return') {
    // The weapon itself is the projectile: wind back, hurl it spinning out of frame, then either a
    // fresh one pops into the hand (throw) or it curves back and is caught (return).
    const out = kind === 'return' ? 0.5 : 0.6;
    let dy = 0, spin = 0, k = 1, alpha = 1;
    if (t < 0.18) { dy = 0.3 * ease(t / 0.18); spin = -0.5 * ease(t / 0.18); }
    else if (t < out) { const u = (t - 0.18) / (out - 0.18); dy = 0.3 - u * u * len * 3.2; spin = -0.5 + u * 9; k = 1 - u * 0.25; }
    else if (kind === 'throw') { const u = clamp01((t - out) / 0.25); k = u < 1 ? 1.15 * ease(u) : 1; alpha = u; }
    else { const u = clamp01((t - out) / 0.35); dy = 0.3 - (1 - ease(u)) * len * 3.2 * 0.7; spin = 8.5 + u * 6; k = 0.75 + 0.25 * u; }
    if (kind === 'throw' && t > 0.18 && t < out) {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.07;
      for (const x of [-0.2, 0.2]) { ctx.beginPath(); ctx.moveTo(x, pivot + dy + 0.6); ctx.lineTo(x, pivot + dy + 1.3); ctx.stroke(); }
    }
    ctx.save();
    ctx.translate(0, pivot + dy);
    ctx.rotate(spin);
    ctx.scale(k, k);
    ctx.translate(0, -pivot);
    if (alpha > 0) draw(Math.min(1, alpha) > 0.999 ? 1 : alpha);
    ctx.restore();
    if (kind === 'return' && t > out + 0.3 && t < out + 0.42) burst(ctx, fx, 0, pivot, 1 - (t - out - 0.3) / 0.12, '#ffffff');
  } else {
    // Shoot: recoil kick, muzzle flash, then the shot flying out of frame.
    const kick = t < 0.25 ? Math.sin(clamp01(t / 0.25) * Math.PI) : 0;
    ctx.save();
    ctx.translate(0, pivot); ctx.rotate(-0.25 * kick); ctx.translate(0, -pivot + 0.18 * kick);
    draw();
    ctx.restore();
    if (t < 0.14) burst(ctx, fx, 0, tipY - 0.1, 1 - t / 0.14, '#ffe680');
    const travel = (t - 0.04) * 9;
    if (t > 0.04 && t < 0.6) {
      const y = tipY - 0.2 - travel;
      ctx.fillStyle = special;
      ctx.shadowColor = special; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(0, y, 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = `${special}88`; ctx.lineWidth = 0.12;
      ctx.beginPath(); ctx.moveTo(0, y + 0.1); ctx.lineTo(0, y + 0.9); ctx.stroke();
    }
  }
  // Sparkles orbiting the tip once the weapon lights up.
  if (t > 0.45) {
    const rgb = fx && rgbOf(special);
    ctx.fillStyle = special;
    for (let i = 0; i < 4; i++) {
      const a = t * 12 + (i * Math.PI) / 2;
      const r = 0.35 + 0.1 * Math.sin(t * 20 + i);
      const x = Math.cos(a) * r, y = tipY + Math.sin(a) * r;
      if (fx) {
        fx.glow.put('GLOW', x, y, 0.5, 0.5, 0, rgb, 0.7);
        fx.soft.put('DOT', x, y, 0.1, 0.1, 0, mixRGB(rgb, 0.4), 1);
        fx.glow.put('TWINKLE', x, y, 0.4, 0.4, t * 6 + i, mixRGB(rgb, 0.6), 0.6 + 0.4 * Math.sin(t * 50 + i * 2));
      } else {
        ctx.beginPath(); ctx.arc(x, y, 0.05, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  fx?.flush();
}

// Impact flash: a star that pops and fades (k: 1 → 0). With Pixi, also a halo and a ring of
// sparks flying out, laid out by the angle index so the loop replays identically.
function burst(ctx, fx, x, y, k, color) {
  if (fx) {
    const rgb = rgbOf(color);
    const r = 0.42 * (0.6 + k * 0.6);
    fx.glow.put('GLOW', x, y, r * 4, r * 4, 0, rgb, 0.8 * k);
    fx.soft.put('STAR', x, y, r * 2, r * 2, (1 - k) * 0.8, mixRGB(rgb, 0.3), k);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      const d = 0.2 + (1 - k) * 0.9;
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      fx.glow.put('STREAK_SOFT', px, py, 0.5, 0.18, a, rgb, 0.6 * k, 0.92, 0.5);
      fx.soft.put('STREAK', px, py, 0.32, 0.06, a, mixRGB(rgb, 0.6 * k), Math.min(1, k * 1.6), 0.95, 0.5);
    }
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.globalAlpha = k;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = (i % 2 ? 0.12 : 0.42) * (0.6 + k * 0.6);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.fill();
  ctx.restore();
}

// Weapon art: long weapons diagonally (blade up-right, like the in-game cards), small ones upright.
// Hovering the surrounding card / button plays a looping attack animation.
// hoverAnim: false keeps the weapon still on hover (v35.1: the weapon menu bobs it with CSS instead).
export function WeaponPreview({ weaponKey, color, ready = null, hoverAnim = true }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    const dpr = window.devicePixelRatio || 1;
    c.width = c.clientWidth * dpr;
    c.height = c.clientHeight * dpr;
    const ctx = c.getContext('2d');
    const w = c.clientWidth, h = c.clientHeight;
    let raf = 0, t0 = 0, hover = false;
    const frame = (now) => {
      paintWeapon(ctx, w, h, dpr, weaponKey, color, ready, ((now - t0) / 1150) % 1);
      if (hover) raf = requestAnimationFrame(frame);
    };
    const still = () => paintWeapon(ctx, w, h, dpr, weaponKey, color, ready, -1);
    const host = hoverAnim ? c.closest('button, .lobby-weapon') : null;
    const enter = () => { hover = true; t0 = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); };
    const leave = () => { hover = false; cancelAnimationFrame(raf); still(); };
    still();
    host?.addEventListener('pointerenter', enter);
    host?.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(raf);
      host?.removeEventListener('pointerenter', enter);
      host?.removeEventListener('pointerleave', leave);
    };
  }, [weaponKey, color, ready, hoverAnim]);
  return <canvas ref={ref} className="preview-canvas" />;
}

// Live arena thumbnail: builds a paused engine and renders one frame.
function paintArena(ctx, w, h, dpr, arenaKey, weapons) {
  const arena = ARENAS[arenaKey];
  const engine = new Engine({ settings: {}, mode: 'pvp', weapons, arena: arenaKey });
  engine.camera = { x: 0, y: Math.max(arena.deathY + 6, arena.spawnY + 3), span: arena.fullSpan };
  render(ctx, engine, w, h, dpr, { tags: false });
}

export function ArenaPreview({ arenaKey, weapons }) {
  const ref = useCanvas((ctx, w, h, dpr) => paintArena(ctx, w, h, dpr, arenaKey, weapons), [arenaKey, weapons.join()]);
  return <canvas ref={ref} className="preview-canvas" />;
}

// The same frame filling a full-screen background, repainted when the window settles on a new size.
export function ArenaBackdrop({ arenaKey, weapons }) {
  const [size, setSize] = useState(0);
  useEffect(() => {
    let wait = 0;
    const resized = () => { clearTimeout(wait); wait = setTimeout(() => setSize((n) => n + 1), 120); };
    addEventListener('resize', resized);
    return () => { clearTimeout(wait); removeEventListener('resize', resized); };
  }, []);
  const ref = useCanvas((ctx, w, h, dpr) => paintArena(ctx, w, h, dpr, arenaKey, weapons), [arenaKey, weapons.join(), size]);
  return <canvas ref={ref} className="preview-canvas" />;
}
