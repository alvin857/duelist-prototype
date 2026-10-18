import { applyArcadeKits } from './arcade.js';
import { MELEE } from './melee.js';
import { RANGED } from './ranged.js';
import { SPECIAL } from './special.js';

// The weapons listed on the community wiki's Weapons page, in its Melee / Ranged / Special order
// (v22: Battle Axe and Blades removed).
// v10.1: there is no Special type any more; the old specials are melee or ranged by their primary
// attack (special.js sets them; `wasSpecial` remembers which they were).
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

// The original weapons carry the "Classic" label. Weapons added later are not on this list, so
// they show without it.
export const CLASSIC_KEYS = new Set([
  'axe', 'boots', 'boxingGloves', 'circularSaw', 'dagger', 'dualSaber', 'flail', 'hammer',
  'iceCream', 'ironHand', 'katana', 'lance', 'laserSword', 'lollipop', 'nunchucks', 'pickaxe',
  'rapier', 'scythe', 'shield', 'spear', 'staff', 'sword', 'yoyo', 'armCannon', 'bazooka',
  'bomb', 'boomerang', 'bow', 'cards', 'crossbow', 'fan', 'flashlight', 'football',
  'gun', 'kunai', 'laptop', 'plasmaGuns', 'shell', 'shuriken', 'slingshot', 'sniper', 'snowball',
  'thunderbolt', 'anchor', 'atom', 'basketball', 'grapple', 'gauntlet', 'guitar',
  'harp', 'hoverboard', 'lantern', 'lightWheels', 'magnet', 'paintBrush', 'portalGun', 'potion',
  'scepter', 'shovel', 'snowflake', 'soap', 'spring', 'trident', 'umbrella', 'wrench',
]);
for (const key of WEAPON_KEYS) WEAPONS[key].classic = CLASSIC_KEYS.has(key);
export const CATEGORY_COLORS = { melee: '#ff5a2a', ranged: '#2adf8f' };
