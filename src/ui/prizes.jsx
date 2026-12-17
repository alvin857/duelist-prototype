import { useEffect, useRef, useState } from 'react';
import { bake, paintCrate, paintWheel } from './prizeArt.js';
import { openScene } from './prizeScene.js';
import './prizes.css';

// The shop's crates and wheels (v39): their pictures on the cards, and the stage they open on.

function Art({ units, paint, deps, className }) {
  const ref = useRef(null);
  useEffect(() => {
    let live = true;
    const draw = () => {
      const c = ref.current;
      if (!live || !c) return;
      const px = Math.min(3, (Math.max(1, c.clientWidth) * Math.min(2, window.devicePixelRatio || 1)) / units[0]);
      c.width = Math.round(units[0] * px); c.height = Math.round(units[1] * px);
      c.getContext('2d').drawImage(bake(units, px, paint), 0, 0);
    };
    const sized = new ResizeObserver(draw); // (called at once, and whenever it's a new size)
    sized.observe(ref.current);
    return () => { live = false; sized.disconnect(); };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

export const CrateArt = ({ kind }) => <Art className="shop-box-art" units={[120, 110]} paint={(ctx) => paintCrate(ctx, kind)} deps={[kind]} />;

export function WheelArt({ wheel, odds }) {
  const part = (name) => <Art className={`wheel-${name}`} units={[200, 200]} paint={(ctx) => paintWheel(ctx, wheel, name, odds)} deps={[wheel, name, JSON.stringify(odds)]} />;
  return <div className="wheel">{part('disc')}{part('rim')}{part('pointer')}</div>;
}

// Plays an opening (prizeScene.js), then calls onDone and shows `prize`. Pressing it skips ahead.
// Without WebGL, or with reduced motion, the prize is simply shown on the `still` picture.
export function PrizeStage({ make, still, prize, onDone, label }) {
  const ref = useRef(null);
  const scene = useRef(null);
  const [state, setState] = useState('playing'); // 'playing' | 'plain' | 'done'
  useEffect(() => {
    let over = false, told = false;
    const done = () => { if (over || told) return; told = true; clearTimeout(late); setState((s) => (s === 'plain' ? s : 'done')); onDone(ref.current); };
    const plain = () => { if (over || told) return; setState('plain'); done(); };
    const late = setTimeout(plain, 12000); // whatever happens, you see what you got
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setTimeout(plain, 300); return () => { over = true; clearTimeout(late); }; }
    openScene(ref.current, make, done, () => over).then((s) => {
      if (over) s?.close(); else if (s) scene.current = s; else plain();
    }, (e) => { console.warn('[prizes]', e); plain(); });
    return () => { over = true; clearTimeout(late); scene.current?.close(); scene.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`prize-stage ${state}`} onClick={() => scene.current?.skip()} role="img" aria-label={label}>
      <div className="prize-canvas" ref={ref} />
      {state === 'plain' && <div className="prize-still">{still}</div>}
      {state !== 'playing' && prize}
    </div>
  );
}
