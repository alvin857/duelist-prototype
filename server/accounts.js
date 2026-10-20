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
//   PLAYTEST=1 (the cloudflared host): nobody signs in, everyone is the admin account, which owns
//   every weapon.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { BOX_COST, COIN_PACKS, STARTER_WEAPONS, boxPool, matchCoins } from '../src/game/economy.js';
import { createCheckout, paymentsOn, verifyWebhook } from './payments.js';
import { WEAPONS, WEAPON_KEYS } from '../src/game/weapons/index.js';
import { COSMETIC, COSMETIC_KEYS, HALLOWEEN_KOS, SLOTS, WEAPON_PRICE, basePrice, cleanLooks, dealOffers, forSale, nextOfferReset, offerDay, offerPrice, priceOf } from '../src/game/cosmetics/catalog.js';
import { GOOGLE_CLIENT_ID, verifyGoogleToken } from './google.js';
import { QUESTS, QUEST_BY_ID, WIN_ROUNDS, questPeriod } from '../src/game/quests.js';

const scryptAsync = promisify(scrypt);
export const PLAYTEST = /^(1|true|yes)$/i.test(process.env.PLAYTEST ?? '');
const FILE = process.env.ACCOUNTS_FILE || join(dirname(fileURLToPath(import.meta.url)), 'data', 'accounts.json');
const MAX_SESSIONS = 10;
const MATCH_TTL = 3 * 3600e3;
const ADMIN_PLAYERS = join(dirname(fileURLToPath(import.meta.url)), 'adminplayers.json');
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;

const ADMIN = { name: 'admin', admin: true, coins: null, owned: WEAPON_KEYS, cosmetics: COSMETIC_KEYS, equipped: {} };

// ---- Store -------------------------------------------------------------------------------------
// payments: Stripe session id → { user, coins, cents, at, pi (payment intent), removed (coins due
// back after refunds / disputes), taken (coins actually removed) }
let db = { users: {}, payments: {} };
if (existsSync(FILE)) {
  try { db = JSON.parse(readFileSync(FILE, 'utf8')); db.users ??= {}; db.payments ??= {}; } catch (e) { console.error(`accounts: could not read ${FILE}:`, e.message); process.exit(1); }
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

// A restart (deploy.sh, systemd) doesn't lose the last changes: save them before exiting.
for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => { if (saveTimer) save(); process.exit(0); });

const sha = (s) => createHash('sha256').update(s).digest('hex');
// Gifts an account qualifies for (granted whenever the account is looked at).
function grant(u) {
  u.cosmetics ??= [];

  if (u.google && !u.cosmetics.includes('testerCape')) { u.cosmetics.push('testerCape'); persist(); }
  if (halloweenKos(u) >= HALLOWEEN_KOS && !u.cosmetics.includes('ghostCape')) { u.cosmetics.push('ghostCape'); persist(); }
}

// K.O.s scored this October (0 outside October).
function halloweenKos(u, now = new Date()) {
  return now.getUTCMonth() === 9 && u.halloween?.year === now.getUTCFullYear() ? u.halloween.kos : 0;
}

// Count K.O.s on the account (leaderboard, quests, and in October towards the Ghost Cape).
function addKos(u, n) {
  if (!n) return;
  u.kills = (u.kills ?? 0) + n;
  const now = new Date();
  if (now.getUTCMonth() === 9) u.halloween = { year: now.getUTCFullYear(), kos: halloweenKos(u, now) + n };
  questProgress(u, { kos: n });
  grant(u);
}

// ---- Quests (v21) ------------------------------------------------------------------------------
// u.quests = { daily: { period, kos, wins, claimed: [ids] }, weekly: { … } }, started afresh each period.
function questState(u, kind) {
  const period = questPeriod(kind).id;
  u.quests ??= {};
  if (u.quests[kind]?.period !== period) u.quests[kind] = { period, kos: 0, wins: 0, claimed: [] };
  return u.quests[kind];
}
function questProgress(u, { kos = 0, wins = 0 }) {
  for (const kind of Object.keys(QUESTS)) {
    const q = questState(u, kind);
    q.kos += kos;
    q.wins += wins;
  }
  persist();
}
// A won game counts for the win quests when it was played to WIN_ROUNDS or more.
export function creditWin(u, rounds) {
  if (u && rounds >= WIN_ROUNDS) questProgress(u, { wins: 1 });
}

