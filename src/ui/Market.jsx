import { useEffect, useMemo, useRef, useState } from 'react';
import { canEarn, countOf, loadMarket, marketBuy, marketCancel, marketList, marketSeen, sellBack, useAccount } from '../account/account.js';
import { COSMETIC, COSMETICS, RARITIES, RARITY_ORDER, SLOTS, SLOT_NAMES, SLOT_SINGULAR } from '../game/cosmetics/catalog.js';
import { LISTING_DAYS, MARKET_FEE, MARKET_LEVEL, MAX_LISTINGS, priceRange, sellValue, sellable, sellerGets } from '../game/market.js';
import LookPreview from './LookPreview.jsx';
import { CosmeticCard, RarityTag } from './Skins.jsx';
import { CoinGlyph, Modal, ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';
import { uiBurst } from './uiParticles.js';
import { ui } from '../audio/sound.js';

// Marketplace (v35.5): the player economy, a main-menu screen. Rules in src/game/market.js.
//   Browse       every shop cosmetic with its cheapest listing; open one to buy
//   Sell         your cosmetics (with how many copies you have): list one, or sell it back
//   My listings  what you have up (take it down) and what's sold (coins already paid)

const ITEMS = COSMETICS.filter((c) => sellable(c.key));
const ITEM_SLOTS = SLOTS.filter((s) => ITEMS.some((c) => c.slot === s));
const n = (v) => (v ?? 0).toLocaleString('en-US');
const Coins = ({ v }) => <span className="mk-coins"><CoinGlyph size={14} />{n(v)}</span>;

function celebrate(el, color = '#ffd23f') {
  ui('go');
  const r = el?.getBoundingClientRect();
  if (r) uiBurst(r.left + r.width / 2, r.top + r.height / 2, { colors: [color, '#ffffff', '#ffd23f'], n: 40, speed: 700, stars: 0.5 });
}

function ago(t) {
  const m = Math.max(1, Math.round((Date.now() - t) / 60000));
  return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
}

// One item: preview, prices, listings to buy, and (if you have it) listing / selling back.
function ItemPanel({ k, market, a, onClose, onChange }) {
  const c = COSMETIC[k];
  const it = market.items[k] ?? { count: 0, listings: [] };
  const have = countOf(a, k);
  const [lo, hi] = priceRange(k);
  const suggest = Math.min(hi, Math.max(lo, it.listings.find((l) => !l.mine)?.price ?? it.avg ?? Math.round((lo * 2) * 0.9)));
  const [price, setPrice] = useState(String(suggest));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false); // confirming a sell back of the last copy
  const ref = useRef(null);
  const p = Math.round(Number(price));
  const priceOk = Number.isFinite(p) && p >= lo && p <= hi;
  const online = canEarn(a) && a.status === 'signed-in';
  const run = async (fn, color) => {
    setBusy(true); setError('');
    try { const res = await fn(); onChange(res.items ? res : null); celebrate(ref.current, color); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const last = have === 1;
  const worn = a.looks?.[c.slot] === k;
  return (
    <Modal onClose={onClose} className="mk-item" label={c.name}>
      <div className="mk-item-head" style={{ '--rar': RARITIES[c.rarity].color }} ref={ref}>
        <div className="mk-item-art"><LookPreview looks={{ [c.slot]: c.key }} focus={c.slot === 'trail' ? 'full' : c.slot} animate /></div>
        <div className="mk-item-title">
          <RarityTag rarity={c.rarity} />
          <h2>{c.name}</h2>
          <span className="sl-note">{SLOT_SINGULAR[c.slot]}{have ? ` · you have ${have}` : ''}</span>
          <dl className="mk-stats">
            <div><dt>Sell-back value</dt><dd><Coins v={sellValue(k)} /></dd></div>
            <div><dt>Last sold</dt><dd>{it.last ? <Coins v={it.last} /> : '–'}</dd></div>
            <div><dt>7-day average</dt><dd>{it.avg ? <Coins v={it.avg} /> : '–'}</dd></div>
            <div><dt>Sold this week</dt><dd>{n(it.sold ?? 0)}</dd></div>
          </dl>
        </div>
        <button className="sl-x" onClick={onClose} aria-label="Close">✕</button>
      </div>

      <section className="mk-section">
        <h3 className="fr-h">For sale {it.count > 0 && <small>{it.count} listed</small>}</h3>
        {it.listings.length ? (
          <ul className="mk-listings">
            {it.listings.map((l) => (
              <li key={l.id}>
                <Coins v={l.price} />
                <span className="sl-note">{l.mine ? 'Your listing' : `by ${l.seller}`}</span>
                {l.mine
                  ? <button className="sl-btn small" disabled={busy} onClick={() => run(() => marketCancel(l.id))}>Take down</button>
                  : <button className="sl-btn small primary" disabled={busy || !online || (a.coins ?? 0) < l.price} onClick={() => run(() => marketBuy(l.id, l.price), RARITIES[c.rarity].color)}>Buy</button>}
              </li>
            ))}
          </ul>
        ) : <p className="sl-note">Nobody is selling one right now. Try the wheels in the Shop, or check back later.</p>}
      </section>

      {have > 0 && (
        <section className="mk-section">
          <h3 className="fr-h">Sell yours</h3>
          <div className="mk-sell">
            <label className="mk-price">
              <span>Price</span>
              <CoinGlyph size={16} />
              <input type="number" inputMode="numeric" min={lo} max={hi} value={price} onChange={(e) => setPrice(e.target.value)} aria-label="Price in coins" />
            </label>
            <button className="sl-btn primary" disabled={busy || !online || !priceOk} onClick={() => run(() => marketList(k, p))}>List it</button>
          </div>
          <p className="sl-note">
            {priceOk ? <>You get <b><Coins v={sellerGets(p)} /></b> when it sells ({Math.round(MARKET_FEE * 100)}% market fee).</> : `Price it between ${n(lo)} and ${n(hi)} coins.`}
            {' '}Listings last {LISTING_DAYS} days; unsold items come back to you.{last && worn ? ' Listing your only copy takes it off.' : ''}
          </p>
          <div className="mk-sellback">
            {sure ? (
              <>
                <span className="sl-note warn">That’s your only {c.name}{worn ? ' (you’re wearing it)' : ''}. Sell it?</span>
                <button className="sl-btn small danger" disabled={busy} onClick={() => { setSure(false); run(() => sellBack(k)); }}>Sell it</button>
                <button className="sl-btn small" onClick={() => setSure(false)}>No</button>
              </>
            ) : (
              <button className="sl-btn" disabled={busy || !online} onClick={() => (last ? setSure(true) : run(() => sellBack(k)))}>
                Sell back now for <Coins v={sellValue(k)} />
              </button>
            )}
          </div>
        </section>
      )}
      {!online && <p className="sl-note">{a.offline ? 'Can’t reach the game server.' : 'Sign in to buy and sell.'}</p>}
      {error && <p className="sl-note warn">{error}</p>}
    </Modal>
  );
}

function ItemGrid({ keys, market, a, onOpen, showHave = false, empty }) {
  if (!keys.length) return <p className="sl-note shop-empty">{empty}</p>;
  return (
    <div className="sk-grid mk-grid">
      {keys.map((k) => {
        const it = market.items[k];
        const cheapest = it?.listings[0]?.price;
        const have = countOf(a, k);
        return (
          <CosmeticCard key={k} c={COSMETIC[k]} locked={false} onClick={() => onOpen(k)}>
            {showHave && have > 1 && <span className="mk-count">×{have}</span>}
            <span className="mk-card-price">
              {cheapest != null ? <>from <Coins v={cheapest} /> <small>· {it.count}</small></> : <small>Not listed</small>}
            </span>
          </CosmeticCard>
        );
      })}
    </div>
  );
}

const SORTS = [['cheap', 'Cheapest'], ['rare', 'Rarest'], ['hot', 'Most sold']];

function Browse({ market, a, onOpen }) {
  const [q, setQ] = useState('');
  const [slot, setSlot] = useState(null);
  const [rarity, setRarity] = useState(null);
  const [listed, setListed] = useState(true);
  const [sort, setSort] = useState('cheap');
  const keys = useMemo(() => {
    const words = q.trim().toLowerCase();
    const list = ITEMS.filter((c) => (!slot || c.slot === slot) && (!rarity || c.rarity === rarity)
      && (!listed || market.items[c.key]?.count) && (!words || c.name.toLowerCase().includes(words)));
    const cheap = (c) => market.items[c.key]?.listings[0]?.price ?? Infinity;
    const rank = (c) => RARITY_ORDER.indexOf(c.rarity);
    list.sort(sort === 'cheap' ? (x, y) => cheap(x) - cheap(y) || rank(y) - rank(x)
      : sort === 'rare' ? (x, y) => rank(y) - rank(x) || cheap(x) - cheap(y)
        : (x, y) => (market.items[y.key]?.sold ?? 0) - (market.items[x.key]?.sold ?? 0) || cheap(x) - cheap(y));
    return list.map((c) => c.key);
  }, [q, slot, rarity, listed, sort, market]);
  const chip = (label, on, onClick, tint) => <button key={label} className={`sl-chip ${on ? 'on' : ''}`} style={{ '--tint': tint }} onClick={onClick} aria-pressed={on}><span>{label}</span></button>;
  return (
    <section className="mk-browse">
      <div className="mk-filters">
        <label className="sl-search">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M15 15 L21 21" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cosmetics" aria-label="Search cosmetics" />
        </label>
        <div className="sl-fchips">{ITEM_SLOTS.map((s) => chip(SLOT_NAMES[s], slot === s, () => setSlot(slot === s ? null : s), '#38f2ff'))}</div>
        <div className="sl-fchips">{RARITY_ORDER.filter((r) => r !== 'special').map((r) => chip(RARITIES[r].name, rarity === r, () => setRarity(rarity === r ? null : r), RARITIES[r].color))}</div>
        <div className="mk-filter-row">
          <label className="mk-toggle"><input type="checkbox" checked={listed} onChange={(e) => setListed(e.target.checked)} /> For sale only</label>
          <div className="sl-fchips">{SORTS.map(([k, label]) => chip(label, sort === k, () => setSort(k), '#ffd23f'))}</div>
        </div>
      </div>
      <ItemGrid keys={keys} market={market} a={a} onOpen={onOpen}
        empty={listed ? 'Nothing for sale matches. Untick “For sale only” to see every item.' : 'No cosmetic matches.'} />
    </section>
  );
}

function Sell({ market, a, onOpen }) {
  const keys = ITEMS.filter((c) => a.cosmetics.has(c.key))
    .sort((x, y) => countOf(a, y.key) - countOf(a, x.key) || RARITY_ORDER.indexOf(y.rarity) - RARITY_ORDER.indexOf(x.rarity))
    .map((c) => c.key);
  const dupes = keys.reduce((s, k) => s + Math.max(0, countOf(a, k) - 1), 0);
  return (
    <section>
      <p className="sl-note">
        Pick one of your cosmetics to list it for other players or sell it straight back.
        {dupes > 0 && <> You have <b>{dupes}</b> duplicate{dupes === 1 ? '' : 's'}.</>}
        {market.level < MARKET_LEVEL && <> Listing on the market unlocks at level {MARKET_LEVEL}; selling back works now.</>}
      </p>
      <ItemGrid keys={keys} market={market} a={a} onOpen={onOpen} showHave empty="You don’t have any cosmetics to sell yet. Win some from the wheels in the Shop!" />
    </section>
  );
}

function Listings({ market, onOpen, onChange }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const takeDown = async (id) => {
    setBusy(id); setError('');
    try { onChange(await marketCancel(id)); } catch (e) { setError(e.message); }
    setBusy(null);
  };
  return (
    <section className="mk-mine">
      <h3 className="fr-h">Listed <small>{market.mine.length}/{MAX_LISTINGS}</small></h3>
      {market.mine.length ? (
        <ul className="mk-rows">
          {market.mine.map((l) => {
            const c = COSMETIC[l.key];
            return (
              <li key={l.id} style={{ '--rar': RARITIES[c.rarity].color }}>
                <button className="mk-row-item" onClick={() => onOpen(l.key)}><i className="mk-dot" />{c.name}</button>
                <Coins v={l.price} /><span className="sl-note">listed {ago(l.at)}</span>
                <button className="sl-btn small" disabled={busy === l.id} onClick={() => takeDown(l.id)}>Take down</button>
              </li>
            );
          })}
        </ul>
      ) : <p className="sl-note">Nothing listed. List something from the Sell tab.</p>}
      <h3 className="fr-h">Sold</h3>
      {market.sold.length ? (
        <ul className="mk-rows">
          {market.sold.map((x, i) => {
            const c = COSMETIC[x.key];
            if (!c) return null;
            return (
              <li key={i} style={{ '--rar': RARITIES[c.rarity].color }}>
                <span className="mk-row-item"><i className="mk-dot" />{c.name}</span>
                <span className="sl-note">to {x.buyer} for <Coins v={x.price} /></span>
                <span className="mk-got">+<Coins v={x.got} /></span>
                <span className="sl-note">{ago(x.at)}</span>
              </li>
            );
          })}
        </ul>
      ) : <p className="sl-note">No sales yet.</p>}
      {error && <p className="sl-note warn">{error}</p>}
    </section>
  );
}

const TABS = [['browse', 'Browse'], ['sell', 'Sell'], ['mine', 'My listings']];

export default function Market({ onBack }) {
  const a = useAccount();
  const [tab, setTab] = useState('browse');
  const [market, setMarket] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const admin = a.status === 'playtest';
  useEffect(() => {
    let live = true;
    const load = () => loadMarket().then((m) => live && setMarket(m), (e) => live && setError(e.message));
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, 30e3);
    return () => { live = false; clearInterval(id); };
  }, [a.status, a.name]);
  useEffect(() => {
    if (tab === 'mine' && market?.unseen > 0 && a.status === 'signed-in') marketSeen().then(setMarket, () => {});
  }, [tab, market?.unseen]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="screen sl-screen shop-screen market-screen">
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Player economy" title="Market"
        right={<span className="sl-wallet"><CoinGlyph size={20} />{admin ? '∞' : a.coins ?? '–'}</span>} />
      <nav className="shop-tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`shop-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>
            {label}{k === 'mine' && market?.unseen > 0 && <i className="fr-count">{market.unseen}</i>}
          </button>
        ))}
      </nav>
      <main className="shop-main">
        {!market ? <p className="sl-note shop-empty">{error || 'Opening the market…'}</p> : (
          <>
            {tab === 'browse' && <Browse market={market} a={a} onOpen={setOpen} />}
            {tab === 'sell' && (a.status === 'signed-in' ? <Sell market={market} a={a} onOpen={setOpen} /> : <p className="sl-note shop-empty">Sign in to sell cosmetics.</p>)}
            {tab === 'mine' && (a.status === 'signed-in' ? <Listings market={market} onOpen={setOpen} onChange={setMarket} /> : <p className="sl-note shop-empty">Sign in to sell cosmetics.</p>)}
          </>
        )}
        <p className="sl-note mk-rules">
          Sellers set their own prices. The market keeps {Math.round(MARKET_FEE * 100)}% of each sale; anything can be sold back to the game for half its price.
          Only shop cosmetics can be sold. Cosmetics do not affect gameplay.
        </p>
      </main>
      {open && market && <ItemPanel key={open} k={open} market={market} a={a} onClose={() => setOpen(null)} onChange={(m) => (m ? setMarket(m) : loadMarket().then(setMarket, () => {}))} />}
    </div>
  );
}
