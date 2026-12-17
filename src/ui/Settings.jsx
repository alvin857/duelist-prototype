import { useEffect, useRef, useState } from 'react';
import { ACTIONS, DEFAULT_KEYS, P1_ONLY, keyLabel, rebind, resolveKeys } from '../game/keys.js';
import { EFFECT_LEVELS } from '../render/prefs.js';
import { AccountBody } from './AccountPanel.jsx';
import { randomSplash } from '../splashes.js';
import { Chevron } from './sleek.jsx';
import { onCrazyGames } from '../site.js';

// Settings (v15): a drawer that slides in from the right over two thirds of the screen (all of it
// on phones): tabs along the top, one row per setting with ‹ value › arrows, and a column
// describing the highlighted row. Controls also rebinds the keys; Account manages the account.
// Match rules (damage, rounds, jumping, gravity, instant KO, shield) live in game setup
// (MATCH_RULES below).
const pct = (v) => `${Math.round(v * 100)}%`;
const onOff = (v) => (v ? 'On' : 'Off');

// kind: toggle (def: value before it was ever changed), choice (options), step (min/max/step).
const TABS = [
  {
    key: 'video', label: 'Video', rows: [
      { key: 'Effects', label: 'Visual effects', kind: 'choice', options: EFFECT_LEVELS, def: 'high', desc: 'Particles, shadows, glows and impact flashes. Lower it if the game stutters.' },
      { key: 'AutoResolution', label: 'Automatic resolution', kind: 'toggle', def: true, desc: 'Draws the game a little softer when it runs slowly, and sharp again when it can.' },
      { key: 'ScreenShake', label: 'Screen shake', kind: 'toggle', def: false, desc: 'Shake the camera on heavy hits and K.O.s.' },
      { key: 'ReduceFlashing', label: 'Reduce flashing', kind: 'toggle', def: false, desc: 'Removes white screen flashes, impact flashes and the GO! / GAME! flash, and dims lightning. Recommended if flashing lights bother you.' },
      { key: 'PixiRenderer', label: 'PixiJS renderer', kind: 'toggle', def: true, desc: 'Draw the game with WebGL (PixiJS). Off uses the slower Canvas 2D renderer.' },
      { key: 'LegacyMenu', label: 'Static menu background', kind: 'toggle', def: false, desc: 'Hide the live CPU battle behind the main menu (lighter on slow devices).' },
      { key: 'PhoneMenu', label: 'Phone menu (experimental)', kind: 'toggle', def: true, desc: 'Shows the main menu’s Menus panel as a phone held by a stickman.' },
      { key: 'PhoneApps', label: 'Phone app icons (experimental)', kind: 'toggle', def: true, desc: 'Lays the phone menu out like a home screen: widgets for the season and the poll, the menus as app icons, and a dock for links. Off brings back the big tiles.' },
      { key: 'LiveSetup', label: 'Live preview setup screens (experimental)', kind: 'toggle', def: true, desc: 'Match setup and online rooms with a live match preview across the top of the screen. Off brings back the plain screens.' },
      { key: 'MenuParticles', label: 'Menu particles', kind: 'toggle', def: true, desc: 'Faint particles drifting over the menus, and sparks when you press a button.' },
    ],
  },
  {
    key: 'audio', label: 'Audio', rows: [
      { key: 'MasterVolume', label: 'Master volume', kind: 'step', min: 0, max: 1, step: 0.1, fmt: pct, def: 1, desc: 'Scales music and sound effects together.' },
      { key: 'Music', label: 'Music', kind: 'toggle', def: true, desc: 'Menu and arena music.' },
      { key: 'MusicVolume', label: 'Music volume', kind: 'step', min: 0, max: 1, step: 0.1, fmt: pct, def: 0.55, desc: 'How loud the music plays.' },
      { key: 'Sfx', label: 'Sound effects', kind: 'toggle', def: true, desc: 'Hits, swings, abilities and menu sounds.' },
      { key: 'SfxVolume', label: 'Effects volume', kind: 'step', min: 0, max: 1, step: 0.1, fmt: pct, def: 0.8, desc: 'How loud the sound effects play.' },
    ],
  },
  {
    key: 'controls', label: 'Controls', keys: true, rows: [
      { key: 'Arcade', label: 'Arcade controls', kind: 'toggle', def: true, desc: 'Aim with the mouse and attack with buttons. Off: the classic drag-the-weapon controls.' },
      { key: 'touch', label: 'On-screen joysticks', kind: 'toggle', def: false, desc: 'Touch controls drawn over the game (on by default on phones and tablets).' },
      ...(onCrazyGames() ? [] : [{ key: 'FullscreenMatches', label: 'Fullscreen on phones', kind: 'toggle', def: true, desc: 'On phones and tablets, go fullscreen and sideways for matches where the browser allows it (not on iPhones).' }]), // CrazyGames does fullscreen itself
      { key: 'TouchSize', label: 'Joystick size', kind: 'step', min: 0.75, max: 1.5, step: 0.25, fmt: pct, def: 1, desc: 'Size of the on-screen sticks and buttons.' },
      { key: 'TouchOpacity', label: 'Joystick opacity', kind: 'step', min: 0.3, max: 1, step: 0.1, fmt: pct, def: 1, desc: 'Lower it to see more of the arena behind the sticks.' },
      { key: 'LeftHanded', label: 'Left-handed sticks', kind: 'toggle', def: false, desc: 'Swap the sticks: aim and attack on the left, move on the right.' },
    ],
  },
  {
    key: 'interface', label: 'Interface', rows: [
      { key: 'UiScale', label: 'Interface size', kind: 'step', min: 0.8, max: 1.3, step: 0.1, fmt: pct, def: 1, desc: 'Size of the menus and the in-game HUD.' },
      { key: 'ShowStats', label: 'FPS and ping', kind: 'toggle', def: false, desc: 'A small counter in game: frames per second, and your ping online.' },
      { key: 'Banners', label: 'Move banners', kind: 'choice', options: ['on', 'small', 'off'], def: 'on', desc: 'The callouts that name each special move as it fires.' },
      { key: 'DamageNumbers', label: 'Damage numbers', kind: 'toggle', def: true, desc: 'Numbers that float up from every hit. Words like PARRY! still show.' },
    ],
  },
  { key: 'account', label: 'Account', rows: [] },
];

