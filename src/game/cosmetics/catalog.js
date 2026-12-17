// Cosmetics (v19): looks only, no effect on a match. Shared by the client (shop, skins, drawing)
// and the account server (prices, what can be bought, daily offers).
//   slot      hat | cape | gloves | trail | charm (one of each can be worn; v29 charms hang off the hip)
//   rarity    see RARITIES (border colour in the skins screen, shop price)
//   source    shop     won from the shop's cosmetic wheels (v35.3) and dealt in daily offers
//             october  Halloween special: as shop, but only during October (server's UTC month)
//             google   special: given to every account with Google sign-in connected
//             halloweenKos  special: given for HALLOWEEN_KOS K.O.s scored during one October
//             invite   special (v29): Invite a Friend reward (src/game/invites.js)
//             discordBoost  special (v29): worn while boosting the Discord server (server/boosters.json)
//             free     (v31) every account has it
//             season   (v31) ranked season reward (src/game/seasons.js), only during its season
//             streak   (v31) the first 7-day login streak (src/game/quests.js)
//   v31 slots that aren't drawn on the body:
//             emote     a bubble over your head on the emote key (T, or the 💬 touch button)
//             pose      your victory pose on the results screen
//             finisher  a burst where your K.O.s land
//   look      what the drawing code (draw.js) needs

import { AVATAR } from '../avatars.js';
import { INVITE_COINS, INVITE_LEVEL } from '../invites.js';
import { SEASON_COLORS, SEASON_COUNT, SEASON_DAYS, TIER, seasonAt } from '../seasons.js';

export const SLOTS = ['hat', 'cape', 'gloves', 'trail', 'charm', 'emote', 'pose', 'finisher'];
// Slots drawn on the fighter itself (the rest show elsewhere: over the head, results, K.O.s).
export const BODY_SLOTS = ['hat', 'cape', 'gloves', 'trail', 'charm'];
// The profile picture (v27, src/game/avatars.js) rides along in the outfit as looks.avatar.
export const AVATAR_SLOT = 'avatar';
export const SLOT_NAMES = { hat: 'Hats', cape: 'Capes', gloves: 'Gloves', trail: 'Trails', charm: 'Charms', emote: 'Emotes', pose: 'Victory poses', finisher: 'Finishers' };
export const SLOT_SINGULAR = { hat: 'Hat', cape: 'Cape', gloves: 'Gloves', trail: 'Trail', charm: 'Charm', emote: 'Emote', pose: 'Victory pose', finisher: 'Finisher' };

// price: coins in the shop (special: not sold).
// v35.6: rescaled (was 250 / 350 / 500 / 1000 / 2000 / 5000) so the 100-coin Basic wheel can't
// pay out more than it costs. price is each item's value: sell-back is half (market.js), market
// prices are bounded by it, and daily offers discount it.
export const RARITIES = {
  common: { name: 'Common', color: '#9aa0a8', price: 100 },
  uncommon: { name: 'Uncommon', color: '#8fe07c', price: 200 },
  rare: { name: 'Rare', color: '#2a55c9', price: 400 },
  epic: { name: 'Epic', color: '#7d3fe0', price: 800 },
  legendary: { name: 'Legendary', color: '#f5c518', price: 1600 },
  mythic: { name: 'Mythic', color: '#ff6b6b', price: 4000 },
  special: { name: 'Special', color: '#9e1b25', price: null },
};
export const RARITY_ORDER = Object.keys(RARITIES);

// Every weapon costs the same in the shop.
export const WEAPON_PRICE = 1000;

const glove = (key, name, color) => ({ key, name, slot: 'gloves', rarity: 'common', source: 'shop', look: { color } });
const charm = (key, name, rarity, kind, desc, source = 'shop') => ({ key, name, slot: 'charm', rarity, source, look: { charm: kind }, desc });
const emote = (key, name, rarity, icon, source = 'shop') => ({ key, name, slot: 'emote', rarity, source, look: { emote: icon }, desc: 'Press T in a match (or the 💬 button on touch) to show it over your head.' });
const pose = (key, name, rarity, kind, desc) => ({ key, name, slot: 'pose', rarity, source: 'shop', look: { pose: kind }, desc });
const finisher = (key, name, rarity, kind, colors, desc) => ({ key, name, slot: 'finisher', rarity, source: 'shop', look: { finisher: kind, colors }, desc });

