import { ArrowIcon, CheckIcon, CrossIcon, HomeIcon } from './icons.jsx';
import StageMount from './stage/StageMount.jsx';
import { EFFECT_LEVELS } from '../render/prefs.js';

// Match parameters from the recovered ParamManager / S_Data_GameSettings fields
// (Gravity, InstantKO, DamageMultiplier, jumpTime, jumpForce), presented as the game's
// white-bordered mode cards with a navy label band.
const pct = (v) => `${Math.round(v * 100)}%`;
const STEPPERS = [
  { key: 'MusicVolume', label: 'Music volume', min: 0, max: 1, step: 0.1, fmt: pct, def: 0.55 },
  { key: 'SfxVolume', label: 'Effects volume', min: 0, max: 1, step: 0.1, fmt: pct, def: 0.8 },
  { key: 'DamageMultiplier', label: 'Damage', min: 0.5, max: 3, step: 0.25, fmt: (v) => `×${v}` },
  { key: 'JumpForce', label: 'Jump force (classic)', min: 75, max: 300, step: 25, fmt: (v) => v },
  { key: 'JumpCharge', label: 'Jump charge (classic)', min: 0.1, max: 1.5, step: 0.1, fmt: (v) => `${v.toFixed(1)}s` },
  { key: 'winScore', label: 'Rounds to win', min: 1, max: 10, step: 1, fmt: (v) => v },
];
// def: value when the setting has never been changed.
const TOGGLES = [
  { key: 'Music', label: 'Music', def: true },
  { key: 'Sfx', label: 'Sound effects', def: true },
  { key: 'LegacyMenu', label: 'Classic menu', def: false },
  { key: 'PixiRenderer', label: 'PixiJS renderer', def: true },
  { key: 'ScreenShake', label: 'Screen shake', def: false },
  { key: 'Arcade', label: 'Arcade controls' },
  { key: 'Gravity', label: 'Gravity' },
  { key: 'InstantKO', label: 'Instant KO' },
  { key: 'EnergyShield', label: 'Shield (hold down)' },
];

// Pick-one settings, cycled with the arrows.
const CHOICES = [
  { key: 'Effects', label: 'Visual effects', options: EFFECT_LEVELS, def: 'high' },
];

function ParamCard({ label, children }) {
  return (
    <div className="param-card">
      <div className="param-body">{children}</div>
      <div className="param-band">{label}</div>
    </div>
  );
}

export default function Settings({ settings, setSettings, touch, setTouch, onBack }) {
  const set = (k, v) => setSettings((s) => ({ ...s, [k]: v }));
  const round = (v, step) => Math.round(v / step) * step;

  return (
    <div className="screen settings-screen">
      <StageMount backdrop={{ kind: 'select', accent: '#9fd0ff' }} />
      <header className="topbar">
        <button className="icon-btn home" onClick={onBack} aria-label="Back to menu"><HomeIcon /></button>
        <div className="screen-title">settings</div>
      </header>
      <div className="param-grid">
        {TOGGLES.map((t) => (
          <ParamCard key={t.key} label={t.label}>
            <button className="icon-btn big" onClick={() => set(t.key, !(settings[t.key] ?? t.def ?? true))}>
              {settings[t.key] ?? t.def ?? true ? <CheckIcon size={64} /> : <CrossIcon size={64} />}
            </button>
          </ParamCard>
        ))}
        <ParamCard label="On-screen joysticks">
          <button className="icon-btn big" onClick={() => setTouch(!touch)}>
            {touch ? <CheckIcon size={64} /> : <CrossIcon size={64} />}
          </button>
        </ParamCard>
        {CHOICES.map((c) => {
          const i = Math.max(0, c.options.indexOf(settings[c.key] ?? c.def));
          const step = (d) => set(c.key, c.options[(i + d + c.options.length) % c.options.length]);
          return (
            <ParamCard key={c.key} label={c.label}>
              <button className="icon-btn" onClick={() => step(-1)} aria-label="Previous">
                <ArrowIcon dir={-1} size={40} />
              </button>
              <span className="param-value">{c.options[i]}</span>
              <button className="icon-btn" onClick={() => step(1)} aria-label="Next">
                <ArrowIcon dir={1} size={40} />
              </button>
            </ParamCard>
          );
        })}
        {STEPPERS.map((p) => {
          const v = settings[p.key] ?? p.def;
          return (
            <ParamCard key={p.key} label={p.label}>
              <button className="icon-btn" onClick={() => set(p.key, Math.max(p.min, round(v - p.step, p.step)))} aria-label="Decrease">
                <ArrowIcon dir={-1} size={40} />
              </button>
              <span className="param-value">{p.fmt(v)}</span>
              <button className="icon-btn" onClick={() => set(p.key, Math.min(p.max, round(v + p.step, p.step)))} aria-label="Increase">
                <ArrowIcon dir={1} size={40} />
              </button>
            </ParamCard>
          );
        })}
      </div>
    </div>
  );
}
