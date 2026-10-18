import { useLayoutEffect, useRef, useState } from 'react';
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
  return (
    <div className="overlay picker-overlay" onClick={onClose}>
      <div className="picker" onClick={(e) => e.stopPropagation()} style={{ '--team': color }}>
        <div className="picker-head" ref={headRef}>
          <span className="picker-title">{title}</span>
          <button className="picker-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <WeaponBrowser color={color} current={current} randomOn={randomOn} onSelect={onPick} onRandom={onRandom} stickyTop={headH - 8} owned={owned} lockPick onLocked={onLocked} />
      </div>
    </div>
  );
}
