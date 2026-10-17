import { useEffect, useRef } from 'react';
import { Engine } from './game/engine.js';
import { FIXED_DT } from './game/constants.js';
import { createInput } from './game/input.js';
import { render, worldToScreen } from './game/render.js';
import { drainSounds } from './audio/play.js';
import { setHudSource, stageReady } from './ui/stage/stage.js';

// Fixed-timestep loop: physics at 50 Hz (Unity's 0.02 s FixedUpdate), rendering at display rate.
// local: indices of human-controlled players (input slots 0..n-1 map onto them in order).
// background: a silent, input-free match (the main menu backdrop).
export default function GameCanvas({ config, onEvent, paused, touchRef, local = [0], touch = false, background = false }) {
  const canvasRef = useRef(null);
  const onEventRef = useRef(onEvent);
  const pausedRef = useRef(paused);
  onEventRef.current = onEvent;
  pausedRef.current = paused;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const engine = new Engine({ ...config, onEvent: (e) => onEventRef.current?.(e) });
    const screenPos = (i) => {
      const p = engine.players[local[i]];
      if (!p) return null;
      const s = worldToScreen(engine, p.center);
      const r = canvas.getBoundingClientRect();
      return s && { x: s.x + r.left, y: s.y + r.top, scale: engine.screen?.scale };
    };
    const input = background ? { read: () => [], dispose() {} } : createInput({ touch: touchRef, screenPos, target: canvas });
    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
    };
    resize();
    window.addEventListener('resize', resize);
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
          engine.step(inputs);
          acc -= FIXED_DT;
        }
      }
      if (background) engine.sounds.length = 0; else drainSounds(engine);
      render(ctx, engine, canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1, { local, panelTop: touch, names: !background, plates: !background && stageReady() });
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      input.dispose();
      if (!background) setHudSource(null);
    };
  }, [config, touchRef, local.join(), touch, background]);

  return <canvas ref={canvasRef} className="game-canvas" />;
}
