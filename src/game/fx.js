import { Box, Circle, Polygon, Vec2 } from 'planck';
import { BODY_GRAVITY_SCALE, CHAR_SCALE } from './constants.js';

// Ability sizes (radii, widths, blast ranges) are authored for full-size fighters and scaled
// with them; speeds and travel distances stay in arena units.
export const S = CHAR_SCALE;

// Ability toolkit: entities (projectiles, zones, barriers, tethers, summons) and the verbs
// weapon abilities are written with. Everything here is a prototype reimplementation of the
// behaviour described on the community wiki; the original code was not recovered.

export const DMG = { min: 0.02, low: 0.035, med: 0.06, high: 0.1, vhigh: 0.16, burst: 0.26 };
const v2 = (x, y) => new Vec2(x, y);
const unit = (v) => { const u = Vec2.clone(v); const l = u.length(); if (l > 1e-6) u.mul(1 / l); return u; };
const rot = (v, a) => v2(v.x * Math.cos(a) - v.y * Math.sin(a), v.x * Math.sin(a) + v.y * Math.cos(a));
export { v2, unit, rot };

class Entity {
  constructor(engine, owner) {
    this.engine = engine;
    this.owner = owner;
    this.alive = true;
    this.age = 0;
  }
  kill() { this.alive = false; }
  destroy() {}
  update() {}
  draw() {}
}

// ---------------------------------------------------------------------------------------------
// Projectile: a planck body (sensor unless `solid`) that never touches its owner's group.
// Options: pos, vel, r | w,h, gravity, life, damage, push, solid, bounce, terrain ('stop'|'pass'|
// 'explode'|'stick'|'die'|'bounce'), pierce, hitEvery, homing, returnAfter, blockable ('destroy'|
// 'deflect'|false), hitsProjectiles, style, color, spin, onHit, onTerrain, onExpire, onUpdate,
// blast ({ r, damage, push, ... } explosion on expiry, credited to whoever owns it then),
// reflectable (false: reflectors cannot take it over).
export class Projectile extends Entity {
  constructor(engine, owner, o) {
    super(engine, owner);
    this.o = o;
    this.life = o.life ?? 3;
    this.color = o.color ?? owner.color;
    this.style = o.style ?? 'orb';
    this.r = o.r ?? 0.18;
    this.events = [];
    this.touching = new Set();
    this.lastHit = new Map();
    this.stuck = null;
    this.trail = [];
    this.scale = 1;
    this.body = engine.world.createBody({
      type: 'dynamic',
      position: Vec2.clone(o.pos),
      angle: Math.atan2(o.vel.y, o.vel.x),
      bullet: true,
      fixedRotation: !o.spin && !o.solid,
      gravityScale: (o.gravity ?? 0) * BODY_GRAVITY_SCALE,
      linearDamping: o.drag ?? 0,
      userData: { owner, part: 'proj' },
    });
    const shape = o.w ? new Box((o.w / 2) * S, ((o.h ?? 0.1) / 2) * S) : new Circle(this.r * S);
    this.fixture = this.body.createFixture({
      shape,
      density: o.density ?? 1,
      friction: 0.3,
      restitution: o.bounce ?? 0.4,
      isSensor: !o.solid,
      filterGroupIndex: owner.group,
      userData: { kind: 'proj', proj: this, owner },
    });
    this.body.setLinearVelocity(Vec2.clone(o.vel));
    if (o.spin) this.body.setAngularVelocity(o.spin);
    engine.addEntity(this);
  }

  get pos() { return this.body.getPosition(); }
  get vel() { return this.body.getLinearVelocity(); }

  contactBegin(ud, fixture, point) {
    this.events.push({ ud, fixture, point });
    if (ud?.kind === 'part') this.touching.add(ud.owner);
  }

  contactEnd(ud) {
    if (ud?.kind === 'part') this.touching.delete(ud.owner);
  }

  hitTarget(target, point, body) {
    const now = this.age;
    if ((this.lastHit.get(target) ?? -9) > now - (this.o.hitEvery ?? 0.35)) return false;
    this.lastHit.set(target, now);
    const dir = unit(this.vel.length() > 0.5 ? this.vel : Vec2.sub(target.center, this.pos));
    const dmg = (this.o.damage ?? DMG.med) * (this.o.damageScale?.(this) ?? 1);
    this.engine.damage(target, dmg, { attacker: this.owner, point, dir, push: (this.o.push ?? 30) * this.scale, body });
    this.o.onHit?.(this, target, point, body);
    return true;
  }

