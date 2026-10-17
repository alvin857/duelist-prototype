import { Vec2 } from 'planck';
import { FIXED_DT } from '../game/constants.js';

// Render-side interpolation between fixed physics steps (50 Hz) for smooth motion at any display
// rate. Physics stays the source of truth and is never written to:
//   capture(world)        call right before each engine.step: remembers every drawn body's
//                         transform, the moving platforms and the camera view
//   view(world, alpha)    a read-only view of the world for the renderer, where bodies sit at
//                         prev + (current − prev) · alpha. alpha = time since the last step / FIXED_DT
// The view keeps the world's interface (players, entities, platformView, camera, particles, …),
// so both the Canvas 2D renderer and the PixiJS renderer draw it unchanged. Players and entities
// get one stable view object each (Object.create over the real one), so per-object render state
// keyed by identity (swing trails) keeps working. Anything that jumps further than SNAP between
// steps (respawns, portals, round resets) is drawn where it is instead of sliding there.

const SNAP = 3; // world units per step

export class Interpolator {
  constructor() {
    this.prev = new WeakMap(); // body -> { x, y, a }
    this.prevPlatforms = null;
    this.prevCam = null;
    this.views = new WeakMap(); // player / entity -> view object
  }

  capture(world) {
    const keep = (body) => {
      if (!body?.getPosition) return;
      const p = body.getPosition();
      this.prev.set(body, { x: p.x, y: p.y, a: body.getAngle() });
    };
    for (const p of world.fighters ?? world.players) {
      for (const part of Object.values(p.parts)) keep(part.body);
      for (const wb of p.weaponBodies) keep(wb.body);
    }
    for (const e of world.entities) keep(e.body);
    this.prevPlatforms = world.platformView?.map((v) => ({ x: v.x, y: v.y }));
    const v = world.camera?.view ?? world.camera;
    this.prevCam = v && v.span !== undefined ? { x: v.x, y: v.y, span: v.span } : null;
  }

  view(world, alpha) {
    const k = Math.max(0, Math.min(1, alpha));
    const out = Object.create(world);
    // Writes the renderer makes (engine.screen, used by input for aiming) go to the real world.
    Object.defineProperty(out, 'screen', { get: () => world.screen, set: (v) => { world.screen = v; } });
    set(out, 'players', world.players.map((p) => this.player(p, k)));
    if (world.fighters && world.fighters !== world.players) set(out, 'fighters', world.fighters.map((p) => this.player(p, k)));
    else set(out, 'fighters', out.players);
    set(out, 'entities', world.entities.map((e) => this.entity(e, k)));
    const live = world.platformView;
    set(out, 'platformView', live && this.prevPlatforms?.length === live.length
      ? live.map((v, i) => lerpPoint(this.prevPlatforms[i], v, k, v))
      : live);
    const cam = world.camera;
    const cv = cam?.view ?? cam;
    if (this.prevCam && cv?.span !== undefined) {
      set(out, 'camera', { ...cam, view: { ...cv, x: lerp(this.prevCam.x, cv.x, k), y: lerp(this.prevCam.y, cv.y, k), span: lerp(this.prevCam.span, cv.span, k) } });
    }
    // Particles move in straight steps between physics updates; carry them along their velocity.
    const ahead = k * FIXED_DT;
    set(out, 'particles', world.particles.map((pt) => ({ ...pt, x: pt.x + pt.vx * ahead, y: pt.y + pt.vy * ahead })));
    return out;
  }

  body(body, k) {
    const prev = body && this.prev.get(body);
    if (!prev) return body;
    const cur = body.getPosition();
    if (Math.abs(cur.x - prev.x) > SNAP || Math.abs(cur.y - prev.y) > SNAP) return body;
    const x = lerp(prev.x, cur.x, k), y = lerp(prev.y, cur.y, k);
    const a = prev.a + angleDelta(prev.a, body.getAngle()) * k;
    const c = Math.cos(a), s = Math.sin(a);
    return new Proxy(body, {
      get(target, key) {
        if (key === 'getPosition') return () => new Vec2(x, y);
        if (key === 'getAngle') return () => a;
        if (key === 'getWorldPoint') return (l) => new Vec2(x + c * l.x - s * l.y, y + s * l.x + c * l.y);
        if (key === 'getLocalPoint') return (w) => { const dx = w.x - x, dy = w.y - y; return new Vec2(c * dx + s * dy, -s * dx + c * dy); };
        const v = target[key];
        return typeof v === 'function' ? v.bind(target) : v;
      },
    });
  }

  player(p, k) {
    let v = this.views.get(p);
    if (!v) { v = Object.create(p); this.views.set(p, v); }
    const parts = {};
    for (const [name, part] of Object.entries(p.parts)) parts[name] = { ...part, body: this.body(part.body, k) };
    set(v, 'parts', parts);
    set(v, 'weaponBodies', p.weaponBodies.map((wb) => ({ ...wb, body: this.body(wb.body, k) })));
    return v;
  }

  entity(e, k) {
    if (!e.body?.getPosition) return e;
    let v = this.views.get(e);
    if (!v) { v = Object.create(e); this.views.set(e, v); }
    set(v, 'body', this.body(e.body, k));
    return v;
  }
}

const lerp = (a, b, k) => a + (b - a) * k;
// Own value on a view object (works over getters on the real one too).
const set = (o, key, value) => Object.defineProperty(o, key, { value, writable: true, configurable: true, enumerable: true });
function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function lerpPoint(prev, cur, k, base) {
  if (!prev || Math.abs(cur.x - prev.x) > SNAP || Math.abs(cur.y - prev.y) > SNAP) return base;
  return { ...base, x: lerp(prev.x, cur.x, k), y: lerp(prev.y, cur.y, k) };
}
