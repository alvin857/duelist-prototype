// "Sign in with Google" (v16): verifies the ID token (a JWT) that Google Identity Services hands
// the browser, using Google's published RSA keys and Node's crypto (no client library).
//   GOOGLE_CLIENT_ID   the OAuth web client ID (Google Cloud Console → Credentials); Google sign-in
//                      is off when it isn't set.
//   GOOGLE_CERTS_URL   where the signing keys (JWKS) come from; only changed for tests.
import { createPublicKey, verify } from 'node:crypto';

export const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const CERTS_URL = process.env.GOOGLE_CERTS_URL || 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const SKEW = 60; // s of clock difference tolerated on exp / iat

let keys = { at: 0, ttl: 0, byKid: new Map() };

// Google's keys, cached as long as its Cache-Control allows (refetched for an unknown kid).
async function keyFor(kid) {
  const fresh = Date.now() - keys.at < keys.ttl;
  if (!fresh || !keys.byKid.has(kid)) {
    const res = await fetch(CERTS_URL);
    if (!res.ok) throw new Error(`Google keys: HTTP ${res.status}`);
    const { keys: list = [] } = await res.json();
    const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 3600);
    keys = { at: Date.now(), ttl: maxAge * 1000, byKid: new Map(list.map((k) => [k.kid, createPublicKey({ key: k, format: 'jwk' })])) };
  }
  return keys.byKid.get(kid) ?? null;
}

const b64 = (s) => Buffer.from(s, 'base64url');

// Returns { sub, email, name } for a valid token meant for this game, otherwise null.
export async function verifyGoogleToken(token) {
  if (!GOOGLE_CLIENT_ID || typeof token !== 'string' || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header, payload;
  try { header = JSON.parse(b64(parts[0])); payload = JSON.parse(b64(parts[1])); } catch { return null; }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
  const key = await keyFor(header.kid);
  if (!key || !verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, b64(parts[2]))) return null;
  const now = Date.now() / 1000;
  if (!ISSUERS.has(payload.iss) || payload.aud !== GOOGLE_CLIENT_ID) return null;
  if (!(payload.exp > now - SKEW) || (payload.iat && payload.iat > now + SKEW)) return null;
  if (typeof payload.sub !== 'string' || !payload.sub) return null;
  return { sub: payload.sub, email: payload.email ?? null, name: payload.given_name ?? payload.name ?? '' };
}
