import { useEffect, useState } from 'react';
import { useAccount } from '../account/account.js';
import { ARENAS, ARENA_KEYS } from '../game/arenas.js';
import { COLORS, MAX_PLAYERS } from '../game/engine.js';
import { GAME_MODES, GAME_MODE_KEYS, GUN_LADDER } from '../game/modes.js';
import { WEAPONS, WEAPON_KEYS } from '../game/weapons/index.js';
import { WeaponDetail } from './Catalog.jsx';
import { ArenaBackdrop, RandomPreview, WeaponPreview } from './Previews.jsx';
import { MATCH_RULES, stepValue } from './Settings.jsx';
import { botIsRandom, coinRule } from '../game/economy.js';
import WeaponPicker from './WeaponPicker.jsx';
import NoCoins, { noCoinsSeen } from './NoCoins.jsx';
import LiveSetup from './live/LiveSetup.jsx';
import StageMount from './stage/StageMount.jsx';
import { Chevron, DiceGlyph, Modal, ModalHead, ScreenHeader, Seg, Stepper } from './sleek.jsx';

// Pre-fight screen: the selected arena fills the background, with a team-coloured player card either
// side of it and a bar along the bottom for the mode, the rules (in a popup) and a big Ready button
// (the shared .sl-* menu style, rounded .io look since v14).
// Same choices as before, after MenuManager's recovered fields: each side's weapon (or random
// every round), the arena (or random), mode, CPU difficulty / count, and the match rules.
// v11: players pick from the weapons their account owns (CPUs can use any).
// What the rules do to a 1-player match's coins (v21).
function CoinNote({ rules }) {
  const rule = coinRule({ instantKO: !!rules.InstantKO, damage: rules.DamageMultiplier ?? 1 });
  if (rule === 1) return null;
  return (
    <p className="sl-note warn">
      {rule === 0 ? 'Instant KO is on: this match pays no coins and doesn’t count for quests.' : 'Damage above ×1: this match pays half the coins.'}
    </p>
  );
}

const cycle = (list, cur, d) => list[(list.indexOf(cur) + d + list.length) % list.length];
const pick = (list, not) => {
  const pool = list.filter((k) => k !== not);
  return pool[Math.floor(Math.random() * pool.length)];
};
const LEVELS = ['Easy', 'Normal', 'Hard'];

// One line for the bottom bar: the rounds, plus whichever rules change how the match plays.
function rulesSummary(rules, gun) {
  const value = (key) => rules[key] ?? MATCH_RULES.find((r) => r.key === key).def;
  return [
    !gun && `First to ${value('winScore')}`,
    value('DamageMultiplier') !== 1 && `×${value('DamageMultiplier')} damage`,
    value('InstantKO') && 'Instant KO',
    !value('EnergyShield') && 'No shields',
    !value('Gravity') && 'No gravity',
  ].filter(Boolean).join(' · ') || 'Default';
}

