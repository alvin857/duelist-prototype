// Quick-chat (v31): preset phrases for online lobbies and matches. Players send an index, never
// free text, so there's nothing to moderate. The server checks the index and rate-limits it.
export const QUICK_CHAT = [
  'GG!', 'Rematch?', 'Nice one!', 'Good luck!', 'Ready!', 'One more?',
  'Wow!', 'Oops!', 'Thanks!', 'Let’s go!', 'Well played!', 'Wait for me!',
];
export const CHAT_GAP = 1200; // ms between one player's messages
