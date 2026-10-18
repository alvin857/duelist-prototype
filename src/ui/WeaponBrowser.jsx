import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORY_COLORS, WEAPONS, WEAPON_KEYS } from '../game/weapons/index.js';
import { TAG_COLORS } from './AbilityBanner.jsx';
import { LockIcon } from './icons.jsx';
import { RandomPreview, WeaponPreview } from './Previews.jsx';

// Every weapon in one grid with a search bar and filters at the side (no category tabs): each
// card carries its type ribbon, and the original weapons a "Classic" tag. Shared by the Weapons screen and the weapon picker.
//   Set and type filters match any selected value; role filters match weapons whose specials have all the
//   selected roles. Each filter shows how many weapons it would leave.
// onSelect(key): card pressed. current / randomOn: highlight. onRandom: show a "Random" card.
// owned (Set): the account's weapons; the others show a lock, and with lockPick they can't be picked
// (pressing one calls onLocked instead).

const TYPES = ['melee', 'ranged'];
const SETS = ['classic', 'new'];
const ROLES = ['Damage', 'Mobility', 'Defense', 'Control', 'Burst', 'Knockback', 'Zoning'];

const INDEX = WEAPON_KEYS.map((key) => {
  const w = WEAPONS[key];
  const specials = w.kit?.specials ?? [];
  const tags = [...new Set(specials.flatMap((s) => s.tags ?? []))];
  const text = [w.name, w.category, w.classic ? 'classic' : 'new', w.summary, w.kit?.primary?.name, ...specials.map((s) => s.name), ...tags].join(' ').toLowerCase();
  return { key, name: w.name, type: w.category, set: w.classic ? 'classic' : 'new', classic: !!w.classic, tags, text };
}).sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type) || a.name.localeCompare(b.name));
const tagCount = new Map();
for (const e of INDEX) for (const t of e.tags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
const MORE = [...tagCount.keys()].filter((t) => !ROLES.includes(t)).sort((a, b) => tagCount.get(b) - tagCount.get(a));

const OWN = ['owned', 'locked'];

function matches(e, q, types, roles, sets, own = [], owned = null) {
  if (owned && own.length && !own.includes(owned.has(e.key) ? 'owned' : 'locked')) return false;
  if (sets.length && !sets.includes(e.set)) return false;
  if (types.length && !types.includes(e.type)) return false;
  for (const r of roles) if (!e.tags.includes(r)) return false;
  if (q && !q.split(/\s+/).every((word) => e.text.includes(word))) return false;
  return true;
}

export default function WeaponBrowser({ color, current, randomOn = false, onSelect, onRandom, stickyTop = 0, owned = null, lockPick = false, onLocked }) {
  const [query, setQuery] = useState('');
  const [types, setTypes] = useState([]);
  const [roles, setRoles] = useState([]);
  const [sets, setSets] = useState([]);
  const [own, setOwn] = useState([]);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState(false); // small screens: filters folded under the search bar
  const q = query.trim().toLowerCase();
  const list = useMemo(() => INDEX.filter((e) => matches(e, q, types, roles, sets, own, owned)), [q, types, roles, sets, own, owned]);
  const toggle = (arr, set, v) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const typeCount = (t) => INDEX.filter((e) => matches(e, q, [t], roles, sets, own, owned)).length;
  const setCount = (st) => INDEX.filter((e) => matches(e, q, types, roles, [st], own, owned)).length;
  const ownCount = (o) => INDEX.filter((e) => matches(e, q, types, roles, sets, [o], owned)).length;
  const roleCount = (r) => (roles.includes(r) ? list.length : INDEX.filter((e) => matches(e, q, types, [...roles, r], sets, own, owned)).length);
  const nFilters = types.length + roles.length + sets.length + own.length;
  const active = !!(q || nFilters);
  const clear = () => { setQuery(''); setTypes([]); setRoles([]); setSets([]); setOwn([]); };

  // Bring the equipped weapon into view when the picker opens.
  const gridRef = useRef(null);
  useEffect(() => {
    gridRef.current?.querySelector('.catalog-card.current')?.scrollIntoView({ block: 'center' });
  }, []);

  const chip = (label, on, onClick, n, tint) => (
    <button key={label} className={`filter-chip ${on ? 'on' : ''} ${n === 0 && !on ? 'empty' : ''}`} style={{ '--tint': tint }} onClick={onClick} aria-pressed={on}>
      <span className="filter-label">{label}</span>
      <span className="filter-count">{n}</span>
    </button>
  );

  return (
    <div className="browser" style={{ '--sticky': `${stickyTop}px` }}>
      <aside className={`browser-side ${open ? 'open' : ''}`}>
        <div className="search-row">
          <label className="search">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M15 15 L21 21" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" /></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search weapons" aria-label="Search weapons" />
            {query && <button className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">✕</button>}
          </label>
          <button className="filters-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            filters{nFilters ? ` · ${nFilters}` : ''}
          </button>
        </div>
        <div className="filters">
          {owned && (
            <div className="filter-group">
              <h4>Unlocked</h4>
              {OWN.map((o) => chip(o, own.includes(o), () => toggle(own, setOwn, o), ownCount(o), o === 'owned' ? '#7dff6a' : '#8a93a6'))}
            </div>
          )}
          <div className="filter-group">
            <h4>Type</h4>
            {TYPES.map((t) => chip(t, types.includes(t), () => toggle(types, setTypes, t), typeCount(t), CATEGORY_COLORS[t]))}
          </div>
          <div className="filter-group">
            <h4>Set</h4>
            {SETS.map((st) => chip(st, sets.includes(st), () => toggle(sets, setSets, st), setCount(st), st === 'classic' ? '#ffd34d' : '#38f2ff'))}
          </div>
          <div className="filter-group">
            <h4>Role</h4>
            {ROLES.map((r) => chip(r, roles.includes(r), () => toggle(roles, setRoles, r), roleCount(r), TAG_COLORS[r]))}
            {(more || MORE.some((r) => roles.includes(r))) && MORE.map((r) => chip(r, roles.includes(r), () => toggle(roles, setRoles, r), roleCount(r), TAG_COLORS[r]))}
            <button className="link-btn more-btn" onClick={() => setMore((m) => !m)}>{more ? 'fewer roles' : `more roles (${MORE.length})`}</button>
          </div>
          <div className="filter-foot">
            <span>{list.length} weapon{list.length === 1 ? '' : 's'}</span>
            {active && <button className="link-btn" onClick={clear}>clear all</button>}
          </div>
        </div>
      </aside>
      <div className="catalog-grid browser-grid" ref={gridRef}>
        {onRandom && !active && (
          <button className={`catalog-card random-card ${randomOn ? 'current' : ''}`} onClick={onRandom}>
            <div className="catalog-art"><RandomPreview /></div>
            <div className="catalog-name">Random</div>
            <div className="catalog-dots"><span style={{ background: '#ffffff' }} /></div>
          </button>
        )}
        {list.map(({ key, type, classic }) => {
          const locked = owned && !owned.has(key);
          return (
          <button key={key} className={`catalog-card ${key === current && !randomOn ? 'current' : ''} ${locked ? 'locked' : ''}`} style={{ '--cat': CATEGORY_COLORS[type] }}
            onClick={() => (locked && lockPick ? onLocked?.(key) : onSelect(key))} aria-disabled={locked && lockPick ? true : undefined}>
            <span className="type-ribbon">{type}</span>
            {locked && <span className="lock-badge" title="Unlock it from a weapons box"><LockIcon size={18} /></span>}
            {classic && <span className="classic-tag">classic</span>}
            <div className="catalog-art"><WeaponPreview weaponKey={key} color={color} /></div>
            <div className="catalog-name">{WEAPONS[key].name}</div>
            <div className="catalog-dots">{WEAPONS[key].kit.specials.map((a) => <span key={a.id} style={{ background: a.color }} />)}</div>
          </button>
          );
        })}
        {!list.length && (
          <div className="browser-empty">
            <p>No weapon matches.</p>
            <button className="link-btn" onClick={clear}>clear filters</button>
          </div>
        )}
      </div>
    </div>
  );
}
