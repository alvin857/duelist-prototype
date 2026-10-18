import { ARENAS, ARENA_KEYS } from '../game/arenas.js';
import { COLORS } from '../game/engine.js';
import { WEAPONS, WEAPON_KEYS } from '../game/weapons/index.js';
import { GAME_MODES, GAME_MODE_KEYS, GUN_LADDER } from '../game/modes.js';
import { MAX_PLAYERS } from '../game/engine.js';
import { useEffect, useState } from 'react';
import { useAccount } from '../account/account.js';
import { MATCH_RULES, stepValue } from './Settings.jsx';
import { ArrowIcon } from './icons.jsx';
import { WeaponDetail } from './Catalog.jsx';
import WeaponPicker from './WeaponPicker.jsx';
import { HomeIcon } from './icons.jsx';
import { ArenaPreview, RandomPreview, WeaponPreview } from './Previews.jsx';
import SelectCard from './SelectCard.jsx';
import StageMount from './stage/StageMount.jsx';

// Pre-fight screen. Mirrors MenuManager's recovered fields: weaponGchild / weaponDchild
// (left / right player weapon), dice, toggleCheck, screenMapSelect, mapRandButton, boutonGo.
// v11: players pick from the weapons their account owns (CPUs can use any); the match rules
// (damage, rounds, jumping) are set here rather than in Settings.
const cycle = (list, cur, d) => list[(list.indexOf(cur) + d + list.length) % list.length];
const pick = (list, not) => {
  const pool = list.filter((k) => k !== not);
  return pool[Math.floor(Math.random() * pool.length)];
};

