import { ARENAS } from '../game/arenas.js';
import { followCamera, spawnSparks } from '../game/engine.js';
import { PlayerView, TICK, syncEntities } from './protocol.js';

// Browser side of online play: one WebSocket to the server (same origin, /ws), lobby state, and a
// RemoteWorld that interpolates server snapshots ~INTERP_DELAY behind the newest one. The world
// exposes the fields render.js reads from an Engine (players, entities, particles, effects,
// camera, arena, time, shake).

const INTERP_DELAY = 0.1; // s behind the estimated server time (2.5 snapshots at 25 Hz)

export function serverUrl() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

export class NetClient {
  constructor({ onRoom, onError, onStart, onEvent, onClose }) {
    this.handlers = { onRoom, onError, onStart, onEvent, onClose };
    this.ws = new WebSocket(serverUrl());
    this.queue = [];
    this.world = null;
    this.ws.onopen = () => { for (const m of this.queue.splice(0)) this.ws.send(m); };
    this.ws.onmessage = (e) => this.receive(JSON.parse(e.data));
    this.ws.onclose = () => this.handlers.onClose?.();
    this.ws.onerror = () => this.handlers.onError?.('Could not reach the game server.');
  }

  send(msg) {
    const s = JSON.stringify(msg);
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(s);
    else if (this.ws.readyState === WebSocket.CONNECTING) this.queue.push(s);
  }

  close() { this.ws.onclose = null; this.ws.close(); }

  receive(m) {
    switch (m.t) {
      case 'room': this.room = m; this.handlers.onRoom?.(m); break;
      case 'error': this.handlers.onError?.(m.msg); break;
      case 'start':
        this.world = new RemoteWorld(m, (e) => this.handlers.onEvent?.(e));
        this.handlers.onStart?.(m);
        break;
      case 'snap': this.world?.push(m); break;
      default: break;
    }
  }
}

export class RemoteWorld {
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
    this.camera = { x: 0, y: 4, zoom: 38 };
    this.time = 0;
    this.shake = 0;
    this.snaps = [];
    this.offset = null; // server time − local time (s)
    this.lastFrame = null;
    this.ready = false;
  }

  setArena(key) { this.arena = ARENAS[key] ?? ARENAS.dojo; }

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
    this.time = t;
    this.updateVisuals(dt);
    this.ready = true;
    return true;
  }

  consume(s) {
    if (s.done) return;
    s.done = true;
    for (const f of s.fx ?? []) {
      if (f.kind === 'spark') spawnSparks(this.particles, f.x, f.y, f.color, f.n);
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
      this.cutTick = s.k;
    }
    if (e.type === 'ko') this.score = e.score;
    this.onEvent(e);
  }

  apply(a, b, k) {
    if (a.p.length !== this.players.length || b.p.length !== this.players.length) return;
    this.players.forEach((p, i) => p.apply(a.p[i], b.p[i], k));
    this.views = syncEntities(this.views, a, b, k);
    this.entities = [...this.views.values()];
    this.shake = b.sh;
  }

  updateVisuals(dt) {
    for (const pt of this.particles) {
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy -= 12 * dt; pt.life -= dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    for (const fx of this.effects) fx.life -= dt;
    this.effects = this.effects.filter((fx) => fx.life > 0);
    followCamera(this.camera, this.players, this.arena);
  }
}

