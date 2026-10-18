import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import WeaponBrowser from './WeaponBrowser.jsx';

// Weapon selection menu: every weapon with search and filters (WeaponBrowser); tapping one equips
// it. onRandom: show a "Random" card (a new random weapon every round); randomOn marks it selected.
// owned: limit picks to these weapons (the rest show locked; onLocked(key) when one is pressed).
export default function WeaponPicker({ title, current, color, onPick, onClose, onRandom, randomOn = false, owned = null, onLocked }) {
  // The search / filter column pins just under the (pinned) header, whatever height it wraps to.
  const headRef = useRef(null);
  const [headH, setHeadH] = useState(62);
  useLayoutEffect(() => {
    const el = headRef.current;
    const measure = () => setHeadH(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <div className="sl-overlay top" onClick={onClose}>
      <div className="sl-panel sl-picker" onClick={(e) => e.stopPropagation()} style={{ '--team': color }} role="dialog" aria-label={title}>
        <header className="sl-picker-head" ref={headRef}>
          <div>
            <span className="sl-kicker">Choose a weapon</span>
            <h2 className="sl-title">{title}</h2>
          </div>
          <button className="sl-x" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <WeaponBrowser color={color} current={current} randomOn={randomOn} onSelect={onPick} onRandom={onRandom} stickyTop={headH} owned={owned} lockPick onLocked={onLocked} />
      </div>
    </div>
  );
}
