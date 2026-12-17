// v11 player accounts, served by the game server under /api (JSON over HTTP, CORS open so the
// itch.io build, which runs on itch's own domain, can reach it).
//   Storage: one JSON file (ACCOUNTS_FILE, default server/data/accounts.json), rewritten
//   atomically a moment after each change. Passwords are scrypt-hashed; sessions are random bearer
//   tokens (stored hashed), sent in the Authorization header because itch.io embeds the game in a
//   cross-site iframe where cookies are unreliable.
//   Coins are paid by the server: the client opens a bot match (/api/match/start), and reports its
//   stats when it ends; the server caps them by the real time elapsed and applies the economy rules.
//   Leaderboard (v12): /api/leaderboard ranks accounts by K.O.s (bot games and online), weapons
//   owned and coins.
//   Account management (v15): /api/password, /api/logout-all and /api/delete, each confirmed with
//   the current password (or, v16, a fresh Google sign-in for a Google account).
//   Google sign-in (v16, google.js): /api/google signs in with a Google ID token, creating the
//   account (after the player picks a name) the first time; /api/google/link adds Google to an
//   existing account. Accounts store only Google's stable user id (sub).
//   Cosmetics (v19, src/game/cosmetics/catalog.js): /api/buy buys a weapon or cosmetic at full
//   price, /api/equip wears one, /api/offers is the player's own daily shop (six face-down cards,
//   flipped with /api/offers/flip, bought with /api/offers/buy). Accounts with Google connected get
//   the Early Tester Cape; HALLOWEEN_KOS K.O.s in one October (v20, counted in u.halloween) earn the
//   Ghost Cape.
//   Quests (v21, src/game/quests.js): K.O.s and 5+ round wins count towards the daily and weekly
//   quests (u.quests); /api/quests lists them with the special-event rewards, /api/quests/claim
//   pays a finished one. Bot matches report their rules: Instant KO pays nothing and counts for
//   nothing, damage above ×1 pays half.
//   Buying coins (v22, payments.js): /api/coins/checkout opens a Stripe Checkout for a coin pack;
//   /api/stripe/webhook (signed by Stripe) adds the coins, once per session (db.payments), and
//   takes them back when the payment is refunded or disputed (given back if a dispute is won).
//   Admin players (adminplayers.json, a list of account names): may turn on "All weapons" in an
//   online room they host, which lets everyone in it pick any weapon. Re-read on every join.
//   Levels and profiles (v27, src/game/levels.js): K.O.s, wins and finished matches pay XP
//   (u.xp); u.stats keeps lifetime numbers (matches, wins, online / 1-player K.O.s, time played,
//   coins earned, quests), u.events K.O.s per event (halloween2026, …) and u.weaponKos K.O.s per
//   weapon. GET /api/profile?name= is anyone's public profile (leaderboard clicks); the
//   leaderboard ranks levels too. The profile picture is looks.avatar (/api/equip, slot avatar).
//   Names: 3–15 characters since v27 (older 16-character names keep working). New names go through
//   the profanity filter (src/game/profanity.js).
//   Invite a Friend (v29, src/game/invites.js): every account gets an invite code (u.invite). A
//   player below INVITE_LEVEL redeems a friend's code once (/api/invite/redeem; u.invitedBy, the
//   friend's u.invitees); when both reach INVITE_LEVEL each gets INVITE_COINS and the Friendship
//   Charm (u.inviteDone on the invited player marks the pair paid). Checked in grant().
//   Friends (v30): u.friends (account keys), u.friendIn (requests to this account) and u.friendOut
//   (requests it sent). GET /api/friends lists them with each friend's status: in an online room
//   (the game server tells us, setRoomLookup), online (any signed-in API call in the last 2
//   minutes; the client polls /api/friends while the game is open) or offline. POST
//   /api/friends/{add,accept,decline,cancel,remove} { name }. Adding someone who already asked
//   you accepts at once. Using an invite code makes the two players friends.
//   Room invites (v30): POST /api/friends/invite { name } (or { all: true }: every online friend)
//   invites friends into the lobby you're in; they get a "join me" card (friendsView().invites,
//   kept in memory for INVITE_TTL), dismissed with /api/friends/dismiss { name }. The leaderboard
//   also ranks you among your friends (friendBoards), and the lobby browser lists rooms your
//   friends are in (friendsOf, used by the game server).
//   Discord boosters (v29): account names listed in boosters.json wear the Server Booster Cape;
//   it's taken back when the name leaves the list. Re-read at most every 30 s.
//   v31 Party & Seasons:
//   Block and report: POST /api/friends/{block,unblock} { name }. A blocked player can't friend
//   you, invite you, join or watch your rooms, and their quick-chat doesn't reach you (the game
//   server asks blocks()). POST /api/report { name, reason, note } appends to REPORTS_FILE
//   (default reports.jsonl next to the accounts file), a few per day per account.
//   Gifts: POST /api/gift/check { key } (which friends already own it), /api/gift { name, key }
//   hands one of your own tradable cosmetics to a friend (v35.4: free, and you lose it); they see it
//   in friendsView().gifts until /api/gift/seen.
//   Market (v35.5, src/game/market.js): POST /api/sell { key } sells a copy back; GET /api/market,
//   POST /api/market/{list { key, price }, buy { id, price }, cancel { id }, seen}.
//   Trades (v35.4): POST /api/trade/items { name }, /api/trade/send { name, give, want },
//   /api/trade/{accept,decline,cancel} { id }; open trades are in friendsView().trades.
//   Ranked seasons (src/game/seasons.js): u.ranked = { season, rp, peak, games, wins }, reset when
//   a new season starts (the old one goes to u.seasonHistory). creditRanked() is called by the
//   game server after rated online matches; season rewards are granted on reaching their tier.
//   Achievements (src/game/achievements.js) are worked out from the account in profileOf.
//   Login streak: POST /api/streak/claim once a UTC day (questsView().streak).
//   v40: four notes a day and four a week dealt from a pool (u.quests[kind].deal), one free swap a day
//   (/api/quests/swap), a chest for claiming the day's four (/api/quests/chest) and the Barkeep's Tale
//   (u.tale, /api/quests/tale). Feats (weapon tricks, ring-outs, …) come from the engine: creditFeats.
//   Friend quests: invites (friendAction invite) and partyWins (creditWin with a friend teammate).
//   Polls (v32, src/game/polls.js): db.polls = { pollId: { accountKey: optionId } }. GET
//   /api/polls lists the polls that have started (open ones and past ones), with your vote and,
//   once you've voted or the poll has closed, the counts. POST /api/polls/vote { id, option }
//   votes (or changes your vote) while the poll is open.
//   Roles (v36): adminplayers.json and testers.json (account names, re-read at most every 30 s)
//   tag accounts as admin / tester (u → roleTags: shown on profiles, in lobbies, on the leaderboard).
//   Admins review reports: GET /api/admin/reports (newest first, with each one's review), POST
//   /api/admin/reports/review { id, status: 'open' | 'resolved' | 'dismissed' } (db.reportReviews).
//   Testers have endless coins (topped up to TESTER_COINS) and play in a sandbox: the first time an
//   account is a tester its real coins and items are put aside (u.testerStash), and at every update
//   (UPDATE: the deployed git commit) its items go back to a fresh account's. Taken off the list,
//   the account gets its real things back. Testers aren't on the leaderboard, and can't move items
//   or coins to other players (market, gifts, trades).
//   Players online (v36): every open game sends POST /api/hello { id (random, per tab), site: 'web'
//   | 'itch' } about every 30 s while it's visible; GET /api/admin/online counts the tabs heard from
//   in the last ONLINE_WINDOW, by site (admins only). A tab keeps its id across reloads
//   (sessionStorage) and sends POST /api/bye { id } as it closes, so neither inflates the count.
//   PLAYTEST=1 (the cloudflared host): nobody signs in, everyone is the admin account, which owns
//   every weapon.
import { execSync } from 'node:child_process';
import { createHash, createPublicKey, randomBytes, scrypt, timingSafeEqual, verify as verifySignature } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { BOX_COST, COIN_PACKS, CRATES, STARTER_WEAPONS, cratePool, matchCoins } from '../src/game/economy.js';
import { LISTING_DAYS, MARKET_LEVEL, MAX_LISTINGS, priceRange, sellValue, sellable, sellerGets } from '../src/game/market.js';
import { createCheckout, paymentsOn, verifyWebhook } from './payments.js';
import { WEAPONS, WEAPON_KEYS } from '../src/game/weapons/index.js';
import { COSMETIC, COSMETICS, COSMETIC_KEYS, HALLOWEEN_KOS, SLOTS, TRADE_MAX_ITEMS, WEAPON_PRICE, WHEELS, basePrice, cleanLooks, dealOffers, forSale, nextOfferReset, offerDay, offerPrice, priceOf, spinWheel, tradable } from '../src/game/cosmetics/catalog.js';
import { GOOGLE_CLIENT_ID, verifyGoogleToken } from './google.js';
import { CHEST_COINS, CHEST_CRATE, POOL, QUEST_BY_ID, STREAK_CHARM, STREAK_REWARDS, TALE, TALE_CHARM, WIN_ROUNDS, cleanFeats, dealQuest, questKind, questPeriod, streakReward } from '../src/game/quests.js';
import { SEASON_REWARDS, TIER, TIERS, rpChange, seasonAt, tierOf } from '../src/game/seasons.js';
import { ACHIEVEMENTS, unlocked } from '../src/game/achievements.js';
import { POLL, POLLS, pollOpen } from '../src/game/polls.js';
import { XP, levelInfo, matchXp } from '../src/game/levels.js';
import { AVATAR } from '../src/game/avatars.js';
import { PROFANE_NAME, isProfane } from '../src/game/profanity.js';
import { CODE_CHARS, CODE_LEN, INVITE_CHARM, INVITE_COINS, INVITE_LEVEL, cleanCode } from '../src/game/invites.js';

