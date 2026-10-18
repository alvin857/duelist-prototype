import { WeaponPreview } from './Previews.jsx';

// Kill feed (v17), down the left side like Smash Ultimate's: who K.O.'d whom, with the weapon
// that did it; a ring-out is marked, and a K.O. nobody gets credit for shows the fighter alone.
// feed: newest first (useMatchEvents). low: touch layout, where the HUD plates run along the top.
const Name = ({ p }) => <b style={{ color: p.color }}>{p.name}</b>;

export default function KillFeed({ feed, low = false }) {
  if (!feed.length) return null;
  return (
    <ol className={`io-feed ${low ? 'low' : ''}`} aria-label="Kill feed">
      {feed.map(({ key, by, victim, ringOut }) => (
        <li key={key} className="io-feed-row" style={{ '--team': by?.color ?? victim?.color ?? '#ffffff' }}>
          {by ? (
            <>
              <Name p={by} />
              {by.weaponKey && <span className="io-feed-weapon"><WeaponPreview weaponKey={by.weaponKey} color={by.color} /></span>}
              <span className="io-feed-ko">{ringOut ? 'ring out' : 'K.O.'}</span>
              {victim && <Name p={victim} />}
            </>
          ) : victim && (
            <>
              <Name p={victim} />
              <span className="io-feed-ko">{ringOut ? 'fell out' : 'K.O.'}</span>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
