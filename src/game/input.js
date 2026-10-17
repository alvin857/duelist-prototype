// Local input. Arcade mode:
//   P1  A / D move, W or Space jump, hold S for the energy shield; mouse aims; left click or F = primary,
//       right click, E or G = special. Without a mouse, aim locks onto the nearest foe.
//   P2  ← / → move, ↑ jump, hold ↓ for the shield, / = primary, . = special; aim locks onto the nearest foe
//       and ↑ / ↓ tilt it.
// Classic mode uses the same keys: the stick drags the weapon hand and either attack button fires
// the weapon's ability (the game's joystick release).
// Touch (touchRef.current[i]): { move: {x, y}, aim: {x, y, active}, special, jump, pulse } written
// by the on-screen controls; the aim stick fires the primary while held, and a tap on it attacks
// the nearest foe.
const KEYS = [
  { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', jump: ['Space', 'KeyW'], primary: ['KeyF', 'KeyJ'], special: ['KeyE', 'KeyG', 'KeyK'] },
  { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', jump: ['ArrowUp'], primary: ['Slash', 'Numpad1'], special: ['Period', 'Numpad2'] },
];
const BLOCKED = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Period']);

// screenPos(i): CSS-pixel position of player i's body (for mouse aiming) and the pixels per world
// unit (scale, for the cursor distance `ad`), or null.
export function createInput({ touch, screenPos, target = window } = {}) {
  const down = new Set();
  const tapped = new Set(); // quick taps latched until the next read
  const mouse = { x: 0, y: 0, seen: false, left: false, right: false, tapL: false, tapR: false };

  const onDown = (e) => {
    if (BLOCKED.has(e.code)) e.preventDefault();
    down.add(e.code);
    if (!e.repeat) tapped.add(e.code);
  };
  const onUp = (e) => down.delete(e.code);
  const onMove = (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true; };
  const onMouseDown = (e) => {
    onMove(e);
    if (e.button === 0) { mouse.left = true; mouse.tapL = true; }
    if (e.button === 2) { mouse.right = true; mouse.tapR = true; }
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
    const k = KEYS[i];
    const t = touch?.current?.[i];
    if (t && (t.move || t.aim || t.legacy)) return readTouch(t);
    const x = (down.has(k.right) ? 1 : 0) - (down.has(k.left) ? 1 : 0);
    const y = (down.has(k.up) ? 1 : 0) - (down.has(k.down) ? 1 : 0);
    const out = {
      x, y, jump: any(k.jump), down: down.has(k.down),
      primary: any(k.primary), special: any(k.special), autoAim: true,
    };
    if (i === 0 && mouse.seen) {
      const p = screenPos?.(0);
      if (p) {
        const dx = mouse.x - p.x, dy = p.y - mouse.y;
        const m = Math.hypot(dx, dy);
        if (m > 4) { out.ax = dx / m; out.ay = dy / m; out.autoAim = false; if (p.scale) out.ad = m / p.scale; }
      }
      out.primary ||= mouse.left || mouse.tapL;
      out.special ||= mouse.right || mouse.tapR;
      mouse.tapL = mouse.tapR = false;
    }
    out.ability = out.primary || out.special; // classic trigger
    for (const c of [...k.jump, ...k.primary, ...k.special]) tapped.delete(c);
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
