// Online multiplayer server: serves the built game (dist/) and runs matches over WebSockets at /ws.
//   npm run host    build the client, then serve it + the game server on PORT (default 8787)
//   npm run server  game server only (use with `npm run dev`, which proxies /ws here)
// Each room runs the Engine authoritatively at 50 Hz and sends snapshots at 25 Hz; players send
// their inputs. Up to 4 fighters per room (players + bots); a player who disconnects mid-match
// is replaced by a bot.
//   Quick match: rooms anyone can be matched into without a code; they start on their own
//   a few seconds after a second player arrives.
//   Lobby browser (v21): GET /api/lobbies lists public rooms waiting in their lobby (quick-match
//   rooms, and rooms whose host made them public).
//   Rematch vote: when a match is won the room holds on the final K.O.; once every player has
//   voted the next match starts, otherwise everyone goes back to the lobby after VOTE_TIME.
//   Ping: clients ping every few seconds and report their round-trip time, shown to everyone.
//   Accounts (v11): /api/* is the account server (accounts.js). Online, a player can only pick the
//   weapons their account owns (create / quick / join carry its token).
//   All weapons: a host listed in adminplayers.json can turn it on for their room, and then
//   everyone in it may pick (and be dealt) any weapon.
//   Friends (v30): a room's lobby is public (listed for everyone), friends (listed for the friends
//   of anyone in it, and joinable from their friends list) or private (code only). GET /api/lobbies
//   with a sign-in token also returns `friends`: lobbies a friend of yours is in.
//   Prediction: inputs carry the client's step number (sq); snapshots echo, per player, the last
//   sq applied and how many ticks ago, so the client can reconcile its predicted fighter.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { donePage } from './payments.js';
import { PLAYTEST, accountFor, accountLevel, creditKill, creditOnlineMatch, creditWin, handleApi, friendsOf, isAdminPlayer, looksFor, ownedFor, setRoomLookup } from './accounts.js';
import { ARENAS } from '../src/game/arenas.js';
import { DEFAULT_SETTINGS } from '../src/game/constants.js';
import { COLORS, Engine, MAX_PLAYERS } from '../src/game/engine.js';
import { WEAPONS, WEAPON_KEYS } from '../src/game/weapons/index.js';
import { SNAPSHOT_EVERY, TICK, cleanName, encodeSnapshot } from '../src/net/protocol.js';
import { isProfane } from '../src/game/profanity.js';

// An online player's name, with profanity replaced by "Player".
const safeName = (raw) => { const n = cleanName(raw); return n && !isProfane(n) ? n : 'Player'; };

