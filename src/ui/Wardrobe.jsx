import { useEffect, useMemo, useRef, useState } from 'react';
import { countOf, equip, useAccount } from '../account/account.js';
import { BODY_SLOTS, COSMETIC, COSMETICS, RARITIES, RARITY_ORDER, SLOTS, SLOT_NAMES, SLOT_SINGULAR, forSale, howToGet, released, tradable } from '../game/cosmetics/catalog.js';
import { Fitting } from '../game/fitting.js';
import FilterBar, { FilterChip, FilterGroup, useBlanks } from './FilterBar.jsx';
import LookPreview, { mannequin } from './LookPreview.jsx';
import RoomView from './RoomView.jsx';
import { CosmeticDetail, RarityTag } from './Skins.jsx';
import { DiceGlyph, LockGlyph, ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';
import './wardrobe.css';

// The Skins screen (v37): a fitting room and a wardrobe, edge to edge like the locker room.
//   fitting room  a live room; your stickman wears what you try on (owned or not)
//   outfit        one tab per slot with what's on it, then the piece's details and Equip
//   wardrobe      every cosmetic on a rail; the ones you don't own hang in garment bags
// Trying something on changes nothing on your account until you press Equip.

const SHOWN = COSMETICS.filter((c) => released(c)); // v31: future seasons' rewards stay hidden
const USED = SLOTS.filter((s) => SHOWN.some((c) => c.slot === s));
const OWN = ['owned', 'locked'];
const sorted = [...SHOWN].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity) || a.name.localeCompare(b.name));
const textOf = (c) => `${c.name} ${c.rarity} ${SLOT_NAMES[c.slot]} ${c.slot}`.toLowerCase();
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function Rail({ list, a, fitted, onPick, clear }) {
  const [ref, blanks] = useBlanks(list.length);
  return (
    <div className="wb-wall" ref={ref}>
      {list.map((c) => {
        const locked = !a.cosmetics.has(c.key), on = fitted[c.slot] === c.key, have = countOf(a, c.key);
        const worn = BODY_SLOTS.includes(c.slot) && c.slot !== 'trail';
        return (
          <button key={c.key} data-key={c.key} className={`lk hg ${worn ? 'hung' : ''} ${on ? 'current' : ''} ${locked ? 'locked' : ''}`} style={{ '--rar': `color-mix(in srgb, ${RARITIES[c.rarity].color} 70%, #fff)` }}
            onClick={() => onPick(c)} aria-pressed={on} aria-label={`${c.name}, ${RARITIES[c.rarity].name} ${SLOT_SINGULAR[c.slot].toLowerCase()}${locked ? ', not owned' : ''}`}>
            <span className="lk-in">
              <span className="hg-item"><LookPreview looks={{ [c.slot]: c.key }} focus={c.slot === 'trail' || c.slot === 'pose' ? 'full' : c.slot} bare={worn} /></span>
              {a.looks[c.slot] === c.key && <em>Equipped</em>}
              {have > 1 && <b className="hg-n">×{have}</b>}
            </span>
            {locked && <span className="hg-bag" aria-hidden="true"><i /><i /><LockGlyph size={14} /></span>}
            <span className="lk-plate"><b>{c.name}</b><small><i />{RARITIES[c.rarity].name} {SLOT_SINGULAR[c.slot].toLowerCase()}</small></span>
          </button>
        );
      })}
      {Array.from({ length: blanks }, (_, i) => <span key={`blank${i}`} className="lk hg blank" aria-hidden="true"><span className="lk-in" /></span>)}
      {!list.length && <div className="sl-empty"><p>No skin matches.</p><button className="sl-btn" onClick={clear}>Clear filters</button></div>}
    </div>
  );
}

