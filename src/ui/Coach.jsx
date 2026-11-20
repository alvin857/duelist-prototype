import { useEffect, useRef, useState } from 'react';
import { keyBindings, keyLabel } from '../game/keys.js';

// First-launch tutorial (CrazyGames build only, App.jsx): a new player starts straight in a match
// against an Easy CPU, with a coach bubble on screen teaching one control at a time. Each step moves
// on when they do it (read from player 1's input, engine.watchInput); the CPU stands still until the
// lessons are done (engine.botsHeld), then the coach says to win and steps aside. Skip ends it at
// any point. It reads the live key bindings; touch screens get the on-screen controls.
// Remembered per device once it ends (finished, skipped or left).
const SEEN = 'seenTutorial';
export const tutorialSeen = () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return true; } };
export const markTutorialSeen = () => { try { localStorage.setItem(SEEN, '1'); localStorage.setItem('seenControls', '1'); } catch { /* private window */ } };

const Keys = ({ codes }) => codes.slice(0, 2).map((c, i) => <span key={c}>{i > 0 && <i> or </i>}<kbd>{keyLabel(c)}</kbd></span>);
const Or = () => <i> or </i>;

// Each step: what to say, and done(input, state) → true once they've done it. `hold` counts
// seconds the input has been held (state.t), for moving and the barrier.
function lessons(touch, classic) {
  const k = keyBindings()[0];
  const moved = (inp) => Math.abs(inp.x ?? 0) > 0.3;
  if (classic) {
    return [
      { title: 'Swing your weapon', text: touch ? <>Drag the <b>stick</b>: your weapon hand follows it, and your body after.</> : <>Press <Keys codes={k.left} /> and <Keys codes={k.right} />: your weapon swings as you move.</>, hold: 0.6, done: moved },
      { title: 'Jump', text: touch ? <>Hold the stick <b>up</b> to jump.</> : <>Press <Keys codes={k.jump} /> to jump.</>, done: (inp) => inp.jump },
      { title: 'Use your ability', text: touch ? <>Tap <b>★</b> to fire your weapon’s ability.</> : <>Press <Keys codes={k.primary} /><Or /><kbd>Left click</kbd> to fire your weapon’s ability.</>, done: (inp) => inp.ability },
      { title: 'Shield', text: touch ? <>Hold the stick <b>down</b> to shield.</> : <>Hold <Keys codes={k.down} /> to raise your shield.</>, hold: 0.3, done: (inp) => inp.down || (inp.y ?? 0) < -0.6 },
    ];
  }
  return [
    { title: 'Move', text: touch ? <>Push the <b>left stick</b> left and right to run.</> : <>Press <Keys codes={k.left} /> and <Keys codes={k.right} /> to run.</>, hold: 0.6, done: moved },
    { title: 'Jump', text: touch ? <>Push the <b>left stick up</b> to jump.</> : <>Press <Keys codes={k.jump} /> to jump.</>, done: (inp) => inp.jump },
    { title: 'Attack', text: touch ? <>Drag the <b>right stick</b> to aim and attack, or tap it to hit the nearest foe.</> : <>Aim with the <kbd>Mouse</kbd> and attack with <kbd>Left click</kbd><Or /><Keys codes={k.primary} />.</>, done: (inp) => inp.primary },
    { title: 'Special ability', text: touch ? <>Tap <b>★</b> for your weapon’s special. Every weapon has its own; the bar under your HP shows when it’s ready again.</> : <>Press <Keys codes={k.special} /> for your weapon’s special. Every weapon has its own; the bar under your HP shows when it’s ready again.</>, done: (inp) => inp.special },
    { title: 'Barrier', text: touch ? <>Hold the left stick <b>down</b> to raise a barrier that blocks hits.</> : <>Hold <kbd>Right click</kbd><Or /><Keys codes={k.down} /> to raise a barrier that blocks hits.</>, hold: 0.3, done: (inp) => inp.down },
  ];
}

export default function Coach({ engineRef, touch, classic, hidden, onDone }) {
  const [list] = useState(() => lessons(touch, classic));
  const [step, setStep] = useState(0);
  const [nice, setNice] = useState(false); // a beat of "Nice!" between steps
  const st = useRef({ step: 0, t: 0, last: 0, wait: false });
  const finishing = step >= list.length;

  // Watch player 1's input on whichever engine is running (a rematch makes a new one), and hold
  // the CPU still until the lessons are done.
  useEffect(() => {
    let raf = 0;
    let engine = null;
    const watch = (inp) => {
      const s = st.current;
      if (s.wait || s.step >= list.length) return;
      const now = performance.now() / 1000;
      const dt = Math.min(0.1, now - (s.last || now));
      s.last = now;
      const l = list[s.step];
      if (!l.done(inp)) { if (!l.hold) s.t = 0; return; }
      s.t += dt;
      if (l.hold && s.t < l.hold) return;
      s.wait = true; s.t = 0;
      setNice(true);
      setTimeout(() => { s.step += 1; s.wait = false; s.last = 0; setNice(false); setStep(s.step); }, 700);
    };
    const tick = () => {
      const e = engineRef.current;
      if (e !== engine) {
        if (engine) { engine.watchInput = null; engine.botsHeld = false; }
        engine = e;
      }
      if (engine) { engine.watchInput = watch; engine.botsHeld = st.current.step < list.length; }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(raf); if (engine) { engine.watchInput = null; engine.botsHeld = false; } };
  }, []);

  // The lessons are done: the CPU fights back; the coach goes after a few seconds.
  useEffect(() => {
    if (!finishing) return undefined;
    markTutorialSeen();
    const t = setTimeout(onDone, 4500);
    return () => clearTimeout(t);
  }, [finishing]);

  const skip = () => { markTutorialSeen(); onDone(); };
  if (hidden) return null;
  const l = list[step];
  return (
    <div className={`coach${finishing ? ' coach-go' : ''}`} role="status" aria-live="polite">
      <div className="coach-head">
        <span className="coach-kicker">{finishing ? 'Tutorial complete' : `Tutorial · ${step + 1}/${list.length}`}</span>
        {!finishing && <button className="coach-skip" onClick={skip} onPointerDown={(e) => e.stopPropagation()}>Skip tutorial</button>}
      </div>
      {finishing ? (
        <div className="coach-body" key="go">
          <b className="coach-title">Now win the match!</b>
          <p>Knock the CPU off the stage or out of HP. Good luck!</p>
        </div>
      ) : (
        <div className="coach-body" key={step}>
          <b className="coach-title">{nice ? 'Nice!' : l.title}</b>
          <p className={nice ? 'coach-dim' : ''}>{l.text}</p>
        </div>
      )}
      {!finishing && <div className="coach-dots" aria-hidden="true">{list.map((_, j) => <i key={j} className={j < step || (j === step && nice) ? 'done' : j === step ? 'on' : ''} />)}</div>}
    </div>
  );
}
