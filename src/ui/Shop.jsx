import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ui } from '../audio/sound.js';
import { buy, buyCoins, buyOffer, canEarn, flipOffer, loadOffers, openBox, spinWheel, coinText, useAccount } from '../account/account.js';
import { COSMETIC, RARITIES, WEAPON_PRICE, WHEELS, WHEEL_KEYS, wheelOdds, wheelPool } from '../game/cosmetics/catalog.js';
import { sellValue } from '../game/market.js';
import { COLORS } from '../game/engine.js';
import { COIN_PACKS, CRATES, cratePool, packBonus } from '../game/economy.js';
import { WEAPONS } from '../game/weapons/index.js';
import { WeaponDetail } from './Catalog.jsx';
import { termsUrl } from '../account/api.js';
import { SITE_URL, onCrazyGames, onItch } from '../site.js';
import LookPreview from './LookPreview.jsx';
import { WeaponPreview } from './Previews.jsx';
import { CosmeticCard, CosmeticDetail, RarityTag } from './Skins.jsx';
import WeaponBrowser from './WeaponBrowser.jsx';
import { CoinGlyph, Modal, ModalHead, ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';
import { uiBurst } from './uiParticles.js';

// Shop (v19), three tabs:
//   Daily offers  your own shop for the day: six face-down cards, each a weapon or cosmetic you
//                 don't own at 10–50 % off (bigger discounts are rarer). Flip them one at a time.
//   Weapons       the classic crate (BOX_COST: a classic weapon you don't own yet, the server rolls
//                 it) and every weapon at WEAPON_PRICE
//   Weapons       v35.3: also the Bloodlust crate (economy.js CRATES); v36: the Olympus crate;
//                 v37: the Garden crate
//   Cosmetics     v35.3: a wheel per cosmetic type (catalog.js WHEELS); no direct cosmetic buys
//   Coins         (v22) coin packs for real money, paid on Stripe's page (server/payments.js)

// Crate art (v22): a wooden crate drawn after the crate in design-reference/crates.png (our own
// drawing: planks in a frame, a diagonal brace, a stencilled symbol). Each face is drawn flat
// (48 × 50) and skewed onto the cube. v35.3: the Bloodlust crate is dark crimson wood with
// Hemograsp's bloody hand on it (design-reference/hemograsp_shoot .png).
const FACE = { left: 'matrix(1 0.4583 0 1 12 30)', right: 'matrix(1 -0.4583 0 1 60 52)', top: 'matrix(1 -0.4583 1 0.4583 12 30)' };
const CRATE_LOOK = {
  classic: { wood: ['#e2ae68', '#c98d48', '#b07434'], plank: '#7a4a1c', frame: '#c58a45', edge: '#4a2a0c', ink: '#3a2008', dark: '#2a1404' },
  bloodlust: { wood: ['#8e2a2e', '#6e1820', '#4e0e16'], plank: '#3a060c', frame: '#b8323c', edge: '#22040a', ink: '#1a0206', dark: '#120104' },
  // v36: white marble with gold trim
  olympus: { wood: ['#f6f2e8', '#e4dccb', '#c9bea6'], plank: '#b3a68a', frame: '#e8c15a', edge: '#6a5a34', ink: '#4a3e20', dark: '#2a2210' },
  // v37: a green-painted garden box with a terracotta frame
  garden: { wood: ['#a8d87a', '#78b850', '#528f38'], plank: '#3d6e2a', frame: '#c8703c', edge: '#2a3a14', ink: '#1e2e10', dark: '#101c08' },
};
// The Olympus crate's symbol: Zeus's golden lightning bolt.
const BoltSymbol = () => (
  <path d="M28 5 L15 27 L23 27 L18 45 L34 20 L25.5 20 L31 5 Z" fill="#f2c040" stroke="#4a3e20" strokeWidth="1.8" strokeLinejoin="round" />
);
// The Garden crate's symbol: a carrot pulled fresh out of the ground.
const CarrotSymbol = () => (
  <g stroke="#1e2e10" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
    <path d="M24 18 Q14 13 13 5 Q21 7 24 17 Q22 8 25 3 Q29 9 25 17 Q29 8 36 7 Q34 14 24 18 Z" fill="#eaffc0" />
    <path d="M24 17 Q33 16 32 23 Q30 35 24 45 Q18 35 16 23 Q15 16 24 17 Z" fill="#ff8a2a" />
    <path d="M17.5 24 H22 M31 27 H26.5 M19 32 H22.5 M28 36 H25.5" fill="none" stroke="#a84a08" strokeWidth="1.4" />
  </g>
);
// The stencilled stickman on the classic crate.
const StickSymbol = ({ ink }) => (
  <g fill="none" stroke={ink} strokeWidth="3.2" strokeLinecap="round" opacity="0.45">
    <circle cx="24" cy="15" r="4.6" fill={ink} stroke="none" />
    <path d="M24 20 L23 32 M23.5 24 L15 28 M23.5 24 L32 20 M23 32 L17 42 M23 32 L29 42" />
  </g>
);
// Hemograsp's severed hand in blood red: the stump at the top dripping, fingers reaching down.
const HandSymbol = () => (
  <g strokeLinecap="round" strokeLinejoin="round" transform="translate(24 24.5) scale(1.08) translate(-24 -26)">
    {[[14.5, 30, 12.5, 39.5], [20.5, 32, 20, 43], [27, 32, 28, 43], [32.5, 29.5, 34.5, 38.5]].map(([x1, y1, x2, y2], i) => (
      <g key={i}>
        <path d={`M${x1} ${y1} L${x2} ${y2}`} stroke="#1a0206" strokeWidth="7" />
        <path d={`M${x1} ${y1} L${x2} ${y2}`} stroke="#e0142f" strokeWidth="4.8" />
      </g>
    ))}
    <path d="M13 21 L6 29" stroke="#1a0206" strokeWidth="7" /><path d="M13 21 L6 29" stroke="#e0142f" strokeWidth="4.8" />
    <path d="M15.5 9 Q13 20 12 30 Q23.5 36 35 30 Q33 20 31.5 9 Z" fill="#d0142c" stroke="#1a0206" strokeWidth="1.6" />
    <path d="M18.5 15 L17.5 28 M23.5 15 L23.5 29 M28.5 15 L29.5 28" stroke="#8a0a1e" strokeWidth="1.2" />
    <ellipse cx="23.5" cy="9" rx="8" ry="2.8" fill="#ff4a5a" stroke="#1a0206" strokeWidth="1.4" />
    <path d="M19.5 9 L19.5 3.5 M27.5 9 L27.5 5" stroke="#e0142f" strokeWidth="1.8" />
    <circle cx="19.5" cy="3" r="1.5" fill="#e0142f" /><circle cx="27.5" cy="4.6" r="1.3" fill="#e0142f" />
  </g>
);
// The symbol and the prize burst's colours per crate.
const CRATE_SYMBOL = { bloodlust: HandSymbol, olympus: BoltSymbol, garden: CarrotSymbol };
const CRATE_BURST = {
  classic: ['#ffd23f', '#ffffff', '#2fb0ff', '#8fe9ff'],
  bloodlust: ['#ff2d4a', '#c8102e', '#ffffff', '#ff8fa0'],
  olympus: ['#f2c040', '#ffffff', '#8fd8ff', '#e8c15a'],
  garden: ['#7ed957', '#ff8a2a', '#ffffff', '#ffd23c'],
};
function CrateFace({ side, shade, look, kind }) {
  const Symbol = CRATE_SYMBOL[kind] ?? StickSymbol;
  const h = side === 'top' ? 48 : 50;
  return (
    <g transform={FACE[side]}>
      <rect width="48" height={h} fill={`url(#crateWood-${kind})`} />
      {[9.5, 19, 28.5, 38].map((x) => <line key={x} x1={x} y1="0" x2={x} y2={h} stroke={look.plank} strokeWidth="0.9" opacity="0.7" />)}
      {side === 'right' && <path d={`M7 ${h - 7} L41 7`} stroke={look.frame} strokeWidth="7" strokeLinecap="square" />}
      {side === 'left' && <Symbol ink={look.ink} />}
      <rect x="2.5" y="2.5" width="43" height={h - 5} fill="none" stroke={look.frame} strokeWidth="5" />
      <rect x="0.6" y="0.6" width="46.8" height={h - 1.2} fill="none" stroke={look.edge} strokeWidth="1.2" />
      {shade > 0 && <rect width="48" height={h} fill={look.dark} opacity={shade} />}
    </g>
  );
}
function CrateArt({ kind = 'classic' }) {
  const look = CRATE_LOOK[kind];
  return (
    <svg className="shop-box-art" viewBox="0 0 120 110" aria-hidden="true">
      <defs>
        <linearGradient id={`crateWood-${kind}`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor={look.wood[0]} /><stop offset="0.55" stopColor={look.wood[1]} /><stop offset="1" stopColor={look.wood[2]} />
        </linearGradient>
      </defs>
      <CrateFace side="left" shade={0} look={look} kind={kind} />
      <CrateFace side="right" shade={0.25} look={look} kind={kind} />
      <CrateFace side="top" shade={-1} look={look} kind={kind} />
      <path d="M60 8 L108 30 L108 80 L60 102 L12 80 L12 30 Z M12 30 L60 52 L108 30 M60 52 V102" fill="none" stroke={look.ink} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

const REEL = 44; // cards on the reel
const WIN_AT = 38; // the card the reel stops on
const CARD = 132; // card width + gap (px), matches .reel-card in style.css
const SPIN_MS = 3600;

// The opening: a reel of the weapons still to win that spins and stops on the prize.
function Opening({ crate = 'classic', result, pool, onClose, onAgain, canAgain }) {
  const info = CRATES[crate];
  const [phase, setPhase] = useState('spinning');
  const [reel] = useState(() => {
    const list = pool.length ? pool : [result.weapon];
    const r = Array.from({ length: REEL }, () => list[Math.floor(Math.random() * list.length)]);
    r[WIN_AT] = result.weapon;
    return r;
  });
  const stripRef = useRef(null);
  const winRef = useRef(null);
  useLayoutEffect(() => {
    const strip = stripRef.current;
    const view = strip.parentElement.clientWidth;
    const jitter = (Math.random() - 0.5) * CARD * 0.6;
    strip.style.transform = 'translateX(0)';
    void strip.offsetWidth;
    strip.style.transition = `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.8, 0.18, 1)`;
    strip.style.transform = `translateX(${-(WIN_AT * CARD + CARD / 2 - view / 2 + jitter)}px)`;
    ui('ready');
    const id = setTimeout(() => {
      setPhase('done');
      ui('go');
      const r = winRef.current?.getBoundingClientRect();
      const colors = CRATE_BURST[crate] ?? CRATE_BURST.classic;
      if (r) uiBurst(r.left + r.width / 2, r.top + r.height / 2, { colors, n: 60, speed: 900, stars: 0.5 });
    }, SPIN_MS + 80);
    return () => clearTimeout(id);
  }, []);
  const w = WEAPONS[result.weapon];
  const done = phase === 'done';
  return (
    <Modal onClose={onClose} closable={done} className={`shop-open crate-${crate}`} label={info.name}>
      <ModalHead kicker="Opening" title={info.name} onClose={onClose} closeDisabled={!done} />
      <div className={`reel ${phase}`}>
        <div className="reel-strip" ref={stripRef}>
          {reel.map((k, i) => (
            <div key={`${i}-${k}`} ref={i === WIN_AT ? winRef : undefined} className={`reel-card ${done && i === WIN_AT ? 'won' : ''}`}>
              <WeaponPreview weaponKey={k} color="#2fb4ff" />
              <span>{WEAPONS[k].name}</span>
            </div>
          ))}
        </div>
        <div className="reel-marker" aria-hidden="true" />
      </div>
      <div className="shop-result" aria-live="polite">
        {done ? <><span className="sl-kicker">Unlocked</span><b>{w.name}</b></> : <span className="sl-note">…</span>}
      </div>
      <div className="shop-actions">
        <button className="sl-btn" onClick={onClose} disabled={!done}>Done</button>
        <button className="sl-btn primary" onClick={onAgain} disabled={!done || !canAgain}>
          Open another <CoinGlyph />{info.cost}
        </button>
      </div>
    </Modal>
  );
}

// Celebrate a purchase from an element on screen.
function celebrate(el, colors = ['#ffd23f', '#ffffff', '#2fb0ff', '#8fe9ff']) {
  ui('go');
  const r = el?.getBoundingClientRect();
  if (r) uiBurst(r.left + r.width / 2, r.top + r.height / 2, { colors, n: 50, speed: 800, stars: 0.5 });
}

const Price = ({ coins, was }) => (
  <span className="shop-price">
    {was != null && <s>{was.toLocaleString('en-US')}</s>}
    <CoinGlyph />{coins.toLocaleString('en-US')}
  </span>
);

// A Buy button with the shop's rules: signed in, online, can afford it.
export function BuyButton({ a, price, owned, onBuy, label = 'Buy', was = null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ref = useRef(null);
  if (owned) return <button className="sl-btn" disabled>Owned</button>;
  const admin = a.status === 'playtest';
  const afford = admin || (a.coins ?? 0) >= price;
  const go = async () => {
    setBusy(true); setError('');
    try { await onBuy(); celebrate(ref.current); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  return (
    <>
      <button ref={ref} className="sl-btn primary shop-buy" disabled={busy || !canEarn(a) || admin || !afford} onClick={go}>
        {label} <Price coins={price} was={was} />
      </button>
      {!canEarn(a) && <p className="sl-note">{a.offline ? 'Can’t reach the game server.' : 'Sign in to buy.'}</p>}
      {canEarn(a) && !admin && !afford && <p className="sl-note">You need {(price - (a.coins ?? 0)).toLocaleString('en-US')} more coins.</p>}
      {error && <p className="sl-note warn">{error}</p>}
    </>
  );
}

// ---- Daily offers -------------------------------------------------------------------------------

function countdown(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

function OfferCard({ i, card, a, onFlip, onOpen }) {
  const [flipping, setFlipping] = useState(false);
  const face = card.flipped;
  const item = face ? (card.kind === 'weapon' ? WEAPONS[card.key] : COSMETIC[card.key]) : null;
  const tint = !face ? '#2fb0ff' : card.kind === 'weapon' ? '#000000' : RARITIES[item.rarity].color;
  const owned = face && (card.bought || card.owned);
  const flip = async () => {
    if (face || flipping) return;
    setFlipping(true);
    ui('ready');
    try { await onFlip(i); } finally { setFlipping(false); }
  };
  return (
    <div className={`offer ${face ? 'up' : ''} ${owned ? 'owned' : ''}`} style={{ '--tint': tint, '--i': i }}>
      <div className="offer-inner">
        <button className="offer-back" onClick={flip} disabled={flipping || !canEarn(a)} aria-label={`Flip offer ${i + 1}`}>
          <span className="offer-mark">?</span>
          <span className="offer-hint">{canEarn(a) ? 'Tap to flip' : 'Sign in'}</span>
        </button>
        <div className="offer-face">
          {face && (
            <>
              <span className="offer-off">−{Math.round(card.off * 100)}%</span>
              <button className="offer-art" onClick={() => onOpen(card)} aria-label={`About ${item.name}`}>
                {card.kind === 'weapon'
                  ? <WeaponPreview weaponKey={card.key} color={COLORS[0]} />
                  : <LookPreview looks={{ [item.slot]: item.key }} focus={item.slot === 'trail' ? 'full' : item.slot} />}
              </button>
              <b className="offer-name">{item.name}</b>
              <span className="offer-kind">{card.kind === 'weapon' ? `${item.category} weapon` : <RarityTag rarity={item.rarity} />}</span>
              {owned
                ? <span className="offer-owned">{card.bought ? 'Bought' : 'Owned'}</span>
                : <span className="offer-cost"><s>{card.base.toLocaleString('en-US')}</s><CoinGlyph />{card.price.toLocaleString('en-US')}</span>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function DailyOffers({ a, onOpen, offers, setOffers }) {
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!canEarn(a) || a.status === 'playtest') return undefined;
    loadOffers().then(setOffers, (e) => setError(e.message));
    const id = setInterval(() => setNow(Date.now()), 30e3);
    return () => clearInterval(id);
  }, [a.status, a.offline]); // eslint-disable-line react-hooks/exhaustive-deps
  // A new day: deal the new cards.
  useEffect(() => {
    if (offers && now >= offers.resetsAt) loadOffers().then(setOffers, () => {});
  }, [now, offers]); // eslint-disable-line react-hooks/exhaustive-deps
  const flip = async (i) => {
    try { setOffers(await flipOffer(i)); } catch (e) { setError(e.message); }
  };
  if (a.status === 'playtest') return <p className="sl-note shop-empty">Playtest server: the admin owns everything, so there are no offers.</p>;
  if (!canEarn(a)) return <p className="sl-note shop-empty">{a.offline ? 'Can’t reach the game server right now.' : 'Sign in to get your own daily offers: six weapons and cosmetics you don’t own yet, at up to 50% off.'}</p>;
  if (!offers) return <p className="sl-note shop-empty">{error || 'Dealing your cards…'}</p>;
  const left = offers.cards.filter((c) => !c.flipped).length;
  return (
    <section className="offers">
      <div className="offers-head">
        <div>
          <h2>Your offers</h2>
          <p className="sl-note">Flip each card to see what it is and how much is off. New cards every day.</p>
        </div>
        <span className="offers-timer">New offers in <b>{countdown(offers.resetsAt - now)}</b></span>
      </div>
      {offers.cards.length ? (
        <div className="offers-grid">
          {offers.cards.map((card, i) => <OfferCard key={i} i={i} card={card} a={a} onFlip={flip} onOpen={(c) => onOpen({ ...c, i })} />)}
        </div>
      ) : <p className="sl-note shop-empty">You own everything there is. Nice.</p>}
      {left > 0 && offers.cards.length > 0 && <p className="sl-note">{left} card{left === 1 ? '' : 's'} left to flip.</p>}
      {error && <p className="sl-note warn">{error}</p>}
    </section>
  );
}

// ---- Weapons ------------------------------------------------------------------------------------

function Crate({ a, crate }) {
  const info = CRATES[crate];
  const [opening, setOpening] = useState(null); // { result, pool }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pool = cratePool(crate, a.owned);
  const soldOut = pool.length === 0;
  const admin = a.status === 'playtest';
  const affordable = admin || (a.coins ?? 0) >= info.cost;
  const canBuy = canEarn(a) && !admin && !soldOut && affordable && !busy;

  const open = async () => {
    setError('');
    setBusy(true);
    const before = pool;
    try { setOpening({ result: await openBox(crate), pool: before }); } catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <>
      <article className={`sl-panel shop-item crate-${crate} ${soldOut ? 'sold-out' : ''}`}>
        <div className="shop-item-art"><CrateArt kind={crate} /></div>
        <div className="shop-item-body">
          <h2 className="shop-item-name">{info.name}</h2>
          <button className="sl-btn primary shop-buy" onClick={open} disabled={!canBuy}>
            {soldOut ? 'Sold out' : !canEarn(a) ? (a.offline ? 'Offline' : 'Sign in to buy') : <>Buy <CoinGlyph />{info.cost}</>}
          </button>
          <p className="shop-crate-line">{info.line}</p>
          <p className="sl-note">{soldOut ? 'You own them all.' : `${pool.length} of ${info.weapons.length} left to win`}</p>
          {error && <p className="sl-note warn">{error}</p>}
        </div>
      </article>
      {opening && (
        <Opening
          key={opening.result.weapon + opening.pool.length}
          crate={crate}
          result={opening.result}
          pool={opening.pool}
          canAgain={canBuy}
          onClose={() => setOpening(null)}
          onAgain={() => { setOpening(null); open(); }}
        />
      )}
    </>
  );
}

function WeaponsTab({ a, onOpen }) {
  return (
    <section className="shop-weapons">
      <div className="shop-crates">
        <Crate a={a} crate="classic" />
        <Crate a={a} crate="bloodlust" />
        <Crate a={a} crate="olympus" />
        <Crate a={a} crate="garden" />
      </div>
      <div className="shop-section-head">
        <h2>All weapons</h2>
        <span className="sl-note">Any weapon for <CoinGlyph />{WEAPON_PRICE.toLocaleString('en-US')}</span>
      </div>
      <WeaponBrowser color={COLORS[0]} owned={a.owned} onSelect={(key) => onOpen({ kind: 'weapon', key })} stickyTop={0} />
    </section>
  );
}

// ---- Cosmetics: wheels (v35.3) ------------------------------------------------------------------
// Cosmetics aren't sold outright: three wheels (v35.6: Basic, Elite, Luxury, catalog.js WHEELS) each
// draw from every cosmetic. The slices are rarities sized by their odds; a spin lands on one and
// gives a random cosmetic of that rarity (duplicates possible).

// Slices of a wheel: [{ rarity, pct, from, to }] (degrees clockwise from the top).
function slices(odds) {
  const total = odds.reduce((n, [, w]) => n + w, 0);
  let at = 0;
  return odds.map(([rarity, w]) => {
    const deg = (w / total) * 360;
    const out = { rarity, pct: (w / total) * 100, from: at, to: at + deg };
    at += deg;
    return out;
  });
}
const pctText = (p) => (p >= 10 || Number.isInteger(p) ? `${Math.round(p)}%` : `${p.toFixed(1)}%`);

function WheelArt({ odds, rotation = 0, spinMs = 0, size = 150, rim = '#141826' }) {
  const parts = slices(odds);
  const pt = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r]; };
  const arc = ({ from, to }) => {
    if (to - from >= 359.99) return 'M50 4 A46 46 0 1 1 49.99 4 Z';
    const [x0, y0] = pt(from, 46), [x1, y1] = pt(to, 46);
    return `M50 50 L${x0} ${y0} A46 46 0 ${to - from > 180 ? 1 : 0} 1 ${x1} ${y1} Z`;
  };
  return (
    <div className="wheel" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="wheel-disc" aria-hidden="true"
        style={{ transform: `rotate(${rotation}deg)`, transition: spinMs ? `transform ${spinMs}ms cubic-bezier(0.15, 0.85, 0.2, 1)` : 'none' }}>
        <circle cx="50" cy="50" r="49.5" fill={rim} />
        <circle cx="50" cy="50" r="47" fill="#141826" />
        {parts.map((p) => <path key={p.rarity} d={arc(p)} fill={RARITIES[p.rarity].color} stroke="#141826" strokeWidth="1.2" />)}
        {parts.filter((p) => p.to - p.from >= 24).map((p) => {
          const mid = (p.from + p.to) / 2;
          const [x, y] = p.to - p.from >= 359.99 ? [50, 30] : pt(mid, 31);
          const turn = p.to - p.from >= 359.99 ? 0 : mid > 90 && mid < 270 ? mid + 180 : mid; // never upside down
          return <text key={p.rarity} x={x} y={y} className="wheel-label" transform={`rotate(${turn} ${x} ${y})`}>{pctText(p.pct)}</text>;
        })}
        <circle cx="50" cy="50" r="9" fill="#141826" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.5" />
      </svg>
      <span className="wheel-pointer" aria-hidden="true" />
    </div>
  );
}

function WheelSpin({ wheel, odds, result, onClose, onAgain, canAgain }) {
  const SPIN = 3800;
  const [phase, setPhase] = useState('spinning');
  const [rotation, setRotation] = useState(0);
  const winRef = useRef(null);
  const info = WHEELS[wheel];
  const c = COSMETIC[result.key];
  useLayoutEffect(() => {
    const p = slices(odds).find((x) => x.rarity === result.rarity);
    const at = p.from + (p.to - p.from) * (0.2 + Math.random() * 0.6);
    requestAnimationFrame(() => setRotation(360 * 6 + (360 - at)));
    ui('ready');
    const id = setTimeout(() => {
      setPhase('done');
      ui('go');
      const r = winRef.current?.getBoundingClientRect();
      const col = RARITIES[result.rarity].color;
      if (r) uiBurst(r.left + r.width / 2, r.top + r.height / 2, { colors: [col, '#ffffff', '#ffd23f'], n: 60, speed: 900, stars: 0.5 });
    }, SPIN + 120);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const done = phase === 'done';
  return (
    <Modal onClose={onClose} closable={done} className={`shop-open wheel-open wheel-${wheel}`} label={`${info.name} wheel`}>
      <ModalHead kicker="Spinning" title={`${info.name} wheel`} onClose={onClose} closeDisabled={!done} />
      <div className="wheel-stage">
        <WheelArt odds={odds} rotation={rotation} spinMs={SPIN} size={250} rim={info.color} />
        <div className={`wheel-prize ${done ? 'shown' : ''}`} ref={winRef}>
          {done ? <CosmeticCard c={c} locked={false} /> : <span className="sl-note">…</span>}
        </div>
      </div>
      <div className="shop-result" aria-live="polite">
        {done ? (
          <>
            <span className="sl-kicker"><RarityTag rarity={result.rarity} />{result.dupe && <span className="wheel-dupe">Duplicate</span>}</span>
            <b>{c.name}</b>
            {result.dupe && <span className="sl-note">Sell it in the Market, or back to the game for <CoinGlyph size={13} />{sellValue(result.key)}.</span>}
          </>
        ) : <span className="sl-note">…</span>}
      </div>
      <div className="shop-actions">
        <button className="sl-btn" onClick={onClose} disabled={!done}>Done</button>
        <button className="sl-btn primary" onClick={onAgain} disabled={!done || !canAgain}>Spin again <CoinGlyph />{info.price}</button>
      </div>
    </Modal>
  );
}

function WheelCard({ a, wheel, i }) {
  const info = WHEELS[wheel];
  const [spin, setSpin] = useState(null); // { result, odds }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false); // v35.7: asked before a spin that can only give a duplicate
  const odds = wheelOdds(wheel);
  const fresh = wheelPool(wheel, a.cosmetics).length; // items you don't have yet
  const soldOut = !odds.length;
  const affordable = (a.coins ?? 0) >= info.price;
  const canSpin = canEarn(a) && a.status !== 'playtest' && !soldOut && affordable && !busy;
  const allOwned = fresh === 0;
  const go = async () => {
    setConfirm(false); setError(''); setBusy(true);
    const before = odds;
    try { setSpin({ result: await spinWheel(wheel), odds: before, n: Date.now() }); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const shown = odds;
  return (
    <>
    <article className={`sl-panel wheel-card wheel-${wheel} ${soldOut ? 'sold-out' : ''}`} style={{ animationDelay: `${i * 60}ms`, '--wheel': info.color }}>
      <WheelArt odds={shown} size={190} rim={info.color} />
      <div className="wheel-card-body">
        <h3>{info.name}</h3>
        <ul className="wheel-odds">
          {slices(shown).map((p) => <li key={p.rarity} style={{ '--rar': RARITIES[p.rarity].color }}><i />{RARITIES[p.rarity].name}<b>{pctText(p.pct)}</b></li>)}
        </ul>
        {confirm ? (
          <div className="wheel-warn" role="alert">
            <p>You already own every cosmetic on this wheel, so this spin will give you a <b>duplicate</b>. You can sell it in the Market or back to the game for half its value.</p>
            <div className="wheel-warn-actions">
              <button className="sl-btn primary" onClick={go} disabled={!canSpin}>Spin anyway <CoinGlyph />{info.price}</button>
              <button className="sl-btn" onClick={() => setConfirm(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <button className="sl-btn primary shop-buy" onClick={() => (allOwned ? setConfirm(true) : go())} disabled={!canSpin}>
            {soldOut ? 'Sold out' : !canEarn(a) ? (a.offline ? 'Offline' : 'Sign in to spin') : <>Spin <CoinGlyph />{info.price}</>}
          </button>
        )}
        {allOwned && !confirm && canEarn(a) && <p className="sl-note wheel-all">⚠ You own everything on this wheel: spins give duplicates.</p>}
        {canEarn(a) && !soldOut && !affordable && a.status !== 'playtest' && <p className="sl-note">You need {(info.price - (a.coins ?? 0)).toLocaleString('en-US')} more coins.</p>}
        {error && <p className="sl-note warn">{error}</p>}
      </div>
    </article>
    {spin && (
      <WheelSpin key={spin.n} wheel={wheel} odds={spin.odds} result={spin.result} canAgain={canSpin}
        onClose={() => setSpin(null)} onAgain={() => { setSpin(null); if (allOwned) setConfirm(true); else go(); }} />
    )}
    </>
  );
}

function CosmeticsTab({ a }) {
  return (
    <section>
      <div className="shop-section-head">
        <h2>Cosmetic wheels</h2>
        <span className="sl-note">Spin for a cosmetic. Duplicates can be sold in the Market. Cosmetics do not affect gameplay.</span>
      </div>
      <div className="shop-wheels">
        {WHEEL_KEYS.map((w, i) => <WheelCard key={w} a={a} wheel={w} i={i} />)}
      </div>
      <p className="sl-note">Every wheel draws from all cosmetics: hats, capes, gloves, charms, emotes, victory poses and finishers. A spin lands on a rarity with the odds shown, then gives a random cosmetic of that rarity, which can be one you already have.</p>
    </section>
  );
}

// ---- Coins (v22) -------------------------------------------------------------------------------

// A pile of coins, taller and wider for bigger packs (tier 0–5).
function CoinPile({ tier }) {
  const stacks = [[3], [4, 2], [5, 3, 2], [6, 4, 3], [7, 5, 4, 2], [8, 6, 5, 3, 2]][tier];
  const order = [2, 1, 3, 0, 4].slice(0, stacks.length); // slots in a row of 5, tallest in the middle
  const mid = order.reduce((n, k) => n + k, 0) / order.length;
  return (
    <svg className="coin-pile" viewBox="0 0 120 90" aria-hidden="true">
      {order.map((k, n) => {
        const x = 60 + (k - mid) * 19;
        return Array.from({ length: stacks[n] }, (_, j) => (
          <g key={`${k}-${j}`} transform={`translate(${x} ${78 - j * 7 - (k % 2) * 2})`}>
            <ellipse cx="0" cy="3" rx="13" ry="5" fill="#b07a06" />
            <ellipse cx="0" cy="0" rx="13" ry="5" fill="#ffd23f" stroke="#c48a00" strokeWidth="1.2" />
            <ellipse cx="0" cy="0" rx="7" ry="2.6" fill="none" stroke="#fff1a8" strokeWidth="1.2" />
          </g>
        ));
      })}
    </svg>
  );
}

function CoinsTab({ a }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const go = async (pack) => {
    setBusy(pack); setError('');
    try { await buyCoins(pack); } catch (e) { setError(e.message); }
    setBusy(null);
  };
  // The itch.io build sells nothing itself: its buttons open the shop on the official website.
  const itch = onItch();
  const can = itch || (a.status === 'signed-in' && !a.offline && a.payments);
  const note = itch ? 'Coins are bought on stickmen.party. Sign in there with this same account; the coins show up here too.'
    : a.status === 'playtest' ? 'Playtest server: the admin has endless coins.'
    : a.status !== 'signed-in' ? 'Sign in to buy coins; they go to your account.'
      : a.offline ? 'Can’t reach the game server right now.'
        : !a.payments ? 'Buying coins opens soon.' : null;
  return (
    <section>
      <div className="shop-section-head">
        <h2>Coins</h2>
        {!itch && <span className="sl-note">Payment is handled securely by Stripe in a new tab. Coins arrive a few seconds after you pay.</span>}
      </div>
      <p className="sl-note coin-terms">
        Under 18? Ask a parent or guardian first. By buying you agree to the{' '}
        <a href={termsUrl()} target="_blank" rel="noopener noreferrer">terms and refund policy</a>.
      </p>
      <div className="coin-packs">
        {COIN_PACKS.map((p, i) => {
          const bonus = Math.round(packBonus(p) * 100);
          return (
            <article key={p.id} className={`coin-pack ${i === COIN_PACKS.length - 1 ? 'best' : ''}`}>
              {i === COIN_PACKS.length - 1 ? <span className="coin-pack-tag">Best value</span> : bonus > 0 && <span className="coin-pack-tag">+{bonus}% bonus</span>}
              <CoinPile tier={i} />
              <b className="coin-pack-amount"><CoinGlyph size={20} />{p.coins.toLocaleString('en-US')}</b>
              {itch ? (
                <a className="sl-btn primary coin-pack-buy" href={`${SITE_URL}/?shop=coins`} target="_blank" rel="noopener noreferrer">
                  {`$${(p.cents / 100).toFixed(2)}`} on stickmen.party
                </a>
              ) : (
                <button className="sl-btn primary coin-pack-buy" disabled={!can || busy !== null} onClick={() => go(p.id)}>
                  {busy === p.id ? 'Opening…' : `$${(p.cents / 100).toFixed(2)}`}
                </button>
              )}
            </article>
          );
        })}
      </div>
      {note && <p className="sl-note">{note}</p>}
      {error && <p className="sl-note warn">{error}</p>}
    </section>
  );
}

// ---- The shop -----------------------------------------------------------------------------------

const ALL_TABS = [['offers', 'Daily offers'], ['weapons', 'Weapons'], ['cosmetics', 'Cosmetics'], ['coins', 'Coins']];
// CrazyGames doesn't allow outside payments, so its build has no Coins tab.
const TABS = onCrazyGames() ? ALL_TABS.filter(([k]) => k !== 'coins') : ALL_TABS;

export default function Shop({ onBack, tab: startTab = 'offers' }) {
  const a = useAccount();
  const [tab, setTab] = useState(TABS.some(([k]) => k === startTab) ? startTab : TABS[0][0]);
  const [open, setOpen] = useState(null); // { kind, key, i? (a daily offer) }
  const [offers, setOffers] = useState(null);

  // Details of something in the shop, with its Buy button (at the offer's price from the offers tab).
  let detail = null;
  if (open) {
    const card = open.i != null ? offers?.cards[open.i] : null;
    const isOffer = !!card?.flipped;
    const price = isOffer ? card.price : WEAPON_PRICE;
    const owned = open.kind === 'weapon' ? a.owned.has(open.key) : a.cosmetics.has(open.key);
    const purchase = async () => {
      if (isOffer) { const res = await buyOffer(open.i); setOffers(res); } else await buy(open.kind, open.key);
    };
    // v35.3: a cosmetic can only be bought from a daily offer (otherwise: the wheels)
    const buyable = !owned && (isOffer || open.kind === 'weapon');
    const action = buyable ? <BuyButton a={a} price={price} was={isOffer ? card.base : null} owned={false} onBuy={purchase} /> : null;
    detail = open.kind === 'weapon'
      ? <WeaponDetail weaponKey={open.key} onClose={() => setOpen(null)} action={action ?? <button className="sl-btn" disabled>Owned</button>} />
      : <CosmeticDetail c={COSMETIC[open.key]} onClose={() => setOpen(null)} action={action} blackout={false} />;
  }

  return (
    <div className="screen sl-screen shop-screen">
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Store" title="Shop"
        right={<span className="sl-wallet"><CoinGlyph size={20} />{coinText(a)}</span>} />
      <nav className="shop-tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`shop-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>
      <main className="shop-main">
        {tab === 'offers' && <DailyOffers a={a} offers={offers} setOffers={setOffers} onOpen={setOpen} />}
        {tab === 'weapons' && <WeaponsTab a={a} onOpen={setOpen} />}
        {tab === 'cosmetics' && <CosmeticsTab a={a} />}
        {tab === 'coins' && <CoinsTab a={a} />}
      </main>
      {detail}
    </div>
  );
}
