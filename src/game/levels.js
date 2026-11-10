// Levels (v27): accounts earn XP from matches and climb levels, each one harder than the last.
// Shared by the account server (which pays the XP) and the client (profile, match results).
//   XP comes from K.O.s, winning and finishing matches (1-player and online). Instant KO games give
//   none (like their coins). Bot matches scale with the CPU difficulty.
//   The XP to go from level L to L + 1 grows by GROWTH each level: exponential.
// Level rewards are not in yet: LEVEL_REWARDS is where they go ({ level, kind, key, name }), and
// the profile's rewards track shows the milestones until then.

export const MAX_LEVEL = 100;
const BASE = 100; // XP from level 1 to 2
const GROWTH = 1.12; // each level needs 12% more than the one before

export const XP = {
  ko: 20, // each K.O.
  win: 60, // winning a match
  played: 10, // finishing (or leaving) a match that ran at least MIN_SECONDS
};
const MIN_SECONDS = 20;
const BOT_MULT = { 1: 0.75, 2: 1, 3: 1.4 };

// XP to go from `level` to the next.
export function xpToNext(level) {
  return Math.round((BASE * GROWTH ** (level - 1)) / 5) * 5;
}

// Total XP needed to reach `level` from level 1.
export function xpForLevel(level) {
  let total = 0;
  for (let l = 1; l < level; l++) total += xpToNext(l);
  return total;
}

// { level, xp (total), into (XP into this level), need (XP for this level), progress 0–1, max }
export function levelInfo(xp = 0) {
  let level = 1;
  let left = Math.max(0, Math.floor(xp));
  while (level < MAX_LEVEL && left >= xpToNext(level)) { left -= xpToNext(level); level++; }
  const max = level >= MAX_LEVEL;
  const need = max ? 0 : xpToNext(level);
  return { level, xp: Math.max(0, Math.floor(xp)), into: max ? 0 : left, need, progress: max ? 1 : left / need, max };
}

// A 1-player match's XP: { xp, parts: [[label, xp]] }.
export function matchXp({ kills = 0, won = false, survived = 0, botLevel = 2, instantKO = false }) {
  if (instantKO) return { xp: 0, parts: [] };
  const m = BOT_MULT[botLevel] ?? 1;
  const parts = [
    ['K.O.s', kills * XP.ko * m],
    ['Win', won ? XP.win * m : 0],
    ['Played', survived >= MIN_SECONDS ? XP.played : 0],
  ].map(([l, v]) => [l, Math.round(v)]);
  return { xp: parts.reduce((n, [, v]) => n + v, 0), parts };
}

// Level-up rewards (none yet). The profile shows a milestone every REWARD_EVERY levels.
export const LEVEL_REWARDS = [];
export const REWARD_EVERY = 5;

// Badge colour by level band.
export function levelColor(level) {
  if (level >= 75) return '#ff6b6b';
  if (level >= 50) return '#f5c518';
  if (level >= 30) return '#b57bff';
  if (level >= 15) return '#3fb6ff';
  if (level >= 5) return '#8fe07c';
  return '#c9d3e0';
}
