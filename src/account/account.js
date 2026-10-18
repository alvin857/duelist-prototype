import { useSyncExternalStore } from 'react';
import { STARTER_WEAPONS } from '../game/economy.js';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { api } from './api.js';

// The player's account (v11), shared by every screen:
//   { status: 'loading' | 'playtest' | 'signed-in' | 'guest', name, coins, owned: Set, offline }
// Playtest servers sign everyone in as admin (every weapon). Guests (not signed in, or the server
// can't be reached) play with the starter weapons and earn nothing: coins live on the server.
const TOKEN = 'authToken';
const CACHE = 'account';

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage blocked */ } };

const GUEST = { status: 'guest', name: 'Guest', coins: 0, owned: new Set(STARTER_WEAPONS), offline: false };

let state = { ...GUEST, status: 'loading' };
let token = read(TOKEN);
const listeners = new Set();

function set(next) {
  state = next;
  for (const l of listeners) l();
}

function fromServer(a, offline = false) {
  if (a.admin) return { status: 'playtest', name: 'admin', coins: null, owned: new Set(WEAPON_KEYS), offline };
  write(CACHE, JSON.stringify({ name: a.name, owned: a.owned }));
  return { status: 'signed-in', name: a.name, coins: a.coins, owned: new Set(a.owned), offline };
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
  } catch (e) {
    if (e.status === 401) { forget(); return; }
    // Offline: a signed-in player keeps their weapons (cached) but can't earn or spend.
    const cached = token && JSON.parse(read(CACHE) ?? 'null');
    set(cached ? { status: 'signed-in', name: cached.name, coins: null, owned: new Set(cached.owned), offline: true } : { ...GUEST, offline: true });
  }
}

async function auth(path, name, password) {
  const res = await api(path, { body: { name, password } });
  token = res.token;
  write(TOKEN, token);
  set(fromServer(res.account));
}
export const signIn = (name, password) => auth('login', name, password);
export const signUp = (name, password) => auth('signup', name, password);

export async function signOut() {
  api('logout', { token, body: {} }).catch(() => {});
  forget();
}

// Who can earn coins right now (a signed-in, online account; the playtest admin sees results too).
export const canEarn = (s = state) => !s.offline && (s.status === 'signed-in' || s.status === 'playtest');

// Account management: each takes the current password and throws with the server's message.
export async function changePassword(password, newPassword) {
  const res = await api('password', { token, body: { password, newPassword } });
  set(fromServer(res.account));
}
export async function signOutEverywhere(password) {
  await api('logout-all', { token, body: { password } });
  forget();
}
export async function deleteAccount(password) {
  await api('delete', { token, body: { password } });
  forget();
}

// A bot match: returns its id (or null when it can't pay out), then report it with endMatch.
export async function startMatch({ botLevel, gameMode }) {
  if (!canEarn()) return null;
  try { return (await api('match/start', { token, body: { botLevel, gameMode } })).id; } catch { return null; }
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
export async function openBox() {
  const res = await api('box', { token, body: {} });
  set(fromServer(res.account));
  return res;
}

export const authToken = () => token;
export const accountNow = () => state;

export function useAccount() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
}

if (typeof window !== 'undefined') refresh();
