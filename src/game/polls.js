// Polls (v32): limited-time community polls, shown in the Polls screen (main menu: the "Limited
// time" button next to Play, while a poll is open). Shared by the account server (which keeps the
// votes, server/accounts.js) and the client.
//   POLLS  newest first: { id, title, desc?, options: [{ id, label, icon }], start, end } (ms, UTC).
//   A poll is open from start until end. Signed-in players vote once per poll and can change their
//   vote while it's open; the results show once you've voted, and to everyone after it closes.
// Add a new poll to the top of the list to bring polls back; closed ones stay under Past polls.

export const POLLS = [
  {
    id: 'next-2026-11',
    title: 'What do you want to see next?',
    desc: 'Help pick what comes to Stickmen Party next. The winner gets worked on first!',
    options: [
      { id: 'cosmetics', label: 'More cosmetics', icon: '🎩' },
      { id: 'balance', label: 'Better weapon balancing', icon: '⚖️' },
      { id: 'weapons', label: 'More weapon options', icon: '⚔️' },
      { id: 'events', label: 'More events', icon: '🎉' },
    ],
    start: Date.UTC(2026, 10, 17),
    end: Date.UTC(2026, 10, 24),
  },
];
export const POLL = Object.fromEntries(POLLS.map((p) => [p.id, p]));

export const pollOpen = (p, now = Date.now()) => now >= p.start && now < p.end;
export const openPolls = (now = Date.now()) => POLLS.filter((p) => pollOpen(p, now));
