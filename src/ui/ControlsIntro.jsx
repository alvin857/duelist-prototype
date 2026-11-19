import { useEffect } from 'react';
import { keyBindings, keyLabel } from '../game/keys.js';

// Controls card (v23): shown over a first-time player's first match (the match waits until it's
// closed), and from the pause menu. It reads the live key bindings, so rebound keys show as bound;
// touch screens get the on-screen controls instead. Remembered per device in localStorage.
const SEEN = 'seenControls';
export const controlsSeen = () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* private window: show again next time */ } };

const Keys = ({ codes }) => codes.slice(0, 2).map((c, i) => <span key={c}>{i > 0 && <i> or </i>}<kbd>{keyLabel(c)}</kbd></span>);

function KeyboardRows({ player, mouse, classic }) {
  const k = keyBindings()[player];
  const rows = [
    ['Move', <Keys codes={k.left} />, <Keys codes={k.right} />],
    ['Jump', <Keys codes={k.jump} />],
  ];
  if (classic) {
    rows.push(['Swing', <span>Move and jump keys drag your weapon</span>]);
    rows.push(['Ability', <Keys codes={k.primary} />, mouse ? <span><i>or </i><kbd>Left click</kbd></span> : null]);
    rows.push(['Shield', <span><i>hold </i><Keys codes={k.down} /></span>]);
  } else {
    if (mouse) rows.push(['Aim', <kbd>Mouse</kbd>]);
    rows.push(['Attack', mouse ? <kbd>Left click</kbd> : null, <Keys codes={k.primary} />]);
    rows.push(['Special', <Keys codes={k.special} />]);
    rows.push(['Barrier', <span><i>hold </i>{mouse ? <><kbd>Right click</kbd><i> or </i></> : null}<Keys codes={k.down} /></span>]);
  }
  if (k.emote?.length) rows.push(['Emote', <Keys codes={k.emote} />]); // v36: rebindable (P1)
  return (
    <dl className="ci-rows">
      {rows.map(([what, ...how]) => (
        <div key={what}><dt>{what}</dt><dd>{how.filter(Boolean).map((h, i) => <span key={i} className="ci-how">{h}</span>)}</dd></div>
      ))}
    </dl>
  );
}

function TouchRows({ classic }) {
  const rows = classic ? [
    ['Stick', 'Drag your weapon hand; your body follows'],
    ['Jump', 'Hold the stick up'],
    ['Shield', 'Hold the stick down'],
    ['★', 'Fire your weapon’s ability'],
  ] : [
    ['Left stick', 'Move · push up to jump'],
    ['Barrier', 'Hold the left stick down'],
    ['Right stick', 'Aim and attack · tap to hit the nearest foe'],
    ['★', 'Your weapon’s special'],
  ];
  return <dl className="ci-rows ci-touch">{rows.map(([what, how]) => <div key={what}><dt>{what}</dt><dd>{how}</dd></div>)}</dl>;
}

export default function ControlsIntro({ touch, classic, twoPlayer, onClose }) {
  const close = () => { markSeen(); onClose(); };
  useEffect(() => {
    const onKey = (e) => { if (e.code === 'Enter' || e.code === 'Escape') { e.preventDefault(); close(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="sl-overlay ci-overlay">
      <div className={`sl-panel sl-modal ci-card${twoPlayer && !touch ? ' ci-two' : ''}`} role="dialog" aria-label="Controls">
        <span className="sl-kicker">How to play</span>
        <h2 className="sl-title">Controls</h2>
        {touch ? <TouchRows classic={classic} /> : twoPlayer ? (
          <div className="ci-cols">
            <section><h3 className="ci-p1">Player 1</h3><KeyboardRows player={0} mouse classic={classic} /></section>
            <section><h3 className="ci-p2">Player 2</h3><KeyboardRows player={1} classic={classic} /></section>
          </div>
        ) : <KeyboardRows player={0} mouse classic={classic} />}
        <p className="sl-note ci-note">Knock your rivals off the stage or out of HP to win the round.{touch ? '' : ' Keys can be changed in Settings.'}</p>
        <button className="sl-btn primary ci-go" onClick={close} autoFocus>Got it!</button>
      </div>
    </div>
  );
}
