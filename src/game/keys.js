// Keyboard bindings (Settings → Controls → Keys), per local player. Each action lists the key
// codes (KeyboardEvent.code) that trigger it; the first jump key also tilts aim up / charges the
// classic jump. The mouse (P1: aim, left click primary, hold right click shield) is not rebindable.
export const ACTIONS = [
  ['left', 'Move left'], ['right', 'Move right'], ['jump', 'Jump'], ['down', 'Shield (hold)'],
  ['primary', 'Primary attack'], ['special', 'Special'], ['emote', 'Emote'],
];
// Actions only player 1 has (v36: emote, the equipped emote cosmetic).
export const P1_ONLY = new Set(['emote']);

export const DEFAULT_KEYS = [
  { left: ['KeyA'], right: ['KeyD'], jump: ['KeyW', 'Space'], down: ['KeyS'], primary: ['KeyF', 'KeyJ'], special: ['KeyE', 'KeyG', 'KeyK'], emote: ['KeyT'] },
  { left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], down: ['ArrowDown'], primary: ['Slash', 'Numpad1'], special: ['Period', 'Numpad2'], emote: [] },
];

// Saved bindings (settings.Keys) over the defaults; anything malformed falls back.
export function resolveKeys(saved) {
  return DEFAULT_KEYS.map((def, i) => Object.fromEntries(ACTIONS.map(([a]) => {
    const v = saved?.[i]?.[a];
    if (i > 0 && P1_ONLY.has(a)) return [a, []];
    return [a, Array.isArray(v) && v.length && v.every((c) => typeof c === 'string') ? v : def[a]];
  })));
}

let current = resolveKeys(null);
export const keyBindings = () => current;
export function setKeyBindings(saved) { current = resolveKeys(saved); }

// Bind `code` to player i's action (replacing its keys), taking it off any other action of that
// player. Returns the new saved bindings.
export function rebind(saved, i, action, code) {
  const next = resolveKeys(saved).map((b) => ({ ...b }));
  for (const [a] of ACTIONS) next[i][a] = next[i][a].filter((c) => c !== code);
  next[i][action] = [code];
  for (const [a] of ACTIONS) if (!next[i][a].length) next[i][a] = [];
  return next;
}

const NAMES = {
  Space: 'Space', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Slash: '/', Period: '.', Comma: ',',
  Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`',
  ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt', AltRight: 'R Alt',
  Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', CapsLock: 'Caps',
};
export function keyLabel(code) {
  if (NAMES[code]) return NAMES[code];
  let m = /^Key([A-Z])$/.exec(code); if (m) return m[1];
  m = /^Digit(\d)$/.exec(code); if (m) return m[1];
  m = /^Numpad(.+)$/.exec(code); if (m) return `Num ${m[1]}`;
  return code;
}
