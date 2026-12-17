// News and the changelog (v21), shown in the News screen; the main menu's "What's new" panel shows
// the newest WHATS_NEW versions.
//
// NEWS: newest first, one post a day (merge everything from that day into it). Each post: { date: 'YYYY-MM-DD', title, body } (body: a string, or an array of
// paragraphs), optionally list: [bullet points], plus until: 'YYYY-MM-DD' for an event, which shows as a date range. Leave it empty and the News tab says there's nothing yet.
export const NEWS = [
  {
    date: '2026-12-17',
    title: 'Meet Me at The Crooked Lantern!',
    body: 'Quests have moved into a tavern, the shop is now a market street, and 35 classic weapons have learned new tricks.',
    list: [
      'Quests: four new notes a day and four a week, with new kinds of quest. Don’t like one? Swap one a day for free.',
      'Claim all four daily notes to open the chest: a classic weapon you don’t own yet.',
      'The Barkeep’s Tale: six chapters, with the Tavern Lantern charm at the end.',
      'The shop: walk between five stalls, try cosmetics on before you buy, and open the new crates and wheels.',
      'It’s snowing at the market! The street is dressed up for winter until the end of February.',
      'Second presses: some specials can be pressed again. Your special bar says “Again!” when you can.',
      'Flail: whirl the ball, then let it fly. Anchor: chain up everyone near, then haul them in.',
      'Combos: bat your own TNT, upgrade your own turret, or use all five stones to earn The Snap.',
    ],
  },
  {
    date: '2026-12-16',
    title: 'The Garden Update!',
    body: 'Six new weapons, two new screens to play around in, and better fights all round.',
    list: [
      'The Garden set: Seed, Pitchfork, Rake, Carrot, Tomato and Vines, plus a reworked Shovel.',
      'Get them from the new Garden crate in the shop (400 coins), or buy the weapons outright.',
      'Locker room: test any weapon on a dummy before you unlock it.',
      'Fitting room: try on any skin before you equip it.',
      'Live previews when you set up a match or an online room.',
      'Tougher CPU players, cleaner melee and a smoother camera.',
      'Coins: 1-player matches now pay only when the bot has random weapons. Gun Game always pays.',
    ],
  },
  {
    date: '2026-12-09',
    title: 'The Olympus Set Arrives!',
    body: [
      'Nine new weapons, one for each of the Olympian gods! Hurl Zeus’s lightning Javelin, turn enemies to stone with Athena’s Medusa Shield, burn a beam across the map with Apollo’s Sun Disc, vanish into moonlight with Artemis’s Moonblades, drop anvils from the sky with Hephaestus’s Forge Hammer, turn shots around with Hera’s Peacock Fan, charm your foes with Aphrodite’s Mirror, reap the harvest with Demeter’s Golden Sickle, and get the party started with Dionysus’s Goblet.',
      'Every Olympus weapon has two abilities and a passive of its own. Get them from the new Olympus crate in the shop (400 coins), or buy them outright.',
    ],
  },
  {
    date: '2026-11-18',
    title: 'The Market Is Open!',
    body: [
      'Stickmen Party has a player economy! Open the new Market app on the main menu to buy cosmetics from other players, or sell your own at whatever price you like.',
      'The wheels can now give you duplicates. Keep them to sell on the Market, trade them with friends, or sell them straight back to the game for half their price.',
      'Plus 13 new cosmetics: the Hero, Midnight, Checkered Flag, Royal, Galaxy, Inferno and mythic Aurora capes, and Two-Tone, Mint, Spiked, Golden, Flame and mythic Storm gloves. And the wheels are now three: Basic (100 coins), Elite (500) and Luxury (1,500), each drawing from every cosmetic, with better odds the higher you go.',
    ],
  },
  {
    date: '2026-11-18',
    title: 'More Bloodlust Weapons!',
    body: [
      'The Bloodlust set grows by two! Blood Magic pours bloody particles from your hand: Blood Bolts that cost you 10 HP but heal you 15 when they hit, Bloodclot, a huge ball of blood that crosses the whole map and bursts into a pool, and Hemograsp, a grasping hand that holds an enemy stunned for 2 seconds.',
      'The Crimson Staff is Bloodlust’s first support weapon. Shield your nearest ally with Bloodpact, or Siphon every enemy on the map so they take 50% more damage for 5 seconds.',
      'Both share the Life Absorb passive: heal 20 for every enemy you K.O. or help K.O. Get them from the new Bloodlust crate in the shop (400 coins), or buy them outright.',
      'The shop’s Cosmetics tab is now a set of wheels. Spin one to win a cosmetic; the odds are shown on every wheel. Cosmetics can’t be bought outright any more, but they still turn up in your daily offers.',
      'New: trading! Press Trade next to a friend to swap cosmetics, and find offers in the new Trades tab. Gifts now come from your own collection: give a friend a cosmetic you own, for free.',
    ],
  },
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

// CHANGES: newest first, [version, summary, details?]. The main menu and the changelog show the summary
// (keep it short); details, [[heading, [bullet points]], ...], are listed in the changelog only.
export const CHANGES = [
  ['v40', 'Quests move into a tavern, and 35 classic weapons learn new tricks.', [
    ['The Crooked Lantern', [
      'The Quests screen is now a tavern you can walk around: two notice boards, the bar and a wall of WANTED posters.',
      'You get four daily notes and four weekly ones from a big pool. They add up to 500 coins a day and 2,500 a week, whichever you get.',
      'Swap one note a day, daily or weekly, for another that pays the same.',
      'Claim all four daily notes to open the chest. It holds a classic weapon you don’t own, or 100 coins if you own them all.',
      'New quests: weapon tricks, ring-outs, K.O.s in the air or on low health, flawless rounds, and winning with different weapons.',
      'The Barkeep’s Tale: a story in six chapters. Finish it for the Tavern Lantern charm.',
      'Your login streak is now a row of seven lanterns. Light one every day.',
    ]],
    ['Press again', [
      'Some specials can now be pressed a second time. The special bar says “Again!” while you can.',
      'Flail: Wind-Up replaces Anchor Lock. Whirl the ball, then let it fly: a longer swing hits harder, but hold on too long and you get dizzy.',
      'Anchor: Drop Anchor replaces Anchor Spin. It chains up enemies who come near; press again to haul them in. Chain Shield can lash out, harder for every shot it stopped.',
      'Dagger: hit with the dash, then appear behind your target. Kunai: teleport to one you’ve thrown. Sword: cut a crescent out of your rocket.',
      'Bomb: set off the Mega Bomb yourself. Boomerang: bend its flight. Magnet: swap its poles to blast people away. Harp: fling the Orbit Note.',
      'Guitar: Drop the Beat on enemies you’ve lifted. Umbrella: snap it shut for a Cloudburst. Light Wheels: launch into a flying kick.',
    ]],
    ['Combos', [
      'Pickaxe: hit your own blocks to send them flying. Ice Cream: shatter your own Ice Mountain. Wrench: hit your turret to upgrade it, up to level 3.',
      'Fan: blow your Tornado into a gale. Atom: shrink and enlarge the same enemy to split them. Dual Saber: deal more to enemies you’ve electrocuted.',
      'Paint Brush: hit painted enemies to burst the paint. Snowflake: three shards freeze. Rapier: a parry doubles your next Lunge.',
      'Scythe: swings reap souls that power up Soul Orb. Gauntlet: use all five stones, then The Snap takes half of everyone’s health.',
      'Portal Gun: you can go through your own portals, and they’re 1.5× bigger.',
    ]],
    ['Rewards for playing well', [
      'Axe Crash hits harder the further you fall. Lance hits harder the faster you move. Gyra-Smash ends in a slam that grows with every hit.',
      'Boots: land a Flying Kick and the next is ready sooner. Boxing Gloves: every fourth punch is an uppercut. Nunchucks: hits in a row speed you up.',
      'Katana Dash cuts everyone it passed a second time. Gun: every fifth shot is a heavy round.',
      'Bow: Arrow Rain now falls from the sky. Flashlight: Flash always blinds if you keep it on someone, and Flash and Laser last twice as long. Plasma Guns: Rapid Fire no longer roots you, and you can fly on it.',
    ]],
  ]],
  ['v39', 'The shop is now a busy village market you can walk around, with the player Market as one of its stalls.', [
    ['The new shop', [
      'Five stalls on one street: daily offers, weapons, wheels, the Market and coins. Pick a stall to run to it, or walk there yourself.',
      'Pick a cosmetic to try it on before you buy it.',
      'New crates and wheels: watch the lid fly off and the weapons rise out, or the pointer click to a stop. Press to skip ahead.',
      'The Market is now a stall in the shop. Its main menu icon still takes you straight there.',
      'What players are selling is on display at the Market stall, and you can buy the cheapest one in one press.',
    ]],
    ['Fixes', [
      'The Jack-o’-Lantern and the season medals now show up when you wear them, in matches too.',
      'Wearing a season medal no longer hides your hat.',
    ]],
  ]],
  ['v38', 'Runs smoother: lighter graphics on phones, tablets and laptops, and a smaller download.', [
    ['Performance', [
      'Matches run closer to 60 frames a second on budget phones, tablets and Chromebooks.',
      'Glowing maps such as Volcano, Space and Graveyard are much easier on your device, and look the same.',
      'Menus and the match HUD use less power.',
      'Automatic resolution: if the game runs slowly, it draws a little softer until it’s smooth again. Turn it off in Settings → Video.',
      'The first load downloads less than half as much: smaller music files, and battle music loads when you set up a match.',
    ]],
  ]],
  ['v37', 'The Garden set: six new weapons and a new Shovel. Try any weapon or skin in the new locker room and fitting room. Smarter CPU players, cleaner melee and a smoother camera.', [
    ['New: the Garden set', [
      'Seed: plant healing Sunflowers and biting Snapdragons.',
      'Pitchfork: Skewer enemies and toss them, or drop a Hay Bale for cover. Every third jab pins.',
      'Rake: pulls enemies in, and leaves a Rake Trap to step on.',
      'Carrot: Crunch to heal and speed up, or Uproot a giant carrot under an enemy. Head hits deal 40% more.',
      'Tomato: ripens in your hand for a bigger splat. Ketchup Slick and Cherry Bombs.',
      'Vines: whip, grapple and bind. Hurting bound enemies heals you.',
      'Shovel: new art and moves (Dirt Heave, Shovel Drop, Burrow), and treasure every fourth hit.',
      'Tilled soil heals your side and makes plants stronger.',
      'Garden crate in the shop: 400 coins.',
    ]],
    ['New screens', [
      'Weapons is now a locker room with a testing range: try any weapon on a dummy, even ones you haven’t unlocked.',
      'Skins is now a fitting room: try on any skin and see it in action before you equip it.',
      'Match setup and online rooms show a live preview of your match. To go back: Settings → Video → Live preview setup screens.',
      'Weapon and skin filters stay out of the way until you press Filters.',
    ]],
    ['Coins and CPU players', [
      '1-player matches pay coins only when the bot has random weapons. Gun Game always pays. XP and quests are unchanged.',
      'CPU players are tougher: they lead their shots, dodge and stay off the edges.',
    ]],
    ['Combat', [
      'Melee left clicks are cleaner: one hit per enemy per swing, for a set amount of damage.',
      'Touching someone with an idle weapon no longer hurts them.',
      'The Hoverboard really flies, in any direction.',
      'Skyfall and Uproot lock on to the enemy you aim at.',
      'Dash moves (Flying Kick, Katana Dash, Rocket Sword and more) can be steered, and stopped early with jump.',
      'Sticky Spin throws its victim where you aim.',
      'Plasma Guns, Soap, Lantern and Rose hit harder.',
      'There’s a ceiling high above every arena, and attacking upward no longer lets you climb forever.',
      'Every move’s description now says what it does and how much damage it deals.',
      'The camera is steadier and smoother.',
    ]],
    ['Fixed', [
      'TNT goes off when an enemy touches it.',
      'The Grabber reaches its target.',
      'Thrown weapons and point-blank shots hit enemies right next to you.',
      'Meditation and Bubble Shield lift you properly.',
      'Wearing the Lucky Dice charm no longer slows down the graphics.',
    ]],
  ]],
  ['v36', 'The Olympus set: nine new weapons, one for each Olympian. Javelin (Zeus): Spark Bolts that jump to a second enemy, Skyfall (a lightning strike on the spot you aim at) and Thunderclap (throw the javelin, then teleport to it); a third jump in the air. Medusa Shield (Athena): Gorgon’s Gaze turns enemies looking at you to stone, and Owl Sentinel blocks two shots before diving at an enemy; shots from the front deal half damage. Sun Disc (Apollo): a disc that curves back to you, a map-long Sunbeam through walls, and Hymn of Healing; you and nearby allies regenerate. Moonblades (Artemis): Moonlit Hunt makes you almost invisible for an ambush, and Crescent Snare pins enemies; hits from behind deal 50% more. Forge Hammer (Hephaestus): Anvil Drop (the anvil stays as a block) and Molten Forge; less knockback, and attackers get burnt. Peacock Fan (Hera): Hundred Eyes makes every enemy take 25% more damage from your side, and Peacock’s Pride sends shots back; your side takes 15% less near you. Mirror (Aphrodite): homing hearts, Enchant charms an enemy toward you, and Reflection turns shots and half of melee hits back; every third heart heals you. Golden Sickle (Demeter): Entangling Grain binds, Reap heals you by what it deals; stand still to grow healing flowers. Goblet (Dionysus): grape lobs, Wine Flood makes enemies drunk (left and right swap), and Maenad Frenzy; every K.O. or assist resets your special. New Olympus crate (400 coins).'],
  ['v35', 'More Bloodlust weapons: Blood Magic (life-draining bolts, the map-crossing Bloodclot and the grasping Hemograsp) and the Crimson Staff, a support staff that shields your allies with Bloodpact and makes every enemy take 50% more damage with Siphon. Both heal you 20 for every K.O. or assist. The Weapons screen is cleaner: full weapon art on every card that bobs gently and grows when you point at it, less clutter, and shorter, clearer ability descriptions. New Bloodlust crate (400 coins) with a bloody hand on it. Cosmetics are no longer sold outright: the Cosmetics tab has a wheel for each type (hats 800, emotes 700, finishers 650, capes 600, charms 500, victory poses 400, gloves 300 coins a spin) with the daily offers’ rarity odds. New Market (main menu): buy and sell cosmetics with other players (10% market fee), and sell any cosmetic back for half its price. Wheels can now give duplicates. 13 new capes and gloves across every rarity. The per-type wheels are now three wheels over every cosmetic: Basic (100 coins), Elite (500) and Luxury (1,500), with better odds at each tier; cosmetic values were rescaled to match (common 100 up to mythic 4,000). Trade cosmetics with friends (Friends → Trade, and a Trades tab); gifts now hand over a cosmetic you own instead of buying one. Shots now pass through weapons, so you can no longer block them with your weapon (the Laser Sword and the enlarged Shield still reflect them, and the Lollipop still catches them for its Sugar Shot).'],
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
