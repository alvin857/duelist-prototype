import { useEffect } from 'react';

// Shared pieces of the menu UI (styles: the .sl-* rules in style.css; the .io look since v14).

export const Chevron = ({ dir = 1, size = 22 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d={dir > 0 ? 'M9 5 L16 12 L9 19' : 'M15 5 L8 12 L15 19'} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const DiceGlyph = ({ size = 18 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" strokeWidth="2" />
    {[[8.5, 8.5], [15.5, 15.5], [12, 12]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.6" fill="currentColor" />)}
  </svg>
);

export const LockGlyph = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d="M7.5 11 V8 a4.5 4.5 0 0 1 9 0 V11" fill="none" stroke="currentColor" strokeWidth="2.2" />
    <rect x="5" y="11" width="14" height="10" rx="1.5" fill="currentColor" />
  </svg>
);

// Coin: a gold disc (the economy's currency).
export const CoinGlyph = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" fill="#ffd23f" />
    <circle cx="12" cy="12" r="6" fill="none" stroke="#e0a800" strokeWidth="1.6" />
  </svg>
);

// Screen header: back button, small kicker over the title, optional content on the right.
export function ScreenHeader({ kicker, title, onBack, backLabel = 'Menu', right = null, children = null }) {
  return (
    <header className="sl-top">
      {onBack && <button className="sl-back" onClick={onBack} aria-label={`Back: ${backLabel}`}><Chevron dir={-1} /><span>{backLabel}</span></button>}
      <div className="sl-heading">
        {kicker && <span className="sl-kicker">{kicker}</span>}
        <h1 className="sl-title">{title}</h1>
      </div>
      {children}
      {right && <div className="sl-top-right">{right}</div>}
    </header>
  );
}

// Segmented control: options [[value, label]].
export function Seg({ options, value, onChange, label, disabled = false }) {
  return (
    <div className="sl-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={String(v)} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} disabled={disabled} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

// ‹ value › stepper.
export function Stepper({ value, onPrev, onNext, prevOff = false, nextOff = false, label = '' }) {
  return (
    <span className="sl-stepper">
      <button disabled={prevOff} onClick={onPrev} aria-label={`${label}: less`}><Chevron dir={-1} /></button>
      <b>{value}</b>
      <button disabled={nextOff} onClick={onNext} aria-label={`${label}: more`}><Chevron dir={1} /></button>
    </span>
  );
}

// Centred modal panel over a dimmed screen. Escape or a click outside closes it.
export function Modal({ onClose, className = '', children, label, closable = true }) {
  useEffect(() => {
    if (!closable) return undefined;
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [closable, onClose]);
  return (
    <div className="sl-overlay" onClick={closable ? onClose : undefined}>
      <div className={`sl-panel sl-modal ${className}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

// Modal title row with a close button.
export function ModalHead({ kicker, title, onClose, closeDisabled = false }) {
  return (
    <header className="sl-panel-head">
      <div>
        {kicker && <span className="sl-kicker">{kicker}</span>}
        <h2 className="sl-title">{title}</h2>
      </div>
      {onClose && <button className="sl-x" onClick={onClose} disabled={closeDisabled} aria-label="Close">✕</button>}
    </header>
  );
}
