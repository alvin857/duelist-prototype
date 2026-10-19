// Buying coins (v22) with Stripe Checkout, using Stripe's HTTP API directly (no client library).
// Off until both keys are set:
//   STRIPE_SECRET_KEY      Stripe → Developers → API keys (sk_test_… to try it, sk_live_… for real)
//   STRIPE_WEBHOOK_SECRET  Stripe → Developers → Webhooks → endpoint https://<site>/api/stripe/webhook
//                          listening to checkout.session.completed, charge.refunded,
//                          charge.dispute.created and charge.dispute.closed (whsec_…)
//   PUBLIC_URL             where Stripe sends the player back (default: the request's own host)
//   STRIPE_API_URL         only changed for tests
// The player pays on Stripe's page; Stripe then calls the webhook, which is what adds the coins
// (once per Checkout session, recorded in the accounts file).
import { createHmac, timingSafeEqual } from 'node:crypto';

const KEY = process.env.STRIPE_SECRET_KEY || '';
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const API = (process.env.STRIPE_API_URL || 'https://api.stripe.com').replace(/\/$/, '');
const TOLERANCE = 300; // s: a webhook signed longer ago than this is refused (replays)

export const paymentsOn = !!(KEY && WEBHOOK_SECRET);

// Stripe's form encoding for nested parameters.
function form(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}[${k}]` : k;
    if (v && typeof v === 'object') form(v, key, out);
    else out.append(key, String(v));
  }
  return out;
}

// A Checkout session for one coin pack; resolves to its payment page URL.
export async function createCheckout({ pack, userKey, base }) {
  const res = await fetch(`${API}/v1/checkout/sessions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: form({
      mode: 'payment',
      client_reference_id: userKey,
      metadata: { user: userKey, pack: pack.id, coins: pack.coins },
      line_items: { 0: { quantity: 1, price_data: { currency: 'usd', unit_amount: pack.cents, product_data: { name: `${pack.coins.toLocaleString('en-US')} coins · Stickmen Party` } } } },
      success_url: `${base}/coins/done?status=paid`,
      cancel_url: `${base}/coins/done?status=cancelled`,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.url) throw new Error(body.error?.message || `Stripe: HTTP ${res.status}`);
  return body.url;
}

// The event in a webhook request, or null if its signature doesn't check out.
export function verifyWebhook(raw, header) {
  if (!WEBHOOK_SECRET || typeof header !== 'string') return null;
  const parts = header.split(',').map((p) => p.split('='));
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!Number.isFinite(t) || !sigs.length || Math.abs(Date.now() / 1000 - t) > TOLERANCE) return null;
  const want = Buffer.from(createHmac('sha256', WEBHOOK_SECRET).update(`${t}.${raw}`).digest('hex'));
  if (!sigs.some((s) => s.length === want.length && timingSafeEqual(Buffer.from(s), want))) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

// The page Stripe sends the player back to (they return to the game themselves).
export function donePage(status) {
  const paid = status === 'paid';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Stickmen Party · ${paid ? 'Thanks!' : 'Payment cancelled'}</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b4ea8;font:16px/1.5 system-ui,sans-serif;color:#10203f}
main{max-width:440px;margin:20px;padding:28px 32px;background:#fff;border-radius:16px;text-align:center;box-shadow:0 6px 0 rgba(0,20,60,.25)}h1{margin:0 0 8px;font-size:26px}</style></head>
<body><main><h1>${paid ? 'Thanks for your support!' : 'Payment cancelled'}</h1>
<p>${paid ? 'Your coins are being added to your account. Close this tab and go back to the game: they show up within a few seconds.' : 'Nothing was charged. You can close this tab and go back to the game.'}</p></main></body></html>`;
}
