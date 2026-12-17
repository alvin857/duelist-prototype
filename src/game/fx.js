import { Box, Circle, Polygon, Vec2 } from 'planck';
import { BODY_GRAVITY_SCALE, CHAR_SCALE, CONTROL, NO_CEILING, WEAPON_SCALE } from './constants.js';

// Ability sizes (radii, widths, blast ranges) are authored for full-size fighters and scaled
// with them; speeds and travel distances stay in arena units.
export const S = CHAR_SCALE;

// Ability toolkit: entities (projectiles, zones, barriers, tethers, summons) and the verbs
// weapon abilities are written with. Everything here is a prototype reimplementation of the
// behaviour described on the community wiki; the original code was not recovered.

// Arcade mode draws projectiles (and their hitboxes) bigger so they read clearly; thrown weapons
// and melee thrust hitboxes keep their size. Damage is trimmed to compensate for easier hits.
export const PROJ_SCALE = 1.4;
// Collision category of the world (platforms, blocks, walls): phased fighters skip category 1
// (fighters, weapons, shots) but keep colliding with this.
export const WORLD_CATEGORY = 2;
const PROJ_DAMAGE = 0.85;
const UNSCALED = new Set(['weapon', 'thrust']);

// A tether in this colour is drawn as a chain of links (Flail, Anchor; v40).
export const CHAIN = '#c8d0da';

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
// 'explode'|'stick'|'die'|'bounce'), pierce, hitEvery, homing, returnAfter, blockable (false: not
// even a Lollipop catches it; v35.2: weapons no longer block shots otherwise), hitsProjectiles, style, color, spin, onHit, onTerrain, onExpire, onUpdate,
// blast ({ r, damage, push, ... } explosion on expiry, credited to whoever owns it then),
// reflectable (false: reflectors cannot take it over), minHitSpeed (no damage when slower).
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
    // size multiplier: thrown weapon copies match the held weapon size
    this.ps = this.style === 'weapon' ? WEAPON_SCALE : engine.party && !UNSCALED.has(this.style) ? PROJ_SCALE : 1;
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
    const k = S * this.ps;
    const shape = o.w ? new Box((o.w / 2) * k, ((o.h ?? 0.1) / 2) * k) : new Circle(this.r * k);
    this.fixture = this.body.createFixture({
      shape,
      density: o.density ?? 1,
      friction: 0.3,
      restitution: o.bounce ?? 0.4,
      isSensor: !o.solid,
      filterGroupIndex: owner.group, filterMaskBits: NO_CEILING,
      userData: { kind: 'proj', proj: this, owner },
    });
    this.body.setLinearVelocity(Vec2.clone(o.vel));
    if (o.spin) this.body.setAngularVelocity(o.spin);
    engine.addEntity(this);
    if (!o.silent) engine.sound?.('shot', o.pos, { style: this.style, color: this.color });
  }

  get pos() { return this.body.getPosition(); }
  get vel() { return this.body.getLinearVelocity(); }
  // Yoyo throws: the string is drawn back to the thrower's hand.
  get stringFrom() { return this.o.string && this.owner.alive ? this.owner.endPoint('handL') : null; }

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
    // exact: the damage is dealt as written (the number a weapon's description quotes)
    const exact = this.o.exact;
    const kitMul = this.engine.party && !exact ? this.owner.weapon.kit?.projMul ?? 1 : 1; // per-weapon tuning
    const dmg = (this.o.damage ?? DMG.med) * (this.o.damageScale?.(this) ?? 1) * (this.ps > 1 && !exact ? PROJ_DAMAGE : 1) * kitMul;
    this.engine.damage(target, dmg, { attacker: this.owner, point, dir, push: (this.o.push ?? 30) * this.scale, body, src: this.style, exact, proj: true });
    this.o.onHit?.(this, target, point, body);
    return true;
  }

  update(dt) {
    this.age += dt;
    this.life -= dt;
    const o = this.o;
    if (o.harmless) this.events.length = 0; // only for show (the streak of a thrust)
    for (const ev of this.events.splice(0)) {
      if (!this.alive) break;
      const { ud, fixture, point } = ev;
      // A fixture rebuilt since the contact (a growing / shrinking shield) has no body any more.
      if (!fixture.getBody()) {
        const bar = ud?.barrier;
        if (bar?.alive && bar.owner !== this.owner) {
          bar.hurt(1);
          if (!bar.passable(this)) this.onTerrain(point ?? this.pos, bar.fixture);
        }
        continue;
      }
      const p = point ?? this.pos;
      if (ud?.kind === 'part' && ud.owner !== this.owner) {
        if (o.targetsFoeOnly !== false && !ud.owner.alive) continue;
        if (o.minHitSpeed && this.vel.length() < o.minHitSpeed) continue; // resting balls / bombs are harmless
        const hit = this.hitTarget(ud.owner, p, fixture.getBody());
        if (hit && o.stick && !this.stuck) this.stickTo(fixture.getBody(), p);
        else if (hit && !o.pierce && !o.stick) { this.expire('hit'); }
      } else if (ud?.kind === 'weapon' && ud.owner !== this.owner && !ud.owner.weaponIsHidden) {
        const kit = this.engine.party ? ud.owner.weapon.kit : null;
        const refl = kit?.reflects;
        if ((typeof refl === 'function' ? refl(ud.owner) : refl) && o.reflectable !== false) {
          // Arcade deflectors (Laser Sword, the enlarged Shield) send the shot back as their own.
          this.body.setLinearVelocity(Vec2.mul(this.vel, -1.1));
          this.claimBy(ud.owner);
          this.engine.spark(p, '#bfe9ff', 6);
          if (kit.reflectLabel) this.engine.label(ud.owner, p, kit.reflectLabel, '#8fe8ff');
          continue;
        }
        if (o.onWeapon) { o.onWeapon(this, ud.owner, p); continue; }
        // v35.2: every shot passes through weapons. The one exception left is a weapon whose
        // passive is built on catching shots (Lollipop's Sugar Shot): it still blocks and charges.
        if (kit?.onBlock && o.blockable !== false) {
          this.engine.spark(p, '#ffe680', 6);
          this.expire('blocked');
          kit.onBlock(ud.owner, this.engine, p);
        }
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
// Zone styles drawn over the fighters instead of under them (v35: Hemograsp's hand round its catch).
// (v36: Olympus's stone shell, hearts, watching eye and mirror shine)
// (v37: Garden's Strangleroot and the sprung Rake Trap)
export const FRONT_ZONES = new Set(['grasp', 'petrify', 'hearts', 'eyes', 'mirrorshine', 'strangle', 'rakesnap']);

export class Zone extends Entity {
  constructor(engine, owner, o) {
    super(engine, owner);
    this.o = o;
    this.life = o.life ?? 2;
    this.delay = o.delay ?? 0;
    this.color = o.color ?? owner.color;
    this.style = o.style ?? 'ring';
    this.layer = FRONT_ZONES.has(this.style) ? 'front' : 'back';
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
    const allied = (p) => p === this.owner || !!this.engine.allied?.(p, this.owner);
    const targets = (this.engine.fighters ?? this.engine.players).filter((p) => p.alive && (o.affects === 'all' || (o.affects === 'self' ? p === this.owner : !allied(p))));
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
      if (tick && (o.damage || o.status || o.onTouch)) {
        if (o.once && this.hits.has(t)) continue;
        this.hits.set(t, true);
        if (o.damage) this.engine.damage(t, o.damage, { attacker: this.owner, point: inside[0].getPosition(), dir: unit(Vec2.sub(t.center, this.pos)), push: o.push ?? 0, body: inside[0], exact: o.exact });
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
// o.r makes it a circle (resizable with resize()); o.ownerPass lets the owner through;
// o.onHurt(barrier, n) replaces the hp countdown; o.follow() makes it a kinematic body that
// tracks that point every step.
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
      type: o.type ?? (o.follow ? 'kinematic' : 'static'), position: Vec2.clone(o.pos), angle: o.angle ?? 0,
      gravityScale: BODY_GRAVITY_SCALE, userData: { owner, part: 'barrier' },
    });
    this.r = o.r;
    this.makeFixture();
    if (o.vel) this.body.setLinearVelocity(o.vel);
    engine.addEntity(this);
  }

  makeFixture() {
    const o = this.o;
    const shape = this.r ? new Circle(this.r * S) : o.poly ? new Polygon(o.poly.map(([x, y]) => v2(x * S, y * S))) : new Box((this.w / 2) * S, (this.h / 2) * S);
    this.fixture = this.body.createFixture({
      shape, density: o.density ?? 2, friction: 0.8, restitution: o.bounce ?? 0,
      isSensor: !!o.sensor,
      filterGroupIndex: o.ownerPass ? this.owner.group : 0,
      filterCategoryBits: WORLD_CATEGORY, // phased fighters still collide with the world
      userData: { kind: o.platform === false ? 'barrier' : 'ground', barrier: this, owner: this.owner },
    });
  }

  // Circle barriers: change the radius (rebuilds the fixture).
  resize(r) {
    this.r = r;
    this.body.destroyFixture(this.fixture);
    this.makeFixture();
  }

  get pos() { return this.body.getPosition(); }

  hurt(n) {
    if (this.o.onHurt) { this.o.onHurt(this, n); return; }
    this.hp -= n;
    if (this.hp <= 0) this.expire();
  }

  passable(proj) { return this.o.passable?.(proj) ?? false; }

  update(dt) {
    this.age += dt;
    this.life -= dt;
    if (this.o.follow) {
      // Kinematic: reach the target point over the next step (and push whatever is in the way).
      const to = this.o.follow();
      this.body.setLinearVelocity(Vec2.mul(Vec2.sub(to, this.body.getPosition()), 1 / dt));
    }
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
// Where a shot leaves from: the weapon's tip, or the shoulder when an enemy stands so close that the
// tip is already inside or past them (v37), so point-blank shots still land.
function muzzle(ctx, o) {
  const dir = o.dir ?? ctx.dir, tip = Vec2.add(ctx.tip, Vec2.mul(dir, 0.2));
  if (o.harmless) return tip;
  const from = Vec2.add(ctx.user.center, v2(0, 0.35)), ab = Vec2.sub(tip, from), L = Math.max(1e-6, Vec2.dot(ab, ab));
  for (const t of ctx.engine.foesOf?.(ctx.user) ?? []) {
    for (const b of t.partBodies ?? []) {
      const q = b.getPosition(), k = Vec2.dot(Vec2.sub(q, from), ab) / L;
      if (k > 0 && k < 1 && Vec2.distance(q, Vec2.add(from, Vec2.mul(ab, k))) < 0.4) return Vec2.add(from, Vec2.mul(dir, 0.4));
    }
  }
  return tip;
}

export const shoot = (ctx, o) => new Projectile(ctx.engine, ctx.user, {
  pos: o.pos ?? muzzle(ctx, o),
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

// Area over time (v35): a zone that deals `total` damage (in HP, exact) spread evenly over
// `duration` seconds to every enemy inside it, in `ticks` equal ticks. Stays put at `pos`, or
// rides along with `follow()`. Other zone options (style, color, push, status, onTouch) pass through.
export function areaOverTime(ctx, { total, duration = 1, ticks = 10, ...o }) {
  return new Zone(ctx.engine, ctx.user, {
    // ticks at 0, d/n, 2d/n … (exactly n of them)
    life: (duration * (ticks - 0.5)) / ticks, every: duration / ticks, damage: total / 100 / ticks, exact: true, push: 0, ...o,
  });
}
export const barrier = (ctx, o) => new Barrier(ctx.engine, ctx.user, o);
export const tether = (ctx, o) => new Tether(ctx.engine, ctx.user, o);
export const summon = (ctx, o) => new Summon(ctx.engine, ctx.user, o);

// Radial blast: damages and knocks every stickman part in range (user only if `hitsOwner`).
export function explode(ctx, pos, { r = 2, damage = DMG.med, push = 60, color, hitsOwner = false, status, selfPush, selfStatus, exact } = {}) {
  const { engine, user } = ctx;
  r *= S;
  engine.blast(pos, r, color ?? user.color);
  engine.hitStop(r > 2 ? 3 : 2);
  for (const p of engine.fighters ?? engine.players) {
    if (!p.alive || (p === user && !hitsOwner)) continue;
    if (p !== user && engine.allied?.(p, user)) continue; // a clone isn't hurt by its owner's blasts
    const near = p.partBodies.filter((b) => Vec2.distance(b.getPosition(), pos) < r);
    if (!near.length) continue;
    const dir = unit(Vec2.sub(p.center, pos));
    if (p === user) {
      for (const b of near) b.applyLinearImpulse(Vec2.mul(Vec2.add(dir, v2(0, 0.4)), (selfPush ?? push) * 0.04 * b.getMass()), b.getWorldCenter(), true);
      if (selfStatus) for (const [s, sec] of Object.entries(selfStatus)) p.addStatus(s, sec);
      continue;
    }
    engine.damage(p, damage, { attacker: user, point: near[0].getPosition(), dir, push, body: near[0], src: 'blast', exact });
    for (const b of near.slice(1)) b.applyLinearImpulse(Vec2.mul(dir, push * 0.03), b.getWorldCenter(), true);
    if (status) for (const [s, sec] of Object.entries(status)) p.addStatus(s, sec);
  }
}

// Energy shield (PlayerAbility / BouclierAbility, newShield): a bubble raised around the fighter
// at the original's size. It grows to full size (pushing enemies out), then travels with its
// owner, blocking enemy bodies, weapons and projectiles (the owner's own attacks pass through).
// It shrinks with every hit and pops once it is half size, and otherwise breaks on its own after
// CONTROL.shieldLife s; the next one can be charged CONTROL.shieldCooldown s later [TUNED: the
// original's shield stays put for 8 s].
export function energyShield(engine, user) {
  const full = CONTROL.shieldRadius;
  const b = new Barrier(engine, user, {
    pos: Vec2.clone(user.center), follow: () => user.center, r: full * 0.3, life: CONTROL.shieldLife, platform: false, ownerPass: true,
    style: 'energyshield', color: user.color, bounce: 0.4,
    onUpdate: (bb, dt) => {
      bb.flash = Math.max(0, bb.flash - dt);
      // Resized here, not in onHurt: melee hits arrive inside contact callbacks (world locked).
      if (bb.r < bb.size - 0.01) bb.resize(Math.min(bb.size, bb.r + full * 4 * dt)); // forms in ~0.2 s
      else if (bb.r > bb.size + 0.01) bb.resize(bb.size);
    },
    onHurt: (bb) => {
      bb.size *= 0.85;
      bb.flash = 0.15;
      engine.spark(bb.pos, user.color, 5, { speed: 4, shape: 'star', life: 0.4 });
      if (bb.size < full * 0.5) { bb.expire(); return; }
      engine.sound('shieldHit', bb.pos);
    },
    onExpire: (bb) => {
      user.shieldCd = CONTROL.shieldCooldown;
      const p = bb.pos;
      engine.spark(p, user.color, 18, { speed: 7, shape: 'streak', life: 0.5 });
      engine.spark(p, '#ffffff', 10, { speed: 5, shape: 'star', life: 0.5 });
      engine.addEffect({ kind: 'ring', x: p.x, y: p.y, r: bb.r * S * 1.2, color: user.color, life: 0.3, max: 0.3 });
      engine.sound('shieldPop', p);
    },
  });
  b.size = full;
  b.flash = 0;
  user.shield = b;
  engine.addEffect({ kind: 'ring', x: b.pos.x, y: b.pos.y, r: full * S, color: user.color, life: 0.35, max: 0.35 });
  engine.sound('shieldUp', b.pos);
  return b;
}

// Launch the user along dir (Rocket Impulse, Thrust, lunges). Melee damage is boosted meanwhile.
export function dash(ctx, speed, dur = 0.5, { dir = ctx.dir, invuln = false, gravity = true } = {}) {
  ctx.user.setVelocity(Vec2.mul(dir, speed));
  ctx.user.addStatus('dash', dur);
  if (!gravity) ctx.user.addStatus('glide', dur);
  if (invuln) ctx.user.addStatus('invuln', dur);
}

// Guided dash (v37): carries the user along `dir` at a steady speed, however hard they're bumped.
//   - steers toward the aim while it lasts (turn: rad/s), and a jump ends it early
//   - stops at a ledge when there's nothing to land on ahead (aim up, or start over a pit, to fly on)
//   - ends against walls, and brakes as it ends (brake: share of the speed kept) instead of coasting
// The whole body is shifted together (steerVelocity), so limbs keep their own motion and stay on.
// boost: melee hits count as a dash (× 1.8). through: full speed past enemies (else half while
// pushing one). afterHit: once it lands a hit, how much longer it carries on. align: 'head' | 'feet' first. step(w) → true ends it; onEnd(why, w).
export function drive(ctx, { speed, dur, dir = ctx.dir, turn = 1.8, brake = 0.3, boost = true, through = false, afterHit, align, step, onEnd }) {
  const { user, engine } = ctx;
  let a = Math.atan2(dir.y, dir.x), why = 'time', jump = !!user.prev.jump;
  const t0 = engine.time;
  const heading = () => v2(Math.cos(a), Math.sin(a));
  const floor = (p, depth) => user.rayGround(p, depth);
  const lean = align ? { dir: heading(), feet: align === 'feet' } : null;
  user.steerVelocity(Vec2.mul(heading(), speed));
  user.addStatus('glide', dur);
  if (boost) user.addStatus('dash', dur);
  if (lean) user.addStatus('align', dur, lean);
  return watch(ctx, dur, (w, dt) => {
    if (user.has('stun') || user.has('freeze')) { why = 'stunned'; return true; }
    if (user.prev.jump && !jump) { why = 'jump'; return true; }
    jump = !!user.prev.jump;
    if (afterHit && !w.data.landed && engine.foesOf(user).some((t) => t.lastHit?.by === user && t.lastHit.t > t0)) { w.data.landed = true; w.life = Math.min(w.life, afterHit); }
    const want = Math.atan2(user.aim.y, user.aim.x);
    const err = Math.atan2(Math.sin(want - a), Math.cos(want - a));
    // (a flick to the far side doesn't U-turn the dash)
    if (Math.abs(err) < 1.9) a += Math.max(-turn * dt, Math.min(turn * dt, err));
    const d = heading(), c = user.center;
    if (lean) lean.dir = d;
    if (step?.(w, d)) { why = 'step'; return true; }
    if (w.age > 0.06 && ledgeAhead(user, d, speed, w.life)) { why = 'ledge'; return true; }
    if (w.age > 0.06 && user.rayGround(c, 0.9, d)) { why = 'wall'; return true; }
    const pushing = !through && engine.foesOf(user).some((t) => Vec2.distance(t.center, c) < 1.5);
    user.steerVelocity(Vec2.mul(d, speed * (pushing ? 0.55 : 1)));
    return false;
  }, (w) => {
    for (const s of ['glide', 'dash', 'align']) user.clearStatus(s);
    if (user.act?.kind === 'hold' || user.act?.hold) user.act = null;
    if (user.alive && why !== 'stunned') {
      const d = heading();
      if (why === 'jump') user.steerVelocity(v2(d.x * speed * 0.5, user.parts.torsoLower.body.getLinearVelocity().y));
      else user.steerVelocity(why === 'ledge' ? v2(0, 0) : Vec2.mul(d, speed * brake));
      const foot = user.endPoint('shinL');
      if (why !== 'jump' && floor(foot, 1.2)) engine.spark(foot, '#d8d2c4', 8, { speed: 4, life: 0.4, shape: 'smoke', gravity: 0 }); // skid
    }
    onEnd?.(why, w);
  });
}
// Is a dash about to leave the ground under it with nowhere to land before it ends?
export function ledgeAhead(user, d, speed, left) {
  const c = user.center;
  if (d.y > 0.35 || !user.rayGround(c, 10)) return false;
  if (user.rayGround(v2(c.x + Math.sign(d.x) * (0.6 + Math.abs(d.x) * speed * 0.06), c.y), 10)) return false;
  const reach = speed * Math.max(0, left);
  for (let k = 0.25; k <= 1; k += 0.25) if (user.rayGround(v2(c.x + d.x * reach * k, c.y + Math.max(-1, d.y * reach * k)), 14)) return false;
  return true;
}

export function teleport(user, pos) {
  user.teleportBy(Vec2.sub(pos, user.center));
  user.setVelocity(v2(0, 0));
}

// Throw a copy of the weapon as a projectile; the held weapon is hidden until it comes back.
export function throwWeapon(ctx, o) {
  const { user } = ctx;
  user.addStatus('hidden', o.hide ?? 1.5);
  // It leaves from the shoulder along the aim (v37): a long weapon's tip can be raised or already past
  // someone standing close, and the throw used to miss them.
  const from = Vec2.add(Vec2.add(user.center, v2(0, 0.35)), Vec2.mul(o.dir ?? ctx.dir, 0.9));
  return shoot(ctx, {
    pos: from,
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
    this.layer = 'none'; // nothing to draw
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