const PORT = Number(process.env.PORT) || 8787;
const ROOT = resolve(process.env.STATIC_DIR || join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')); // STATIC_DIR: tests
const MAX_ROOMS = 50;
const MSG_PER_SEC = 90; // inputs arrive at ~30 Hz; leave headroom for lobby clicks
const QUICK_START = 5000; // ms after a quick-match room has 2+ players
const VOTE_TIME = 30000; // ms to vote for a rematch

// ---- Static files ------------------------------------------------------------------------------
// The game's own website (v17: stickmen.party): Vite's hashed files under /assets never change, so
// browsers keep them for a year; everything else is revalidated so a new build shows up at once.
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.json': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.webm': 'video/webm', '.mp3': 'audio/mpeg',
};
const SECURITY = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };
const cacheFor = (urlPath) => (urlPath.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');

// Privacy policy (v16, linked from the game and Google's sign-in screen). CONTACT_EMAIL sets the
// contact line; without it, players are pointed at the game's itch.io page.
// Terms of service and refunds (v22, /terms) use the same contact line.
const PRIVACY = join(dirname(fileURLToPath(import.meta.url)), 'privacy.html');
const TERMS = join(dirname(fileURLToPath(import.meta.url)), 'terms.html');
const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function privacyPage(file = PRIVACY) {
  const email = process.env.CONTACT_EMAIL;
  return readFileSync(file, 'utf8')
    .replace('{{contact}}', email ? `Email <a href="mailto:${esc(email)}">${esc(email)}</a>.` : 'Leave a comment on the game’s itch.io page, or message the developer there.');
}

// Open lobbies for the lobby browser (v21): public rooms waiting in their lobby with room to join.
const openTo = (r) => r.state === 'lobby' && r.slots.length < MAX_PLAYERS && humansOf(r).length > 0;
const accountsIn = (r) => [...r.clients.values()].map((c) => c.account?.name).filter(Boolean);
function lobbyList(friendKeys = null) {
  return [...rooms.values()]
    .filter((r) => openTo(r) && (friendKeys
      ? (r.public || r.friends) && accountsIn(r).some((n) => friendKeys.has(n.toLowerCase()))
      : r.public))
    .map((r) => {
      const host = r.slots.find((s) => s.clientId === r.hostId);
      return {
        code: r.code, quick: r.quick, host: host?.name ?? 'Player', players: r.slots.length, humans: humansOf(r).length, max: MAX_PLAYERS,
        mode: r.config.gameMode, arena: r.config.randomArena ? null : r.config.arena, rounds: r.config.settings.winScore,
        ...(friendKeys ? { friends: accountsIn(r).filter((n) => friendKeys.has(n.toLowerCase())) } : {}),
      };
    })
    .sort((a, b) => b.humans - a.humans || a.code.localeCompare(b.code))
    .slice(0, 50);
}

const server = createServer((req, res) => {
  if (new URL(req.url, 'http://x').pathname === '/api/lobbies' && req.method === 'GET') {
    res.writeHead(200, { 'access-control-allow-origin': '*', 'content-type': 'application/json', 'cache-control': 'no-store' });
    const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1] ?? null;
    const fk = token ? friendsOf(token) : null;
    res.end(JSON.stringify({ lobbies: lobbyList(), ...(fk?.size ? { friends: lobbyList(fk) } : {}) }));
    return;
  }
  if (handleApi(req, res)) return;
  if (new URL(req.url, 'http://x').pathname === '/coins/done') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', ...SECURITY });
    res.end(donePage(new URL(req.url, 'http://x').searchParams.get('status')));
    return;
  }
  if (new URL(req.url, 'http://x').pathname.replace(/\/$/, '') === '/terms') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', ...SECURITY });
    res.end(privacyPage(TERMS));
    return;
  }
  if (new URL(req.url, 'http://x').pathname.replace(/\/$/, '') === '/privacy') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', ...SECURITY });
    res.end(privacyPage());
    return;
  }
  if (!existsSync(ROOT)) {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('Game server running. Build the client with `npm run build` (or use `npm run host`) to serve it from here.');
    return;
  }
  const url = new URL(req.url, 'http://x');
  let path = normalize(join(ROOT, decodeURIComponent(url.pathname)));
  if (path !== ROOT && !path.startsWith(ROOT + sep)) { res.writeHead(403); res.end(); return; }
  const file = existsSync(path) && !statSync(path).isDirectory();
  // Unknown paths get the game (it reads ?room= itself), except missing hashed assets: a 404 there
  // beats handing a script tag an HTML page.
  if (!file && url.pathname.startsWith('/assets/')) { res.writeHead(404, SECURITY); res.end(); return; }
  if (!file) path = join(ROOT, 'index.html');
  const head = { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': file ? cacheFor(url.pathname) : 'no-cache', ...SECURITY };
  // Byte ranges for video (the menu's tile clips): Safari won't play a video without them.
  const size = statSync(path).size;
  const range = file && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (range) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (!(start <= end && start < size)) { res.writeHead(416, { 'content-range': `bytes */${size}`, ...SECURITY }); res.end(); return; }
    res.writeHead(206, { ...head, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(path, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { ...head, 'accept-ranges': 'bytes', 'content-length': size });
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(path).pipe(res);
});

// ---- Rooms -------------------------------------------------------------------------------------
const rooms = new Map();
let nextClientId = 1;

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I / O
function newCode() {
  for (;;) {
    const code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    if (!rooms.has(code)) return code;
  }
}

const clampNum = (v, lo, hi, fallback) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback);
const validWeapon = (k) => (typeof k === 'string' && WEAPONS[k] ? k : null);
// The weapons this player may use in this room (null: any, e.g. when the room has All weapons on).
const poolOf = (room, c) => (room?.config.allWeapons ? null : c?.owned ?? null);
// A weapon this player may use (any weapon for bots and when not checking).
const ownWeapon = (c, k, room = c.room) => { const pool = poolOf(room, c); return validWeapon(k) && (!pool || pool.has(k)) ? k : null; };
const randomOf = (list) => list[Math.floor(Math.random() * list.length)];

