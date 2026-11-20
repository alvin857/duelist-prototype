import { useEffect, useRef, useState } from 'react';
import { COLORS } from '../game/engine.js';
import { coinText, useAccount } from '../account/account.js';
import { privacyUrl, termsUrl } from '../account/api.js';
import GameCanvas from '../GameCanvas.jsx';
import { DEFAULT_SETTINGS } from '../game/constants.js';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { DISCORD_URL, ITCH_URL, SITE_URL, onCrazyGames, onItch } from '../site.js';
import { CHANGES, WHATS_NEW, newsUnread } from '../news.js';
import { CoinGlyph } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';
import { Avatar, LevelBadge, RankBadge, RoleTags } from './Profile.jsx';
import { OnlineCount } from './Reports.jsx';
import { seasonAt, tierOf } from '../game/seasons.js';
import { DiscordLogo, PollIcon } from './icons.jsx';
import { timeLeft, usePolls } from '../account/polls.js';
import { useFriends } from '../account/friends.js';
import { levelColor } from '../game/levels.js';

// Main menu (v14 .io-game look; v23 layout): the live CPU-vs-CPU match runs behind a blue wash.
// The logo, play buttons and "What's new" stack down the left, the middle stays open so the
// match shows through, and "Menus" (the account and every other screen) fills the right third.
// Settings → "Static menu background" swaps the match for the plain backdrop.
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

const Icon = ({ d }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={d} fill="currentColor" /></svg>;
const ICONS = {
  shop: 'M4 7h16l-1.5 9.5a2 2 0 0 1-2 1.5h-9a2 2 0 0 1-2-1.5zM8 7V5a4 4 0 0 1 8 0v2h-2V5a2 2 0 0 0-4 0v2z',
  weapons: 'M14.5 3 21 3v6.5l-9.8 9.8 1.4 1.4-1.4 1.4-2.1-2.1-3 3L3 20.9l3-3-2.1-2.1 1.4-1.4 1.4 1.4zM16 6.5 7.6 14.9l1.4 1.4L17.5 8z',
  leaderboard: 'M7 4h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 15.9V18h3v2H8v-2h3v-2.1A5 5 0 0 1 8.3 13H8a4 4 0 0 1-4-4V6h3zm0 4H6v1a2 2 0 0 0 1 1.7zm10 0v2.7A2 2 0 0 0 18 9V8z',
  settings: 'M12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM10.6 2h2.8l.5 2.6 1.8.8 2.2-1.5 2 2-1.5 2.2.8 1.8 2.6.5v2.8l-2.6.5-.8 1.8 1.5 2.2-2 2-2.2-1.5-1.8.8-.5 2.6h-2.8l-.5-2.6-1.8-.8-2.2 1.5-2-2 1.5-2.2-.8-1.8L2 13.4v-2.8l2.6-.5.8-1.8-1.5-2.2 2-2 2.2 1.5 1.8-.8z',
  skins: 'M8.5 3 12 5l3.5-2L21 6.5 18.5 11 17 10v10H7V10l-1.5 1L3 6.5zM12 7.2 9.3 5.6 5.7 7.1l.6 1.1L9 6.7V18h6V6.7l2.7 1.5.6-1.1-3.6-1.5z',
  quests: 'M6 3h10l3 3v15H6zm2 5v2h2V8zm4 0v2h5V8zm-4 4v2h2v-2zm4 0v2h5v-2zm-4 4v2h2v-2zm4 0v2h5v-2z',
  friends: 'M9 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zm7.5 1.5a2.75 2.75 0 1 1 0 5.5 2.75 2.75 0 0 1 0-5.5zM2 19c0-3.3 3.1-6 7-6s7 2.7 7 6v1H2zm15.2-6.4c2.7.3 4.8 2.4 4.8 5v1.4h-4.2c0-2.5-.2-4.6-.6-6.4z',
  market: 'M3 4h18l1.2 5.2a3 3 0 0 1-5.2 2.3 3 3 0 0 1-5 0 3 3 0 0 1-5 0A3 3 0 0 1 1.8 9.2zM4 13.4a4.6 4.6 0 0 0 2 .1V19h12v-5.5a4.6 4.6 0 0 0 2-.1V21H4zM9 14.5h6V19H9z',
  reports: 'M5 2h2v1h11l-2 5 2 5H7v9H5zm2 3v6h8.1l-1.2-3 1.2-3z',
  news: 'M4 5h13v13a1 1 0 0 0 2 0V8h2v10a3 3 0 0 1-3 3H6a2 2 0 0 1-2-2zm2 2v4h9V7zm0 6v2h9v-2zm0 4v2h9v-2z',
};

// The menu's screens, all in the Play button's blue (v21). Hovering one plays its clip (v23,
// public/clips: short recordings of the game made for each screen), restarted from the beginning
// each time. Clips download only once the pointer first reaches the Menus panel.
const CLIP_DIR = `${import.meta.env.BASE_URL}clips/`;
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce), (hover: none)').matches;

