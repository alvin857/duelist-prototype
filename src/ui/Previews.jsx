import { useEffect, useRef } from 'react';
import { ARENAS } from '../game/arenas.js';
import { Engine } from '../game/engine.js';
import { render } from '../game/render.js';
import { drawWeaponArt } from '../game/weaponArt.js';
import { WEAPONS } from '../game/weapons/index.js';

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
function bounds(key) {
  const att = WEAPONS[key].attach[0];
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (const p of att.pieces) {
    const hx = p.hx ?? p.r, hy = p.hy ?? p.r, ox = p.ox ?? 0;
    x0 = Math.min(x0, ox - hx); x1 = Math.max(x1, ox + hx);
    y0 = Math.min(y0, -p.cy - hy); y1 = Math.max(y1, -p.cy + hy);
  }
  return { x0, x1, y0, y1, art: att.art ?? key };
}

// Weapon art: long weapons diagonally (blade up-right, like the in-game cards), small ones upright.
export function WeaponPreview({ weaponKey, color, ready = null }) {
  const ref = useCanvas((ctx, w, h, dpr) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const b = bounds(weaponKey);
    const len = b.y1 - b.y0, wid = b.x1 - b.x0;
    const diagonal = len > 1.3;
    const fit = diagonal ? (len + wid) * 0.72 : Math.max(len, wid) * 1.1;
    const s = Math.min(w, h) / (fit + 0.5);
    ctx.translate(w / 2, h / 2);
    ctx.scale(s, -s);
    ctx.rotate(diagonal ? (3 * Math.PI) / 4 : Math.PI);
    ctx.translate(-(b.x0 + b.x1) / 2, -(b.y0 + b.y1) / 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    drawWeaponArt(ctx, b.art, color, ready, 0.6);
  }, [weaponKey, color, ready]);
  return <canvas ref={ref} className="preview-canvas" />;
}

// Live arena thumbnail: builds a paused engine and renders one frame.
export function ArenaPreview({ arenaKey, weapons }) {
  const ref = useCanvas((ctx, w, h, dpr) => {
    const arena = ARENAS[arenaKey];
    const engine = new Engine({ settings: {}, mode: 'pvp', weapons, arena: arenaKey });
    engine.camera = { x: 0, y: Math.max(arena.deathY + 6, arena.spawnY + 3), span: arena.minSpan };
    render(ctx, engine, w, h, dpr);
  }, [arenaKey, weapons.join()]);
  return <canvas ref={ref} className="preview-canvas" />;
}
