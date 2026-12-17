import { useSyncExternalStore } from 'react';
import { STARTER_WEAPONS } from '../game/economy.js';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { COSMETIC_KEYS, cleanLooks } from '../game/cosmetics/catalog.js';
import { api } from './api.js';
import { onCrazyGames } from '../site.js';

// The player's account (v11), shared by every screen:
//   { status: 'loading' | 'playtest' | 'signed-in' | 'guest', name, coins, owned: Set, offline,
//     google (signs in with Google), hasPassword, googleClientId (null: no Google sign-in here),
//     cosmetics: Set, looks: { hat, cape, gloves, trail, avatar } (worn; v19),
//     copies: { key: extra copies beyond the first } (v35.5; see countOf),
//     profile: { level, stats, events, favorite, … } (v27, server accounts.js profileOf), xp,
//     roles: ['admin' | 'tester'] (v36), endless (a tester: endless coins) }
// Playtest servers sign everyone in as admin (every weapon). Guests (not signed in, or the server
// can't be reached) play with the starter weapons and earn nothing: coins live on the server.
const TOKEN = 'authToken';
const CACHE = 'account';

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage blocked */ } };

const GUEST = { status: 'guest', name: 'Guest', coins: 0, owned: new Set(STARTER_WEAPONS), cosmetics: new Set(), looks: {}, offline: false };
const ADMIN_LOOKS = 'adminLooks'; // the playtest admin's outfit, kept on this device

let googleClientId = null; // from the server's /api/config
let payments = false; // coins can be bought (v22)
let state = { ...GUEST, status: 'loading', googleClientId };
let token = read(TOKEN);
const listeners = new Set();

function set(next) {
  state = { ...next, googleClientId, payments };
  for (const l of listeners) l();
}

function fromServer(a, offline = false) {
  if (a.admin) {
    const looks = cleanLooks(JSON.parse(read(ADMIN_LOOKS) ?? 'null'));
    return { status: 'playtest', name: 'admin', coins: null, owned: new Set(WEAPON_KEYS), cosmetics: new Set(COSMETIC_KEYS), looks, offline };
  }
  const cosmetics = new Set(a.cosmetics ?? []);
  const looks = cleanLooks(a.equipped, cosmetics);
  write(CACHE, JSON.stringify({ name: a.name, owned: a.owned, cosmetics: [...cosmetics], looks }));
  return { status: 'signed-in', name: a.name, coins: a.coins, roles: a.roles ?? [], endless: !!a.endless, owned: new Set(a.owned), cosmetics, copies: a.copies ?? {}, looks, offline, google: !!a.google, crazygames: !!a.crazygames, hasPassword: a.hasPassword !== false, halloweenKos: a.halloweenKos ?? 0, profile: a.profile ?? null, invite: a.invite ?? null };
}

// Whether this server offers Google sign-in (its OAuth client ID).
async function loadConfig() {
  try {
    const c = await api('config');
    googleClientId = c.googleClientId ?? null;
    payments = !!c.payments;
    set(state);
  } catch { /* offline */ }
}

// Drop the session on this device and fall back to guest.
function forget() {
  token = null;
  write(TOKEN, null);
  write(CACHE, null);
  set(GUEST);
}

export async function refresh() {
  try {
    const { account } = await api('me', { token });
    set(fromServer(account));
    usePendingInvite();
  } catch (e) {
    if (e.status === 401) { forget(); return; }
    // Offline: a signed-in player keeps their weapons (cached) but can't earn or spend.
    const cached = token && JSON.parse(read(CACHE) ?? 'null');
    set(cached ? { status: 'signed-in', name: cached.name, coins: null, owned: new Set(cached.owned), cosmetics: new Set(cached.cosmetics ?? []), looks: cleanLooks(cached.looks), offline: true } : { ...GUEST, offline: true });
  }
}

async function auth(path, name, password) {
  const res = await api(path, { body: { name, password } });
  token = res.token;
  write(TOKEN, token);
  set(fromServer(res.account));
  usePendingInvite();
}

// ---- Invite a Friend (v29) ----
// An ?invite=CODE link keeps the code on this device until the player is signed in, then uses it
// (when they still can).
const PENDING_INVITE = 'pendingInvite';
export const pendingInvite = () => read(PENDING_INVITE);
export function keepInvite(code) { if (code) write(PENDING_INVITE, code); }
export async function redeemInvite(code) {
  const res = await api('invite/redeem', { token, body: { code } });
  write(PENDING_INVITE, null);
  set(fromServer(res.account));
  return res.friend;
}
function usePendingInvite() {
  const code = read(PENDING_INVITE);
  if (!code || state.status !== 'signed-in') return;
  if (!state.invite?.canRedeem) { write(PENDING_INVITE, null); return; }
  redeemInvite(code).catch(() => write(PENDING_INVITE, null));
}
export const signIn = (name, password) => auth('login', name, password);
export const signUp = (name, password) => auth('signup', name, password);

