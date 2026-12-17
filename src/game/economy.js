// v11 coin economy, shared by the client (to show what a match earned) and the account server
// (which does the actual paying out).
import { CLASSIC_KEYS, WEAPONS, WEAPON_KEYS } from './weapons/index.js';

// Every new account starts with these.
export const STARTER_WEAPONS = ['sword', 'bomb', 'boxingGloves', 'scepter', 'magnet', 'cards'];

// The classic box (in the shop): one classic weapon you don't own yet, each equally likely. Once
// you own them all it can't be bought.
export const BOX_COST = 250;
export const BOX_WEAPONS = [...CLASSIC_KEYS];
export const boxPool = (owned) => BOX_WEAPONS.filter((k) => !owned.has(k));

// Weapon crates (v35.3): each rolls a weapon you don't own from its pool, every one equally
// likely. The classic crate is the box above; the Bloodlust crate rolls the Bloodlust set.
export const CRATES = {
  classic: { name: 'Classic crate', cost: BOX_COST, weapons: BOX_WEAPONS, line: 'Roll a unique classic weapon!' },
  bloodlust: { name: 'Bloodlust crate', cost: 400, weapons: WEAPON_KEYS.filter((k) => WEAPONS[k].set === 'bloodlust'), line: 'Roll a unique Bloodlust weapon!' },
  // v36
  olympus: { name: 'Olympus crate', cost: 400, weapons: WEAPON_KEYS.filter((k) => WEAPONS[k].set === 'olympus'), line: 'Roll a unique Olympus weapon!' },
  // v37 (the reworked Shovel is in this one and the classic box)
  garden: { name: 'Garden crate', cost: 400, weapons: WEAPON_KEYS.filter((k) => WEAPONS[k].set === 'garden'), line: 'Roll a unique Garden weapon!' },
};
export const cratePool = (crate, owned) => (CRATES[crate]?.weapons ?? []).filter((k) => !owned.has(k));

// Bot games: 1 coin per 10 s survived, 2.5 per K.O.; easy ×1, normal ×1.2, hard ×1.5, rounded up.
// Gun Game: no survival coins, but winning the match is worth 25. (v22: half the earlier rates.)
export const SURVIVE_SECONDS = 10;
export const KILL_COINS = 2.5;
export const GUN_WIN_COINS = 25;
export const DIFFICULTY_MULT = { 1: 1, 2: 1.2, 3: 1.5 };

// Does this match's bot have random weapons (v37)? Picking its weapon pays no coins. Gun Game deals
// everyone's weapons itself, so it always counts.
export const botIsRandom = (randomBot, gameMode) => gameMode === 'gunGame' || !!randomBot;

// Rules that change the pay (v21): Instant KO and a bot with a chosen weapon pay nothing; damage above ×1 pays half.
export const coinRule = ({ instantKO = false, damage = 1, randomBot = true, gameMode = 'classic' } = {}) => (instantKO || !botIsRandom(randomBot, gameMode) ? 0 : damage > 1 ? 0.5 : 1);

// { survived (s), kills, won, gameMode, botLevel, instantKO, damage, randomBot } → { coins, parts: [[label, coins]], rule }.
export function matchCoins({ survived = 0, kills = 0, won = false, gameMode = 'classic', botLevel = 2, instantKO = false, damage = 1, randomBot = true }) {
  const gun = gameMode === 'gunGame';
  const rule = coinRule({ instantKO, damage, randomBot, gameMode });
  const mult = (DIFFICULTY_MULT[botLevel] ?? 1) * rule;
  const parts = [];
  if (!gun) parts.push(['survival', Math.floor(survived / SURVIVE_SECONDS)]);
  parts.push(['K.O.s', kills * KILL_COINS]);
  if (gun && won) parts.push(['win', GUN_WIN_COINS]);
  const base = parts.reduce((n, [, c]) => n + c, 0);
  return { coins: Math.ceil(base * mult - 1e-9), base, mult, parts, rule, fixedBot: !botIsRandom(randomBot, gameMode) };
}

// Coin packs for real money (v22, Stripe: server/payments.js). cents: US dollars × 100.
export const COIN_PACKS = [
  { id: 'coins-1000', coins: 1000, cents: 99 },
  { id: 'coins-6700', coins: 6700, cents: 499 },
  { id: 'coins-15000', coins: 15000, cents: 999 },
  { id: 'coins-32000', coins: 32000, cents: 1999 },
  { id: 'coins-85000', coins: 85000, cents: 4999 },
  { id: 'coins-200000', coins: 200000, cents: 9999 },
];
// Extra coins a pack gives over the smallest pack's rate (0.34 = +34%).
export const packBonus = (p) => p.coins / ((p.cents / COIN_PACKS[0].cents) * COIN_PACKS[0].coins) - 1;
