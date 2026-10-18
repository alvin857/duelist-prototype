import { useEffect, useState } from 'react';
import { useAccount } from '../account/account.js';
import { ARENAS, ARENA_KEYS } from '../game/arenas.js';
import { COLORS, MAX_PLAYERS } from '../game/engine.js';
import { GAME_MODES, GAME_MODE_KEYS, GUN_LADDER } from '../game/modes.js';
import { WEAPONS, WEAPON_KEYS } from '../game/weapons/index.js';
import { WeaponDetail } from './Catalog.jsx';
import { ArenaPreview, RandomPreview, WeaponPreview } from './Previews.jsx';
import { MATCH_RULES, stepValue } from './Settings.jsx';
import WeaponPicker from './WeaponPicker.jsx';
import StageMount from './stage/StageMount.jsx';

// Pre-fight screen (v12 look: dark glass panels with clipped corners, condensed caps, team-
// coloured player panels either side of the arena, a lock-in style Ready button).
// Same choices as before, after MenuManager's recovered fields: each side's weapon (or random
// every round), the arena (or random), mode, CPU difficulty / count, and the match rules.
// v11: players pick from the weapons their account owns (CPUs can use any).
const cycle = (list, cur, d) => list[(list.indexOf(cur) + d + list.length) % list.length];
const pick = (list, not) => {
  const pool = list.filter((k) => k !== not);
  return pool[Math.floor(Math.random() * pool.length)];
};
const LEVELS = ['Easy', 'Normal', 'Hard'];