// Sign in with a Google ID token. A first-time Google user gets { needName, suggestion } back and
// calls again with the name they picked.
export async function signInWithGoogle(credential, name) {
  const res = await api('google', { body: { credential, ...(name ? { name } : {}) } });
  if (res.needName) return res;
  token = res.token;
  write(TOKEN, token);
  set(fromServer(res.account));
  usePendingInvite();
  return null;
}

// Add Google sign-in to the signed-in account.
export async function linkGoogle(credential) {
  const res = await api('google/link', { token, body: { credential } });
  set(fromServer(res.account));
}

// CrazyGames build (account/crazygames.js): sign in with a CrazyGames token. The server keeps the
// account signed in here when it's theirs (or links it), else signs in theirs.
export async function signInWithCrazyGames(cgToken) {
  const res = await api('crazygames', { token, body: { token: cgToken } });
  if (res.token) { token = res.token; write(TOKEN, token); }
  set(fromServer(res.account));
  usePendingInvite();
}

export async function signOut() {
  if (onCrazyGames()) { try { sessionStorage.setItem('cgSignedOut', '1'); } catch { /* fine */ } }
  api('logout', { token, body: {} }).catch(() => {});
  forget();
}

// Who can earn coins right now (a signed-in, online account; the playtest admin sees results too).
export const canEarn = (s = state) => !s.offline && (s.status === 'signed-in' || s.status === 'playtest');

// Account management: each is confirmed with { password } or, for a Google account,
// { credential } (a fresh Google sign-in), and throws with the server's message.
export async function changePassword(confirm, newPassword) {
  const res = await api('password', { token, body: { ...confirm, newPassword } });
  set(fromServer(res.account));
}
export async function signOutEverywhere(confirm) {
  await api('logout-all', { token, body: confirm });
  forget();
}
export async function deleteAccount(confirm) {
  await api('delete', { token, body: confirm });
  forget();
}

// A bot match: returns its id (or null when it can't pay out), then report it with endMatch.
// rounds / instantKO / damage / randomBot: the match's rules (they change the pay and what counts for quests).
export async function startMatch({ botLevel, gameMode, rounds, instantKO, damage, randomBot }) {
  if (!canEarn()) return null;
  try { return (await api('match/start', { token, body: { botLevel, gameMode, rounds, instantKO, damage, randomBot } })).id; } catch { return null; }
}

export async function endMatch(id, stats) {
  if (!id) return null;
  try {
    const res = await api('match/end', { token, body: { id, ...stats } });
    set(fromServer(res.account));
    return res;
  } catch { return null; }
}

// Spend BOX_COST on a weapons box: { weapon, name, duplicate }. Throws with the server's message.
// crate: 'classic', (v35.3) 'bloodlust' (v36) 'olympus' or (v37) 'garden' (economy.js CRATES).
export async function openBox(crate = 'classic') {
  const res = await api('box', { token, body: { crate } });
  set(fromServer(res.account));
  return res;
}

// One spin of a cosmetic wheel (catalog.js WHEELS; v35.6: 'basic' | 'elite' | 'luxury'): { key, rarity, dupe }.
export async function spinWheel(wheel) {
  const res = await api('wheel', { token, body: { wheel } });
  set(fromServer(res.account));
  return res;
}

// ---- Shop and cosmetics (v19) -------------------------------------------------------------------

// Wear a cosmetic in its slot (key null: take it off). Shown at once; the server keeps it.
// slot 'avatar' (v27): the profile picture.
export async function equip(slot, key) {
  const looks = { ...state.looks };
  if (key) looks[slot] = key; else delete looks[slot];
  if (state.status === 'playtest') write(ADMIN_LOOKS, JSON.stringify(looks));
  set({ ...state, looks });
  if (state.status !== 'signed-in' || state.offline) return;
  try { set(fromServer((await api('equip', { token, body: { slot, key: key ?? null } })).account)); } catch { /* keeps the local choice */ }
}

// Buy a weapon or cosmetic at full price. Throws with the server's message.
export async function buy(kind, key) {
  const res = await api('buy', { token, body: { kind, key } });
  set(fromServer(res.account));
}

