import { keyBindings } from './keys.js';

// Local input (key bindings: game/keys.js, Settings → Controls). Default arcade keys:
//   P1  A / D move, W or Space jump, hold right click (or S) for the energy shield; mouse aims; left click
//       or F = primary, E or G = special. Without a mouse, aim locks onto the nearest foe.
//   P2  ← / → move, ↑ jump, hold ↓ for the shield, / = primary, . = special; aim locks onto the nearest foe
//       and ↑ / ↓ tilt it.
// Classic mode uses the same keys: the stick drags the weapon hand and either attack button fires
// the weapon's ability (the game's joystick release).
// v31: T shows your emote (P1, rebindable since v36; touch: the 💬 button sets emote).
// Touch (touchRef.current[i]): { move: {x, y}, aim: {x, y, active}, special, jump, pulse } written
// by the on-screen controls; the aim stick fires the primary while held, and a tap on it attacks
// the nearest foe.

// Keys whose browser default (scrolling, quick find) must not fire during a match.
const BLOCKED = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Period', 'Quote']);

// screenPos(i): CSS-pixel position of player i's body (for mouse aiming) and the pixels per world
// unit (scale, for the cursor distance `ad`), or null.
export function createInput({ touch, screenPos, target = window } = {}) {
  const down = new Set();
  const tapped = new Set(); // quick taps latched until the next read
  const mouse = { x: 0, y: 0, seen: false, left: false, right: false, tapL: false };

  const onDown = (e) => {
    if (BLOCKED.has(e.code) || keyBindings().some((b) => Object.values(b).some((codes) => codes.includes(e.code)))) {
      if (!e.target.closest?.('input, textarea')) e.preventDefault();
    }
    down.add(e.code);
    if (!e.repeat) tapped.add(e.code);
  };
  const onUp = (e) => down.delete(e.code);
  const onMove = (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true; };
  const onMouseDown = (e) => {
    onMove(e);
    if (e.button === 0) { mouse.left = true; mouse.tapL = true; }
    if (e.button === 2) mouse.right = true;
  };
  const onMouseUp = (e) => {
    if (e.button === 0) mouse.left = false;
    if (e.button === 2) mouse.right = false;
  };
  const onMenu = (e) => e.preventDefault();
  const onBlur = () => { down.clear(); mouse.left = mouse.right = false; };
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', onBlur);
  target.addEventListener('pointermove', onMove);
  target.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  target.addEventListener('contextmenu', onMenu);

  const any = (codes) => codes.some((c) => down.has(c) || tapped.has(c));

  const read = (i) => {
    const k = keyBindings()[i];
    const t = touch?.current?.[i];
    if (t && (t.move || t.aim || t.legacy)) return readTouch(t);
    const held = (codes) => codes.some((c) => down.has(c));
    const x = (held(k.right) ? 1 : 0) - (held(k.left) ? 1 : 0);
    const y = (held(k.jump.slice(0, 1)) ? 1 : 0) - (held(k.down) ? 1 : 0);
    const out = {
      x, y, jump: any(k.jump), down: held(k.down),
      primary: any(k.primary), special: any(k.special), autoAim: true,
      emote: i === 0 && k.emote.some((c) => tapped.has(c)),
    };
    if (i === 0 && mouse.seen) {
      const p = screenPos?.(0);
      if (p) {
        const dx = mouse.x - p.x, dy = p.y - mouse.y;
        const m = Math.hypot(dx, dy);
        if (m > 4) { out.ax = dx / m; out.ay = dy / m; out.autoAim = false; if (p.scale) out.ad = m / p.scale; }
      }
      out.primary ||= mouse.left || mouse.tapL;
      // right click holds the shield (v23; it was the special, now on E / G)
      if (mouse.right) { out.down = true; out.y = Math.min(out.y, -1); }
      mouse.tapL = false;
    }
    out.ability = out.primary || out.special; // classic trigger
    for (const c of [...k.jump, ...k.primary, ...k.special, ...k.emote]) tapped.delete(c);
    return out;
  };

  return {
    read: (n = 2) => Array.from({ length: n }, (_, i) => read(i)),
    dispose: () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      target.removeEventListener('contextmenu', onMenu);
    },
  };
}

function readTouch(t) {
  const emote = !!t.emote;
  t.emote = false;
  const out = readTouchPad(t);
  out.emote = emote;
  return out;
}

function readTouchPad(t) {
  if (t.legacy) {
    // Classic joystick: the stick drags the hand; releasing it (or ★) fires the ability.
    const pulse = !!t.pulse;
    t.pulse = false;
    const s = t.legacy;
    return { x: s.x, y: s.y, jump: s.y > 0.55, down: false, ability: pulse || !!t.special, primary: pulse, special: !!t.special, autoAim: true };
  }
  const move = t.move ?? { x: 0, y: 0 };
  const aim = t.aim ?? { x: 0, y: 0, active: false };
  const pulse = !!t.pulse;
  t.pulse = false;
  const aiming = aim.active && Math.hypot(aim.x, aim.y) > 0.35;
  const out = {
    x: Math.abs(move.x) > 0.2 ? move.x : 0, y: move.y,
    jump: move.y > 0.55 || !!t.jump, down: move.y < -0.6,
    primary: aiming || pulse, special: !!t.special, autoAim: !aiming,
  };
  if (aiming) {
    const m = Math.hypot(aim.x, aim.y) || 1;
    out.ax = aim.x / m; out.ay = aim.y / m;
  }
  out.ability = out.primary || out.special;
  return out;
}