  update(dt) {
    this.age += dt;
    this.life -= dt;
    const o = this.o;
    for (const ev of this.events.splice(0)) {
      if (!this.alive) break;
      const { ud, fixture, point } = ev;
      const p = point ?? this.pos;
      if (ud?.kind === 'part' && ud.owner !== this.owner) {
        if (o.targetsFoeOnly !== false && !ud.owner.alive) continue;
        const hit = this.hitTarget(ud.owner, p, fixture.getBody());
        if (hit && o.stick && !this.stuck) this.stickTo(fixture.getBody(), p);
        else if (hit && !o.pierce && !o.stick) { this.expire('hit'); }
      } else if (ud?.kind === 'weapon' && ud.owner !== this.owner && !ud.owner.weaponIsHidden) {
        if (this.engine.party && ud.owner.weapon.kit?.reflects && o.reflectable !== false) {
          // Arcade deflector blades (Laser Sword, Dual Saber) send the shot back as their own.
          this.body.setLinearVelocity(Vec2.mul(this.vel, -1.1));
          this.claimBy(ud.owner);
          this.engine.spark(p, '#bfe9ff', 6);
          continue;
        }
        if (o.onWeapon) { o.onWeapon(this, ud.owner, p); continue; }
        const block = o.blockable ?? 'destroy';
        if (block === 'destroy') { this.engine.spark(p, '#ffe680', 6); this.expire('blocked'); }
        else if (block === 'deflect') this.body.setLinearVelocity(Vec2.mul(this.vel, -0.8));
      } else if (ud?.kind === 'ground' || ud?.kind === 'barrier') {
        if (ud.barrier && ud.barrier.owner !== this.owner) ud.barrier.hurt(1);
        if (ud.barrier?.passable?.(this)) continue;
        this.onTerrain(p, fixture);
      } else if (ud?.kind === 'proj' && ud.proj.owner !== this.owner) {
        if (o.hitsProjectiles) { ud.proj.expire('blocked'); this.engine.spark(p, '#ffffff', 5); }
        if (o.onProjectile) o.onProjectile(this, ud.proj, p);
      } else if (ud?.kind === 'summon' && ud.summon.owner !== this.owner) {
        ud.summon.hurt(1, this);
        if (!o.pierce) this.expire('hit');
      }
    }
    if (!this.alive) return;
    // Continuous damage while overlapping (stuck shurikens, tridents, saws, shells...).
    if (o.tick) for (const t of this.touching) if (t !== this.owner && t.alive) this.hitTarget(t, this.pos, null);
    if (this.stuck) this.followStuck();
    if (o.homing && this.age > (o.homingDelay ?? 0)) this.steer(o.homing, dt);
    if (o.returnAfter !== undefined && this.age > o.returnAfter) this.returnHome();
    if (!o.spin && !o.solid && !this.stuck && this.vel.length() > 0.5) this.body.setAngle(Math.atan2(this.vel.y, this.vel.x));
    o.onUpdate?.(this, dt);
    if (o.trail) {
      this.trail.push(Vec2.clone(this.pos));
      if (this.trail.length > o.trail) this.trail.shift();
    }
    if (this.life <= 0) this.expire('timeout');
  }

  onTerrain(p, fixture) {
    const t = this.o.terrain ?? 'die';
    if (this.o.onTerrain?.(this, p, fixture) === false) return;
    if (t === 'pass' || t === 'bounce') return;
    if (t === 'stick') { this.stickTo(fixture.getBody(), p); return; }
    if (t === 'stop') { this.body.setLinearVelocity(v2(0, 0)); this.body.setGravityScale(0); return; }
    this.expire('terrain');
  }

  stickTo(body, p) {
    this.stuck = { body, local: body.getLocalPoint(p), angle: this.body.getAngle() - body.getAngle() };
    this.body.setGravityScale(0);
    this.o.onStick?.(this, body, p);
  }

  followStuck() {
    const { body, local, angle } = this.stuck;
    this.body.setTransform(body.getWorldPoint(local), body.getAngle() + angle);
    this.body.setLinearVelocity(body.getLinearVelocity());
  }

