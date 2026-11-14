// Game modes.
//   classic   duels as in the original: win a round by being the last one standing, first to
//             `winScore` rounds wins the match (you pick your weapons).
//   gunGame   everyone climbs the same weapon ladder: each K.O. you score (including knocking
//             someone into the water shortly after hitting them) swaps you to the next weapon on
//             the spot. A K.O. with the last weapon wins the match. No rounds: K.O.'d fighters
//             respawn after RESPAWN_TIME s, invulnerable for a moment.
export const GAME_MODES = {
  classic: { name: 'Classic' },
  gunGame: { name: 'Gun Game' },
};
export const GAME_MODE_KEYS = Object.keys(GAME_MODES);
// Online rooms also have Teams (v31): classic rules, two sides of up to two, no friendly fire.
export const ONLINE_MODES = { ...GAME_MODES, teams: { name: 'Teams 2v2' } };

// From long range to close quarters, ending on the Dagger like the knife in the classic mode.
export const GUN_LADDER = ['gun', 'bazooka', 'crossbow', 'bow', 'plasmaGuns', 'kunai', 'boomerang', 'spear', 'katana', 'dagger'];

// How long after a hit a K.O. without an attacker (a ring-out) still credits the hitter (s).
export const CREDIT_WINDOW = 5;

// Gun Game respawn delay (s).
export const RESPAWN_TIME = 2;