// Ranked season rewards (v31): a medal charm (Silver) and a cape (Gold) for each season.
const seasonItems = Array.from({ length: SEASON_COUNT }, (_, i) => {
  const n = i + 1, color = SEASON_COLORS[i % SEASON_COLORS.length];
  return [
    { key: `season${n}Charm`, name: `Season ${n} Medal`, slot: 'charm', rarity: 'special', source: 'season', season: n, tier: 'silver', look: { charm: 'medal', color, n }, desc: `Reach Silver in ranked Season ${n}.` },
    { key: `season${n}Cape`, name: `Season ${n} Cape`, slot: 'cape', rarity: 'special', source: 'season', season: n, tier: 'gold', look: { cape: 'season', color, n }, desc: `Reach Gold in ranked Season ${n}.` },
  ];
}).flat();

// K.O.s (1-player and online) to score during one October for the Ghost Cape.
export const HALLOWEEN_KOS = 1000;

export const COSMETICS = [
  { key: 'crown', name: 'King’s Crown', slot: 'hat', rarity: 'mythic', source: 'shop', look: { hat: 'crown' }, desc: 'Solid gold. It catches the light.' },
  { key: 'pirateHat', name: 'Pirate Hat', slot: 'hat', rarity: 'epic', source: 'shop', look: { hat: 'pirate' } },
  { key: 'jackOLantern', name: 'Jack-o’-Lantern', slot: 'hat', rarity: 'epic', source: 'october', look: { hat: 'pumpkin' }, desc: 'The candle inside flickers.' },
  { key: 'crabHat', name: 'Crab Hat', slot: 'hat', rarity: 'rare', source: 'shop', look: { hat: 'crab' }, desc: 'It snaps now and then.' },
  { key: 'skiMask', name: 'Ski Mask', slot: 'hat', rarity: 'uncommon', source: 'shop', look: { hat: 'skiMask' } },
  { key: 'headphonesBlack', name: 'Black Headphones', slot: 'hat', rarity: 'uncommon', source: 'shop', look: { hat: 'headphones', color: '#22252e', trim: '#5b6170' } },
  { key: 'headphonesWhite', name: 'White Headphones', slot: 'hat', rarity: 'uncommon', source: 'shop', look: { hat: 'headphones', color: '#f2f4f8', trim: '#b9c0cc' } },
  { key: 'catEars', name: 'Cat Ears', slot: 'hat', rarity: 'uncommon', source: 'shop', look: { hat: 'catEars' }, desc: 'They twitch.' },
  { key: 'baseballCap', name: 'Red Baseball Cap', slot: 'hat', rarity: 'common', source: 'shop', look: { hat: 'cap', color: '#e0313b' } },
  // v20
  { key: 'starGlasses', name: 'Purple Star Glasses', slot: 'hat', rarity: 'legendary', source: 'shop', look: { hat: 'starGlasses' }, desc: 'They twinkle.' },
  { key: 'witchHat', name: 'Witch’s Hat', slot: 'hat', rarity: 'epic', source: 'october', look: { hat: 'witch' } },
  { key: 'plunger', name: 'Plunger', slot: 'hat', rarity: 'rare', source: 'shop', look: { hat: 'plunger' }, desc: 'Stuck fast. It wobbles.' },
  { key: 'vikingHelmet', name: 'Viking Helmet', slot: 'hat', rarity: 'rare', source: 'shop', look: { hat: 'viking' } },
  { key: 'chefHat', name: 'Chef Hat', slot: 'hat', rarity: 'rare', source: 'shop', look: { hat: 'chef' } },
  { key: 'wizardHat', name: 'Wizard Hat', slot: 'hat', rarity: 'rare', source: 'shop', look: { hat: 'wizard' } },
  { key: 'vampireFangs', name: 'Vampire Fangs', slot: 'hat', rarity: 'rare', source: 'october', look: { hat: 'fangs' } },
  { key: 'trafficCone', name: 'Traffic Cone', slot: 'hat', rarity: 'uncommon', source: 'shop', look: { hat: 'cone' } },
  { key: 'sprout', name: 'Sprout', slot: 'hat', rarity: 'uncommon', source: 'shop', look: { hat: 'sprout' }, desc: 'It sways as you move.' },
  { key: 'whiteGlasses', name: 'White Glasses', slot: 'hat', rarity: 'common', source: 'shop', look: { hat: 'glasses', color: '#f2f4f8' } },
  { key: 'blackGlasses', name: 'Black Glasses', slot: 'hat', rarity: 'common', source: 'shop', look: { hat: 'glasses', color: '#1d1f27' } },
  { key: 'catTail', name: 'Black Cat Tail', slot: 'cape', rarity: 'legendary', source: 'october', look: { cape: 'tail' }, desc: 'Worn in the cape slot. It swishes.' },
  { key: 'ghostCape', name: 'Ghost Cape', slot: 'cape', rarity: 'special', source: 'halloweenKos', look: { cape: 'ghost' }, desc: 'Half there. It fades in and out.' },
  { key: 'towelCape', name: 'Towel Cape', slot: 'cape', rarity: 'legendary', source: 'shop', look: { cape: 'towel' } },
  { key: 'boosterCape', name: 'Server Booster Cape', slot: 'cape', rarity: 'special', source: 'discordBoost', look: { cape: 'booster' }, desc: 'Thanks for boosting! It sparkles.' },
  { key: 'friendshipCharm', name: 'Friendship Charm', slot: 'charm', rarity: 'special', source: 'invite', look: { charm: 'friendship' }, desc: 'Two hearts on a string, hung from the hip. It swings as you move.' },
  { key: 'testerCape', name: 'Early Tester Cape', slot: 'cape', rarity: 'special', source: 'google', look: { cape: 'tester' } },
  glove('redGloves', 'Red Gloves', '#e8323c'),
  glove('blueGloves', 'Blue Gloves', '#2f6fe8'),
  glove('whiteGloves', 'White Gloves', '#f4f6fa'),
  glove('blackGloves', 'Black Gloves', '#23262f'),
  glove('pinkGloves', 'Pink Gloves', '#ff7ac0'),
  glove('purpleGloves', 'Purple Gloves', '#9a4dff'),
  glove('yellowGloves', 'Yellow Gloves', '#ffd23f'),
  // v35.5: capes and gloves across every rarity
  { key: 'heroCape', name: 'Hero Cape', slot: 'cape', rarity: 'common', source: 'shop', look: { cape: 'plain', color: '#e0313b' }, desc: 'Every hero starts somewhere.' },
  { key: 'nightCape', name: 'Midnight Cape', slot: 'cape', rarity: 'common', source: 'shop', look: { cape: 'plain', color: '#2a3350' } },
  { key: 'checkerCape', name: 'Checkered Flag', slot: 'cape', rarity: 'uncommon', source: 'shop', look: { cape: 'checker' }, desc: 'First across the line.' },
  { key: 'royalCape', name: 'Royal Cape', slot: 'cape', rarity: 'rare', source: 'shop', look: { cape: 'royal' }, desc: 'Velvet purple with an ermine trim.' },
  { key: 'galaxyCape', name: 'Galaxy Cape', slot: 'cape', rarity: 'epic', source: 'shop', look: { cape: 'galaxy' }, desc: 'A slice of night sky. The stars twinkle.' },
  { key: 'flameCape', name: 'Inferno Cape', slot: 'cape', rarity: 'legendary', source: 'shop', look: { cape: 'flame' }, desc: 'Its hem is always on fire.' },
  { key: 'auroraCape', name: 'Aurora Cape', slot: 'cape', rarity: 'mythic', source: 'shop', look: { cape: 'aurora' }, desc: 'Northern lights that never stop shifting.' },
  { key: 'cuffGloves', name: 'Two-Tone Gloves', slot: 'gloves', rarity: 'uncommon', source: 'shop', look: { color: '#2f6fe8', cuff: '#f4f6fa' } },
  { key: 'mintGloves', name: 'Mint Gloves', slot: 'gloves', rarity: 'uncommon', source: 'shop', look: { color: '#5cf2b0', cuff: '#1b8a6a' } },
  { key: 'spikeGloves', name: 'Spiked Gloves', slot: 'gloves', rarity: 'rare', source: 'shop', look: { color: '#23262f', glove: 'spikes' }, desc: 'Studded knuckles.' },
  { key: 'goldGloves', name: 'Golden Gauntlets', slot: 'gloves', rarity: 'epic', source: 'shop', look: { color: '#f5c518', glove: 'gold' }, desc: 'They glint as you swing.' },
  { key: 'flameGloves', name: 'Flame Fists', slot: 'gloves', rarity: 'legendary', source: 'shop', look: { color: '#ff7a1a', glove: 'flame' }, desc: 'Your hands are on fire. Literally.' },
  { key: 'stormGloves', name: 'Storm Fists', slot: 'gloves', rarity: 'mythic', source: 'shop', look: { color: '#7fe8ff', glove: 'storm' }, desc: 'Lightning crackles between your knuckles.' },
  // v31: more charms
  charm('starCharm', 'Lucky Star', 'epic', 'star', 'A golden star that twinkles as it swings.'),
  charm('skullCharm', 'Skull Charm', 'legendary', 'skull', 'Grins at whoever you’re fighting.'),
  charm('diceCharm', 'Lucky Dice', 'rare', 'dice', 'Rolls a new number every time it swings.'),
  charm('swordCharm', 'Tiny Sword', 'rare', 'sword', 'A sword small enough to hang off your hip.'),
  charm('bellCharm', 'Bell Charm', 'uncommon', 'bell', 'It rings with every step.'),
  charm('cloverCharm', 'Four-Leaf Clover', 'common', 'clover', 'For luck.'),
  charm('lanternCharm', 'Tavern Lantern', 'special', 'lantern', 'From over the tavern door. The light sways as you walk.', 'tale'),
  charm('streakCharm', 'Streak Flame', 'special', 'flame', 'A little flame that never goes out.', 'streak'),
  ...seasonItems,
  // v31: emotes
  emote('ggEmote', 'GG', 'common', 'GG', 'free'),
  emote('waveEmote', 'Wave', 'common', '👋'),
  emote('thumbsEmote', 'Thumbs Up', 'common', '👍'),
  emote('laughEmote', 'Laugh', 'uncommon', '😂'),
  emote('heartEmote', 'Heart', 'uncommon', '❤️'),
  emote('coolEmote', 'Cool', 'rare', '😎'),
  emote('angryEmote', 'Steaming', 'rare', '😤'),
  emote('skullEmote', 'Dead', 'epic', '💀'),
  emote('crownEmote', 'Royalty', 'legendary', '👑'),
  // v31: victory poses
  pose('cheerPose', 'Cheer', 'common', 'cheer', 'Both arms up!'),
  pose('flexPose', 'Flex', 'uncommon', 'flex', 'Show them the muscles.'),
  pose('pointPose', 'Point', 'rare', 'point', 'Straight at the camera. Who’s next?'),
  pose('bowPose', 'Take a Bow', 'rare', 'bow', 'A gracious winner.'),
  pose('dabPose', 'Dab', 'epic', 'dab', 'You know the one.'),
  // v31: finishers (a burst where your K.O.s land)
  finisher('confettiFinish', 'Confetti', 'uncommon', 'confetti', ['#ff5d8f', '#ffd23f', '#38f2ff', '#8fe07c'], 'A party popper on every K.O.'),
  finisher('heartsFinish', 'Heartbreaker', 'rare', 'hearts', ['#ff5d8f', '#ff9ac0', '#ffffff'], 'Hearts burst out where they fall.'),
  finisher('flameFinish', 'Inferno', 'epic', 'flames', ['#ffb02e', '#ff5a1f', '#ffe066'], 'A column of fire and embers.'),
  finisher('lightningFinish', 'Thunderclap', 'legendary', 'lightning', ['#fff27a', '#7fe8ff', '#ffffff'], 'Lightning and a white flash.'),
  finisher('voidFinish', 'Void', 'mythic', 'void', ['#9a4dff', '#2a1050', '#e0c8ff'], 'They vanish into the dark.'),
];
export const COSMETIC = Object.fromEntries(COSMETICS.map((c) => [c.key, c]));
export const COSMETIC_KEYS = COSMETICS.map((c) => c.key);

