import { useEffect, useState } from 'react';
import { AVATAR, AVATARS, avatarKey, paintAvatar } from '../game/avatars.js';
import { LEVEL_REWARDS, MAX_LEVEL, REWARD_EVERY, levelColor, levelInfo } from '../game/levels.js';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { COSMETIC, COSMETICS, RARITIES, SLOTS, SLOT_SINGULAR, released } from '../game/cosmetics/catalog.js';
import LookPreview from './LookPreview.jsx';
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
// v36: what a player has equipped: their fighter dressed in it, then each slot by name.
export function LoadoutCard({ looks = {}, avatar = null }) {
  const pic = AVATAR[avatar];
  return (
    <section className="pf-section pf-loadout">
      <header className="pf-section-head"><h3>Equipped</h3></header>
      <div className="pf-loadout-body">
        <div className="pf-loadout-figure"><LookPreview looks={looks} animate /></div>
        <ul className="pf-loadout-list">
          <li><span className="sl-label">Avatar</span><b className="pf-loadout-pic"><Avatar avatar={avatar} size={22} />{pic ? pic.name : 'None'}</b></li>
          {SLOTS.map((slot) => {
            const c = COSMETIC[looks[slot]];
            return (
              <li key={slot} className={c ? '' : 'empty'}>
                <span className="sl-label">{SLOT_SINGULAR[slot]}</span>
                <b style={c ? { color: RARITIES[c.rarity]?.color } : undefined}>{c ? c.name : 'None'}</b>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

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
// v36.1 (admins): "5 min ago", "3 h ago", "2 days ago", then the date.
function fmtAgo(t) {
  const s = Math.max(0, (Date.now() - t) / 1e3);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 30 * 86400) { const d = Math.floor(s / 86400); return `${d} day${d === 1 ? '' : 's'} ago`; }
  return fmtDate(t);
}
// Only in profiles the server sent to an admin.
function LastOnline({ info }) {
  if (!info) return null;
  const full = info.at ? new Date(info.at).toLocaleString() : '';
  const text = info.online ? 'Online now'
    : info.at ? `${info.approx ? 'Last signed in' : 'Last online'} ${fmtAgo(info.at)}`
    : 'Last online: never seen';
  return <span className={`pf-tag lastseen${info.online ? ' on' : ''}`} title={`Admin only${full ? ` · ${full}` : ''}`}>{text}</span>;
}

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

// v36: ADMIN / TESTER tags next to a name (roles from the server's roleTags).
const ROLE_NAMES = { admin: 'Admin', tester: 'Tester' };
export function RoleTags({ roles }) {
  if (!roles?.length) return null;
  return roles.filter((r) => ROLE_NAMES[r]).map((r) => <span key={r} className={`role-tag ${r}`} title={r === 'tester' ? 'Tester: endless coins, not on the leaderboard' : 'Admin'}>{ROLE_NAMES[r]}</span>);
}

// A player's whole profile card (the Profile tab's top and leaderboard clicks).
export function ProfileHeader({ profile: p, you = false }) {
  return (
    <div className="pf-header">
      <Avatar avatar={p.avatar} size={96} className="pf-avatar" ring={levelColor(p.level.level)} />
      <div className="pf-header-main">
        <h2 className="pf-name">{p.name}<RoleTags roles={p.roles} />{you && <i>you</i>}</h2>
        <div className="pf-tags">
          <span className="pf-tag" style={{ '--lv': levelColor(p.level.level) }}>Level {p.level.level}</span>
          {p.ranks?.level && <span className="pf-tag">#{p.ranks.level} by level</span>}
          {p.ranked?.games > 0 && <span className="pf-tag rank" style={{ '--lv': TIER[p.ranked.tier].color }}><RankBadge tier={p.ranked.tier} size={18} /> {TIER[p.ranked.tier].name}</span>}
          {p.google && <span className="pf-tag tester">Early tester</span>}
          {p.created && <span className="pf-tag dim">Joined {fmtDate(p.created)}</span>}
          <LastOnline info={p.lastOnline} />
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
      <LoadoutCard looks={p.looks} avatar={p.avatar} />
      {p.ranked && <RankedSection profile={p} you={you} />}
      <StatGrid profile={p} />
      <Highlights profile={p} />
      {p.achievements && <AchievementsSection profile={p} />}
      <FriendsSection profile={p} you={you} onOpen={onOpen} />
    </div>
  );
}

// ---- Ranked seasons and achievements (v31) ----------------------------------------------------

// A tier's emblem (v33), in the style of a ranked crest: a bevelled metal crest in the tier's
// metal with a glowing gem, and wings that grow with the tier: Bronze small fins, Silver blades,
// Gold a second pair and a spire, Platinum swept feathers, Diamond crystal wings, and Champion a
// dark crimson crest with jagged black wings, horns and a burning red gem. Gradient ids are per
// tier, so many badges can share them.
const RANK_LOOK = {
  bronze: { metal: ['#ffd1a6', '#c27c45', '#5a2c12'], gem: ['#fff0d8', '#ff9a4a'], wing: ['#e5a676', '#7a3f1c'] },
  silver: { metal: ['#ffffff', '#aab6c8', '#4a5670'], gem: ['#ffffff', '#7cc8ff'], wing: ['#e8eef8', '#6d7a94'] },
  gold: { metal: ['#fff6b8', '#e8b322', '#6e4a06'], gem: ['#e8ffff', '#38d6ff'], wing: ['#ffe680', '#a4720c'] },
  platinum: { metal: ['#d4fff6', '#36c2aa', '#0f4d45'], gem: ['#ffffff', '#5cffd6'], wing: ['#9ff5e2', '#1f8574'] },
  diamond: { metal: ['#e6f0ff', '#6f8fff', '#22307e'], gem: ['#ffffff', '#c58aff'], wing: ['#d8f0ff', '#5c9cff'] },
  champion: { metal: ['#ff8f84', '#b3172b', '#33040c'], gem: ['#fff0e0', '#ff2a2a'], wing: ['#8a1426', '#1a0308'] },
};
const O = '#141826';
const CREST = 'M24 6 L33 10.5 Q35.5 11.6 35.5 14.5 V25 Q35.5 32 24 42.5 Q12.5 32 12.5 25 V14.5 Q12.5 11.6 15 10.5 Z';
const INNER = 'M24 10.5 L31 14 V25 Q31 30.5 24 37.5 Q17 30.5 17 25 V14 Z';
// left-side wings per tier (mirrored for the right)
const WINGS = [
  ['M13 15 L8.5 13.5 L10 19.5 L13 21 Z'],
  ['M13 13.5 L4 9 L7 16 L3.5 19.5 L13 23.5 Z'],
  ['M13 13 L3 7.5 L6.5 15 L2.5 18.5 L13 22.5 Z', 'M13.5 25 L5 27 L9.5 31 L15.5 31.5 Z'],
  ['M13 12.5 L1.5 4.5 L5 12 L0.5 14.5 L5 18 L1 22 L13 24.5 Z', 'M13.5 25.5 L3.5 29 L9 33 L16 32.5 Z'],
  ['M13 12 L2 1.5 L6 10 Z', 'M13 15 L0 8 L4.5 15.5 Z', 'M13 18.5 L0 17 L5 21.5 Z', 'M13.5 22 L1.5 25.5 L7 27.5 Z', 'M14.5 26 L5 32 L11.5 32.5 Z'],
  ['M13.5 11.5 L4 0.5 L6.5 8.5 L0 6.5 L4.5 13.5 L-0.5 14.5 L5 19 L0 22 L6 23.5 L2 29.5 L10 28 L11 34 L16 31 Z'],
];
export function RankBadge({ tier = 'bronze', size = 32 }) {
  const t = TIER[tier] ?? TIER.bronze;
  const L = RANK_LOOK[t.key] ?? RANK_LOOK.bronze;
  const id = `rb-${t.key}`;
  const champ = t.key === 'champion';
  const wing = (
    <g strokeLinejoin="round">
      <g fill={`url(#${id}-w)`} stroke={O} strokeWidth={champ ? 2 : 1.5}>{WINGS[t.index].map((d) => <path key={d} d={d} />)}</g>
      {champ && <g fill="none" stroke="#ff4a4a" strokeWidth="0.7" opacity="0.9">{WINGS[t.index].map((d) => <path key={d} d={d} />)}</g>}
    </g>
  );
  return (
    <svg className="rank-badge" viewBox="0 0 48 48" width={size} height={size} aria-label={t.name} role="img" overflow="visible">
      <defs>
        <linearGradient id={`${id}-m`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={L.metal[0]} /><stop offset="0.45" stopColor={L.metal[1]} /><stop offset="1" stopColor={L.metal[2]} />
        </linearGradient>
        <linearGradient id={`${id}-i`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={L.metal[2]} /><stop offset="1" stopColor={L.metal[1]} />
        </linearGradient>
        <linearGradient id={`${id}-w`} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={L.wing[0]} /><stop offset="1" stopColor={L.wing[1]} />
        </linearGradient>
        <radialGradient id={`${id}-g`} cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor={L.gem[0]} /><stop offset="0.5" stopColor={L.gem[1]} /><stop offset="1" stopColor={L.metal[2]} />
        </radialGradient>
        <radialGradient id={`${id}-h`}>
          <stop offset="0" stopColor={L.gem[1]} stopOpacity="0.85" /><stop offset="1" stopColor={L.gem[1]} stopOpacity="0" />
        </radialGradient>
      </defs>
      {t.index >= 3 && <circle cx="24" cy="23" r={champ ? 22 : 18} fill={`url(#${id}-h)`} opacity={champ ? 0.7 : 0.4} />}
      {wing}
      <g transform="translate(48 0) scale(-1 1)">{wing}</g>
      {/* spires and horns */}
      {t.index >= 2 && !champ && <path d={t.index >= 4 ? 'M21 8.5 L24 -1 L27 8.5 Z' : 'M21.5 8 L24 1.5 L26.5 8 Z'} fill={`url(#${id}-m)`} stroke={O} strokeWidth="1.5" strokeLinejoin="round" />}
      {t.index >= 3 && !champ && <path d="M17 10.5 L16 4.5 L20.5 8.5 Z M31 10.5 L32 4.5 L27.5 8.5 Z" fill={`url(#${id}-w)`} stroke={O} strokeWidth="1.3" strokeLinejoin="round" />}
      {champ && (
        <g stroke={O} strokeWidth="1.4" strokeLinejoin="round">
          <path d="M16.5 11.5 Q10 6 11.5 -0.5 Q15 6 20 8.5 Z M31.5 11.5 Q38 6 36.5 -0.5 Q33 6 28 8.5 Z" fill="url(#rb-champion-m)" />
          <path d="M19.5 9 L20 2.5 L22.5 6 L24 -1.5 L25.5 6 L28 2.5 L28.5 9 Z" fill="url(#rb-champion-m)" />
        </g>
      )}
      {/* the crest: rim, inner panel, bevel light */}
      <path d={CREST} fill={`url(#${id}-m)`} stroke={O} strokeWidth="2" strokeLinejoin="round" />
      <path d={INNER} fill={`url(#${id}-i)`} stroke={L.metal[0]} strokeOpacity="0.6" strokeWidth="1" strokeLinejoin="round" />
      <path d="M15 11.2 L24 6.8 L24 10.5 L17 14 V22 L13.6 24 V14.5 Q13.6 12.2 15 11.2 Z" fill="#fff" opacity="0.28" />
      {/* the gem */}
      <path d="M24 14 L30 21.5 L24 32 L18 21.5 Z" fill={`url(#${id}-g)`} stroke={O} strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M24 14 L30 21.5 H18 Z" fill="#fff" opacity="0.4" />
      <path d="M24 14 L21 21.5 H18 Z" fill="#fff" opacity="0.35" />
      {champ && <path d="M24 32 L22 38 L24 36.5 L26 38 Z" fill="#ff3b3b" />}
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
