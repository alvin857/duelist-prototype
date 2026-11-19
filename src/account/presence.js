import { api } from './api.js';
import { authToken } from './account.js';
import { onItch } from '../site.js';

// Players online (v36): every open game says hello to the server about every 30 s while its tab
// is visible, with a random id for the tab and which site it's on (the website or itch.io). Admins
// see the counts (server accounts.js onlineView). Nothing is stored on the device.
const EVERY = 30e3;
const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
const site = onItch() ? 'itch' : 'web';

function hello() {
  if (document.visibilityState !== 'visible') return;
  api('hello', { token: authToken(), body: { id, site } }).catch(() => { /* offline */ });
}

export function startPresence() {
  hello();
  setInterval(hello, EVERY);
  document.addEventListener('visibilitychange', hello);
}

export const loadOnline = () => api('admin/online', { token: authToken() });
