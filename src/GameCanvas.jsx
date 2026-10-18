import { useEffect, useRef } from 'react';
import { Engine } from './game/engine.js';
import { FIXED_DT } from './game/constants.js';
import { createInput } from './game/input.js';
import { worldToScreen } from './game/render.js';
import { drainSounds } from './audio/play.js';
import { GameView } from './render/GameView.js';
import { Interpolator } from './render/interp.js';
import { setHudSource, stageReady } from './ui/stage/stage.js';

// Fixed-timestep loop: physics at 50 Hz (Unity's 0.02 s FixedUpdate), rendering at display rate
// through a GameView (PixiJS, or Canvas 2D as the fallback), interpolated between physics steps.
// local: indices of human-controlled players (input slots 0..n-1 map onto them in order).
// background: a silent, input-free match (the main menu backdrop).
// engineRef (optional) is pointed at the running Engine (the coin stats are read from it).
export default function GameCanvas({ config, onEvent, paused, touchRef, local = [0], touch = false, background = false, engineRef }) {
  const hostRef = useRef(null);
  const onEventRef = useRef(onEvent);
  const pausedRef = useRef(paused);
  onEventRef.current = onEvent;
  pausedRef.current = paused;

  useEffect(() => {
    const host = hostRef.current;
    const view = new GameView(host);
    const interp = new Interpolator();
    const engine = new Engine({ ...config, onEvent: (e) => onEventRef.current?.(e) });
    if (engineRef) engineRef.current = engine;
    const screenPos = (i) => {
      const p = engine.players[local[i]];
      if (!p) return null;
      const s = worldToScreen(engine, p.center);
      const r = host.getBoundingClientRect();
      return s && { x: s.x + r.left, y: s.y + r.top, scale: engine.screen?.scale };
    };
    const input = background ? { read: () => [], dispose() {} } : createInput({ touch: touchRef, screenPos, target: host });
    let raf = 0;
    let last = performance.now();
    let acc = 0;

    // Damage plates on the PixiJS stage read the engine directly every frame.
    if (!background) setHudSource({ world: () => engine, goal: () => engine.goal, local, top: touch });

    const frame = (now) => {
      // Scheduled first so one failed frame can't stop the game loop.
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!pausedRef.current) {
        acc += dt;
        while (acc >= FIXED_DT) {
          const read = input.read(local.length);
          const inputs = [];
          local.forEach((slot, i) => { inputs[slot] = read[i]; });
          interp.capture(engine);
          engine.step(inputs);
          acc -= FIXED_DT;
        }
      }
      if (background) engine.sounds.length = 0; else drainSounds(engine);
      view.render(interp.view(engine, acc / FIXED_DT), { local, panelTop: touch, names: !background, plates: !background && stageReady() });
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      input.dispose();
      view.dispose();
      if (!background) setHudSource(null);
    };
  }, [config, touchRef, local.join(), touch, background]);

  return <div ref={hostRef} className="game-view" />;
}