// quick: a quick-match room (starts by itself). public: listed in the lobby browser (v21); quick
// rooms always are, other rooms when their host says so.
function createRoom(host, quick = false) {
  const room = {
    code: newCode(),
    quick,
    public: quick,
    friends: false, // v30: listed for friends of the players in it
    hostId: host.id,
    clients: new Map(),
    slots: [], // { name, weapon, random, clientId | null, bot, level }
    config: { arena: 'dojo', randomArena: quick, controlMode: 'arcade', gameMode: 'classic', allWeapons: false, settings: { ...DEFAULT_SETTINGS } },
    state: 'lobby',
    engine: null,
    events: [],
    timer: null,
  };
  rooms.set(room.code, room);
  return room;
}

const humansOf = (room) => room.slots.filter((s) => s.clientId !== null);
const pingOf = (room, s) => (s.clientId !== null ? room.clients.get(s.clientId)?.rtt ?? null : null);

function roomInfo(room, c) {
  return {
    t: 'room', code: room.code, you: c.slot, admin: !!c.admin, host: room.hostId, state: room.state, config: room.config, quick: room.quick, public: room.public, friends: !!room.friends,
    countdown: room.autoAt ? Math.max(0, room.autoAt - Date.now()) : null,
    vote: room.vote ? { yes: room.slots.map((s, i) => (room.vote.yes.has(s.clientId) ? i : -1)).filter((i) => i >= 0), need: humansOf(room).length, left: Math.max(0, room.vote.deadline - Date.now()) } : null,
    players: room.slots.map((s, i) => ({ slot: i, name: s.name, ...slotProfile(room, s), weapon: s.weapon, random: s.random, bot: s.bot, level: s.level, human: s.clientId !== null, color: COLORS[i], host: s.clientId === room.hostId, ping: pingOf(room, s) })),
  };
}

// A slot's profile picture and level for the lobby (v27; CPUs get the robot).
function slotProfile(room, s) {
  if (s.bot) return { avatar: 'robot', lv: null };
  const c = s.clientId !== null ? room.clients.get(s.clientId) : null;
  return { avatar: c?.looks?.avatar ?? null, lv: c?.account ? accountLevel(c.account) : null };
}

// Quick-match rooms start by themselves a few seconds after a second player shows up.
function scheduleAutoStart(room) {
  const ready = room.quick && room.state === 'lobby' && humansOf(room).length >= 2;
  if (!ready) { clearTimeout(room.autoTimer); room.autoTimer = null; room.autoAt = null; return; }
  if (room.autoTimer) return;
  room.autoAt = Date.now() + QUICK_START;
  room.autoTimer = setTimeout(() => {
    room.autoTimer = null; room.autoAt = null;
    if (room.quick && room.state === 'lobby' && humansOf(room).length >= 2) startMatch(room);
    else broadcastRoom(room);
  }, QUICK_START);
}

// Rematch vote: opens when a match is won; every player in a slot must vote yes.
function openVote(room) {
  clearTimeout(room.vote?.timer);
  room.vote = { yes: new Set(), deadline: Date.now() + VOTE_TIME };
  room.vote.timer = setTimeout(() => { if (room.state === 'game') { stopMatch(room); scheduleAutoStart(room); broadcastRoom(room); } }, VOTE_TIME);
  broadcastRoom(room);
}

