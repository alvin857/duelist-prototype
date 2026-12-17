import { useEffect, useRef, useState } from 'react';
import { COLORS } from '../game/engine.js';
import { Range } from '../game/range.js';
import { moveDamage } from '../game/weapons/damage.js';
import { SETS, WEAPONS } from '../game/weapons/index.js';
import { buy, useAccount } from '../account/account.js';
import { WEAPON_PRICE } from '../game/cosmetics/catalog.js';
import { TypeChips } from './AbilityBanner.jsx';
import { weaponPassives } from './Catalog.jsx';
import { BuyButton } from './Shop.jsx';
import RoomView from './RoomView.jsx';
import { ScreenHeader, Seg } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';
import WeaponBrowser from './WeaponBrowser.jsx';

// The Weapons screen (v37): a locker room with a testing range. Three panels, edge to edge:
//   range     a live room where you fight a dummy with the weapon you've picked (owned or not)
//   bench     its moves: pressing one makes your fighter use it on the dummy, and explains it
//   lockers   every weapon (WeaponBrowser)

const Stat = ({ label, children, hot = false }) => <div className={hot ? 'hot' : ''}><dt>{label}</dt><dd>{children}</dd></div>;

export default function LockerRoom({ onBack, touch, equipped, onEquip }) {
  const a = useAccount();
  const { owned } = a;
  const [weapon, setWeapon] = useState(equipped);
  const [move, setMove] = useState(-1); // shown on the bench: -1 primary, 0.. specials, 'passive'
  const [fired, setFired] = useState(null); // { i, ok, n }: the last move tried, for its flash
  const [dummy, setDummy] = useState('still');
  const [noCooldown, setNoCooldown] = useState(false);
  const [stats, setStats] = useState(null);
  const api = useRef(null);
  const root = useRef(null);
  const tick = (range) => { const { ab } = range.players[0]; setStats({ ...range.readout, wait: ab.cd > 0 ? ab.cd / (ab.cdMax || ab.cd) : 0 }); };
  // (the range starts with the right weapon and dummy; these follow changes)
  const started = useRef(false);
  useEffect(() => { if (started.current) api.current?.setWeapon(weapon); }, [weapon]);
  useEffect(() => { if (started.current) api.current?.setDummy(dummy); }, [dummy]);
  useEffect(() => { if (api.current) api.current.noCooldown = noCooldown; }, [noCooldown]);
  useEffect(() => { started.current = true; return () => { started.current = false; }; }, []);
  const w = WEAPONS[weapon];
  const { kit } = w;
  const { lines, order } = weaponPassives(w);
  const named = w.set !== 'classic' && w.set !== 'new' ? SETS[w.set] : null;
  const mine = owned.has(weapon);

  const choose = (key) => {
    root.current.scrollTo({ top: 0, behavior: 'smooth' }); // upright phones: back up to the range
    if (key === weapon) return;
    setWeapon(key); setMove(-1); setFired(null);
  };
  const use = (i) => { setMove(i); if (i !== 'passive') api.current?.tryMove(i); };
  const shown = move === 'passive' ? null : move < 0 ? kit.primary : kit.specials[move];
  const tab = (i, name, kind, color, dmg) => (
    <button key={i} className={`lr-move ${move === i ? 'on' : ''}`} style={{ '--tint': color }} onClick={() => use(i)} aria-pressed={move === i}>
      {fired?.i === i && fired.ok && <i key={fired.n} className="lr-flash" aria-hidden="true" />}
      <small>{kind}</small><b>{name}</b>{dmg && <span>{dmg}</span>}
      {i >= 0 && <u style={{ transform: `scaleX(${1 - (stats?.wait ?? 0)})` }} aria-hidden="true" />}
    </button>
  );
  const n = (v) => Math.round(v);

  return (
    <div className="screen sl-screen lr" ref={root}>
      <StageMount />
      <section className="lr-range" aria-label="Testing range">
        <RoomView api={api} make={() => new Range({ weapon, dummy, onMove: (i, ok) => setFired((f) => ({ i, ok, n: (f?.n ?? 0) + 1 })) })}
          opts={{ local: [0], names: true, plates: true }} onTap={(range) => range.tryMove(-1)} onTick={tick}
          label="Testing range. Move with your game keys; the moves below can also be used by pressing them." />
        <ScreenHeader onBack={onBack} kicker="Locker room" title="Weapons"
          right={(
            <div className="lr-tools">
              <Seg label="Dummy" value={dummy} onChange={setDummy} options={[['still', 'Still'], ['moving', 'Moving'], ['fights', 'Fights back']]} />
              <button className={`sl-btn toggle ${noCooldown ? 'on' : ''}`} aria-pressed={noCooldown} onClick={() => setNoCooldown((v) => !v)} title="Specials recharge at once">No cooldown</button>
              <button className="sl-btn" onClick={() => api.current?.reset()}>Reset</button>
            </div>
          )} />
        <div className="lr-over">
          <div className="lr-name" key={weapon}>
            <span>{w.category}{named && <em style={{ color: named.color }}> · {named.name} set</em>}</span>
            <h2>{w.name}</h2>
            <p>{w.summary}</p>
          </div>
          <dl className="lr-stats">
            <Stat label="Last hit">{n(stats?.last ?? 0)}</Stat>
            <Stat label={stats?.hits > 1 ? `Combo ×${stats.hits}` : 'Combo'} hot={stats?.hits > 2}>{n(stats?.combo ?? 0)}</Stat>
            <Stat label="Per second">{n(stats?.dps ?? 0)}</Stat>
            <Stat label="K.O. time">{stats?.ko != null ? `${stats.ko.toFixed(1)}s` : '–'}</Stat>
          </dl>
        </div>
      </section>

      <section className="lr-bench" aria-label={`${w.name} moves`}>
        <div className="lr-moves">
          {tab(-1, kit.primary.none ? 'No attack' : kit.primary.name, touch ? 'Attack' : 'Left click', '#ffffff', moveDamage(w, kit.primary))}
          {kit.specials.map((s, i) => tab(i, s.name, 'Special', s.color, moveDamage(w, s)))}
          {(lines.length > 0 || order) && tab('passive', lines.length ? 'Passive' : 'Special order', 'Good to know', '#8fe9ff')}
        </div>
        <div className="lr-info">
          <div className="lr-text">
            {shown?.tags && <TypeChips tags={shown.tags} />}
            {shown ? <p>{shown.desc ?? 'Left click does nothing with this weapon.'}{shown.cooldown ? <small> Recharges in {shown.cooldown}s.</small> : null}</p> : [...lines, order].filter(Boolean).map((t) => <p key={t}>{t}</p>)}
            {fired && !fired.ok && fired.i === move && <p className="lr-miss">Couldn’t use that one just now. Try it again.</p>}
          </div>
          <div className="lr-act">
            {mine
              ? <button className={`sl-ready ${equipped === weapon ? 'done' : ''}`} disabled={equipped === weapon} onClick={() => onEquip(weapon)}><span>{equipped === weapon ? 'Equipped' : 'Equip'}</span></button>
              : <BuyButton a={a} price={WEAPON_PRICE} owned={false} onBuy={() => buy('weapon', weapon)} label="Unlock" />}
          </div>
        </div>
      </section>

      <section className="lr-lockers" aria-label="Lockers">
        <WeaponBrowser color={COLORS[0]} current={weapon} equipped={equipped} onSelect={choose} owned={owned} />
      </section>
    </div>
  );
}
