import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { mountStage, onStageReady, setBackdrop, stageReady, unmountStage } from './stage.js';

// Hosts the shared PixiJS UI stage canvas inside the current screen (behind its DOM content) and
// picks the backdrop. backdrop: { kind: 'menu' | 'select' | 'none', accent, slots }.
export default function StageMount({ backdrop }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    mountStage(el);
    return () => unmountStage(el);
  }, []);
  const key = JSON.stringify(backdrop ?? null);
  useEffect(() => { setBackdrop(backdrop ?? { kind: 'none' }); }, [key]);
  return <div ref={ref} className="stage-mount" aria-hidden="true" />;
}

// Re-renders when the stage becomes ready (so the DOM fallbacks can step aside).
export function useStageReady() {
  const [ready, setReady] = useState(stageReady);
  useEffect(() => onStageReady(() => setReady(stageReady())), []);
  return ready;
}