function checkVote(room) {
  if (!room.vote) return;
  const humans = humansOf(room);
  if (humans.length && humans.every((s) => room.vote.yes.has(s.clientId))) { stopMatch(room, true); startMatch(room); }
  else broadcastRoom(room);
}

function broadcastRoom(room) {
  for (const c of room.clients.values()) send(c, roomInfo(room, c));
}

function send(c, msg) {
  if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg));
}

function joinRoom(room, c, name, weapon) {
  if (room.slots.length >= MAX_PLAYERS) {
    // Replace a bot if the room is full of them.
    const bot = room.slots.findIndex((s) => s.bot);
    if (bot < 0 || room.state !== 'lobby') return send(c, { t: 'error', msg: 'Room is full.' });
    room.slots.splice(bot, 1);
    reindex(room);
  }
  if (room.state !== 'lobby') {
    // Mid-match: take over a bot slot if there is one, otherwise wait in the lobby list.
    const bot = room.slots.findIndex((s) => s.bot && s.wasHuman);
    if (bot >= 0) {
      Object.assign(room.slots[bot], { name, clientId: c.id, bot: false, wasHuman: false });
      room.engine.setBot(bot, false);
      room.engine.roster[bot].name = name;
      room.engine.roster[bot].pool = poolOf(room, c) ? [...poolOf(room, c)] : undefined;
      room.engine.roster[bot].looks = c.looks; // from their next spawn
      c.room = room; c.slot = bot;
      room.clients.set(c.id, c);
      broadcastRoom(room);
      send(c, startMsg(room, bot));
      return;
    }
    return send(c, { t: 'error', msg: 'A match is in progress. Ask the host to return to the lobby.' });
  }
  room.slots.push({ name, weapon: weapon ?? randomOf(poolOf(room, c) ? [...poolOf(room, c)] : WEAPON_KEYS), random: false, clientId: c.id, bot: false, level: 2 });
  c.room = room;
  room.clients.set(c.id, c);
  reindex(room);
  broadcastRoom(room);
}

function reindex(room) {
  room.slots.forEach((s, i) => { if (s.clientId !== null) { const c = room.clients.get(s.clientId); if (c) c.slot = i; } });
}

function leave(c) {
  const room = c.room;
  if (!room) return;
  room.clients.delete(c.id);
  c.room = null;
  const i = room.slots.findIndex((s) => s.clientId === c.id);
  if (i >= 0) {
    if (room.state === 'game') {
      Object.assign(room.slots[i], { clientId: null, bot: true, wasHuman: true, level: 2 });
      room.engine.setBot(i, true, 2);
    } else {
      room.slots.splice(i, 1);
      reindex(room);
    }
  }
  const humans = room.slots.filter((s) => s.clientId !== null);
  if (!humans.length) { stopMatch(room); clearTimeout(room.autoTimer); rooms.delete(room.code); return; }
  if (room.hostId === c.id) room.hostId = humans[0].clientId;
  scheduleAutoStart(room);
  if (room.vote) checkVote(room);
  else broadcastRoom(room);
}

function startMsg(room, you) {
  return { t: 'start', you, arena: room.engine.arena.key, controlMode: room.config.controlMode, players: room.engine.playerInfo(), settings: room.engine.settings };
}

