import { useEffect, useMemo, useRef, useState } from 'react';
import { canEarn, countOf, loadMarket, marketBuy, marketCancel, marketList, marketSeen, sellBack } from '../account/account.js';
import { BODY_SLOTS, COSMETIC, COSMETICS, RARITIES, RARITY_ORDER, SLOTS, SLOT_NAMES, SLOT_SINGULAR } from '../game/cosmetics/catalog.js';
import { LISTING_DAYS, MARKET_FEE, MARKET_LEVEL, MAX_LISTINGS, priceRange, sellValue, sellable, sellerGets } from '../game/market.js';
import LookPreview from './LookPreview.jsx';
import FilterBar, { FilterChip, FilterGroup, useBlanks } from './FilterBar.jsx';
import { RarityTag } from './Skins.jsx';
import { CoinGlyph, Modal, Seg } from './sleek.jsx';
import { uiBurst } from './uiParticles.js';
import { ui } from '../audio/sound.js';

// The players' Market (v35.5; a stall on the Shop's market street since v39, ui/Shop.jsx). Rules in
// src/game/market.js.
//   useMarket()  its state, kept fresh while you're at the stall
//   MarketGoods  the stall's panel:
//   Browse       every shop cosmetic with its cheapest listing; picking one tries it on
//   Sell         your cosmetics (with how many copies you have): list one, or sell it back
//   My listings  what you have up (take it down) and what's sold (coins already paid)
//   ItemPanel    one item: prices, all its listings, listing yours or selling it back

const ITEMS = COSMETICS.filter((c) => sellable(c.key));
const ITEM_SLOTS = SLOTS.filter((s) => ITEMS.some((c) => c.slot === s));
const n = (v) => (v ?? 0).toLocaleString('en-US');
export const Coins = ({ v }) => <span className="mk-coins"><CoinGlyph size={14} />{n(v)}</span>;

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
export function ItemPanel({ k, market, a, onClose, onChange }) {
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
        ) : <p className="sl-note">Nobody is selling one right now. Try the wheels, or check back later.</p>}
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

function ItemWall({ keys, market, a, picked, onPick, showHave = false, children }) {
  const [ref, blanks] = useBlanks(keys.length);
  return (
    <div className="wb-wall" ref={ref}>
      {keys.map((k) => {
        const c = COSMETIC[k], it = market.items[k], cheapest = it?.listings[0]?.price, have = countOf(a, k), on = picked === k;
        return (
          <button key={k} data-key={k} className={`lk hg mk-cell ${on ? 'current' : ''}`} style={{ '--rar': `color-mix(in srgb, ${RARITIES[c.rarity].color} 70%, #fff)` }} onClick={() => onPick(k)} aria-pressed={on}>
            <span className="lk-in">
              <span className="hg-item"><LookPreview looks={{ [c.slot]: c.key }} focus={c.slot === 'trail' || c.slot === 'pose' ? 'full' : c.slot} bare={BODY_SLOTS.includes(c.slot) && c.slot !== 'trail'} /></span>
              {showHave && have > 1 && <b className="hg-n">×{have}</b>}
              {cheapest != null && <span className="mk-tag"><Coins v={cheapest} />{it.count > 1 && <i>{it.count}</i>}</span>}
            </span>
            <span className="lk-plate"><b>{c.name}</b><small><i />{RARITIES[c.rarity].name} {SLOT_SINGULAR[c.slot].toLowerCase()}</small></span>
          </button>
        );
      })}
      {Array.from({ length: blanks }, (_, i) => <span key={`blank${i}`} className="lk hg blank" aria-hidden="true"><span className="lk-in" /></span>)}
      {!keys.length && <div className="sl-empty">{children}</div>}
    </div>
  );
}

const SORTS = [['cheap', 'Cheapest'], ['rare', 'Rarest'], ['hot', 'Most sold']];

