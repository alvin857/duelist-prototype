import { applyArcadeKits } from './arcade.js';
import { applyTricks } from './tricks.js';
import { MELEE } from './melee.js';
import { RANGED } from './ranged.js';
import { SPECIAL } from './special.js';
import { BLOODLUST } from './bloodlust.js';
import { OLYMPUS } from './olympus.js';
import { GARDEN } from './garden.js';

// The weapons listed on the community wiki's Weapons page, in its Melee / Ranged / Special order
// (v22: Battle Axe and Blades removed).
// v10.1: there is no Special type any more; the old specials are melee or ranged by their primary
// attack (special.js sets them; `wasSpecial` remembers which they were).
// Each also gets an arcade kit (weapons/arcade.js): a primary attack plus its abilities on a
// second button, used by the responsive control mode.
// v23: the Bloodlust set (new weapons, after the originals).
// v36: the Olympus set (one weapon per Olympian).
// v37: the Garden set (six new weapons; the reworked Shovel belongs to it too).
export const WEAPONS = { ...MELEE, ...RANGED, ...SPECIAL, ...BLOODLUST, ...OLYMPUS, ...GARDEN };

for (const [key, def] of Object.entries(WEAPONS)) {
  def.key = key;
  def.abilities ??= [];
  def.select ??= def.abilities.length > 1 ? 'random' : 'single';
}
applyArcadeKits(WEAPONS);
applyTricks(WEAPONS); // v40: passives that give the originals' abilities something to play for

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
for (const key of WEAPON_KEYS) {
  WEAPONS[key].classic = CLASSIC_KEYS.has(key);
  WEAPONS[key].set ??= WEAPONS[key].classic ? 'classic' : 'new';
}
// Weapon sets for labels and filters: every non-classic weapon is also "new". An original can be in a
// named set as well (v37: the Shovel is Classic and Garden).
export const SETS = { classic: { name: 'Classic', color: '#ffd23f' }, new: { name: 'New', color: '#38f2ff' }, bloodlust: { name: 'Bloodlust', color: '#a3132b' }, olympus: { name: 'Olympus', color: '#e8c15a' }, garden: { name: 'Garden', color: '#6fcf4a' } };
export const setsOf = (w) => (w.classic ? (w.set === 'classic' ? ['classic'] : ['classic', w.set]) : w.set === 'new' ? ['new'] : ['new', w.set]);
export const CATEGORY_COLORS = { melee: '#ff5a2a', ranged: '#2adf8f' };
