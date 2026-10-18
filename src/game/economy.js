// v11 coin economy, shared by the client (to show what a match earned) and the account server
// (which does the actual paying out).
import { CLASSIC_KEYS } from './weapons/index.js';

// Every new account starts with these.
export const STARTER_WEAPONS = ['sword', 'bomb', 'boxingGloves', 'scepter', 'magnet', 'cards'];

// The classic box (in the shop): one classic weapon you don't own yet, each equally likely. Once
// you own them all it can't be bought.
export const BOX_COST = 250;
export const BOX_WEAPONS = [...CLASSIC_KEYS];
export const boxPool = (owned) => BOX_WEAPONS.filter((k) => !owned.has(k));

// Bot games: 1 coin per 5 s survived, 5 per K.O.; easy ×1, normal ×1.2, hard ×1.5, rounded up.
// Gun Game: no survival coins, but winning the match is worth 50.
export const SURVIVE_SECONDS = 5;
export const KILL_COINS = 5;
export const GUN_WIN_COINS = 50;
export const DIFFICULTY_MULT = { 1: 1, 2: 1.2, 3: 1.5 };

// Rules that change the pay (v21): Instant KO pays nothing; damage above ×1 pays half.
export const coinRule = ({ instantKO = false, damage = 1 } = {}) => (instantKO ? 0 : damage > 1 ? 0.5 : 1);

// { survived (s), kills, won, gameMode, botLevel, instantKO, damage } → { coins, parts: [[label, coins]], rule }.
export function matchCoins({ survived = 0, kills = 0, won = false, gameMode = 'classic', botLevel = 2, instantKO = false, damage = 1 }) {
  const gun = gameMode === 'gunGame';
  const rule = coinRule({ instantKO, damage });
  const mult = (DIFFICULTY_MULT[botLevel] ?? 1) * rule;
  const parts = [];
  if (!gun) parts.push(['survival', Math.floor(survived / SURVIVE_SECONDS)]);
  parts.push(['K.O.s', kills * KILL_COINS]);
  if (gun && won) parts.push(['win', GUN_WIN_COINS]);
  const base = parts.reduce((n, [, c]) => n + c, 0);
  return { coins: Math.ceil(base * mult - 1e-9), base, mult, parts, rule };
}