function Browse({ market, a, picked, onPick }) {
  const [query, setQuery] = useState('');
  const [slots, setSlots] = useState([]);
  const [rarities, setRarities] = useState([]);
  const [all, setAll] = useState(false); // also what nobody is selling
  const [sort, setSort] = useState('cheap');
  const q = query.trim().toLowerCase();
  const fits = (c, s = slots, r = rarities) => (!s.length || s.includes(c.slot)) && (!r.length || r.includes(c.rarity))
    && (all || market.items[c.key]?.count > 0) && (!q || c.name.toLowerCase().includes(q));
  const keys = useMemo(() => {
    const list = ITEMS.filter((c) => fits(c));
    const cheap = (c) => market.items[c.key]?.listings[0]?.price ?? Infinity;
    const rank = (c) => RARITY_ORDER.indexOf(c.rarity);
    list.sort(sort === 'cheap' ? (x, y) => cheap(x) - cheap(y) || rank(y) - rank(x)
      : sort === 'rare' ? (x, y) => rank(y) - rank(x) || cheap(x) - cheap(y)
        : (x, y) => (market.items[y.key]?.sold ?? 0) - (market.items[x.key]?.sold ?? 0) || cheap(x) - cheap(y));
    return list.map((c) => c.key);
  }, [q, slots, rarities, all, sort, market]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = (...f) => ITEMS.filter((c) => fits(c, ...f)).length;
  const toggle = (list, set, v) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const n = slots.length + rarities.length + (all ? 1 : 0);
  const clear = () => { setQuery(''); setSlots([]); setRarities([]); setAll(false); };
  return (
    <div className="wb">
      <FilterBar what="the market" query={query} setQuery={setQuery} n={n} active={!!(q || n)} clear={clear} count={`${keys.length} item${keys.length === 1 ? '' : 's'}`}>
        <FilterGroup title="Sort">{SORTS.map(([k, label]) => <button key={k} className={`sl-chip ${sort === k ? 'on' : ''}`} onClick={() => setSort(k)} aria-pressed={sort === k}><span>{label}</span></button>)}</FilterGroup>
        <FilterGroup title="Show"><FilterChip label="Not for sale too" on={all} onClick={() => setAll(!all)} n={ITEMS.length} tint="#a99fd6" /></FilterGroup>
        <FilterGroup title="Type">{ITEM_SLOTS.map((s) => <FilterChip key={s} label={SLOT_NAMES[s]} on={slots.includes(s)} onClick={() => toggle(slots, setSlots, s)} n={left([s])} tint="#38f2ff" />)}</FilterGroup>
        <FilterGroup title="Rarity">{RARITY_ORDER.filter((r) => r !== 'special').map((r) => <FilterChip key={r} label={RARITIES[r].name} on={rarities.includes(r)} onClick={() => toggle(rarities, setRarities, r)} n={left(slots, [r])} tint={RARITIES[r].color} />)}</FilterGroup>
      </FilterBar>
      <ItemWall keys={keys} market={market} a={a} picked={picked} onPick={onPick}>
        <p>{q || slots.length || rarities.length ? 'Nothing for sale matches.' : 'Nobody is selling anything right now.'}</p>
        {all ? <button className="sl-btn" onClick={clear}>Clear filters</button> : <button className="sl-btn" onClick={() => setAll(true)}>Show every item</button>}
      </ItemWall>
    </div>
  );
}

function Sell({ market, a, picked, onPick }) {
  const keys = ITEMS.filter((c) => a.cosmetics.has(c.key))
    .sort((x, y) => countOf(a, y.key) - countOf(a, x.key) || RARITY_ORDER.indexOf(y.rarity) - RARITY_ORDER.indexOf(x.rarity))
    .map((c) => c.key);
  const dupes = keys.reduce((s, k) => s + Math.max(0, countOf(a, k) - 1), 0);
  return (
    <div className="wb">
      <p className="bz-note">
        Pick something to list it for other players, or to sell it straight back.
        {dupes > 0 && <> You have <b>{dupes}</b> duplicate{dupes === 1 ? '' : 's'}.</>}
        {market.level < MARKET_LEVEL && <> Listing unlocks at level {MARKET_LEVEL}; selling back works now.</>}
      </p>
      <ItemWall keys={keys} market={market} a={a} picked={picked} onPick={onPick} showHave><p>You don’t have any cosmetics to sell yet. Win some from the wheels!</p></ItemWall>
    </div>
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

// { market, setMarket, error, refresh }. here: you're at the stall, so it's kept up to date.
export function useMarket(a, here) {
  const [market, setMarket] = useState(null);
  const [error, setError] = useState('');
  const refresh = () => loadMarket().then((m) => { setMarket(m); setError(''); }, (e) => setError(e.message));
  useEffect(() => { refresh(); }, [a.status, a.name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!here) return undefined;
    const id = setInterval(() => { if (!document.hidden) refresh(); }, 30e3);
    return () => clearInterval(id);
  }, [here]);
  return { market, setMarket, error, refresh };
}

const TABS = [['browse', 'Browse'], ['sell', 'Sell'], ['mine', 'My listings']];

// picked: the item shown on the bench. onPick(key), onOpen(key): its panel.
export function MarketGoods({ a, stall: { market, setMarket, error }, tab, setTab, picked, onPick, onOpen }) {
  useEffect(() => {
    if (tab === 'mine' && market?.unseen > 0 && a.status === 'signed-in') marketSeen().then(setMarket, () => {});
  }, [tab, market?.unseen]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!market) return <p className="bz-note">{error || 'Opening the market…'}</p>;
  return (
    <>
      <Seg label="Market" value={tab} onChange={setTab} options={TABS.map(([k, label]) => [k, k === 'mine' && market.unseen > 0 ? <>{label}<i className="fr-count">{market.unseen}</i></> : label])} />
      {tab === 'browse' ? <Browse market={market} a={a} picked={picked} onPick={onPick} />
        : a.status !== 'signed-in' ? <p className="bz-note">Sign in to sell cosmetics.</p>
          : tab === 'sell' ? <Sell market={market} a={a} picked={picked} onPick={onPick} /> : <Listings market={market} onOpen={onOpen} onChange={setMarket} />}
    </>
  );
}
