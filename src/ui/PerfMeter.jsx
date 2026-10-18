import { useEffect, useRef } from 'react';

// Settings → Interface → FPS and ping: frames per second over the last half second (counted with
// its own animation frames, so it shows what the screen actually gets), and the ping online.
// Updated by writing the text directly, so the counter doesn't re-render the game screen.
export default function PerfMeter({ ping = null }) {
  const ref = useRef(null);
  const pingRef = useRef(ping);
  pingRef.current = ping;
  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      frames++;
      if (now - last < 500) return;
      const fps = Math.round((frames * 1000) / (now - last));
      frames = 0;
      last = now;
      const p = pingRef.current;
      if (ref.current) ref.current.textContent = `${fps} FPS${p === null || p === undefined ? '' : ` · ${Math.round(p)} ms`}`;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div ref={ref} className="io-perf" aria-live="off">– FPS</div>;
}
