// Quests (v21; v40: dealt from a pool), shared by the Quests screen and the account server (which
// tracks progress and pays).
//   daily   four notes every day at 00:00 UTC: one from each list of POOL.daily, 500 coins in all.
//           Claim all four and the chest opens (a classic crate; CHEST_COINS if you own every classic)
//   weekly  four notes every Monday at 00:00 UTC, 2,500 coins in all
//   Every note in a list pays the same, so whatever you're dealt (or swap to) the total doesn't change.
//   One note a day, daily or weekly, can be swapped for another from its list for free.
//   kind    what it counts:
//     kos        K.O.s (1-player and online games)
//     wins       games won with at least WIN_ROUNDS rounds to win (classic mode)
//     freshWins  the same, with a weapon you hadn't won with yet this week
//     withs      how many different weapons you've scored a K.O. with
//     invites    friends invited into your online room;  partyWins  online Teams wins with a friend
//     the rest   feats: the game engine counts them itself (Engine.feat): cat:melee / cat:ranged
//                (K.O.s by kind of weapon), airKos, lowKos, ringOuts, flawless, and the weapon tricks
//                (weapons/tricks.js): trick (any of them), trick:<which>
//   needs   the weapon it's done with: only dealt to those who own it
// Games with Instant KO on count for nothing (they pay no coins either).
export const WIN_ROUNDS = 5;

const kos = (id, goal) => ({ id, kind: 'kos', goal, text: `Score ${goal} K.O.s` });
const melee = (id, goal) => ({ id, kind: 'cat:melee', goal, text: `Score ${goal} K.O.s with melee weapons` });
const ranged = (id, goal) => ({ id, kind: 'cat:ranged', goal, text: `Score ${goal} K.O.s with ranged weapons` });
const air = (id, goal) => ({ id, kind: 'airKos', goal, text: `Score ${goal} K.O.s while you’re off the ground` });
const rings = (id, goal) => ({ id, kind: 'ringOuts', goal, text: `Knock ${goal} enemies off the arena` });
const low = (id, goal) => ({ id, kind: 'lowKos', goal, text: `Score ${goal} K.O.s with less than 30 health left` });
const flawless = (id, goal) => ({ id, kind: 'flawless', goal, text: goal === 1 ? 'Win a round without taking any damage' : `Win ${goal} rounds without taking any damage` });
const games = (n) => (n === 1 ? 'a game' : `${n} games`);
const wins = (id, goal) => ({ id, kind: 'wins', goal, text: `Win ${games(goal)} of ${WIN_ROUNDS}+ rounds` });
const withs = (id, goal) => ({ id, kind: 'withs', goal, text: `Score a K.O. with ${goal} different weapons` });
const trick = (id, needs, which, goal, text) => ({ id, kind: `trick:${which}`, needs, goal, text, trick: true });
const tricks = (id, goal) => ({ id, kind: 'trick', goal, text: `Pull off ${goal} weapon tricks`, hint: 'Press special again when it says “Again!”, or land a combo', trick: true });

// One note is dealt from each list: [coins, quests].
export const POOL = {
  daily: [
    [100, [kos('d-kos-10', 10), kos('d-kos-15', 15), melee('d-melee-8', 8), ranged('d-ranged-8', 8)]],
    [125, [kos('d-kos-30', 30), air('d-air-8', 8), rings('d-ring-5', 5), low('d-low-3', 3), flawless('d-flawless-1', 1)]],
    [125, [
      tricks('d-trick-10', 10),
      trick('d-flail', 'flail', 'fullSwing', 5, 'Flail: let go of a full swing 5 times'),
      trick('d-anchor', 'anchor', 'haul', 3, 'Anchor: haul in 3 enemies'),
      trick('d-tnt', 'pickaxe', 'tnt', 2, 'Pickaxe: bat your own TNT into someone twice'),
      trick('d-bomb', 'bomb', 'bomb', 4, 'Bomb: set off your own Mega Bomb 4 times'),
      trick('d-sword', 'sword', 'sword', 5, 'Sword: cut a crescent out of your rocket 5 times'),
      trick('d-magnet', 'magnet', 'magnet', 4, 'Magnet: swap its poles 4 times'),
      trick('d-gloves', 'boxingGloves', 'uppercut', 5, 'Boxing Gloves: land 5 uppercuts'),
      trick('d-dagger', 'dagger', 'dagger', 4, 'Dagger: step behind someone 4 times'),
      trick('d-kunai', 'kunai', 'kunai', 5, 'Kunai: teleport to your kunai 5 times'),
      trick('d-umbrella', 'umbrella', 'umbrella', 4, 'Umbrella: let off 4 Cloudbursts'),
      trick('d-guitar', 'guitar', 'guitar', 4, 'Guitar: drop the beat 4 times'),
      trick('d-brush', 'paintBrush', 'splat', 4, 'Paint Brush: burst the paint on 4 enemies'),
      trick('d-wrench', 'wrench', 'turret', 3, 'Wrench: upgrade your turret 3 times'),
      trick('d-atom', 'atom', 'fission', 2, 'Atom: split 2 enemies'),
      trick('d-snap', 'gauntlet', 'snap', 1, 'Gauntlet: use every stone, then snap'),
    ]],
    [150, [
      wins('d-win-1', 1),
      { id: 'd-fresh-1', kind: 'freshWins', goal: 1, text: `Win a game of ${WIN_ROUNDS}+ rounds with a weapon you haven’t won with this week` },
      withs('d-with-4', 4),
      { id: 'd-invite-1', kind: 'invites', goal: 1, text: 'Invite a friend into your online room' },
    ]],
  ],
  weekly: [
    [500, [kos('w-kos-150', 150), melee('w-melee-90', 90), ranged('w-ranged-90', 90)]],
    [600, [air('w-air-60', 60), rings('w-ring-40', 40), low('w-low-20', 20), flawless('w-flawless-6', 6)]],
    [600, [tricks('w-trick-60', 60), withs('w-with-12', 12)]],
    [800, [
      wins('w-win-7', 7),
      { id: 'w-fresh-4', kind: 'freshWins', goal: 4, text: `Win games of ${WIN_ROUNDS}+ rounds with 4 different weapons` },
      { id: 'w-party-3', kind: 'partyWins', goal: 3, text: 'Win 3 online Teams matches with a friend on your team' },
    ]],
  ],
};
for (const lists of Object.values(POOL)) for (const [slot, [coins, list]] of lists.entries()) for (const q of list) Object.assign(q, { slot, coins });
export const QUEST_BY_ID = Object.fromEntries(Object.values(POOL).flatMap((lists) => lists.flatMap(([, list]) => list)).map((q) => [q.id, q]));
export const questKind = (id) => (id.startsWith('w') ? 'weekly' : 'daily');
export const questTotal = (kind) => POOL[kind].reduce((n, [coins]) => n + coins, 0);