export const priceOf = (c) => RARITIES[c.rarity].price;

// Can it be bought (shop, daily offers) on this date?
export const inSeason = (c, date = new Date()) => c.source === 'shop' || (c.source === 'october' && date.getUTCMonth() === 9);
// Season rewards from seasons that haven't started yet stay hidden.
export const released = (c, date = new Date()) => c.source !== 'season' || c.season <= seasonAt(date.getTime()).n;
// Season rewards can only be earned during their own season.
export const earnable = (c, date = new Date()) => c.source !== 'season' || c.season === seasonAt(date.getTime()).n;
export const forSale = (c, date) => priceOf(c) != null && inSeason(c, date);
// v35.4: what can change hands between friends (gifts and trades): shop cosmetics (Halloween ones
// too, all year). Earned specials (season, Google, invite, streak, booster, free) stay put.
export const tradable = (c) => !!c && (c.source === 'shop' || c.source === 'october');
export const TRADE_MAX_ITEMS = 4; // per side

// How it's obtained, for the skins screen.
export function howToGet(c) {
  if (c.source === 'google') return 'Special: given to everyone who connects a Google account (Settings → Account).';
  if (c.source === 'invite') return `Invite a Friend: give a friend your invite code (Account tab). When you both reach level ${INVITE_LEVEL}, you each get it plus ${INVITE_COINS.toLocaleString('en-US')} coins.`;
  if (c.source === 'discordBoost') return 'Special: boost the Stickmen Party Discord server and post your player name there. Yours while you boost.';
  if (c.source === 'free') return 'Free: every signed-in account has it.';
  if (c.source === 'tale') return 'Finish the Barkeep’s Tale, all six chapters (Quests).';
  if (c.source === 'streak') return 'Login streak: claim your daily login reward 7 days in a row (Quests).';
  if (c.source === 'season') {
    const on = earnable(c);
    return `Ranked Season ${c.season}: reach ${TIER[c.tier].name} in online matches with other players${on ? ' before the season ends' : ''}. ${on ? `Only during Season ${c.season} (${SEASON_DAYS} days).` : 'That season is over; it can’t be earned any more.'}`;
  }
  if (c.source === 'halloweenKos') return `Halloween special: score ${HALLOWEEN_KOS.toLocaleString('en-US')} K.O.s during October (1-player and online games both count).`;
  const tiers = WHEEL_KEYS.filter((w) => WHEELS[w].odds.some(([r]) => r === c.rarity)).map((w) => WHEELS[w].name);
  const offers = SKIN_ODDS.some(([r]) => r === c.rarity) ? ', or find it in your daily offers' : ''; // (v35.8: no mythics)
  const wheel = tiers.length ? `win it from the ${tiers.join(' or ')} wheel in the Shop or buy it in the Market${offers}` : `buy it in the Market${offers}`;
  if (c.source === 'october') return `Halloween special, only in October: ${wheel}.`;
  return `${wheel[0].toUpperCase()}${wheel.slice(1)}.`;
}

