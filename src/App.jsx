import { useEffect, useRef, useState } from 'react';
import { accountNow, canEarn, endMatch, startMatch as openMatch } from './account/account.js';
import { playMusic, setVolumes } from './audio/sound.js';
import GameCanvas from './GameCanvas.jsx';
import { DEFAULT_SETTINGS } from './game/constants.js';
import { COLORS } from './game/engine.js';
import { setDisplayPrefs } from './render/prefs.js';
import { keyBindings, keyLabel, setKeyBindings } from './game/keys.js';
import PerfMeter from './ui/PerfMeter.jsx';
import KillFeed from './ui/KillFeed.jsx';
import { MoveBanner } from './ui/AbilityBanner.jsx';
import Catalog from './ui/Catalog.jsx';
import Hud from './ui/Hud.jsx';
import TouchControls from './ui/Joystick.jsx';
import MainMenu from './ui/MainMenu.jsx';
import Online from './ui/Online.jsx';
import AccountPanel from './ui/AccountPanel.jsx';
import Shop from './ui/Shop.jsx';
import Skins from './ui/Skins.jsx';
import { Modal, ModalHead } from './ui/sleek.jsx';
import SettingsMenu, { MATCH_RULES } from './ui/Settings.jsx';
import Leaderboard from './ui/Leaderboard.jsx';
import Setup from './ui/Setup.jsx';
import { uiAmbient } from './ui/uiParticles.js';
import StageMount from './ui/stage/StageMount.jsx';
import { wipe } from './ui/stage/wipe.js';
import useMatchEvents from './ui/useMatchEvents.js';

// Per-viewer conveniences only; the app works the same if storage is unavailable.
const load = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
};
const save = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ }
};

// The controls help, from the current key bindings (Settings → Controls).
function helpRows(arcade) {
  const k = keyBindings();
  const keys = (i, ...actions) => actions.flatMap((a) => k[i][a]).map(keyLabel).join(' / ') || '—';
  const rows = [
    ['Move', keys(0, 'left', 'right'), keys(1, 'left', 'right')],
    [arcade ? 'Jump (double jump)' : 'Jump (hold to charge)', keys(0, 'jump'), keys(1, 'jump')],
    ['Shield (hold)', keys(0, 'down'), keys(1, 'down')],
  ];
  if (!arcade) return [...rows, ['Ability', `${keys(0, 'primary', 'special')} / click`, keys(1, 'primary', 'special')]];
  return [...rows, ['Aim', 'Mouse', 'auto'], ['Primary attack', `Left click / ${keys(0, 'primary')}`, keys(1, 'primary')],
    ['Special', `Right click / ${keys(0, 'special')}`, keys(1, 'special')]];
}

const coarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
const LOCAL = { bot: [0], pvp: [0, 1], cpu: [] };

