import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORY_COLORS, SETS as SET_INFO, WEAPONS, WEAPON_KEYS, setsOf } from '../game/weapons/index.js';
import { TAG_COLORS } from './AbilityBanner.jsx';
import { LockGlyph } from './sleek.jsx';
import { RandomPreview, WeaponPreview } from './Previews.jsx';

// Every weapon in one grid with a search bar and filters at the side (no category tabs): each
// card carries its type ribbon, and the original weapons a "Classic" tag. Shared by the Weapons screen and the weapon picker.
// v35: cleaner cards: name, type and (for a named set) its badge; no ability dots.
//   Set and type filters match any selected value; role filters match weapons whose specials have all the
//   selected roles. Each filter shows how many weapons it would leave.
// onSelect(key): card pressed. current / randomOn: highlight. onRandom: show a "Random" card.
// owned (Set): the account's weapons; the others show a lock, and with lockPick they can't be picked
// (pressing one calls onLocked instead).

const TYPES = ['melee', 'ranged'];
const SETS = Object.keys(SET_INFO); // classic, new, and named sets (v23: bloodlust); a named set's weapons are also new
const ROLES = ['Damage', 'Mobility', 'Defense', 'Control', 'Burst', 'Knockback', 'Zoning'];

const INDEX = WEAPON_KEYS.map((key) => {
  const w = WEAPONS[key];
  const specials = w.kit?.specials ?? [];
  const tags = [...new Set(specials.flatMap((s) => s.tags ?? []))];
  const sets = setsOf(w);
  const text = [w.name, w.category, ...sets, w.summary, w.kit?.primary?.name, ...specials.map((s) => s.name), ...tags].join(' ').toLowerCase();
  return { key, name: w.name, type: w.category, sets, named: w.set !== 'classic' && w.set !== 'new' ? w.set : null, classic: !!w.classic, tags, text };
}).sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type) || a.name.localeCompare(b.name));
const tagCount = new Map();
for (const e of INDEX) for (const t of e.tags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
const MORE = [...tagCount.keys()].filter((t) => !ROLES.includes(t)).sort((a, b) => tagCount.get(b) - tagCount.get(a));

const OWN = ['owned', 'locked'];

function matches(e, q, types, roles, sets, own = [], owned = null) {
  if (owned && own.length && !own.includes(owned.has(e.key) ? 'owned' : 'locked')) return false;
  if (sets.length && !sets.some((st) => e.sets.includes(st))) return false;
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
    gridRef.current?.querySelector('.sl-wcard.current')?.scrollIntoView({ block: 'center' });
  }, []);

  const chip = (label, on, onClick, n, tint) => (
    <button key={label} className={`sl-chip ${on ? 'on' : ''} ${n === 0 && !on ? 'empty' : ''}`} style={{ '--tint': tint }} onClick={onClick} aria-pressed={on}>
      <span>{label}</span>
      <i>{n}</i>
    </button>
  );
  const group = (title, children) => (
    <div className="sl-fgroup">
      <span className="sl-label">{title}</span>
      <div className="sl-fchips">{children}</div>
    </div>
  );

  return (
    <div className="sl-browser" style={{ '--sticky': `${stickyTop}px` }}>
      <aside className={`sl-filters ${open ? 'open' : ''}`}>
        <div className="sl-search-row">
          <label className="sl-search">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M15 15 L21 21" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search weapons" aria-label="Search weapons" />
            {query && <button onClick={() => setQuery('')} aria-label="Clear search">✕</button>}
          </label>
          <button className="sl-btn small sl-filters-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            Filters{nFilters ? ` · ${nFilters}` : ''}
          </button>
        </div>
        <div className="sl-filter-body">
          {owned && group('Unlocked', OWN.map((o) => chip(o, own.includes(o), () => toggle(own, setOwn, o), ownCount(o), o === 'owned' ? '#7dff6a' : '#a99fd6')))}
          {group('Type', TYPES.map((t) => chip(t, types.includes(t), () => toggle(types, setTypes, t), typeCount(t), CATEGORY_COLORS[t])))}
          {group('Set', SETS.map((st) => chip(SET_INFO[st].name.toLowerCase(), sets.includes(st), () => toggle(sets, setSets, st), setCount(st), SET_INFO[st].color)))}
          {group('Role', (
            <>
              {ROLES.map((r) => chip(r, roles.includes(r), () => toggle(roles, setRoles, r), roleCount(r), TAG_COLORS[r]))}
              {(more || MORE.some((r) => roles.includes(r))) && MORE.map((r) => chip(r, roles.includes(r), () => toggle(roles, setRoles, r), roleCount(r), TAG_COLORS[r]))}
              <button className="sl-textbtn" onClick={() => setMore((m) => !m)}>{more ? 'Fewer roles' : `More roles (${MORE.length})`}</button>
            </>
          ))}
          <div className="sl-filter-foot">
            <span>{list.length} weapon{list.length === 1 ? '' : 's'}</span>
            {active && <button className="sl-textbtn" onClick={clear}>Clear all</button>}
          </div>
        </div>
      </aside>
      <div className="sl-wgrid" ref={gridRef}>
        {onRandom && !active && (
          <button className={`sl-wcard random ${randomOn ? 'current' : ''}`} onClick={onRandom}>
            <div className="sl-wcard-art"><RandomPreview /></div>
            <div className="sl-wcard-text"><b>Random</b><small>every round</small></div>
          </button>
        )}
        {list.map(({ key, type, named }, i) => {
          const locked = owned && !owned.has(key);
          return (
            <button key={key} className={`sl-wcard ${key === current && !randomOn ? 'current' : ''} ${locked ? 'locked' : ''}`}
              onClick={() => (locked && lockPick ? onLocked?.(key) : onSelect(key))} aria-disabled={locked && lockPick ? true : undefined}>
              {locked && <span className="sl-wcard-lock" title="Unlock it in the shop"><LockGlyph /></span>}
              <div className="sl-wcard-art" style={{ '--bob': `${-((i * 0.73) % 3.2).toFixed(2)}s` }}><WeaponPreview weaponKey={key} color={color} hoverAnim={false} /></div>
              <div className="sl-wcard-text">
                <b>{WEAPONS[key].name}</b>
                <span className="sl-wcard-meta" style={{ '--cat': CATEGORY_COLORS[type] }}>
                  <i />{type}
                  {named && <span className="sl-wset" style={{ '--set': SET_INFO[named].color }}>{SET_INFO[named].name}</span>}
                </span>
              </div>
            </button>
          );
        })}
        {!list.length && (
          <div className="sl-empty">
            <p>No weapon matches.</p>
            <button className="sl-textbtn" onClick={clear}>Clear filters</button>
          </div>
        )}
      </div>
    </div>
  );
}