function Seg({ options, value, onChange, label }) {
  return (
    <div className="sl-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

const Chevron = ({ dir = 1 }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={dir > 0 ? 'M9 5 L16 12 L9 19' : 'M15 5 L8 12 L15 19'} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const DiceGlyph = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" strokeWidth="2" />{[[8.5, 8.5], [15.5, 15.5], [12, 12]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.6" fill="currentColor" />)}</svg>
);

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
  const setWeapon = (i, k) => update({ weapons: weapons.map((w, j) => (j === i ? k : w)) });
  const setLock = (i, v) => update({ lockWeapon: lockWeapon.map((w, j) => (j === i ? v : w)) });
  // Signed out (or the account changed): players drop weapons they no longer own.
  useEffect(() => {
    const fix = weapons.map((w, i) => (human(i) && !owned.has(w) ? pool(i)[0] ?? w : w));
    if (fix.some((w, i) => w !== weapons[i])) update({ weapons: fix });
  }, [owned, mode]);
  useEffect(() => { if (!toast) return undefined; const id = setTimeout(() => setToast(''), 2200); return () => clearTimeout(id); }, [toast]);
  // Enter locks in (when no picker or detail card is open).
  useEffect(() => {
    if (picking !== null || info !== null) return undefined;
    const key = (e) => { if (e.key === 'Enter' && !e.repeat && e.target === document.body) onGo(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [picking, info, onGo]);

  const tagOf = (i) => (i === 0 ? 'P1' : mode === 'bot' ? 'CPU' : 'P2');
  const nameOf = (i) => (i === 0 ? 'Player 1' : mode === 'bot' ? 'Computer' : 'Player 2');

  const playerPanel = (i) => {
    const key = weapons[i];
    const w = WEAPONS[key];
    const random = !lockWeapon[i];
    return (
      <section className={`sl-panel sl-player ${i === 0 ? 'left' : 'right'} ${gun ? 'muted' : ''}`} style={{ '--team': COLORS[i] }}>
        <header className="sl-player-head">
          <span className="sl-tag">{tagOf(i)}</span>
          <span className="sl-kicker">{nameOf(i)}</span>
          <button className="sl-info" onClick={() => setInfo(i)} aria-label="Weapon moves" disabled={random}>i</button>
        </header>
        <button className="sl-art" onClick={() => setPicking(i)} disabled={gun} aria-label={`Change ${nameOf(i)} weapon`}>
          {random ? <RandomPreview /> : <WeaponPreview weaponKey={key} color={COLORS[i]} />}
          <span className="sl-art-hint">Change weapon</span>
        </button>
        <div className="sl-weapon">
          <h3 className="sl-weapon-name">{gun ? 'Gun Game' : random ? 'Random' : w.name}</h3>
          <span className="sl-weapon-sub">
            {gun ? 'the ladder picks the weapons' : random ? 'a new weapon every round' : `${w.category}${w.classic ? ' · classic' : ''}`}
          </span>
        </div>
        {!random && !gun && (
          <ul className="sl-moves">
            <li><i className="sl-dot primary" />{w.kit.primary?.name ?? 'No primary'}</li>
            {w.kit.specials.map((a) => <li key={a.id}><i className="sl-dot" style={{ background: a.color }} />{a.name}</li>)}
          </ul>
        )}
        <div className="sl-actions">
          <button className="sl-btn" onClick={() => setPicking(i)} disabled={gun}>Change</button>
          <button className="sl-btn icon" onClick={() => { setWeapon(i, pick(pool(i), key) ?? key); setLock(i, true); }} disabled={gun} aria-label="Random weapon now" title="Random weapon now"><DiceGlyph /></button>
          <button className={`sl-btn toggle ${random ? 'on' : ''}`} onClick={() => setLock(i, random)} disabled={gun} aria-pressed={random} title="A new random weapon every round">Random</button>
        </div>
        {i === 1 && mode === 'bot' && (
          <div className="sl-bot">
            <span className="sl-label">Difficulty</span>
            <Seg label="Difficulty" value={botLevel} onChange={(l) => update({ botLevel: l })} options={LEVELS.map((t, k) => [k + 1, t])} />
            <span className="sl-label">Opponents</span>
            <Seg label="Opponents" value={cpus} onChange={(n) => update({ cpus: n })}
              options={Array.from({ length: MAX_PLAYERS - 1 }, (_, k) => [k + 1, `${k + 1} CPU`])} />
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="screen sl-setup" style={{ '--p1': COLORS[0], '--p2': COLORS[1] }}>
      <StageMount backdrop={{ kind: 'none' }} />
      <div className="sl-bg" aria-hidden="true" />
      <header className="sl-top">
        <button className="sl-back" onClick={onBack} aria-label="Back to menu"><Chevron dir={-1} /><span>Menu</span></button>
        <div className="sl-heading">
          <span className="sl-kicker">{mode === 'bot' ? '1 player · versus CPU' : '2 player · same screen'}</span>
          <h1 className="sl-title">Match setup</h1>
        </div>
      </header>

      <main className="sl-grid">
        {playerPanel(0)}
        <section className="sl-panel sl-center">
          <div className="sl-label-row">
            <span className="sl-label">Arena</span>
            <button className={`sl-btn toggle small ${lockArena ? '' : 'on'}`} onClick={() => update({ lockArena: !lockArena })} aria-pressed={!lockArena}>Random each round</button>
          </div>
          <div className="sl-arena">
            <ArenaPreview arenaKey={arena} weapons={weapons} />
            <button className="sl-nav prev" onClick={() => update({ arena: cycle(ARENA_KEYS, arena, -1), lockArena: true })} aria-label="Previous arena"><Chevron dir={-1} /></button>
            <button className="sl-nav next" onClick={() => update({ arena: cycle(ARENA_KEYS, arena, 1), lockArena: true })} aria-label="Next arena"><Chevron dir={1} /></button>
            <div className="sl-arena-name">
              <h3>{lockArena ? ARENAS[arena].name : 'Random arena'}</h3>
              <span>{lockArena ? `${ARENA_KEYS.indexOf(arena) + 1} / ${ARENA_KEYS.length}` : 'a new arena every round'}</span>
            </div>
            <button className="sl-btn icon sl-arena-dice" onClick={() => update({ arena: pick(ARENA_KEYS, arena), lockArena: true })} aria-label="Random arena now" title="Random arena now"><DiceGlyph /></button>
          </div>

          <span className="sl-label">Mode</span>
          <Seg label="Game mode" value={gameMode} onChange={(k) => update({ gameMode: k })} options={GAME_MODE_KEYS.map((k) => [k, GAME_MODES[k].name])} />
          {gun && (
            <div className="sl-ladder" title="Gun Game ladder">
              {GUN_LADDER.map((k, n) => <span key={k} className="sl-rung"><WeaponPreview weaponKey={k} color="#ffffff" /><i>{n + 1}</i></span>)}
            </div>
          )}

          <span className="sl-label">Rules</span>
          <div className="sl-rules">
            {MATCH_RULES.filter((r) => !(gun && r.key === 'winScore')).map((r) => {
              const v = rules[r.key] ?? r.def;
              return (
                <div key={r.key} className={`sl-rule ${r.classic && !classicControls ? 'dim' : ''}`} title={r.classic ? 'Applies to classic controls (Settings → Controls)' : undefined}>
                  <span>{r.label}{r.classic && <i>classic</i>}</span>
                  <span className="sl-stepper">
                    <button disabled={v <= r.min} onClick={() => setRules({ ...rules, [r.key]: stepValue(r, v, -1) })} aria-label={`${r.label}: less`}><Chevron dir={-1} /></button>
                    <b>{r.fmt(v)}</b>
                    <button disabled={v >= r.max} onClick={() => setRules({ ...rules, [r.key]: stepValue(r, v, 1) })} aria-label={`${r.label}: more`}><Chevron dir={1} /></button>
                  </span>
                </div>
              );
            })}
          </div>
        </section>
        {playerPanel(1)}
      </main>

      <footer className="sl-foot">
        <div className="sl-matchup">
          <b style={{ color: COLORS[0] }}>{tagOf(0)}</b>
          <span>vs</span>
          <b style={{ color: COLORS[1] }}>{tagOf(1)}</b>
          {mode === 'bot' && cpus > 1 && <em>+{cpus - 1} CPU</em>}
        </div>
        <button className="sl-ready" onClick={onGo} aria-label="Start the match">
          <span>Ready</span>
          <kbd>Enter</kbd>
        </button>
      </footer>

      {toast && <div className="toast">{toast}</div>}
      {picking !== null && (
        <WeaponPicker
          title={`${nameOf(picking)} weapon`}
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
      {info !== null && <WeaponDetail weaponKey={weapons[info]} onClose={() => setInfo(null)} />}
    </div>
  );
}
