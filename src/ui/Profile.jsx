import { useEffect, useState } from 'react';
import { AVATARS, avatarKey, paintAvatar } from '../game/avatars.js';
import { LEVEL_REWARDS, MAX_LEVEL, REWARD_EVERY, levelColor, levelInfo } from '../game/levels.js';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { COSMETIC, COSMETICS, released } from '../game/cosmetics/catalog.js';
import { WeaponPreview } from './Previews.jsx';
import { TIER, tierOf } from '../game/seasons.js';
import { ACHIEVEMENTS } from '../game/achievements.js';

// Profiles (v27): the pieces of the account panel's Profile tab, reused for anyone's profile from
// the leaderboard.
//   Avatar       a profile picture (src/game/avatars.js), painted once per key and cached
//   LevelBadge   the level in a coloured hexagon
//   LevelCard    level, XP bar and XP to go
//   ProfileView  everything public about a player (profile from the server's profileOf)

const urls = new Map();
export function avatarUrl(key) {
  const k = avatarKey(key);
  let u = urls.get(k);
  if (!u) {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    paintAvatar(c.getContext('2d'), 160, k);
    u = c.toDataURL();
    urls.set(k, u);
  }
  return u;
}

export function Avatar({ avatar, size = 48, className = '', ring = null }) {
  return (
    <img className={`avatar ${className}`} src={avatarUrl(avatar)} width={size} height={size} alt="" draggable={false}
      style={{ width: size, height: size, ...(ring ? { '--ring': ring } : {}) }} />
  );
}

export function LevelBadge({ level, size = 40 }) {
  return (
    <span className="level-badge" style={{ '--lv': levelColor(level), width: size, height: size, fontSize: Math.round(size * (level >= 100 ? 0.36 : 0.44)) }} title={`Level ${level}`}>
      <b>{level}</b>
    </span>
  );
}

export function LevelCard({ level: lv }) {
  return (
    <div className="pf-level" style={{ '--lv': levelColor(lv.level) }}>
      <LevelBadge level={lv.level} size={64} />
      <div className="pf-level-main">
        <div className="pf-level-top">
          <span className="sl-kicker">Level</span>
          <b>{lv.level}{lv.max && <small> MAX</small>}</b>
          <span className="pf-level-xp">{lv.max ? `${lv.xp.toLocaleString()} XP` : `${lv.into.toLocaleString()} / ${lv.need.toLocaleString()} XP`}</span>
        </div>
        <div className="xp-bar big"><i style={{ width: `${Math.round(lv.progress * 100)}%` }} /></div>
        <span className="sl-note">{lv.max ? 'Top level reached!' : `${(lv.need - lv.into).toLocaleString()} XP to level ${lv.level + 1} · ${lv.xp.toLocaleString()} XP total`}</span>
      </div>
    </div>
  );
}

