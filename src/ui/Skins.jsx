import { useMemo, useState } from 'react';
import { countOf, equip, giftCheck, sellBack, sendGift, useAccount } from '../account/account.js';
import { sellValue, sellable } from '../game/market.js';
import { COSMETICS, HALLOWEEN_KOS, RARITIES, RARITY_ORDER, SLOTS, SLOT_NAMES, SLOT_SINGULAR, forSale, howToGet, released, tradable } from '../game/cosmetics/catalog.js';
import { Avatar } from './Profile.jsx';
import LookPreview from './LookPreview.jsx';
import { CoinGlyph, Modal, ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';

// Skins (v19): every cosmetic with a search bar and filters. Each card's border is its rarity
// colour; the ones you don't own are blacked out. A card opens its details: how to get it, and
// Equip / Take off for the ones you own. The outfit you wear is shown on the left.

const SHOWN = COSMETICS.filter((c) => released(c)); // v31: future seasons' rewards stay hidden
const USED_SLOTS = SLOTS.filter((s) => SHOWN.some((c) => c.slot === s));
const OWN = ['owned', 'locked'];
const sorted = [...SHOWN].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity) || a.name.localeCompare(b.name));

export function RarityTag({ rarity }) {
  const r = RARITIES[rarity];
  return <span className="sk-rarity" style={{ '--rar': r.color }}>{r.name}</span>;
}

// One cosmetic on its own (a stickman wearing just it, framed on it).
export function CosmeticCard({ c, locked, worn = false, onClick, children }) {
  return (
    <button className={`sk-card ${locked ? 'locked' : ''} ${worn ? 'worn' : ''}`} style={{ '--rar': RARITIES[c.rarity].color }} onClick={onClick}>
      <LookPreview looks={{ [c.slot]: c.key }} focus={c.slot === 'trail' ? 'full' : c.slot} locked={locked} />
      <span className="sk-card-name">{c.name}</span>
      <span className="sk-card-sub">{worn ? 'Equipped' : `${RARITIES[c.rarity].name} ${SLOT_SINGULAR[c.slot].toLowerCase()}`}</span>
      {children}
    </button>
  );
}

// blackout: draw an unowned cosmetic as a silhouette (the skins screen; the shop shows it in full).
export function CosmeticDetail({ c, onClose, onShop, action, blackout = true }) {
  const a = useAccount();
  const owned = a.cosmetics.has(c.key);
  const worn = a.looks[c.slot] === c.key;
  const canEquip = owned && (a.status === 'signed-in' || a.status === 'playtest');
  const have = countOf(a, c.key);
  return (
    <Modal onClose={onClose} className="sk-detail" label={c.name}>
      <div className="sk-detail-head" style={{ '--rar': RARITIES[c.rarity].color }}>
        <div className="sk-detail-art"><LookPreview looks={owned ? { ...a.looks, [c.slot]: c.key } : { [c.slot]: c.key }} focus={c.slot === 'trail' ? 'full' : c.slot} locked={blackout && !owned} animate /></div>
        <div className="sk-detail-title">
          <span className="sl-kicker">{SLOT_SINGULAR[c.slot]}{owned ? (have > 1 ? ` · you have ${have}` : '') : ' · locked'}</span>
          <h2>{c.name}</h2>
          <RarityTag rarity={c.rarity} />
          {c.desc && <p>{c.desc}</p>}
        </div>
        <button className="sl-x" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <div className="sk-how">
        <span className="sl-label">{owned ? 'Obtained' : 'How to get it'}</span>
        <p>{howToGet(c)}</p>
        {c.source === 'halloweenKos' && !owned && a.status === 'signed-in' && (
          <div className="shop-progress">
            <div className="shop-bar"><i style={{ width: `${Math.min(100, (a.halloweenKos / HALLOWEEN_KOS) * 100)}%` }} /></div>
            <span>{a.halloweenKos.toLocaleString('en-US')} / {HALLOWEEN_KOS.toLocaleString('en-US')} K.O.s this October</span>
          </div>
        )}
      </div>
      {tradable(c) && owned && a.status === 'signed-in' && !a.offline && <GiftBox c={c} />}
      <div className="shop-actions">
        {action}
        {!action && canEquip && (
          <button className={`sl-btn ${worn ? '' : 'primary'}`} onClick={() => equip(c.slot, worn ? null : c.key)}>{worn ? 'Take off' : 'Equip'}</button>
        )}
        {!action && !owned && forSale(c) && onShop && <button className="sl-btn primary" onClick={onShop}>Go to the shop</button>}
      </div>
      {!action && owned && sellable(c.key) && a.status === 'signed-in' && !a.offline && <SellBack c={c} have={have} worn={worn} />}
    </Modal>
  );
}