function Tile({ icon, label, clip, unread, badge = 0, onClick }) {
  const video = useRef(null);
  const start = () => {
    const v = video.current;
    if (!v || calm()) return;
    v.currentTime = 0;
    v.play().catch(() => {}); // can't play (format, data saver): the tile stays as it is
  };
  const stop = () => video.current?.pause();
  return (
    <button className={`io-tile ${unread ? 'news-unread' : ''}`} onClick={onClick} onPointerEnter={start} onPointerLeave={stop} onFocus={start} onBlur={stop}>
      {clip && <video ref={video} className="io-tile-clip" src={`${CLIP_DIR}${clip}.webm`} muted loop playsInline preload="none" aria-hidden="true" />}
      <span className="io-tile-label"><Icon d={ICONS[icon]} /><span>{label}</span></span>
      {badge > 0 && <i className="io-tile-badge" aria-label={`${badge} new`}>{badge > 9 ? '9+' : badge}</i>}
    </button>
  );
}

// v31: the ranked season, across the top of the tiles: your rank badge, tier, RP and days left.
function SeasonTile({ onClick }) {
  const a = useAccount();
  const s = seasonAt();
  const r = a.status === 'signed-in' ? a.profile?.ranked : null;
  const t = tierOf(r?.rp ?? 0);
  const days = Math.max(0, Math.ceil((s.end - Date.now()) / 864e5));
  return (
    <button className="io-tile io-season" onClick={onClick} style={{ '--lv': t.color }}>
      <RankBadge tier={t.key} size={36} />
      <span className="io-season-text">
        <b>Season {s.n}{r ? ` · ${t.name}` : ''}</b>
        <small>{r ? `${r.rp.toLocaleString()} RP · ` : 'Ranked · '}{days} day{days === 1 ? '' : 's'} left</small>
      </span>
      <span className="io-season-go" aria-hidden="true">›</span>
    </button>
  );
}

// Fetch every tile clip the first time the pointer enters the panel, so hovers start at once.
function preloadClips(e) {
  if (calm()) return;
  for (const v of e.currentTarget.querySelectorAll('video.io-tile-clip')) {
    if (v.preload !== 'auto') { v.preload = 'auto'; v.load(); }
  }
}

// itch.io's mark, simplified: the storefront awning over a controller face.
const ItchLogo = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
    <path fill="currentColor" d="M4.2 3h15.6l2.2 3.4v1.4a2.2 2.2 0 0 1-4 1.2 2.2 2.2 0 0 1-4 0 2.2 2.2 0 0 1-4 0 2.2 2.2 0 0 1-4 0A2.2 2.2 0 0 1 2 7.8V6.4zM3.4 10.6a3.6 3.6 0 0 0 4.6-.4 3.6 3.6 0 0 0 4 .7 3.6 3.6 0 0 0 4-.7 3.6 3.6 0 0 0 4.6.4c.4 3.2.4 6.2-.3 8.4-.9 1.4-5 2-8.3 2s-7.4-.6-8.3-2c-.7-2.2-.7-5.2-.3-8.4zM9 13.4l-1.4 1.8L9 17h1.2l-.6-1.8.6-1.8zm6 0h-1.2l.6 1.8-.6 1.8H15l1.4-1.8z" />
  </svg>
);

// v32: the poll tile in the phone, beside the Season tile, while a poll is open: the poll icon,
// time left, and a dot when there's one you haven't voted in.
function PollTile({ onClick }) {
  const s = usePolls();
  const a = useAccount();
  const open = s.polls.filter((p) => p.open);
  if (!open.length) return null;
  const unvoted = a.status === 'signed-in' ? open.filter((p) => !p.yours).length : 0;
  const soonest = Math.min(...open.map((p) => p.end));
  return (
    <button className="io-tile io-poll" onClick={onClick} aria-label={`Poll${unvoted ? ': not voted yet' : ''}`}>
      <PollIcon size={30} />
      <span className="io-poll-text"><b>Poll</b><small>{timeLeft(soonest - Date.now())} left</small></span>
      {unvoted > 0 && <i className="io-tile-badge io-poll-dot" aria-hidden="true">{unvoted > 1 ? unvoted : '!'}</i>}
    </button>
  );
}

