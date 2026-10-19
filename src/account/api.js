// Where the game server lives. Served by it (cloudflared playtests, `npm run dev`): same origin.
// The itch.io build is static on itch's own domain, so it is built with VITE_SERVER_URL pointing
// at the deployed game server (npm run build:itch).
const BASE = (import.meta.env?.VITE_SERVER_URL ?? '').replace(/\/$/, '');

export function apiUrl(path) {
  return `${BASE}/api/${path}`;
}

// The privacy policy page the game server serves.
export const privacyUrl = () => `${BASE || location.origin}/privacy`;
export const termsUrl = () => `${BASE || location.origin}/terms`;

export function wsUrl() {
  if (BASE) return `${BASE.replace(/^http/, 'ws')}/ws`;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

// JSON request; resolves to the body, or throws an Error carrying the server's message.
export async function api(path, { token, body } = {}) {
  let res;
  try {
    res = await fetch(apiUrl(path), {
      method: body ? 'POST' : 'GET',
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error('Can’t reach the game server'), { offline: true });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? `Server error ${res.status}`), { status: res.status });
  return data;
}