// v35.5: sell one copy back to the game for half its price (confirm when it's the last one).
function SellBack({ c, have, worn }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const go = async () => {
    setBusy(true); setSure(false); setMsg(null);
    try { const r = await sellBack(c.key); setMsg({ ok: true, text: `Sold for ${r.coins} coins.` }); } catch (e) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  };
  return (
    <div className="gift-box sell-box">
      {sure ? (
        <>
          <span className="sl-note warn">That’s your only {c.name}{worn ? ' and you’re wearing it' : ''}. Sell it?</span>
          <button className="sl-btn small danger" disabled={busy} onClick={go}>Sell it</button>
          <button className="sl-btn small" onClick={() => setSure(false)}>No</button>
        </>
      ) : (
        <button className="sl-btn small" disabled={busy} onClick={() => (have > 1 ? go() : setSure(true))}>
          Sell {have > 1 ? 'a duplicate' : 'it'} back · <CoinGlyph size={13} />{sellValue(c.key)}
        </button>
      )}
      <span className="sl-note">Or set your own price in the Market.</span>
      {msg && <p className={`sl-note ${msg.ok ? 'fr-ok' : 'warn'}`}>{msg.text}</p>}
    </div>
  );
}

// v31: buy this cosmetic for a friend (shop items only).
// v35.4: give one of your cosmetics to a friend. It's free, and it leaves your collection.
function GiftBox({ c }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(null); // friend being confirmed
  const show = async () => {
    setOpen(true); setMsg(null);
    try { setData(await giftCheck(c.key)); } catch (e) { setMsg({ ok: false, text: e.message }); }
  };
  const gift = async (name) => {
    setBusy(true); setMsg(null); setSure(null);
    try { await sendGift(name, c.key); setMsg({ ok: true, text: `Gave ${c.name} to ${name}! 🎁` }); setData(null); } catch (e) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  };
  if (!open) return <div className="gift-box"><button className="sl-btn small" onClick={show}>🎁 Gift to a friend</button></div>;
  return (
    <div className="gift-box open">
      <span className="sl-label">Give {c.name} to a friend</span>
      <p className="sl-note">It’s free, but it leaves your collection.</p>
      {data && !data.friends.length && <p className="sl-note">Add friends first (main menu → Friends).</p>}
      {data?.friends.length > 0 && (
        <ul className="gift-friends">
          {data.friends.map((f) => (
            <li key={f.name}>
              <Avatar avatar={f.avatar} size={28} /><b>{f.name}</b>
              {sure === f.name
                ? <><button className="sl-btn small danger" disabled={busy} onClick={() => gift(f.name)}>Give it away?</button><button className="sl-btn small" onClick={() => setSure(null)}>No</button></>
                : <button className="sl-btn small primary" disabled={busy || f.owns} onClick={() => setSure(f.name)}>{f.owns ? 'Has it' : 'Give'}</button>}
            </li>
          ))}
        </ul>
      )}
      {msg && <p className={`sl-note ${msg.ok ? 'fr-ok' : 'warn'}`}>{msg.text}</p>}
      <button className="sl-textbtn" onClick={() => setOpen(false)}>Close</button>
    </div>
  );
}

