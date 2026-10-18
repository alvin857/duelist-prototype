import { useEffect, useState } from 'react';
import { EFFECT_LEVELS } from '../render/prefs.js';
import { Chevron } from './sleek.jsx';

// Settings (v11): a drop-down panel over the current screen, laid out like Fortnite's settings
// menu: category tabs along the top, one row per setting with ‹ value › arrows, and a column
// describing the highlighted row. Match rules (damage, jumping, rounds) live in game setup
// (MATCH_RULES below); Gravity / Instant KO / Shield are still here under Game.
const pct = (v) => `${Math.round(v * 100)}%`;
const onOff = (v) => (v ? 'On' : 'Off');

// kind: toggle (def: value before it was ever changed), choice (options), step (min/max/step).
const TABS = [
  {
    key: 'video', label: 'Video', rows: [
      { key: 'Effects', label: 'Visual effects', kind: 'choice', options: EFFECT_LEVELS, def: 'high', desc: 'Particles, shadows, glows and impact flashes. Lower it if the game stutters.' },
      { key: 'ScreenShake', label: 'Screen shake', kind: 'toggle', def: false, desc: 'Shake the camera on heavy hits and K.O.s.' },
      { key: 'PixiRenderer', label: 'PixiJS renderer', kind: 'toggle', def: true, desc: 'Draw the game with WebGL (PixiJS). Off uses the slower Canvas 2D renderer.' },
      { key: 'LegacyMenu', label: 'Static menu background', kind: 'toggle', def: false, desc: 'Hide the live CPU battle behind the main menu (lighter on slow devices).' },
    ],
  },
  {
    key: 'audio', label: 'Audio', rows: [
      { key: 'Music', label: 'Music', kind: 'toggle', def: true, desc: 'Menu and arena music.' },
      { key: 'MusicVolume', label: 'Music volume', kind: 'step', min: 0, max: 1, step: 0.1, fmt: pct, def: 0.55, desc: 'How loud the music plays.' },
      { key: 'Sfx', label: 'Sound effects', kind: 'toggle', def: true, desc: 'Hits, swings, abilities and menu sounds.' },
      { key: 'SfxVolume', label: 'Effects volume', kind: 'step', min: 0, max: 1, step: 0.1, fmt: pct, def: 0.8, desc: 'How loud the sound effects play.' },
    ],
  },
  {
    key: 'game', label: 'Game', rows: [
      { key: 'Gravity', label: 'Gravity', kind: 'toggle', def: true, desc: 'Off: everyone floats. A silly party rule.' },
      { key: 'InstantKO', label: 'Instant KO', kind: 'toggle', def: false, desc: 'Any clean hit knocks the target out.' },
      { key: 'EnergyShield', label: 'Shield (hold down)', kind: 'toggle', def: true, desc: 'Holding down raises a shield instead of dropping through platforms.' },
    ],
  },
  {
    key: 'controls', label: 'Controls', rows: [
      { key: 'Arcade', label: 'Arcade controls', kind: 'toggle', def: true, desc: 'Aim with the mouse and attack with buttons. Off: the classic drag-the-weapon controls.' },
      { key: 'touch', label: 'On-screen joysticks', kind: 'toggle', def: false, desc: 'Touch controls drawn over the game (on by default on phones and tablets).' },
    ],
  },
];

// Match rules, set per match in game setup (Setup.jsx).
export const MATCH_RULES = [
  { key: 'DamageMultiplier', label: 'Damage', min: 0.5, max: 3, step: 0.25, fmt: (v) => `×${v}`, def: 1 },
  { key: 'winScore', label: 'Rounds to win', min: 1, max: 10, step: 1, fmt: (v) => v, def: 5 },
  { key: 'JumpForce', label: 'Jump force', min: 75, max: 300, step: 25, fmt: (v) => v, def: 175, classic: true },
  { key: 'JumpCharge', label: 'Jump charge', min: 0.1, max: 1.5, step: 0.1, fmt: (v) => `${v.toFixed(1)}s`, def: 0.6, classic: true },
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

export default function SettingsMenu({ settings, setSettings, touch, setTouch, onClose }) {
  const [tab, setTab] = useState('video');
  const [hover, setHover] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const close = () => { setLeaving(true); setTimeout(onClose, 180); };
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') close(); };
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
  const shown = current.rows.find((r) => r.key === hover) ?? current.rows[0];

  return (
    <div className={`settings-drop ${leaving ? 'leaving' : ''}`} onClick={close}>
      <div className="settings-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Settings">
        <div className="settings-tabs" role="tablist">
          <span className="settings-brand"><span className="sl-kicker">Options</span><b>Settings</b></span>
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={t.key === tab} className={`settings-tab ${t.key === tab ? 'on' : ''}`} onClick={() => { setTab(t.key); setHover(null); }}>
              {t.label}
            </button>
          ))}
          <button className="settings-close" onClick={close} aria-label="Close settings">✕</button>
        </div>
        <div className="settings-body">
          <div className="settings-rows">
            <h3 className="settings-heading">{current.label}</h3>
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
          </div>
          <aside className="settings-desc">
            <h4>{shown.label}</h4>
            <p>{shown.desc}</p>
          </aside>
        </div>
      </div>
    </div>
  );
}