// ---- Phone home screen (v34, experimental: Settings → Phone app icons) ---------------------------
// The phone laid out like a home screen, so it reads at a glance: two widgets (the season and,
// while one is open, the poll), the menus as app icons in rows of four, and the site links in a
// dock. Only while the phone itself is drawn (big enough screens); elsewhere the tiles stay.
const FRAMED = '(min-width: 901px) and (min-height: 600px)';
function useFramed() {
  const [on, setOn] = useState(() => window.matchMedia?.(FRAMED).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(FRAMED);
    if (!m) return undefined;
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return on;
}

function SeasonWidget({ onClick }) {
  const a = useAccount();
  const s = seasonAt();
  const r = a.status === 'signed-in' ? a.profile?.ranked : null;
  const t = tierOf(r?.rp ?? 0);
  const days = Math.max(0, Math.ceil((s.end - Date.now()) / 864e5));
  return (
    <button className="ph-widget ph-season" onClick={onClick} style={{ '--lv': t.color }}>
      <RankBadge tier={t.key} size={46} />
      <b>Season {s.n}</b>
      <span>{r ? <>{t.name} · {r.rp.toLocaleString()} RP</> : 'Ranked'}</span>
      <small>{days} day{days === 1 ? '' : 's'} left</small>
    </button>
  );
}

function PollWidget({ onClick }) {
  const s = usePolls();
  const a = useAccount();
  const open = s.polls.filter((p) => p.open);
  if (!open.length) return null;
  const unvoted = a.status === 'signed-in' ? open.filter((p) => !p.yours).length : 0;
  const soonest = Math.min(...open.map((p) => p.end));
  return (
    <button className="ph-widget ph-poll" onClick={onClick} aria-label={`Poll${unvoted ? ': not voted yet' : ''}`}>
      <PollIcon size={44} />
      <b>Poll</b>
      <span>{open[0].title}</span>
      <small>{timeLeft(soonest - Date.now())} left</small>
      {unvoted > 0 && <i className="io-tile-badge io-poll-dot" aria-hidden="true">{unvoted > 1 ? unvoted : '!'}</i>}
    </button>
  );
}

function AppIcon({ icon, label, colors, badge = 0, dot = false, onClick }) {
  return (
    <button className="ph-app" onClick={onClick}>
      <span className="ph-app-icon" style={{ '--a': colors[0], '--b': colors[1] }}>
        <Icon d={ICONS[icon]} />
        {badge > 0 && <i className="io-tile-badge" aria-label={`${badge} new`}>{badge > 9 ? '9+' : badge}</i>}
        {dot && <i className="ph-app-dot" aria-label="new" />}
      </span>
      <span className="ph-app-label">{label}</span>
    </button>
  );
}

function Dock() {
  const link = (cls, href, label, art) => (
    <a className="ph-app" href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
      <span className={`ph-app-icon ${cls}`}>{art}</span>
    </a>
  );
  const cg = onCrazyGames(); // CrazyGames: Discord only
  return (
    <nav className="ph-dock" aria-label="Links">
      {!cg && link('ph-dock-web', SITE_URL, 'stickmen.party', <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />)}
      {!cg && link('ph-dock-itch', ITCH_URL, 'itch.io: rate the game', <ItchLogo />)}
      {link('ph-dock-discord', DISCORD_URL, 'Discord: join the community', <DiscordLogo />)}
    </nav>
  );
}

// Links between the two homes; the one you're on says so instead.
function SiteLinks() {
  const itch = onItch();
  if (onCrazyGames()) {
    return (
      <div className="io-sites">
        <a className="io-site io-site-discord" href={DISCORD_URL} target="_blank" rel="noopener noreferrer">
          <DiscordLogo />
          <span><b>Discord</b><small>Join the community</small></span>
        </a>
      </div>
    );
  }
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
      <a className="io-site io-site-discord" href={DISCORD_URL} target="_blank" rel="noopener noreferrer">
        <DiscordLogo />
        <span><b>Discord</b><small>Join the community</small></span>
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
      <span className="io-me-name">
        <Avatar avatar={a.looks.avatar} size={30} />
        {a.name}
        <RoleTags roles={a.roles} />
        {a.profile && <LevelBadge level={a.profile.level.level} size={26} />}
      </span>
      {a.profile && <span className="xp-bar io-me-xp" style={{ '--lv': levelColor(a.profile.level.level) }}><i style={{ width: `${Math.round(a.profile.level.progress * 100)}%` }} /></span>}
      <span className="io-me-stats">
        <span><CoinGlyph size={16} />{coinText(a)}</span>
        <span>{a.owned.size}/{WEAPON_KEYS.length} weapons</span>
      </span>
    </button>
  );
}