const scryptAsync = promisify(scrypt);
export const PLAYTEST = /^(1|true|yes)$/i.test(process.env.PLAYTEST ?? '');
const FILE = process.env.ACCOUNTS_FILE || join(dirname(fileURLToPath(import.meta.url)), 'data', 'accounts.json');
const MAX_SESSIONS = 10;
const MATCH_TTL = 3 * 3600e3;
const ADMIN_PLAYERS = process.env.ADMIN_PLAYERS_FILE || join(dirname(fileURLToPath(import.meta.url)), 'adminplayers.json');
const BOOSTERS = process.env.BOOSTERS_FILE || join(dirname(fileURLToPath(import.meta.url)), 'boosters.json');
const REPORTS = process.env.REPORTS_FILE || join(dirname(FILE), 'reports.jsonl');
const TESTERS = process.env.TESTERS_FILE || join(dirname(fileURLToPath(import.meta.url)), 'testers.json');
const TESTER_COINS = 1_000_000_000;
// The update this server runs (testers' sandboxes reset when it changes): UPDATE_ID, else the git
// commit, else the package version.
const UPDATE = process.env.UPDATE_ID || (() => {
  try { return execSync('git rev-parse HEAD', { cwd: dirname(fileURLToPath(import.meta.url)), stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* not a checkout */ }
  try { return JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8')).version; } catch { return 'dev'; }
})();
const FREE_ITEMS = COSMETICS.filter((c) => c.source === 'free').map((c) => c.key);
const NAME_RE = /^[A-Za-z0-9_]{3,15}$/;
const NAME_RULE = 'Name: 3–15 letters, digits or _';

const ADMIN = { name: 'admin', admin: true, coins: null, owned: WEAPON_KEYS, cosmetics: COSMETIC_KEYS, equipped: {}, profile: null };

// ---- Store -------------------------------------------------------------------------------------
// payments: Stripe session id → { user, coins, cents, at, pi (payment intent), removed (coins due
// back after refunds / disputes), taken (coins actually removed) }
let db = { users: {}, payments: {}, reportReviews: {} };
if (existsSync(FILE)) {
  try { db = JSON.parse(readFileSync(FILE, 'utf8')); db.users ??= {}; db.payments ??= {}; db.polls ??= {}; db.reportReviews ??= {}; } catch (e) { console.error(`accounts: could not read ${FILE}:`, e.message); process.exit(1); }
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = null;
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(`${FILE}.tmp`, JSON.stringify(db));
  renameSync(`${FILE}.tmp`, FILE);
}
function persist() {
  if (!saveTimer) saveTimer = setTimeout(save, 250);
}
// Weapons taken out of the game (v22: Battle Axe, Blades) leave every account and its daily offers.
{
  let changed = false;
  for (const u of Object.values(db.users)) {
    const owned = (u.owned ?? []).filter((k) => WEAPONS[k]);
    if (owned.length !== (u.owned ?? []).length) { u.owned = owned; changed = true; }
    if (u.offers?.cards?.some((c) => c.kind === 'weapon' && !WEAPONS[c.key])) {
      u.offers.cards = u.offers.cards.filter((c) => c.kind !== 'weapon' || WEAPONS[c.key]);
      changed = true;
    }
  }
  if (changed) persist();
}

// v27: accounts from before levels start with XP for the K.O.s they already have, and October's
// count (u.halloween) is kept for good as an event total.
{
  let changed = false;
  for (const u of Object.values(db.users)) {
    if (!Number.isFinite(u.xp)) { u.xp = (u.kills ?? 0) * XP.ko; changed = true; }
    if (u.halloween?.kos) {
      const k = `halloween${u.halloween.year}`;
      u.events ??= {};
      if ((u.events[k] ?? 0) < u.halloween.kos) { u.events[k] = u.halloween.kos; changed = true; }
    }
  }
  if (changed) persist();
}

// A restart (deploy.sh, systemd) doesn't lose the last changes: save them before exiting.
for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => { if (saveTimer) save(); process.exit(0); });

const sha = (s) => createHash('sha256').update(s).digest('hex');
// Gifts an account qualifies for (granted whenever the account is looked at).
function grant(u) {
  u.cosmetics ??= [];
  testerSandbox(u);

  if (u.google && !u.cosmetics.includes('testerCape')) { u.cosmetics.push('testerCape'); persist(); }
  if (halloweenKos(u) >= HALLOWEEN_KOS && !u.cosmetics.includes('ghostCape')) { u.cosmetics.push('ghostCape'); persist(); }
  const boosting = boosters().has(u.name.toLowerCase());
  if (boosting !== u.cosmetics.includes('boosterCape')) {
    u.cosmetics = boosting ? [...u.cosmetics, 'boosterCape'] : u.cosmetics.filter((k) => k !== 'boosterCape');
    persist();
  }
  checkInvites(u);
  for (const k of FREE_ITEMS) if (!u.cosmetics.includes(k)) { u.cosmetics.push(k); persist(); }
  seasonRewards(u);
}

// Lists of account names (boosters.json, adminplayers.json, testers.json), lower-cased and cached
// for 30 s. A missing file lists nobody.
const nameLists = new Map(); // file → { at, names }
function namesIn(file) {
  const hit = nameLists.get(file);
  if (hit && Date.now() - hit.at < 30e3) return hit.names;
  let names = new Set();
  try {
    const list = JSON.parse(readFileSync(file, 'utf8'));
    if (Array.isArray(list)) names = new Set(list.filter((n) => typeof n === 'string').map((n) => n.toLowerCase()));
  } catch { /* no file: nobody */ }
  nameLists.set(file, { at: Date.now(), names });
  return names;
}
// Discord server boosters (boosters.json: account names).
const boosters = () => namesIn(BOOSTERS);

// ---- Roles (v36) -------------------------------------------------------------------------------
const isAdmin = (u) => !!u?.name && namesIn(ADMIN_PLAYERS).has(u.name.toLowerCase());
const isTester = (u) => !!u?.name && namesIn(TESTERS).has(u.name.toLowerCase());
// The tags an account wears: ['admin'], ['tester'] or both.
export function roleTags(u) {
  const out = [];
  if (isAdmin(u)) out.push('admin');
  if (isTester(u)) out.push('tester');
  return out;
}
const STASHED = ['coins', 'owned', 'cosmetics', 'extra', 'equipped'];
// Testers: endless coins, and items that start over at every update (their real ones kept aside).
function testerSandbox(u) {
  if (isTester(u)) {
    if (u.testerUpdate !== UPDATE) {
      if (!u.testerStash) u.testerStash = Object.fromEntries(STASHED.map((k) => [k, structuredClone(u[k] ?? null)]));
      u.owned = [...STARTER_WEAPONS];
      u.cosmetics = [];
      u.extra = {};
      u.equipped = {};
      u.testerUpdate = UPDATE;
      boardCache = null;
      persist();
    }
    if (u.coins !== TESTER_COINS) { u.coins = TESTER_COINS; persist(); }
  } else if (u.testerStash) {
    for (const k of STASHED) { if (u.testerStash[k] === null) delete u[k]; else u[k] = u.testerStash[k]; }
    u.cosmetics ??= [];
    u.owned ??= [...STARTER_WEAPONS];
    u.coins ??= 0;
    delete u.testerStash;
    delete u.testerUpdate;
    boardCache = null;
    persist();
  }
}

// ---- Friends (v30) -----------------------------------------------------------------------------
const MAX_FRIENDS = 100;
const MAX_PENDING = 50;
const ONLINE_FOR = 2 * 60e3;
const seen = new Map(); // account key → last signed-in API call (ms), not saved
// v36.1: when an account was last online (u.lastSeen, ms), saved so it outlives restarts; admins see
// it on profiles. Kept fresh in memory on every signed-in call and hello, written at most once a
// minute per account.
const LAST_SEEN_SAVE = 60e3;
function touch(u) {
  const now = Date.now();
  seen.set(keyOf(u), now);
  const due = !u.lastSeenSaved || now - u.lastSeenSaved > LAST_SEEN_SAVE;
  u.lastSeen = now;
  if (due) { u.lastSeenSaved = now; persist(); }
}
let roomOf = () => null;
const INVITE_TTL = 3 * 60e3;
const roomInvites = new Map(); // account key → [{ from (key), code, at }]
// Account keys of the friends of a websocket player's account (lobby browser).
export function friendsOf(token) {
  const u = accountFor(token);
  return new Set(u?.friends ?? []);
}
// v31: whether either account has blocked the other.
export function blocks(a, b) {
  if (!a || !b || a === b) return false;
  return (a.blocked ?? []).includes(keyOf(b)) || (b.blocked ?? []).includes(keyOf(a));
}
function invitesFor(u) {
  const k = keyOf(u);
  const now = Date.now();
  const list = (roomInvites.get(k) ?? []).filter((i) => now - i.at < INVITE_TTL && roomOf(i.from)?.code === i.code && db.users[i.from] && (u.friends ?? []).includes(i.from) && !blocks(u, db.users[i.from]));
  if (list.length) roomInvites.set(k, list); else roomInvites.delete(k);
  return list.map((i) => ({ ...person(db.users[i.from]), code: i.code, at: i.at }));
}
// The game server's lookup: account key → { code, state ('lobby' | 'game'), open (can be joined) } or null.
export function setRoomLookup(fn) { roomOf = fn; }

const keyOf = (u) => u.name.toLowerCase();
const without = (list, k) => (list ?? []).filter((x) => x !== k);
function unlink(a, b) {
  if (!a || !b) return;
  const ka = keyOf(a), kb = keyOf(b);
  for (const f of ['friends', 'friendIn', 'friendOut']) { a[f] = without(a[f], kb); b[f] = without(b[f], ka); }
  db.trades = (db.trades ?? []).filter((t) => !((t.from === ka && t.to === kb) || (t.from === kb && t.to === ka))); // v35.4
}

// ---- v35.4: trades between friends (cosmetics only) ------------------------------------------
// db.trades: [{ id, from, to, give: [keys from gives], want: [keys from gets], at }]. The receiver
// accepts or declines, the sender can cancel; offers lapse after TRADE_TTL. Everything is checked
// again on accept (both still friends, both still own what they're giving, neither already has
// what they'd get), then the items swap in one go.
const TRADE_TTL = 7 * 864e5;
const TRADE_MAX_OUT = 5; // offers one player can have waiting
const TRADE_MAX_IN = 10;
const ownsC = (u, k) => (u.cosmetics ?? []).includes(k);
// Take a cosmetic off an account (and off the fighter, if worn).
function loseCosmetic(u, k) {
  u.cosmetics = without(u.cosmetics, k);
  for (const [slot, v] of Object.entries(u.equipped ?? {})) if (v === k) delete u.equipped[slot];
}
// v35.5: duplicates. u.cosmetics stays the list of items owned (one entry each); u.extra counts the
// copies beyond the first ({ key: n }). copiesOf / addCopy / takeCopy are the only ways in and out.
const extraOf = (u) => Object.fromEntries(Object.entries(u.extra ?? {}).filter(([k, n]) => n > 0 && COSMETIC[k]));
const copiesOf = (u, k) => (ownsC(u, k) ? 1 + (u.extra?.[k] ?? 0) : 0);
function addCopy(u, k) {
  u.cosmetics ??= [];
  if (!ownsC(u, k)) u.cosmetics.push(k);
  else { u.extra ??= {}; u.extra[k] = (u.extra[k] ?? 0) + 1; }
}
// Take one copy away; the last one leaves the collection (and comes off the fighter). Returns false
// if there was none.
function takeCopy(u, k) {
  if (!ownsC(u, k)) return false;
  if ((u.extra?.[k] ?? 0) > 0) { u.extra[k]--; if (!u.extra[k]) delete u.extra[k]; } else loseCosmetic(u, k);
  return true;
}
function liveTrades() {
  const now = Date.now();
  db.trades = (db.trades ?? []).filter((t) => now - t.at < TRADE_TTL && db.users[t.from] && db.users[t.to]);
  return db.trades;
}
// Why a trade can't go through right now, or null.
function tradeProblem(t) {
  const a = db.users[t.from], b = db.users[t.to];
  if (!a || !b) return 'That player is gone';
  if (!(a.friends ?? []).includes(t.to)) return 'You’re not friends any more';
  if (blocks(a, b)) return 'This trade can’t happen';
  if (![...t.give, ...t.want].every((k) => tradable(COSMETIC[k]))) return 'Something in this trade can’t be traded';
  if (!t.give.every((k) => ownsC(a, k))) return `${a.name} no longer has everything they offered`;
  if (!t.want.every((k) => ownsC(b, k))) return `${b.name} no longer has everything asked for`;
  return null; // (v35.5: duplicates are fine)
}
// ---- v35.5: the marketplace -------------------------------------------------------------------
// db.market: { listings: [{ id, seller, key, price, at }], sales: [{ key, price, at }] }. A listed
// copy is held by the market (it's out of the seller's collection) until it sells, is taken down,
// or lapses after LISTING_DAYS (then it goes back to the seller).
function liveListings() {
  db.market ??= { listings: [], sales: [] };
  const now = Date.now(), ttl = LISTING_DAYS * 864e5;
  const lapsed = db.market.listings.filter((l) => now - l.at >= ttl || !db.users[l.seller]);
  if (lapsed.length) {
    for (const l of lapsed) if (db.users[l.seller]) addCopy(db.users[l.seller], l.key);
    db.market.listings = db.market.listings.filter((l) => !lapsed.includes(l));
    persist();
  }
  return db.market.listings;
}
// Per item: the cheapest few listings and how many there are, plus recent sale prices.
function marketView(u) {
  const listings = liveListings();
  const me = u ? keyOf(u) : null;
  const items = {};
  for (const l of [...listings].sort((a, b) => a.price - b.price || a.at - b.at)) {
    const it = (items[l.key] ??= { count: 0, listings: [] });
    it.count++;
    if (it.listings.length < 8) it.listings.push({ id: l.id, price: l.price, seller: db.users[l.seller]?.name ?? '?', mine: l.seller === me });
  }
  const week = Date.now() - 7 * 864e5;
  for (const sale of db.market.sales) {
    if (sale.at < week) continue;
    const it = (items[sale.key] ??= { count: 0, listings: [] });
    (it.recent ??= []).push(sale.price);
  }
  for (const it of Object.values(items)) {
    if (!it.recent) continue;
    const r = it.recent.slice(-20);
    it.sold = it.recent.length; // sales in the last 7 days
    it.last = r[r.length - 1];
    it.avg = Math.round(r.reduce((n, x) => n + x, 0) / r.length);
    delete it.recent;
  }
  return {
    items,
    mine: u ? listings.filter((l) => l.seller === me).map((l) => ({ id: l.id, key: l.key, price: l.price, at: l.at })) : [],
    sold: u ? (u.marketSold ?? []).slice().reverse() : [],
    unseen: u ? (u.marketSold ?? []).filter((x) => x.at > (u.marketSeen ?? 0)).length : 0,
    level: u ? levelOf(u) : 0,
  };
}

// Trades as one player sees them: give / get from their side.
function tradesView(u) {
  const me = keyOf(u);
  const view = (t, out) => ({ id: t.id, with: db.users[out ? t.to : t.from].name, give: out ? t.give : t.want, get: out ? t.want : t.give, at: t.at, ok: !tradeProblem(t) });
  const list = liveTrades();
  return { incoming: list.filter((t) => t.to === me).map((t) => view(t, false)), outgoing: list.filter((t) => t.from === me).map((t) => view(t, true)) };
}
function befriend(a, b) {
  unlink(a, b);
  a.friends = [...(a.friends ?? []), keyOf(b)];
  b.friends = [...(b.friends ?? []), keyOf(a)];
  persist();
}
function presence(f) {
  const k = keyOf(f);
  const r = roomOf(k);
  if (r) return { status: r.state === 'game' ? 'playing' : 'lobby', room: r.open ? r.code : null, watch: r.watch ? r.code : null };
  const t = seen.get(k);
  return { status: t && Date.now() - t < ONLINE_FOR ? 'online' : 'offline', seen: t ?? null };
}
const ORDER = { lobby: 0, playing: 1, online: 2, offline: 3 };
const person = (f) => ({ name: f.name, avatar: AVATAR[f.equipped?.avatar] ? f.equipped.avatar : null, level: levelOf(f) });
function friendsView(u) {
  const list = (key) => (u[key] ?? []).map((k) => db.users[k]).filter(Boolean);
  return {
    friends: list('friends').map((f) => ({ ...person(f), ...presence(f) })).sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name)),
    incoming: list('friendIn').map(person),
    outgoing: list('friendOut').map(person),
    invites: invitesFor(u),
    blocked: list('blocked').map(person),
    gifts: (u.giftsIn ?? []).filter((g) => !g.seen && COSMETIC[g.key]).map((g) => ({ from: db.users[g.from]?.name ?? g.fromName ?? 'A friend', key: g.key, at: g.at })),
    trades: tradesView(u),
    max: MAX_FRIENDS,
  };
}
// One friends-list change; returns an error message, or null when done.
function friendAction(u, action, name) {
  const t = db.users[name.toLowerCase()];
  if (!t) return 'No player with that name';
  if (t === u) return 'That’s you!';
  const me = keyOf(u), them = keyOf(t);
  const friends = (u.friends ?? []).includes(them);
  if (action === 'block') {
    unlink(u, t);
    u.blocked = [...without(u.blocked, them), them].slice(-500);
    roomInvites.set(me, (roomInvites.get(me) ?? []).filter((i) => i.from !== them));
    roomInvites.set(them, (roomInvites.get(them) ?? []).filter((i) => i.from !== me));
    persist();
    return null;
  }
  if (action === 'unblock') {
    u.blocked = without(u.blocked, them);
    persist();
    return null;
  }
  if ((u.blocked ?? []).includes(them) && ['add', 'accept', 'invite'].includes(action)) return `You blocked ${t.name}: unblock them first`;
  if ((t.blocked ?? []).includes(me) && ['add', 'accept', 'invite'].includes(action)) return `You can’t ${action === 'invite' ? 'invite' : 'add'} ${t.name}`;
  if (action === 'add') {
    if (friends) return `You’re already friends with ${t.name}`;
    if ((u.friendIn ?? []).includes(them)) action = 'accept'; // they asked first
    else {
      if ((u.friendOut ?? []).includes(them)) return `Request already sent to ${t.name}`;
      if ((u.friends ?? []).length >= MAX_FRIENDS) return `Your friends list is full (${MAX_FRIENDS})`;
      if ((u.friendOut ?? []).length >= MAX_PENDING) return 'Too many requests waiting: cancel some first';
      if ((t.friendIn ?? []).length >= MAX_PENDING) return `${t.name} has too many requests waiting`;
      u.friendOut = [...(u.friendOut ?? []), them];
      t.friendIn = [...(t.friendIn ?? []), me];
      persist();
      return null;
    }
  }
  if (action === 'accept') {
    if (!(u.friendIn ?? []).includes(them)) return `No request from ${t.name}`;
    if ((u.friends ?? []).length >= MAX_FRIENDS) return `Your friends list is full (${MAX_FRIENDS})`;
    if ((t.friends ?? []).length >= MAX_FRIENDS) return `${t.name}’s friends list is full`;
    befriend(u, t);
    return null;
  }
  if (action === 'invite') {
    if (!friends) return `${t.name} isn’t your friend`;
    const r = roomOf(me);
    if (!r || r.state !== 'lobby') return 'Join or create an online room first';
    const list = (roomInvites.get(them) ?? []).filter((i) => i.from !== me);
    roomInvites.set(them, [...list, { from: me, code: r.code, at: Date.now() }].slice(-5));
    questProgress(u, { invites: 1 }); // v31 friend quest
    return null;
  }
  if (action === 'dismiss') {
    roomInvites.set(me, (roomInvites.get(me) ?? []).filter((i) => i.from !== them));
    return null;
  }
  if (action === 'decline' || action === 'cancel' || action === 'remove') {
    unlink(u, t);
    persist();
    return null;
  }
  return 'Unknown action';
}