  steer(strength, dt) {
    const foe = this.engine.foeOf(this.owner, this.pos);
    if (!foe?.alive) return;
    const speed = Math.max(this.o.speed ?? this.vel.length(), 4);
    const want = Vec2.mul(unit(Vec2.sub(foe.center, this.pos)), speed);
    this.body.setLinearVelocity(Vec2.add(Vec2.mul(this.vel, 1 - strength * dt), Vec2.mul(want, strength * dt)));
  }

  returnHome() {
    const d = Vec2.sub(this.owner.weaponTip, this.pos);
    if (d.length() < 0.8 || !this.owner.alive) { this.expire('returned'); return; }
    const want = Vec2.mul(unit(d), this.o.returnSpeed ?? 14);
    this.body.setGravityScale(0);
    this.body.setLinearVelocity(Vec2.add(Vec2.mul(this.vel, 0.88), Vec2.mul(want, 0.12)));
  }

  expire(reason) {
    if (!this.alive) return;
    this.alive = false;
    const pos = Vec2.clone(this.pos);
    if (this.o.blast) explode({ engine: this.engine, user: this.owner }, pos, this.o.blast);
    this.o.onExpire?.(this, reason, pos);
  }

  // Reflection: the projectile changes sides. Callbacks close over the original thrower, so they
  // get a final onExpire(…, 'claimed') for bookkeeping and the shot keeps only generic behaviour.
  claimBy(user) {
    if (!this.alive || this.owner === user) return;
    this.o.onExpire?.(this, 'claimed', Vec2.clone(this.pos));
    this.owner = user;
    if (!this.o.color) this.color = user.color;
    this.fixture.setFilterGroupIndex(user.group);
    this.fixture.setUserData({ ...this.fixture.getUserData(), owner: user });
    this.lastHit.clear();
    this.touching.clear();
    this.stuck = null;
    this.o = {
      ...this.o, onHit: null, onStick: null, onTerrain: null, onUpdate: null, onExpire: null, onWeapon: null, onProjectile: null,
      returnAfter: undefined, stick: false, terrain: this.o.terrain === 'stick' ? 'die' : this.o.terrain,
    };
    this.life = Math.max(this.life, 1);
  }

  destroy() { this.engine.world.destroyBody(this.body); }

  draw(ctx, art) { art.projectile(ctx, this); }
}

// ---------------------------------------------------------------------------------------------
// Zone: an area effect checked every step against stickman parts and projectiles.
// shape: { r } circle | { seg: [a, b], width } capsule | { cone: { dir, angle, range } }
export class Zone extends Entity {
  constructor(engine, owner, o) {
    super(engine, owner);
    this.o = o;
    this.life = o.life ?? 2;
    this.delay = o.delay ?? 0;
    this.color = o.color ?? owner.color;
    this.style = o.style ?? 'ring';
    this.layer = 'back';
    this.tickT = 0;
    this.hits = new Map();
    this.p = Vec2.clone(o.pos ?? owner.center);
    engine.addEntity(this);
  }

  get pos() { return this.o.follow ? this.o.follow() : this.p; }

  contains(q, pad = 0) {
    const o = this.o;
    const c = this.pos;
    if (o.seg) {
      const [a, b] = o.seg.map((f) => (typeof f === 'function' ? f() : f));
      const ab = Vec2.sub(b, a);
      const t = Math.max(0, Math.min(1, Vec2.dot(Vec2.sub(q, a), ab) / Math.max(1e-6, Vec2.dot(ab, ab))));
      return Vec2.distance(q, Vec2.add(a, Vec2.mul(ab, t))) <= (o.width ?? 0.3) * S + pad;
    }
    if (o.cone) {
      const d = Vec2.sub(q, c);
      const dir = typeof o.cone.dir === 'function' ? o.cone.dir() : o.cone.dir;
      if (d.length() > o.cone.range * S + pad) return false;
      const ang = Math.acos(Math.max(-1, Math.min(1, Vec2.dot(unit(d), dir))));
      return ang <= o.cone.angle;
    }
    return Vec2.distance(q, c) <= (typeof o.r === 'function' ? o.r(this) : o.r ?? 2) * S + pad;
  }

