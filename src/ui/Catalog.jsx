import { useState } from 'react';
import { COLORS } from '../game/engine.js';
import { CATEGORY_COLORS, WEAPONS } from '../game/weapons/index.js';
import { moveDamage } from '../game/weapons/damage.js';
import { TypeChips } from './AbilityBanner.jsx';
import { HomeIcon } from './icons.jsx';
import { WeaponPreview } from './Previews.jsx';
import StageMount from './stage/StageMount.jsx';
import WeaponBrowser from './WeaponBrowser.jsx';
import { useAccount } from '../account/account.js';

// Damage line under a move's description.
function Damage({ text }) {
  return text ? <div className="ab-dmg"><span>DMG</span>{text}</div> : null;
}

// Full description of one weapon: its moves (primary, special rotation, passive).
export function WeaponDetail({ weaponKey, onClose, onPick }) {
  const w = WEAPONS[weaponKey];
  const { kit } = w;
  // A kit's own passive text replaces the weapon's (and covers its deflector).
  const passive = kit.passiveDesc ?? w.passiveDesc;
  const traits = [
    !kit.passiveDesc && kit.reflects && (typeof kit.reflects === 'function'
      ? 'Deflector: while Enlargement is up, the shield sends projectiles back as your own.'
      : 'Deflector: in arcade mode the blade sends projectiles back as your own.'),
    kit.kbTaken && `Sturdy: takes ${Math.round((1 - kit.kbTaken) * 100)}% less knockback.`,
    kit.laserSight && 'Laser sight shows exactly where you aim.',
  ].filter(Boolean);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="detail-card" onClick={(e) => e.stopPropagation()}>
        <div className="detail-head" style={{ '--cat': CATEGORY_COLORS[w.category] }}>
          <div className="detail-art"><WeaponPreview weaponKey={weaponKey} color={COLORS[0]} /></div>
          <div>
            <span className="cat-badge">{w.category}</span>
            {w.classic && <span className="cat-badge classic-badge">classic</span>}
            <h2>{w.name}</h2>
            <p className="detail-summary">{w.summary}</p>
          </div>
        </div>
        <div className="ability-list">
          <div className="ability-row">
            <span className="dot" style={{ background: '#c8ced8' }} />
            <div>
              <div className="ab-name">{kit.primary.none ? 'No primary' : kit.primary.name} <span className="ab-cd">{kit.primary.none ? 'left click does nothing' : `primary · ${kit.primary.cooldown}s`}</span></div>
              <div className="ab-desc">{kit.primary.desc}</div>
              <Damage text={moveDamage(w, kit.primary)} />
            </div>
          </div>
          {kit.specials.map((a, i) => (
            <div className="ability-row" key={a.id}>
              <span className="dot" style={{ background: a.color }} />
              <div>
                <div className="ab-name" style={{ color: a.color }}>
                  {a.name}
                  <span className="ab-cd">special{kit.specials.length > 1 && !kit.choose ? ` ${i + 1}/${kit.specials.length}` : ''} · {a.cooldown}s</span>
                </div>
                <TypeChips tags={a.tags} />
                <div className="ab-desc">{a.desc}</div>
                <Damage text={moveDamage(w, a)} />
              </div>
            </div>
          ))}
          {(passive || traits.length > 0) && (
            <div className="ability-row">
              <span className="dot" style={{ background: '#8a93a6' }} />
              <div>
                <div className="ab-name">Passive</div>
                {passive && <div className="ab-desc">{passive}</div>}
                {traits.map((t) => <div key={t} className="ab-desc">{t}</div>)}
              </div>
            </div>
          )}
          <p className="detail-select">
            {kit.choose ? kit.chooseDesc ?? 'Which special fires depends on the situation.'
              : kit.specials.length < 2 ? ''
                : kit.order === 'cycle' ? 'Specials fire in this order; the next one is shown in your ability panel.'
                  : 'The special is picked at random each time it recharges; the next one is shown in your ability panel.'}
          </p>
        </div>
        <div className="detail-actions">
          {onPick && <button className="tile tile-green" onClick={() => onPick(weaponKey)}><span className="tile-label">equip</span></button>}
          <button className="tile tile-slate" onClick={onClose}><span className="tile-label">close</span></button>
        </div>
      </div>
    </div>
  );
}

export default function Catalog({ onBack }) {
  const { owned } = useAccount(); // locked weapons show a padlock but can still be read about
  const [open, setOpen] = useState(null);
  return (
    <div className="screen catalog-screen">
      <StageMount backdrop={{ kind: 'select', accent: '#ffd34d' }} />
      <header className="topbar">
        <button className="icon-btn home" onClick={onBack} aria-label="Back to menu"><HomeIcon /></button>
        <div className="screen-title">weapons</div>
      </header>
      <WeaponBrowser color={COLORS[0]} onSelect={setOpen} stickyTop={96} owned={owned} />
      {open && <WeaponDetail weaponKey={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