// Match rules, set per match in game setup (Setup.jsx); kind 'toggle' rules are On / Off.
export const MATCH_RULES = [
  { key: 'DamageMultiplier', label: 'Damage', min: 0.5, max: 3, step: 0.25, fmt: (v) => `×${v}`, def: 1 },
  { key: 'winScore', label: 'Rounds to win', min: 1, max: 10, step: 1, fmt: (v) => v, def: 5 },
  { key: 'JumpForce', label: 'Jump force', min: 75, max: 300, step: 25, fmt: (v) => v, def: 175, classic: true },
  { key: 'JumpCharge', label: 'Jump charge', min: 0.1, max: 1.5, step: 0.1, fmt: (v) => `${v.toFixed(1)}s`, def: 0.6, classic: true },
  { key: 'EnergyShield', label: 'Shield (hold down)', kind: 'toggle', def: true },
  { key: 'Gravity', label: 'Gravity', kind: 'toggle', def: true },
  { key: 'InstantKO', label: 'Instant KO', kind: 'toggle', def: false },
];
export const stepValue = (r, v, d) => {
  const n = Math.round((v + d * r.step) / r.step) * r.step;
  return Math.min(r.max, Math.max(r.min, Number(n.toFixed(4))));
};

function valueText(row, v) {
  if (row.kind === 'toggle') return onOff(v);
  if (row.kind === 'step') return row.fmt(v);
  return v;
}

const KEYS_ROW = { key: 'keys', label: 'Keys', desc: 'Press a key slot, then the key you want. Esc cancels. P1 also aims with the mouse (left click: primary, hold right click: shield).' };

// Key rebinding: one row per action, a slot per local player.
function KeyEditor({ saved, onChange, onHover }) {
  const [listen, setListen] = useState(null); // { i, action }
  const keys = resolveKeys(saved);
  useEffect(() => {
    if (!listen) return undefined;
    const key = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code !== 'Escape') onChange(rebind(saved, listen.i, listen.action, e.code));
      setListen(null);
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [listen, saved]);
  const changed = JSON.stringify(keys) !== JSON.stringify(DEFAULT_KEYS);
  return (
    <div className="io-keys" onMouseEnter={onHover}>
      <div className="io-keys-head"><span>Keys</span><b>Player 1</b><b>Player 2</b></div>
      {ACTIONS.map(([action, label]) => (
        <div key={action} className="io-keys-row">
          <span>{label}</span>
          {[0, 1].map((i) => {
            const on = listen?.i === i && listen.action === action;
            if (i > 0 && P1_ONLY.has(action)) return <span key={i} className="io-key off" aria-label={`${label}: player 1 only`}>—</span>;
            return (
              <button key={i} className={`io-key ${on ? 'listening' : ''}`} onClick={() => setListen(on ? null : { i, action })} aria-label={`${label}, player ${i + 1}`}>
                {on ? 'Press a key…' : keys[i][action].length ? keys[i][action].map(keyLabel).join(' / ') : '—'}
              </button>
            );
          })}
        </div>
      ))}
      <button className="sl-btn small" disabled={!changed} onClick={() => onChange(null)}>Reset keys</button>
    </div>
  );
}

