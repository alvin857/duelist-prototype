import { useEffect, useState } from 'react';
import { keyBindings, keyLabel } from '../game/keys.js';

// First-launch tutorial (CrazyGames build only, App.jsx): a few quick cards on the keys and on
// weapons' attacks, specials and the barrier, with Skip on every card. It reads the live key
// bindings; touch screens get the on-screen controls. Remembered per device; finishing it also
// counts as having seen the controls card, so the first match starts straight away.
const SEEN = 'seenTutorial';
export const tutorialSeen = () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return true; } };
const markSeen = (finished) => {
  try {
    localStorage.setItem(SEEN, '1');
    if (finished) localStorage.setItem('seenControls', '1');
  } catch { /* private window: shown again next time */ }
};

const Keys = ({ codes }) => codes.slice(0, 2).map((c, i) => <span key={c}>{i > 0 && <i> or </i>}<kbd>{keyLabel(c)}</kbd></span>);

function steps(touch, classic) {
  const k = keyBindings()[0];
  const goal = { icon: '🏆', title: 'Welcome, fighter!', body: <p>Knock your rivals <b>off the stage</b> or <b>out of HP</b> to win the round. Win enough rounds and the match is yours.</p> };
  const weapons = { icon: '⚔️', title: 'Pick your weapon', body: <p>Every weapon fights differently and has <b>its own special</b>. Choose yours in Match setup, and look through them all under <b>Weapons</b> on the main menu.</p> };
  if (touch && classic) {
    return [goal,
      { icon: '🕹️', title: 'Move', body: <p>Drag the <b>stick</b> to swing your weapon hand; your body follows. Hold it <b>up</b> to jump.</p> },
      { icon: '★', title: 'Ability and shield', body: <p>Tap <b>★</b> to fire your weapon’s ability; it recharges after each use. Hold the stick <b>down</b> to shield.</p> },
      weapons];
  }
  if (touch) {
    return [goal,
      { icon: '🕹️', title: 'Move and jump', body: <p>Use the <b>left stick</b> to move. Push it <b>up</b> to jump.</p> },
      { icon: '🎯', title: 'Aim and attack', body: <p>Drag the <b>right stick</b> to aim and attack. Tap it to hit the nearest foe.</p> },
      { icon: '★', title: 'Special and barrier', body: <p>Tap <b>★</b> for your weapon’s special; its bar under your HP shows when it’s ready again. Hold the left stick <b>down</b> to raise a barrier that blocks hits.</p> },
      weapons];
  }
  if (classic) {
    return [goal,
      { icon: '🏃', title: 'Move and jump', body: <dl className="tu-keys"><dt>Move</dt><dd><Keys codes={k.left} /><Keys codes={k.right} /></dd><dt>Jump</dt><dd><Keys codes={k.jump} /></dd></dl>, note: 'Moving and jumping drag your weapon around: swing it into your rivals.' },
      { icon: '★', title: 'Ability and shield', body: <dl className="tu-keys"><dt>Ability</dt><dd><Keys codes={k.primary} /><i> or </i><kbd>Left click</kbd></dd><dt>Shield</dt><dd><i>hold </i><Keys codes={k.down} /></dd></dl>, note: 'Your ability recharges after each use.' },
      weapons];
  }
  return [goal,
    { icon: '🏃', title: 'Move and jump', body: <dl className="tu-keys"><dt>Move</dt><dd><Keys codes={k.left} /><Keys codes={k.right} /></dd><dt>Jump</dt><dd><Keys codes={k.jump} /></dd></dl> },
    { icon: '🎯', title: 'Aim and attack', body: <dl className="tu-keys"><dt>Aim</dt><dd><kbd>Mouse</kbd></dd><dt>Attack</dt><dd><kbd>Left click</kbd><i> or </i><Keys codes={k.primary} /></dd></dl> },
    { icon: '★', title: 'Special ability', body: <dl className="tu-keys"><dt>Special</dt><dd><Keys codes={k.special} /></dd></dl>, note: 'Each weapon’s special is named on your card at the bottom of the screen; its bar shows when it’s ready again.' },
    { icon: '🛡️', title: 'Barrier', body: <dl className="tu-keys"><dt>Barrier</dt><dd><i>hold </i><kbd>Right click</kbd><i> or </i><Keys codes={k.down} /></dd>{k.emote?.length ? <><dt>Emote</dt><dd><Keys codes={k.emote} /></dd></> : null}</dl>, note: 'Hold it to block incoming hits.' },
    weapons];
}

export default function Tutorial({ touch, classic, onClose }) {
  const [i, setI] = useState(0);
  const list = steps(touch, classic);
  const last = i === list.length - 1;
  const done = (finished) => { markSeen(finished); onClose(); };
  const next = () => (last ? done(true) : setI(i + 1));
  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Escape') { e.preventDefault(); done(false); }
      else if (e.code === 'Enter' || e.code === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.code === 'ArrowLeft' && i > 0) { e.preventDefault(); setI(i - 1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const s = list[i];
  return (
    <div className="sl-overlay tu-overlay">
      <div className="sl-panel sl-modal tu-card" role="dialog" aria-label="Tutorial">
        <button className="tu-skip" onClick={() => done(false)}>Skip</button>
        <span className="sl-kicker">How to play · {i + 1}/{list.length}</span>
        <div className="tu-icon" aria-hidden="true">{s.icon}</div>
        <h2 className="sl-title">{s.title}</h2>
        <div className="tu-body" key={i}>{s.body}</div>
        {s.note && <p className="sl-note tu-note">{s.note}</p>}
        <div className="tu-dots" aria-hidden="true">{list.map((_, j) => <i key={j} className={j === i ? 'on' : ''} />)}</div>
        <div className="tu-nav">
          {i > 0 ? <button className="sl-btn" onClick={() => setI(i - 1)}>Back</button> : <span />}
          <button className="sl-btn primary" onClick={next} autoFocus>{last ? 'Let’s play!' : 'Next'}</button>
        </div>
        {!touch && last && <p className="tu-hint">Keys can be changed any time in Settings.</p>}
      </div>
    </div>
  );
}
