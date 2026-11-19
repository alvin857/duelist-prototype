import { api, apiUrl } from './api.js';
import { authToken } from './account.js';
import { onItch } from '../site.js';

// Players online (v36): every open game says hello to the server about every 30 s while its tab
// is visible, with a random id for the tab and which site it's on (the website or itch.io). Admins
// see the counts (server accounts.js onlineView). The id lives in sessionStorage, so reloading the
// page is still the same tab (a new id per reload counted every reload as another player until it
// timed out), and a closing tab says bye so it stops counting at once.
const EVERY = 30e3;
const KEY = 'presenceId';
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
const id = (() => {
  try {
    const saved = sessionStorage.getItem(KEY);
    if (saved && /^[0-9a-f]{24}$/.test(saved)) return saved;
    const fresh = newId();
    sessionStorage.setItem(KEY, fresh);
    return fresh;
  } catch { return newId(); } // storage blocked: one id per page load
})();
const site = onItch() ? 'itch' : 'web';

function hello() {
  if (document.visibilityState !== 'visible') return;
  api('hello', { token: authToken(), body: { id, site } }).catch(() => { /* offline */ });
}

export function startPresence() {
  hello();
  setInterval(hello, EVERY);
  document.addEventListener('visibilitychange', hello);
  // As text/plain, so the beacon also reaches the server from itch.io (no CORS preflight); the
  // server reads the body as JSON either way.
  addEventListener('pagehide', () => { try { navigator.sendBeacon?.(apiUrl('bye'), JSON.stringify({ id })); } catch { /* ignore */ } });
}

export const loadOnline = () => api('admin/online', { token: authToken() });
