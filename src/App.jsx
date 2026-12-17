import { useEffect, useRef, useState } from 'react';
import { accountNow, canEarn, endMatch, isAdmin, keepInvite, startMatch as openMatch, useAccount } from './account/account.js';
import { playMusic, prepareMusic, setVolumes } from './audio/sound.js';
import GameCanvas from './GameCanvas.jsx';
import { DEFAULT_SETTINGS } from './game/constants.js';
import { COLORS } from './game/engine.js';
import { setDisplayPrefs } from './render/prefs.js';
import { setKeyBindings } from './game/keys.js';
import ControlsIntro, { controlsSeen } from './ui/ControlsIntro.jsx';
import Coach, { markTutorialSeen, tutorialSeen } from './ui/Coach.jsx';
import { registerCommand } from './ui/DevConsole.jsx';
import { onCrazyGames } from './site.js';
import PerfMeter from './ui/PerfMeter.jsx';
import KillFeed from './ui/KillFeed.jsx';
import { MoveBanner } from './ui/AbilityBanner.jsx';
import { WEAPONS } from './game/weapons/index.js';
import LockerRoom from './ui/LockerRoom.jsx';
import Hud from './ui/Hud.jsx';
import TouchControls from './ui/Joystick.jsx';
import MainMenu from './ui/MainMenu.jsx';
import { useFitScale } from './ui/fit.js';
import Online from './ui/Online.jsx';
import AccountPanel from './ui/AccountPanel.jsx';
import Friends, { Gifts, JoinMe } from './ui/Friends.jsx';
import { COSMETIC } from './game/cosmetics/catalog.js';
import Shop from './ui/Shop.jsx';
import Wardrobe from './ui/Wardrobe.jsx';
import Market from './ui/Market.jsx';
import Reports from './ui/Reports.jsx';
import Quests from './ui/Quests.jsx';
import Season from './ui/Season.jsx';
import Polls from './ui/Polls.jsx';
import News from './ui/News.jsx';
import SettingsMenu, { MATCH_RULES } from './ui/Settings.jsx';
import Leaderboard from './ui/Leaderboard.jsx';
import Setup from './ui/Setup.jsx';
import { coarsePointer, enterMatchDisplay, leaveMatchDisplay } from './ui/mobile.js';
import { setMenuParticles, uiAmbient } from './ui/uiParticles.js';
import StageMount from './ui/stage/StageMount.jsx';
import { wipe } from './ui/stage/wipe.js';
import useMatchEvents from './ui/useMatchEvents.js';
import { onCrazyGamesJoin, setGameplay } from './account/crazygames.js';

// Per-viewer conveniences only; the app works the same if storage is unavailable.
const load = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
};
const save = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ }
};


const LOCAL = { bot: [0], pvp: [0, 1], cpu: [] };