export default function Wardrobe({ onBack, onShop }) {
  const a = useAccount();
  const [tried, setTried] = useState({}); // slot -> key, or null for taken off; on top of what you wear
  const [slot, setSlot] = useState(USED[0]); // the tab being looked at
  const [detail, setDetail] = useState(null);
  const [query, setQuery] = useState('');
  const [slots, setSlots] = useState([]);
  const [rarities, setRarities] = useState([]);
  const [own, setOwn] = useState([]);
  const api = useRef(null);
  const root = useRef(null);

  const fitted = useMemo(() => Object.fromEntries(Object.entries({ ...a.looks, ...tried }).filter(([, k]) => k)), [a.looks, tried]);
  useEffect(() => { api.current?.wear(fitted); }, [fitted]);
  const c = COSMETIC[fitted[slot]];
  const owned = !!c && a.cosmetics.has(c.key);
  const canEquip = a.status === 'signed-in' || a.status === 'playtest';
  const pending = USED.filter((s) => s in tried && (tried[s] ?? null) !== (a.looks[s] ?? null));
  const ready = pending.filter((s) => !tried[s] || a.cosmetics.has(tried[s])); // the ones that can be equipped
  const changed = pending.includes(slot);

  const wear = (looks, s) => { api.current?.wear(looks); api.current?.showOff(s); };
  const tryOn = (x) => {
    setTried((t) => ({ ...t, [x.slot]: x.key }));
    setSlot(x.slot);
    wear({ ...fitted, [x.slot]: x.key }, x.slot);
    root.current.scrollTo({ top: 0, behavior: 'smooth' }); // upright phones: back up to the room
  };
  const openTab = (s) => {
    setSlot(s);
    setSlots(slot === s && slots.length === 1 && slots[0] === s ? [] : [s]); // pressed again: the whole wardrobe
    if (fitted[s]) api.current?.showOff(s);
  };
  const drop = (s) => setTried(({ [s]: _, ...t }) => t); // back to what you wear there
  const save = async (list) => {
    for (const s of list) await equip(s, tried[s] ?? null); // (one at a time: each answer carries the whole outfit)
    setTried((t) => Object.fromEntries(Object.entries(t).filter(([s]) => !list.includes(s))));
  };
  const surprise = () => setTried(Object.fromEntries(USED.map((s) => [s, Math.random() < 0.2 ? null : pick(SHOWN.filter((x) => x.slot === s)).key])));

  const q = query.trim().toLowerCase();
  const match = (x, s = slots, r = rarities, o = own) => (!s.length || s.includes(x.slot))
    && (!r.length || r.includes(x.rarity))
    && (!o.length || o.includes(a.cosmetics.has(x.key) ? 'owned' : 'locked'))
    && (!q || q.split(/\s+/).every((w) => textOf(x).includes(w)));
  const list = useMemo(() => sorted.filter((x) => match(x)), [q, slots, rarities, own, a.cosmetics]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = (...f) => sorted.filter((x) => match(x, ...f)).length;
  const toggle = (arr, set, v) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const n = slots.length + rarities.length + own.length;
  const clear = () => { setQuery(''); setSlots([]); setRarities([]); setOwn([]); };
  const ownedCount = SHOWN.filter((x) => a.cosmetics.has(x.key)).length;

  return (
    <div className="screen sl-screen lr wr" ref={root}>
      <StageMount />
      <section className="lr-range" aria-label="Fitting room">
        <RoomView api={api} make={() => new Fitting({ looks: fitted, poser: mannequin })} opts={{ tags: 'emotes', plates: true }} onTap={(room) => room.showOff(slot)}
          label="Fitting room. Walk and jump with your game keys." />
        <ScreenHeader onBack={onBack} kicker="Fitting room" title="Skins"
          right={(
            <div className="lr-tools">
              <button className="sl-btn" onClick={surprise}><DiceGlyph size={16} /> Surprise me</button>
              <button className="sl-btn" disabled={!pending.length} onClick={() => setTried({})}>My outfit</button>
            </div>
          )} />
        <div className="lr-over">
          <div className="lr-name" key={c?.key ?? slot}>
            <span>{SLOT_SINGULAR[slot]}{c && changed && <em> · trying on</em>}</span>
            <h2>{c?.name ?? 'Nothing on'}</h2>
          </div>
          <dl className="lr-stats">
            <div><dt>Wearing</dt><dd>{USED.filter((s) => fitted[s]).length}<small>/{USED.length}</small></dd></div>
            <div><dt>Owned</dt><dd>{ownedCount}<small>/{SHOWN.length}</small></dd></div>
          </dl>
        </div>
      </section>

      <section className="lr-bench" aria-label="Your outfit">
        <div className="lr-moves">
          {USED.map((s) => {
            const x = COSMETIC[fitted[s]];
            return (
              <button key={s} className={`lr-move ${slot === s ? 'on' : ''}`} style={{ '--tint': x ? `color-mix(in srgb, ${RARITIES[x.rarity].color} 70%, #fff)` : 'rgba(140, 200, 255, 0.35)' }} onClick={() => openTab(s)} aria-pressed={slot === s}>
                <small>{s === 'pose' ? 'Pose' : SLOT_SINGULAR[s]}</small><b>{x?.name ?? '–'}</b>
                {pending.includes(s) && <u className="wr-new" aria-label="trying on" />}
              </button>
            );
          })}
        </div>
        <div className="lr-info">
          <div className="lr-text">
            {c ? (
              <>
                <div className="wr-tags"><RarityTag rarity={c.rarity} />{c.desc && <p>{c.desc}</p>}</div>
                <p><small>{owned ? 'It’s in your collection.' : howToGet(c)}</small></p>
              </>
            ) : <p>Pick a {SLOT_SINGULAR[slot].toLowerCase()} from the wardrobe to try it on.</p>}
          </div>
          <div className="lr-act">
            {!canEquip ? <p className="sl-note">Sign in to collect skins and wear them in a match.</p>
              : ready.length > 1 ? <button className="sl-ready" onClick={() => save(ready)}><span>Equip all {ready.length}</span></button>
                : c && !owned ? (forSale(c) ? <button className="sl-btn primary" onClick={onShop}>Go to the shop</button> : <button className="sl-btn" onClick={() => setDetail(c)}>How to get it</button>)
                  : changed ? <button className="sl-ready" onClick={() => save([slot])}><span>{c ? 'Equip' : 'Take off'}</span></button>
                    : c ? <button className="sl-ready done" disabled><span>Equipped</span></button> : null}
            <div className="wr-links">
              {changed && <button className="sl-textbtn" onClick={() => drop(slot)}>Put it back</button>}
              {c && !changed && <button className="sl-textbtn" onClick={() => setTried((t) => ({ ...t, [slot]: null }))}>Take off</button>}
              {owned && canEquip && tradable(c) && <button className="sl-textbtn" onClick={() => setDetail(c)}>Gift or sell</button>}
            </div>
          </div>
        </div>
      </section>

      <section className="lr-lockers" aria-label="Wardrobe">
        <div className="wb">
          <FilterBar what="skins" query={query} setQuery={setQuery} n={n} active={!!(q || n)} clear={clear} count={q || n ? `${list.length} of ${SHOWN.length}` : `${ownedCount} of ${SHOWN.length} owned`}>
            <FilterGroup title="Unlocked">{OWN.map((o) => <FilterChip key={o} label={o} on={own.includes(o)} onClick={() => toggle(own, setOwn, o)} n={left(slots, rarities, [o])} tint={o === 'owned' ? '#7dff6a' : '#a99fd6'} />)}</FilterGroup>
            <FilterGroup title="Type">{USED.map((s) => <FilterChip key={s} label={SLOT_NAMES[s]} on={slots.includes(s)} onClick={() => toggle(slots, setSlots, s)} n={left([s])} tint="#38f2ff" />)}</FilterGroup>
            <FilterGroup title="Rarity">{RARITY_ORDER.map((r) => <FilterChip key={r} label={RARITIES[r].name} on={rarities.includes(r)} onClick={() => toggle(rarities, setRarities, r)} n={left(slots, [r])} tint={RARITIES[r].color} />)}</FilterGroup>
          </FilterBar>
          <Rail list={list} a={a} fitted={fitted} onPick={tryOn} clear={clear} />
        </div>
      </section>
      {detail && <CosmeticDetail c={detail} onClose={() => setDetail(null)} onShop={onShop} blackout={false} />}
    </div>
  );
}
