import { useEffect, useRef } from 'react';
import { Engine } from './game/engine.js';
import { FIXED_DT } from './game/constants.js';
import { createInput } from './game/input.js';
import { render, worldToScreen } from './game/render.js';

// Fixed-timestep loop: physics at 50 Hz (Unity's 0.02 s FixedUpdate), rendering at display rate.
// local: indices of human-controlled players (input slots 0..n-1 map onto them in order).
export default function GameCanvas({ config, onEvent, paused, touchRef, local = [0], touch = false }) {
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
      return s && { x: s.x + r.left, y: s.y + r.top };
    };
    const input = createInput({ touch: touchRef, screenPos, target: canvas });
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

    const frame = (now) => {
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
      render(ctx, engine, canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1, { local, panelTop: touch });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      input.dispose();
    };
  }, [config, touchRef, local.join(), touch]);

  return <canvas ref={canvasRef} className="game-canvas" />;
}
