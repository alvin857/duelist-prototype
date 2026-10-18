import { useAccount } from '../account/account.js';
import { privacyUrl } from '../account/api.js';
import GameCanvas from '../GameCanvas.jsx';
import { DEFAULT_SETTINGS } from '../game/constants.js';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { ITCH_URL, SITE_URL, onItch } from '../site.js';
import { CoinGlyph } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';

// Main menu (v14, an .io-game front page after mope.io): the live CPU-vs-CPU match runs behind a
// blue wash; the logo and play buttons sit in the middle, "What's new" on the left, and the
// account with the other screens as coloured tiles on the right. Settings → "Static menu
// background" swaps the match for the plain backdrop.
const BATTLE = {
  mode: 'cpu', botLevel: 3, controlMode: 'arcade', settings: DEFAULT_SETTINGS,
  weapons: [], randomWeapons: [true, true], randomArena: true, arena: 'dojo',
};

// Newest first; shown in the "What's new" panel.
const CHANGES = [
  ['v20', '13 new skins, including Halloween specials: a witch’s hat, vampire fangs, a black cat tail and a Ghost Cape for 1,000 K.O.s this October. Redesigned headphones.'],
  ['v19', 'Skins! Hats, capes and gloves to wear in every match, a daily shop of discounted cards to flip, and the shop split into tabs.'],
  ['v18', 'Now called Stickmen Party! Links between stickmen.party and the itch.io page, and website tidy-ups.'],
  ['v17', 'Smarter bots that find their way between platforms, a new HUD and a kill feed. Now at stickmen.party!'],
  ['v16', 'Sign in with Google, or link Google to your existing account.'],
  ['v15', 'New settings: key rebinding, reduce flashing, FPS counter, interface size, touch options and more.'],
  ['v14', 'A new .io look: rounded panels, chunky buttons and a blue theme.'],
  ['v13', 'The Shop and its Classic box: a classic weapon you don’t own yet, every time.'],
  ['v12', 'Leaderboard for K.O.s, weapons and coins. Reworked match setup.'],
  ['v11', 'Accounts and coins: earn them against the CPU, spend them on weapons.'],
  ['v10', 'Every classic weapon reworked, with new moves, sounds and balance.'],
];

function MenuBattle() {
  return (
    <div className="menu-battle" aria-hidden="true">
      <GameCanvas config={BATTLE} local={[]} background />
    </div>
  );
}

const Icon = ({ d }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={d} fill="currentColor" /></svg>;
const ICONS = {
  shop: 'M4 7h16l-1.5 9.5a2 2 0 0 1-2 1.5h-9a2 2 0 0 1-2-1.5zM8 7V5a4 4 0 0 1 8 0v2h-2V5a2 2 0 0 0-4 0v2z',
  weapons: 'M14.5 3 21 3v6.5l-9.8 9.8 1.4 1.4-1.4 1.4-2.1-2.1-3 3L3 20.9l3-3-2.1-2.1 1.4-1.4 1.4 1.4zM16 6.5 7.6 14.9l1.4 1.4L17.5 8z',
  leaderboard: 'M7 4h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 15.9V18h3v2H8v-2h3v-2.1A5 5 0 0 1 8.3 13H8a4 4 0 0 1-4-4V6h3zm0 4H6v1a2 2 0 0 0 1 1.7zm10 0v2.7A2 2 0 0 0 18 9V8z',
  settings: 'M12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM10.6 2h2.8l.5 2.6 1.8.8 2.2-1.5 2 2-1.5 2.2.8 1.8 2.6.5v2.8l-2.6.5-.8 1.8 1.5 2.2-2 2-2.2-1.5-1.8.8-.5 2.6h-2.8l-.5-2.6-1.8-.8-2.2 1.5-2-2 1.5-2.2-.8-1.8L2 13.4v-2.8l2.6-.5.8-1.8-1.5-2.2 2-2 2.2 1.5 1.8-.8z',
  skins: 'M8.5 3 12 5l3.5-2L21 6.5 18.5 11 17 10v10H7V10l-1.5 1L3 6.5zM12 7.2 9.3 5.6 5.7 7.1l.6 1.1L9 6.7V18h6V6.7l2.7 1.5.6-1.1-3.6-1.5z',
  controls: 'M7 7h10a5 5 0 0 1 0 10c-1.6 0-2.4-1-3-2h-4c-.6 1-1.4 2-3 2A5 5 0 0 1 7 7zm0 3v1.5H5.5v1H7V14h1v-1.5h1.5v-1H8V10zm9 .5a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm2 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
};

// tone: a full class name (io-gold …), written out so CSS tooling can see it's used.
function Tile({ tone, icon, label, onClick }) {
  return (
    <button className={`io-tile ${tone}`} onClick={onClick}>
      <Icon d={ICONS[icon]} />
      <span>{label}</span>
    </button>
  );
}

// itch.io's mark, simplified: the storefront awning over a controller face.
const ItchLogo = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
    <path fill="currentColor" d="M4.2 3h15.6l2.2 3.4v1.4a2.2 2.2 0 0 1-4 1.2 2.2 2.2 0 0 1-4 0 2.2 2.2 0 0 1-4 0 2.2 2.2 0 0 1-4 0A2.2 2.2 0 0 1 2 7.8V6.4zM3.4 10.6a3.6 3.6 0 0 0 4.6-.4 3.6 3.6 0 0 0 4 .7 3.6 3.6 0 0 0 4-.7 3.6 3.6 0 0 0 4.6.4c.4 3.2.4 6.2-.3 8.4-.9 1.4-5 2-8.3 2s-7.4-.6-8.3-2c-.7-2.2-.7-5.2-.3-8.4zM9 13.4l-1.4 1.8L9 17h1.2l-.6-1.8.6-1.8zm6 0h-1.2l.6 1.8-.6 1.8H15l1.4-1.8z" />
  </svg>
);

