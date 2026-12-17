import { COLORS, MAX_PLAYERS } from '../../game/engine.js';
import { GAME_MODES, GAME_MODE_KEYS, GUN_LADDER } from '../../game/modes.js';
import { WEAPONS } from '../../game/weapons/index.js';
import { RandomPreview, WeaponPreview } from '../Previews.jsx';
import { Seg } from '../sleek.jsx';
import { ArenaPick, Demo, Group, LiveScreen, WeaponButtons } from './LiveScreen.jsx';

// Match setup with the live preview on top. Setup.jsx owns the state and the popups; every choice of
// the plain screen is here.
export default function LiveSetup({ setup, update, setWeapon, setLock, pool, setPicking, setInfo, onBack, onGo, paysNoCoins, onRules, rulesText, rule, popups }) {
  const { mode, weapons, lockWeapon, arena, lockArena, botLevel, cpus, gameMode = 'classic' } = setup;
  const gun = gameMode === 'gunGame';
  const bot = mode === 'bot';
  const who = ['Player 1', bot ? 'Computer' : 'Player 2'];
  const extra = bot ? cpus - 1 : 0;

  const name = (i) => (
    <button className={`lv-name ${i ? 'right' : ''}`} style={{ '--team': COLORS[i] }} disabled={gun} onClick={() => setPicking(i)} aria-label={`Change ${who[i]} weapon`}>
      <span className="lv-name-art">{gun || !lockWeapon[i] ? <RandomPreview /> : <WeaponPreview weaponKey={weapons[i]} color={COLORS[i]} />}</span>
      <span className="lv-name-text"><i>{who[i]}{i === 1 && extra > 0 ? ` +${extra}` : ''}</i><b>{gun ? 'Gun Game' : lockWeapon[i] ? WEAPONS[weapons[i]].name : 'Random'}</b></span>
    </button>
  );
  const buttons = (i) => (
    <WeaponButtons
      who={who[i]} weapon={weapons[i]} pool={pool(i)} random={!lockWeapon[i] && !gun} disabled={gun} keys={i === 0}
      onPick={(k) => { setWeapon(i, k); setLock(i, true); }} onOpen={() => setPicking(i)} onRandom={() => setLock(i, !lockWeapon[i])} onMoves={() => setInfo(i)}
    />
  );
  const note = paysNoCoins ? 'Warning: bot must have random weapons to earn coins'
    : rule === 0 ? 'Instant KO is on: this match pays no coins and doesn’t count for quests'
      : rule < 1 ? 'Damage above ×1: this match pays half the coins' : null;

  return (
    <LiveScreen
      header={{ onBack, kicker: bot ? '1 player · versus CPU' : '2 player · same screen', title: 'Match setup' }} extra={popups}
      demo={<Demo weapons={[...weapons, ...Array.from({ length: extra }, (_, i) => weapons[i % 2])]} random={[!lockWeapon[0], !lockWeapon[1], true, true]} arena={arena} randomArena={!lockArena} gameMode={gameMode} />}
      headerExtra={<ArenaPick arena={arena} random={!lockArena} onPick={(k) => update({ arena: k, lockArena: true })} onRandom={() => update({ lockArena: !lockArena })} />}
      view={(
        <>
          {gun && <div className="lv-ladder" title="Gun Game ladder">{GUN_LADDER.map((k) => <span key={k}><WeaponPreview weaponKey={k} color="#ffffff" /></span>)}</div>}
          <div className="lv-names">{name(0)}<em aria-hidden="true">VS</em>{name(1)}</div>
        </>
      )}
    >
      <Group area="p1" name={who[0]} color={COLORS[0]}>
        {buttons(0)}
        <div className="lv-row">
          <div className="lv-field"><span className="sl-label">Mode</span><Seg label="Mode" value={gameMode} onChange={(k) => update({ gameMode: k })} options={GAME_MODE_KEYS.map((k) => [k, GAME_MODES[k].name])} /></div>
          <div className="lv-field"><span className="sl-label">Rules</span><button className="sl-btn lv-rules-btn" onClick={onRules}>{rulesText}</button></div>
        </div>
      </Group>
      <Group area="go" name="Start" className="go">
        {note && <p className="sl-note warn" role="status">{note}</p>}
        <button className="sl-ready" onClick={onGo}><span>Ready</span><kbd>Enter</kbd></button>
      </Group>
      <Group area="p2" name={who[1]} color={COLORS[1]}>
        {buttons(1)}
        {bot && (
          <div className="lv-row">
            <div className="lv-field"><span className="sl-label">Difficulty</span><Seg label="Difficulty" value={botLevel} onChange={(l) => update({ botLevel: l })} options={[[1, 'Easy'], [2, 'Normal'], [3, 'Hard']]} /></div>
            <div className="lv-field"><span className="sl-label">Opponents</span><Seg label="Opponents" value={cpus} onChange={(n) => update({ cpus: n })} options={Array.from({ length: MAX_PLAYERS - 1 }, (_, k) => [k + 1, `${k + 1}`])} /></div>
          </div>
        )}
      </Group>
    </LiveScreen>
  );
}