// An outfit ({ hat, cape, gloves, trail, charm, emote, pose, finisher, avatar } of keys) with anything unknown, mis-slotted or not owned
// removed. owned: Set of keys, or null for "owns everything".
export function cleanLooks(looks, owned = null) {
  const out = {};
  if (!looks || typeof looks !== 'object') return out;
  for (const slot of SLOTS) {
    const key = looks[slot];
    const c = typeof key === 'string' ? COSMETIC[key] : null;
    if (c && c.slot === slot && (!owned || owned.has(key))) out[slot] = key;
  }
  if (typeof looks.avatar === 'string' && AVATAR[looks.avatar]) out.avatar = looks.avatar; // every account owns them all
  return out;
}

// ---- Daily offers -----------------------------------------------------------------------------
// A personal shop each day (UTC): six face-down cards, each a weapon or cosmetic the player
// doesn't own, flipped one by one to reveal it and its discount. Bigger discounts are rarer.
// Each card is dealt in steps (v20): weapon or skin (even odds), then for a skin its rarity
// (SKIN_ODDS), then an item of that rarity. Rarities with nothing left to deal are skipped.
export const OFFER_CARDS = 6;
export const DISCOUNTS = [[0.1, 36], [0.2, 27], [0.3, 19], [0.4, 12], [0.5, 6]]; // [discount, weight]
// v35.8: no mythics in daily offers (wheels and the Market only).
export const SKIN_ODDS = [['common', 35], ['uncommon', 27], ['rare', 19], ['epic', 12], ['legendary', 6]];
export const offerPrice = (base, off) => Math.round((base * (1 - off)) / 10) * 10;
export const offerDay = (date = new Date()) => date.toISOString().slice(0, 10);
export function nextOfferReset(date = new Date()) {
  const d = new Date(date);
  d.setUTCHours(24, 0, 0, 0);
  return d.getTime();
}