function startMatch(room) {
  if (room.slots.length < 2) return false;
  clearTimeout(room.autoTimer); room.autoTimer = null; room.autoAt = null;
  room.state = 'game';
  room.events = [];
  room.engine = new Engine({
    roster: room.slots.map((s) => {
      const c = s.clientId !== null ? room.clients.get(s.clientId) : null;
      const pool = c ? poolOf(room, c) : null;
      return { name: s.name, weapon: s.weapon, random: s.random, bot: s.bot, level: s.level, pool: pool ? [...pool] : undefined, looks: c?.looks };
    }),
    arena: room.config.arena, randomArena: room.config.randomArena, controlMode: room.config.controlMode,
    gameMode: room.config.gameMode, endHold: true,
    settings: room.config.settings, record: true,
    onEvent: (e) => room.events.push(e),
  });
  for (const c of room.clients.values()) {
    c.input = {};
    c.press = { primary: 0, special: 0, jump: 0 };
    c.pulse = {};
    c.sq = undefined;
    send(c, startMsg(room, c.slot));
  }
  broadcastRoom(room);
  // Fixed-step loop that catches up if the timer fires late.
  const t0 = performance.now();
  let steps = 0;
  room.timer = setInterval(() => {
    const due = Math.floor((performance.now() - t0) / (TICK * 1000));
    let n = 0;
    try {
      while (steps < due && n++ < 5) { tick(room, steps); steps++; }
    } catch (err) {
      console.error(`room ${room.code}: step failed`, err);
      steps = due;
    }
    if (steps < due) steps = due; // too far behind: skip ahead instead of spiralling
  }, 8);
  return true;
}

// rematch: keep the bots that stood in for players who left (the match restarts right away).
function stopMatch(room, rematch = false) {
  clearInterval(room.timer);
  room.timer = null;
  room.engine = null;
  room.state = 'lobby';
  clearTimeout(room.vote?.timer);
  room.vote = null;
  // Bots that replaced disconnected players leave with them.
  if (!rematch) room.slots = room.slots.filter((s) => !s.wasHuman);
  reindex(room);
}

function tick(room, step) {
  const inputs = [];
  const own = [];
  for (const c of room.clients.values()) {
    if (c.slot === undefined || room.slots[c.slot]?.clientId !== c.id) continue;
    const i = { ...c.input };
    // A press seen since the last step counts for one step even if already released.
    for (const k of ['primary', 'special', 'jump']) if (c.pulse[k]) { i[k] = true; c.pulse[k] = false; }
    inputs[c.slot] = i;
    if (c.sq !== undefined && c.sqStep === null) c.sqStep = step;
    own.push(c);
  }
  const engine = room.engine;
  engine.step(inputs);
  for (const c of own) { const p = engine.players[c.slot]; if (p) p.ack = c.sq !== undefined ? [c.sq, step - c.sqStep] : null; }
  if (step % SNAPSHOT_EVERY === 0) {
    const events = room.events.splice(0);
    // Leaderboard and quests: K.O.s and match wins of signed-in players (not their stand-in bots).
    const accountOf = (slot) => { const s = room.slots[slot]; return s && s.clientId !== null ? room.clients.get(s.clientId)?.account : null; };
    const rules = room.config.settings;
    for (const e of events) {
      if (e.type === 'elim' && e.by !== null && e.by !== e.player) creditKill(accountOf(e.by), { instantKO: !!rules.InstantKO, weapon: engine.players[e.by]?.weaponKey });
      if (e.type === 'ko' && e.matchWinner !== null && !rules.InstantKO) {
        // v27: the win (XP, lifetime stats; quests only for classic) and a finished match for everyone
        creditWin(accountOf(e.matchWinner), room.config.gameMode === 'classic' ? rules.winScore : 0, { online: true });
        room.slots.forEach((_, i) => creditOnlineMatch(accountOf(i), engine.time));
      }
    }
    const msg = encodeSnapshot(engine, step, events);
    if (step % 50 === 0) msg.pg = room.slots.map((s) => pingOf(room, s));
    const snap = JSON.stringify(msg);
    for (const c of room.clients.values()) if (c.ws.readyState === 1) c.ws.send(snap);
    if (!room.vote && events.some((e) => e.type === 'ko' && e.matchWinner !== null)) openVote(room);
  }
}

// ---- Messages ----------------------------------------------------------------------------------
// Who a create / quick / join message comes from: the account behind its token, the weapons it may
// use and the outfit it wears (v19: only cosmetics the account owns).
function identify(c, m) {
  const token = typeof m.token === 'string' ? m.token : null;
  c.owned = ownedFor(token);
  c.account = accountFor(token);
  c.looks = looksFor(token, m.looks);
  c.admin = isAdminPlayer(token);
}

