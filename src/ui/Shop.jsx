import { useEffect, useRef, useState } from 'react';
import { ui } from '../audio/sound.js';
import { buy, buyCoins, buyOffer, canEarn, marketBuy, flipOffer, loadOffers, openBox, spinWheel, coinText, useAccount } from '../account/account.js';
import { BODY_SLOTS, COSMETIC, RARITIES, SLOT_SINGULAR, WEAPON_PRICE, WHEELS, WHEEL_KEYS, wheelOdds, wheelPool } from '../game/cosmetics/catalog.js';
import { sellValue } from '../game/market.js';
import { COLORS } from '../game/engine.js';
import { COIN_PACKS, CRATES, cratePool, packBonus } from '../game/economy.js';
import { WEAPONS } from '../game/weapons/index.js';
import { Bazaar } from '../game/bazaar.js';
import { WeaponDetail } from './Catalog.jsx';
import { Crowd, goodsArt } from './crowd.js';
import { Coins, ItemPanel, MarketGoods, useMarket } from './Market.jsx';
import { pctText, slices } from './prizeArt.js';
import { CrateArt, PrizeStage, WheelArt } from './prizes.jsx';
import { crateScene, wheelScene } from './prizeScene.js';
import RoomView from './RoomView.jsx';
import { termsUrl } from '../account/api.js';
import { SITE_URL, onCrazyGames, onItch } from '../site.js';
import LookPreview, { mannequin } from './LookPreview.jsx';
import { WeaponPreview } from './Previews.jsx';
import { CosmeticCard, RarityTag } from './Skins.jsx';
import WeaponBrowser from './WeaponBrowser.jsx';
import { CoinGlyph, Modal, ModalHead, ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';
import { streetBits } from './streetBits.js';
import { uiBurst } from './uiParticles.js';
import './lockers.css';
import './wardrobe.css';
import './bazaar.css';

// The Shop (v39): a village market street, laid out like the locker room (lockers.css).
//   the street   a live room (game/bazaar.js): five stalls and a crowd. You run to the stall you pick, or
//                walk up to one yourself, and try on the cosmetics you pick
//   the bench    a tab per stall, then what you've picked and its Buy button
//   the goods    what the stall sells:
//     offers     your own six face-down cards for the day, 10–50 % off things you don't own
//     weapons    the crates (economy.js CRATES) and every weapon at WEAPON_PRICE
//     cosmetics  the three wheels (catalog.js WHEELS); no direct cosmetic buys
//     market     the players' Market (Market.jsx); the main menu's Market icon leads here
//     coins      (v22) coin packs for real money, paid on Stripe's page (server/payments.js)

// The prize burst's colours per crate.
const CRATE_BURST = {
  classic: ['#ffd23f', '#ffffff', '#2fb0ff', '#8fe9ff'],
  bloodlust: ['#ff2d4a', '#c8102e', '#ffffff', '#ff8fa0'],
  olympus: ['#f2c040', '#ffffff', '#8fd8ff', '#e8c15a'],
  garden: ['#7ed957', '#ff8a2a', '#ffffff', '#ffd23c'],
};

// The opening (prizeScene.js crateScene): what's still to win rises out of the crate, then your prize.
export function Opening({ crate = 'classic', kicker = 'Opening', result, pool, onClose, onAgain, canAgain }) {
  const info = CRATES[crate], w = WEAPONS[result.weapon];
  const [done, setDone] = useState(false);
  return (
    <Modal onClose={onClose} closable={done} className={`shop-open crate-${crate}`} label={info.name}>
      <ModalHead kicker={kicker} title={info.name} onClose={onClose} closeDisabled={!done} />
      <PrizeStage label={done ? w.name : 'The crate is opening. Press to skip.'} make={crateScene({ crate, weapon: result.weapon, pool, colors: CRATE_BURST[crate] ?? CRATE_BURST.classic })}
        still={<CrateArt kind={crate} />} prize={<div className="prize-weapon"><WeaponPreview weaponKey={result.weapon} color="#2fb4ff" /></div>}
        onDone={() => { setDone(true); ui('go'); }} />
      <div className="shop-result" aria-live="polite">
        {done ? <><span className="sl-kicker">Unlocked</span><b>{w.name}</b></> : <span className="sl-note">Press the crate to skip</span>}
      </div>
      <div className="shop-actions">
        <button className="sl-btn" onClick={onClose} disabled={!done}>Done</button>
        {onAgain && (
          <button className="sl-btn primary" onClick={onAgain} disabled={!done || !canAgain}>
            Open another <CoinGlyph />{info.cost}
          </button>
        )}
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
  if (a.status === 'playtest') return <p className="bz-note">Playtest server: the admin owns everything, so there are no offers.</p>;
  if (!canEarn(a)) return <p className="bz-note">{a.offline ? 'Can’t reach the game server right now.' : 'Sign in to get your own daily offers: six weapons and cosmetics you don’t own yet, at up to 50% off.'}</p>;
  if (!offers) return <p className="bz-note">{error || 'Dealing your cards…'}</p>;
  return (
    <section className="offers">
      <p className="bz-note">Flip each card to see what it is and how much is off. New cards in <b>{countdown(offers.resetsAt - now)}</b>.</p>
      {offers.cards.length ? (
        <div className="offers-grid">
          {offers.cards.map((card, i) => <OfferCard key={i} i={i} card={card} a={a} onFlip={flip} onOpen={(c) => onOpen({ ...c, i })} />)}
        </div>
      ) : <p className="bz-note">You own everything there is. Nice.</p>}
      {error && <p className="sl-note warn">{error}</p>}
    </section>
  );
}

// ---- Weapons ------------------------------------------------------------------------------------

// Tells the street it's covered (it stops) while a wheel or crate is being opened.
const useCover = (onCover, on) => useEffect(() => { if (!on) return undefined; onCover(true); return () => onCover(false); }, [on]); // eslint-disable-line react-hooks/exhaustive-deps

function Crate({ a, crate, onCover }) {
  const info = CRATES[crate];
  const [opening, setOpening] = useState(null); // { result, pool }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useCover(onCover, !!opening);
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

function WeaponsTab({ a, picked, onPick, onCover }) {
  return (
    <section className="shop-weapons">
      <div className="shop-crates">
        {Object.keys(CRATES).map((k) => <Crate key={k} a={a} crate={k} onCover={onCover} />)}
      </div>
      <p className="bz-note">Or pick any weapon, for <Coins v={WEAPON_PRICE} /></p>
      <WeaponBrowser color={COLORS[0]} current={picked} owned={a.owned} onSelect={onPick} />
    </section>
  );
}

// ---- Cosmetics: wheels (v35.3) ------------------------------------------------------------------
// Cosmetics aren't sold outright: three wheels (v35.6: Basic, Elite, Luxury, catalog.js WHEELS) each
// draw from every cosmetic. The slices are rarities sized by their odds; a spin lands on one and
// gives a random cosmetic of that rarity (duplicates possible).

// The spin (prizeScene.js wheelScene).
function WheelSpin({ wheel, odds, result, onClose, onAgain, canAgain }) {
  const [done, setDone] = useState(false);
  const info = WHEELS[wheel], c = COSMETIC[result.key];
  return (
    <Modal onClose={onClose} closable={done} className={`shop-open wheel-open wheel-${wheel}`} label={`${info.name} wheel`}>
      <ModalHead kicker="Spinning" title={`${info.name} wheel`} onClose={onClose} closeDisabled={!done} />
      <PrizeStage label={done ? c.name : 'The wheel is spinning. Press to skip.'} make={wheelScene({ wheel, odds, rarity: result.rarity })}
        still={<WheelArt wheel={wheel} odds={odds} />} prize={<div className="prize-card"><CosmeticCard c={c} locked={false} /></div>}
        onDone={() => { setDone(true); ui('go'); }} />
      <div className="shop-result" aria-live="polite">
        {done ? (
          <>
            <span className="sl-kicker"><RarityTag rarity={result.rarity} />{result.dupe && <span className="wheel-dupe">Duplicate</span>}</span>
            <b>{c.name}</b>
            {result.dupe && <span className="sl-note">Sell it at the Market stall, or back to the game for <CoinGlyph size={13} />{sellValue(result.key)}.</span>}
          </>
        ) : <span className="sl-note">Press the wheel to skip</span>}
      </div>
      <div className="shop-actions">
        <button className="sl-btn" onClick={onClose} disabled={!done}>Done</button>
        <button className="sl-btn primary" onClick={onAgain} disabled={!done || !canAgain}>Spin again <CoinGlyph />{info.price}</button>
      </div>
    </Modal>
  );
}

function WheelCard({ a, wheel, i, onCover }) {
  const info = WHEELS[wheel];
  const [spin, setSpin] = useState(null); // { result, odds }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false); // v35.7: asked before a spin that can only give a duplicate
  useCover(onCover, !!spin);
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
      <WheelArt wheel={wheel} odds={shown} />
      <div className="wheel-card-body">
        <h3>{info.name}</h3>
        <ul className="wheel-odds">
          {slices(shown).map((p) => <li key={p.rarity} style={{ '--rar': RARITIES[p.rarity].color }}><i />{RARITIES[p.rarity].name}<b>{pctText(p.pct)}</b></li>)}
        </ul>
        {confirm ? (
          <div className="wheel-warn" role="alert">
            <p>You own everything on this wheel, so you’ll get a <b>duplicate</b>.</p>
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

function CosmeticsTab({ a, onCover }) {
  return (
    <section className="wheels-tab">
      <div className="shop-wheels">
        {WHEEL_KEYS.map((w, i) => <WheelCard key={w} a={a} wheel={w} i={i} onCover={onCover} />)}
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
      <p className="bz-note">
        {!itch && 'Payment is handled securely by Stripe in a new tab. Coins arrive a few seconds after you pay. '}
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
      {note && <p className="bz-note">{note}</p>}
      {error && <p className="bz-note warn">{error}</p>}
    </section>
  );
}

// ---- The shop -----------------------------------------------------------------------------------

const ALL = [
  { key: 'offers', name: 'Daily offers', tab: 'Offers', tint: '#ff7a6e', line: 'Fresh in this morning, and only for you. Turn one over!' },
  { key: 'weapons', name: 'Weapons', tint: '#7fd08a', line: 'Crates off the cart. You never get one you already own.' },
  { key: 'cosmetics', name: 'Wheels', tint: '#b892f0', line: 'Round and round it goes. Hats, capes, gloves and more.' },
  { key: 'market', name: 'Market', tint: '#f5a85c', line: 'Other players’ things, at other players’ prices.' },
  { key: 'coins', name: 'Coins', tint: '#ffd23f', line: 'Short of change? Step right up.' },
];
// CrazyGames doesn't allow outside payments, so its build has no coin stall.
const STALLS = onCrazyGames() ? ALL.filter((s) => s.key !== 'coins') : ALL;
const KEYS = STALLS.map((s) => s.key);

export default function Shop({ onBack, tab: startTab = 'offers' }) {
  const a = useAccount();
  const [at, setAt] = useState(KEYS.includes(startTab) ? startTab : KEYS[0]);
  const [pick, setPick] = useState(null); // on the bench: { kind: 'weapon' | 'cosmetic', key, i? (a daily offer) }
  const [offers, setOffers] = useState(null);
  const [marketTab, setMarketTab] = useState('browse');
  const [got, setGot] = useState(null); // the pick just bought from a player: the next one costs more, so it isn't offered by itself
  const [covered, setCovered] = useState(false);
  const [panel, setPanel] = useState(null); // open over the street: { weapon: key } or { item: key }
  const stall = useMarket(a, at === 'market');
  const { market } = stall;
  const api = useRef(null);
  const root = useRef(null);
  const goods = useRef(null);
  const here = STALLS.find((s) => s.key === at);

  // Another stall: what you were trying on goes back.
  const arrive = (key) => { setAt(key); setPick(null); api.current?.wear(a.looks); goods.current?.scrollTo(0, 0); };
  const visit = (key) => {
    if (key && key !== at) arrive(key);
    if (key) api.current?.goTo(key);
  };
  const choose = (p) => {
    setPick(p);
    if (p?.kind === 'cosmetic') {
      const { slot } = COSMETIC[p.key];
      api.current?.wear({ ...a.looks, [slot]: p.key });
      api.current?.showOff(slot);
    } else api.current?.wear(a.looks);
    root.current.scrollTo({ top: 0, behavior: 'smooth' }); // upright phones: back up to the street
  };
  const make = () => {
    const street = new Bazaar({ looks: a.looks, poser: mannequin, stalls: KEYS, at, onArrive: (k) => live.current(k) });
    street.crowd = new Crowd(KEYS.map((key) => ({ key, x: street.x(key) })), { outdoors: true });
    street.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    street.show(streetBits());
    return street;
  };
  const live = useRef(arrive);
  live.current = arrive;
  // The account loading, or something new put on.
  useEffect(() => { if (pick?.kind !== 'cosmetic') api.current?.wear(a.looks); }, [a.looks]); // eslint-disable-line react-hooks/exhaustive-deps
  // What's for sale stands on the market stall.
  const shown = market ? Object.keys(market.items).filter((k) => market.items[k].count && BODY_SLOTS.includes(COSMETIC[k]?.slot) && COSMETIC[k].slot !== 'trail').slice(0, 6).join() : '';
  useEffect(() => { api.current?.setGoods('market', shown ? shown.split(',').map((k) => goodsArt(COSMETIC[k])) : []); }, [shown]);

  const count = {
    offers: offers ? (offers.cards.some((c) => !c.flipped) ? `${offers.cards.filter((c) => !c.flipped).length} to flip` : 'All flipped') : 'Up to 50% off',
    weapons: 'Crates', cosmetics: 'Spin to win',
    market: market ? `${Object.values(market.items).reduce((s, x) => s + x.count, 0)} for sale` : 'Players’ stall', coins: 'Top up',
  };

  // The picked thing and how to buy it.
  const item = pick && (pick.kind === 'weapon' ? WEAPONS[pick.key] : COSMETIC[pick.key]);
  const card = pick?.i != null ? offers?.cards[pick.i] : null;
  const listing = at === 'market' && pick ? market?.items[pick.key]?.listings.find((l) => !l.mine) : null;
  const bought = async (fn) => { const r = await fn(); api.current?.thanks(at); return r; };
  let action = null;
  if (pick && at === 'market') {
    action = (
      <>
        {got === pick ? <button className="sl-btn" disabled>Bought</button> : listing && <BuyButton key={listing.id} a={a} price={listing.price} owned={false} onBuy={() => bought(async () => { stall.setMarket(await marketBuy(listing.id, listing.price)); setGot(pick); })} />}
        <button className={listing ? 'sl-textbtn' : 'sl-btn'} onClick={() => setPanel({ item: pick.key })}>{a.cosmetics.has(pick.key) ? 'Prices, or sell yours' : 'All prices'}</button>
      </>
    );
  } else if (pick) {
    const owned = pick.kind === 'weapon' ? a.owned.has(pick.key) : a.cosmetics.has(pick.key);
    action = (
      <>
        {(card || pick.kind === 'weapon') && <BuyButton key={pick.key} a={a} price={card ? card.price : WEAPON_PRICE} was={card?.base} owned={owned} onBuy={() => bought(async () => { if (card) setOffers(await buyOffer(pick.i)); else await buy('weapon', pick.key); })} />}
        {pick.kind === 'weapon' && <button className="sl-textbtn" onClick={() => setPanel({ weapon: pick.key })}>See its moves</button>}
      </>
    );
  }

  return (
    <div className="screen sl-screen lr bz" ref={root}>
      <StageMount />
      <section className="lr-range" aria-label="Market street">
        <RoomView api={api} make={make} opts={{ tags: 'emotes', plates: true }} paused={!!panel || covered} onPoint={(street, x) => visit(street.stallAt(x))}
          label="Market street. Walk with your game keys, or press a stall to go there." />
        <ScreenHeader onBack={onBack} kicker="Market street" title="Shop" right={<span className="sl-wallet"><CoinGlyph size={20} />{coinText(a)}</span>} />
        <div className="lr-over">
          <div className="lr-name" key={pick?.key ?? at}>
            <span>{pick ? here.name : 'Stall'}{pick?.kind === 'cosmetic' && BODY_SLOTS.includes(item.slot) && ' · trying on'}</span>
            <h2>{item?.name ?? here.name}</h2>
          </div>
        </div>
      </section>

      <section className="lr-bench" aria-label="Stalls">
        <div className="lr-moves" role="tablist">
          {STALLS.map((s) => (
            <button key={s.key} role="tab" data-stall={s.key} aria-selected={at === s.key} className={`lr-move ${at === s.key ? 'on' : ''}`} style={{ '--tint': s.tint }} onClick={() => visit(s.key)}>
              <b>{s.tab ?? s.name}</b><small>{count[s.key]}</small>
              {s.key === 'market' && market?.unseen > 0 && <u className="wr-new" aria-label="Something of yours sold" />}
            </button>
          ))}
        </div>
        <div className="lr-info">
          {pick?.kind === 'weapon' && <span className="bz-art"><WeaponPreview weaponKey={pick.key} color={COLORS[0]} /></span>}
          <div className="lr-text">
            {!pick ? <p className="bz-says">“{here.line}”</p>
              : pick.kind === 'weapon' ? <><p>{item.summary}</p><p><small className="bz-cap">{item.category} weapon</small></p></>
                : <><div className="wr-tags"><RarityTag rarity={item.rarity} /><small>{SLOT_SINGULAR[item.slot]}</small></div>{item.desc && <p>{item.desc}</p>}
                  {at === 'market' && <p><small>{listing ? `Sold by ${listing.seller}` : 'Nobody else is selling one right now.'}</small></p>}</>}
          </div>
          {action && <div className="lr-act">{action}</div>}
        </div>
      </section>

      <section className="lr-lockers" aria-label={here.name} ref={goods}>
        {at === 'offers' && <DailyOffers a={a} offers={offers} setOffers={setOffers} onOpen={(c) => choose({ kind: c.kind === 'weapon' ? 'weapon' : 'cosmetic', key: c.key, i: c.i })} />}
        {at === 'weapons' && <WeaponsTab a={a} onCover={setCovered} picked={pick?.key} onPick={(key) => choose({ kind: 'weapon', key })} />}
        {at === 'cosmetics' && <CosmeticsTab a={a} onCover={setCovered} />}
        {at === 'market' && <MarketGoods a={a} stall={stall} tab={marketTab} setTab={setMarketTab} picked={pick?.key} onPick={(key) => { choose({ kind: 'cosmetic', key }); if (marketTab === 'sell') setPanel({ item: key }); }} onOpen={(key) => setPanel({ item: key })} />}
        {at === 'coins' && <CoinsTab a={a} />}
      </section>
      {panel?.weapon && <WeaponDetail weaponKey={panel.weapon} onClose={() => setPanel(null)} />}
      {panel?.item && market && <ItemPanel key={panel.item} k={panel.item} market={market} a={a} onClose={() => setPanel(null)} onChange={(m) => (m ? stall.setMarket(m) : stall.refresh())} />}
    </div>
  );
}