  update(dt) {
    this.age += dt;
    if (this.delay > 0) { this.delay -= dt; return; }
    this.life -= dt;
    const o = this.o;
    const targets = this.engine.players.filter((p) => p.alive && (o.affects === 'all' || (o.affects === 'self' ? p === this.owner : p !== this.owner)));
    this.tickT -= dt;
    const tick = this.tickT <= 0;
    if (tick) this.tickT = o.every ?? 0.25;
    for (const t of targets) {
      const inside = t.partBodies.filter((b) => this.contains(b.getPosition(), 0.2));
      if (!inside.length) continue;
      if (o.force) {
        for (const b of inside) {
          const f = o.force(this, b, t);
          if (f) b.applyForceToCenter(Vec2.mul(f, b.getMass()), true);
        }
      }
      if (tick && (o.damage || o.status)) {
        if (o.once && this.hits.has(t)) continue;
        this.hits.set(t, true);
        if (o.damage) this.engine.damage(t, o.damage, { attacker: this.owner, point: inside[0].getPosition(), dir: unit(Vec2.sub(t.center, this.pos)), push: o.push ?? 0, body: inside[0] });
        if (o.status) for (const [s, sec] of Object.entries(o.status)) t.addStatus(s, sec);
        o.onTouch?.(this, t);
      }
    }
    if (o.projectiles) {
      for (const e of this.engine.entities) {
        if (!(e instanceof Projectile) || !e.alive || e === this.o.source) continue;
        if (o.projectiles !== 'all' && e.owner === this.owner) continue;
        if (!this.contains(e.pos)) continue;
        if (o.projectiles === 'destroy' || o.projectiles === 'all') { this.engine.spark(e.pos, this.color, 4); e.expire('blocked'); }
        else if (o.projectiles === 'reflect') e.body.setLinearVelocity(Vec2.mul(unit(Vec2.sub(e.pos, this.pos)), Math.max(6, e.vel.length())));
        else if (o.projectiles === 'slow') e.body.setLinearVelocity(Vec2.mul(e.vel, 0.85));
        else if (typeof o.projectiles === 'function') o.projectiles(this, e);
      }
    }
    o.onUpdate?.(this, dt);
    if (this.life <= 0) { this.alive = false; o.onEnd?.(this); }
  }

  draw(ctx, art) { art.zone(ctx, this); }
}

// ---------------------------------------------------------------------------------------------
// Barrier: a solid body players can stand on (walls, blocks, prisons, platforms). Optional hp.
export class Barrier extends Entity {
  constructor(engine, owner, o) {
    super(engine, owner);
    this.o = o;
    this.life = o.life ?? 5;
    this.hp = o.hp ?? Infinity;
    this.color = o.color ?? owner.color;
    this.style = o.style ?? 'wall';
    this.layer = 'back';
    this.w = o.w ?? 1;
    this.h = o.h ?? 1;
    this.body = engine.world.createBody({
      type: o.type ?? 'static', position: Vec2.clone(o.pos), angle: o.angle ?? 0,
      gravityScale: BODY_GRAVITY_SCALE, userData: { owner, part: 'barrier' },
    });
    const shape = o.poly ? new Polygon(o.poly.map(([x, y]) => v2(x * S, y * S))) : new Box((this.w / 2) * S, (this.h / 2) * S);
    this.body.createFixture({
      shape, density: o.density ?? 2, friction: 0.8, restitution: o.bounce ?? 0,
      isSensor: !!o.sensor,
      userData: { kind: o.platform === false ? 'barrier' : 'ground', barrier: this, owner },
    });
    if (o.vel) this.body.setLinearVelocity(o.vel);
    engine.addEntity(this);
  }

  get pos() { return this.body.getPosition(); }

  hurt(n) {
    this.hp -= n;
    if (this.hp <= 0) this.expire();
  }

  passable(proj) { return this.o.passable?.(proj) ?? false; }

  update(dt) {
    this.age += dt;
    this.life -= dt;
    this.o.onUpdate?.(this, dt);
    if (this.life <= 0) this.expire();
  }

  expire() {
    if (!this.alive) return;
    this.alive = false;
    this.o.onExpire?.(this);
  }

  destroy() { this.engine.world.destroyBody(this.body); }

  draw(ctx, art) { art.barrier(ctx, this); }
}

