import { useState } from 'react';
import { CATEGORY_COLORS, WEAPONS, WEAPON_KEYS } from '../game/weapons/index.js';
import { RandomPreview, WeaponPreview } from './Previews.jsx';

// Weapon selection menu: category tabs + a grid of every weapon; tapping one equips it.
// Dots show the weapon's special moves in their colours.
// onRandom: show a "Random" card (a new random weapon every round); randomOn marks it selected.
export default function WeaponPicker({ title, current, color, onPick, onClose, onRandom, randomOn = false }) {
  const [cat, setCat] = useState(WEAPONS[current]?.category ?? 'melee');
  const keys = WEAPON_KEYS.filter((k) => WEAPONS[k].category === cat);
  return (
    <div className="overlay picker-overlay" onClick={onClose}>
      <div className="picker" onClick={(e) => e.stopPropagation()} style={{ '--team': color }}>
        <div className="picker-head">
          <span className="picker-title">{title}</span>
          <button className="picker-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="cat-tabs">
          {['melee', 'ranged', 'special'].map((c) => (
            <button key={c} className={`cat-tab ${cat === c ? 'on' : ''}`} style={{ '--cat': CATEGORY_COLORS[c] }} onClick={() => setCat(c)}>
              {c} <span>{WEAPON_KEYS.filter((k) => WEAPONS[k].category === c).length}</span>
            </button>
          ))}
        </div>
        <div className="catalog-grid picker-grid">
          {onRandom && (
            <button className={`catalog-card random-card ${randomOn ? 'current' : ''}`} onClick={onRandom}>
              <div className="catalog-art"><RandomPreview /></div>
              <div className="catalog-name">Random</div>
              <div className="catalog-dots"><span style={{ background: '#ffffff' }} /></div>
            </button>
          )}
          {keys.map((k) => (
            <button key={k} className={`catalog-card ${k === current && !randomOn ? 'current' : ''}`} onClick={() => onPick(k)}>
              <div className="catalog-art"><WeaponPreview weaponKey={k} color={color} /></div>
              <div className="catalog-name">{WEAPONS[k].name}</div>
              <div className="catalog-dots">{WEAPONS[k].kit.specials.map((a) => <span key={a.id} style={{ background: a.color }} />)}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
