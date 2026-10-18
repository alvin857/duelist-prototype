import GameCanvas from '../GameCanvas.jsx';
import { DEFAULT_SETTINGS } from '../game/constants.js';
import { AccountChip } from './AccountPanel.jsx';
import { Chevron } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';

// Main menu (v13 look): a live CPU-vs-CPU match (random weapons and arenas, silent) behind a
// dark shade, the wordmark top-left, play modes as a big list down the left with the other
// screens under them, and the account top-right. Settings → "Static menu background" swaps the
// match for the plain backdrop.
const BATTLE = {
  mode: 'cpu', botLevel: 3, controlMode: 'arcade', settings: DEFAULT_SETTINGS,
  weapons: [], randomWeapons: [true, true], randomArena: true, arena: 'dojo',
};

function MenuBattle() {
  return (
    <div className="menu-battle" aria-hidden="true">
      <GameCanvas config={BATTLE} local={[]} background />
    </div>
  );
}

function Play({ title, sub, onClick, primary = false }) {
  return (
    <button className={`sl-play ${primary ? 'primary' : ''}`} onClick={onClick}>
      <span className="sl-play-text"><b>{title}</b><small>{sub}</small></span>
      <Chevron size={28} />
    </button>
  );
}

export default function MainMenu({ legacy = false, onMode, onOnline, onSettings, onHelp, onCatalog, onAccount, onShop, onLeaderboard }) {
  const links = [
    ['Weapons', onCatalog], ['Shop', onShop], ['Leaderboard', onLeaderboard], ['Settings', onSettings], ['Controls', onHelp],
  ];
  return (
    <div className="screen sl-screen sl-menu">
      {legacy ? <div className="sl-bg" aria-hidden="true" /> : <MenuBattle />}
      <div className="sl-menu-shade" aria-hidden="true" />
      <StageMount backdrop={{ kind: 'none' }} />
      <header className="sl-menu-top">
        <div className="sl-brand">
          <span className="sl-kicker">Prototype</span>
          <h1>Stick Duelist</h1>
        </div>
        <AccountChip onOpen={onAccount} />
      </header>
      <nav className="sl-menu-nav" aria-label="Main menu">
        <span className="sl-label">Play</span>
        <Play primary title="1 Player" sub="Duel the CPU" onClick={() => onMode('bot')} />
        <Play title="2 Player" sub="Same screen" onClick={() => onMode('pvp')} />
        <Play title="Online" sub="Rooms & quick match" onClick={onOnline} />
        <div className="sl-menu-links">
          {links.map(([label, fn]) => <button key={label} className="sl-link" onClick={fn}>{label}</button>)}
        </div>
      </nav>
    </div>
  );
}
