import { ARENAS } from '../game/arenas.js';
import { updateCamera } from '../game/camera.js';
import { spawnSparks, stepParticle } from '../game/engine.js';
import { wsUrl } from '../account/api.js';
import { COSMETIC } from '../game/cosmetics/catalog.js';
import { PlayerView, TICK, syncEntities } from './protocol.js';

// Browser side of online play: one WebSocket to the server (/ws, see account/api.js), lobby state, and a
// RemoteWorld that interpolates server snapshots ~INTERP_DELAY behind the newest one. The world
// exposes the fields render.js reads from an Engine (players, entities, particles, effects,
// camera, arena, time, shake).

const INTERP_DELAY = 0.1; // s behind the estimated server time (2.5 snapshots at 25 Hz)
const PING_EVERY = 2000; // ms

export const serverUrl = wsUrl;

export class NetClient {
  // v31: onChat (quick-chat), onRanked (RP after a rated match), onClosed (the room you watched closed)
  constructor({ onRoom, onError, onStart, onEvent, onClose, onPing, onChat, onRanked, onClosed }) {
    this.handlers = { onRoom, onError, onStart, onEvent, onClose, onPing, onChat, onRanked, onClosed };
    this.ws = new WebSocket(serverUrl());
    this.queue = [];
    this.world = null;
    this.rtt = null; // smoothed round-trip time (ms)
    this.onSnap = null; // (snapshot) on arrival: client-side prediction reconciles here
    this.ws.onopen = () => {
      for (const m of this.queue.splice(0)) this.ws.send(m);
      this.ping();
      this.pinger = setInterval(() => this.ping(), PING_EVERY);
    };
    this.ws.onmessage = (e) => this.receive(JSON.parse(e.data));
    this.ws.onclose = () => this.handlers.onClose?.();
    this.ws.onerror = () => this.handlers.onError?.('Could not reach the game server.');
  }

  send(msg) {
    const s = JSON.stringify(msg);
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(s);
    else if (this.ws.readyState === WebSocket.CONNECTING) this.queue.push(s);
  }

  ping() { this.send({ t: 'ping', ts: performance.now(), rtt: this.rtt === null ? undefined : Math.round(this.rtt) }); }

  close() { clearInterval(this.pinger); this.ws.onclose = null; this.ws.close(); }

  receive(m) {
    switch (m.t) {
      case 'room': this.room = m; this.handlers.onRoom?.(m); break;
      case 'error': this.handlers.onError?.(m.msg); break;
      case 'chat': this.handlers.onChat?.(m); break;
      case 'ranked': this.handlers.onRanked?.(m); break;
      case 'closed': this.handlers.onClosed?.(m.msg); break;
      case 'start':
        this.world = new RemoteWorld(m, (e) => this.handlers.onEvent?.(e));
        this.handlers.onStart?.(m);
        break;
      case 'snap':
        this.onSnap?.(m);
        this.world?.push(m);
        break;
      case 'pong': {
        const sample = performance.now() - m.ts;
        this.rtt = this.rtt === null ? sample : this.rtt * 0.7 + sample * 0.3;
        this.handlers.onPing?.(this.rtt);
        break;
      }
      default: break;
    }
  }
}

export class RemoteWorld {
  // Everyone fighting: the players plus their clones (Staff).
  get fighters() { return this.minions?.length ? [...this.players, ...this.minions] : this.players; }

  constructor(start, onEvent) {
    this.onEvent = onEvent;
    this.arcade = start.controlMode !== 'classic';
    this.setArena(start.arena);
    this.players = start.players.map((p) => new PlayerView(p, this.arcade));
    this.score = start.players.map(() => 0);
    this.entities = [];
    this.views = new Map();
    this.particles = [];
    this.effects = [];
    this.sounds = [];
    this.camera = { x: 0, y: 4, zoom: 38 };
    this.time = 0;
    this.shake = 0;
    this.snaps = [];
    this.offset = null; // server time − local time (s)
    this.lastFrame = null;
    this.ready = false;
  }

  setArena(key) {
    this.arena = ARENAS[key] ?? ARENAS.dojo;
    this.hazardY = this.arena.deathY;
    this.roundTime = 0;
    this.platformView = this.arena.platforms.map((p) => ({ x: p.x, y: p.y, state: 0, shake: 0, fall: 0 }));
    this.dynamicIdx = this.arena.platforms.map((p, i) => (p.move || p.crumble ? i : -1)).filter((i) => i >= 0);
  }

  push(s) {
    const serverTime = s.k * TICK;
    const sample = serverTime - performance.now() / 1000;
    // Track the fastest-arriving snapshots (least delay); drift slowly toward newer samples.
    if (this.offset === null || sample > this.offset) this.offset = sample;
    else this.offset += (sample - this.offset) * 0.02;
    s.time = serverTime;
    this.snaps.push(s);
    if (this.snaps.length > 40) this.snaps.shift();
  }

