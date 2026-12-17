import { useEffect, useMemo, useState } from 'react';
import { CATEGORY_COLORS, SETS as SET_INFO, WEAPONS, WEAPON_KEYS, setsOf } from '../game/weapons/index.js';
import { TAG_COLORS } from './AbilityBanner.jsx';
import FilterBar, { FilterChip, FilterGroup, useBlanks } from './FilterBar.jsx';
import { LockGlyph } from './sleek.jsx';
import { RandomPreview, WeaponPreview } from './Previews.jsx';

// Every weapon as a wall of lockers (v37): yours stand open with the light on, locked ones sit behind a
// grille door that swings open when you point at or pick them. Above it a search bar and a Filters
// button that slides a drawer open. Shared by the Weapons screen, the weapon picker and the shop.
//   Set and type filters match any selected value; role filters match weapons whose specials have all the
//   selected roles. Each filter shows how many weapons it would leave.
// onSelect(key): locker pressed. current / randomOn: highlight. equipped: tagged as such. onRandom: show a "Random" locker.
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

export default function WeaponBrowser({ color, current: current_, equipped = null, randomOn = false, onSelect, onRandom, stickyTop = 0, owned = null, lockPick = false, onLocked }) {
  const [query, setQuery] = useState('');
  const [types, setTypes] = useState([]);
  const [roles, setRoles] = useState([]);
  const [sets, setSets] = useState([]);
  const [own, setOwn] = useState([]);
  const [more, setMore] = useState(false);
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

  // Start with the equipped weapon in view, scrolling only the wall's own panel (not the whole screen).
  const [gridRef, blanks] = useBlanks(list.length + (onRandom && !active ? 1 : 0));
  useEffect(() => {
    const on = gridRef.current?.querySelector('.lk.current');
    const pane = on?.closest('.lr-lockers, .sl-picker');
    if (pane && getComputedStyle(pane).overflowY === 'auto') pane.scrollTop += on.getBoundingClientRect().top - pane.getBoundingClientRect().top - pane.clientHeight / 2;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const chip = (label, on, onClick, n, tint) => <FilterChip key={label} {...{ label, on, onClick, n, tint }} />;
  const group = (title, children) => <FilterGroup title={title}>{children}</FilterGroup>;

  return (
    <div className="wb" style={{ '--sticky': `${stickyTop}px` }}>
      <FilterBar what="weapons" query={query} setQuery={setQuery} n={nFilters} active={active} clear={clear}
        count={active ? `${list.length} of ${INDEX.length}` : owned ? `${owned.size} of ${INDEX.length} unlocked` : `${INDEX.length} weapons`}>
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
      </FilterBar>
      <div className="wb-wall" ref={gridRef}>
        {onRandom && !active && (
          <button className={`lk ${randomOn ? 'current' : ''}`} onClick={onRandom}>
            <span className="lk-in"><RandomPreview /></span>
            <span className="lk-plate"><b>Random</b><small>every round</small></span>
          </button>
        )}
        {list.map(({ key, type, named }) => {
          const locked = owned && !owned.has(key);
          const current = key === current_ && !randomOn;
          return (
            <button key={key} className={`lk ${current ? 'current' : ''} ${locked ? 'locked' : ''}`} style={{ '--cat': CATEGORY_COLORS[type] }} data-key={key}
              onClick={() => (locked && lockPick ? onLocked?.(key) : onSelect(key))} aria-disabled={locked && lockPick ? true : undefined} aria-pressed={current}
              aria-label={`${WEAPONS[key].name}, ${type}${named ? `, ${SET_INFO[named].name}` : ''}${locked ? ', locked' : ''}`}>
              <span className="lk-in"><WeaponPreview weaponKey={key} color={color} hoverAnim={false} />{equipped === key && <em>Equipped</em>}</span>
              {locked && <span className="lk-door" aria-hidden="true"><LockGlyph size={14} /></span>}
              <span className="lk-plate">
                <b>{WEAPONS[key].name}</b>
                <small><i />{named ? <span style={{ color: `color-mix(in srgb, ${SET_INFO[named].color} 55%, #fff)` }}>{SET_INFO[named].name}</span> : type}</small>
              </span>
            </button>
          );
        })}
        {Array.from({ length: blanks }, (_, i) => <span key={`blank${i}`} className="lk blank" aria-hidden="true"><span className="lk-door" /></span>)}
        {!list.length && (
          <div className="sl-empty">
            <p>No weapon matches.</p>
            <button className="sl-btn" onClick={clear}>Clear filters</button>
          </div>
        )}
      </div>
    </div>
  );
}