export default function Setup({ setup, setSetup, rules, setRules, classicControls = false, onBack, onGo }) {
  const { mode, weapons, lockWeapon, arena, lockArena, botLevel, cpus, gameMode = 'classic' } = setup;
  const gun = gameMode === 'gunGame';
  const [info, setInfo] = useState(null);
  const [picking, setPicking] = useState(null);
  const [toast, setToast] = useState('');
  const { owned } = useAccount();
  const human = (i) => i === 0 || mode === 'pvp';
  const pool = (i) => (human(i) ? WEAPON_KEYS.filter((k) => owned.has(k)) : WEAPON_KEYS);
  const update = (patch) => setSetup((s) => ({ ...s, ...patch }));
  // Signed out (or the account changed): players drop weapons they no longer own.
  useEffect(() => {
    const fix = weapons.map((w, i) => (human(i) && !owned.has(w) ? pool(i)[0] ?? w : w));
    if (fix.some((w, i) => w !== weapons[i])) update({ weapons: fix });
  }, [owned, mode]);
  useEffect(() => { if (!toast) return undefined; const id = setTimeout(() => setToast(''), 2200); return () => clearTimeout(id); }, [toast]);
  const setWeapon = (i, k) => update({ weapons: weapons.map((w, j) => (j === i ? k : w)) });
  const setLock = (i, v) => update({ lockWeapon: lockWeapon.map((w, j) => (j === i ? v : w)) });

  const weaponCard = (i) => (
    <div className={`setup-col ${gun ? 'muted' : ''}`}>
      <SelectCard
        variant="weapon"
        header={
          <div className="player-header" style={{ '--team': COLORS[i] }}>
            <span className="player-name">
              <b className="player-tag">{i === 0 ? 'P1' : mode === 'bot' ? 'CPU' : 'P2'}</b>
              {i === 0 ? 'Player 1' : mode === 'bot' ? 'Computer' : 'Player 2'}
            </span>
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
        name={lockWeapon[i] ? WEAPONS[weapons[i]].name : 'Random'}
        onOpen={() => setPicking(i)}
        onRandom={() => setWeapon(i, pick(pool(i), weapons[i]) ?? weapons[i])}
        ok={lockWeapon[i]}
        onToggle={() => setLock(i, !lockWeapon[i])}
      >
        {lockWeapon[i] ? <WeaponPreview weaponKey={weapons[i]} color={COLORS[i]} /> : <RandomPreview />}
      </SelectCard>
      <p className="caption">{gun ? 'Gun Game picks the weapons' : lockWeapon[i] ? 'Weapon locked' : 'Random weapon each round'}</p>
      <div className="ready-dots">
        {WEAPONS[weapons[i]].kit.specials.map((a) => <span key={a.id} title={a.name} style={{ background: a.color }} />)}
      </div>
    </div>
  );

  return (
    <div className="screen setup-screen">
      <StageMount backdrop={{
        kind: 'select', accent: '#ff7a3a',
        slots: [{ side: 'left', color: COLORS[0], label: 'P1' }, { side: 'right', color: COLORS[1], label: mode === 'bot' ? 'CPU' : 'P2' }],
      }} />
      <header className="topbar">
        <button className="icon-btn home" onClick={onBack} aria-label="Back to menu"><HomeIcon /></button>
        <div className="screen-title">{mode === 'bot' ? '1 player' : '2 player'}</div>
        <div className="rules-row" aria-label="Match rules">
          {MATCH_RULES.filter((r) => !(gun && r.key === 'winScore')).map((r) => {
            const v = rules[r.key] ?? r.def;
            return (
              <div key={r.key} className={`rule ${r.classic && !classicControls ? 'dim' : ''}`} title={r.classic ? 'Applies to classic controls (Settings → Controls)' : undefined}>
                <span className="rule-label">{r.label}{r.classic ? <i> (classic)</i> : null}</span>
                <span className="rule-value">
                  <button className="settings-arrow" disabled={v <= r.min} onClick={() => setRules({ ...rules, [r.key]: stepValue(r, v, -1) })} aria-label={`${r.label}: less`}><ArrowIcon dir={-1} size={24} /></button>
                  <b>{r.fmt(v)}</b>
                  <button className="settings-arrow" disabled={v >= r.max} onClick={() => setRules({ ...rules, [r.key]: stepValue(r, v, 1) })} aria-label={`${r.label}: more`}><ArrowIcon dir={1} size={24} /></button>
                </span>
              </div>
            );
          })}
        </div>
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
          <div className="mode-pick">
            <span className="chips">
              {GAME_MODE_KEYS.map((k) => (
                <button key={k} className={`chip ${gameMode === k ? 'on' : ''}`} onClick={() => update({ gameMode: k })}>{GAME_MODES[k].name}</button>
              ))}
            </span>
            {gun && (
              <div className="ladder" title="Gun Game ladder">
                {GUN_LADDER.map((k, n) => <span key={k} className="ladder-step"><WeaponPreview weaponKey={k} color="#ffffff" /><i>{n + 1}</i></span>)}
              </div>
            )}
          </div>
        </div>
        {weaponCard(1)}
      </div>
      {toast && <div className="toast">{toast}</div>}
      <button className="ready-band" onClick={onGo} aria-label="Start the match">
        <span className="ready-text">READY TO FIGHT!</span>
      </button>
      {picking !== null && (
        <WeaponPicker
          title={`${picking === 0 ? 'Player 1' : mode === 'bot' ? 'CPU' : 'Player 2'} weapon`}
          current={weapons[picking]}
          color={COLORS[picking]}
          onPick={(k) => { update({ weapons: weapons.map((w, j) => (j === picking ? k : w)), lockWeapon: lockWeapon.map((l, j) => (j === picking ? true : l)) }); setPicking(null); }}
          onRandom={() => { setLock(picking, false); setPicking(null); }}
          randomOn={!lockWeapon[picking]}
          owned={human(picking) ? owned : null}
          onLocked={(k) => setToast(`${WEAPONS[k].name} is locked: get it from a weapons box`)}
          onClose={() => setPicking(null)}
        />
      )}
      {info !== null && (
        <WeaponDetail weaponKey={weapons[info]} onClose={() => setInfo(null)} />
      )}
    </div>
  );
}