// rand(): [0, 1). owned: { weapons: Set, cosmetics: Set }. weaponKeys: every weapon.
export function dealOffers({ weaponKeys, owned, rand = Math.random, date = new Date() }) {
  const pick = (list) => list.splice(Math.floor(rand() * list.length), 1)[0];
  const weapons = weaponKeys.filter((k) => !owned.weapons.has(k));
  const cosmetics = COSMETICS.filter((c) => forSale(c, date) && !owned.cosmetics.has(c.key)).map((c) => c.key);
  const cards = [];
  for (let i = 0; i < OFFER_CARDS; i++) {
    let skin = rand() < 0.5;
    if (skin && !cosmetics.length) skin = false;
    if (!skin && !weapons.length) skin = true;
    if (skin && !cosmetics.length) break;
    if (!skin) { cards.push({ kind: 'weapon', key: pick(weapons), off: weighted(rand, DISCOUNTS) }); continue; }
    const rarity = weighted(rand, SKIN_ODDS.filter(([r]) => cosmetics.some((k) => COSMETIC[k].rarity === r)));
    const ofRarity = cosmetics.filter((k) => COSMETIC[k].rarity === rarity);
    const key = ofRarity[Math.floor(rand() * ofRarity.length)];
    cosmetics.splice(cosmetics.indexOf(key), 1);
    cards.push({ kind: 'cosmetic', key, off: weighted(rand, DISCOUNTS) });
  }
  return cards;
}