function questsView(u) {
  const out = {};
  for (const [kind, list] of Object.entries(QUESTS)) {
    const q = questState(u, kind);
    out[kind] = {
      resetsAt: questPeriod(kind).resetsAt,
      items: list.map((d) => ({ id: d.id, progress: Math.min(d.goal, q[d.kind]), claimed: q.claimed.includes(d.id) })),
    };
  }
  out.special = { halloweenKos: halloweenKos(u), october: new Date().getUTCMonth() === 9, google: !!u.google };
  return out;
}
const publicView = (u) => {
  grant(u);
  return {
    name: u.name, admin: false, coins: u.coins, owned: u.owned, kills: u.kills ?? 0, google: !!u.google, hasPassword: !!u.hash,
    cosmetics: u.cosmetics, equipped: cleanLooks(u.equipped, new Set(u.cosmetics)), halloweenKos: halloweenKos(u),
  };
};
const googleUser = (sub) => Object.values(db.users).find((x) => x.google === sub) ?? null;

// A free player name from a Google profile name ("Ana María" → "AnaMaria", "AnaMaria2", …).
function suggestName(raw) {
  const base = (raw.normalize('NFKD').replace(/[^A-Za-z0-9_]/g, '') || 'Player').slice(0, 12).padEnd(3, '0');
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
  return new Set(u ? u.owned : STARTER_WEAPONS);
}

