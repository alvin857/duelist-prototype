import { ARENAS, ARENA_KEYS } from '../game/arenas.js';
import { COLORS } from '../game/engine.js';
import { WEAPONS, WEAPON_KEYS } from '../game/weapons/index.js';
import { MAX_PLAYERS } from '../game/engine.js';
import { useState } from 'react';
import { WeaponDetail } from './Catalog.jsx';
import WeaponPicker from './WeaponPicker.jsx';
import { HomeIcon } from './icons.jsx';
import { ArenaPreview, WeaponPreview } from './Previews.jsx';
import SelectCard from './SelectCard.jsx';

// Pre-fight screen. Mirrors MenuManager's recovered fields: weaponGchild / weaponDchild
// (left / right player weapon), dice, toggleCheck, screenMapSelect, mapRandButton, boutonGo.
const cycle = (list, cur, d) => list[(list.indexOf(cur) + d + list.length) % list.length];
const pick = (list, not) => {
  const pool = list.filter((k) => k !== not);
  return pool[Math.floor(Math.random() * pool.length)];
};

export default function Setup({ setup, setSetup, onBack, onGo }) {
  const { mode, weapons, lockWeapon, arena, lockArena, botLevel, cpus } = setup;
  const [info, setInfo] = useState(null);
  const [picking, setPicking] = useState(null);
  const update = (patch) => setSetup((s) => ({ ...s, ...patch }));
  const setWeapon = (i, k) => update({ weapons: weapons.map((w, j) => (j === i ? k : w)) });
  const setLock = (i, v) => update({ lockWeapon: lockWeapon.map((w, j) => (j === i ? v : w)) });

  const weaponCard = (i) => (
    <div className="setup-col">
      <SelectCard
        variant="weapon"
        header={
          <div className="player-header" style={{ '--team': COLORS[i] }}>
            {i === 0 ? 'Player 1' : mode === 'bot' ? 'CPU' : 'Player 2'}
            <button className="info-btn" onClick={() => setInfo(i)} aria-label="Weapon abilities">i</button>
            {i === 1 && mode === 'bot' && (
              <span className="chips">
                {[1, 2, 3].map((l) => (
                  <button key={l} className={`chip ${botLevel === l ? 'on' : ''}`} onClick={() => update({ botLevel: l })}>
                    {['easy', 'normal', 'hard'][l - 1]}
                  </button>
                ))}
              </span>
            )}
            {i === 1 && mode === 'bot' && (
              <span className="chips" title="Number of CPU opponents (extra CPUs get random weapons)">
                {Array.from({ length: MAX_PLAYERS - 1 }, (_, k) => k + 1).map((n) => (
                  <button key={n} className={`chip ${cpus === n ? 'on' : ''}`} onClick={() => update({ cpus: n })}>
                    {n} CPU
                  </button>
                ))}
              </span>
            )}
          </div>
        }
        name={WEAPONS[weapons[i]].name}
        onOpen={() => setPicking(i)}
        onRandom={() => setWeapon(i, pick(WEAPON_KEYS, weapons[i]))}
        ok={lockWeapon[i]}
        onToggle={() => setLock(i, !lockWeapon[i])}
      >
        <WeaponPreview weaponKey={weapons[i]} color={COLORS[i]} />
      </SelectCard>
      <p className="caption">{lockWeapon[i] ? 'Weapon locked' : 'Random weapon each round'}</p>
      <div className="ready-dots">
        {WEAPONS[weapons[i]].kit.specials.map((a) => <span key={a.id} title={a.name} style={{ background: a.color }} />)}
      </div>
    </div>
  );

  return (
    <div className="screen setup-screen">
      <header className="topbar">
        <button className="icon-btn home" onClick={onBack} aria-label="Back to menu"><HomeIcon /></button>
        <div className="screen-title">{mode === 'bot' ? '1 player' : '2 player'}</div>
      </header>
      <div className="setup-grid">
        {weaponCard(0)}
        <div className="setup-col map-col">
          <SelectCard
            variant="map"
            name={ARENAS[arena].name}
            onPrev={() => update({ arena: cycle(ARENA_KEYS, arena, -1) })}
            onNext={() => update({ arena: cycle(ARENA_KEYS, arena, 1) })}
            onRandom={() => update({ arena: pick(ARENA_KEYS, arena) })}
            ok={lockArena}
            onToggle={() => update({ lockArena: !lockArena })}
          >
            <ArenaPreview arenaKey={arena} weapons={weapons} />
          </SelectCard>
          <p className="caption">{lockArena ? 'Map locked' : 'Random map each round'}</p>
          <button className="go-btn" onClick={onGo}>GO!</button>
        </div>
        {weaponCard(1)}
      </div>
      {picking !== null && (
        <WeaponPicker
          title={`${picking === 0 ? 'Player 1' : mode === 'bot' ? 'CPU' : 'Player 2'} weapon`}
          current={weapons[picking]}
          color={COLORS[picking]}
          onPick={(k) => { setWeapon(picking, k); setPicking(null); }}
          onClose={() => setPicking(null)}
        />
      )}
      {info !== null && (
        <WeaponDetail weaponKey={weapons[info]} onClose={() => setInfo(null)} />
      )}
    </div>
  );
}
