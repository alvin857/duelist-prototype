// Website build test (v18): starts the game server on a spare port against a fresh accounts file
// and checks the pages, headers, API and WebSocket a deploy depends on. Exits non-zero on failure.
//   node tools/site-test.mjs            serves dist/ (run npm run build first; CI does)
//   STATIC_DIR=/some/build node tools/site-test.mjs
import { QUEST_BY_ID, questTotal } from '../src/game/quests.js';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const PORT = Number(process.env.TEST_PORT) || 8790;
const BASE = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), 'site-test-'));
const server = spawn(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), '..', 'server', 'server.js')], {
  env: { ...process.env, PORT: String(PORT), ACCOUNTS_FILE: join(data, 'accounts.json'), PLAYTEST: '', GOOGLE_CLIENT_ID: '' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
server.stdout.pipe(process.stdout);

let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const get = (path, init) => fetch(BASE + path, init);
const post = (path, body, token) => get(path, {
  method: 'POST', body: JSON.stringify(body),
  headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
});

async function ready() {
  for (let i = 0; i < 100; i++) {
    try { await get('/api/config'); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('server did not start');
}

async function run() {
  await ready();

  const index = await get('/');
  const html = await index.text();
  check(index.status === 200 && html.includes('<div id="root">'), 'GET / serves the game');
  check(html.includes('<title>Stickmen Party'), 'page title is Stickmen Party');
  check(/no-cache/.test(index.headers.get('cache-control') ?? ''), 'index.html is revalidated');
  check(index.headers.get('x-content-type-options') === 'nosniff', 'security headers set');

  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  check(assets.length > 0, `index links ${assets.length} built assets`);
  for (const a of assets) {
    const r = await get(a);
    await r.arrayBuffer();
    check(r.status === 200 && /immutable/.test(r.headers.get('cache-control') ?? ''), `${a} (200, immutable)`);
  }
  check((await get('/assets/nope.js')).status === 404, 'missing asset is a 404, not the page');
  check((await get('/favicon.svg')).status === 200, 'favicon');
  check((await get('/?room=ABCD')).status === 200, 'room invite link opens the game');
  check((await get('/', { method: 'HEAD' })).status === 200, 'HEAD /');

  const privacy = await get('/privacy');
  const policy = await privacy.text();
  check(privacy.status === 200 && policy.includes('Stickmen Party privacy policy'), 'privacy policy');
  const terms = await get('/terms');
  const termsText = await terms.text();
  check(terms.status === 200 && termsText.includes('Refunds') && !termsText.includes('{{contact}}'), 'terms of service and refunds');

  const config = await (await get('/api/config')).json();
  check(config.playtest === false && typeof config.boxCost === 'number', 'GET /api/config');
  check(typeof (await (await get('/api/leaderboard')).json()).boards === 'object', 'GET /api/leaderboard');

  const signup = await post('/api/signup', { name: 'site_test', password: 'hunter22' });
  const { token, account } = await signup.json();
  check(signup.status === 200 && !!token && account?.name === 'site_test', 'sign up');
  const me = await (await get('/api/me', { headers: { authorization: `Bearer ${token}` } })).json();
  check(me.account?.name === 'site_test', 'GET /api/me with the token');
  check((await post('/api/login', { name: 'site_test', password: 'wrong-one' })).status === 401, 'wrong password refused');

  // Shop (v19): a new account's daily offers are six face-down cards; it can't afford anything.
  const auth = { headers: { authorization: `Bearer ${token}` } };
  const offers = await (await get('/api/offers', auth)).json();
  check(offers.cards?.length === 6 && offers.cards.every((c) => !c.flipped && !c.key), 'daily offers dealt face down');
  const flipped = await (await post('/api/offers/flip', { i: 0 }, token)).json();
  check(flipped.cards?.[0]?.flipped && flipped.cards[0].price < flipped.cards[0].base, 'flipping an offer reveals a discount');
  check((await post('/api/buy', { kind: 'cosmetic', key: 'crown' }, token)).status === 400, 'buying without the coins is refused');
  check((await post('/api/equip', { slot: 'hat', key: 'crown' }, token)).status === 400, 'equipping an unowned cosmetic is refused');

  // Quests and the lobby browser (v21).
  const quests = await (await get('/api/quests', auth)).json();
  check(quests.daily?.items?.length > 0 && quests.weekly?.items?.length > 0, 'quests listed');
  check((await post('/api/quests/claim', { id: quests.daily.items[0].id }, token)).status === 400, 'an unfinished quest can’t be claimed');
  // v40: notes dealt from a pool, one swap a day, the chest and the tale
  check(quests.daily.items.length === 4 && quests.weekly.items.length === 4 && quests.swap === true && quests.tale?.at === 0, 'four daily and four weekly notes dealt');
  const note = quests.daily.items[1].id;
  const swapped = await (await post('/api/quests/swap', { id: note }, token)).json();
  check(swapped.swap === false && swapped.daily.items[1].id !== note && QUEST_BY_ID[swapped.daily.items[1].id].coins === QUEST_BY_ID[note].coins, 'a note swaps for another that pays the same');
  check((await post('/api/quests/swap', { id: quests.daily.items[0].id }, token)).status === 400, 'only one swap a day');
  check((await post('/api/quests/chest', {}, token)).status === 400 && (await post('/api/quests/tale', {}, token)).status === 400, 'the chest and the tale wait until they’re earned');
  check(questTotal('daily') === 500 && questTotal('weekly') === 2500, 'quest payouts are 500 a day and 2,500 a week');
  check(Array.isArray((await (await get('/api/lobbies')).json()).lobbies), 'GET /api/lobbies');

  await new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    const done = (ok, what) => { check(ok, what); ws.terminate(); resolve(); };
    const timer = setTimeout(() => done(false, 'WebSocket /ws (timed out)'), 5000);
    ws.on('open', () => { clearTimeout(timer); done(true, 'WebSocket /ws connects'); });
    ws.on('error', (e) => { clearTimeout(timer); done(false, `WebSocket /ws (${e.message})`); });
  });
}

run()
  .catch((e) => { check(false, e.message); })
  .finally(() => {
    server.kill();
    rmSync(data, { recursive: true, force: true });
    console.log(failed ? `\n${failed} check(s) failed` : '\nAll website checks passed');
    process.exit(failed ? 1 : 0);
  });