// Pick a note from list `slot`. owned: the weapons they own (a Set); skip(q): ones to leave out if
// there's anything else.
export function dealQuest(kind, slot, owned, skip = () => false, random = Math.random) {
  const can = POOL[kind][slot][1].filter((q) => !q.needs || owned.has(q.needs));
  const fresh = can.filter((q) => !skip(q));
  const from = fresh.length ? fresh : can;
  return from[Math.floor(random() * from.length)].id;
}

// The chest for claiming all four daily notes: a classic crate's worth, or coins once you own them all.
export const CHEST_CRATE = 'classic';
export const CHEST_COINS = 100;

// The Barkeep's Tale (v40): a story told one chapter at a time, once per account. Each chapter counts
// from when it's reached, and pays nothing; the last one gives TALE_CHARM.
export const TALE_CHARM = 'lanternCharm';
export const TALE = [
  { title: 'Lights out', say: 'Somebody has pinched the lantern from over my door. Make some noise, so they know you’re looking.', kind: 'kos', goal: 20, text: 'Score 20 K.O.s' },
  { title: 'Loose tongues', say: 'The regulars saw something. They only talk to winners, mind.', kind: 'wins', goal: 3, text: `Win 3 games of ${WIN_ROUNDS}+ rounds` },
  { title: 'Tricks of the trade', say: 'A thief, they say. Quick, and not above cheating. Learn a few tricks of your own.', kind: 'trick', goal: 25, trick: true, text: 'Pull off 25 weapon tricks', hint: 'Press special again when it says “Again!”, or land a combo' },
  { title: 'Over the edge', say: 'They found my door key down by the cliffs. Mind your footing. And mind theirs.', kind: 'ringOuts', goal: 15, text: 'Knock 15 enemies off the arena' },
  { title: 'Up on the roofs', say: 'Paw prints on the roof tiles! Big ones. Well, small ones. Get up there.', kind: 'airKos', goal: 20, text: 'Score 20 K.O.s while you’re off the ground' },
  { title: 'Not a scratch', say: 'You’ve got it cornered. Careful now. It scratches.', kind: 'flawless', goal: 3, text: 'Win 3 rounds without taking any damage' },
];
export const TALE_END = 'It was the cat. It’s always the cat. Here, have a lantern of your own, and the next one’s on the house.';

// Login streak (v31): claim once a day (UTC); claiming on consecutive days builds the streak, a
// missed day starts it again. Day n pays STREAK_REWARDS[(n - 1) % 7]; the first 7-day streak
// also gives the Streak Charm.
export const STREAK_REWARDS = [50, 75, 100, 150, 200, 250, 500];
export const STREAK_CHARM = 'streakCharm';
export const streakReward = (day) => STREAK_REWARDS[(Math.max(1, day) - 1) % STREAK_REWARDS.length];

// The period a date falls in, and when the next one starts (ms).
export function questPeriod(kind, date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  if (kind === 'weekly') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // back to Monday
  const next = new Date(d);
  next.setUTCDate(d.getUTCDate() + (kind === 'weekly' ? 7 : 1));
  return { id: d.toISOString().slice(0, 10), resetsAt: next.getTime() };
}

// What a 1-player match's feats (Engine.feat) may add: only kinds that exist, and never more than the
// match could hold. most: { kills, rounds, seconds }.
const KINDS = new Set([...Object.values(QUEST_BY_ID), ...TALE].map((q) => q.kind));
export function cleanFeats(feats, { kills, rounds, seconds }) {
  const out = {};
  if (!feats || typeof feats !== 'object') return out;
  let weapons = 0;
  for (const [k, n] of Object.entries(feats).slice(0, 200)) {
    if (!Number.isFinite(n) || n <= 0 || !(KINDS.has(k) || k.startsWith('with:'))) continue;
    if (k.startsWith('with:') && ++weapons > kills) continue;
    const most = k === 'flawless' ? Math.min(rounds, kills) : k.startsWith('trick') ? seconds / 1.5 : kills;
    const v = Math.floor(Math.min(n, most));
    if (v > 0) out[k] = v;
  }
  return out;
}
