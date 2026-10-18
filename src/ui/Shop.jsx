import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ui } from '../audio/sound.js';
import { buy, buyOffer, canEarn, flipOffer, loadOffers, openBox, useAccount } from '../account/account.js';
import { COSMETIC, COSMETICS, RARITIES, RARITY_ORDER, WEAPON_PRICE, forSale, priceOf } from '../game/cosmetics/catalog.js';
import { COLORS } from '../game/engine.js';
import { BOX_COST, BOX_WEAPONS, boxPool } from '../game/economy.js';
import { CATEGORY_COLORS, WEAPONS } from '../game/weapons/index.js';
import { WeaponDetail } from './Catalog.jsx';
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
//   Weapons       the classic box (BOX_COST: a classic weapon you don't own yet, the server rolls
//                 it) and every weapon at WEAPON_PRICE
//   Cosmetics     every cosmetic on sale, priced by rarity

// Classic box art: a crate in line work with a glowing seam.
function BoxArt() {
  return (
    <svg className="shop-box-art" viewBox="0 0 120 110" aria-hidden="true">
      <defs>
        <linearGradient id="boxSide" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#2a7ae0" /><stop offset="1" stopColor="#0d3f9a" /></linearGradient>
        <linearGradient id="boxTop" x1="0" x2="1"><stop offset="0" stopColor="#4aa2ff" /><stop offset="1" stopColor="#1e64c8" /></linearGradient>
      </defs>
      <path d="M60 8 L108 30 L60 52 L12 30 Z" fill="url(#boxTop)" stroke="#ffd23f" strokeWidth="2" strokeLinejoin="round" />
      <path d="M12 30 L60 52 V102 L12 80 Z" fill="url(#boxSide)" stroke="#ffd23f" strokeWidth="2" strokeLinejoin="round" />
      <path d="M108 30 L60 52 V102 L108 80 Z" fill="#124c9e" stroke="#ffd23f" strokeWidth="2" strokeLinejoin="round" />
      <path d="M36 19 L84 41 V62" fill="none" stroke="#fff2a8" strokeWidth="3" className="shop-box-seam" />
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
    <Modal onClose={onClose} closable={done} className="shop-open" label="Classic box">
      <ModalHead kicker="Opening" title="Classic box" onClose={onClose} closeDisabled={!done} />
      <div className={`reel ${phase}`}>
        <div className="reel-strip" ref={stripRef}>
          {reel.map((k, i) => (
            <div key={`${i}-${k}`} ref={i === WIN_AT ? winRef : undefined} className={`reel-card ${done && i === WIN_AT ? 'won' : ''}`} style={{ '--cat': CATEGORY_COLORS[WEAPONS[k].category] }}>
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
  const tint = !face ? '#2fb0ff' : card.kind === 'weapon' ? CATEGORY_COLORS[item.category] : RARITIES[item.rarity].color;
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

function ClassicBox({ a }) {
  const [opening, setOpening] = useState(null); // { result, pool }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pool = boxPool(a.owned);
  const owned = BOX_WEAPONS.length - pool.length;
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

  let note = null;
  if (soldOut) note = 'You own every classic weapon.';
  else if (!canEarn(a)) note = a.offline ? 'Can’t reach the game server.' : 'Sign in to earn coins and buy boxes.';
  else if (!affordable) note = `Earn ${BOX_COST - (a.coins ?? 0)} more coins in 1-player games: 1 per 5 s survived, 5 per K.O. (harder CPUs pay more).`;

  return (
    <>
      <article className={`sl-panel shop-item ${soldOut ? 'sold-out' : ''}`}>
        <div className="shop-item-art"><BoxArt /></div>
        <div className="shop-item-body">
          <span className="sl-kicker">Box</span>
          <h2 className="shop-item-name">Classic box</h2>
          <p className="sl-note">One classic weapon you don’t own yet, each with the same chance.</p>
          <div className="shop-progress" aria-label={`${owned} of ${BOX_WEAPONS.length} classic weapons owned`}>
            <div className="shop-bar"><i style={{ width: `${(owned / BOX_WEAPONS.length) * 100}%` }} /></div>
            <span>{owned}/{BOX_WEAPONS.length} owned · {pool.length} left</span>
          </div>
          <button className="sl-btn primary shop-buy" onClick={open} disabled={!canBuy}>
            {soldOut ? 'Sold out' : <>Buy <CoinGlyph />{BOX_COST}</>}
          </button>
          {note && <p className="sl-note">{note}</p>}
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
      <ClassicBox a={a} />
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
        <span className="sl-note">Looks only: they never change how you play.</span>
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

// ---- The shop -----------------------------------------------------------------------------------

const TABS = [['offers', 'Daily offers'], ['weapons', 'Weapons'], ['cosmetics', 'Cosmetics']];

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
      </main>
      {detail}
    </div>
  );
}
