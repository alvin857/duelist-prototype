import { useEffect, useSyncExternalStore } from 'react';
import { api } from './api.js';
import { accountNow, authToken, refresh, useAccount } from './account.js';

// Friends (v30): the signed-in player's friends list, from GET /api/friends.
//   { friends: [{ name, avatar, level, status: 'lobby' | 'playing' | 'online' | 'offline', room, seen }],
//     incoming: [{ name, avatar, level }], outgoing: [...], invites: [{ name, avatar, level, code, at }], max,
//     v31: blocked: [{ name, avatar, level }], gifts: [{ from, key, at }] (unseen), friends[].watch (a match to watch),
//     v35.4: trades: { incoming, outgoing: [{ id, with, give: [keys], get: [keys], at, ok }] } (give / get from your side) }
// Polled every POLL ms while anything uses it (the main menu does), which also keeps this player
// showing as online to their friends.

const POLL = 20e3; // v30: quick enough for "join me" invites to show up
const EMPTY = { friends: [], incoming: [], outgoing: [], invites: [], blocked: [], gifts: [], trades: { incoming: [], outgoing: [] }, max: 100, loaded: false };
let state = EMPTY;
const listeners = new Set();
function set(next) {
  state = next;
  for (const l of listeners) l();
}

const signedIn = () => accountNow().status === 'signed-in' && !accountNow().offline;

export async function loadFriends() {
  if (!signedIn()) { if (state.loaded) set(EMPTY); return state; }
  try { set({ ...EMPTY, ...(await api('friends', { token: authToken() })), loaded: true }); } catch { /* keep the last list */ }
  return state;
}

// action: add | accept | decline | cancel | remove | block | unblock. Throws with the server's message.
export async function friendAction(action, name) {
  set({ ...EMPTY, ...(await api(`friends/${action}`, { token: authToken(), body: { name } })), loaded: true });
}

// v31: gifts you've been sent were seen.
export async function giftsSeen() {
  set({ ...EMPTY, ...(await api('gift/seen', { token: authToken(), body: {} })), loaded: true });
}

// v35.4: trades with a friend (cosmetics only). tradeItems(name) → { mine, theirs, max }: what you
// could offer them and what of theirs you could ask for.
export const tradeItems = (name) => api('trade/items', { token: authToken(), body: { name } });
export async function sendTrade(name, give, want) {
  set({ ...EMPTY, ...(await api('trade/send', { token: authToken(), body: { name, give, want } })), loaded: true });
}
// action: accept | decline | cancel. An accepted trade changes your cosmetics, so the account reloads.
export async function tradeAction(action, id) {
  try {
    set({ ...EMPTY, ...(await api(`trade/${action}`, { token: authToken(), body: { id } })), loaded: true });
  } catch (e) {
    loadFriends(); // a trade that fell through is gone now
    throw e;
  }
  if (action === 'accept') await refresh();
}

// v31: report a player. reason: name | cheating | harassment | other.
export const REPORT_REASONS = [['name', 'Offensive name'], ['cheating', 'Cheating'], ['harassment', 'Harassment'], ['other', 'Something else']];
export async function reportPlayer(name, reason, note) {
  await api('report', { token: authToken(), body: { name, reason, note } });
}

// Invite friends into the online room you're in: one by name, or every online friend (all).
export async function inviteFriends({ name, all = false }) {
  const res = await api('friends/invite', { token: authToken(), body: all ? { all: true } : { name } });
  set({ ...res, loaded: true });
  return res.sent ?? 1;
}

let users = 0;
let timer = null;
export function useFriends() {
  const s = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
  const a = useAccount();
  useEffect(() => { loadFriends(); }, [a.status, a.name, a.offline]);
  useEffect(() => {
    if (users++ === 0) {
      timer = setInterval(() => { if (!document.hidden) loadFriends(); }, POLL);
    }
    return () => { if (--users === 0) { clearInterval(timer); timer = null; } };
  }, []);
  return s;
}

// How we stand with a player: 'you' | 'friend' | 'incoming' | 'outgoing' | 'none'.
export function relation(s, name, me) {
  const k = name.toLowerCase();
  if (me && k === me.toLowerCase()) return 'you';
  const has = (list) => list.some((p) => p.name.toLowerCase() === k);
  return has(s.blocked ?? []) ? 'blocked' : has(s.friends) ? 'friend' : has(s.incoming) ? 'incoming' : has(s.outgoing) ? 'outgoing' : 'none';
}

export function statusText(f) {
  if (f.status === 'lobby') return f.room ? 'In an online lobby' : 'In a private lobby';
  if (f.status === 'playing') return 'In an online match';
  if (f.status === 'online') return 'Online';
  if (!f.seen) return 'Offline';
  const m = Math.round((Date.now() - f.seen) / 60e3);
  return `Offline · seen ${m < 60 ? `${m}m` : `${Math.round(m / 60)}h`} ago`;
}