export default function App() {
  const account = useAccount();
  // ?room=CODE opens online play; ?shop=coins (the itch.io build's coin buttons) opens the shop there.
  const [screen, setScreenNow] = useState(() => {
    const q = new URLSearchParams(location.search);
    return q.get('room') ? 'online' : q.get('shop') === 'coins' ? 'shop' : 'menu';
  });
  const [settings, setSettingsRaw] = useState(() => ({ ...DEFAULT_SETTINGS, Arcade: true, ...(coarsePointer ? { Effects: 'medium' } : {}), ...load('settings', {}) }));
  // Match rules from game setup (v11; earlier versions kept them in settings, so missing ones start
  // from there).
  const [rules, setRulesRaw] = useState(() => ({
    ...Object.fromEntries(MATCH_RULES.map((r) => [r.key, load('settings', {})[r.key] ?? r.def])),
    ...load('rules', {}),
  }));
  // First-launch tutorial on CrazyGames (ui/Coach.jsx): straight into a match against an Easy CPU,
  // with a coach on screen.
  const [coach, setCoach] = useState(0); // 0: off; else a new number for each tutorial (a fresh coach)
  // ?invite=CODE (v29): kept until the player signs in, with the account page open on it.
  const [panel, setPanel] = useState(() => {
    const code = new URLSearchParams(location.search).get('invite');
    if (!code) return null;
    keepInvite(code);
    try { const u = new URL(location.href); u.searchParams.delete('invite'); history.replaceState(null, '', u); } catch { /* fine */ }
    return 'account';
  }); // 'settings' | 'account' | 'leaderboard' (over the menu)
  const [reward, setReward] = useState(null);
  const [joinCode, setJoinCode] = useState(null); // v30: a friend's room to join from the Friends list
  const [createRoom, setCreateRoom] = useState(false); // CrazyGames instant multiplayer: a new private room
  const [watchCode, setWatchCode] = useState(null); // v31: a friend's match to watch
  const [toast, setToast] = useState('');
  const engineRef = useRef(null);
  const run = useRef(null); // the bot match being paid for: { id: Promise<id | null>, paid }
  const [touch, setTouchRaw] = useState(() => load('touch', coarsePointer));
  const [setup, setSetup] = useState({
    mode: 'bot', botLevel: 2, cpus: 1, weapons: [WEAPONS[load('netWeapon', 'sword')] ? load('netWeapon', 'sword') : 'sword', 'hammer'], lockWeapon: [true, true], arena: 'dojo', lockArena: true,
    gameMode: 'classic',
  });
  const [config, setConfig] = useState(null);
  const [shopTab, setShopTab] = useState(() => (new URLSearchParams(location.search).get('shop') === 'coins' ? 'coins' : 'offers'));
  const [newsTab, setNewsTab] = useState('news');
  const [paused, setPaused] = useState(false);
  const [controls, setControls] = useState(false); // the controls card (first match, or from the pause menu)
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
  // Short windows (CrazyGames' embedded sizes): the interface shrinks to fit (ui/fit.js).
  const fit = useFitScale();
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--ui-scale', String((settings.UiScale ?? 1) * fit));
    root.setProperty('--touch-scale', String(settings.TouchSize ?? 1));
    root.setProperty('--touch-opacity', String(settings.TouchOpacity ?? 1));
    document.documentElement.classList.toggle('lefty', !!settings.LeftHanded);
    document.documentElement.classList.toggle('calm', !!settings.ReduceFlashing);
  }, [settings.UiScale, fit, settings.TouchSize, settings.TouchOpacity, settings.LeftHanded, settings.ReduceFlashing]);
  useEffect(() => { if (screen === 'menu') leaveMatchDisplay(); }, [screen]);
  // CrazyGames build: tell their SDK when a match is being played (not paused or over).
  useEffect(() => { if (screen !== 'online') setGameplay(screen === 'game' && !!config && !paused && !controls); }, [screen, config, paused, controls]);
  // Scene music (in a match, the battle track starts with the first round's event).
  useEffect(() => {
    if (screen !== 'game') playMusic('menu');
    if (screen === 'setup' || screen === 'online') prepareMusic('battle');
  }, [screen]);

  // Drifting UI motes on the menu screens (the Pixi overlay in uiParticles.js).
  useEffect(() => setMenuParticles(settings.MenuParticles !== false), [settings.MenuParticles]);
  useEffect(() => {
    uiAmbient(screen === 'menu' || screen === 'setup' || screen === 'catalog' || screen === 'shop' || screen === 'market' || screen === 'skins' || screen === 'quests' || screen === 'news' || screen === 'season' || screen === 'polls' || screen === 'reports');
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
    const stats = { survived: engine.stats.survived[0], kills: engine.stats.kills[0], won, weapon: engine.players[0]?.weaponKey, flawless: !!r.flawless };
    return r.id.then((id) => endMatch(id, stats));
  };
  const leaveMatch = () => payout(false).then((res) => {
    const bits = [res?.coins && `+${res.coins} coins`, res?.xp && `+${res.xp} XP`, res?.levelUp && `Level ${res.levelUp}!`].filter(Boolean);
    if (bits.length) setToast(bits.join(' · '));
  });
  const controlMode = settings.Arcade === false ? 'classic' : 'arcade';

  const setupNow = setup;
  // over: setup changes for this match only (the tutorial's); tutorial: with the coach.
  const startMatch = (over = null, tutorial = false) => {
    if (settings.FullscreenMatches !== false) enterMatchDisplay();
    leaveMatch();
    const setup = over ? { ...setupNow, ...over } : setupNow;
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
    run.current = setup.mode === 'bot' ? {
      id: openMatch({ botLevel: setup.botLevel, gameMode: setup.gameMode, rounds: next.settings.winScore, instantKO: !!next.settings.InstantKO, damage: next.settings.DamageMultiplier ?? 1, randomBot: next.randomWeapons[1] }),
      paid: false,
    } : null;
    setScreen('game', () => {
      setConfig(next);
      setReward(null);
      match.reset();
      touchRef.current = [];
      setPaused(false);
      setControls(!tutorial && !controlsSeen());
      if (tutorial) setCoach((c) => c + 1);
    });
  };
  // CrazyGames, first launch: the tutorial match (an invite or instant multiplayer goes to online
  // play instead, via crazyJoin).
  useEffect(() => {
    if (onCrazyGames() && !tutorialSeen()) startMatch({ mode: 'bot', botLevel: 1, cpus: 1, gameMode: 'classic' }, true);
  }, []);
  const endCoach = () => { if (coach) { markTutorialSeen(); setCoach(0); } };
  // Console commands (ui/DevConsole.jsx): /tutorial replays the tutorial match, /fps toggles the
  // FPS counter.
  const commands = useRef(null);
  commands.current = {
    tutorial: () => {
      setPanel(null); setJoinCode(null); setWatchCode(null); setCreateRoom(false);
      startMatch({ mode: 'bot', botLevel: 1, cpus: 1, gameMode: 'classic' }, true);
    },
    fps: () => { const on = !settings.ShowStats; setSettings((x) => ({ ...x, ShowStats: on })); return on; },
  };
  useEffect(() => {
    const offs = [
      registerCommand('tutorial', { help: 'Replay the tutorial (a match against an Easy CPU, with the coach)', run: (_, out) => { out('Starting the tutorial…'); commands.current.tutorial(); return 'close'; } }),
      registerCommand('fps', { help: 'Show or hide the FPS and ping counter', run: (_, out) => out(`FPS counter ${commands.current.fps() ? 'on' : 'off'}`) }),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  // v30: friends' "join me" invites show over every screen but matches and online play.
  const joinFriend = (code) => { setPanel(null); setWatchCode(null); setJoinCode(code); if (settings.FullscreenMatches !== false) enterMatchDisplay(); setScreen('online'); };
  // v31: watch a friend's online match.
  const watchFriend = (code) => { setPanel(null); setJoinCode(null); setWatchCode(code); if (settings.FullscreenMatches !== false) enterMatchDisplay(); setScreen('online'); };
  // CrazyGames: invite links and instant multiplayer open online play (a room to join, or a new one).
  const crazyJoin = useRef(null);
  crazyJoin.current = (j) => {
    setPanel(null); setWatchCode(null);
    if (j.code) { setCreateRoom(false); setJoinCode(j.code); } else { setJoinCode(null); setCreateRoom(true); }
    if (screen === 'game') { endCoach(); leaveMatch(); setConfig(null); }
    setScreen('online');
  };
  useEffect(() => onCrazyGamesJoin((j) => crazyJoin.current(j)), []);
  const withInvites = (el) => <>{el}<JoinMe onJoin={joinFriend} /><Gifts onSkins={() => setScreen('skins')} /></>;
  // Equipped in the locker room: your weapon for the next match, and your online pick.
  const equip = (key) => { setSetup((x) => ({ ...x, weapons: [key, x.weapons[1]], lockWeapon: [true, x.lockWeapon[1]] })); save('netWeapon', key); };
  if (screen === 'catalog') return withInvites(<LockerRoom onBack={() => setScreen('menu')} touch={touch} equipped={setup.weapons[0]} onEquip={equip} />);
  if (screen === 'shop') return withInvites(<Shop onBack={() => setScreen('menu')} tab={shopTab} />);
  if (screen === 'quests') return withInvites(<Quests onBack={() => setScreen('menu')} />);
  if (screen === 'market') return withInvites(<Market onBack={() => setScreen('menu')} />);
  if (screen === 'reports') return withInvites(<Reports onBack={() => setScreen('menu')} />); // v36: admins
  if (screen === 'polls') return withInvites(<Polls onBack={() => setScreen('menu')} onAccount={() => setScreen('menu', () => setPanel('account'))} />);
  if (screen === 'season') return withInvites(<Season onBack={() => setScreen('menu')} onPlay={() => { if (settings.FullscreenMatches !== false) enterMatchDisplay(); setScreen('online'); }} />);
  if (screen === 'news') return withInvites(<News onBack={() => setScreen('menu')} tab={newsTab} />);
  if (screen === 'skins') return withInvites(<Wardrobe onBack={() => setScreen('menu')} onShop={() => setScreen('shop', () => setShopTab('cosmetics'))} />);
  if (screen === 'online') return <Online key={`${joinCode}-${createRoom}`} onBack={() => { setJoinCode(null); setWatchCode(null); setCreateRoom(false); setScreen('menu'); }} touch={touch} settings={settings} joinCode={joinCode} watchCode={watchCode} createRoom={createRoom} />;
  if (screen === 'setup') {
    return withInvites(
      <Setup setup={setup} setSetup={setSetup} rules={rules} setRules={setRules} classicControls={controlMode === 'classic'} live={settings.LiveSetup !== false}
        onBack={() => setScreen('menu')} onGo={(over) => startMatch(over ?? null)} />,
    );
  }
  if (screen === 'game' && config) {
    const local = LOCAL[config.mode] ?? [0];
    // v31: a round won by player 1 without taking damage counts for the Flawless achievement.
    const onMatchEvent = (e) => { if (e.type === 'ko' && e.flawless?.includes(0) && run.current) run.current.flawless = true; match.onEvent(e); };
    const emote = COSMETIC[accountNow().looks?.emote]?.look.emote ?? null;
    const { hud, moves } = match;
    return (
      <div className="game">
        <GameCanvas config={config} onEvent={onMatchEvent} paused={paused || controls} touchRef={touchRef} local={local} touch={touch} engineRef={engineRef} />
        <StageMount />
        {settings.Banners !== 'off' && moves.banners.map((b) => b && <MoveBanner key={b.key} event={b} small={settings.Banners === 'small'} />)}
        {settings.ShowStats && <PerfMeter />}
        <KillFeed feed={match.feed} low={touch} />
        <Hud
          hud={hud}
          paused={paused}
          onPause={() => setPaused((p) => !p)}
          onControls={() => { setPaused(false); setControls(true); }}
          onHome={() => { endCoach(); leaveMatch(); setScreen('menu', () => setConfig(null)); }}
          onRestart={() => startMatch()}
          reward={reward}
          you={local.length === 1 ? local[0] : null}
        />
        {touch && <div className="rotate-hint" aria-hidden="true">Turn your phone sideways for a wider view</div>}
        {coach > 0 && <Coach key={coach} engineRef={engineRef} touch={touch} classic={config.controlMode === 'classic'} hidden={paused || controls || !!hud.gg} onDone={() => setCoach(0)} />}
        {controls && <ControlsIntro touch={touch} classic={config.controlMode === 'classic'} twoPlayer={config.mode === 'pvp'} onClose={() => setControls(false)} />}
        {touch && !paused && !controls && (
          config.mode === 'pvp' ? (
            <>
              <TouchControls player={0} color={COLORS[0]} mode="classic" side="left" touchRef={touchRef} />
              <TouchControls player={1} color={COLORS[1]} mode="classic" side="right" touchRef={touchRef} />
            </>
          ) : local.length > 0 && <TouchControls player={0} color={COLORS[0]} mode={config.controlMode} touchRef={touchRef} emote={emote} />
        )}
      </div>
    );
  }

  return (
    <>
      <MainMenu
        legacy={!!settings.LegacyMenu}
        phone={settings.PhoneMenu !== false}
        apps={settings.PhoneApps !== false}
        onMode={(mode) => setScreen('setup', () => setSetup((s) => ({ ...s, mode })))}
        onOnline={() => { if (settings.FullscreenMatches !== false) enterMatchDisplay(); setScreen('online'); }}
        onSettings={() => setPanel('settings')}
        onAccount={() => setPanel('account')}
        onShop={() => setScreen('shop', () => setShopTab('offers'))}
        onSkins={() => setScreen('skins')}
        onMarket={() => setScreen('market')}
        onReports={isAdmin(account) ? () => setScreen('reports') : null}
        onQuests={() => setScreen('quests')}
        onSeason={() => setScreen('season')}
        onPolls={() => setScreen('polls')}
        onNews={(t) => setScreen('news', () => setNewsTab(t))}
        onLeaderboard={() => setPanel('leaderboard')}
        onFriends={() => setPanel('friends')}
        onCatalog={() => setScreen('catalog')}
      />
      {panel === 'settings' && <SettingsMenu settings={settings} setSettings={setSettings} touch={touch} setTouch={setTouch} onClose={() => setPanel(null)} />}
      {panel === 'account' && <AccountPanel onClose={() => setPanel(null)} />}
      {panel === 'leaderboard' && <Leaderboard onClose={() => setPanel(null)} />}
      {panel === 'friends' && (
        <Friends
          onClose={() => setPanel(null)} onAccount={() => setPanel('account')}
          onJoin={joinFriend} onWatch={watchFriend}
        />
      )}
      <JoinMe onJoin={joinFriend} />
      <Gifts onSkins={() => setScreen('skins')} />
      {toast && <div className="toast coins">{toast}</div>}
    </>
  );
}
