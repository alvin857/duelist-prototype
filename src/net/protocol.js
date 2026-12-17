import { CHAR_SCALE, RIG, WEAPON_SCALE } from '../game/constants.js';
import { Barrier, FRONT_ZONES, Projectile, Summon, Tether, Zone } from '../game/fx.js';
import { LavaRock, drawLavaRock } from '../game/hazards.js';
import { recastName } from '../game/abilities.js';
import { STATUS } from '../game/stickman.js';
import { WEAPONS } from '../game/weapons/index.js';

// Online play: the server runs the Engine and sends snapshots (~25 Hz); clients interpolate between
// them and draw through lightweight "view" objects that look like Stickman / fx entities to
// render.js and fxArt.js. Visual effects (sparks, blasts, damage numbers) and game events ride
// along with the snapshot they happened in.

export const TICK = 0.02; // server step (s)
export const SNAPSHOT_EVERY = 2; // steps per snapshot
export const PART_NAMES = Object.keys(RIG.parts);
export const MAX_NAME = 15; // v27 (was 16)

const r3 = (v) => Math.round(v * 1000) / 1000;
const r2 = (v) => Math.round(v * 100) / 100;
const pt = (v) => [r3(v.x), r3(v.y)];
const body = (b) => { const p = b.getPosition(); return [r3(p.x), r3(p.y), r3(b.getAngle())]; };

