import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ui } from '../audio/sound.js';
import { buy, buyCoins, buyOffer, canEarn, flipOffer, loadOffers, openBox, useAccount } from '../account/account.js';
import { COSMETIC, COSMETICS, RARITIES, RARITY_ORDER, WEAPON_PRICE, forSale, priceOf } from '../game/cosmetics/catalog.js';
import { COLORS } from '../game/engine.js';
import { BOX_COST, COIN_PACKS, boxPool, packBonus } from '../game/economy.js';
import { WEAPONS } from '../game/weapons/index.js';
import { WeaponDetail } from './Catalog.jsx';
import { termsUrl } from '../account/api.js';
import { SITE_URL, onItch } from '../site.js';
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
//   Cosmetics     every cosmetic on sale, priced by rarity
//   Coins         (v22) coin packs for real money, paid on Stripe's page (server/payments.js)

// Classic crate art (v22): a wooden crate drawn after the crate in design-reference/crates.png
// (our own drawing: planks in a frame, a diagonal brace, a stencilled stickman). Each face is drawn
// flat (48 × 50) and skewed onto the cube.
const FACE = { left: 'matrix(1 0.4583 0 1 12 30)', right: 'matrix(1 -0.4583 0 1 60 52)', top: 'matrix(1 -0.4583 1 0.4583 12 30)' };
function CrateFace({ side, shade }) {
  const h = side === 'top' ? 48 : 50;
  return (
    <g transform={FACE[side]}>
      <rect width="48" height={h} fill="url(#crateWood)" />
      {[9.5, 19, 28.5, 38].map((x) => <line key={x} x1={x} y1="0" x2={x} y2={h} stroke="#7a4a1c" strokeWidth="0.9" opacity="0.7" />)}
      {side === 'right' && <path d={`M7 ${h - 7} L41 7`} stroke="#c58a45" strokeWidth="7" strokeLinecap="square" />}
      {side === 'left' && (
        <g fill="none" stroke="#3a2008" strokeWidth="3.2" strokeLinecap="round" opacity="0.45">
          <circle cx="24" cy="15" r="4.6" fill="#3a2008" stroke="none" />
          <path d="M24 20 L23 32 M23.5 24 L15 28 M23.5 24 L32 20 M23 32 L17 42 M23 32 L29 42" />
        </g>
      )}
      <rect x="2.5" y="2.5" width="43" height={h - 5} fill="none" stroke="#c58a45" strokeWidth="5" />
      <rect x="0.6" y="0.6" width="46.8" height={h - 1.2} fill="none" stroke="#4a2a0c" strokeWidth="1.2" />
      {shade > 0 && <rect width="48" height={h} fill="#2a1404" opacity={shade} />}
    </g>
  );
}
function CrateArt() {
  return (
    <svg className="shop-box-art" viewBox="0 0 120 110" aria-hidden="true">
      <defs>
        <linearGradient id="crateWood" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#e2ae68" /><stop offset="0.55" stopColor="#c98d48" /><stop offset="1" stopColor="#b07434" />
        </linearGradient>
      </defs>
      <CrateFace side="left" shade={0} />
      <CrateFace side="right" shade={0.25} />
      <CrateFace side="top" shade={-1} />
      <path d="M60 8 L108 30 L108 80 L60 102 L12 80 L12 30 Z M12 30 L60 52 L108 30 M60 52 V102" fill="none" stroke="#3a2008" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

const REEL = 44; // cards on the reel
const WIN_AT = 38; // the card the reel stops on
const CARD = 132; // card width + gap (px), matches .reel-card in style.css
const SPIN_MS = 3600;

// The opening: a reel of the weapons still to win that spins and stops on the prize.
function Opening({ result, pool, onClose, onAgain, canAgain }) {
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
      if (r) uiBurst(r.left + r.width / 2, r.top + r.height / 2, { colors: ['#ffd23f', '#ffffff', '#2fb0ff', '#8fe9ff'], n: 60, speed: 900, stars: 0.5 });
    }, SPIN_MS + 80);
    return () => clearTimeout(id);
  }, []);
  const w = WEAPONS[result.weapon];
  const done = phase === 'done';
  return (
    <Modal onClose={onClose} closable={done} className="shop-open" label="Classic crate">
      <ModalHead kicker="Opening" title="Classic crate" onClose={onClose} closeDisabled={!done} />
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
          Open another <CoinGlyph />{BOX_COST}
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
function BuyButton({ a, price, owned, onBuy, label = 'Buy', was = null }) {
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

function ClassicCrate({ a }) {
  const [opening, setOpening] = useState(null); // { result, pool }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pool = boxPool(a.owned);
  const soldOut = pool.length === 0;
  const admin = a.status === 'playtest';
  const affordable = admin || (a.coins ?? 0) >= BOX_COST;
  const canBuy = canEarn(a) && !soldOut && affordable && !busy;

  const open = async () => {
    setError('');
    setBusy(true);
    const before = pool;
    try { setOpening({ result: await openBox(), pool: before }); } catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <>
      <article className={`sl-panel shop-item ${soldOut ? 'sold-out' : ''}`}>
        <div className="shop-item-art"><CrateArt /></div>
        <div className="shop-item-body">
          <h2 className="shop-item-name">Classic crate</h2>
          <button className="sl-btn primary shop-buy" onClick={open} disabled={!canBuy}>
            {soldOut ? 'Sold out' : !canEarn(a) ? (a.offline ? 'Offline' : 'Sign in to buy') : <>Buy <CoinGlyph />{BOX_COST}</>}
          </button>
          <p className="shop-crate-line">Roll a unique classic weapon!</p>
          {error && <p className="sl-note warn">{error}</p>}
        </div>
      </article>
      {opening && (
        <Opening
          key={opening.result.weapon + opening.pool.length}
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
      <ClassicCrate a={a} />
      <div className="shop-section-head">
        <h2>All weapons</h2>
        <span className="sl-note">Any weapon for <CoinGlyph />{WEAPON_PRICE.toLocaleString('en-US')}</span>
      </div>
      <WeaponBrowser color={COLORS[0]} owned={a.owned} onSelect={(key) => onOpen({ kind: 'weapon', key })} stickyTop={0} />
    </section>
  );
}

// ---- Cosmetics ----------------------------------------------------------------------------------

function CosmeticsTab({ a, onOpen }) {
  const list = COSMETICS.filter((c) => forSale(c))
    .sort((x, y) => RARITY_ORDER.indexOf(y.rarity) - RARITY_ORDER.indexOf(x.rarity) || x.name.localeCompare(y.name));
  return (
    <section>
      <div className="shop-section-head">
        <h2>Cosmetics</h2>
        <span className="sl-note">Cosmetics do not affect gameplay.</span>
      </div>
      <div className="sk-grid shop-cosmetics">
        {list.map((c) => {
          const owned = a.cosmetics.has(c.key);
          return (
            <CosmeticCard key={c.key} c={c} locked={false} onClick={() => onOpen({ kind: 'cosmetic', key: c.key })}>
              <span className="sk-card-price">{owned ? 'Owned' : <><CoinGlyph />{priceOf(c).toLocaleString('en-US')}</>}</span>
            </CosmeticCard>
          );
        })}
      </div>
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

const TABS = [['offers', 'Daily offers'], ['weapons', 'Weapons'], ['cosmetics', 'Cosmetics'], ['coins', 'Coins']];

export default function Shop({ onBack, tab: startTab = 'offers' }) {
  const a = useAccount();
  const [tab, setTab] = useState(startTab);
  const [open, setOpen] = useState(null); // { kind, key, i? (a daily offer) }
  const [offers, setOffers] = useState(null);
  const admin = a.status === 'playtest';

  // Details of something in the shop, with its Buy button (at the offer's price from the offers tab).
  let detail = null;
  if (open) {
    const card = open.i != null ? offers?.cards[open.i] : null;
    const isOffer = !!card?.flipped;
    const price = isOffer ? card.price : open.kind === 'weapon' ? WEAPON_PRICE : priceOf(COSMETIC[open.key]);
    const owned = open.kind === 'weapon' ? a.owned.has(open.key) : a.cosmetics.has(open.key);
    const purchase = async () => {
      if (isOffer) { const res = await buyOffer(open.i); setOffers(res); } else await buy(open.kind, open.key);
    };
    const action = owned ? null : <BuyButton a={a} price={price} was={isOffer ? card.base : null} owned={false} onBuy={purchase} />;
    detail = open.kind === 'weapon'
      ? <WeaponDetail weaponKey={open.key} onClose={() => setOpen(null)} action={action ?? <button className="sl-btn" disabled>Owned</button>} />
      : <CosmeticDetail c={COSMETIC[open.key]} onClose={() => setOpen(null)} action={action} blackout={false} />;
  }

  return (
    <div className="screen sl-screen shop-screen">
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Store" title="Shop"
        right={<span className="sl-wallet"><CoinGlyph size={20} />{admin ? '∞' : a.coins ?? '–'}</span>} />
      <nav className="shop-tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`shop-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>
      <main className="shop-main">
        {tab === 'offers' && <DailyOffers a={a} offers={offers} setOffers={setOffers} onOpen={setOpen} />}
        {tab === 'weapons' && <WeaponsTab a={a} onOpen={setOpen} />}
        {tab === 'cosmetics' && <CosmeticsTab a={a} onOpen={setOpen} />}
        {tab === 'coins' && <CoinsTab a={a} />}
      </main>
      {detail}
    </div>
  );
}
