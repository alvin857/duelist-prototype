// Quests (v21), shared by the Quests screen and the account server (which tracks progress and pays).
//   daily   reset every day at 00:00 UTC; 500 coins in all (v22: half of v21's)
//   weekly  reset every Monday at 00:00 UTC; 2,500 coins in all
//   kind    kos: K.O.s scored (1-player and online games)
//           wins: games won with at least WIN_ROUNDS rounds to win (classic mode)
// Games with Instant KO on count for nothing (they pay no coins either).
export const WIN_ROUNDS = 5;

export const QUESTS = {
  daily: [
    { id: 'd-kos-10', kind: 'kos', goal: 10, coins: 125 },
    { id: 'd-kos-30', kind: 'kos', goal: 30, coins: 175 },
    { id: 'd-win-1', kind: 'wins', goal: 1, coins: 200 },
  ],
  weekly: [
    { id: 'w-kos-100', kind: 'kos', goal: 100, coins: 750 },
    { id: 'w-kos-250', kind: 'kos', goal: 250, coins: 750 },
    { id: 'w-win-7', kind: 'wins', goal: 7, coins: 1000 },
  ],
};
export const QUEST_BY_ID = Object.fromEntries(Object.values(QUESTS).flat().map((q) => [q.id, q]));

export const questText = (q) => (q.kind === 'kos'
  ? `Score ${q.goal} K.O.s`
  : `Win ${q.goal === 1 ? 'a game' : `${q.goal} games`} of ${WIN_ROUNDS}+ rounds`);

// The period a date falls in, and when the next one starts (ms).
export function questPeriod(kind, date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  if (kind === 'weekly') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // back to Monday
  const next = new Date(d);
  next.setUTCDate(d.getUTCDate() + (kind === 'weekly' ? 7 : 1));
  return { id: d.toISOString().slice(0, 10), resetsAt: next.getTime() };
}