function onMessage(c, m) {
  const room = c.room;
  const isHost = room && room.hostId === c.id;
  switch (m.t) {
    case 'create': {
      if (room) leave(c);
      if (rooms.size >= MAX_ROOMS) return send(c, { t: 'error', msg: 'Server is full.' });
      const r = createRoom(c);
      identify(c, m);
      joinRoom(r, c, safeName(m.name), ownWeapon(c, m.weapon, r));
      return;
    }
    case 'quick': {
      if (room) leave(c);
      const open = [...rooms.values()].find((r) => r.quick && r.state === 'lobby' && humansOf(r).length < MAX_PLAYERS);
      if (!open && rooms.size >= MAX_ROOMS) return send(c, { t: 'error', msg: 'Server is full.' });
      const r = open ?? createRoom(c, true);
      identify(c, m);
      joinRoom(r, c, safeName(m.name), ownWeapon(c, m.weapon, r));
      scheduleAutoStart(r);
      broadcastRoom(r);
      return;
    }
    case 'rematch':
      if (room?.vote && room.slots[c.slot]?.clientId === c.id) { room.vote.yes.add(c.id); checkVote(room); }
      return;
    case 'ping':
      c.rtt = clampNum(Number(m.rtt), 0, 9999, c.rtt ?? null);
      send(c, { t: 'pong', ts: m.ts });
      return;
    case 'join': {
      if (room) leave(c);
      const r = rooms.get(String(m.code ?? '').toUpperCase().trim());
      if (!r) return send(c, { t: 'error', msg: 'No room with that code.' });
      identify(c, m);
      joinRoom(r, c, safeName(m.name), ownWeapon(c, m.weapon, r));
      return;
    }
    case 'leave': leave(c); return;
    case 'pick': {
      if (!room) return;
      const slot = room.slots[c.slot];
      if (!slot) return;
      if (m.random) slot.random = true;
      else if (ownWeapon(c, m.weapon)) { slot.weapon = m.weapon; slot.random = false; }
      if (room.engine) Object.assign(room.engine.roster[c.slot], { weapon: slot.weapon, random: slot.random }); // next round
      broadcastRoom(room);
      return;
    }
    case 'config': {
      if (!isHost || room.state !== 'lobby') return;
      if (ARENAS[m.arena]) room.config.arena = m.arena;
      if (typeof m.randomArena === 'boolean') room.config.randomArena = m.randomArena;
      if (m.controlMode === 'arcade' || m.controlMode === 'classic') room.config.controlMode = m.controlMode;
      if (m.gameMode === 'classic' || m.gameMode === 'gunGame') room.config.gameMode = m.gameMode;
      if (typeof m.public === 'boolean' && !room.quick) { room.public = m.public; if (m.public) room.friends = false; }
      if (['public', 'friends', 'private'].includes(m.visibility) && !room.quick) { room.public = m.visibility === 'public'; room.friends = m.visibility === 'friends'; }
      // All weapons: only an admin player can turn it on; any host can turn it off, which puts
      // players back on a weapon they own.
      if (m.allWeapons === true && c.admin) room.config.allWeapons = true;
      if (m.allWeapons === false && room.config.allWeapons) {
        room.config.allWeapons = false;
        for (const s of room.slots) {
          const sc = s.clientId !== null ? room.clients.get(s.clientId) : null;
          if (sc?.owned && !sc.owned.has(s.weapon)) s.weapon = randomOf([...sc.owned]);
        }
      }
      if (m.settings && typeof m.settings === 'object') {
        const s = room.config.settings;
        s.winScore = clampNum(m.settings.winScore, 1, 10, s.winScore);
        s.DamageMultiplier = clampNum(m.settings.DamageMultiplier, 0.5, 3, s.DamageMultiplier);
        if (typeof m.settings.Gravity === 'boolean') s.Gravity = m.settings.Gravity;
        if (typeof m.settings.InstantKO === 'boolean') s.InstantKO = m.settings.InstantKO;
        if (typeof m.settings.EnergyShield === 'boolean') s.EnergyShield = m.settings.EnergyShield;
      }
      broadcastRoom(room);
      return;
    }
    case 'bot': {
      if (!isHost || room.state !== 'lobby') return;
      if (m.add && room.slots.length < MAX_PLAYERS) {
        room.slots.push({ name: `CPU ${room.slots.filter((s) => s.bot).length + 1}`, weapon: validWeapon(m.weapon) ?? WEAPON_KEYS[0], random: !validWeapon(m.weapon), clientId: null, bot: true, level: clampNum(m.level, 1, 3, 2) });
      } else if (Number.isInteger(m.remove) && room.slots[m.remove]?.bot) {
        room.slots.splice(m.remove, 1);
        reindex(room);
      } else if (Number.isInteger(m.slot) && room.slots[m.slot]?.bot) {
        const s = room.slots[m.slot];
        if (m.level) s.level = clampNum(m.level, 1, 3, s.level);
        if (m.random) s.random = true;
        else if (validWeapon(m.weapon)) { s.weapon = m.weapon; s.random = false; }
      }
      broadcastRoom(room);
      return;
    }
    case 'start':
      if (isHost && room.state === 'lobby' && !startMatch(room)) send(c, { t: 'error', msg: 'Need at least 2 fighters (add a bot or wait for a friend).' });
      return;
    case 'lobby':
      if (isHost && room.state === 'game') { stopMatch(room); broadcastRoom(room); }
      return;
    case 'input': {
      if (!room || room.state !== 'game') return;
      const num = (v) => clampNum(Number(v), -1, 1, 0);
      c.input = {
        x: num(m.x), y: num(m.y), jump: !!m.j, down: !!m.d, primary: !!m.p, special: !!m.s, autoAim: !!m.aa,
        ...(m.ax !== undefined ? { ax: num(m.ax), ay: num(m.ay) } : {}),
        ...(m.ad !== undefined ? { ad: clampNum(Number(m.ad), 0, 60, 7) } : {}),
      };
      c.input.ability = c.input.primary || c.input.special;
      if (Number.isInteger(m.sq) && m.sq !== c.sq) { c.sq = m.sq; c.sqStep = null; }
      for (const [k, key] of [['primary', 'pc'], ['special', 'sc'], ['jump', 'jc']]) {
        const n = Number(m[key]) || 0;
        if (n > c.press[k]) { c.pulse[k] = true; c.press[k] = n; }
      }
      return;
    }
    default:
  }
}

