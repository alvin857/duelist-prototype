import { useState } from 'react';
import { countOf, equip, giftCheck, sellBack, sendGift, useAccount } from '../account/account.js';
import { sellValue, sellable } from '../game/market.js';
import { HALLOWEEN_KOS, RARITIES, SLOT_SINGULAR, forSale, howToGet, tradable } from '../game/cosmetics/catalog.js';
import { Avatar } from './Profile.jsx';
import LookPreview from './LookPreview.jsx';
import { CoinGlyph, Modal } from './sleek.jsx';

// Pieces shared by the wardrobe (Wardrobe.jsx), the shop and the market: a cosmetic's card, its rarity
// tag, and its details (how to get it, equip, gift, sell back).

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
