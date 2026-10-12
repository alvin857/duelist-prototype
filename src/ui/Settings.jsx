import { ArrowIcon, CheckIcon, CrossIcon, HomeIcon } from './icons.jsx';

// Match parameters from the recovered ParamManager / S_Data_GameSettings fields
// (Gravity, InstantKO, DamageMultiplier, jumpTime, jumpForce), presented as the game's
// white-bordered mode cards with a navy label band.
const STEPPERS = [
  { key: 'DamageMultiplier', label: 'Damage', min: 0.5, max: 3, step: 0.25, fmt: (v) => `×${v}` },
  { key: 'JumpForce', label: 'Jump force (classic)', min: 75, max: 300, step: 25, fmt: (v) => v },
  { key: 'JumpCharge', label: 'Jump charge (classic)', min: 0.1, max: 1.5, step: 0.1, fmt: (v) => `${v.toFixed(1)}s` },
  { key: 'winScore', label: 'Rounds to win', min: 1, max: 10, step: 1, fmt: (v) => v },
];
const TOGGLES = [
  { key: 'Arcade', label: 'Arcade controls' },
  { key: 'Gravity', label: 'Gravity' },
  { key: 'InstantKO', label: 'Instant KO' },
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
      <header className="topbar">
        <button className="icon-btn home" onClick={onBack} aria-label="Back to menu"><HomeIcon /></button>
        <div className="screen-title">settings</div>
      </header>
      <div className="param-grid">
        {TOGGLES.map((t) => (
          <ParamCard key={t.key} label={t.label}>
            <button className="icon-btn big" onClick={() => set(t.key, settings[t.key] === false)}>
              {settings[t.key] !== false ? <CheckIcon size={64} /> : <CrossIcon size={64} />}
            </button>
          </ParamCard>
        ))}
        <ParamCard label="On-screen joysticks">
          <button className="icon-btn big" onClick={() => setTouch(!touch)}>
            {touch ? <CheckIcon size={64} /> : <CrossIcon size={64} />}
          </button>
        </ParamCard>
        {STEPPERS.map((p) => {
          const v = settings[p.key];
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