export default function Setup({ setup, setSetup, rules, setRules, classicControls = false, live = false, onBack, onGo: start }) {
  const { mode, weapons, lockWeapon, arena, lockArena, botLevel, cpus, gameMode = 'classic' } = setup;
  const gun = gameMode === 'gunGame';
  const [info, setInfo] = useState(null);
  const [picking, setPicking] = useState(null);
  const [editingRules, setEditingRules] = useState(false);
  const [toast, setToast] = useState('');
  const [asking, setAsking] = useState(false); // the one-time "no coins" popup
  const { owned } = useAccount();
  const human = (i) => i === 0 || mode === 'pvp';
  const pool = (i) => (human(i) ? WEAPON_KEYS.filter((k) => owned.has(k)) : WEAPON_KEYS);
  const update = (patch) => setSetup((s) => ({ ...s, ...patch }));
  const setWeapon = (i, k) => update({ weapons: weapons.map((w, j) => (j === i ? k : w)) });
  const setLock = (i, v) => update({ lockWeapon: lockWeapon.map((w, j) => (j === i ? v : w)) });
  const paysNoCoins = mode === 'bot' && !botIsRandom(!lockWeapon[1], gameMode);
  const onGo = () => { if (paysNoCoins && !noCoinsSeen()) setAsking(true); else start(); };
  // Signed out (or the account changed): players drop weapons they no longer own.
  useEffect(() => {
    const fix = weapons.map((w, i) => (human(i) && !owned.has(w) ? pool(i)[0] ?? w : w));
    if (fix.some((w, i) => w !== weapons[i])) update({ weapons: fix });
  }, [owned, mode]);
  useEffect(() => { if (!toast) return undefined; const id = setTimeout(() => setToast(''), 2200); return () => clearTimeout(id); }, [toast]);
  // Enter locks in (when no picker, detail card or rules popup is open).
  useEffect(() => {
    if (picking !== null || info !== null || editingRules || asking) return undefined;
    const key = (e) => { if (e.key !== 'Enter' || e.repeat || e.target !== document.body) return; e.preventDefault(); onGo(); }; // prevented: or this same press would also answer the popup it opens
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [picking, info, editingRules, asking, onGo]);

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
        <div className="sl-actions">
          <button className="sl-btn" onClick={() => setPicking(i)} disabled={gun}>Change</button>
          <button className="sl-btn icon" onClick={() => { setWeapon(i, pick(pool(i), key) ?? key); setLock(i, true); }} disabled={gun} aria-label="Random weapon now" title="Random weapon now"><DiceGlyph /></button>
        </div>
      </section>
    );
  };

  const popups = (
    <>
      {editingRules && (
        <Modal onClose={() => setEditingRules(false)} className="sl-rules-panel" label="Match rules">
          <ModalHead kicker="Match setup" title="Rules" onClose={() => setEditingRules(false)} />
          <div className="sl-rules one">
            {MATCH_RULES.filter((r) => !(gun && r.key === 'winScore')).map((r) => {
              const v = rules[r.key] ?? r.def;
              return (
                <div key={r.key} className={`sl-rule ${r.classic && !classicControls ? 'dim' : ''}`} title={r.classic ? 'Applies to classic controls (Settings → Controls)' : undefined}>
                  <span>{r.label}{r.classic && <i>classic</i>}</span>
                  {r.kind === 'toggle' ? (
                    <Seg label={r.label} value={!!v} onChange={(on) => setRules({ ...rules, [r.key]: on })} options={[[true, 'On'], [false, 'Off']]} />
                  ) : (
                    <Stepper label={r.label} value={r.fmt(v)} prevOff={v <= r.min} nextOff={v >= r.max}
                      onPrev={() => setRules({ ...rules, [r.key]: stepValue(r, v, -1) })} onNext={() => setRules({ ...rules, [r.key]: stepValue(r, v, 1) })} />
                  )}
                </div>
              );
            })}
          </div>
          {mode === 'bot' && <CoinNote rules={rules} />}
        </Modal>
      )}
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
      {asking && (
        <NoCoins
          weapon={WEAPONS[weapons[1]].name} onClose={() => setAsking(false)} onPlay={() => { setAsking(false); start(); }}
          onRandom={() => { const lock = [lockWeapon[0], false]; setAsking(false); update({ lockWeapon: lock }); start({ lockWeapon: lock }); }}
        />
      )}
    </>
  );
  if (live) {
    return (
      <LiveSetup
        {...{ setup, update, setWeapon, setLock, pool, setPicking, setInfo, onBack, onGo, paysNoCoins }}
        onRules={() => setEditingRules(true)} rulesText={rulesSummary(rules, gun)} rule={mode === 'bot' ? coinRule({ instantKO: !!rules.InstantKO, damage: rules.DamageMultiplier ?? 1 }) : 1}
        popups={popups}
      />
    );
  }

  return (
    <div className="screen sl-setup" style={{ '--p1': COLORS[0], '--p2': COLORS[1] }}>
      <StageMount />
      <div className="sl-map" aria-hidden="true"><ArenaBackdrop arenaKey={arena} weapons={weapons} /></div>
      <ScreenHeader onBack={onBack} kicker={mode === 'bot' ? '1 player · versus CPU' : '2 player · same screen'} title="Match setup">
        <div className="sl-panel sl-mappick">
          <button className="sl-btn icon" onClick={() => update({ arena: cycle(ARENA_KEYS, arena, -1), lockArena: true })} aria-label="Previous arena"><Chevron dir={-1} /></button>
          <div className="sl-mappick-name">
            <h3>{lockArena ? ARENAS[arena].name : 'Random arena'}</h3>
            <span>{lockArena ? `${ARENA_KEYS.indexOf(arena) + 1} / ${ARENA_KEYS.length}` : 'a new arena every round'}</span>
          </div>
          <button className="sl-btn icon" onClick={() => update({ arena: cycle(ARENA_KEYS, arena, 1), lockArena: true })} aria-label="Next arena"><Chevron dir={1} /></button>
          <button className="sl-btn icon" onClick={() => update({ arena: pick(ARENA_KEYS, arena), lockArena: true })} aria-label="Random arena now" title="Random arena now"><DiceGlyph /></button>
          <button className={`sl-btn toggle small ${lockArena ? '' : 'on'}`} onClick={() => update({ lockArena: !lockArena })} aria-pressed={!lockArena}>Random each round</button>
        </div>
      </ScreenHeader>

      <main className="sl-grid">
        {playerPanel(0)}
        <section className="sl-center">
          <div className="sl-center-notes">
            {gun && (
              <div className="sl-panel sl-ladder" title="Gun Game ladder">
                {GUN_LADDER.map((k, n) => <span key={k} className="sl-rung"><WeaponPreview weaponKey={k} color="#ffffff" /><i>{n + 1}</i></span>)}
              </div>
            )}
            {paysNoCoins && <p className="sl-note warn" role="status">Warning: bot must have random weapons to earn coins</p>}
            {mode === 'bot' && <CoinNote rules={rules} />}
          </div>
        </section>
        <div className="sl-col">
          {playerPanel(1)}
          {mode === 'bot' && (
            <section className="sl-panel sl-bot" style={{ '--team': COLORS[1] }}>
              <span className="sl-label">Difficulty</span>
              <Seg label="Difficulty" value={botLevel} onChange={(l) => update({ botLevel: l })} options={LEVELS.map((t, k) => [k + 1, t])} />
              <span className="sl-label">Opponents</span>
              <Seg label="Opponents" value={cpus} onChange={(n) => update({ cpus: n })}
                options={Array.from({ length: MAX_PLAYERS - 1 }, (_, k) => [k + 1, `${k + 1}`])} />
            </section>
          )}
        </div>
      </main>

      <footer className="sl-foot sl-bar">
        <div className="sl-bar-cell">
          <span className="sl-label">Mode</span>
          <Seg label="Game mode" value={gameMode} onChange={(k) => update({ gameMode: k })} options={GAME_MODE_KEYS.map((k) => [k, GAME_MODES[k].name])} />
        </div>
        <button className="sl-ready" onClick={onGo} aria-label="Start the match">
          <span>Ready</span>
          <kbd>Enter</kbd>
        </button>
        <button className="sl-bar-cell sl-bar-rules" onClick={() => setEditingRules(true)} aria-label={`Change rules: ${rulesSummary(rules, gun)}`} title={rulesSummary(rules, gun)}>
          <span className="sl-label">Rules</span>
          <b>{rulesSummary(rules, gun)}</b>
          <Chevron dir={1} size={18} />
        </button>
      </footer>

      {popups}
    </div>
  );
}