// ---- Phone menu (v30, experimental) -------------------------------------------------------------
// The Menus panel drawn as a phone: bezel, status bar (live clock, signal, wifi, battery), a home
// bar, and a stickman's arms holding it from below, round hands gripping the sides over the bezel
// so they never cover the screen. The arms live in a fixed layer (so they can reach off the bottom
// of the screen without making the menu scroll), placed over the phone by measuring it, and moves
// with it: the phone and the arm share the same rise-in, a slow, slight sideways sway (no
// up-and-down bob, which made the text shimmer) and the press dip.

function Clock() {
  const fmt = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
  const [t, setT] = useState(fmt);
  useEffect(() => { const id = setInterval(() => setT(fmt()), 15e3); return () => clearInterval(id); }, []);
  return <span className="ph-time">{t}</span>;
}

function StatusBar() {
  return (
    <div className="ph-status" aria-hidden="true">
      <Clock />
      <i className="ph-island" />
      <span className="ph-icons">
        <svg viewBox="0 0 18 12" width="18" height="12"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
        <svg viewBox="0 0 16 12" width="16" height="12"><path d="M8 12 5.6 9.2a3.4 3.4 0 0 1 4.8 0zM3.5 7.1a6.4 6.4 0 0 1 9 0l1.6-1.8a8.8 8.8 0 0 0-12.2 0zM.2 3.3a11.2 11.2 0 0 1 15.6 0L16 3.1V3a13.6 13.6 0 0 0-16 0z" /></svg>
        <svg viewBox="0 0 27 12" width="27" height="12"><rect x="0.6" y="0.6" width="22.8" height="10.8" rx="3" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.5" /><rect x="2.4" y="2.4" width="15" height="7.2" rx="1.6" /><path d="M25 4v4a2 2 0 0 0 0-4z" opacity="0.5" /></svg>
      </span>
    </div>
  );
}