// Links between the two homes; the one you're on says so instead.
function SiteLinks() {
  const itch = onItch();
  return (
    <div className="io-sites">
      <a className="io-site io-site-web" href={SITE_URL} target="_blank" rel="noopener noreferrer">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} width="26" height="26" alt="" />
        <span><b>stickmen.party</b><small>{itch ? 'Official website' : 'You’re here'}</small></span>
      </a>
      <a className="io-site io-site-itch" href={ITCH_URL} target="_blank" rel="noopener noreferrer">
        <ItchLogo />
        <span><b>itch.io</b><small>{itch ? 'You’re here' : 'Rate the game'}</small></span>
      </a>
    </div>
  );
}

function AccountBox({ onAccount }) {
  const a = useAccount();
  if (a.status === 'loading') return <p className="sl-note">Connecting…</p>;
  if (a.status === 'guest') {
    return (
      <>
        <p className="io-small">{a.offline ? 'Can’t reach the game server right now.' : 'Sign in to keep your coins and weapons.'}</p>
        <button className="sl-btn primary io-wide" onClick={onAccount}>Sign in</button>
      </>
    );
  }
  return (
    <button className="io-me" onClick={onAccount}>
      <span className="io-me-name">{a.name}</span>
      <span className="io-me-stats">
        <span><CoinGlyph size={16} />{a.status === 'playtest' ? '∞' : a.coins ?? '–'}</span>
        <span>{a.owned.size}/{WEAPON_KEYS.length} weapons</span>
      </span>
    </button>
  );
}

export default function MainMenu({ legacy = false, onMode, onOnline, onSettings, onHelp, onCatalog, onSkins, onAccount, onShop, onLeaderboard }) {
  return (
    <div className="screen sl-screen io-menu">
      {legacy ? <div className="sl-bg" aria-hidden="true" /> : <MenuBattle />}
      <div className="io-wash" aria-hidden="true" />
      <StageMount />
      <main className="io-layout">
        <aside className="io-panel io-news">
          <h2 className="io-head">What’s new</h2>
          <ul>
            {CHANGES.map(([v, text]) => <li key={v}><b>{v}</b><span>{text}</span></li>)}
          </ul>
        </aside>

        <section className="io-center">
          <h1 className="io-logo">Stickmen<span>Party</span></h1>
          <div className="io-panel io-play">
            <button className="io-play-btn" onClick={() => onMode('bot')}>
              <b>Play</b><small>1 player · duel the CPU</small>
            </button>
            <div className="io-play-row">
              <button className="sl-btn" onClick={() => onMode('pvp')}>2 Player</button>
              <button className="sl-btn" onClick={onOnline}>Online</button>
            </div>
          </div>
        </section>

        <aside className="io-side">
          <div className="io-panel">
            <h2 className="io-head">Account &amp; Shop</h2>
            <div className="io-account"><AccountBox onAccount={onAccount} /></div>
            <div className="io-tiles">
              <Tile tone="io-gold" icon="shop" label="Shop" onClick={onShop} />
              <Tile tone="io-violet" icon="weapons" label="Weapons" onClick={onCatalog} />
              <Tile tone="io-pink" icon="skins" label="Skins" onClick={onSkins} />
              <Tile tone="io-red" icon="leaderboard" label="Leaderboard" onClick={onLeaderboard} />
              <Tile tone="io-teal" icon="settings" label="Settings" onClick={onSettings} />
              <Tile tone="io-orange" icon="controls" label="Controls" onClick={onHelp} />
            </div>
            <SiteLinks />
          </div>
        </aside>
      </main>
      <footer className="io-foot"><a href={privacyUrl()} target="_blank" rel="noopener noreferrer">Privacy policy</a></footer>
    </div>
  );
}
