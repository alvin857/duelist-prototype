import GameCanvas from '../GameCanvas.jsx';
import { DEFAULT_SETTINGS } from '../game/constants.js';
import { uiBurst } from './uiParticles.js';
import StageMount from './stage/StageMount.jsx';
import { AccountChip } from './AccountPanel.jsx';
import { BoxIcon, CrownIcon, CrossedSwordsIcon, GearIcon, GlobeIcon, KeyboardIcon, SwordIcon, WeaponsIcon } from './icons.jsx';

// Main menu laid out after the wiki "Menu" screenshot: title plate, dark utility tiles on the
// left and colour-coded mode tiles on the right, over a live CPU-vs-CPU match (random weapons
// and arenas, silent, dimmed) instead of the static backdrop.
const BATTLE = {
  mode: 'cpu', botLevel: 3, controlMode: 'arcade', settings: DEFAULT_SETTINGS,
  weapons: [], randomWeapons: [true, true], randomArena: true, arena: 'dojo',
};

// Classic menu (Settings → Classic menu): two sparring navy silhouettes with a clash spark.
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

// Pixi spark spray when the CSS clash flash peaks (48% of its 1.6 s loop).
function clashBurst(e) {
  const el = e.currentTarget;
  setTimeout(() => {
    if (!el.isConnected) return;
    const r = el.getBoundingClientRect();
    uiBurst(r.left + r.width / 2, r.top + r.height / 2, { colors: ['#ffe23c', '#ffffff', '#ffb02e'], n: 22, speed: 620, stars: 0.3 });
  }, 0.47 * 1600);
}

function MenuBattle() {
  return (
    <div className="menu-battle" aria-hidden="true">
      <GameCanvas config={BATTLE} local={[]} background />
    </div>
  );
}

// Menu tiles: slanted panels; the mode tiles form a mosaic of big colour blocks with a subtitle.
function Tile({ color, icon, label, sub, big = false, onClick }) {
  return (
    <button className={`tile tile-${color} ${big ? 'tile-big' : ''} ${sub ? 'tile-mode' : ''}`} onClick={onClick}>
      <span className="tile-icon">{icon}</span>
      <span className="tile-text">
        <span className="tile-label">{label}</span>
        {sub && <span className="tile-sub">{sub}</span>}
      </span>
    </button>
  );
}

export default function MainMenu({ legacy = false, onMode, onOnline, onSettings, onHelp, onCatalog, onAccount, onBox, onLeaderboard }) {
  return (
    <div className="screen menu-screen">
      {!legacy && <MenuBattle />}
      <StageMount backdrop={legacy ? { kind: 'select', accent: '#ffd34d' } : { kind: 'menu', accent: '#ffd34d' }} />
      <header className="topbar">
        <div className="title-plate">
          <span className="title-main">STICK DUELIST</span>
          <span className="title-sub">PROTOTYPE</span>
        </div>
        <AccountChip onOpen={onAccount} />
      </header>

      {legacy ? (
        <div className="stage">
          <Silhouette />
          <Silhouette flip />
          <span className="clash-spark" aria-hidden="true" onAnimationStart={clashBurst} onAnimationIteration={clashBurst} />
        </div>
      ) : <div className="stage" />}

      <div className="tiles-left">
        <Tile color="slate" icon={<WeaponsIcon size={42} />} label="weapons" onClick={onCatalog} />
        <Tile color="slate" icon={<BoxIcon size={42} />} label="weapons box" onClick={onBox} />
        <Tile color="slate" icon={<CrownIcon size={40} />} label="leaderboard" onClick={onLeaderboard} />
        <Tile color="slate" icon={<GearIcon size={38} />} label="settings" onClick={onSettings} />
        <Tile color="slate" icon={<KeyboardIcon size={38} />} label="controls" onClick={onHelp} />
      </div>
      <div className="tiles-right">
        <Tile big color="blue" icon={<SwordIcon size={42} />} label="1 player" sub="duel the CPU" onClick={() => onMode('bot')} />
        <Tile color="green" icon={<CrossedSwordsIcon size={42} />} label="2 player" sub="same screen" onClick={() => onMode('pvp')} />
        <Tile color="orange" icon={<GlobeIcon size={40} />} label="online" sub="rooms & quick" onClick={onOnline} />
      </div>
    </div>
  );
}