// A value from [[value, weight], …].
function weighted(rand, table) {
  const total = table.reduce((n, [, w]) => n + w, 0);
  let r = rand() * total;
  for (const [v, w] of table) { if ((r -= w) < 0) return v; }
  return table[table.length - 1][0];
}

// ---- Cosmetic wheels (v35.3; v35.6: three tiers over every cosmetic) ---------------------------
// Each wheel draws from every shop cosmetic, whatever its type: a spin lands on a rarity with the
// wheel's odds, then gives a random item of that rarity (duplicates possible, see market.js).
// The tiers' odds start from the old daily-offer odds (SKIN_ODDS) and shift up a rarity or two per
// tier. Each wheel costs at least 1.4× the average sell-back value of what it gives, so spinning is
// always a coin sink:
//            price  common uncommon rare  epic legendary mythic   avg sell-back   price ÷ it
//   Basic     100     70     25     4.5   0.5     –        –          71            1.41
//   Elite     500      –     35     33    20     10        2         301            1.66
//   Luxury   1500      –      –     20    40     35        5         580            2.59
// (The old per-type wheels used SKIN_ODDS: 35 / 27 / 19 / 12 / 6 / 1. v35.8: Luxury was epic 45 /
// legendary 40 / mythic 15; now rare 20 and mythic 5, epic and legendary keeping their 45:40 ratio.) Rarities with no items
// on sale right now drop off a wheel and the rest share their odds.
export const WHEELS = {
  basic: { name: 'Basic', price: 100, color: '#9aa0a8', odds: [['common', 70], ['uncommon', 25], ['rare', 4.5], ['epic', 0.5]] },
  elite: { name: 'Elite', price: 500, color: '#f5c518', odds: [['uncommon', 35], ['rare', 33], ['epic', 20], ['legendary', 10], ['mythic', 2]] },
  luxury: { name: 'Luxury', price: 1500, color: '#c8102e', odds: [['rare', 20], ['epic', 40], ['legendary', 35], ['mythic', 5]] },
};
export const WHEEL_KEYS = Object.keys(WHEELS);
// Every cosmetic a wheel can give (keys), optionally only those of the given rarities.
export const wheelItems = (date = new Date()) => COSMETICS.filter((c) => forSale(c, date)).map((c) => c.key);
// [[rarity, weight]] a wheel can land on right now.
export const wheelOdds = (wheel, date = new Date()) => {
  const items = wheelItems(date);
  return (WHEELS[wheel]?.odds ?? []).filter(([r]) => items.some((k) => COSMETIC[k].rarity === r));
};
// Of what a wheel can give, the items you don't have yet (owned: Set of keys).
export const wheelPool = (wheel, owned, date = new Date()) => {
  const rarities = new Set(wheelOdds(wheel, date).map(([r]) => r));
  return wheelItems(date).filter((k) => rarities.has(COSMETIC[k].rarity) && !owned.has(k));
};
export const wheelCount = (wheel, date = new Date()) => {
  const rarities = new Set(wheelOdds(wheel, date).map(([r]) => r));
  return wheelItems(date).filter((k) => rarities.has(COSMETIC[k].rarity)).length;
};
// Spin: { key, rarity }, or null for an empty wheel. rand(): [0, 1).
export function spinWheel(wheel, { rand = Math.random, date = new Date() } = {}) {
  const odds = wheelOdds(wheel, date);
  if (!odds.length) return null;
  const rarity = weighted(rand, odds);
  const ofRarity = wheelItems(date).filter((k) => COSMETIC[k].rarity === rarity);
  return { key: ofRarity[Math.floor(rand() * ofRarity.length)], rarity };
}

export const basePrice = (card) => (card.kind === 'weapon' ? WEAPON_PRICE : priceOf(COSMETIC[card.key]));