// Whether a websocket player's account is listed in adminplayers.json.
export function isAdminPlayer(token) {
  const u = accountFor(token);
  if (!u) return false;
  try {
    const names = JSON.parse(readFileSync(ADMIN_PLAYERS, 'utf8'));
    return Array.isArray(names) && names.some((n) => typeof n === 'string' && n.toLowerCase() === u.name.toLowerCase());
  } catch { return false; }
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
export function creditKill(u, { instantKO = false } = {}) {
  if (!u) return;
  if (instantKO) u.kills = (u.kills ?? 0) + 1;
  else addKos(u, 1);
  boardCache = null;
  persist();
}

// ---- Leaderboard -------------------------------------------------------------------------------
const BOARD_SIZE = 25;
const STATS = { kills: (u) => u.kills ?? 0, weapons: (u) => u.owned.length, coins: (u) => u.coins };
let boardCache = null; // { at, ranked: { stat: [user…] } }
function ranked() {
  if (boardCache && Date.now() - boardCache.at < 10e3) return boardCache.ranked;
  const users = Object.values(db.users);
  const out = {};
  for (const [k, f] of Object.entries(STATS)) out[k] = [...users].sort((a, b) => f(b) - f(a) || a.name.localeCompare(b.name));
  boardCache = { at: Date.now(), ranked: out };
  return out;
}
function leaderboard(me) {
  const all = ranked();
  const boards = {};
  for (const [k, f] of Object.entries(STATS)) {
    const list = all[k];
    const row = (u, i) => ({ rank: i + 1, name: u.name, value: f(u) });
    const i = me ? list.indexOf(me) : -1;
    boards[k] = { top: list.slice(0, BOARD_SIZE).map(row), you: i >= 0 ? row(me, i) : null };
  }
  return { players: Object.keys(db.users).length, boards };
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

  if (path === 'signup' || path === 'login') {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
    if (PLAYTEST) return send(res, 400, { error: 'Playtest server: everyone is signed in as admin' });
    if (limited(ip)) return send(res, 429, { error: 'Too many attempts, wait a minute' });
    const { name, password } = await readBody(req);
    if (typeof name !== 'string' || typeof password !== 'string') return send(res, 400, { error: 'Name and password required' });
    const key = name.toLowerCase();
    if (path === 'signup') {
      if (!NAME_RE.test(name)) return send(res, 400, { error: 'Name: 3–16 letters, digits or _' });
      if (password.length < 6 || password.length > 128) return send(res, 400, { error: 'Password: at least 6 characters' });
      if (db.users[key] || key === 'admin') return send(res, 409, { error: 'That name is taken' });
      const u = { name, ...(await hashPassword(password)), coins: 0, owned: [...STARTER_WEAPONS], cosmetics: [], equipped: {}, created: Date.now(), sessions: [] };
      db.users[key] = u;
      return send(res, 200, { token: newSession(u), account: publicView(u) });
    }
    const u = db.users[key];
    if (!(await passwordOk(u, password))) return send(res, 401, { error: u && !u.hash ? 'This account signs in with Google' : 'Wrong name or password' });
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
      if (!NAME_RE.test(name)) return send(res, 400, { error: 'Name: 3–16 letters, digits or _' });
      if (db.users[name.toLowerCase()] || name.toLowerCase() === 'admin') return send(res, 409, { error: 'That name is taken' });
      u = { name, google: g.sub, coins: 0, owned: [...STARTER_WEAPONS], cosmetics: [], equipped: {}, created: Date.now(), sessions: [] };
      db.users[name.toLowerCase()] = u;
    }
    return send(res, 200, { token: newSession(u), account: publicView(u) });
  }

  const u = userFor(req);
  const acct = () => (u ? publicView(u) : ADMIN);
  if (!u && !PLAYTEST) return send(res, 401, { error: 'Not signed in' });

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
    if (!viaGoogle && !(await passwordOk(u, String(body.password ?? '')))) return send(res, 401, { error: u.hash ? 'Wrong password' : 'Confirm with Google first' });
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
    });
    if (u) {
      u.coins += result.coins;
      if (m.instantKO) u.kills = (u.kills ?? 0) + kills; // on the leaderboard, but no quest progress
      else {
        addKos(u, kills);
        // a win needs time for its rounds (a few seconds each at the very least)
        if (won && m.gameMode === 'classic' && elapsed >= m.rounds * 4) creditWin(u, m.rounds);
      }
      boardCache = null;
      persist();
    }
    return send(res, 200, { ...result, account: acct() });
  }

  // The classic box: a classic weapon the account doesn't own yet.
  if (path === 'box') {
    const pool = boxPool(new Set(u ? u.owned : WEAPON_KEYS));
    if (!pool.length) return send(res, 400, { error: 'You already own every classic weapon' });
    if (u.coins < BOX_COST) return send(res, 400, { error: `The classic box costs ${BOX_COST} coins` });
    const weapon = pool[randomBytes(4).readUInt32BE() % pool.length];
    u.coins -= BOX_COST;
    u.owned.push(weapon);
    boardCache = null;
    persist();
    return send(res, 200, { weapon, name: WEAPONS[weapon].name, account: acct() });
  }

  if (path === 'coins/checkout') {
    if (!u) return send(res, 400, { error: 'The playtest admin has endless coins' });
    if (!paymentsOn) return send(res, 400, { error: 'Buying coins isn’t open yet' });
    // Coins are sold on the official website only, not inside the itch.io build.
    if (/(^|\.)itch\.(zone|io)$/.test(new URL(req.headers.origin || 'http://x').hostname)) return send(res, 400, { error: 'Buy coins on stickmen.party' });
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

  if (path === 'quests/claim') {
    if (!u) return send(res, 400, { error: 'The playtest admin has nothing to claim' });
    const d = QUEST_BY_ID[body.id];
    if (!d) return send(res, 400, { error: 'No such quest' });
    const kind = Object.keys(QUESTS).find((k) => QUESTS[k].includes(d));
    const q = questState(u, kind);
    if (q.claimed.includes(d.id)) return send(res, 400, { error: 'Already claimed' });
    if (q[d.kind] < d.goal) return send(res, 400, { error: 'Not finished yet' });
    q.claimed.push(d.id);
    u.coins += d.coins;
    boardCache = null;
    persist();
    return send(res, 200, { ...questsView(u), account: acct(), coins: d.coins });
  }

  // ---- Cosmetics and the shop (v19) ----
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
  const c = kind === 'cosmetic' ? COSMETIC[key] : null;
  if (c && (fromOffer ? priceOf(c) != null : forSale(c))) {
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
