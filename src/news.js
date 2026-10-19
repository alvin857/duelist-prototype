// News and the changelog (v21), shown in the News screen; the main menu's "What's new" panel shows
// the newest WHATS_NEW versions.
//
// NEWS: newest first. Each post: { date: 'YYYY-MM-DD', title, body } (body: a string, or an array of
// paragraphs). Leave it empty and the News tab says there's nothing yet.
export const NEWS = [];

// CHANGES: newest first, [version, what changed].
export const CHANGES = [
  ['v23', 'The Bloodlust set: three new weapons. The Rose plants roses that leap at enemies, the Claws pounce on the wounded, and the Cross marks and judges.'],
  ['v22', 'Coin packs in the shop, a new Classic crate, and coin rewards rebalanced. Battle Axe and Blades have been retired.'],
  ['v21', 'Quests: daily and weekly coins, plus special event rewards. A News screen with the full changelog, a lobby browser for online rooms, and coin rules for Instant KO and high damage.'],
  ['v20', '13 new skins, including Halloween specials: a witch’s hat, vampire fangs, a black cat tail and a Ghost Cape for 1,000 K.O.s this October. Redesigned headphones.'],
  ['v19', 'Skins! Hats, capes and gloves to wear in every match, a daily shop of discounted cards to flip, and the shop split into tabs.'],
  ['v18', 'Now called Stickmen Party! Links between stickmen.party and the itch.io page, and website tidy-ups.'],
  ['v17', 'Smarter bots that find their way between platforms, a new HUD and a kill feed. Now at stickmen.party!'],
  ['v16', 'Sign in with Google, or link Google to your existing account.'],
  ['v15', 'New settings: key rebinding, reduce flashing, FPS counter, interface size, touch options and more.'],
  ['v14', 'A new .io look: rounded panels, chunky buttons and a blue theme.'],
  ['v13', 'The Shop and its Classic box: a classic weapon you don’t own yet, every time.'],
  ['v12', 'Leaderboard for K.O.s, weapons and coins. Reworked match setup.'],
  ['v11', 'Accounts and coins: earn them against the CPU, spend them on weapons.'],
  ['v10', 'Every classic weapon reworked, with new moves, sounds and balance.'],
];

export const WHATS_NEW = 5;