// ---- Invite a Friend (v29) ---------------------------------------------------------------------
const codes = new Map(); // invite code → account key
for (const [k, u] of Object.entries(db.users)) if (u.invite) codes.set(u.invite, k);
function inviteCode(u) {
  if (!u.invite) {
    let c;
    do c = Array.from(randomBytes(CODE_LEN), (b) => CODE_CHARS[b % CODE_CHARS.length]).join(''); while (codes.has(c));
    u.invite = c;
    codes.set(c, u.name.toLowerCase());
    persist();
  }
  return u.invite;
}
const levelOf = (u) => levelInfo(u.xp ?? 0).level;
function payInvite(a, b) {
  for (const x of [a, b]) {
    x.coins += INVITE_COINS;
    statsOf(x).coinsEarned += INVITE_COINS;
    x.cosmetics ??= [];
    if (!x.cosmetics.includes(INVITE_CHARM)) x.cosmetics.push(INVITE_CHARM);
  }
  boardCache = null;
  persist();
}
// Pays every pair this account is in where both have reached INVITE_LEVEL.
function checkInvites(u) {
  if (levelOf(u) < INVITE_LEVEL) return;
  const key = u.name.toLowerCase();
  const by = u.invitedBy && db.users[u.invitedBy];
  if (by && !u.inviteDone && levelOf(by) >= INVITE_LEVEL) { u.inviteDone = true; payInvite(u, by); }
  for (const k of u.invitees ?? []) {
    const f = db.users[k];
    if (f && f.invitedBy === key && !f.inviteDone && levelOf(f) >= INVITE_LEVEL) { f.inviteDone = true; payInvite(u, f); }
  }
}
// The Account tab's invite card.
function inviteView(u) {
  const by = u.invitedBy && db.users[u.invitedBy];
  return {
    code: inviteCode(u),
    invitedBy: by ? { name: by.name, level: levelOf(by), done: !!u.inviteDone } : null,
    canRedeem: !u.invitedBy && levelOf(u) < INVITE_LEVEL,
    friends: (u.invitees ?? []).map((k) => db.users[k]).filter(Boolean).map((f) => ({ name: f.name, level: levelOf(f), avatar: AVATAR[f.equipped?.avatar] ? f.equipped.avatar : null, done: !!f.inviteDone })),
  };
}

// K.O.s scored this October (0 outside October).
function halloweenKos(u, now = new Date()) {
  return now.getUTCMonth() === 9 && u.halloween?.year === now.getUTCFullYear() ? u.halloween.kos : 0;
}

// Count K.O.s on the account (leaderboard, quests, and in October towards the Ghost Cape).
// o: { online, weapon, quests (false: Instant KO, leaderboard only) }
function addKos(u, n, { online = false, weapon = null, quests = true } = {}) {
  if (!n) return;
  u.kills = (u.kills ?? 0) + n;
  const st = statsOf(u);
  st[online ? 'onlineKos' : 'botKos'] += n;
  if (typeof weapon === 'string' && WEAPONS[weapon]) {
    u.weaponKos ??= {};
    u.weaponKos[weapon] = (u.weaponKos[weapon] ?? 0) + n;
  }
  if (!quests) return;
  const now = new Date();
  if (now.getUTCMonth() === 9) {
    u.halloween = { year: now.getUTCFullYear(), kos: halloweenKos(u, now) + n };
    u.events ??= {};
    u.events[`halloween${u.halloween.year}`] = u.halloween.kos;
  }
  questProgress(u, { kos: n });
  grant(u);
}

// ---- Levels and lifetime stats (v27) -----------------------------------------------------------
function statsOf(u) {
  u.stats ??= {};
  for (const k of ['matches', 'wins', 'onlineMatches', 'onlineWins', 'botKos', 'onlineKos', 'seconds', 'coinsEarned', 'quests', 'bestKos', 'flawless', 'teamWins', 'gifts']) u.stats[k] ??= 0;
  return u.stats;
}
function addXp(u, n) {
  if (n > 0) u.xp = (Number.isFinite(u.xp) ? u.xp : 0) + Math.round(n);
}

// The weapon with the most K.O.s.
function favoriteWeapon(u) {
  let best = null;
  for (const [k, n] of Object.entries(u.weaponKos ?? {})) if (WEAPONS[k] && (!best || n > best.kos)) best = { key: k, name: WEAPONS[k].name, kos: n };
  return best;
}

