import { onCrazyGames } from '../site.js';
// Phone and tablet behaviour that isn't layout (layout: the "Phones and tablets" rules in style.css).

export const coarsePointer = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

if (typeof document !== 'undefined' && coarsePointer) {
  // A long press on a joystick shouldn't open the browser's menu, a pinch shouldn't zoom the game.
  document.addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input, textarea, a')) e.preventDefault(); });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}

// The notch and home bar in CSS pixels, which the Pixi HUD can't read from CSS directly.
let probe = null;
let insets = null;
if (typeof window !== 'undefined') addEventListener('resize', () => { insets = null; });
export function safeInsets() {
  if (insets) return insets;
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) 0 env(safe-area-inset-left,0px)';
    document.body.appendChild(probe);
  }
  const c = getComputedStyle(probe);
  insets = { top: parseFloat(c.paddingTop) || 0, right: parseFloat(c.paddingRight) || 0, left: parseFloat(c.paddingLeft) || 0 };
  return insets;
}

// Fullscreen and sideways for a match, where the browser allows it (not on iPhones). Must be called
// from a tap. Only undoes what it did, so itch.io's own fullscreen and landscape lock are left alone.
let ours = false;
let locked = false;
export function enterMatchDisplay() {
  // Not on CrazyGames: they do fullscreen themselves and don't allow games to.
  if (onCrazyGames() || !coarsePointer || ours || document.fullscreenElement || !document.fullscreenEnabled) return;
  ours = true;
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })
    ?.then(() => screen.orientation?.lock?.('landscape'))
    .then(() => { locked = true; })
    .catch(() => {});
}
export function leaveMatchDisplay() {
  if (locked) { try { screen.orientation.unlock(); } catch { /* not locked after all */ } }
  locked = false;
  if (ours && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  ours = false;
}