export function cleanName(s) {
  return String(s ?? '').replace(/[^\p{L}\p{N} _.\-!?']/gu, '').trim().slice(0, MAX_NAME);
}

// ---- Server side ------------------------------------------------------------------------------

function statusMask(p) {
  let m = 0;
  STATUS.forEach((s, i) => { if (p.status[s] > 0) m |= 1 << i; });
  return m;
}

function encodePlayer(p) {
  const b = [];
  for (const name of PART_NAMES) b.push(...body(p.parts[name].body));
  b.push(...body(p.bout));
  const out = {
    b, w: p.weaponBodies.map((wb) => [...body(wb.body), wb.art ?? p.weaponKey, wb.loose ? 1 : 0]),
    hp: r3(p.hp), al: p.alive ? 1 : 0, st: statusMask(p), rc: p.readyColor, ch: r2(p.charge ?? 0),
    am: [r2(p.aim.x), r2(p.aim.y)], hd: p.weaponIsHidden ? 1 : 0, nx: p.ab?.next ?? 0, pr: (p.ab?.pcd ?? 0) <= 0 ? 1 : 0,
    wk: p.weaponKey, tn: p.artTint ?? null, fc: p.facing,
  };
  if (p.weaponScale.l !== 1 || p.weaponScale.w !== 1) out.ws = [r2(p.weaponScale.l), r2(p.weaponScale.w)];
  const rn = recastName(p);
  if (rn) out.rn = rn; // (v40) the second press on offer
  if (p.shieldTime > 0) out.sh = r2(p.shieldCharge);
  const v = p.parts.torsoLower.body.getLinearVelocity();
  out.v = [r2(v.x), r2(v.y)]; // for client-side prediction
  if (p.ack) out.ak = p.ack;
  return out;
}

function encodeEntity(e) {
  const base = { i: e.nid, c: e.color, oc: e.owner?.color, ag: r2(e.age) };
  if (e instanceof Projectile) {
    const from = e.stringFrom;
    return { ...base, k: 'p', x: r3(e.pos.x), y: r3(e.pos.y), a: r3(e.body.getAngle()), s: e.style, r: e.r, ps: e.ps, sc: r2(e.scale), ak: e.o.artKey, ds: e.o.drawScale, tl: e.o.trail, ...(from ? { st: [r3(from.x), r3(from.y)] } : {}) };
  }
  if (e instanceof Zone) {
    const o = e.o;
    const z = { ...base, k: 'z', s: e.style, d: r2(e.delay), l: r2(e.life), hp: e.hp, ln: e.linked ? 1 : 0 };
    const p = e.pos;
    z.x = r3(p.x); z.y = r3(p.y);
    if (o.seg) { z.sg = o.seg.map((f) => pt(typeof f === 'function' ? f() : f)); z.w = o.width ?? 0.3; }
    else if (o.cone) { const d = typeof o.cone.dir === 'function' ? o.cone.dir() : o.cone.dir; z.cn = [r3(d.x), r3(d.y), o.cone.angle, o.cone.range]; }
    else z.r = r2(typeof o.r === 'function' ? o.r(e) : o.r ?? 2);
    return z;
  }
  if (e instanceof Barrier) {
    const out = { ...base, k: 'b', x: r3(e.pos.x), y: r3(e.pos.y), a: r3(e.body.getAngle()), s: e.style, l: r2(e.life), w: e.w, h: e.h, pl: e.o.poly };
    if (e.r) { out.rr = r2(e.r); out.fl = r2(e.flash ?? 0); }
    return out;
  }
  if (e instanceof Tether) return { ...base, k: 't', pa: pt(e.a()), pb: pt(e.b()) };
  if (e instanceof LavaRock) return { ...base, k: 'r', x: r3(e.x), y: r3(e.y), a: r2(e.angle), r: e.r };
  if (e instanceof Summon) {
    const d = {};
    if (e.data.flash) d.flash = r2(e.data.flash);
    if (e.data.primed) d.primed = 1; // Rose's planted rose (v23)
    if (e.data.aim) d.aim = { x: r2(e.data.aim.x), y: r2(e.data.aim.y) };
    if (e.data.size) d.size = e.data.size;
    if (e.data.arm) d.arm = r2(e.data.arm);
    if (e.v?.x) d.vx = r2(e.v.x);
    return { ...base, k: 's', x: r3(e.pos.x), y: r3(e.pos.y), s: e.style, hp: Number.isFinite(e.hp) ? e.hp : null, mh: Number.isFinite(e.maxHp) ? e.maxHp : null, d };
  }
  return null; // watchers and other invisible helpers
}

export function encodeSnapshot(engine, tick, events) {
  const extra = {};
  // Arena state: round time (moving platforms, wind, bridge), sudden-death hazard height,
  // moving / crumbling platform states.
  extra.rt = r3(engine.roundTime);
  if (engine.hazardY !== engine.arena.deathY) extra.hz = r2(engine.hazardY);
  if (engine.runtime?.dynamic.length) extra.pf = engine.runtime.encode();
  return {
    t: 'snap', k: tick, sh: r2(engine.shake), sc: engine.score, ...extra,
    p: engine.players.map(encodePlayer),
    ...(engine.minions?.length ? { m: engine.minions.map((m) => ({ ...encodePlayer(m), id: m.owner.id, nid: m.nid, wk: m.weaponKey })) } : {}),
    e: engine.entities.map(encodeEntity).filter(Boolean),
    fx: engine.fxLog.splice(0).map(roundFx),
    ev: events,
  };
}

function roundFx(f) {
  const o = { ...f };
  for (const k of ['x', 'y', 'r', 'life', 'max']) if (typeof o[k] === 'number') o[k] = r3(o[k]);
  return o;
}

// ---- Client side: views ------------------------------------------------------------------------

const lerp = (a, b, t) => a + (b - a) * t;
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export class BodyView {
  constructor() { this.x = 0; this.y = 0; this.a = 0; }
  set(arr0, arr1, i, t) {
    this.x = lerp(arr0[i], arr1[i], t);
    this.y = lerp(arr0[i + 1], arr1[i + 1], t);
    this.a = lerpAngle(arr0[i + 2], arr1[i + 2], t);
  }
  getPosition() { return { x: this.x, y: this.y }; }
  getAngle() { return this.a; }
  getWorldPoint(l) {
    const c = Math.cos(this.a), s = Math.sin(this.a);
    return { x: this.x + c * l.x - s * l.y, y: this.y + s * l.x + c * l.y };
  }
  getLinearVelocity() { return { x: 0, y: 0 }; }
}

export class PlayerView {
  constructor(info, arcade) {
    this.id = info.id;
    this.name = info.name;
    this.color = info.color;
    this.looks = info.looks ?? {};
    this.isBot = !!info.bot;
    this.arcade = arcade;
    this.parts = Object.fromEntries(PART_NAMES.map((n) => [n, { body: new BodyView(), def: RIG.parts[n] }]));
    this.bout = new BodyView();
    this.weaponBodies = [];
    this.mask = 0;
    this.hp = 1;
    this.alive = true;
    this.aim = { x: 1, y: 0 };
    this.ab = { next: 0, pcd: 0 };
    this.charge = 0;
    this.readyColor = null;
    this.weaponScale = { l: 1, w: 1 };
    this.setWeapon(info.weaponKey);
  }

  setWeapon(key) {
    if (key === this.weaponKey || !WEAPONS[key]) return;
    this.weaponKey = key;
    this.weapon = WEAPONS[key];
  }

  apply(a, b, t) {
    if (!this.applied) { a = b; t = 1; this.applied = true; } // first pose: no interpolation from nowhere
    for (let i = 0; i < PART_NAMES.length; i++) this.parts[PART_NAMES[i]].body.set(a.b, b.b, i * 3, t);
    this.bout.set(a.b, b.b, PART_NAMES.length * 3, t);
    const same = a.w.length === b.w.length;
    const ws = same ? b.w : a.w;
    while (this.weaponBodies.length > ws.length) this.weaponBodies.pop();
    while (this.weaponBodies.length < ws.length) this.weaponBodies.push({ body: new BodyView() });
    ws.forEach((w, i) => {
      const wb = this.weaponBodies[i];
      wb.body.set(same ? a.w[i] : w, w, 0, same ? t : 1);
      wb.art = w[3];
      wb.loose = !!w[4];
    });
    this.setWeapon(b.wk);
    this.hp = lerp(a.hp, b.hp, t);
    this.alive = !!b.al;
    this.mask = b.st;
    this.readyColor = b.rc;
    this.charge = b.ch;
    this.shieldCharge = b.sh ?? 0;
    this.aim = { x: b.am[0], y: b.am[1] };
    this.weaponIsHidden = !!b.hd;
    this.artTint = b.tn;
    this.facing = b.fc ?? this.facing ?? 1;
    this.ab = { next: b.nx, pcd: b.pr ? 0 : 1, recast: b.rn ? { open: true, name: b.rn } : null };
    this.weaponScale = b.ws ? { l: b.ws[0], w: b.ws[1] } : { l: 1, w: 1 };
  }

  has(name) {
    const i = STATUS.indexOf(name);
    return i >= 0 && (this.mask & (1 << i)) !== 0;
  }

  get center() { return this.parts.torsoLower.body.getPosition(); }
  get headPos() { return this.parts.head.body.getPosition(); }
  get artScale() { return { l: this.weaponScale.l * CHAR_SCALE * WEAPON_SCALE, w: this.weaponScale.w * CHAR_SCALE * WEAPON_SCALE }; }
  get drawScale() { return (this.has('shrink') ? 0.7 : 1) * (this.has('enlarge') || this.has('giant') ? 1.3 : 1); }
  get jumpChargeRatio() { return 0; }
  get weaponTip() {
    const wb = this.weaponBodies[0];
    if (!wb) return this.center;
    const pieces = this.weapon.attach[0].pieces;
    const len = Math.max(...pieces.map((p) => (p.cy ?? 0) + (p.hy ?? p.r ?? 0))) * this.artScale.l;
    return wb.body.getWorldPoint({ x: 0, y: -len });
  }
}

// Entity views: the fields fxArt.js reads, plus draw() / layer like the real entities.
class EntityView {
  constructor(d) { this.trail = []; this.update(d, d, 1); }
  update(a, b, t) {
    this.style = b.s;
    this.color = b.c;
    this.owner = { color: b.oc };
    this.age = b.ag;
    this.x = a.x === undefined ? b.x : lerp(a.x, b.x, t);
    this.y = a.y === undefined ? b.y : lerp(a.y, b.y, t);
    this.angle = a.a === undefined ? b.a : lerpAngle(a.a, b.a, t);
  }
  get pos() { return { x: this.x, y: this.y }; }
  get body() { return { getAngle: () => this.angle ?? 0 }; }
}

class ProjectileView extends EntityView {
  update(a, b, t) {
    super.update(a, b, t);
    this.r = b.r;
    this.ps = b.ps ?? 1;
    this.scale = b.sc;
    this.o = { artKey: b.ak, drawScale: b.ds };
    // yoyo string anchor (the thrower's hand), interpolated with the projectile
    this.stringFrom = b.st ? { x: a.st ? lerp(a.st[0], b.st[0], t) : b.st[0], y: a.st ? lerp(a.st[1], b.st[1], t) : b.st[1] } : null;
    if (b.tl) {
      const last = this.trail[this.trail.length - 1];
      if (!last || Math.hypot(last.x - this.x, last.y - this.y) > 0.05) this.trail.push({ x: this.x, y: this.y });
      while (this.trail.length > b.tl) this.trail.shift();
    }
  }
  draw(ctx, art) { art.projectile(ctx, this); }
}

class ZoneView extends EntityView {
  constructor(d) { super(d); this.layer = FRONT_ZONES.has(d.s) ? 'front' : 'back'; }
  update(a, b, t) {
    super.update(a, b, t);
    this.delay = b.d;
    this.life = b.l;
    this.hp = b.hp;
    this.linked = !!b.ln;
    const o = {};
    if (b.sg) {
      const sa = a.sg ?? b.sg;
      o.seg = b.sg.map((p, i) => ({ x: lerp(sa[i][0], p[0], t), y: lerp(sa[i][1], p[1], t) }));
      o.width = b.w;
    } else if (b.cn) o.cone = { dir: { x: b.cn[0], y: b.cn[1] }, angle: b.cn[2], range: b.cn[3] };
    else o.r = b.r;
    this.o = o;
  }
  draw(ctx, art) { art.zone(ctx, this); }
}

class BarrierView extends EntityView {
  constructor(d) { super(d); this.layer = 'back'; }
  update(a, b, t) {
    super.update(a, b, t);
    this.life = b.l;
    this.w = b.w;
    this.h = b.h;
    this.r = a.rr === undefined ? b.rr : lerp(a.rr, b.rr, t);
    this.flash = b.fl ?? 0;
    this.o = { poly: b.pl, r: b.rr };
  }
  draw(ctx, art) { art.barrier(ctx, this); }
}

class TetherView extends EntityView {
  update(a, b, t) {
    this.color = b.c;
    const pa = a.pa ?? b.pa, pb = a.pb ?? b.pb;
    this.pa = { x: lerp(pa[0], b.pa[0], t), y: lerp(pa[1], b.pa[1], t) };
    this.pb = { x: lerp(pb[0], b.pb[0], t), y: lerp(pb[1], b.pb[1], t) };
  }
  a() { return this.pa; }
  b() { return this.pb; }
  draw(ctx, art) { art.tether(ctx, this); }
}

class SummonView extends EntityView {
  update(a, b, t) {
    super.update(a, b, t);
    this.data = b.d ?? {};
    this.hp = b.hp;
    this.maxHp = b.mh;
  }
  draw(ctx, art) { art.summon(ctx, this); }
}

class RockView extends EntityView {
  constructor(d) { super(d); this.layer = 'front'; }
  update(a, b, t) { super.update(a, b, t); this.r = b.r; }
  draw(ctx) { drawLavaRock(ctx, { x: this.x, y: this.y, r: this.r, angle: this.angle ?? 0 }); }
}

const VIEW = { p: ProjectileView, z: ZoneView, b: BarrierView, t: TetherView, s: SummonView, r: RockView };

// Keeps entity views alive across snapshots (projectile trails need history).
export function syncEntities(views, a, b, t) {
  const prev = new Map(a.e.map((e) => [e.i, e]));
  const out = new Map();
  for (const d of b.e) {
    let v = views.get(d.i);
    if (!v) v = new VIEW[d.k](d);
    v.update(prev.get(d.i) ?? d, d, t);
    out.set(d.i, v);
  }
  return out;
}
