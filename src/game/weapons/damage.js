import { PARTY } from '../constants.js';

// Damage text for the weapon descriptions (Catalog): what a move deals, in HP (fighters have 100).
// A move can state it (`dmg`, written with the move); otherwise it is worked out from the data:
//   melee swings   one number (v37): the weapon's hit damage × swingMul × the kit's multipliers
//   contact moves  (dashes, spins: the blade hurts what it runs into) depend on speed: a range
//   shots          the projectile's damage, trimmed like the game trims enlarged shots
const PROJ_DAMAGE = 0.85; // fx.js: shots drawn enlarged deal a little less
const UNSCALED = new Set(['weapon', 'thrust']);

const n = (v) => Math.max(1, Math.round(v * 100));

export function moveDamage(def, move) {
  if (!move || move.none) return null;
  const kit = def.kit ?? {};
  const power = kit.power ?? 1;
  const shotTrim = (kit.projMul ?? 1) * power * PROJ_DAMAGE;
  // dmgs: written with the move as a function of what it deals, so it follows the balance numbers:
  // a(x) an area, blast or beam of x · s(x) a shot of x · m(k) a contact hit by the weapon itself, × k
  if (move.dmgs) {
    const base = (def.hit?.damage ?? 0) * (kit.meleeMul ?? 1) * power;
    return move.dmgs({
      a: (v) => n(v * power), s: (v) => n(v * shotTrim), raw: (v) => n(v * (kit.projMul ?? 1) * power),
      m: (k) => `${n(base * k * PARTY.meleeMinMul)}–${n(base * k * PARTY.meleeMaxMul)}`,
    });
  }
  if (move.dmg) return String(move.dmg);
  if (move.poke) return String(n(move.damage * power * (kit.projMul ?? 1)));
  if (move.melee && def.hit) {
    const base = def.hit.damage * (kit.meleeMul ?? 1) * power;
    return kit.grind ? `${n(base * PARTY.swingMul)} per bite` : `${n(base * PARTY.swingMul)}${move.both ? ' per hand' : ''}`;
  }
  const o = move.proj;
  if (o?.damage) {
    const trim = o.exact || UNSCALED.has(o.style ?? 'orb') ? 1 : PROJ_DAMAGE;
    return String(n(o.damage * trim * (o.exact ? 1 : (kit.projMul ?? 1) * power)));
  }
  return null;
}
