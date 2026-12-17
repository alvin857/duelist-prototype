import { useEffect, useRef, useState } from 'react';
import { Chevron } from './sleek.jsx';
import './lockers.css';

// The bar above a wall of lockers or a wardrobe (v37): search, a count and a Filters button, which
// slides a drawer of filter chips (children) open and shut. n: how many filters are on.
export default function FilterBar({ what, query, setQuery, count, n, active, clear, children }) {
  const [open, setOpen] = useState(false); // shut until asked for
  return (
    <div className="wb-bar">
      <div className="wb-search-row">
        <label className="sl-search">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M15 15 L21 21" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${what}`} aria-label={`Search ${what}`} />
          {query && <button onClick={() => setQuery('')} aria-label="Clear search">✕</button>}
        </label>
        <span className="wb-count" role="status">{count}</span>
        <button className={`wb-toggle ${open ? 'open' : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="wb-drawer">
          Filters{n ? <i>{n}</i> : null}<Chevron size={18} />
        </button>
      </div>
      <div className={`wb-drawer ${open ? 'open' : ''}`} id="wb-drawer" inert={open ? undefined : ''}>
        <div className="wb-drawer-clip">
          <div className="wb-drawer-body">
            {children}
            {active && <button className="sl-btn small" onClick={clear}>Clear all</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

export const FilterChip = ({ label, on, onClick, n, tint }) => (
  <button className={`sl-chip ${on ? 'on' : ''} ${n === 0 && !on ? 'empty' : ''}`} style={{ '--tint': tint }} onClick={onClick} aria-pressed={on}>
    <span>{label}</span><i>{n}</i>
  </button>
);
export const FilterGroup = ({ title, children }) => <div className="sl-fgroup"><span className="sl-label">{title}</span><div className="sl-fchips">{children}</div></div>;

// How many blank cells fill up the last row of a wall of `count`, so it has no holes in it.
export function useBlanks(count) {
  const ref = useRef(null);
  const [cols, setCols] = useState(1);
  useEffect(() => {
    const el = ref.current;
    const measure = () => setCols(getComputedStyle(el).gridTemplateColumns.split(' ').length);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, count ? (cols - (count % cols)) % cols : 0];
}
