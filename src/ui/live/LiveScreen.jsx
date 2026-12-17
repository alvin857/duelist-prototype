import { useEffect, useMemo, useRef, useState } from 'react';
import GameCanvas from '../../GameCanvas.jsx';
import { DEFAULT_SETTINGS } from '../../game/constants.js';
import { ARENAS, ARENA_KEYS } from '../../game/arenas.js';
import StageMount from '../stage/StageMount.jsx';
import { ArenaBackdrop } from '../Previews.jsx';
import { Chevron, DiceGlyph, ScreenHeader } from '../sleek.jsx';
import './live.css';

// The live setup screens (v37, experimental; Settings → Video → "Live preview setup screens"): a
// match preview fills the whole top of the screen, edge to edge, with the title, arena and fighters
// written over it. The options sit in a panel below. Used by match setup, the online menu and the lobby.
//   view: what sits over the preview   children: the options (Group columns)   extra: popups
export const other = (list, cur) => { const l = list.filter((k) => k !== cur); return l[Math.floor(Math.random() * l.length)] ?? cur; };
export const cycle = (list, cur, d) => list[(Math.max(0, list.indexOf(cur)) + d + list.length) % list.length];

export function LiveScreen({ className = '', style, demo, header, headerExtra = null, view, children, extra = null }) {
  return (
    <div className={`screen sl-screen lv ${className}`} style={style}>
      <StageMount />
      <div className="lv-view">
        {demo}
        <ScreenHeader {...header}>{headerExtra}</ScreenHeader>
        {view}
      </div>
      <main className="lv-panel">{children}</main>
      {extra}
    </div>
  );
}

export function Group({ name, area, color, className = '', children }) {
  return <section className={`lv-group ${className}`} style={{ gridArea: area, ...(color ? { '--team': color } : {}) }} aria-label={name}>{children}</section>;
}

// The arena's name with ‹ › and the random choices. Read-only without onPick (an online guest).
export function ArenaPick({ arena, random, onPick = null, onRandom }) {
  return (
    <div className="lv-arena">
      {onPick && <button className="sl-btn icon" onClick={() => onPick(cycle(ARENA_KEYS, arena, -1))} aria-label="Previous arena"><Chevron dir={-1} /></button>}
      <div className="lv-arena-name"><h2>{random ? 'Random arena' : ARENAS[arena].name}</h2><span>{random ? 'a new arena every round' : `${ARENA_KEYS.indexOf(arena) + 1} / ${ARENA_KEYS.length}`}</span></div>
      {onPick && <button className="sl-btn icon" onClick={() => onPick(cycle(ARENA_KEYS, arena, 1))} aria-label="Next arena"><Chevron dir={1} /></button>}
      {onPick && <button className="sl-btn icon" onClick={() => onPick(other(ARENA_KEYS, arena))} aria-label="Random arena now" title="Random arena now"><DiceGlyph /></button>}
      {onPick && <button className={`sl-btn toggle ${random ? 'on' : ''}`} onClick={onRandom} aria-pressed={random} title="A new arena every round">Random</button>}
    </div>
  );
}

// ‹ Change › dice, Random (each round), Moves. onPick(key) equips a weapon from `pool`.
export function WeaponButtons({ who, weapon, pool, random, disabled = false, keys = false, onPick, onOpen, onRandom, onMoves }) {
  const step = useRef(null);
  step.current = (d) => onPick(cycle(pool, weapon, d));
  // The left and right arrow keys flip through player 1's weapons, unless something focused uses them.
  useEffect(() => {
    if (!keys || disabled) return undefined;
    const key = (e) => {
      const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (!d || e.target.closest?.('input, textarea, select, [role="radiogroup"]') || document.querySelector('.sl-overlay')) return;
      e.preventDefault();
      step.current(d);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [keys, disabled]);
  return (
    <div className="lv-row lv-weapon">
      <button className="sl-btn icon" disabled={disabled} onClick={() => step.current(-1)} aria-label={`${who}: previous weapon`}><Chevron dir={-1} /></button>
      <button className="sl-btn lv-change" disabled={disabled} onClick={onOpen} aria-label={`${who}: change weapon`}>Change</button>
      <button className="sl-btn icon" disabled={disabled} onClick={() => step.current(1)} aria-label={`${who}: next weapon`}><Chevron dir={1} /></button>
      <button className="sl-btn icon" disabled={disabled} onClick={() => onPick(other(pool, weapon))} aria-label={`${who}: random weapon now`} title="Random weapon now"><DiceGlyph /></button>
      <button className={`sl-btn toggle ${random ? 'on' : ''}`} disabled={disabled} onClick={onRandom} aria-pressed={random} title="A new weapon every round">Random</button>
      <button className="sl-btn" disabled={disabled || random} onClick={onMoves} title="What this weapon does">Moves</button>
    </div>
  );
}

const load = () => { try { return JSON.parse(localStorage.getItem('settings')) ?? {}; } catch { return {}; } };
// A live demo is a second match running: skip it on touch devices, with the static menu background,
// and when the viewer prefers less motion.
const live = () => !load().LegacyMenu && !window.matchMedia?.('(prefers-reduced-motion: reduce), (pointer: coarse)').matches;

// The preview: a CPU-vs-CPU match with the weapons, arena and number of fighters picked.
export function Demo({ weapons, random = [], arena, randomArena = false, gameMode = 'classic' }) {
  const [on] = useState(live);
  const key = JSON.stringify([weapons, random, arena, randomArena, gameMode]);
  const [shown, setShown] = useState(key);
  // Settle before starting a new match, so spinning through weapons stays quick.
  useEffect(() => { if (key === shown) return undefined; const id = setTimeout(() => setShown(key), 450); return () => clearTimeout(id); }, [key, shown]);
  const config = useMemo(() => {
    const [w, r, a, ra, g] = JSON.parse(shown);
    return {
      mode: 'cpu', botLevel: 3, controlMode: 'arcade', settings: DEFAULT_SETTINGS, gameMode: g, arena: a, randomArena: ra,
      weapons: w.slice(0, 2), randomWeapons: [0, 1].map((i) => !!r[i]), extraBots: w.slice(2).map((x, i) => ({ weapon: x, random: !!r[i + 2] })),
    };
  }, [shown]);
  const two = [weapons[0], weapons[1] ?? weapons[0]];
  return (
    <div className="lv-demo" aria-hidden="true">
      {on ? <GameCanvas config={config} local={[]} background /> : <ArenaBackdrop arenaKey={arena} weapons={two} />}
    </div>
  );
}