export default function Skins({ onBack, onShop }) {
  const a = useAccount();
  const [query, setQuery] = useState('');
  const [slots, setSlots] = useState([]);
  const [rarities, setRarities] = useState([]);
  const [own, setOwn] = useState([]);
  const [open, setOpen] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const q = query.trim().toLowerCase();
  const match = (c, s = slots, r = rarities, o = own) => (!s.length || s.includes(c.slot))
    && (!r.length || r.includes(c.rarity))
    && (!o.length || o.includes(a.cosmetics.has(c.key) ? 'owned' : 'locked'))
    && (!q || q.split(/\s+/).every((w) => `${c.name} ${c.rarity} ${SLOT_NAMES[c.slot]} ${c.slot}`.toLowerCase().includes(w)));
  const list = useMemo(() => sorted.filter((c) => match(c)), [q, slots, rarities, own, a.cosmetics]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (arr, set, v) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const chip = (label, on, onClick, n, tint) => (
    <button key={label} className={`sl-chip ${on ? 'on' : ''} ${n === 0 && !on ? 'empty' : ''}`} style={{ '--tint': tint }} onClick={onClick} aria-pressed={on}>
      <span>{label}</span><i>{n}</i>
    </button>
  );
  const group = (title, children) => <div className="sl-fgroup"><span className="sl-label">{title}</span><div className="sl-fchips">{children}</div></div>;
  const nFilters = slots.length + rarities.length + own.length;
  const clear = () => { setQuery(''); setSlots([]); setRarities([]); setOwn([]); };
  const ownedCount = SHOWN.filter((c) => a.cosmetics.has(c.key)).length;
  const signedIn = a.status === 'signed-in' || a.status === 'playtest';

  return (
    <div className="screen sl-screen skins-screen">
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Wardrobe" title="Skins"
        right={<span className="sl-count"><b>{ownedCount}</b>/{SHOWN.length} owned</span>} />
      <div className="sk-layout">
        <aside className="sk-side">
          <div className="sl-panel sk-outfit">
            <span className="sl-label">Your look</span>
            <LookPreview looks={a.looks} animate className="sk-outfit-art" />
            <div className="sk-worn">
              {USED_SLOTS.map((s) => {
                const c = COSMETICS.find((x) => x.key === a.looks[s]);
                return (
                  <div key={s} className="sk-worn-row" style={c ? { '--rar': RARITIES[c.rarity].color } : undefined}>
                    <span>{SLOT_SINGULAR[s]}</span>
                    {c ? <button className="sl-textbtn" onClick={() => setOpen(c.key)}>{c.name}</button> : <em>none</em>}
                  </div>
                );
              })}
            </div>
            {!signedIn && <p className="sl-note">Sign in to collect skins. Cosmetics do not affect gameplay.</p>}
          </div>
          <div className={`sl-filters sk-filters ${filtersOpen ? 'open' : ''}`}>
            <div className="sl-search-row">
              <label className="sl-search">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M15 15 L21 21" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search skins" aria-label="Search skins" />
                {query && <button onClick={() => setQuery('')} aria-label="Clear search">✕</button>}
              </label>
              <button className="sl-btn small sl-filters-toggle" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen}>
                Filters{nFilters ? ` · ${nFilters}` : ''}
              </button>
            </div>
            <div className="sl-filter-body">
              {group('Unlocked', OWN.map((o) => chip(o, own.includes(o), () => toggle(own, setOwn, o), sorted.filter((c) => match(c, slots, rarities, [o])).length, o === 'owned' ? '#7dff6a' : '#a99fd6')))}
              {group('Type', USED_SLOTS.map((s) => chip(SLOT_NAMES[s], slots.includes(s), () => toggle(slots, setSlots, s), sorted.filter((c) => match(c, [s])).length, '#38f2ff')))}
              {group('Rarity', RARITY_ORDER.map((r) => chip(RARITIES[r].name, rarities.includes(r), () => toggle(rarities, setRarities, r), sorted.filter((c) => match(c, slots, [r])).length, RARITIES[r].color)))}
              <div className="sl-filter-foot">
                <span>{list.length} skin{list.length === 1 ? '' : 's'}</span>
                {(q || nFilters > 0) && <button className="sl-textbtn" onClick={clear}>Clear all</button>}
              </div>
            </div>
          </div>
        </aside>
        <main className="sk-grid">
          {list.map((c) => (
            <CosmeticCard key={c.key} c={c} locked={!a.cosmetics.has(c.key)} worn={a.looks[c.slot] === c.key} onClick={() => setOpen(c.key)}>
              {countOf(a, c.key) > 1 && <span className="mk-count">×{countOf(a, c.key)}</span>}
            </CosmeticCard>
          ))}
          {!list.length && (
            <div className="sl-empty"><p>No skin matches.</p><button className="sl-textbtn" onClick={clear}>Clear filters</button></div>
          )}
        </main>
      </div>
      {open && <CosmeticDetail c={COSMETICS.find((x) => x.key === open)} onClose={() => setOpen(null)} onShop={onShop} />}
    </div>
  );
}