// Anyone's public profile (v27): { name, avatar, level, stats, events, favorite, ranks, … }.
// v36.1: sent with the token, so admins also get lastOnline { online, at, approx }.
export const loadProfile = (name) => api(`profile?name=${encodeURIComponent(name)}`, { token }).then((r) => r.profile);

// Today's daily offers: { resetsAt, cards: [{ flipped, kind, key, off, base, price, bought, owned }] }.
export const loadOffers = () => api('offers', { token });
export const flipOffer = (i) => api('offers/flip', { token, body: { i } });
export async function buyOffer(i) {
  const res = await api('offers/buy', { token, body: { i } });
  set(fromServer(res.account));
  return res;
}

// Buy a coin pack (v22): Stripe's payment page opens in a new tab (opened right away, so popup
// blockers allow it); the coins arrive when Stripe confirms the payment to the server. Throws with
// the server's message.
export async function buyCoins(pack) {
  const tab = window.open('', '_blank');
  try {
    const { url } = await api('coins/checkout', { token, body: { pack } });
    if (tab) tab.location.href = url; else location.href = url;
  } catch (e) {
    tab?.close();
    throw e;
  }
}

// Quests (v21): { daily: { resetsAt, items: [{ id, progress, claimed }] }, weekly, special, streak,
// (v40) swap (today's is left), chest: { claimed, of, open, coins }, tale: { at, progress, charm } }.
export const loadQuests = () => api('quests', { token });
export async function claimQuest(id) {
  const res = await api('quests/claim', { token, body: { id } });
  set(fromServer(res.account));
  return res;
}

// v40: swap a note for another (once a day), open the day's chest ({ weapon } or { coins }), and turn
// the page of the Barkeep's Tale. Each answers with the quests as they are now.
export const swapQuest = (id) => api('quests/swap', { token, body: { id } });
export async function openChest() {
  const res = await api('quests/chest', { token, body: {} });
  set(fromServer(res.account));
  return res;
}
export async function nextChapter() {
  const res = await api('quests/tale', { token, body: {} });
  set(fromServer(res.account));
  return res;
}

// v31: the daily login reward (builds the streak).
export async function claimStreak() {
  const res = await api('streak/claim', { token, body: {} });
  set(fromServer(res.account));
  return res;
}

// v31: gifts. giftCheck(key) → { friends: [{ name, avatar, level, owns }] }; sendGift (v35.4) hands
// one of your own cosmetics to a friend: free, and it leaves your collection.
export const giftCheck = (key) => api('gift/check', { token, body: { key } });
export async function sendGift(name, key) {
  const res = await api('gift', { token, body: { name, key } });
  set(fromServer(res.account));
  return res;
}

// ---- v35.5: duplicates, sell back and the marketplace (src/game/market.js) ----------------------
// How many copies of a cosmetic the account has.
export const countOf = (a, key) => (a.cosmetics?.has(key) ? 1 + (a.copies?.[key] ?? 0) : 0);
export async function sellBack(key) {
  const res = await api('sell', { token, body: { key } });
  set(fromServer(res.account));
  return res;
}
// The market: { items: { key: { count, listings: [{ id, price, seller, mine }], last, avg, sold } },
// mine: [{ id, key, price, at }], sold: [{ key, price, got, buyer, at }], unseen, level }.
export const loadMarket = () => api('market', { token });
async function marketCall(path, body) {
  const res = await api(`market/${path}`, { token, body });
  set(fromServer(res.account));
  return res;
}
export const marketList = (key, price) => marketCall('list', { key, price });
export const marketBuy = (id, price) => marketCall('buy', { id, price });
export const marketCancel = (id) => marketCall('cancel', { id });
export const marketSeen = () => marketCall('seen', {});

export const authToken = () => token;
// v36: the coins to show ('∞' for the playtest admin and testers).
export const coinText = (a) => (a.status === 'playtest' || a.endless ? '∞' : a.coins ?? '–');
export const isAdmin = (a) => !!a.roles?.includes('admin');
// v36: admins review reports.
export const loadReports = () => api('admin/reports', { token });
export const reviewReport = (id, status) => api('admin/reports/review', { token, body: { id, status } });
export const accountNow = () => state;

export function useAccount() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
}

let firstLoad = Promise.resolve();
// Resolves once the account kept on this device has been loaded.
export const accountReady = () => firstLoad;

if (typeof window !== 'undefined') {
  firstLoad = refresh();
  loadConfig();
  // Back from another tab (a coin purchase): pick up the new balance.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.status === 'signed-in') refresh(); });
}