// ---------------------------------------------------------------------------------------------
// Tether: a spring rope between a body point and another body point / fixed point.
export class Tether extends Entity {
  constructor(engine, owner, o) {
    super(engine, owner);
    this.o = o;
    this.life = o.life ?? 2;
    this.color = o.color ?? owner.color;
    this.len = o.len ?? Vec2.distance(this.a(), this.b());
    engine.addEntity(this);
  }

  a() { return this.o.a.body ? this.o.a.body.getWorldPoint(this.o.a.local ?? v2(0, 0)) : this.o.a.point(); }
  b() { return this.o.b.body ? this.o.b.body.getWorldPoint(this.o.b.local ?? v2(0, 0)) : (this.o.b.point?.() ?? this.o.b.pos); }

  update(dt) {
    this.age += dt;
    this.life -= dt;
    if (this.o.reel) this.len = Math.max(this.o.minLen ?? 0.5, this.len - this.o.reel * dt);
    const pa = this.a(), pb = this.b();
    const d = Vec2.sub(pb, pa);
    const dist = d.length();
    if (dist > this.len) {
      const k = (this.o.k ?? 60) * (dist - this.len);
      const f = Vec2.mul(unit(d), k);
      const ba = this.o.a.body, bb = this.o.b.body;
      const pullA = this.o.pullA ?? 1, pullB = this.o.pullB ?? 1;
      if (ba && ba.isDynamic()) ba.applyForce(Vec2.mul(f, ba.getMass() * pullA * (this.o.massScaleA ?? 1)), pa, true);
      if (bb && bb.isDynamic()) bb.applyForce(Vec2.mul(f, -bb.getMass() * pullB), pb, true);
      this.o.onPull?.(this, f);
    }
    this.o.onUpdate?.(this, dt);
    if (this.life <= 0 || this.o.until?.(this)) { this.alive = false; this.o.onEnd?.(this); }
  }

  draw(ctx, art) { art.tether(ctx, this); }
}

// ---------------------------------------------------------------------------------------------
// Summon: a free-standing entity with its own update/draw and optional hit box (turrets,
// snowmen, cursors, clouds). hp counts hits, not damage (Wrench turret rule).
export class Summon extends Entity {
  constructor(engine, owner, o) {
    super(engine, owner);
    this.o = o;
    this.life = o.life ?? Infinity;
    this.hp = o.hp ?? Infinity;
    this.maxHp = this.hp;
    this.color = o.color ?? owner.color;
    this.style = o.style;
    this.p = Vec2.clone(o.pos);
    this.v = Vec2.clone(o.vel ?? v2(0, 0));
    this.t = 0;
    this.data = {};
    this.body = engine.world.createBody({ type: 'kinematic', position: this.p, userData: { owner, part: 'summon' } });
    this.body.createFixture({ shape: new Circle((o.r ?? 0.45) * S), isSensor: !o.platform, userData: { kind: o.platform ? 'ground' : 'summon', summon: this, owner } });
    engine.addEntity(this);
  }

  get pos() { return this.body.getPosition(); }

  hurt(n) {
    this.hp -= n;
    this.engine.spark(this.pos, '#ffffff', 5);
    if (this.hp <= 0) this.expire();
  }

  update(dt) {
    this.age += dt;
    this.life -= dt;
    this.o.onUpdate?.(this, dt);
    this.body.setLinearVelocity(this.v);
    if (this.life <= 0) this.expire();
  }

  expire() {
    if (!this.alive) return;
    this.alive = false;
    this.o.onExpire?.(this);
  }

  destroy() { this.engine.world.destroyBody(this.body); }

  draw(ctx, art) { art.summon(ctx, this); }
}

// ---------------------------------------------------------------------------------------------
// Verbs used by weapon definitions. ctx = { engine, user, foe, dir, tip, color }.
export const shoot = (ctx, o) => new Projectile(ctx.engine, ctx.user, {
  pos: o.pos ?? Vec2.add(ctx.tip, Vec2.mul(o.dir ?? ctx.dir, 0.2)),
  vel: Vec2.mul(o.dir ?? ctx.dir, o.speed ?? 16),
  ...o,
});

export const spread = (ctx, n, deg, o) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = n === 1 ? 0 : ((i / (n - 1)) - 0.5) * deg * (Math.PI / 180);
    out.push(shoot(ctx, { ...o, dir: rot(o.dir ?? ctx.dir, a) }));
  }
  return out;
};

