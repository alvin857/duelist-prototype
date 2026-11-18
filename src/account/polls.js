import { useEffect, useSyncExternalStore } from 'react';
import { api } from './api.js';
import { authToken, useAccount } from './account.js';
import { POLL } from '../game/polls.js';

// Polls (v32): the polls that have started, from GET /api/polls, merged with their definitions
// (src/game/polls.js). Each: { ...definition, open, total, yours (option id | null), counts (null
// until you've voted, or the poll has closed) }. Refreshed every POLL_EVERY while shown.

const POLL_EVERY = 60e3;
let state = { polls: [], loaded: false, error: '' };
const listeners = new Set();
function set(next) {
  state = next;
  for (const l of listeners) l();
}
const merge = (d) => (d.polls ?? []).filter((p) => POLL[p.id]).map((p) => ({ ...POLL[p.id], ...p }));

export async function loadPolls() {
  try { set({ polls: merge(await api('polls', { token: authToken() })), loaded: true, error: '' }); } catch (e) { set({ ...state, loaded: true, error: e.message }); }
  return state;
}

export async function votePoll(id, option) {
  set({ ...state, polls: merge(await api('polls/vote', { token: authToken(), body: { id, option } })) });
}

let users = 0;
let timer = null;
export function usePolls() {
  const s = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
  const a = useAccount();
  useEffect(() => { loadPolls(); }, [a.status, a.name]);
  useEffect(() => {
    if (users++ === 0) timer = setInterval(() => { if (!document.hidden) loadPolls(); }, POLL_EVERY);
    return () => { if (--users === 0) { clearInterval(timer); timer = null; } };
  }, []);
  return s;
}

export function timeLeft(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
}
