import { useState } from 'react';
import { COLORS } from '../game/engine.js';
import { CATEGORY_COLORS, SETS, WEAPONS } from '../game/weapons/index.js';
import { moveDamage } from '../game/weapons/damage.js';
import { TypeChips } from './AbilityBanner.jsx';
import { Modal, ScreenHeader } from './sleek.jsx';
import { WeaponPreview } from './Previews.jsx';
import StageMount from './stage/StageMount.jsx';
import WeaponBrowser from './WeaponBrowser.jsx';
import { useAccount } from '../account/account.js';

// Damage line under a move's description.
function Damage({ text }) {
  return text ? <div className="sl-dmg"><span>DMG</span>{text}</div> : null;
}

function Move({ color, name, meta, tags, desc, damage, outline = false }) {
  return (
    <div className="sl-move">
      <i className={`sl-dot ${outline ? 'primary' : ''}`} style={outline ? undefined : { background: color }} />
      <div>
        <div className="sl-move-head"><b style={color && !outline ? { color } : undefined}>{name}</b>{meta && <small>{meta}</small>}</div>
        {tags && <TypeChips tags={tags} />}
        {desc && <p>{desc}</p>}
        <Damage text={damage} />
      </div>
    </div>
  );
}

// Full description of one weapon: its moves (primary, special rotation, passive).
// action: buttons for the footer instead of Equip (the shop's Buy).
export function WeaponDetail({ weaponKey, onClose, onPick, action = null }) {
  const w = WEAPONS[weaponKey];
  const { kit } = w;
  const { owned } = useAccount();
  // A kit's own passive text replaces the weapon's (and covers its deflector).
  const passive = kit.passiveDesc ?? w.passiveDesc;
  const traits = [
    !kit.passiveDesc && kit.reflects && (typeof kit.reflects === 'function'
      ? 'Deflector: while Enlargement is up, the shield sends projectiles back as your own.'
      : 'Deflector: in arcade mode the blade sends projectiles back as your own.'),
    kit.kbTaken && `Sturdy: takes ${Math.round((1 - kit.kbTaken) * 100)}% less knockback.`,
    kit.laserSight && 'Laser sight shows exactly where you aim.',
  ].filter(Boolean);
  const order = kit.choose ? kit.chooseDesc ?? 'Which special fires depends on the situation.'
    : kit.specials.length < 2 ? ''
      : kit.order === 'cycle' ? 'Specials fire in this order; the next one is shown on your health bar.'
        : 'The special is picked at random each time it recharges; the next one is shown on your health bar.';
  return (
    <Modal onClose={onClose} className="sl-detail" label={w.name}>
      <div className="sl-detail-head" style={{ '--team': CATEGORY_COLORS[w.category] }}>
        <div className="sl-detail-art"><WeaponPreview weaponKey={weaponKey} color={COLORS[0]} /></div>
        <div className="sl-detail-title">
          <span className="sl-kicker">{w.category}{w.classic ? ' · classic' : ' · new'}{owned.has(weaponKey) ? '' : ' · locked'}</span>
          {SETS[w.set] && w.set !== 'classic' && w.set !== 'new' && <span className="sl-wset inline" style={{ '--set': SETS[w.set].color }}>{SETS[w.set].name}</span>}
          <h2>{w.name}</h2>
          <p>{w.summary}</p>
        </div>
        <button className="sl-x" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <div className="sl-moves-list">
        <Move outline name={kit.primary.none ? 'No primary' : kit.primary.name}
          meta={kit.primary.none ? 'left click does nothing' : `Primary · ${kit.primary.cooldown}s`}
          desc={kit.primary.desc} damage={moveDamage(w, kit.primary)} />
        {kit.specials.map((a, i) => (
          <Move key={a.id} color={a.color} name={a.name} tags={a.tags} desc={a.desc} damage={moveDamage(w, a)}
            meta={`Special${kit.specials.length > 1 && !kit.choose ? ` ${i + 1}/${kit.specials.length}` : ''} · ${a.cooldown}s`} />
        ))}
        {(passive || traits.length > 0) && (
          <div className="sl-move">
            <i className="sl-dot" style={{ background: '#a99fd6' }} />
            <div>
              <div className="sl-move-head"><b>Passive</b></div>
              {passive && <p>{passive}</p>}
              {traits.map((t) => <p key={t}>{t}</p>)}
            </div>
          </div>
        )}
        {order && <p className="sl-note">{order}</p>}
      </div>
      {(onPick || action) && (
        <div className="shop-actions">
          {action ?? <button className="sl-btn primary" onClick={() => onPick(weaponKey)}>Equip</button>}
        </div>
      )}
    </Modal>
  );
}

export default function Catalog({ onBack }) {
  const { owned } = useAccount(); // locked weapons show a padlock but can still be read about
  const [open, setOpen] = useState(null);
  const total = Object.keys(WEAPONS).length;
  return (
    <div className="screen sl-screen catalog-screen">
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Arsenal" title="Weapons"
        right={<span className="sl-count"><b>{owned.size}</b>/{total} unlocked</span>} />
      <WeaponBrowser color={COLORS[0]} onSelect={setOpen} stickyTop={0} owned={owned} />
      {open && <WeaponDetail weaponKey={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
