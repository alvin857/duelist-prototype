import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { mountStage, onStageReady, stageReady, unmountStage } from './stage.js';

// Hosts the shared PixiJS UI stage canvas inside the current screen (behind its DOM content).
export default function StageMount() {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    mountStage(el);
    return () => unmountStage(el);
  }, []);
  return <div ref={ref} className="stage-mount" aria-hidden="true" />;
}

// Re-renders when the stage becomes ready (so the DOM fallbacks can step aside).
export function useStageReady() {
  const [ready, setReady] = useState(stageReady);
  useEffect(() => onStageReady(() => setReady(stageReady())), []);
  return ready;
}