// Friends (v30): which room a signed-in player is in, for their friends list.
setRoomLookup((key) => {
  for (const r of rooms.values()) {
    for (const c of r.clients.values()) {
      if (c.account?.name.toLowerCase() === key) return { code: r.code, state: r.state, open: openTo(r) && (r.public || r.friends) };
    }
  }
  return null;
});

// ---- Connections -------------------------------------------------------------------------------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096, perMessageDeflate: { threshold: 1024 } });

wss.on('connection', (ws) => {
  const c = { id: nextClientId++, ws, room: null, slot: undefined, input: {}, press: { primary: 0, special: 0, jump: 0 }, pulse: {}, budget: MSG_PER_SEC, last: Date.now() };
  ws.on('message', (data) => {
    // Token bucket: refill MSG_PER_SEC per second; drop floods, disconnect abusive clients.
    const now = Date.now();
    c.budget = Math.min(MSG_PER_SEC, c.budget + ((now - c.last) / 1000) * MSG_PER_SEC);
    c.last = now;
    if (--c.budget < -MSG_PER_SEC) { ws.close(1008, 'rate limit'); return; }
    if (c.budget < 0) return;
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try { onMessage(c, m); } catch (err) { console.error('message error', err); }
  });
  ws.on('close', () => leave(c));
  ws.on('error', () => {});
});

server.listen(PORT, () => {
  console.log(`Stickmen Party server on http://localhost:${PORT}  (WebSocket /ws)${PLAYTEST ? '  [playtest: everyone is admin]' : ''}${existsSync(ROOT) ? '' : '  [no dist/ yet: run npm run build]'}`);
});