// The rewards track: the next milestones. Rewards aren't in the game yet, so each is "coming soon"
// (LEVEL_REWARDS fills them in later, claimed here).
export function RewardsTrack({ level }) {
  const first = Math.max(REWARD_EVERY, Math.floor(level / REWARD_EVERY) * REWARD_EVERY - REWARD_EVERY);
  const steps = [];
  for (let l = first; l <= MAX_LEVEL && steps.length < 6; l += REWARD_EVERY) steps.push(l);
  return (
    <section className="pf-section">
      <header className="pf-section-head"><h3>Level rewards</h3><span className="sl-note">Claim rewards here as you level up</span></header>
      <ol className="pf-rewards">
        {steps.map((l) => {
          const r = LEVEL_REWARDS.find((x) => x.level === l);
          const reached = level >= l;
          return (
            <li key={l} className={`pf-reward ${reached ? 'reached' : ''}`} style={{ '--lv': levelColor(l) }}>
              <span className="pf-reward-lv">Lv {l}</span>
              <span className="pf-reward-box" aria-hidden="true">{r ? '🎁' : '?'}</span>
              <span className="pf-reward-name">{r ? r.name : 'Coming soon'}</span>
              <button className="sl-btn small" disabled>{reached && r ? 'Claim' : reached ? 'Soon' : 'Locked'}</button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const fmtTime = (s) => {
  if (!s) return '0m';
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};
const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

// Lifetime numbers.
export function StatGrid({ profile: p }) {
  const st = p.stats ?? {};
  const played = (st.matches ?? 0) + (st.onlineMatches ?? 0);
  const won = (st.wins ?? 0) + (st.onlineWins ?? 0);
  const items = [
    ['K.O.s', p.kills.toLocaleString(), p.ranks?.kills && `#${p.ranks.kills} on the board`],
    ['Weapons', `${p.weapons}`, `of ${WEAPON_KEYS.length}`],
    ['Skins', `${p.cosmetics}`, `of ${COSMETICS.filter((c) => released(c)).length}`],
    ['Matches', played.toLocaleString(), `${(st.matches ?? 0).toLocaleString()} vs CPU · ${(st.onlineMatches ?? 0).toLocaleString()} online`],
    ['Wins', won.toLocaleString(), played ? `${Math.round((won / played) * 100)}% win rate` : null],
    ['Online K.O.s', (st.onlineKos ?? 0).toLocaleString(), `${(st.botKos ?? 0).toLocaleString()} vs CPU`],
    ['Best match', `${st.bestKos ?? 0}`, 'K.O.s in one CPU match'],
    ['Time played', fmtTime(st.seconds ?? 0), null],
    ['Coins earned', (st.coinsEarned ?? 0).toLocaleString(), `${st.quests ?? 0} quests done`],
  ];
  return (
    <div className="pf-stats">
      {items.map(([label, value, sub]) => (
        <div key={label}><span className="sl-label">{label}</span><b>{value}</b>{sub && <small>{sub}</small>}</div>
      ))}
    </div>
  );
}

// Event K.O.s (Halloween 2026, …) and the favourite weapon.
export function Highlights({ profile: p }) {
  return (
    <div className="pf-highlights">
      <div className="pf-fav">
        <span className="sl-label">Favourite weapon</span>
        {p.favorite ? (
          <div className="pf-fav-row">
            <div className="pf-fav-art"><WeaponPreview weaponKey={p.favorite.key} color="#3fb6ff" /></div>
            <div><b>{p.favorite.name}</b><small>{p.favorite.kos.toLocaleString()} K.O.s</small></div>
          </div>
        ) : <p className="sl-note">Score a K.O. to find out.</p>}
      </div>
      <div className="pf-events">
        <span className="sl-label">Event K.O.s</span>
        {p.events?.length ? (
          <ul>{p.events.map((e) => <li key={e.key} className={/^halloween/.test(e.key) ? 'halloween' : ''}><span>{e.name}</span><b>{e.kos.toLocaleString()}</b></li>)}</ul>
        ) : <p className="sl-note">None yet. Events like Halloween count K.O.s here.</p>}
      </div>
    </div>
  );
}

// A player's whole profile card (the Profile tab's top and leaderboard clicks).
export function ProfileHeader({ profile: p, you = false }) {
  return (
    <div className="pf-header">
      <Avatar avatar={p.avatar} size={96} className="pf-avatar" ring={levelColor(p.level.level)} />
      <div className="pf-header-main">
        <h2 className="pf-name">{p.name}{you && <i>you</i>}</h2>
        <div className="pf-tags">
          <span className="pf-tag" style={{ '--lv': levelColor(p.level.level) }}>Level {p.level.level}</span>
          {p.ranks?.level && <span className="pf-tag">#{p.ranks.level} by level</span>}
          {p.ranked?.games > 0 && <span className="pf-tag rank" style={{ '--lv': TIER[p.ranked.tier].color }}><RankBadge tier={p.ranked.tier} size={18} /> {TIER[p.ranked.tier].name}</span>}
          {p.google && <span className="pf-tag tester">Early tester</span>}
          {p.created && <span className="pf-tag dim">Joined {fmtDate(p.created)}</span>}
        </div>
      </div>
    </div>
  );
}

// Friends (v30): their pictures and levels; onOpen(name) opens a friend's profile.
export function FriendsSection({ profile: p, you = false, onOpen = null }) {
  const list = p.friends ?? [];
  const count = p.friendCount ?? list.length;
  return (
    <section className="pf-section pf-friends">
      <header className="pf-section-head">
        <h3>Friends <small>{count}</small></h3>
        {count > list.length && <span className="sl-note">Showing the top {list.length} by level</span>}
      </header>
      {list.length ? (
        <ul className="pf-friend-list">
          {list.map((f) => (
            <li key={f.name}>
              <button className="pf-friend" onClick={onOpen ? () => onOpen(f.name) : undefined} disabled={!onOpen} title={`${f.name} · level ${f.level}`}>
                <Avatar avatar={f.avatar} size={44} ring={levelColor(f.level)} />
                <span>{f.name}</span>
                <small>Lv {f.level}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="sl-note">{you ? 'No friends yet. Add some from the main menu’s Friends tile!' : 'No friends yet.'}</p>}
    </section>
  );
}

export function ProfileView({ profile: p, you = false, onOpen = null }) {
  return (
    <div className="pf-view">
      <ProfileHeader profile={p} you={you} />
      <LevelCard level={p.level ?? levelInfo(0)} />
      {p.ranked && <RankedSection profile={p} you={you} />}
      <StatGrid profile={p} />
      <Highlights profile={p} />
      {p.achievements && <AchievementsSection profile={p} />}
      <FriendsSection profile={p} you={you} onOpen={onOpen} />
    </div>
  );
}

// ---- Ranked seasons and achievements (v31) ----------------------------------------------------

// A tier's emblem: a shield in the tier colour (a crown on top for Champion).
export function RankBadge({ tier = 'bronze', size = 32 }) {
  const t = TIER[tier] ?? TIER.bronze;
  return (
    <svg className="rank-badge" viewBox="0 0 32 32" width={size} height={size} aria-label={t.name} role="img">
      <path d="M16 2 L28 6 V15 C28 23 22 28 16 30 C10 28 4 23 4 15 V6 Z" fill={t.color} stroke="#141826" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M16 6 L24 8.6 V15 C24 20.5 20 24 16 25.6 Z" fill="#ffffff" opacity="0.28" />
      {Array.from({ length: Math.min(t.index + 1, 5) }, (_, i) => <circle key={i} cx={16 + (i - Math.min(t.index, 4) / 2) * 4.2} cy="17" r="1.7" fill="#141826" />)}
      {tier === 'champion' && <path d="M9 3 L12 7 L16 2.5 L20 7 L23 3 L22 9 H10 Z" fill="#f5c518" stroke="#141826" strokeWidth="1.6" strokeLinejoin="round" />}
    </svg>
  );
}

const daysLeft = (t) => Math.max(0, Math.ceil((t - Date.now()) / 864e5));

// This season's rank, RP bar and the season rewards; past seasons below.
export function RankedSection({ profile: p, you }) {
  const r = p.ranked;
  const t = tierOf(r.rp);
  const season = r.season;
  const rewards = [[`season${season}Charm`, 'silver'], [`season${season}Cape`, 'gold']].filter(([k]) => COSMETIC[k]);
  const peak = tierOf(r.peak).index;
  return (
    <section className="pf-section pf-ranked" style={{ '--lv': t.color }}>
      <header className="pf-section-head">
        <h3>Ranked · Season {season}</h3>
        <span className="sl-note">{daysLeft(r.ends)} days left</span>
      </header>
      <div className="pf-ranked-main">
        <RankBadge tier={t.key} size={64} />
        <div className="pf-ranked-text">
          <b>{t.name}</b>
          <span>{r.rp.toLocaleString()} RP{r.games ? ` · ${r.wins}/${r.games} won` : ''}</span>
          <div className="xp-bar"><i style={{ width: `${Math.round(t.progress * 100)}%` }} /></div>
          <small className="sl-note">{t.next ? `${(t.next.min - r.rp).toLocaleString()} RP to ${t.next.name}` : 'Top tier!'}{!r.games ? (you ? ' · play online matches with other players to rank up' : ' · no rated games yet') : ''}</small>
        </div>
      </div>
      {rewards.length > 0 && (
        <div className="pf-ranked-rewards">
          {rewards.map(([k, tier]) => (
            <span key={k} className={`pf-ranked-reward ${peak >= TIER[tier].index ? 'got' : ''}`}>
              <RankBadge tier={tier} size={20} /> {COSMETIC[k].name} <small>{peak >= TIER[tier].index ? 'Earned ✓' : `at ${TIER[tier].name}`}</small>
            </span>
          ))}
        </div>
      )}
      {p.seasons?.length > 0 && (
        <ul className="pf-seasons">
          {p.seasons.map((h) => <li key={h.season}><RankBadge tier={h.tier} size={22} /> Season {h.season}: <b>{TIER[h.tier].name}</b> <small>peak {h.peak} RP</small></li>)}
        </ul>
      )}
    </section>
  );
}

// Every achievement, unlocked ones lit.
export function AchievementsSection({ profile: p }) {
  const got = new Set(p.achievements);
  return (
    <section className="pf-section pf-achievements">
      <header className="pf-section-head"><h3>Achievements <small>{got.size}/{ACHIEVEMENTS.length}</small></h3></header>
      <ul className="pf-badges">
        {ACHIEVEMENTS.map((a) => (
          <li key={a.id} className={got.has(a.id) ? 'got' : ''} title={`${a.name}: ${a.desc}`}>
            <span className="pf-badge-icon" aria-hidden="true">{a.icon}</span>
            <b>{a.name}</b>
            <small>{a.desc}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

// After a rated online match: the RP change and any season reward (lobby and results).
export function RankedLine({ ranked: r }) {
  const t = TIER[r.tier] ?? TIER.bronze;
  return (
    <div className="sl-reward ranked-line" style={{ '--lv': t.color }}>
      <RankBadge tier={r.tier} size={30} />
      <b>{r.delta >= 0 ? '+' : ''}{r.delta} RP</b>
      <span>{t.name} · {r.rp.toLocaleString()} RP{r.items?.length ? ` · Unlocked ${r.items.map((k) => COSMETIC[k]?.name).join(' and ')}!` : ''}</span>
    </div>
  );
}

// Pick a profile picture.
export function AvatarPicker({ value, onPick }) {
  return (
    <div className="pf-avatars" role="listbox" aria-label="Profile picture">
      {AVATARS.map((a) => (
        <button key={a.key} role="option" aria-selected={avatarKey(value) === a.key} className={`pf-avatar-opt ${avatarKey(value) === a.key ? 'on' : ''}`} onClick={() => onPick(a.key)} title={a.name}>
          <Avatar avatar={a.key} size={64} />
          <span>{a.name}</span>
        </button>
      ))}
    </div>
  );
}

// Loads anyone's profile by name. { profile, error }
export function useProfile(name, load) {
  const [state, setState] = useState({ profile: null, error: '' });
  useEffect(() => {
    let live = true;
    setState({ profile: null, error: '' });
    if (name) load(name).then((profile) => live && setState({ profile, error: '' }), (e) => live && setState({ profile: null, error: e.message }));
    return () => { live = false; };
  }, [name]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
