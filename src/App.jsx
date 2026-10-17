import { useEffect, useRef, useState } from 'react';
import { playMusic, setVolumes } from './audio/sound.js';
import GameCanvas from './GameCanvas.jsx';
import { DEFAULT_SETTINGS } from './game/constants.js';
import { COLORS } from './game/engine.js';
import { setDisplayPrefs } from './render/prefs.js';
import { MoveBanner } from './ui/AbilityBanner.jsx';
import Catalog from './ui/Catalog.jsx';
import Hud from './ui/Hud.jsx';
import TouchControls from './ui/Joystick.jsx';
import MainMenu from './ui/MainMenu.jsx';
import Online from './ui/Online.jsx';
import Settings from './ui/Settings.jsx';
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

const coarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
const LOCAL = { bot: [0], pvp: [0, 1], cpu: [] };

export default function App() {
  const [screen, setScreenNow] = useState(() => (new URLSearchParams(location.search).get('room') ? 'online' : 'menu'));
  const [settings, setSettingsRaw] = useState(() => ({ ...DEFAULT_SETTINGS, Arcade: true, ...load('settings', {}) }));
  const [touch, setTouchRaw] = useState(() => load('touch', coarsePointer));
  const [setup, setSetup] = useState({
    mode: 'bot', botLevel: 2, cpus: 1, weapons: ['sword', 'hammer'], lockWeapon: [true, true], arena: 'dojo', lockArena: true,
    gameMode: 'classic',
  });
  const [config, setConfig] = useState(null);
  const [paused, setPaused] = useState(false);
  const [help, setHelp] = useState(false);
  const touchRef = useRef([]);
  const match = useMatchEvents({
    onMatchEnd: () => setPaused(true),
  });

  useEffect(() => {
    setVolumes({
      music: settings.Music === false ? 0 : settings.MusicVolume ?? 0.55,
      sfx: settings.Sfx === false ? 0 : settings.SfxVolume ?? 0.8,
    });
  }, [settings.MusicVolume, settings.SfxVolume, settings.Music, settings.Sfx]);
  // Display preferences (screen shake, effects level) for the game renderers.
  useEffect(() => setDisplayPrefs(settings), [settings.ScreenShake, settings.Effects]);
  // Scene music (in a match, the arena track starts with each round's event).
  useEffect(() => {
    if (screen === 'menu' || screen === 'catalog' || screen === 'settings') playMusic('menu');
    else if (screen === 'setup') playMusic('select');
  }, [screen]);

  // Drifting UI motes on the menu screens (the Pixi overlay in uiParticles.js).
  useEffect(() => {
    uiAmbient(screen === 'menu' || screen === 'setup' || screen === 'catalog' || screen === 'settings');
  }, [screen]);

  // Screen changes go through a slanted wipe on the PixiJS overlay (instant without it).
  const setScreen = (s, also) => wipe(() => { also?.(); setScreenNow(s); });

  const setSettings = (fn) => setSettingsRaw((s) => { const n = fn(s); save('settings', n); return n; });
  const setTouch = (v) => { setTouchRaw(v); save('touch', v); };
  const controlMode = settings.Arcade === false ? 'classic' : 'arcade';

  const startMatch = () => {
    const next = {
      settings,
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
    setScreen('game', () => {
      setConfig(next);
      match.reset();
      touchRef.current = [];
      setPaused(false);
    });
  };

  if (screen === 'catalog') return <Catalog onBack={() => setScreen('menu')} />;
  if (screen === 'online') return <Online onBack={() => setScreen('menu')} touch={touch} />;
  if (screen === 'settings') {
    return <Settings settings={settings} setSettings={setSettings} touch={touch} setTouch={setTouch} onBack={() => setScreen('menu')} />;
  }
  if (screen === 'setup') {
    return <Setup setup={setup} setSetup={setSetup} onBack={() => setScreen('menu')} onGo={startMatch} />;
  }
  if (screen === 'game' && config) {
    const local = LOCAL[config.mode] ?? [0];
    const { hud, moves } = match;
    return (
      <div className="game">
        <GameCanvas config={config} onEvent={match.onEvent} paused={paused} touchRef={touchRef} local={local} touch={touch} />
        <StageMount backdrop={{ kind: 'none' }} />
        {moves.banners.map((b) => b && <MoveBanner key={b.key} event={b} />)}
        <Hud
          hud={hud}
          paused={paused}
          onPause={() => setPaused((p) => !p)}
          onHome={() => setScreen('menu', () => setConfig(null))}
          onRestart={startMatch}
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
        onSettings={() => setScreen('settings')}
        onCatalog={() => setScreen('catalog')}
        onHelp={() => setHelp(true)}
      />
      {help && (
        <div className="overlay" onClick={() => setHelp(false)}>
          <div className="help-card" onClick={(e) => e.stopPropagation()}>
            <h2>Controls</h2>
            {controlMode === 'arcade' ? (
              <>
                <table>
                  <thead><tr><th /><th style={{ color: COLORS[0] }}>Player 1</th><th style={{ color: COLORS[1] }}>Player 2</th></tr></thead>
                  <tbody>
                    <tr><td>Move</td><td>A / D</td><td>← / →</td></tr>
                    <tr><td>Jump (double jump)</td><td>W or Space</td><td>↑</td></tr>
                    <tr><td>Shield (hold)</td><td>S</td><td>↓</td></tr>
                    <tr><td>Aim</td><td>Mouse</td><td>auto</td></tr>
                    <tr><td>Primary attack</td><td>Left click / F / J</td><td>/</td></tr>
                    <tr><td>Special</td><td>Right click / E / G / K</td><td>.</td></tr>
                  </tbody>
                </table>
                <p>Your weapon points where you aim, so flicking the mouse swings it; faster swings hit harder. Hold a button to keep attacking. Specials rotate through your weapon&apos;s abilities; the next one is shown bottom-left. Knockback grows as health drops, so finish fights by knocking people off the arena. On touch screens: left stick moves (push up to jump), right stick aims and attacks, ★ is the special.</p>
              </>
            ) : (
              <>
                <table>
                  <thead><tr><th /><th style={{ color: COLORS[0] }}>Player 1</th><th style={{ color: COLORS[1] }}>Player 2</th></tr></thead>
                  <tbody>
                    <tr><td>Move</td><td>A / D</td><td>← / →</td></tr>
                    <tr><td>Jump (hold to charge)</td><td>W or Space</td><td>↑</td></tr>
                    <tr><td>Shield (hold)</td><td>S</td><td>↓</td></tr>
                    <tr><td>Ability</td><td>F / click</td><td>/</td></tr>
                  </tbody>
                </table>
                <p>Classic controls (Settings → Arcade controls off): your stick drags the weapon hand and your body follows it. Hold up to charge a jump. Hits count when the weapon is swinging fast. On touch screens, drag the joystick; ★ fires the ability.</p>
              </>
            )}
            <button className="tile tile-blue" onClick={() => setHelp(false)}><span className="tile-label">ok</span></button>
          </div>
        </div>
      )}
    </>
  );
}