export default function SettingsMenu({ settings, setSettings, touch, setTouch, onClose }) {
  const [tab, setTab] = useState('video');
  const [hover, setHover] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [splash] = useState(randomSplash);
  const closeRef = useRef(null);
  const close = () => { setLeaving(true); setTimeout(onClose, 220); };
  closeRef.current = close;
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') closeRef.current(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const get = (row) => (row.key === 'touch' ? touch : settings[row.key] ?? row.def);
  const put = (row, v) => (row.key === 'touch' ? setTouch(v) : setSettings((s) => ({ ...s, [row.key]: v })));
  const shift = (row, d) => {
    const v = get(row);
    if (row.kind === 'toggle') put(row, !v);
    else if (row.kind === 'step') put(row, stepValue(row, v, d));
    else {
      const i = Math.max(0, row.options.indexOf(v));
      put(row, row.options[(i + d + row.options.length) % row.options.length]);
    }
  };
  // Can this arrow move the value? (Toggles and choices wrap around; steppers stop at the ends.)
  const can = (row, d) => row.kind !== 'step' || (d < 0 ? get(row) > row.min : get(row) < row.max);

  const current = TABS.find((t) => t.key === tab);
  const shown = hover === 'keys' ? KEYS_ROW : current.rows.find((r) => r.key === hover) ?? current.rows[0];

  return (
    <div className={`settings-drop ${leaving ? 'leaving' : ''}`} onClick={close}>
      <div className="settings-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Settings">
        <header className="settings-top">
          <h2 className="sl-title">Settings</h2>
          <button className="settings-close" onClick={close} aria-label="Close settings">✕</button>
        </header>
        <div className="settings-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={t.key === tab} className={`settings-tab ${t.key === tab ? 'on' : ''}`} onClick={() => { setTab(t.key); setHover(null); }}>
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'account' ? (
          <div className="settings-account"><AccountBody /></div>
        ) : (
          <div className="settings-body">
            <div className="settings-rows">
              {current.rows.map((row) => (
                <div key={row.key} className={`settings-row ${shown === row ? 'hot' : ''}`} onMouseEnter={() => setHover(row.key)} onFocus={() => setHover(row.key)}>
                  <span className="settings-label">{row.label}</span>
                  <span className="settings-value">
                    <button className="settings-arrow" disabled={!can(row, -1)} onClick={() => shift(row, -1)} aria-label={`${row.label}: previous`}><Chevron dir={-1} /></button>
                    <span className={`settings-val ${row.kind === 'toggle' ? (get(row) ? 'is-on' : 'is-off') : ''}`}>{valueText(row, get(row))}</span>
                    <button className="settings-arrow" disabled={!can(row, 1)} onClick={() => shift(row, 1)} aria-label={`${row.label}: next`}><Chevron dir={1} /></button>
                  </span>
                </div>
              ))}
              {current.keys && (
                <KeyEditor saved={settings.Keys ?? null} onHover={() => setHover('keys')}
                  onChange={(k) => setSettings((s) => ({ ...s, Keys: k }))} />
              )}
              {current.keys && (
                <div className="settings-howto">
                  <span className="sl-label">How to play</span>
                  <p className="sl-note">{settings.Arcade === false
                    ? 'Classic controls: your stick drags the weapon hand and your body follows it. Hold up to charge a jump. Hits count when the weapon is swinging fast. On touch screens, drag the joystick; ★ fires the ability.'
                    : 'Your weapon points where you aim, so flicking the mouse swings it; faster swings hit harder. Hold a button to keep attacking. Specials rotate through your weapon’s abilities; the next one is shown on your health bar. Knockback grows as health drops, so finish fights by knocking people off the arena. On touch screens: left stick moves (push up to jump), right stick aims and attacks, ★ is the special.'}</p>
                </div>
              )}
            </div>
            <aside className="settings-desc">
              <h4>{shown.label}</h4>
              <p>{shown.desc}</p>
            </aside>
          </div>
        )}
        <span className="settings-splash" aria-hidden="true">{splash}</span>
      </div>
    </div>
  );
}