const PROFILE_FRIENDS = 24;
// What anyone may see about an account (profile tab, leaderboard clicks).
// v36.1 (admins only): online now, or when they last were. Accounts not seen since this shipped
// fall back to their newest sign-in (approx: true).
function lastOnlineOf(u) {
  const k = keyOf(u);
  const now = Date.now();
  let online = !!roomOf(k);
  for (const t of tabs.values()) if (t.user === k && now - t.at <= ONLINE_WINDOW) { online = true; break; }
  if (u.lastSeen) return { online, at: u.lastSeen, approx: false };
  const signIn = Math.max(0, ...(u.sessions ?? []).map((s) => s.t ?? 0));
  return { online, at: signIn || null, approx: true };
}
function profileOf(u) {
  const st = statsOf(u);
  const events = Object.entries(u.events ?? {}).map(([k, kos]) => {
    const m = /^([a-z]+)(\d{4})$/.exec(k);
    return { key: k, name: m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}` : k, kos };
  }).sort((a, b) => b.key.localeCompare(a.key));
  const all = ranked();
  const rank = (k) => all[k].indexOf(u) + 1 || null;
  return {
    name: u.name,
    roles: roleTags(u),
    avatar: AVATAR[u.equipped?.avatar] ? u.equipped.avatar : null,
    level: levelInfo(u.xp ?? 0),
    looks: cleanLooks(u.equipped, new Set(u.cosmetics ?? [])), // v36: what they're wearing
    created: u.created ?? null,
    google: !!u.google,
    kills: u.kills ?? 0,
    weapons: u.owned.length,
    cosmetics: (u.cosmetics ?? []).length,
    stats: { ...st },
    events,
    favorite: favoriteWeapon(u),
    ranks: { kills: rank('kills'), level: rank('level'), weapons: rank('weapons'), ranked: rank('ranked') },
    // v31: ranked season, past seasons and achievements
    ranked: rankedView(u),
    seasons: (u.seasonHistory ?? []).map((h) => ({ season: h.season, rp: h.rp, peak: h.peak, tier: tierOf(h.peak).key })).reverse(),
    achievements: unlocked(achievementFacts(u)),
    // v30: friends, highest level first (the first PROFILE_FRIENDS shown)
    friendCount: (u.friends ?? []).filter((k) => db.users[k]).length,
    friends: (u.friends ?? []).map((k) => db.users[k]).filter(Boolean)
      .sort((a, b) => (b.xp ?? 0) - (a.xp ?? 0) || a.name.localeCompare(b.name)).slice(0, PROFILE_FRIENDS)
      .map((f) => ({ name: f.name, avatar: AVATAR[f.equipped?.avatar] ? f.equipped.avatar : null, level: levelOf(f) })),
  };
}

// ---- Quests (v21) ------------------------------------------------------------------------------
// u.quests = { daily: { period, deal: [ids], claimed: [ids], <kind>: count, with: [weapons], swapped, chest },
//   weekly: { …, wonWith: [weapons] } }, started afresh each period. Everything is counted from the
//   start of the period, whatever notes were dealt, so a swapped-in note starts with what you've done.
function questState(u, kind) {
  const period = questPeriod(kind).id;
  u.quests ??= {};
  const last = u.quests[kind];
  if (last?.period !== period) u.quests[kind] = { period, claimed: [] };
  const q = u.quests[kind];
  const valid = (id, slot) => QUEST_BY_ID[id]?.slot === slot && questKind(id) === kind;
  if (q.deal?.length !== POOL[kind].length || !q.deal.every(valid)) {
    const owned = new Set(u.owned), was = last?.deal ?? [];
    // (a period begun before v40 keeps its claims: each stands for one of the new notes)
    const old = q.deal ? null : ['kos-10|kos-100', 'kos-30|kos-250', 'invite|party', 'win'].map((r) => q.claimed.some((id) => new RegExp(`^.-(${r})`).test(id)));
    q.deal = POOL[kind].map((_, slot) => (valid(q.deal?.[slot], slot) ? q.deal[slot] : dealQuest(kind, slot, owned, (x) => was.includes(x.id))));
    if (old) q.claimed = q.deal.filter((_, slot) => old[slot]);
    persist();
  }
  return q;
}
function taleOf(u) {
  const t = (u.tale ??= { at: 0, n: 0 });
  return t;
}
// add: { <kind>: count } (quests.js)
function questProgress(u, add) {
  const withs = Object.keys(add).filter((k) => k.startsWith('with:')).map((k) => k.slice(5)).filter((k) => WEAPONS[k]);
  for (const kind of Object.keys(POOL)) {
    const q = questState(u, kind);
    for (const [k, n] of Object.entries(add)) if (n > 0 && !k.startsWith('with:')) q[k] = (q[k] ?? 0) + n;
    if (withs.length) { q.with = [...new Set([...(q.with ?? []), ...withs])]; q.withs = q.with.length; }
  }
  const t = taleOf(u);
  if (TALE[t.at]) t.n += add[TALE[t.at].kind] ?? 0;
  persist();
}
// What a player did in a match that quests count (Engine.feat), from the game server or (cleaned) from
// a 1-player match's report.
export function creditFeats(u, feats) {
  if (u && feats && Object.keys(feats).length) questProgress(u, feats);
}
// A won game counts for the win quests when it was played to WIN_ROUNDS or more.
// online: an online match (v27: counts its win and pays the win XP here; a 1-player match does
// that in match/end).
// v31: weapon (the one it was won with: Weapon Master), teammates (accounts on the winning side
// in Teams: a friend among them counts for the party quest).
export function creditWin(u, rounds, { online = false, weapon = null, teammates = null } = {}) {
  if (!u) return;
  if (online) { statsOf(u).onlineWins++; addXp(u, XP.win); boardCache = null; persist(); }
  if (typeof weapon === 'string' && WEAPONS[weapon] && !(u.winWeapons ?? []).includes(weapon)) u.winWeapons = [...(u.winWeapons ?? []), weapon];
  if (teammates) {
    statsOf(u).teamWins++;
    if (teammates.some((t) => t && t !== u && (u.friends ?? []).includes(keyOf(t)))) questProgress(u, { partyWins: 1 });
  }
  if (rounds >= WIN_ROUNDS) {
    const week = questState(u, 'weekly');
    const fresh = typeof weapon === 'string' && WEAPONS[weapon] && !(week.wonWith ?? []).includes(weapon);
    if (fresh) week.wonWith = [...(week.wonWith ?? []), weapon];
    questProgress(u, { wins: 1, freshWins: fresh ? 1 : 0 });
  }
  persist();
}

// v31: a round won without taking damage (Flawless achievement).
export function creditFlawless(u) {
  if (!u) return;
  statsOf(u).flawless++;
  persist();
}

// ---- Ranked seasons (v31) ----------------------------------------------------------------------
function rankedOf(u) {
  const n = seasonAt().n;
  if (u.ranked?.season !== n) {
    if (u.ranked?.games) u.seasonHistory = [...(u.seasonHistory ?? []), { season: u.ranked.season, rp: u.ranked.rp, peak: u.ranked.peak }].slice(-50);
    u.ranked = { season: n, rp: 0, peak: 0, games: 0, wins: 0 };
  }
  return u.ranked;
}
function rankedView(u) {
  const r = rankedOf(u);
  const s = seasonAt();
  return { season: s.n, ends: s.end, rp: r.rp, peak: r.peak, games: r.games, wins: r.wins, tier: tierOf(r.rp).key, peakTier: tierOf(r.peak).key };
}
// This season's rewards for the tiers reached. Returns the keys newly given.
function seasonRewards(u) {
  const r = rankedOf(u);
  const peak = tierOf(r.peak).index;
  const got = [];
  for (const rw of SEASON_REWARDS) {
    const k = rw.key(r.season);
    if (COSMETIC[k] && peak >= TIER[rw.tier].index && !u.cosmetics.includes(k)) { u.cosmetics.push(k); got.push(k); }
  }
  if (got.length) persist();
  return got;
}
// A rated online match: list of { u, won, opponents (humans on the other side) }. Returns a Map
// account → { delta, rp, tier, items (season rewards just earned) }.
export function creditRanked(list) {
  const out = new Map();
  for (const { u, won, opponents } of list) {
    if (!u) continue;
    const r = rankedOf(u);
    const delta = Math.max(-r.rp, rpChange(won, r.rp, opponents));
    r.rp += delta;
    r.games++;
    if (won) r.wins++;
    r.peak = Math.max(r.peak, r.rp);
    u.cosmetics ??= [];
    out.set(u, { delta, rp: r.rp, tier: tierOf(r.rp).key, items: seasonRewards(u) });
  }
  boardCache = null;
  persist();
  return out;
}

// ---- Achievements (v31) -------------------------------------------------------------------------
function achievementFacts(u) {
  const st = statsOf(u);
  const peaks = [...(u.seasonHistory ?? []).map((h) => h.peak), u.ranked?.peak ?? 0];
  return {
    kos: u.kills ?? 0, wins: st.wins + st.onlineWins, onlineMatches: st.onlineMatches, weapons: u.owned.length,
    cosmetics: (u.cosmetics ?? []).length, level: levelOf(u), friends: (u.friends ?? []).length, winWeapons: (u.winWeapons ?? []).length,
    flawless: st.flawless, teamWins: st.teamWins, bestStreak: u.streak?.best ?? 0, gifts: st.gifts,
    peakTier: Math.max(-1, ...peaks.filter((p) => p > 0 || (u.ranked?.games ?? 0) > 0).map((p) => tierOf(p).index)),
  };
}

// ---- Login streak (v31) -------------------------------------------------------------------------
const dayOf = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const dayBefore = (d) => dayOf(Date.parse(`${d}T00:00:00Z`) - 864e5);
function streakView(u) {
  const s = u.streak ?? {};
  const today = dayOf();
  const alive = s.last === today || s.last === dayBefore(today);
  const days = alive ? s.days ?? 0 : 0;
  const claimed = s.last === today;
  const nextDay = days + 1; // the next claim (today's, or tomorrow's once claimed)
  return { days, claimed, best: s.best ?? 0, nextDay, next: streakReward(nextDay), rewards: STREAK_REWARDS, charm: (u.cosmetics ?? []).includes(STREAK_CHARM), resetsAt: Date.parse(`${today}T00:00:00Z`) + 864e5 };
}

// An account's level (online lobbies).
export const accountLevel = (u) => levelInfo(u.xp ?? 0).level;

// An online match ended with this account in it (v27: lifetime stats, XP for playing).
export function creditOnlineMatch(u, seconds) {
  if (!u) return;
  const st = statsOf(u);
  st.onlineMatches++;
  st.seconds += Math.max(0, Math.round(seconds));
  if (seconds >= 20) addXp(u, XP.played);
  persist();
}

function questsView(u) {
  const out = {};
  for (const kind of Object.keys(POOL)) {
    const q = questState(u, kind);
    out[kind] = {
      resetsAt: questPeriod(kind).resetsAt,
      items: q.deal.map((id) => ({ id, progress: Math.min(QUEST_BY_ID[id].goal, q[QUEST_BY_ID[id].kind] ?? 0), claimed: q.claimed.includes(id) })),
    };
  }
  out.special = { halloweenKos: halloweenKos(u), october: new Date().getUTCMonth() === 9, google: !!u.google, ranked: rankedView(u) };
  const day = questState(u, 'daily');
  out.swap = day.swapped !== true; // today's free swap is still there
  out.chest = { claimed: day.claimed.length, of: day.deal.length, open: day.chest === true, coins: cratePool(CHEST_CRATE, new Set(u.owned)).length ? 0 : CHEST_COINS };
  const t = taleOf(u);
  out.tale = { at: t.at, progress: Math.min(TALE[t.at]?.goal ?? 0, t.n), charm: (u.cosmetics ?? []).includes(TALE_CHARM) };
  out.streak = streakView(u);
  return out;
}
const publicView = (u) => {
  grant(u);
  return {
    name: u.name, admin: false, roles: roleTags(u), endless: isTester(u), coins: u.coins, owned: u.owned, kills: u.kills ?? 0, google: !!u.google, crazygames: !!u.crazygames, hasPassword: !!u.hash,
    cosmetics: u.cosmetics, copies: extraOf(u), equipped: cleanLooks(u.equipped, new Set(u.cosmetics)), halloweenKos: halloweenKos(u),
    profile: profileOf(u),
    invite: inviteView(u),
  };
};
// ---- CrazyGames accounts (v36) -----------------------------------------------------------------
// The CrazyGames build signs players in with their CrazyGames account: the SDK hands the game a
// JWT (RS256, kid "ingame-auth", payload { userId, gameId, username, … }, valid an hour), checked
// here against CrazyGames' published keys. CRAZYGAMES_GAME_ID (the game's id on their developer
// portal), when set, also makes sure the token was issued for this game and not another one.
const CG_JWKS = process.env.CRAZYGAMES_JWKS || 'https://userportal.crazygames.com/.well-known/jwks.json'; // (env: tests)
const CG_KID = 'ingame-auth';
const CG_GAME_ID = (process.env.CRAZYGAMES_GAME_ID ?? '').trim();
const cgKeys = { keys: new Map(), at: 0 };
async function crazyGamesKey(kid) {
  const stale = Date.now() - cgKeys.at > 6 * 3600e3;
  // Refetch when old, or when the key isn't known yet (at most every 30 s).
  if (stale || (!cgKeys.keys.has(kid) && Date.now() - cgKeys.at > 30e3)) {
    try {
      const r = await fetch(CG_JWKS, { signal: AbortSignal.timeout(5000) });
      if (r.ok) {
        const { keys = [] } = await r.json();
        cgKeys.keys = new Map(keys.filter((k) => k.kty === 'RSA' && k.kid).map((k) => [k.kid, createPublicKey({ key: k, format: 'jwk' })]));
        cgKeys.at = Date.now();
      }
    } catch { /* keep the keys we have */ }
  }
  return cgKeys.keys.get(kid) ?? null;
}
async function verifyCrazyGamesToken(jwt) {
  if (typeof jwt !== 'string' || jwt.length > 8192) return null;
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  try {
    const head = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
    if (head.alg !== 'RS256' || head.kid !== CG_KID) return null;
    const key = await crazyGamesKey(head.kid);
    if (!key || !verifySignature('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'))) return null;
    const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    if (typeof p.exp !== 'number' || p.exp * 1000 < Date.now() - 30e3) return null;
    if (CG_GAME_ID && String(p.gameId) !== CG_GAME_ID) return null;
    if (typeof p.userId !== 'string' || !p.userId) return null;
    return { id: p.userId, username: typeof p.username === 'string' ? p.username : '' };
  } catch { return null; }
}
const crazyGamesUser = (id) => Object.values(db.users).find((x) => x.crazygames === id) ?? null;

const googleUser = (sub) => Object.values(db.users).find((x) => x.google === sub) ?? null;

// A free player name from a Google profile name ("Ana María" → "AnaMaria", "AnaMaria2", …).
function suggestName(raw) {
  let base = (raw.normalize('NFKD').replace(/[^A-Za-z0-9_]/g, '') || 'Player').slice(0, 12).padEnd(3, '0');
  if (isProfane(base)) base = 'Player';
  for (let n = 0; n < 1000; n++) {
    const name = n ? `${base}${n + 1}` : base;
    if (!db.users[name.toLowerCase()] && name.toLowerCase() !== 'admin') return name;
  }
  return `Player${randomBytes(2).readUInt16BE()}`;
}

async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: (await scryptAsync(password, salt, 64)).toString('hex') };
}

// Whether `password` is this account's (false for a Google-only account; constant time).
async function passwordOk(u, password) {
  const { hash } = await hashPassword(String(password), u?.salt ?? 'x'.repeat(32));
  return !!(u?.hash && timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(u.hash, 'hex')));
}

function newSession(u) {
  const token = randomBytes(32).toString('base64url');
  u.sessions = [...(u.sessions ?? []), { h: sha(token), t: Date.now() }].slice(-MAX_SESSIONS);
  persist();
  return token;
}

function userFor(req) {
  const m = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '');
  if (!m) return null;
  const h = sha(m[1]);
  for (const u of Object.values(db.users)) if (u.sessions?.some((s) => s.h === h)) return u;
  return null;
}

// The account behind a websocket player's token (null for guests and the playtest admin).
export function accountFor(token) {
  return token ? userFor({ headers: { authorization: `Bearer ${token}` } }) : null;
}

// The weapons a websocket player may use online (playtest: all; signed in: owned; else starters).
export function ownedFor(token) {
  if (PLAYTEST) return new Set(WEAPON_KEYS);
  const u = accountFor(token);
  if (u) testerSandbox(u);
  return new Set(u ? u.owned : STARTER_WEAPONS);
}

// Whether a websocket player's account is listed in adminplayers.json.
export function isAdminPlayer(token) {
  return isAdmin(accountFor(token));
}

// What a websocket player may wear online: the outfit they ask for, minus anything they don't own.
export function looksFor(token, looks) {
  if (PLAYTEST) return cleanLooks(looks);
  const u = accountFor(token);
  if (!u) return {};
  grant(u);
  return cleanLooks(looks, new Set(u.cosmetics));
}

// An online K.O. scored by a signed-in player (counted by the game server itself). Instant KO
// games count on the leaderboard but not for quests.
export function creditKill(u, { instantKO = false, weapon = null } = {}) {
  if (!u) return;
  addKos(u, 1, { online: true, weapon, quests: !instantKO });
  if (!instantKO) addXp(u, XP.ko);
  boardCache = null;
  persist();
}

// ---- Leaderboard -------------------------------------------------------------------------------
const BOARD_SIZE = 25;
const rpNow = (u) => (u.ranked?.season === seasonAt().n ? u.ranked.rp : 0);
const playedNow = (u) => u.ranked?.season === seasonAt().n && u.ranked.games > 0;
const STATS = { kills: (u) => u.kills ?? 0, level: (u) => u.xp ?? 0, weapons: (u) => u.owned.length, coins: (u) => u.coins, ranked: rpNow };
// Boards that only list some accounts (ranked: those who played rated games this season).
const ON_BOARD = { ranked: playedNow };
// What a board row shows (level: the level, ranked by XP underneath).
const SHOWN = { level: (u) => levelInfo(u.xp ?? 0).level };
let boardCache = null; // { at, ranked: { stat: [user…] } }
function ranked() {
  if (boardCache && Date.now() - boardCache.at < 10e3) return boardCache.ranked;
  const users = Object.values(db.users).filter((u) => !isTester(u)); // v36: testers aren't listed
  const out = {};
  for (const [k, f] of Object.entries(STATS)) out[k] = users.filter(ON_BOARD[k] ?? (() => true)).sort((a, b) => f(b) - f(a) || a.name.localeCompare(b.name));
  boardCache = { at: Date.now(), ranked: out };
  return out;
}
function leaderboard(me) {
  const all = ranked();
  const boards = {};
  for (const [k, f] of Object.entries(STATS)) {
    const list = all[k];
    const row = (u, i) => ({ rank: i + 1, name: u.name, value: (SHOWN[k] ?? f)(u), avatar: u.equipped?.avatar ?? null, roles: roleTags(u), ...(k === 'ranked' ? { tier: tierOf(rpNow(u)).key } : {}) });
    const i = me ? list.indexOf(me) : -1;
    boards[k] = { top: list.slice(0, BOARD_SIZE).map(row), you: i >= 0 ? row(me, i) : null };
  }
  // v30: you and your friends, ranked among yourselves
  let friendBoards = null;
  if (me) {
    const circle = new Set([me, ...(me.friends ?? []).map((k) => db.users[k]).filter(Boolean)]);
    friendBoards = {};
    for (const [k, f] of Object.entries(STATS)) {
      const list = all[k].filter((u) => circle.has(u));
      const row = (u, i) => ({ rank: i + 1, name: u.name, value: (SHOWN[k] ?? f)(u), avatar: u.equipped?.avatar ?? null, roles: roleTags(u), ...(k === 'ranked' ? { tier: tierOf(rpNow(u)).key } : {}) });
      friendBoards[k] = { top: list.map(row), you: null };
    }
  }
  const s = seasonAt();
  return { players: all.kills.length, boards, friendBoards, season: { n: s.n, ends: s.end } };
}

const REPORT_REASONS = ['name', 'cheating', 'harassment', 'other'];

// ---- Players online (v36) ----------------------------------------------------------------------
const ONLINE_WINDOW = 75e3;
const MAX_TABS = 50000;
const tabs = new Map(); // tab id → { site, at, user (account key | null) }
setInterval(() => { const now = Date.now(); for (const [id, t] of tabs) if (now - t.at > ONLINE_WINDOW) tabs.delete(id); }, 30e3).unref();
const SITES = ['web', 'itch', 'crazygames'];
function hello(id, site, u) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{8,40}$/.test(id)) return false;
  if (!tabs.has(id) && tabs.size >= MAX_TABS) return false;
  tabs.set(id, { site: SITES.includes(site) ? site : 'web', at: Date.now(), user: u ? keyOf(u) : null });
  return true;
}
// A tab closing (POST /api/bye { id }, sent as it unloads). Ignored right after a hello from that
// id: on a reload the new page's hello can arrive before the old page's bye.
function bye(id) {
  const t = typeof id === 'string' ? tabs.get(id) : null;
  if (t && Date.now() - t.at > 3e3) tabs.delete(id);
}
// Admins only: the counts, plus who's signed in (each account once, with the sites it's on).
function onlineView() {
  const now = Date.now();
  const out = { total: 0, web: 0, itch: 0, crazygames: 0, signedIn: 0, guests: 0, players: [] };
  const users = new Map(); // account key → Set of sites
  for (const t of tabs.values()) {
    if (now - t.at > ONLINE_WINDOW) continue;
    out.total++;
    out[t.site]++;
    if (!t.user) { out.guests++; continue; }
    if (!users.has(t.user)) users.set(t.user, new Set());
    users.get(t.user).add(t.site);
  }
  out.signedIn = users.size;
  for (const [k, sites] of users) {
    const u = db.users[k];
    if (!u) continue;
    out.players.push({ name: u.name, level: levelOf(u), avatar: AVATAR[u.equipped?.avatar] ? u.equipped.avatar : null, roles: roleTags(u), sites: [...sites].sort().reverse() });
  }
  out.players.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
  return out;
}
const REVIEW_STATUSES = ['open', 'resolved', 'dismissed'];
const REPORTS_SHOWN = 500;
// v36: every report (newest first), with its review. Reports from before v36 have no id: theirs is
// a hash of the line.
function reportsView() {
  let lines = [];
  try { lines = readFileSync(REPORTS, 'utf8').split('\n').filter(Boolean); } catch { /* none yet */ }
  const all = [];
  for (const line of lines) {
    try { const r = JSON.parse(line); all.push({ id: r.id ?? sha(line).slice(0, 12), ...r }); } catch { /* bad line */ }
  }
  const about = {};
  for (const r of all) { const k = String(r.about).toLowerCase(); about[k] = (about[k] ?? 0) + 1; }
  const reports = all.reverse().slice(0, REPORTS_SHOWN).map((r) => ({
    ...r, total: about[String(r.about).toLowerCase()], review: db.reportReviews[r.id] ?? null,
    roles: roleTags(db.users[String(r.about).toLowerCase()]),
  }));
  return { reports, open: all.filter((r) => !db.reportReviews[r.id] || db.reportReviews[r.id].status === 'open').length, total: all.length };
}

// ---- Polls (v32) -------------------------------------------------------------------------------
function pollsView(u) {
  db.polls ??= {};
  const now = Date.now();
  const me = u ? keyOf(u) : null;
  return {
    now,
    polls: POLLS.filter((p) => now >= p.start).map((p) => {
      const votes = db.polls[p.id] ?? {};
      const yours = me ? votes[me] ?? null : null;
      const open = pollOpen(p, now);
      const total = Object.keys(votes).length;
      const counts = Object.fromEntries(p.options.map((o) => [o.id, 0]));
      for (const v of Object.values(votes)) if (v in counts) counts[v]++;
      return { id: p.id, open, start: p.start, end: p.end, total, yours, counts: yours || !open ? counts : null };
    }),
  };
}

// ---- Rate limiting (sign-in attempts per address) ----------------------------------------------
const attempts = new Map();
function limited(ip) {
  const now = Date.now();
  const a = (attempts.get(ip) ?? []).filter((t) => now - t < 60e3);
  a.push(now);
  attempts.set(ip, a);
  return a.length > 20;
}

// ---- Matches -----------------------------------------------------------------------------------
const matches = new Map(); // id → { user, start, botLevel, gameMode }
setInterval(() => { const now = Date.now(); for (const [id, m] of matches) if (now - m.start > MATCH_TTL) matches.delete(id); }, 600e3).unref();

// ---- HTTP --------------------------------------------------------------------------------------
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};
function send(res, status, body) {
  res.writeHead(status, { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 4096) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

// Returns true when the request was an /api request (handled here).
export function handleApi(req, res) {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith('/api/')) return false;
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return true; }
  if (url.pathname === '/api/stripe/webhook') { stripeWebhook(req, res); return true; }
  route(req, res, url.pathname.slice(5)).catch((e) => { console.error('api', e); send(res, 500, { error: 'Server error' }); });
  return true;
}

async function route(req, res, path) {
  const ip = req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress;
  if (path === 'config') return send(res, 200, { playtest: PLAYTEST, boxCost: BOX_COST, weaponPrice: WEAPON_PRICE, googleClientId: PLAYTEST ? null : GOOGLE_CLIENT_ID || null, payments: paymentsOn && !PLAYTEST });
  if (path === 'leaderboard') return send(res, 200, leaderboard(userFor(req)));
  if (path === 'polls' && req.method === 'GET') return send(res, 200, pollsView(userFor(req)));
  if (path === 'hello' && req.method === 'POST') {
    const body = await readBody(req);
    const who = userFor(req);
    if (who) touch(who);
    return send(res, hello(body.id, body.site, who) ? 200 : 400, {});
  }
  if (path === 'bye' && req.method === 'POST') { bye((await readBody(req)).id); return send(res, 200, {}); }
  if (path === 'profile') {
    const p = db.users[String(new URL(req.url, 'http://x').searchParams.get('name') ?? '').toLowerCase()];
    if (!p) return send(res, 404, { error: 'No such player' });
    const profile = profileOf(p);
    if (isAdmin(userFor(req))) profile.lastOnline = lastOnlineOf(p); // v36.1: admins only
    return send(res, 200, { profile });
  }

  if (path === 'signup' || path === 'login') {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
    if (PLAYTEST) return send(res, 400, { error: 'Playtest server: everyone is signed in as admin' });
    if (limited(ip)) return send(res, 429, { error: 'Too many attempts, wait a minute' });
    const { name, password } = await readBody(req);
    if (typeof name !== 'string' || typeof password !== 'string') return send(res, 400, { error: 'Name and password required' });
    const key = name.toLowerCase();
    if (path === 'signup') {
      if (!NAME_RE.test(name)) return send(res, 400, { error: NAME_RULE });
      if (isProfane(name)) return send(res, 400, { error: PROFANE_NAME });
      if (password.length < 6 || password.length > 128) return send(res, 400, { error: 'Password: at least 6 characters' });
      if (db.users[key] || key === 'admin') return send(res, 409, { error: 'That name is taken' });
      const u = { name, ...(await hashPassword(password)), coins: 0, owned: [...STARTER_WEAPONS], cosmetics: [], equipped: {}, created: Date.now(), sessions: [] };
      db.users[key] = u;
      return send(res, 200, { token: newSession(u), account: publicView(u) });
    }
    const u = db.users[key];
    if (!(await passwordOk(u, password))) return send(res, 401, { error: u && !u.hash ? `This account signs in with ${u.google ? 'Google' : u.crazygames ? 'CrazyGames' : 'Google'}` : 'Wrong name or password' });
    return send(res, 200, { token: newSession(u), account: publicView(u) });
  }

  // Sign in with Google. A new Google user gets { needName, suggestion } first and sends the
  // credential again with the name they picked.
  if (path === 'google') {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
    if (PLAYTEST || !GOOGLE_CLIENT_ID) return send(res, 400, { error: 'Google sign-in isn’t set up on this server' });
    if (limited(ip)) return send(res, 429, { error: 'Too many attempts, wait a minute' });
    const body = await readBody(req);
    const g = await verifyGoogleToken(body.credential);
    if (!g) return send(res, 401, { error: 'Google sign-in failed, try again' });
    let u = googleUser(g.sub);
    if (!u) {
      if (typeof body.name !== 'string') return send(res, 200, { needName: true, suggestion: suggestName(g.name) });
      const name = body.name;
      if (!NAME_RE.test(name)) return send(res, 400, { error: NAME_RULE });
      if (isProfane(name)) return send(res, 400, { error: PROFANE_NAME });
      if (db.users[name.toLowerCase()] || name.toLowerCase() === 'admin') return send(res, 409, { error: 'That name is taken' });
      u = { name, google: g.sub, coins: 0, owned: [...STARTER_WEAPONS], cosmetics: [], equipped: {}, created: Date.now(), sessions: [] };
      db.users[name.toLowerCase()] = u;
    }
    return send(res, 200, { token: newSession(u), account: publicView(u) });
  }

  // Sign in with CrazyGames (their build only). Whoever's signed in on this device keeps playing
  // if it's their CrazyGames account, or links it if that account has none yet and this
  // CrazyGames account isn't linked anywhere; otherwise the CrazyGames account's own game account
  // is signed in, made the first time (named after their CrazyGames name).
  if (path === 'crazygames') {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
    if (PLAYTEST) return send(res, 400, { error: 'CrazyGames sign-in isn’t available on the playtest server' });
    if (limited(ip)) return send(res, 429, { error: 'Too many attempts, wait a minute' });
    const body = await readBody(req);
    const cg = await verifyCrazyGamesToken(body.token);
    if (!cg) return send(res, 401, { error: 'CrazyGames sign-in failed, try again' });
    const current = userFor(req);
    let u = crazyGamesUser(cg.id);
    if (current && (current === u || (!u && !current.crazygames))) {
      if (!u) { current.crazygames = cg.id; persist(); }
      return send(res, 200, { account: publicView(current) });
    }
    if (!u) {
      const name = suggestName(cg.username || 'Player');
      u = { name, crazygames: cg.id, coins: 0, owned: [...STARTER_WEAPONS], cosmetics: [], equipped: {}, created: Date.now(), sessions: [] };
      db.users[name.toLowerCase()] = u;
    }
    return send(res, 200, { token: newSession(u), account: publicView(u) });
  }

  // v35.5: anyone can browse the market (guests too); trading on it needs an account.
  if (path === 'market' && req.method === 'GET') return send(res, 200, marketView(userFor(req)));

  const u = userFor(req);
  const acct = () => (u ? publicView(u) : ADMIN);
  if (!u && !PLAYTEST) return send(res, 401, { error: 'Not signed in' });
  if (u) { touch(u); testerSandbox(u); }

  // ---- v36: admins review reports ----
  if (path.startsWith('admin/')) {
    if (!isAdmin(u)) return send(res, 403, { error: 'Admins only' });
    if (path === 'admin/reports' && req.method === 'GET') return send(res, 200, reportsView());
    if (path === 'admin/online' && req.method === 'GET') return send(res, 200, onlineView());
    if (path === 'admin/reports/review' && req.method === 'POST') {
      const body = await readBody(req);
      const id = String(body.id ?? '');
      if (!REVIEW_STATUSES.includes(body.status)) return send(res, 400, { error: 'Pick open, resolved or dismissed' });
      if (!reportsView().reports.some((r) => r.id === id)) return send(res, 404, { error: 'No such report' });
      if (body.status === 'open') delete db.reportReviews[id];
      else db.reportReviews[id] = { status: body.status, by: u.name, at: Date.now() };
      persist();
      return send(res, 200, reportsView());
    }
    return send(res, 404, { error: 'Not found' });
  }

  // ---- Friends (v30) ----
  if (path === 'friends' && req.method === 'GET') return send(res, 200, u ? friendsView(u) : { friends: [], incoming: [], outgoing: [], admin: true });

  if (path === 'me') return send(res, 200, { account: acct() });
  if (path === 'quests' && req.method === 'GET') return send(res, 200, u ? questsView(u) : { admin: true });
  if (path === 'offers' && req.method === 'GET') return send(res, 200, u ? offersView(u) : { cards: [], resetsAt: nextOfferReset(), admin: true });

  if (path === 'logout') {
    const h = sha(/^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '');
    if (u) { u.sessions = u.sessions.filter((s) => s.h !== h); persist(); }
    return send(res, 200, {});
  }

  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  const body = await readBody(req);

  if (path.startsWith('friends/')) {
    if (!u) return send(res, 400, { error: 'The playtest admin has no friends list' });
    if (path === 'friends/invite' && body.all === true) {
      const online = (u.friends ?? []).map((k) => db.users[k]).filter((f) => f && presence(f).status !== 'offline' && roomOf(keyOf(f))?.code !== roomOf(keyOf(u))?.code);
      for (const f of online) { const err = friendAction(u, 'invite', f.name); if (err) return send(res, 400, { error: err }); }
      return send(res, 200, { ...friendsView(u), sent: online.length });
    }
    const err = friendAction(u, path.slice(8), String(body.name ?? ''));
    if (err) return send(res, 400, { error: err });
    return send(res, 200, friendsView(u));
  }

  // Add Google to a signed-in account (then either way signs in).
  if (path === 'google/link') {
    if (!u) return send(res, 400, { error: 'The playtest admin account can’t be changed' });
    if (!GOOGLE_CLIENT_ID) return send(res, 400, { error: 'Google sign-in isn’t set up on this server' });
    if (limited(ip)) return send(res, 429, { error: 'Too many attempts, wait a minute' });
    const g = await verifyGoogleToken(body.credential);
    if (!g) return send(res, 401, { error: 'Google sign-in failed, try again' });
    const other = googleUser(g.sub);
    if (other && other !== u) return send(res, 409, { error: `That Google account is already used by ${other.name}` });
    u.google = g.sub;
    persist();
    return send(res, 200, { account: publicView(u) });
  }

  // Account management (v15): each needs the current password, or for a Google account a fresh
  // Google sign-in (rate-limited like sign-in).
  if (path === 'password' || path === 'logout-all' || path === 'delete') {
    if (!u) return send(res, 400, { error: 'The playtest admin account can’t be changed' });
    if (limited(ip)) return send(res, 429, { error: 'Too many attempts, wait a minute' });
    const viaGoogle = body.credential && u.google && (await verifyGoogleToken(body.credential))?.sub === u.google;
    const viaCrazyGames = !viaGoogle && body.cgToken && u.crazygames && (await verifyCrazyGamesToken(body.cgToken))?.id === u.crazygames;
    if (!viaGoogle && !viaCrazyGames && !(await passwordOk(u, String(body.password ?? '')))) return send(res, 401, { error: u.hash ? 'Wrong password' : 'Confirm with Google first' });
    const current = sha(/^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '');
    if (path === 'password') {
      const next = String(body.newPassword ?? '');
      if (next.length < 6 || next.length > 128) return send(res, 400, { error: 'New password: at least 6 characters' });
      Object.assign(u, await hashPassword(next));
      u.sessions = u.sessions.filter((x) => x.h === current); // other devices are signed out
      persist();
      return send(res, 200, { account: publicView(u) });
    }
    if (path === 'logout-all') {
      u.sessions = [];
      persist();
      return send(res, 200, {});
    }
    delete db.users[u.name.toLowerCase()];
    if (u.invite) codes.delete(u.invite);
    const by = u.invitedBy && db.users[u.invitedBy];
    if (by) by.invitees = (by.invitees ?? []).filter((k) => k !== u.name.toLowerCase());
    for (const k of [...(u.friends ?? []), ...(u.friendIn ?? []), ...(u.friendOut ?? [])]) unlink(u, db.users[k]);
    for (const [k, m] of matches) if (m.user === u.name) matches.delete(k);
    boardCache = null;
    persist();
    return send(res, 200, {});
  }

  if (path === 'match/start') {
    const id = randomBytes(12).toString('base64url');
    const owner = u?.name ?? 'admin';
    // A few open matches per account at most (abandoned ones fall off, oldest first).
    const open = [...matches].filter(([, m]) => m.user === owner);
    for (const [k] of open.slice(0, Math.max(0, open.length - 4))) matches.delete(k);
    matches.set(id, {
      user: owner, start: Date.now(), botLevel: [1, 2, 3].includes(body.botLevel) ? body.botLevel : 2, gameMode: body.gameMode === 'gunGame' ? 'gunGame' : 'classic',
      // the match's rules (v21): coins and quests depend on them
      rounds: Number.isInteger(body.rounds) ? Math.max(1, Math.min(10, body.rounds)) : 1,
      instantKO: body.instantKO === true,
      randomBot: body.randomBot === true, // (v37) a bot with a chosen weapon pays no coins
      damage: Number.isFinite(body.damage) ? Math.max(0.5, Math.min(3, body.damage)) : 1,
    });
    return send(res, 200, { id });
  }

  if (path === 'match/end') {
    const m = matches.get(body.id);
    if (!m || m.user !== (u?.name ?? 'admin')) return send(res, 404, { error: 'Unknown match' });
    matches.delete(body.id);
    const elapsed = (Date.now() - m.start) / 1000;
    const num = (v, hi) => (Number.isFinite(v) ? Math.max(0, Math.min(hi, v)) : 0);
    // Stats can't beat the clock: survival at most the time elapsed, a K.O. at most every 1.5 s.
    const kills = Math.floor(num(body.kills, 1 + elapsed / 1.5));
    const won = !!body.won && elapsed > 5;
    const result = matchCoins({
      survived: num(body.survived, elapsed),
      kills,
      won,
      gameMode: m.gameMode,
      botLevel: m.botLevel,
      instantKO: m.instantKO,
      damage: m.damage,
      randomBot: m.randomBot,
    });
    const survived = num(body.survived, elapsed);
    const xp = matchXp({ kills, won, survived: elapsed, botLevel: m.botLevel, instantKO: m.instantKO });
    let levelUp = null;
    if (u) {
      const before = levelInfo(u.xp ?? 0).level;
      u.coins += result.coins;
      const st = statsOf(u);
      st.matches++;
      if (won) st.wins++;
      st.seconds += Math.round(Math.min(elapsed, Math.max(survived, 0)) || 0);
      st.coinsEarned += result.coins;
      st.bestKos = Math.max(st.bestKos, kills);
      // Instant KO: on the leaderboard, but no quest progress
      addKos(u, kills, { weapon: body.weapon, quests: !m.instantKO });
      if (!m.instantKO) creditFeats(u, cleanFeats(body.feats, { kills, rounds: m.rounds, seconds: elapsed }));
      // a win needs time for its rounds (a few seconds each at the very least)
      if (!m.instantKO && won && m.gameMode === 'classic' && elapsed >= m.rounds * 4) creditWin(u, m.rounds, { weapon: body.weapon });
      if (!m.instantKO && body.flawless === true && kills >= 1) statsOf(u).flawless++;
      addXp(u, xp.xp);
      const after = levelInfo(u.xp).level;
      if (after > before) levelUp = after;
      boardCache = null;
      persist();
    }
    return send(res, 200, { ...result, xp: xp.xp, xpParts: xp.parts, levelUp, account: acct() });
  }

  // Weapon crates: a weapon from the crate's pool the account doesn't own yet (body.crate:
  // 'classic', the default, or v35.3 'bloodlust').
  if (path === 'box') {
    const crate = CRATES[body.crate ?? 'classic'];
    if (!crate) return send(res, 400, { error: 'No such crate' });
    if (!u) return send(res, 400, { error: 'The playtest admin owns everything already' });
    const pool = cratePool(body.crate ?? 'classic', new Set(u.owned));
    if (!pool.length) return send(res, 400, { error: `You already own every weapon in the ${crate.name}` });
    if (u.coins < crate.cost) return send(res, 400, { error: `The ${crate.name} costs ${crate.cost} coins` });
    const weapon = pool[randomBytes(4).readUInt32BE() % pool.length];
    u.coins -= crate.cost;
    u.owned.push(weapon);
    boardCache = null;
    persist();
    return send(res, 200, { weapon, name: WEAPONS[weapon].name, account: acct() });
  }

  // Cosmetic wheels (v35.3; v35.6 three tiers over every cosmetic, catalog.js WHEELS): a rarity with
  // the wheel's odds, then any shop cosmetic of that rarity (duplicates possible).
  if (path === 'wheel') {
    if (!u) return send(res, 400, { error: 'The playtest admin owns everything already' });
    const wheel = WHEELS[body.wheel]; // v35.6: 'basic' | 'elite' | 'luxury'
    if (!wheel) return send(res, 400, { error: 'No such wheel' });
    if (u.coins < wheel.price) return send(res, 400, { error: `A spin costs ${wheel.price} coins` });
    const won = spinWheel(body.wheel, { rand: () => randomBytes(4).readUInt32BE() / 2 ** 32 });
    if (!won) return send(res, 400, { error: 'Nothing on this wheel right now' });
    const dupe = ownsC(u, won.key);
    u.coins -= wheel.price;
    addCopy(u, won.key);
    statsOf(u).coinsSpent = (statsOf(u).coinsSpent ?? 0) + wheel.price;
    boardCache = null;
    persist();
    return send(res, 200, { key: won.key, rarity: won.rarity, dupe, account: acct() });
  }

  // ---- v35.5: sell back and the marketplace (src/game/market.js) ----
  // sell { key }: one copy back to the game for half its price.
  if (path === 'sell') {
    if (!u) return send(res, 400, { error: 'The playtest admin can’t sell' });
    const key = body.key;
    if (!sellable(key)) return send(res, 400, { error: 'That can’t be sold' });
    if (!takeCopy(u, key)) return send(res, 400, { error: 'You don’t have that' });
    const coins = sellValue(key);
    u.coins += coins;
    boardCache = null;
    persist();
    return send(res, 200, { coins, account: acct() });
  }
  if (path.startsWith('market/')) {
    if (!u) return send(res, 400, { error: 'The playtest admin can’t use the market' });
    if (isTester(u) && path !== 'market/seen') return send(res, 400, { error: 'Tester accounts can’t use the market' });
    const done = (extra = {}) => { persist(); return send(res, 200, { ...marketView(u), ...extra, account: acct() }); };
    const me = keyOf(u);
    if (path === 'market/list') {
      const key = body.key, price = Math.round(Number(body.price));
      if (!sellable(key)) return send(res, 400, { error: 'That can’t be sold' });
      if (levelOf(u) < MARKET_LEVEL) return send(res, 400, { error: `Reach level ${MARKET_LEVEL} to sell on the market` });
      const [lo, hi] = priceRange(key);
      if (!Number.isFinite(price) || price < lo || price > hi) return send(res, 400, { error: `Price it between ${lo} and ${hi} coins` });
      if (liveListings().filter((l) => l.seller === me).length >= MAX_LISTINGS) return send(res, 400, { error: `You can have ${MAX_LISTINGS} items listed at once` });
      if (!takeCopy(u, key)) return send(res, 400, { error: 'You don’t have that' });
      db.market.listings.push({ id: randomBytes(6).toString('hex'), seller: me, key, price, at: Date.now() });
      return done();
    }
    if (path === 'market/seen') { u.marketSeen = Date.now(); return done(); }
    const l = liveListings().find((x) => x.id === body.id);
    if (!l) return send(res, 400, { error: 'That listing is gone (sold or taken down)' });
    if (path === 'market/cancel') {
      if (l.seller !== me) return send(res, 400, { error: 'Not your listing' });
      db.market.listings = db.market.listings.filter((x) => x !== l);
      addCopy(u, l.key);
      return done();
    }
    if (path === 'market/buy') {
      if (l.seller === me) return send(res, 400, { error: 'That’s your own listing' });
      if (Number(body.price) !== l.price) return send(res, 400, { error: 'The price changed: have another look' });
      if (u.coins < l.price) return send(res, 400, { error: `That costs ${l.price} coins` });
      const seller = db.users[l.seller];
      db.market.listings = db.market.listings.filter((x) => x !== l);
      u.coins -= l.price;
      addCopy(u, l.key);
      const got = sellerGets(l.price);
      if (seller) {
        seller.coins += got;
        seller.marketSold = [...(seller.marketSold ?? []), { key: l.key, price: l.price, got, buyer: u.name, at: Date.now() }].slice(-30);
      }
      db.market.sales = [...db.market.sales, { key: l.key, price: l.price, at: Date.now() }].slice(-3000);
      boardCache = null;
      return done({ bought: l.key });
    }
    return send(res, 404, { error: 'Not found' });
  }

  if (path === 'coins/checkout') {
    if (!u) return send(res, 400, { error: 'The playtest admin has endless coins' });
    if (isTester(u)) return send(res, 400, { error: 'Tester accounts have endless coins' });
    if (!paymentsOn) return send(res, 400, { error: 'Buying coins isn’t open yet' });
    // Coins are sold on the official website only, not inside the itch.io or CrazyGames builds.
    if (/(^|\.)(itch\.(zone|io)|crazygames\.[a-z.]+)$/.test(new URL(req.headers.origin || 'http://x').hostname)) return send(res, 400, { error: 'Buy coins on stickmen.party' });
    const pack = COIN_PACKS.find((p) => p.id === body.pack);
    if (!pack) return send(res, 400, { error: 'No such pack' });
    if (limited(ip)) return send(res, 429, { error: 'Too many attempts, wait a minute' });
    const proto = req.headers['x-forwarded-proto'] ?? (/^(localhost|127\.)/.test(req.headers.host ?? '') ? 'http' : 'https');
    const base = (process.env.PUBLIC_URL || `${proto}://${req.headers.host}`).replace(/\/$/, '');
    try { return send(res, 200, { url: await createCheckout({ pack, userKey: u.name.toLowerCase(), base }) }); } catch (e) {
      console.error('stripe checkout', e.message);
      return send(res, 502, { error: 'Couldn’t reach the payment page, try again in a moment' });
    }
  }

  if (path === 'invite/redeem') {
    if (!u) return send(res, 400, { error: 'The playtest admin can’t be invited' });
    if (limited(ip)) return send(res, 429, { error: 'Too many attempts, wait a minute' });
    if (u.invitedBy) return send(res, 400, { error: 'You’ve already used an invite code' });
    if (levelOf(u) >= INVITE_LEVEL) return send(res, 400, { error: `Invite codes are for players below level ${INVITE_LEVEL}` });
    const code = cleanCode(body.code);
    const key = codes.get(code);
    const by = key && db.users[key];
    if (!by) return send(res, 400, { error: 'No such invite code' });
    const me = u.name.toLowerCase();
    if (by === u) return send(res, 400, { error: 'That’s your own code' });
    if (by.invitedBy === me) return send(res, 400, { error: `${by.name} used your code, so you can’t use theirs` });
    u.invitedBy = key;
    by.invitees = [...new Set([...(by.invitees ?? []), me])];
    if ((u.friends ?? []).length < MAX_FRIENDS && (by.friends ?? []).length < MAX_FRIENDS) befriend(u, by);
    persist();
    return send(res, 200, { account: acct(), friend: by.name });
  }

  if (path === 'polls/vote') {
    if (!u) return send(res, 400, { error: 'The playtest admin can’t vote' });
    const p = POLL[body.id];
    if (!p) return send(res, 400, { error: 'No such poll' });
    if (!pollOpen(p)) return send(res, 400, { error: 'This poll has closed' });
    if (!p.options.some((o) => o.id === body.option)) return send(res, 400, { error: 'Pick one of the options' });
    db.polls ??= {};
    db.polls[p.id] = { ...(db.polls[p.id] ?? {}), [keyOf(u)]: body.option };
    persist();
    return send(res, 200, pollsView(u));
  }

  // ---- v31: login streak, gifts, reports ----
  if (path === 'streak/claim') {
    if (!u) return send(res, 400, { error: 'The playtest admin has nothing to claim' });
    const sv = streakView(u);
    if (sv.claimed) return send(res, 400, { error: 'Already claimed today: come back tomorrow!' });
    const days = sv.days + 1;
    const coins = streakReward(days);
    u.coins += coins;
    statsOf(u).coinsEarned += coins;
    u.streak = { last: dayOf(), days, best: Math.max(u.streak?.best ?? 0, days) };
    let charm = null;
    if (days >= 7 && !u.cosmetics.includes(STREAK_CHARM)) { u.cosmetics.push(STREAK_CHARM); charm = STREAK_CHARM; }
    boardCache = null;
    persist();
    return send(res, 200, { ...questsView(u), account: acct(), coins, charm });
  }

  // v35.4: a gift is one of your own cosmetics, handed over: free, and you no longer have it.
  if (path === 'gift/check' || path === 'gift') {
    if (!u) return send(res, 400, { error: 'The playtest admin can’t send gifts' });
    if (isTester(u)) return send(res, 400, { error: 'Tester accounts can’t send gifts' });
    const c = COSMETIC[body.key];
    if (!tradable(c)) return send(res, 400, { error: 'That can’t be gifted' });
    if (!ownsC(u, c.key)) return send(res, 400, { error: `You don’t have ${c.name}` });
    if (path === 'gift/check') {
      const friends = (u.friends ?? []).map((k) => db.users[k]).filter(Boolean).map((f) => ({ ...person(f), owns: ownsC(f, c.key) }));
      return send(res, 200, { friends });
    }
    const t = db.users[String(body.name ?? '').toLowerCase()];
    if (!t || !(u.friends ?? []).includes(keyOf(t))) return send(res, 400, { error: 'You can only send gifts to friends' });
    if (blocks(u, t)) return send(res, 400, { error: `You can’t send ${t.name} a gift` });
    if (isTester(t)) return send(res, 400, { error: `${t.name} is a tester: their items reset every update` });
    takeCopy(u, c.key);
    addCopy(t, c.key); // (v35.5: a duplicate if they have it already)
    t.giftsIn = [...(t.giftsIn ?? []), { from: keyOf(u), fromName: u.name, key: c.key, at: Date.now() }].slice(-20);
    statsOf(u).gifts++;
    boardCache = null;
    persist();
    return send(res, 200, { account: acct() });
  }

  // v35.4: trades. trade/items { name }: what each side could put in; trade/send { name, give, want };
  // trade/{accept,decline,cancel} { id }. Each answers with the friends view (+ account).
  if (path.startsWith('trade/')) {
    if (!u) return send(res, 400, { error: 'The playtest admin can’t trade' });
    if (isTester(u) && path !== 'trade/decline' && path !== 'trade/cancel') return send(res, 400, { error: 'Tester accounts can’t trade' });
    const me = keyOf(u);
    const done = () => { persist(); return send(res, 200, { ...friendsView(u), account: acct() }); };
    if (path === 'trade/items' || path === 'trade/send') {
      const t = db.users[String(body.name ?? '').toLowerCase()];
      if (!t || t === u || !(u.friends ?? []).includes(keyOf(t))) return send(res, 400, { error: 'You can only trade with friends' });
      if (blocks(u, t)) return send(res, 400, { error: `You can’t trade with ${t.name}` });
      if (isTester(t)) return send(res, 400, { error: `${t.name} is a tester: their items reset every update` });
      const mine = (u.cosmetics ?? []).filter((k) => tradable(COSMETIC[k]));
      const theirs = (t.cosmetics ?? []).filter((k) => tradable(COSMETIC[k]));
      if (path === 'trade/items') return send(res, 200, { mine, theirs, mineCopies: extraOf(u), theirsCopies: extraOf(t), max: TRADE_MAX_ITEMS });
      const list = (v) => (Array.isArray(v) ? [...new Set(v.filter((k) => typeof k === 'string'))] : []);
      const give = list(body.give), want = list(body.want);
      if (!give.length && !want.length) return send(res, 400, { error: 'Pick something to trade' });
      if (give.length > TRADE_MAX_ITEMS || want.length > TRADE_MAX_ITEMS) return send(res, 400, { error: `Up to ${TRADE_MAX_ITEMS} items on each side` });
      if (!give.every((k) => mine.includes(k)) || !want.every((k) => theirs.includes(k))) return send(res, 400, { error: 'Those items can’t be traded' });
      if (give.some((k) => want.includes(k))) return send(res, 400, { error: 'You can’t swap an item for itself' });
      const trades = liveTrades();
      if (trades.filter((x) => x.from === me).length >= TRADE_MAX_OUT) return send(res, 400, { error: `You have ${TRADE_MAX_OUT} trades waiting: cancel one first` });
      if (trades.filter((x) => x.to === keyOf(t)).length >= TRADE_MAX_IN) return send(res, 400, { error: `${t.name} has too many trades waiting` });
      trades.push({ id: randomBytes(6).toString('hex'), from: me, to: keyOf(t), give, want, at: Date.now() });
      return done();
    }
    const trade = liveTrades().find((x) => x.id === body.id);
    if (!trade) return send(res, 400, { error: 'That trade is no longer open' });
    const drop = () => { db.trades = db.trades.filter((x) => x !== trade); };
    if (path === 'trade/cancel') { if (trade.from !== me) return send(res, 400, { error: 'Not your trade' }); drop(); return done(); }
    if (trade.to !== me) return send(res, 400, { error: 'Not your trade' });
    if (path === 'trade/decline') { drop(); return done(); }
    if (path !== 'trade/accept') return send(res, 404, { error: 'Not found' });
    const why = isTester(db.users[trade.from]) ? `${db.users[trade.from].name} is a tester now` : tradeProblem(trade);
    if (why) { drop(); persist(); return send(res, 400, { error: `${why}, so the trade was called off` }); }
    const from = db.users[trade.from];
    for (const k of trade.give) { takeCopy(from, k); addCopy(u, k); }
    for (const k of trade.want) { takeCopy(u, k); addCopy(from, k); }
    drop();
    boardCache = null;
    return done();
  }

  if (path === 'gift/seen') {
    if (u) { u.giftsIn = (u.giftsIn ?? []).map((g) => ({ ...g, seen: true })); persist(); }
    return send(res, 200, u ? friendsView(u) : {});
  }

  if (path === 'report') {
    if (!u) return send(res, 400, { error: 'The playtest admin can’t send reports' });
    const t = db.users[String(body.name ?? '').toLowerCase()];
    if (!t || t === u) return send(res, 400, { error: 'No player with that name' });
    const reason = REPORT_REASONS.includes(body.reason) ? body.reason : null;
    if (!reason) return send(res, 400, { error: 'Pick a reason' });
    const now = Date.now();
    u.reportsSent = (u.reportsSent ?? []).filter((r) => now - r.at < 864e5);
    if (u.reportsSent.some((r) => r.to === keyOf(t))) return send(res, 400, { error: `You’ve already reported ${t.name} today` });
    if (u.reportsSent.length >= 10) return send(res, 429, { error: 'That’s enough reports for today' });
    u.reportsSent.push({ to: keyOf(t), at: now });
    const note = String(body.note ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 300);
    try {
      mkdirSync(dirname(REPORTS), { recursive: true });
      appendFileSync(REPORTS, `${JSON.stringify({ id: randomBytes(6).toString('hex'), at: new Date(now).toISOString(), from: u.name, about: t.name, reason, note })}\n`);
    } catch (e) { console.error('report', e.message); return send(res, 500, { error: 'Couldn’t save the report, try again' }); }
    persist();
    return send(res, 200, { ok: true });
  }

  if (path === 'quests/claim') {
    if (!u) return send(res, 400, { error: 'The playtest admin has nothing to claim' });
    const d = QUEST_BY_ID[body.id];
    if (!d) return send(res, 400, { error: 'No such quest' });
    const q = questState(u, questKind(d.id));
    if (!q.deal.includes(d.id)) return send(res, 400, { error: 'That note isn’t on your board any more' });
    if (q.claimed.includes(d.id)) return send(res, 400, { error: 'Already claimed' });
    if ((q[d.kind] ?? 0) < d.goal) return send(res, 400, { error: 'Not finished yet' });
    q.claimed.push(d.id);
    u.coins += d.coins;
    statsOf(u).quests++;
    statsOf(u).coinsEarned += d.coins;
    boardCache = null;
    persist();
    return send(res, 200, { ...questsView(u), account: acct(), coins: d.coins });
  }

  // v40: swap one note a day for another from its list
  if (path === 'quests/swap') {
    if (!u) return send(res, 400, { error: 'The playtest admin has no quests' });
    const d = QUEST_BY_ID[body.id], day = questState(u, 'daily');
    const q = d && questState(u, questKind(d.id));
    if (!q?.deal.includes(d.id)) return send(res, 400, { error: 'That note isn’t on your board any more' });
    if (day.swapped) return send(res, 400, { error: 'You’ve already swapped a note today' });
    if (q.claimed.includes(d.id) || (q[d.kind] ?? 0) >= d.goal) return send(res, 400, { error: 'That one’s done: claim it instead' });
    q.deal[d.slot] = dealQuest(questKind(d.id), d.slot, new Set(u.owned), (x) => x === d || (q[x.kind] ?? 0) >= x.goal);
    day.swapped = true;
    persist();
    return send(res, 200, { ...questsView(u), swapped: q.deal[d.slot] });
  }

  // v40: the chest for claiming all of today's notes
  if (path === 'quests/chest') {
    if (!u) return send(res, 400, { error: 'The playtest admin has nothing to open' });
    const day = questState(u, 'daily');
    if (day.chest) return send(res, 400, { error: 'You’ve opened today’s chest' });
    if (day.claimed.length < day.deal.length) return send(res, 400, { error: 'Claim all of today’s notes first' });
    day.chest = true;
    const pool = cratePool(CHEST_CRATE, new Set(u.owned));
    const weapon = pool.length ? pool[randomBytes(4).readUInt32BE() % pool.length] : null;
    if (weapon) u.owned.push(weapon);
    else { u.coins += CHEST_COINS; statsOf(u).coinsEarned += CHEST_COINS; }
    boardCache = null;
    persist();
    return send(res, 200, { ...questsView(u), account: acct(), weapon, coins: weapon ? 0 : CHEST_COINS });
  }

  // v40: on to the next chapter of the Barkeep's Tale
  if (path === 'quests/tale') {
    if (!u) return send(res, 400, { error: 'The playtest admin has no quests' });
    const t = taleOf(u), c = TALE[t.at];
    if (!c) return send(res, 400, { error: 'You’ve heard the whole tale' });
    if (t.n < c.goal) return send(res, 400, { error: 'Not finished yet' });
    u.tale = { at: t.at + 1, n: 0 };
    const charm = u.tale.at >= TALE.length && !u.cosmetics.includes(TALE_CHARM) ? TALE_CHARM : null;
    if (charm) u.cosmetics.push(charm);
    boardCache = null;
    persist();
    return send(res, 200, { ...questsView(u), account: acct(), charm });
  }

  // ---- Cosmetics and the shop (v19) ----
  if (path === 'equip' && body.slot === 'avatar') {
    if (!u) return send(res, 200, { account: acct() }); // playtest admin: worn locally
    if (body.key !== null && !AVATAR[body.key]) return send(res, 400, { error: 'Unknown profile picture' });
    u.equipped = { ...cleanLooks(u.equipped, new Set(u.cosmetics)), avatar: body.key ?? undefined };
    if (!body.key) delete u.equipped.avatar;
    boardCache = null;
    persist();
    return send(res, 200, { account: acct() });
  }
  if (path === 'equip') {
    const slot = SLOTS.includes(body.slot) ? body.slot : null;
    if (!slot) return send(res, 400, { error: 'Unknown slot' });
    if (!u) return send(res, 200, { account: acct() }); // playtest admin: worn locally
    const key = body.key ?? null;
    if (key !== null && (COSMETIC[key]?.slot !== slot || !u.cosmetics.includes(key))) return send(res, 400, { error: 'You don’t own that' });
    u.equipped = { ...cleanLooks(u.equipped, new Set(u.cosmetics)), [slot]: key ?? undefined };
    if (key === null) delete u.equipped[slot];
    persist();
    return send(res, 200, { account: acct() });
  }

  if (path === 'buy') {
    if (!u) return send(res, 400, { error: 'The playtest admin owns everything already' });
    const item = shopItem(body.kind, body.key);
    if (!item) return send(res, 400, { error: 'That isn’t for sale' });
    if (item.owned(u)) return send(res, 400, { error: 'You already own that' });
    if (u.coins < item.price) return send(res, 400, { error: `That costs ${item.price} coins` });
    u.coins -= item.price;
    item.give(u);
    boardCache = null;
    persist();
    return send(res, 200, { account: acct() });
  }

  if (path === 'offers/flip' || path === 'offers/buy') {
    if (!u) return send(res, 400, { error: 'The playtest admin owns everything already' });
    const o = offersFor(u);
    const i = Number.isInteger(body.i) ? body.i : -1;
    const card = o.cards[i];
    if (!card) return send(res, 400, { error: 'No such offer' });
    if (path === 'offers/flip') {
      card.flipped = true;
      persist();
      return send(res, 200, offersView(u));
    }
    if (!card.flipped) return send(res, 400, { error: 'Flip the card first' });
    const item = shopItem(card.kind, card.key, true);
    if (!item || card.bought || item.owned(u)) return send(res, 400, { error: 'You already own that' });
    const price = offerPrice(basePrice(card), card.off);
    if (u.coins < price) return send(res, 400, { error: `That costs ${price} coins` });
    u.coins -= price;
    item.give(u);
    card.bought = true;
    boardCache = null;
    persist();
    return send(res, 200, { ...offersView(u), account: acct() });
  }

  return send(res, 404, { error: 'Not found' });
}

// Stripe's calls (checked by signature):
//   checkout.session.completed  a paid session adds its pack's coins, once
//   charge.refunded             takes back the refunded share of those coins
//   charge.dispute.created      a chargeback takes them all back; charge.dispute.closed gives
//                               them back if the dispute was won
// Coins never go below 0: a player who already spent them keeps the items.
function stripeWebhook(req, res) {
  let raw = '';
  req.setEncoding('utf8');
  req.on('data', (c) => { raw += c; if (raw.length > 1e6) req.destroy(); });
  req.on('end', () => {
    const event = verifyWebhook(raw, req.headers['stripe-signature']);
    if (!event) { res.writeHead(400); res.end('bad signature'); return; }
    const o = event.data?.object ?? {};
    if (event.type === 'checkout.session.completed') paid(o);
    else if (event.type === 'charge.refunded') clawBack(o.payment_intent, o.amount ? o.amount_refunded / o.amount : 1);
    else if (event.type === 'charge.dispute.created') clawBack(o.payment_intent, 1);
    else if (event.type === 'charge.dispute.closed' && o.status === 'won') clawBack(o.payment_intent, 0);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{"received":true}');
  });
}

function paid(s) {
  if (s.payment_status !== 'paid' || !s.id || db.payments[s.id]) return;
  const key = String(s.metadata?.user ?? s.client_reference_id ?? '');
  const pack = COIN_PACKS.find((p) => p.id === s.metadata?.pack);
  const u = db.users[key];
  db.payments[s.id] = { user: key, coins: pack?.coins ?? 0, cents: s.amount_total ?? null, at: Date.now(), pi: s.payment_intent ?? null, removed: 0, taken: 0, credited: !!(u && pack) };
  if (u && pack) { u.coins += pack.coins; boardCache = null; }
  else console.error('stripe: paid session without a known account or pack', s.id);
  persist();
}

// Bring the coins taken back for a payment to `share` (0–1) of what it gave.
function clawBack(pi, share) {
  const rec = pi && Object.values(db.payments).find((r) => r.pi === pi);
  if (!rec?.credited) return;
  const target = Math.round(rec.coins * Math.max(0, Math.min(1, share)));
  const u = db.users[rec.user];
  const d = target - rec.removed;
  if (!d) return;
  rec.removed = target;
  // taken: coins actually removed (less than asked if they were already spent); only those are
  // given back when a dispute is won.
  let moved = 0;
  if (u) {
    if (d > 0) { moved = Math.min(u.coins, d); u.coins -= moved; rec.taken = (rec.taken ?? 0) + moved; }
    else { moved = Math.min(rec.taken ?? 0, -d); u.coins += moved; rec.taken -= moved; }
    boardCache = null;
  }
  console.log(`stripe: ${d > 0 ? 'took back' : 'returned'} ${moved} coins for ${rec.user}`);
  persist();
}

// A weapon or cosmetic in the shop: { price, owned(u), give(u) }, or null if it can't be bought.
// fromOffer: a daily offer already dealt (a seasonal item stays buyable until the offers reset).
function shopItem(kind, key, fromOffer = false) {
  if (kind === 'weapon' && WEAPONS[key]) {
    return { price: WEAPON_PRICE, owned: (u) => u.owned.includes(key), give: (u) => u.owned.push(key) };
  }
  // v35.3: cosmetics can't be bought outright any more (wheels instead), only from a daily offer.
  const c = kind === 'cosmetic' && fromOffer ? COSMETIC[key] : null;
  if (c && priceOf(c) != null) {
    return { price: priceOf(c), owned: (u) => u.cosmetics.includes(key), give: (u) => u.cosmetics.push(key) };
  }
  return null;
}

// Today's offers for an account, dealt on its first look each (UTC) day.
function offersFor(u) {
  grant(u);
  const day = offerDay();
  if (u.offers?.day !== day) {
    const cards = dealOffers({
      weaponKeys: WEAPON_KEYS,
      owned: { weapons: new Set(u.owned), cosmetics: new Set(u.cosmetics) },
      rand: () => randomBytes(4).readUInt32BE() / 2 ** 32,
    });
    u.offers = { day, cards: cards.map((c) => ({ ...c, flipped: false, bought: false })) };
    persist();
  }
  return u.offers;
}

// Face-down cards hide what they are.
function offersView(u) {
  const o = offersFor(u);
  return {
    resetsAt: nextOfferReset(),
    cards: o.cards.map((c) => {
      if (!c.flipped) return { flipped: false };
      const owned = c.kind === 'weapon' ? u.owned.includes(c.key) : u.cosmetics.includes(c.key);
      return { flipped: true, kind: c.kind, key: c.key, off: c.off, base: basePrice(c), price: offerPrice(basePrice(c), c.off), bought: c.bought, owned };
    }),
  };
}