  // Advance to the current render time: interpolate players / entities, replay effects and events.
  frame(now) {
    const dt = this.lastFrame === null ? 0 : Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (this.offset === null || !this.snaps.length) return false;
    const t = now / 1000 + this.offset - INTERP_DELAY;
    while (this.snaps.length > 2 && this.snaps[1].time <= t) this.consume(this.snaps.shift());
    const a = this.snaps[0];
    const b = this.snaps[1] ?? a;
    if (a.time <= t) this.consume(a);
    if (b.time <= t) this.consume(b);
    const span = b.time - a.time;
    let k = span > 0 ? Math.max(0, Math.min(1, (t - a.time) / span)) : 1;
    // Never interpolate across a round reset (everyone respawns).
    if (this.cutTick !== undefined && a.k < this.cutTick && b.k >= this.cutTick) k = 1;
    this.apply(k === 1 ? b : a, b, k);
    this.applyArena(k === 1 ? b : a, b, k);
    this.time = t;
    this.updateVisuals(dt);
    if (b.pg) this.pings = b.pg;
    this.ready = true;
    return true;
  }

  consume(s) {
    if (s.done) return;
    s.done = true;
    for (const f of s.fx ?? []) {
      if (f.kind === 'spark') spawnSparks(this.particles, f.x, f.y, f.color, f.n, f.o);
      else if (f.kind === 'sfx') this.sounds.push(f);
      else this.effects.push({ ...f, life: f.max ?? f.life });
    }
    for (const e of s.ev ?? []) this.handleEvent(e, s);
  }

  handleEvent(e, s) {
    if (e.type === 'round') {
      this.setArena(e.arena);
      this.score = e.score;
      // New round: rebuild views so weapon changes and respawns don't interpolate across.
      this.players = e.players.map((p) => new PlayerView(p, this.arcade));
      this.views.clear();
      this.camera.span = undefined; // snap to the new spawns
      this.cutTick = s.k;
    }
    if (e.type === 'ko' || e.type === 'gun') this.score = e.score;
    // v31: an emote bubble over that fighter
    if (e.type === 'emote' && this.players[e.player]) this.players[e.player].emote = { icon: COSMETIC[e.key]?.look.emote, t: this.time };
    // Gun Game respawn: a fresh view for that fighter (no sliding over from where they fell).
    if (e.type === 'spawn' && this.players[e.player]) this.players[e.player] = new PlayerView(e.info, this.arcade);
    this.onEvent(e);
  }

  apply(a, b, k) {
    if (a.p.length !== this.players.length || b.p.length !== this.players.length) return;
    this.players.forEach((p, i) => p.apply(a.p[i], b.p[i], k));
    // Clones (Staff): views kept by entity id while they last.
    this.minionViews ??= new Map();
    const seen = new Set();
    for (const m of b.m ?? []) {
      let v = this.minionViews.get(m.nid);
      if (!v) {
        v = new PlayerView({ id: m.id, name: this.players[m.id]?.name ?? '', color: this.players[m.id]?.color, weaponKey: m.wk, looks: this.players[m.id]?.looks }, this.arcade);
        v.isClone = true;
        this.minionViews.set(m.nid, v);
      }
      v.apply(a.m?.find((x) => x.nid === m.nid) ?? m, m, k);
      seen.add(m.nid);
    }
    for (const id of [...this.minionViews.keys()]) if (!seen.has(id)) this.minionViews.delete(id);
    this.minions = [...this.minionViews.values()];
    this.views = syncEntities(this.views, a, b, k);
    this.entities = [...this.views.values()];
    this.shake = b.sh;
  }

  // Arena state from the snapshots (interpolated like the fighters).
  applyArena(a, b, k) {
    const lerp = (x, y) => (x === undefined ? y : x + (y - x) * k);
    this.roundTime = lerp(a.rt, b.rt ?? 0);
    this.hazardY = lerp(a.hz ?? this.arena.deathY, b.hz ?? this.arena.deathY);
    if (b.pf) {
      this.dynamicIdx.forEach((i, j) => {
        const pa = a.pf?.[j] ?? b.pf[j], pb = b.pf[j];
        if (!pb) return;
        this.platformView[i] = { x: lerp(pa[0], pb[0]), y: lerp(pa[1], pb[1]), state: pb[2], shake: pb[3], fall: lerp(pa[4], pb[4]) };
      });
    }
  }

  updateVisuals(dt) {
    for (const pt of this.particles) stepParticle(pt, dt);
    this.particles = this.particles.filter((pt) => pt.life > 0);
    for (const fx of this.effects) fx.life -= dt;
    this.effects = this.effects.filter((fx) => fx.life > 0);
    updateCamera(this.camera, this, dt);
  }
}

