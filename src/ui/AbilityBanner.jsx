import { useEffect, useState } from 'react';
import { WeaponPreview } from './Previews.jsx';

// Skill classification colours (wiki "Skill Classification" section), shown like move-type badges.
export const TAG_COLORS = {
  Burst: '#e8433a', Poke: '#f2913a', Damage: '#c8304a', 'Skill Shot': '#e8c23a', Homing: '#e05cb0',
  Spread: '#2ab8a8', AoE: '#8a5ce0', Control: '#3a7ae0', Knockback: '#4a5ac8', Push: '#5a8ad8',
  Pull: '#2a5ab8', Stun: '#f2d43a', Disable: '#7a6ac8', Shrink: '#4ac86a', Enlarge: '#d85a3a',
  Slow: '#3ab87a', Freeze: '#6ad0f0', Zoning: '#a0703c', Defense: '#7a8aa0', Counter: '#c85ac8',
  Invulnerability: '#e8b830', Mobility: '#3ac85a', Summon: '#9a4ae0', Versatile: '#e05c8a',
};

export function TypeChips({ tags = [] }) {
  return (
    <span className="type-chips">
      {tags.map((t) => <span key={t} className="type-chip" style={{ background: TAG_COLORS[t] ?? '#6c7585' }}>{t}</span>)}
    </span>
  );
}

// Slanted move banner that sweeps in from the user's side of the screen and sweeps back out.
// Fighters 1 / 3 use the left side, 2 / 4 the right; 3 and 4 sit one row lower.
export function MoveBanner({ event }) {
  const { player, name, weapon, weaponKey, color, ability, leaving } = event;
  return (
    <div className={`move-banner side-${player % 2 === 0 ? 'left' : 'right'} ${leaving ? 'leaving' : ''}`} style={{ '--team': color, '--accent': ability.color, '--row': Math.floor(player / 2) }}>
      <div className="mb-skew">
        <div className="mb-icon"><WeaponPreview weaponKey={weaponKey} color={color} ready={ability.color} /></div>
        <div className="mb-text">
          <div className="mb-user">{name} · {weapon}</div>
          <div className="mb-name">{ability.name}</div>
          <TypeChips tags={ability.tags} />
        </div>
      </div>
    </div>
  );
}

// RPG-style dialog line ("Blue's Sword used Rocket Impulse!") with typewriter text and a
// blinking ▼. Full ability descriptions live in the weapon catalog, not in the fight.
export function MoveDialog({ event }) {
  const { name, weapon, ability, color } = event;
  const line = `${name}'s ${weapon} used ${ability.name}!`;
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const id = setInterval(() => setN((k) => (k >= line.length ? k : k + 1)), 22);
    return () => clearInterval(id);
  }, [line]);
  return (
    <div className="move-dialog">
      <div className="md-inner">
        <p className="md-line">
          {line.slice(0, n).split(ability.name).map((part, i, arr) => (
            <span key={i}>{part}{i < arr.length - 1 && <b style={{ color: ability.color }}>{ability.name}</b>}</span>
          ))}
        </p>
        <span className="md-caret" style={{ color }}>▼</span>
      </div>
    </div>
  );
}