// The arms: measured to the phone's box (its column, which never moves, so the phone's own
// animation doesn't throw the measurement off), drawn in its coordinates (x: 0 → width, y: 0 → height).
function PhoneArms({ phone }) {
  const [box, setBox] = useState(null);
  // A passive effect: the arm comes before the menu in the page, so the phone's column only
  // exists once everything has mounted.
  useEffect(() => {
    const el = phone.current;
    if (!el) return undefined;
    const update = () => {
      const r = el.getBoundingClientRect();
      const z = parseFloat(getComputedStyle(el.closest('.screen') ?? el).zoom) || 1;
      setBox({ x: r.left / z, y: r.top / z, w: r.width / z, h: r.height / z, vh: innerHeight / z });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    addEventListener('resize', update);
    return () => { ro.disconnect(); removeEventListener('resize', update); };
  }, [phone]);
  if (!box || box.w < 10) return null;
  const { w, h } = box;
  const color = COLORS[0];
  // One arm, straight down from behind the phone (its hand is hidden behind it), so only the arm
  // shows below. Twice a fighter's limb thickness.
  const t = Math.max(39, Math.min(60, w * 0.13));
  const below = box.vh - box.y - h + 60; // from the phone's bottom to past the screen's
  const x = w * 0.5;
  const d = `M${x} ${h * 0.7} L${x} ${h + below}`;
  return (
    <div className="ph-arms" aria-hidden="true">
      <div className="ph-rig" style={{ left: box.x, top: box.y, width: w, height: h }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} overflow="visible">
          <path d={d} stroke="#141826" strokeWidth={t + 8} fill="none" />
          <path d={d} stroke={color} strokeWidth={t} fill="none" />
        </svg>
      </div>
    </div>
  );
}

export default function MainMenu({ legacy = false, phone: phoneOn = true, apps: appsOn = true, onMode, onOnline, onSettings, onCatalog, onSkins, onQuests, onNews, onAccount, onShop, onMarket, onLeaderboard, onFriends, onSeason, onPolls, onReports }) {
  const friends = useFriends();
  const phoneRef = useRef(null);
  const framed = useFramed();
  const apps = phoneOn && appsOn && framed;
  return (
    <div className="screen sl-screen io-menu">
      {legacy ? <div className="sl-bg" aria-hidden="true" /> : <MenuBattle />}
      <div className="io-wash" aria-hidden="true" />
      <StageMount />
      {phoneOn && <PhoneArms phone={phoneRef} />}
      <OnlineCount className="io-online" />
      <main className="io-layout">
        <section className="io-left">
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
          <aside className="io-panel io-news">
            <h2 className="io-head">What’s new</h2>
            <ul>
              {CHANGES.slice(0, WHATS_NEW).map(([v, text]) => <li key={v}><b>{v}</b><span>{text}</span></li>)}
            </ul>
            <button className="sl-textbtn io-more" onClick={() => onNews('changelog')}>Full changelog</button>
          </aside>
        </section>

        <aside className={`io-side ${phoneOn ? 'io-side-phone' : ''}`} ref={phoneRef}>
          <div className={`io-panel io-menus ${phoneOn ? 'io-phone' : ''}`} onPointerEnter={preloadClips}>
            {phoneOn && <StatusBar />}
            <h2 className="io-head">Menus</h2>
            <div className="io-account"><AccountBox onAccount={onAccount} /></div>
            {apps ? (
              <>
                <div className="ph-widgets">
                  {onSeason && <SeasonWidget onClick={onSeason} />}
                  {onPolls && <PollWidget onClick={onPolls} />}
                </div>
                <div className="ph-apps">
                  <AppIcon icon="shop" label="Shop" colors={['#ffc04a', '#f0700f']} onClick={onShop} />
                  <AppIcon icon="weapons" label="Weapons" colors={['#ff8080', '#d82a3c']} onClick={onCatalog} />
                  <AppIcon icon="skins" label="Skins" colors={['#ff9ad0', '#d8408f']} onClick={onSkins} />
                  <AppIcon icon="quests" label="Quests" colors={['#6fe39a', '#1f9e55']} onClick={onQuests} />
                  <AppIcon icon="leaderboard" label="Ranks" colors={['#ffe066', '#e0a100']} onClick={onLeaderboard} />
                  <AppIcon icon="friends" label="Friends" colors={['#6fd8ff', '#1a8fe0']} badge={friends.incoming.length + (friends.trades?.incoming.length ?? 0)} onClick={onFriends} />
                  <AppIcon icon="news" label="News" colors={['#9aa8ff', '#5560e0']} dot={newsUnread()} onClick={() => onNews('news')} />
                  <AppIcon icon="settings" label="Settings" colors={['#b4bfd0', '#5f6b82']} onClick={onSettings} />
                  {onMarket && <AppIcon icon="market" label="Market" colors={['#7dffb0', '#13a05a']} onClick={onMarket} />}
                  {onReports && <AppIcon icon="reports" label="Reports" colors={['#ff8a6a', '#c8331b']} onClick={onReports} />}
                </div>
                <Dock />
              </>
            ) : (
            <>
            <div className="io-tiles">
              {onSeason && <SeasonTile onClick={onSeason} />}
              {onPolls && <PollTile onClick={onPolls} />}
              <Tile icon="shop" clip="shop" label="Shop" onClick={onShop} />
              <Tile icon="weapons" clip="weapons" label="Weapons" onClick={onCatalog} />
              <Tile icon="skins" clip="skins" label="Skins" onClick={onSkins} />
              <Tile icon="quests" clip="quests" label="Quests" onClick={onQuests} />
              <Tile icon="leaderboard" clip="leaderboard" label="Leaderboard" onClick={onLeaderboard} />
              <Tile icon="friends" label="Friends" badge={friends.incoming.length + (friends.trades?.incoming.length ?? 0)} onClick={onFriends} />
              <Tile icon="news" clip="news" label="News" unread={newsUnread()} onClick={() => onNews('news')} />
              <Tile icon="settings" clip="settings" label="Settings" onClick={onSettings} />
              {onMarket && <Tile icon="market" label="Market" onClick={onMarket} />}
              {onReports && <Tile icon="reports" label="Reports" onClick={onReports} />}
            </div>
            <SiteLinks />
            </>
            )}
            {phoneOn && <i className="ph-home" aria-hidden="true" />}
          </div>
        </aside>
      </main>
      <footer className="io-foot">
        <a href={termsUrl()} target="_blank" rel="noopener noreferrer">Terms &amp; refunds</a>
        <a href={privacyUrl()} target="_blank" rel="noopener noreferrer">Privacy policy</a>
      </footer>
    </div>
  );
}
