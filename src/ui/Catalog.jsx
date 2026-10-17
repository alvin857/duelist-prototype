import { useState } from 'react';
import { COLORS } from '../game/engine.js';
import { CATEGORY_COLORS, WEAPONS, WEAPON_KEYS } from '../game/weapons/index.js';
import { TypeChips } from './AbilityBanner.jsx';
import { HomeIcon } from './icons.jsx';
import { WeaponPreview } from './Previews.jsx';
import StageMount from './stage/StageMount.jsx';

const SELECT_TEXT = {
  single: 'Single ability',
  random: 'Random ability each recharge',
  cycle: 'Abilities cycle in a fixed order',
  timed: 'Re-rolls its ability every few seconds',
  aim: 'Ability depends on aim and airborne state',
  manual: 'Ability unlocks under a condition',
};

// Full description of one weapon: its arcade moves (primary, special rotation, passive) and, on
// the second tab, the original one-button abilities used by the classic controls.
export function WeaponDetail({ weaponKey, onClose, onPick }) {
  const w = WEAPONS[weaponKey];
  const [tab, setTab] = useState('arcade');
  const { kit } = w;
  const traits = [
    kit.reflects && (typeof kit.reflects === 'function'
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
            <h2>{w.name}</h2>
            <p className="detail-summary">{w.summary}</p>
          </div>
        </div>
        <div className="chips detail-tabs">
          <button className={`chip ${tab === 'arcade' ? 'on' : ''}`} onClick={() => setTab('arcade')}>arcade moves</button>
          <button className={`chip ${tab === 'classic' ? 'on' : ''}`} onClick={() => setTab('classic')}>classic abilities</button>
        </div>
        {tab === 'arcade' ? (
          <div className="ability-list">
            <div className="ability-row">
              <span className="dot" style={{ background: '#c8ced8' }} />
              <div>
                <div className="ab-name">{kit.primary.name} <span className="ab-cd">primary · {kit.primary.cooldown}s</span></div>
                <div className="ab-desc">{kit.primary.desc}</div>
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
                </div>
              </div>
            ))}
            {(w.passiveDesc || traits.length > 0) && (
              <div className="ability-row">
                <span className="dot" style={{ background: '#8a93a6' }} />
                <div>
                  <div className="ab-name">Passive</div>
                  {w.passiveDesc && <div className="ab-desc">{w.passiveDesc}</div>}
                  {traits.map((t) => <div key={t} className="ab-desc">{t}</div>)}
                </div>
              </div>
            )}
            <p className="detail-select">
              {kit.choose ? 'Which special fires depends on the situation: Slam Dunk when airborne and aiming up, Dribble Quake when an enemy is close or you aim down, otherwise Bounce Pass.'
                : kit.specials.length < 2 ? ''
                  : kit.order === 'cycle' ? 'Specials fire in this order; the next one is shown in the corner.'
                    : 'The special is picked at random each time it recharges; the next one is shown in the corner.'}
            </p>
          </div>
        ) : (
          <div className="ability-list">
            {w.abilities.length > 0 && <p className="detail-select">{SELECT_TEXT[w.select]}</p>}
            {w.primary && (
              <div className="ability-row">
                <span className="dot" style={{ background: '#c8ced8' }} />
                <div>
                  <div className="ab-name">{w.primary.name} <span className="ab-cd">normal attack · {w.primary.cooldown}s</span></div>
                  <div className="ab-desc">Fires on release whenever no special ability is ready.</div>
                </div>
              </div>
            )}
            {[...w.abilities, ...(w.chanceAbilities ?? [])].map((a) => (
              <div className="ability-row" key={a.id}>
                <span className="dot" style={{ background: a.color }} />
                <div>
                  <div className="ab-name" style={{ color: a.color }}>
                    {a.name}{a.cooldown ? <span className="ab-cd">cooldown {a.cooldown}s</span> : <span className="ab-cd">random chance</span>}
                  </div>
                  <TypeChips tags={a.tags} />
                  <div className="ab-desc">{a.desc}</div>
                </div>
              </div>
            ))}
            {!w.abilities.length && !w.chanceAbilities && <p className="ab-desc">No active ability: everything happens through its normal attack.</p>}
          </div>
        )}
        <div className="detail-actions">
          {onPick && <button className="tile tile-green" onClick={() => onPick(weaponKey)}><span className="tile-label">equip</span></button>}
          <button className="tile tile-slate" onClick={onClose}><span className="tile-label">close</span></button>
        </div>
      </div>
    </div>
  );
}

export default function Catalog({ onBack }) {
  const [cat, setCat] = useState('melee');
  const [open, setOpen] = useState(null);
  const keys = WEAPON_KEYS.filter((k) => WEAPONS[k].category === cat);
  return (
    <div className="screen catalog-screen">
      <StageMount backdrop={{ kind: 'select', accent: CATEGORY_COLORS[cat] }} />
      <header className="topbar">
        <button className="icon-btn home" onClick={onBack} aria-label="Back to menu"><HomeIcon /></button>
        <div className="screen-title">weapons</div>
      </header>
      <div className="cat-tabs">
        {['melee', 'ranged', 'special'].map((c) => (
          <button key={c} className={`cat-tab ${cat === c ? 'on' : ''}`} style={{ '--cat': CATEGORY_COLORS[c] }} onClick={() => setCat(c)}>
            {c} <span>{WEAPON_KEYS.filter((k) => WEAPONS[k].category === c).length}</span>
          </button>
        ))}
      </div>
      <div className="catalog-grid">
        {keys.map((k) => (
          <button key={k} className="catalog-card" onClick={() => setOpen(k)}>
            <div className="catalog-art"><WeaponPreview weaponKey={k} color={COLORS[0]} /></div>
            <div className="catalog-name">{WEAPONS[k].name}</div>
            <div className="catalog-dots">{WEAPONS[k].kit.specials.map((a) => <span key={a.id} style={{ background: a.color }} />)}</div>
          </button>
        ))}
      </div>
      {open && <WeaponDetail weaponKey={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
