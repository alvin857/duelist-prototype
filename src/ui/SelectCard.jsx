import { ArrowIcon, CheckIcon, CrossIcon, DiceIcon } from './icons.jsx';

// Selection card from the wiki screenshots: white-bordered frame, orange arrows to cycle (or
// tap the preview to open a picker), navy bottom band with a dice (random) button and a check / cross.
// variant "weapon": light-blue card with the name top-left (Laser_Sword_Select / Scepter_Select).
// variant "map": full-bleed preview with the name in the bottom band (DojoSelection / Map29Selected).
export default function SelectCard({ variant = 'map', name, children, onPrev, onNext, onOpen, onRandom, ok = true, onToggle, header }) {
  return (
    <div className={`select-card ${variant}`}>
      {header && <div className="select-header">{header}</div>}
      <div className="select-frame">
        {variant === 'weapon' && <div className="select-title">{name}</div>}
        {onOpen ? (
          <button className="select-preview open" onClick={onOpen} aria-label={`Change ${name}`}>
            {children}
            <span className="change-hint">tap to change</span>
          </button>
        ) : <div className="select-preview">{children}</div>}
        {onPrev && <button className="arrow left" onClick={onPrev} aria-label="Previous"><ArrowIcon dir={-1} /></button>}
        {onNext && <button className="arrow right" onClick={onNext} aria-label="Next"><ArrowIcon dir={1} /></button>}
        <div className="select-band">
          <button className="icon-btn" onClick={onRandom} aria-label="Random"><DiceIcon size={40} /></button>
          {variant === 'map' ? <span className="band-name">{name}</span> : <span />}
          <button className="icon-btn" onClick={onToggle} aria-label={ok ? 'Selected' : 'Excluded'}>
            {ok ? <CheckIcon size={36} /> : <CrossIcon size={36} />}
          </button>
        </div>
      </div>
    </div>
  );
}