export const zone = (ctx, o) => new Zone(ctx.engine, ctx.user, o);
export const barrier = (ctx, o) => new Barrier(ctx.engine, ctx.user, o);
export const tether = (ctx, o) => new Tether(ctx.engine, ctx.user, o);
export const summon = (ctx, o) => new Summon(ctx.engine, ctx.user, o);

// Radial blast: damages and knocks every stickman part in range (user only if `hitsOwner`).
export function explode(ctx, pos, { r = 2, damage = DMG.med, push = 60, color, hitsOwner = false, status, selfPush, selfStatus } = {}) {
  const { engine, user } = ctx;
  r *= S;
  engine.blast(pos, r, color ?? user.color);
  engine.hitStop(r > 2 ? 3 : 2);
  for (const p of engine.players) {
    if (!p.alive || (p === user && !hitsOwner)) continue;
    const near = p.partBodies.filter((b) => Vec2.distance(b.getPosition(), pos) < r);
    if (!near.length) continue;
    const dir = unit(Vec2.sub(p.center, pos));
    if (p === user) {
      for (const b of near) b.applyLinearImpulse(Vec2.mul(Vec2.add(dir, v2(0, 0.4)), (selfPush ?? push) * 0.04 * b.getMass()), b.getWorldCenter(), true);
      if (selfStatus) for (const [s, sec] of Object.entries(selfStatus)) p.addStatus(s, sec);
      continue;
    }
    engine.damage(p, damage, { attacker: user, point: near[0].getPosition(), dir, push, body: near[0] });
    for (const b of near.slice(1)) b.applyLinearImpulse(Vec2.mul(dir, push * 0.03), b.getWorldCenter(), true);
    if (status) for (const [s, sec] of Object.entries(status)) p.addStatus(s, sec);
  }
}

// Launch the user along dir (Rocket Impulse, Thrust, lunges). Melee damage is boosted meanwhile.
export function dash(ctx, speed, dur = 0.5, { dir = ctx.dir, invuln = false, gravity = true } = {}) {
  ctx.user.setVelocity(Vec2.mul(dir, speed));
  ctx.user.addStatus('dash', dur);
  if (!gravity) ctx.user.addStatus('glide', dur);
  if (invuln) ctx.user.addStatus('invuln', dur);
}

export function teleport(user, pos) {
  user.teleportBy(Vec2.sub(pos, user.center));
  user.setVelocity(v2(0, 0));
}

// Throw a copy of the weapon as a projectile; the held weapon is hidden until it comes back.
export function throwWeapon(ctx, o) {
  const { user } = ctx;
  user.addStatus('hidden', o.hide ?? 1.5);
  return shoot(ctx, {
    style: 'weapon', artKey: user.weapon.artKey ?? user.weaponKey, spin: o.spin ?? 0, r: o.r ?? 0.35, ...o,
    onExpire: (p, reason, pos) => { o.onExpire?.(p, reason, pos); if (o.unhideOnExpire !== false) user.clearStatus('hidden'); },
  });
}

// Spawn the shared "normal bullet" used by Gun, Arm Cannon, Bazooka, Wrench turrets.
export const bullet = (ctx, o = {}) => shoot(ctx, { speed: 26, r: 0.08, damage: DMG.med, push: 22, life: 1.4, style: 'bullet', ...o });

export function nearestFoe(engine, user) {
  return engine.foeOf(user);
}

// Watcher: runs fn(w, dt) every step until it returns true or `life` runs out (landing checks,
// staged abilities like "stall then dash", charge-ups).
class Watcher extends Entity {
  constructor(engine, owner, life, fn, onEnd) {
    super(engine, owner);
    this.life = life;
    this.fn = fn;
    this.onEnd = onEnd;
    this.data = {};
    engine.addEntity(this);
  }

  update(dt) {
    this.age += dt;
    this.life -= dt;
    const done = this.fn(this, dt);
    if (done || this.life <= 0 || !this.owner.alive) { this.alive = false; this.onEnd?.(this); }
  }
}
export const watch = (ctx, life, fn, onEnd) => new Watcher(ctx.engine, ctx.user, life, fn, onEnd);
