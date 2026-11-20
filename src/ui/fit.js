// Fitting the interface to short windows (CrazyGames' embedded sizes: 1077×606, 907×510, 821×462…).
// The menus are laid out for windows 700+ px tall. On a computer (fine pointer), a shorter window
// at least 1021 px wide (style.css's width rules can't see the scaling, so narrower ones would
// stack) shrinks the whole interface (--ui-scale, as if the window were 700 tall), so it looks the
// same as on a big screen, phone menu included, instead of falling back to the plain compact
// layout. Touch screens, narrower windows and ones under 400 px keep the compact landscape layout
// in style.css up to 540 px tall (and shrink a little from 541 to 699).
// "Framed" (the phone-shaped Menus panel) needs the scaled window to be at least 901×600; it's set
// as html.framed for style.css and read by MainMenu.
import { useSyncExternalStore } from 'react';

const FIT_TO = 700;
const fine = () => window.matchMedia?.('(pointer: fine)').matches ?? true;

function measure() {
  const w = window.innerWidth, h = window.innerHeight;
  let scale = 1;
  if (w > h && h < FIT_TO) {
    if (fine() && w >= 1021) scale = h <= 400 ? 1 : Math.max(0.6, h / FIT_TO);
    else if (h > 540) scale = Math.max(0.8, h / FIT_TO);
  }
  // a hair of slack, so 600 px-ish windows scaled to just under 600 still count
  const framed = w / scale >= 901 && h / scale >= 599;
  return { scale, framed };
}

let now = measure();
const listeners = new Set();
function update() {
  const next = measure();
  if (next.scale === now.scale && next.framed === now.framed) return;
  now = next;
  document.documentElement.classList.toggle('framed', now.framed);
  for (const l of listeners) l();
}
document.documentElement.classList.toggle('framed', now.framed);
addEventListener('resize', update);
window.matchMedia?.('(pointer: fine)').addEventListener?.('change', update);

const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const useFitScale = () => useSyncExternalStore(subscribe, () => now.scale);
export const useFramed = () => useSyncExternalStore(subscribe, () => now.framed);