export default function App() {
  const [screen, setScreenNow] = useState(() => (new URLSearchParams(location.search).get('room') ? 'online' : 'menu'));
  const [settings, setSettingsRaw] = useState(() => ({ ...DEFAULT_SETTINGS, Arcade: true, ...load('settings', {}) }));
  // Match rules from game setup (v11; earlier versions kept them in settings, so missing ones start
  // from there).
  const [rules, setRulesRaw] = useState(() => ({
    ...Object.fromEntries(MATCH_RULES.map((r) => [r.key, load('settings', {})[r.key] ?? r.def])),
    ...load('rules', {}),
  }));
  const [panel, setPanel] = useState(null); // 'settings' | 'account' | 'leaderboard' (over the menu)
  const [reward, setReward] = useState(null);
  const [toast, setToast] = useState('');
  const engineRef = useRef(null);
  const run = useRef(null); // the bot match being paid for: { id: Promise<id | null>, paid }
  const [touch, setTouchRaw] = useState(() => load('touch', coarsePointer));
  const [setup, setSetup] = useState({
    mode: 'bot', botLevel: 2, cpus: 1, weapons: ['sword', 'hammer'], lockWeapon: [true, true], arena: 'dojo', lockArena: true,
    gameMode: 'classic',
  });
  const [config, setConfig] = useState(null);
  const [shopTab, setShopTab] = useState('offers');
  const [paused, setPaused] = useState(false);
  const [help, setHelp] = useState(false);
  const touchRef = useRef([]);
  const match = useMatchEvents({
    onMatchEnd: (e) => {
      setPaused(true);
      if (!run.current) return;
      if (!canEarn()) { setReward({ note: accountNow().offline ? 'Offline: no coins this match' : 'Sign in to earn coins' }); return; }
      setReward('pending');
      payout(e.matchWinner === 0).then((res) => setReward(res ?? { note: 'Couldn’t reach the server: no coins this match' }));
    },
  });

  useEffect(() => {
    const master = settings.MasterVolume ?? 1;
    setVolumes({
      music: settings.Music === false ? 0 : (settings.MusicVolume ?? 0.55) * master,
      sfx: settings.Sfx === false ? 0 : (settings.SfxVolume ?? 0.8) * master,
    });
  }, [settings.MasterVolume, settings.MusicVolume, settings.SfxVolume, settings.Music, settings.Sfx]);
  // Display preferences for the game renderers, and key bindings for the input.
  useEffect(() => setDisplayPrefs(settings), [settings.ScreenShake, settings.Effects, settings.ReduceFlashing, settings.DamageNumbers, settings.UiScale]);
  useEffect(() => setKeyBindings(settings.Keys), [settings.Keys]);
  // Interface size and the touch controls' size / opacity / handedness, as CSS variables.
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--ui-scale', String(settings.UiScale ?? 1));
    root.setProperty('--touch-scale', String(settings.TouchSize ?? 1));
    root.setProperty('--touch-opacity', String(settings.TouchOpacity ?? 1));
    document.documentElement.classList.toggle('lefty', !!settings.LeftHanded);
  }, [settings.UiScale, settings.TouchSize, settings.TouchOpacity, settings.LeftHanded]);
  // Scene music (in a match, the arena track starts with each round's event).
  useEffect(() => {
    if (screen === 'menu' || screen === 'catalog' || screen === 'shop' || screen === 'skins') playMusic('menu');
    else if (screen === 'setup') playMusic('select');
  }, [screen]);

  // Drifting UI motes on the menu screens (the Pixi overlay in uiParticles.js).
  useEffect(() => {
    uiAmbient(screen === 'menu' || screen === 'setup' || screen === 'catalog' || screen === 'shop' || screen === 'skins');
  }, [screen]);
  useEffect(() => { if (!toast) return undefined; const id = setTimeout(() => setToast(''), 3200); return () => clearTimeout(id); }, [toast]);

  // Screen changes go through a slanted wipe on the PixiJS overlay (instant without it).
  const setScreen = (s, also) => wipe(() => { also?.(); setScreenNow(s); });

  const setSettings = (fn) => setSettingsRaw((s) => { const n = fn(s); save('settings', n); return n; });
  const setTouch = (v) => { setTouchRaw(v); save('touch', v); };
  const setRules = (r) => { setRulesRaw(r); save('rules', r); };

  // Coins (v11, 1-player games): the server pays out the match's survival time and K.O.s for
  // player 1, once, when the match is won or when the player leaves it.
  const payout = (won) => {
    const r = run.current;
    const engine = engineRef.current;
    if (!r || r.paid || !engine) return Promise.resolve(null);
    r.paid = true;
    const stats = { survived: engine.stats.survived[0], kills: engine.stats.kills[0], won };
    return r.id.then((id) => endMatch(id, stats));
  };
  const leaveMatch = () => payout(false).then((res) => { if (res?.coins) setToast(`+${res.coins} coins`); });
  const controlMode = settings.Arcade === false ? 'classic' : 'arcade';

  const startMatch = () => {
    leaveMatch();
    const next = {
      settings: { ...settings, ...rules },
      pool: [...accountNow().owned],
      looks: [accountNow().looks], // player 1 wears the account's cosmetics
      controlMode,
      gameMode: setup.gameMode,
      mode: setup.mode,
      botLevel: setup.botLevel,
      weapons: setup.weapons,
      arena: setup.arena,
      randomWeapons: setup.lockWeapon.map((l) => !l),
      randomArena: !setup.lockArena,
      extraBots: setup.mode === 'bot' ? Array.from({ length: setup.cpus - 1 }, () => ({ random: true })) : [],
    };
    run.current = setup.mode === 'bot' ? { id: openMatch({ botLevel: setup.botLevel, gameMode: setup.gameMode }), paid: false } : null;
    setScreen('game', () => {
      setConfig(next);
      setReward(null);
      match.reset();
      touchRef.current = [];
      setPaused(false);
    });
  };

  if (screen === 'catalog') return <Catalog onBack={() => setScreen('menu')} />;
  if (screen === 'shop') return <Shop onBack={() => setScreen('menu')} tab={shopTab} />;
  if (screen === 'skins') return <Skins onBack={() => setScreen('menu')} onShop={() => setScreen('shop', () => setShopTab('cosmetics'))} />;
  if (screen === 'online') return <Online onBack={() => setScreen('menu')} touch={touch} settings={settings} />;
  if (screen === 'setup') {
    return (
      <Setup setup={setup} setSetup={setSetup} rules={rules} setRules={setRules} classicControls={controlMode === 'classic'}
        onBack={() => setScreen('menu')} onGo={startMatch} />
    );
  }
  if (screen === 'game' && config) {
    const local = LOCAL[config.mode] ?? [0];
    const { hud, moves } = match;
    return (
      <div className="game">
        <GameCanvas config={config} onEvent={match.onEvent} paused={paused} touchRef={touchRef} local={local} touch={touch} engineRef={engineRef} />
        <StageMount />
        {settings.Banners !== 'off' && moves.banners.map((b) => b && <MoveBanner key={b.key} event={b} small={settings.Banners === 'small'} />)}
        {settings.ShowStats && <PerfMeter />}
        <KillFeed feed={match.feed} low={touch} />
        <Hud
          hud={hud}
          paused={paused}
          onPause={() => setPaused((p) => !p)}
          onHome={() => { leaveMatch(); setScreen('menu', () => setConfig(null)); }}
          onRestart={startMatch}
          reward={reward}
          you={local.length === 1 ? local[0] : null}
        />
        {touch && !paused && (
          config.mode === 'pvp' ? (
            <>
              <TouchControls player={0} color={COLORS[0]} mode="classic" side="left" touchRef={touchRef} />
              <TouchControls player={1} color={COLORS[1]} mode="classic" side="right" touchRef={touchRef} />
            </>
          ) : local.length > 0 && <TouchControls player={0} color={COLORS[0]} mode={config.controlMode} touchRef={touchRef} />
        )}
      </div>
    );
  }

  return (
    <>
      <MainMenu
        legacy={!!settings.LegacyMenu}
        onMode={(mode) => setScreen('setup', () => setSetup((s) => ({ ...s, mode })))}
        onOnline={() => setScreen('online')}
        onSettings={() => setPanel('settings')}
        onAccount={() => setPanel('account')}
        onShop={() => setScreen('shop', () => setShopTab('offers'))}
        onSkins={() => setScreen('skins')}
        onLeaderboard={() => setPanel('leaderboard')}
        onCatalog={() => setScreen('catalog')}
        onHelp={() => setHelp(true)}
      />
      {panel === 'settings' && <SettingsMenu settings={settings} setSettings={setSettings} touch={touch} setTouch={setTouch} onClose={() => setPanel(null)} />}
      {panel === 'account' && <AccountPanel onClose={() => setPanel(null)} />}
      {panel === 'leaderboard' && <Leaderboard onClose={() => setPanel(null)} />}
      {toast && <div className="toast coins">{toast}</div>}
      {help && (
        <Modal onClose={() => setHelp(false)} className="sl-help" label="Controls">
          <ModalHead kicker={controlMode === 'arcade' ? 'Arcade controls' : 'Classic controls'} title="Controls" onClose={() => setHelp(false)} />
          <table className="sl-table">
            <thead><tr><th /><th style={{ color: COLORS[0] }}>Player 1</th><th style={{ color: COLORS[1] }}>Player 2</th></tr></thead>
            <tbody>
              {helpRows(controlMode === 'arcade').map(([what, p1, p2]) => <tr key={what}><td>{what}</td><td>{p1}</td><td>{p2}</td></tr>)}
            </tbody>
          </table>
          <p className="sl-note">
            {controlMode === 'arcade'
              ? 'Your weapon points where you aim, so flicking the mouse swings it; faster swings hit harder. Hold a button to keep attacking. Specials rotate through your weapon’s abilities; the next one is shown bottom-left. Knockback grows as health drops, so finish fights by knocking people off the arena. On touch screens: left stick moves (push up to jump), right stick aims and attacks, ★ is the special.'
              : 'Classic controls (Settings → Controls → Arcade controls off): your stick drags the weapon hand and your body follows it. Hold up to charge a jump. Hits count when the weapon is swinging fast. On touch screens, drag the joystick; ★ fires the ability.'}
          </p>
        </Modal>
      )}
    </>
  );
}
