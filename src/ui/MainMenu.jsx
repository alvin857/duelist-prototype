import { CrossedSwordsIcon, CrownIcon, GearIcon, GlobeIcon, KeyboardIcon, SwordIcon, WeaponsIcon } from './icons.jsx';

// Main menu laid out after the wiki "Menu" screenshot: blue backdrop, title plate,
// "Best score" plaque, two navy silhouettes on shadow ellipses, dark utility tiles on the
// left and colour-coded mode tiles on the right.
function Silhouette({ flip }) {
  return (
    <svg className="silhouette" viewBox="0 0 200 220" style={flip ? { transform: 'scaleX(-1)' } : undefined} aria-hidden="true">
      <ellipse cx="100" cy="205" rx="80" ry="9" fill="#0f2147" />
      <g stroke="#172c5e" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M100 70 L96 128" />
        <path d="M98 82 L60 80 L50 54" />
        <path d="M98 82 L140 90 L150 112" />
        <path d="M96 128 L58 150 L44 195" />
        <path d="M96 128 L138 152 L150 195" />
      </g>
      <circle cx="102" cy="48" r="25" fill="#172c5e" />
    </svg>
  );
}

function Tile({ color, icon, label, onClick }) {
  return (
    <button className={`tile tile-${color}`} onClick={onClick}>
      <span className="tile-icon">{icon}</span>
      <span className="tile-label">{label}</span>
    </button>
  );
}

export default function MainMenu({ bestStreak, onMode, onOnline, onSettings, onHelp, onCatalog }) {
  return (
    <div className="screen menu-screen">
      <header className="topbar">
        <div className="title-plate">
          <span className="title-main">STICK DUELIST</span>
          <span className="title-sub">PROTOTYPE</span>
        </div>
      </header>

      <div className="plaque">
        <CrownIcon size={52} />
        <div>
          <div className="plaque-label">Best streak</div>
          <div className="plaque-value">{bestStreak}</div>
        </div>
      </div>

      <div className="stage">
        <Silhouette />
        <Silhouette flip />
      </div>

      <div className="tiles-left">
        <Tile color="slate" icon={<WeaponsIcon size={42} />} label="weapons" onClick={onCatalog} />
        <Tile color="slate" icon={<GearIcon size={38} />} label="settings" onClick={onSettings} />
        <Tile color="slate" icon={<KeyboardIcon size={38} />} label="controls" onClick={onHelp} />
      </div>
      <div className="tiles-right">
        <Tile color="blue" icon={<SwordIcon size={42} />} label="1 player" onClick={() => onMode('bot')} />
        <Tile color="green" icon={<CrossedSwordsIcon size={42} />} label="2 player" onClick={() => onMode('pvp')} />
        <Tile color="orange" icon={<GlobeIcon size={40} />} label="online" onClick={onOnline} />
      </div>
    </div>
  );
}
