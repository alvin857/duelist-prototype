import { useEffect, useRef } from 'react';
import { drainSounds } from '../audio/play.js';
import { FIXED_DT } from '../game/constants.js';
import { createInput } from '../game/input.js';
import { worldToScreen } from '../game/render.js';
import { GameView } from '../render/GameView.js';
import { Interpolator } from '../render/interp.js';

// A live one-player room in a menu: the testing range (LockerRoom.jsx) or the fitting room
// (Wardrobe.jsx). It fills its parent.
//   make()      the engine, built once; api (a ref) gets it
//   opts        render options (game/render.js)
//   onTap(room) a tap on a touch screen;  onTick(room) ten times a second
//   onPoint(room, x)  a click or a tap, at world x
//   paused      hold everything (something covers the room)
// room.dress?.(view) can change what's drawn each frame. While room.resting the picture is drawn at
// half the rate, and off the screen (scrolled away) nothing runs at all.
export default function RoomView({ make, api, opts, onTap, onTick, onPoint, paused = false, label }) {
  const host = useRef(null);
  const cb = useRef({});
  cb.current = { onTap, onTick, onPoint, paused };
  useEffect(() => {
    const el = host.current;
    const view = new GameView(el);
    const interp = new Interpolator();
    const room = make();
    api.current = room;
    const screenPos = () => {
      const s = worldToScreen(room, room.players[0].center);
      const r = el.getBoundingClientRect();
      const k = r.width / (el.clientWidth || 1); // the menus may be scaled (Interface size)
      return s && { x: s.x * k + r.left, y: s.y * k + r.top, scale: room.screen.scale * k };
    };
    // The keys are the room's only while it has the focus, so the rest of the screen keeps Space, the
    // arrows and typing. Pointing at it is enough to give it the focus (unless you're typing), and
    // moving away lets go.
    let input = null;
    const typing = () => document.activeElement?.matches('input, textarea');
    const on = {
      pointerenter: (e) => { if (e.pointerType !== 'touch' && !typing()) el.focus({ preventScroll: true }); },
      pointerleave: (e) => { if (e.pointerType !== 'touch') el.blur(); },
      pointerdown: (e) => { if (e.pointerType !== 'touch') el.focus({ preventScroll: true }); },
      click: (e) => {
        if (e.pointerType === 'touch') cb.current.onTap?.(room);
        const { cx, scale, w } = room.screen ?? {}, r = el.getBoundingClientRect();
        if (scale) cb.current.onPoint?.(room, cx + (((e.clientX - r.left) / r.width - 0.5) * w) / scale);
      },
      focus: () => { input ??= createInput({ screenPos, target: el }); },
      blur: () => { input?.dispose(); input = null; },
    };
    for (const [k, f] of Object.entries(on)) el.addEventListener(k, f);

    let seen = true;
    const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; });
    watch.observe(el);
    let raf = 0, last = performance.now(), acc = 0, told = 0, drawn = 0;
    const frame = (now) => {
      raf = requestAnimationFrame(frame); // first, so one failed frame can't stop the loop
      if (!seen || cb.current.paused) { last = now; return; }
      if (room.resting && now - drawn < 30) return; // (the time is made up below)
      drawn = now;
      acc += Math.min(0.1, (now - last) / 1000);
      last = now;
      while (acc >= FIXED_DT) {
        interp.capture(room);
        room.step([input?.read(1)[0]]);
        acc -= FIXED_DT;
      }
      drainSounds(room);
      const shown = interp.view(room, acc / FIXED_DT);
      room.dress?.(shown);
      view.render(shown, opts);
      if (now - told > 100) { told = now; cb.current.onTick?.(room); }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      watch.disconnect();
      for (const [k, f] of Object.entries(on)) el.removeEventListener(k, f);
      input?.dispose();
      view.dispose();
      api.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={host} className="lr-view" tabIndex={0} role="application" aria-label={label} />;
}
