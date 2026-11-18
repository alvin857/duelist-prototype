// News and the changelog (v21), shown in the News screen; the main menu's "What's new" panel shows
// the newest WHATS_NEW versions.
//
// NEWS: newest first. Each post: { date: 'YYYY-MM-DD', title, body } (body: a string, or an array of
// paragraphs), plus until: 'YYYY-MM-DD' for an event, which shows as a date range. Leave it empty and the News tab says there's nothing yet.
export const NEWS = [
  {
    date: '2026-11-14',
    title: 'Ranked Season 1 Is Here!',
    body: [
      'Online matches against other players now count for ranked! Win to earn RP and climb from Bronze through Silver, Gold, Platinum and Diamond up to Champion. Your rank shows on your profile, and there’s a new Ranked board on the leaderboard.',
      'Season 1 runs for 8 weeks. Reach Silver to earn the Season 1 Medal charm, and Gold for the Season 1 Cape. They can only be earned this season, so get climbing!',
      'Bring a friend: the new Teams 2v2 mode lets you party up and play as one side. Create a room, pick Teams 2v2 and hit Find opponents, or jump into 2v2 Quick match.',
    ],
  },
  {
    date: '2026-11-13',
    title: 'Invite A Friend Program!',
    body: [
      'Bring a friend to Stickmen Party! Every account now has its own invite code, under Account → Account. Send your friend the code or your invite link, and they enter it when they make their account.',
      'When you and your friend both reach level 10, you each get 1,000 coins and the brand new Friendship Charm: two hearts on a string that hang off your hip and swing around as you move. Charms are a new kind of cosmetic, so it has a slot all of its own.',
      'Invite as many friends as you like: every friend who reaches level 10 with you pays out another 1,000 coins.',
    ],
  },
  {
    date: '2026-11-05',
    until: '2026-12-31',
    title: 'Killing Spree Contest On Now!',
    body: 'Get your chance to have a cosmetic of your choice added to the game! For the next two months, climb up the leaderboards and get as many kills as you possibly can to make your mark on the game! The player that places 1st on the kills leaderboard will get to imagine their very own skin or weapon, which we will add to Stickmen Party!',
  },
];

// CHANGES: newest first, [version, what changed].
export const CHANGES = [
  ['v34', 'Experimental: the menu phone is now laid out like a home screen. The season and the poll are widgets at the top, every menu is an app icon in two neat rows, and the website, itch.io and Discord links sit in a dock at the bottom. Prefer the big tiles? Turn off Settings → Video → Phone app icons.'],
  ['v33', 'New rank emblems: every ranked tier now has a metal crest with a glowing gem, and its wings grow as you climb, from Bronze’s small fins to Diamond’s crystal wings. Champion is a dark crimson crest with jagged black wings, horns and a burning red gem. The Poll tile now shows a ballot box.'],
  ['v32', 'Polls! A new limited-time Polls screen, opened from the purple Poll tile in the menu phone while a poll is running. Vote on what comes next, see the results as soon as you’ve voted, change your vote until the poll ends, and look back at past polls and their winners. The first poll is open for a week: what do you want to see next? Plus the scrolling news bar is gone from the top of the main menu.'],
  ['v31', 'The party & seasons update! Teams 2v2 online: party up with a friend and Find opponents, or try 2v2 Quick match. Teammates can’t hurt each other, get an ALLY marker, and the whole winning side shares the rewards. Ranked Season 1: win online matches against other players to earn RP and climb from Bronze to Champion, with a season Medal charm at Silver and a season Cape at Gold. Watch your friends’ online matches, send quick-chat messages in lobbies and matches, gift shop cosmetics to friends, and block or report players. New cosmetics: six more charms, emotes (press T in a match), victory poses for the results screen, and finishers that burst where your K.O.s land. Plus achievements on your profile, a daily login streak, and two new friend quests.'],
  ['v30', 'The friends update! Add friends by name or from the leaderboard, accept their requests, and see who’s online, waiting in a lobby or in a match. Friends waiting in an online lobby get a Join button that takes you straight into their room, and players who join with your invite code become your friends. Invite friends into your online room from the lobby and they get a “Join me!” card wherever they are in the game. Lobbies can now be Public, Friends or Private, the lobby browser lists your friends’ lobbies first, and the leaderboard can rank just you and your friends. Profiles show each player’s friends too. The main menu’s Menus panel is now a phone, held by a stickman (try it out, or turn it off in Settings). Plus a smoother light burst behind GO!.'],
  ['v29', 'The community update! A Discord server, linked on the main menu under stickmen.party and itch.io. The Invite A Friend program: every account has an invite code (Account tab), and when you and a friend you invited both reach level 10 you each get 1,000 coins and the Friendship Charm, the first of a new kind of cosmetic that hangs off the hip and swings as you move. Plus the Server Booster Cape for everyone boosting the Discord server.'],
  ['v28', 'Levels! Earn XP from K.O.s, wins and matches to level up, each level a little harder than the last. A new full-screen account page with a Profile tab: your level, upcoming level rewards, lifetime stats, favourite weapon and event K.O.s. Pick a profile picture: it shows in online lobbies and on your plate in matches, with your weapon’s name under your name. Tap anyone on the leaderboard to see their profile, and there’s a new Level board. Names are now up to 15 characters.'],
  ['v27', 'Livelier HP bars: hits flash and shake them, knock chips off, and the lost health drains away behind a trailing bar. The bar shifts from green to red as it drops. Falling into the water no longer sets off the K.O. blast.'],
  ['v26', 'New music for the menus and for battles, plus new sounds for menu buttons, the Play button and winning a match.'],
  ['v25', 'A cleaner match setup: the arena you pick is now the background, with simpler weapon cards and the rules tucked into their own popup.'],
  ['v24', 'The Killing Spree Contest: top the K.O.s leaderboard by the end of the year to get a skin or weapon of your own added to the game! Plus a scrolling news bar on the main menu, and the News button glows when there’s something new to read.'],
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

// Unread news: the newest post this device hasn't opened the News tab since. Works without storage
// (it just never flashes).
const READ_KEY = 'newsRead';
const newestPost = () => (NEWS[0] ? `${NEWS[0].date} ${NEWS[0].title}` : null);
export function newsUnread() {
  try { return !!NEWS[0] && localStorage.getItem(READ_KEY) !== newestPost(); } catch { return false; }
}
export function markNewsRead() {
  try { if (NEWS[0]) localStorage.setItem(READ_KEY, newestPost()); } catch { /* storage blocked */ }
}
