import { applyArcadeKits } from './arcade.js';
import { MELEE } from './melee.js';
import { RANGED } from './ranged.js';
import { SPECIAL } from './special.js';

// All 67 weapons listed on the community wiki's Weapons page, in its Melee / Ranged / Special order.
// Each also gets an arcade kit (weapons/arcade.js): a primary attack plus its abilities on a
// second button, used by the responsive control mode.
export const WEAPONS = { ...MELEE, ...RANGED, ...SPECIAL };

for (const [key, def] of Object.entries(WEAPONS)) {
  def.key = key;
  def.abilities ??= [];
  def.select ??= def.abilities.length > 1 ? 'random' : 'single';
}
applyArcadeKits(WEAPONS);

export const WEAPON_KEYS = Object.keys(WEAPONS);
export const CATEGORY_COLORS = { melee: '#ff5a2a', ranged: '#2adf8f', special: '#e05cff' };
