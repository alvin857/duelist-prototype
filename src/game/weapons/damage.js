import { PARTY } from '../constants.js';

// Damage text for the weapon descriptions (Catalog): what a move deals, in HP (fighters have 100).
// A move can state it (`dmg`, written with the move); otherwise it is worked out from the data:
//   melee swings   the weapon's hit damage × how hard the swing lands (faster hits harder,
//                  ×0.5 to ×1.7) × the kit's melee and balance multipliers: a range
//   thrusts        the thrust hitbox's damage × the balance multiplier
//   shots          the projectile's damage, trimmed like the game trims enlarged shots
const PROJ_DAMAGE = 0.85; // fx.js: shots drawn enlarged deal a little less
const UNSCALED = new Set(['weapon', 'thrust']);

const n = (v) => Math.max(1, Math.round(v * 100));

export function moveDamage(def, move) {
  if (!move || move.none) return null;
  if (move.dmg) return String(move.dmg);
  const kit = def.kit ?? {};
  const power = kit.power ?? 1;
  if (move.poke) return String(n(move.damage * power * (kit.projMul ?? 1)));
  if (move.melee && def.hit) {
    const base = def.hit.damage * (kit.meleeMul ?? 1) * power;
    const lo = n(base * PARTY.meleeMinMul), hi = n(base * PARTY.meleeMaxMul);
    return lo === hi ? String(lo) : `${lo}–${hi}`;
  }
  const o = move.proj;
  if (o?.damage) {
    const trim = o.exact || UNSCALED.has(o.style ?? 'orb') ? 1 : PROJ_DAMAGE;
    return String(n(o.damage * trim * (o.exact ? 1 : (kit.projMul ?? 1) * power)));
  }
  return null;
}
