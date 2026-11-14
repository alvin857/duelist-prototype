// Ranked seasons (v31). Shared by the account server (which keeps the ratings) and the client
// (profile badge, leaderboard, match results).
//   A season lasts SEASON_DAYS; season 1 starts SEASON_ONE. Ratings (RP) start at 0 each season.
//   Rated games: online matches with at least two human players (one on each side in Teams), not
//   Instant KO. Winning gains RP (more for each extra human beaten), losing costs some (little in
//   Bronze, so new players aren't punished for learning).
//   Season rewards: reaching SEASON_REWARDS' tiers during a season gives that season's charm and
//   cape (src/game/cosmetics/catalog.js: season{n}Charm, season{n}Cape). They can't be earned later.

export const SEASON_ONE = Date.UTC(2026, 10, 1); // 1 November 2026
export const SEASON_DAYS = 56;
const DAY = 864e5;

// The season a time falls in: { n, start, end } (ms).
export function seasonAt(t = Date.now()) {
  const len = SEASON_DAYS * DAY;
  const n = Math.max(1, Math.floor((t - SEASON_ONE) / len) + 1);
  const start = SEASON_ONE + (n - 1) * len;
  return { n, start, end: start + len };
}

export const TIERS = [
  { key: 'bronze', name: 'Bronze', min: 0, color: '#d08a52' },
  { key: 'silver', name: 'Silver', min: 300, color: '#c9d3e0' },
  { key: 'gold', name: 'Gold', min: 700, color: '#f5c518' },
  { key: 'platinum', name: 'Platinum', min: 1200, color: '#3fe0c8' },
  { key: 'diamond', name: 'Diamond', min: 1800, color: '#6fb8ff' },
  { key: 'champion', name: 'Champion', min: 2600, color: '#ff6b6b' },
];
export const TIER = Object.fromEntries(TIERS.map((t, i) => [t.key, { ...t, index: i }]));

// { ...tier, index, rp, next (tier or null), progress 0–1 towards it }
export function tierOf(rp = 0) {
  let i = 0;
  while (i < TIERS.length - 1 && rp >= TIERS[i + 1].min) i++;
  const next = TIERS[i + 1] ?? null;
  return { ...TIERS[i], index: i, rp, next, progress: next ? (rp - TIERS[i].min) / (next.min - TIERS[i].min) : 1 };
}

// RP for one rated match. opponents: human players on the other side.
export function rpChange(won, rp, opponents = 1) {
  if (won) return 20 + 5 * Math.max(0, Math.min(3, opponents) - 1);
  return -(rp < TIERS[1].min ? 5 : rp < TIERS[3].min ? 12 : 18);
}

// Season cosmetics are defined for this many seasons (the catalog makes them).
export const SEASON_COUNT = 4;
export const SEASON_COLORS = ['#ff5d8f', '#38c8ff', '#8fe07c', '#ffb02e', '#b57bff', '#ff6b6b'];
export const SEASON_REWARDS = [
  { tier: 'silver', slot: 'charm', key: (n) => `season${n}Charm` },
  { tier: 'gold', slot: 'cape', key: (n) => `season${n}Cape` },
];
