import { Box, Circle, RevoluteJoint, RopeJoint, Vec2, WeldJoint } from 'planck';
import { ANGULAR_DAMPING, ARCADE as A, BODY_GRAVITY_SCALE, CHAR_SCALE, CONTROL as C, MAX_HP, NO_CEILING, RIG, RIG_MIN_Y, WEAPON_SCALE } from './constants.js';
import { WEAPONS } from './weapons/index.js';

const DEG = Math.PI / 180;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const v2 = (x, y) => new Vec2(x, y);
// Turn needed to bring a held weapon (body angle) to `target`. Big turns (over ~90°) go over the
// top: the shorter way round would drag a long blade through the floor, where it sticks.
function turn(angle, target) {
  let err = wrap(target - angle);
  if (Math.abs(err) > 1.6 && -Math.cos(angle + err / 2) < 0) err -= Math.sign(err) * Math.PI * 2;
  return err;
}
const DOWN = v2(0, -1);
const POGO_GRIP = v2(0, -0.35); // both hands on the handle, chest height
const unitV = (v) => { const l = v.length(); return l > 1e-6 ? Vec2.mul(v, 1 / l) : v2(0, -1); };

// Choreographed moves: how hard the hand / weapon track their scripted path.
const ACT_GAIN = 38; // 1/s
const ACT_MAX = 75; // units/s
const ACT_SPIN = 42; // rad/s
const ease = (x) => x * x * (3 - 2 * x);
const lerp = (a, b, k) => a + (b - a) * k;
const ATTACK_LAG = 0.07; // s
const RIDE_SOLE = 0.1; // the board's origin above the soles (its deck is drawn below the origin)
export const CUT_LIVE = [0.28, 0.62];
// Pose curves per move, u = 0..1 through it. th: arm angle from the aim (× side), r: hand reach
// (fraction of the arm), w: blade angle from the aim (× side).
const ACT_POSES = {
  // raise the whole arm back over the shoulder, then bring it down through the aim and past it
  slash(u) {
    const wu = 0.3;
    if (u < wu) { const k = ease(u / wu); return { th: lerp(0, 1.75, k), r: lerp(1, 0.82, k), w: lerp(0, 2.2, k) }; }
    const k = ease((u - wu) / (1 - wu));
    return { th: lerp(1.75, -1.25, k), r: lerp(0.82, 0.95, k) + Math.sin(k * Math.PI) * 0.12, w: lerp(2.2, -1.6, k) };
  },
  // the left-click swing (v37): raise, cut down through the aim, come back to guard. CUT_LIVE is the
  // part that hits.
  cut(u) {
    const [from, to] = CUT_LIVE;
    if (u < from) { const k = ease(u / from); return { th: lerp(0, 1.4, k), r: lerp(1, 0.85, k), w: lerp(0, 1.75, k) }; }
    if (u < to) { const k = ease((u - from) / (to - from)); return { th: lerp(1.4, -0.6, k), r: lerp(0.85, 1, k) + Math.sin(k * Math.PI) * 0.12, w: lerp(1.75, -0.75, k) }; }
    const k = ease((u - to) / (1 - to));
    return { th: lerp(-0.6, 0, k), r: 1, w: lerp(-0.75, 0, k) };
  },
  // bring it to the mouth and tip it back (Big Drink, Crunch)
  drink(u) {
    const k = ease(Math.min(1, u / 0.3)) * (1 - ease(Math.max(0, (u - 0.8) / 0.2)));
    return { th: lerp(0, 1.1, k), r: lerp(1, 0.5, k), w: lerp(0, 2.3, k) };
  },
  // draw the elbow back, then drive the hand out past arm's length and hold, then recover
  stab(u, a) {
    const far = a.reach ?? 1.4;
    if (u < 0.35) { const k = ease(u / 0.35); return { th: 0.15 * k, r: lerp(1, 0.28, k), w: 0 }; }
    if (u < 0.55) { const k = ease((u - 0.35) / 0.2); return { th: 0.15 * (1 - k), r: lerp(0.28, far, k), w: 0 }; }
    if (u < 0.78) return { th: 0, r: far, w: 0 };
    return { th: 0, r: lerp(far, 1, ease((u - 0.78) / 0.22)), w: 0 };
  },
  // a punch: fist cocked back to the shoulder, thrown out, pulled back
  punch(u, a) {
    const far = a.reach ?? 1.3;
    if (u < 0.3) { const k = ease(u / 0.3); return { th: 0.2 * k, r: lerp(0.9, 0.3, k), w: 0 }; }
    if (u < 0.5) { const k = ease((u - 0.3) / 0.2); return { th: 0.2 * (1 - k), r: lerp(0.3, far, k), w: 0 }; }
    return { th: 0, r: lerp(far, 0.85, ease((u - 0.5) / 0.5)), w: 0 };
  },
  // throw: arm swings back behind the head, then whips forward through the aim
  throw(u) {
    if (u < 0.4) { const k = ease(u / 0.4); return { th: lerp(0, 2.4, k), r: lerp(1, 0.9, k), w: lerp(0, 2.6, k) }; }
    const k = ease((u - 0.4) / 0.6);
    return { th: lerp(2.4, -0.5, k), r: lerp(0.9, 1.05, k), w: lerp(2.6, -0.7, k) };
  },
  // hold: arm out along the aim, blade leading (dashes)
  hold(u, a) {
    return { th: 0, r: a.reach ?? 1.2, w: 0 };
  },
  // pull: hold the weapon drawn back at the hip, blade forward (wind-up for a dash)
  pull(u) {
    const k = ease(Math.min(1, u / 0.5));
    return { th: lerp(0, 2.6, k), r: lerp(1, 0.55, k), w: 0 };
  },
};

// Timed status effects (seconds). Names follow the wiki's crowd-control vocabulary.
//   stun    no control, balancers off (S_PlayerStun)      bind    no movement, abilities still work
//   freeze  heavy velocity damping + no control             slow    damped velocity, weak control
//   float   partial anti-gravity                            fly     no gravity, stick steers the body
//   invuln  ignores damage                                  trip    spins, balancers off
//   shrink  takes more damage, drawn smaller                enlarge takes more damage, drawn larger
//   giant   deals more damage, drawn larger                 dash    melee damage boost while lunging
//   parry   weapon contact triggers a counter shockwave     sticky  weapon grabs what it touches
//   hidden  weapon thrown / stowed (no contact, not drawn)  car     Light Wheels vehicle mode
//   swing   arcade slash: weapon sweeps, hits count at lower speed (no damage bonus)
//   bash    arcade Shield Bash: melee hits stun          strike  arcade lunge / kick / jab: hits count at lower speed
//   launched  hitstun after a strong hit: no running, steering or jumping (attacks still work)
//   ball    Shuriken Fireball: drawn as a ball of fire instead of a stickman
//   align   body lines up with a direction (Rocket Impulse head-first, Flying Kick feet-first)
export const STATUS = ['stun', 'bind', 'freeze', 'slow', 'float', 'fly', 'invuln', 'trip', 'shrink', 'enlarge',
  'giant', 'dash', 'parry', 'sticky', 'hidden', 'spin', 'car', 'pogo', 'slam', 'glide', 'wallride', 'hover', 'swing', 'bash', 'strike', 'launched', 'ball', 'align',
  'instinct', // instinct (v23, Claws' Primal Instinct): glowing eyes, faster toward the weakened foe
  'siphon', // siphon (v35, Crimson Staff): takes 1.5× damage
  'drunk', // drunk (v36, Goblet's Wine Flood): left and right swap
  'veil']; // veil (v36, Moonblades' Moonlit Hunt): drawn almost invisible
// (32 statuses fill the snapshot's 32-bit status mask, protocol.js statusMask: a 33rd needs a second mask)


const INPUT_BUFFER = 0.15;
const NORMAL_LIMITS = { torso: 25, hip: 50 }; // cie(true): corp +-25, jambesJ1/J2 +-50
const LOOSE_LIMITS = { torso: 90, hip: 90 }; // cie(false): +-90 while crouched / airborne-dropped

export class Stickman {
  constructor(world, { id, x, groundY, color, weaponKey, isBot, name, facing, looks }) {
    this.world = world;
    this.id = id;
    this.name = name ?? '';
    this.color = color;
    this.isBot = isBot;
    this.hp = MAX_HP;
    this.alive = true;
    this.facing = facing ?? (id === 0 ? 1 : -1);
    this.looks = looks ?? {}; // cosmetics (v19): drawn only, never part of the simulation
    this.aim = new Vec2(this.facing, 0);
    this.prev = {}; // previous button states for edge detection
    this.fx = []; // motion events (jump, jump2) for the engine's effects and sounds
    this.buf = {}; // input buffer: a press stays "wanted" briefly so taps during a cooldown still fire
    this.coyote = 0;
    this.airJumps = 0;
    this.jumpLock = 0; // seconds after a jump before footing can refresh the jumps again
    this.footing = false; // arcade: standing on (or just above) the floor this step
    this.shieldTime = 0; // PlayerAbility.shieldTime: steps the shield has been charging
    this.shield = null; // the raised energy shield (one at a time)
    this.group = -(id + 1); // negative group: a stickman never collides with itself, its weapon or its projectiles
    this.parts = {};
    this.joints = {};
    this.weaponBodies = [];
    this.weaponKey = weaponKey;
    this.weapon = WEAPONS[weaponKey];
    this.weaponScale = { l: 1, w: 1 };
    this.status = Object.fromEntries(STATUS.map((s) => [s, 0]));
    this.statusData = {};
    this.spinDir = 1;
    this.act = null; // choreographed arm move (startAct)
    this.attack = null; // the left-click melee attack under way (beginAttack)

    // Decompiled controller state (PlayerDirection / Jambe / Pied / PlayerAbility fields).
    this.colTime = C.colTime; // ColTime: counts down from 100 after each foot contact event
    this.gravityForce = C.airGravityStart; // GravityForce
    this.armStun = 0; // stunBras
    this.goUp = true; // GoUp / GoDown: crouch state machine
    this.goDownCooldown = 0; // GoDownTime (Invoke 2 s)
    this.legsEnabled = true;
    this.jumpCharge = 0; // PlayerAbility.jumpTime
    this.jumpArmed = true; // PlayerAbility.stop
    this.abilityStart = 0; // PlayerAbility.start
    this.legs = {
      thighL: { state: 1, time: 0, angle: 0, dir: -1 }, // cuisse 1: state 1 / direction -1
      thighR: { state: 2, time: 0, angle: 0, dir: 1 }, // cuisse 2: state 2 / direction +1
    };
    this.feet = { shinL: { haut: false, timer: 0, touching: false }, shinR: { haut: false, timer: 0, touching: false } };

    this.build(x, groundY - RIG_MIN_Y + 0.02);
    this.attachWeapon(this.weapon.attach);
  }

  build(x, y0) {
    const { parts, joints, weld, thickness } = RIG;
    for (const [name, p] of Object.entries(parts)) {
      const body = this.world.createBody({
        type: 'dynamic',
        position: new Vec2(x, y0 + p.y),
        gravityScale: BODY_GRAVITY_SCALE,
        angularDamping: ANGULAR_DAMPING,
        userData: { owner: this, part: name },
      });
      const shape = p.radius ? new Circle(p.radius) : new Box(thickness / 2, p.len / 2);
      const area = p.radius ? Math.PI * p.radius * p.radius : thickness * p.len;
      body.createFixture({
        shape,
        density: p.mass / area,
        friction: 0.6,
        filterGroupIndex: this.group,
        userData: { kind: 'part', owner: this, part: name, zone: p.zone },
      });
      this.parts[name] = { body, def: p };
    }
    for (const [parent, child, lo, hi] of joints) {
      const c = this.parts[child];
      const anchor = new Vec2(x, y0 + c.def.y + c.def.len / 2);
      const limited = lo !== null;
      this.joints[child] = this.world.createJoint(new RevoluteJoint({
        enableLimit: limited,
        lowerAngle: limited ? lo * DEG : 0,
        upperAngle: limited ? hi * DEG : 0,
      }, this.parts[parent].body, c.body, anchor));
    }
    const [a, b] = weld;
    this.world.createJoint(new WeldJoint({}, this.parts[a].body, this.parts[b].body, this.parts[b].body.getPosition()));

    // bout: the 0.1 kg hand tip the joystick drags (PlayerDirection.rb), hinged freely to main 1.
    const tip = this.endPoint('handL');
    this.bout = this.world.createBody({
      type: 'dynamic', position: tip, gravityScale: BODY_GRAVITY_SCALE, angularDamping: ANGULAR_DAMPING, userData: { owner: this, part: 'bout' },
    });
    const bh = 0.07 * CHAR_SCALE;
    this.bout.createFixture({ shape: new Box(bh, bh), density: C.boutMass / (4 * bh * bh), filterGroupIndex: this.group, isSensor: true });
    this.world.createJoint(new RevoluteJoint({}, this.parts.handL.body, this.bout, tip));
  }

  // Builds weapon bodies at the current grip of each hand/foot (used at spawn, for form swaps and resizing).
  // Main-hand weapons are welded to the bout, which pivots freely on the hand (prefab hinge limits 0..0).
  attachWeapon(attach) {
    // Keep the current swing angle on rebuilds; at spawn hold the weapon raised toward the
    // opponent so long weapons don't start embedded in the floor.
    const prevAngle = this.weaponBodies[0]?.body.getAngle();
    this.detachWeapon();
    const { l, w } = this.artScale;
    for (const att of attach) {
      const main = att.hand === 'handL';
      const holder = main ? this.bout : this.parts[att.hand].body;
      const grip = main ? this.bout.getPosition() : this.endPoint(att.hand);
      const raised = this.facing * 135 * DEG;
      const angle = main ? (prevAngle ?? raised) + (att.angle ?? 0) : this.parts[att.hand].body.getAngle() + (att.angle ?? 0);
      const body = this.world.createBody({
        type: 'dynamic',
        position: grip,
        angle,
        gravityScale: BODY_GRAVITY_SCALE,
        angularDamping: ANGULAR_DAMPING,
        bullet: true,
        userData: { owner: this, part: 'weapon' },
      });
      for (const pc of att.pieces) {
        const hx = pc.hx * w, hy = pc.hy * l;
        body.createFixture({
          shape: pc.r ? new Circle(new Vec2((pc.ox ?? 0) * w, -pc.cy * l), pc.r * Math.max(l, w)) : new Box(hx, hy, new Vec2((pc.ox ?? 0) * w, -pc.cy * l), pc.rot ?? 0),
          density: (pc.density ?? 1),
          friction: 0.05, // weapons skid along the floor instead of propping the body up
          filterGroupIndex: this.group, filterMaskBits: NO_CEILING,
          userData: { kind: 'weapon', owner: this, hit: pc.hit, piece: pc },
        });
      }
      setBodyMass(body, (this.weapon.mass ?? C.weaponMass) * (att.massScale ?? 1) * this.weaponScale.l);
      if (!this.riding) this.world.createJoint(new WeldJoint({}, holder, body, grip));
      const wb = { body, hand: att.hand, pieces: att.pieces, art: att.art ?? this.weaponKey, artOpts: att.artOpts };
      this.weaponBodies.push(wb);
      if (att.chain) this.attachChain(wb, att.chain);
    }
    this.currentAttach = attach;
    this.weaponIsHidden = this.status.hidden > 0;
    this.syncWeaponSensors();
  }

  // Nunchucks: a second stick hanging from the held one on a rope. Flail: a spiked ball (r).
  attachChain(wb, raw) {
    const S = CHAR_SCALE * WEAPON_SCALE;
    const chain = { ...raw, from: raw.from * S, gap: raw.gap * S, len: (raw.len ?? 0) * S, hx: (raw.hx ?? 0) * S, r: (raw.r ?? 0) * S };
    const end = wb.body.getWorldPoint(new Vec2(0, -chain.from));
    const reach = chain.r ? chain.r : chain.len / 2; // centre of the loose piece below its anchor
    const body = this.world.createBody({
      type: 'dynamic', position: Vec2.add(end, new Vec2(0, -reach - chain.gap)),
      gravityScale: BODY_GRAVITY_SCALE, angularDamping: 0.3, bullet: true, userData: { owner: this, part: 'weapon' },
    });
    body.createFixture({
      shape: chain.r ? new Circle(chain.r) : new Box(chain.hx, chain.len / 2), density: raw.density ?? 1, friction: 0.4,
      filterGroupIndex: this.group, filterMaskBits: NO_CEILING, userData: { kind: 'weapon', owner: this, hit: chain.hit, piece: chain },
    });
    setBodyMass(body, C.weaponMass * (chain.r ? 2 : 1));
    this.chainRest = chain.gap + (chain.r ? chain.r : 0) + 0.03;
    const rope = this.world.createJoint(new RopeJoint({
      bodyA: wb.body, bodyB: body, localAnchorA: new Vec2(0, -chain.from), localAnchorB: new Vec2(0, chain.r ? 0 : chain.len / 2), maxLength: this.chainRest,
    }));
    this.weaponBodies.push({ body, hand: null, pieces: [raw], art: chain.art, loose: true });
    this.chainRope = rope;
    this.chainBody = body;
  }

  detachWeapon() {
    for (const w of this.weaponBodies) this.world.destroyBody(w.body); // destroys attached joints too
    this.weaponBodies = [];
    this.chainRope = null;
    this.chainBody = null;
  }

  // Weapon size actually used for physics and art (ability resizing × character scale × the
  // global WEAPON_SCALE).
  get artScale() {
    return { l: this.weaponScale.l * CHAR_SCALE * WEAPON_SCALE, w: this.weaponScale.w * CHAR_SCALE * WEAPON_SCALE };
  }

  // Swap to another weapon mid-round (Gun Game). Weapon-specific scratch state is dropped;
  // the caller resets abilities (initAbilities).
  setWeapon(key) {
    this.riding = false;
    this.clearStatus('hover');
    this.clearStatus('hidden');
    for (const k of Object.keys(this.statusData)) if (!STATUS.includes(k)) delete this.statusData[k];
    this.weaponKey = key;
    this.weapon = WEAPONS[key];
    this.weaponScale = { l: 1, w: 1 };
    this.weaponPhased = false;
    this.weaponGhost = false;
    this.act = null;
    this.attack = null;
    this.attachWeapon(this.weapon.attach);
  }

  setWeaponScale(l, w = l) {
    this.weaponScale = { l, w };
    this.attachWeapon(this.currentAttach);
  }

  // Hoverboard (v37): while 'hover' lasts the board is let go of the hand and flies under the feet,
  // and the fighter stands on it.
  setRiding(on) {
    if (!!this.riding === on) return;
    this.riding = on;
    this.endAttack();
    this.attachWeapon(this.currentAttach);
    if (on) for (const f of Object.values(this.feet)) f.haut = false;
  }

  // Keep the board under the hips, tilted into the turn, with a foot planted on each end.
  stepRide() {
    const wb = this.weaponBodies[0];
    if (!wb) return;
    const v = this.parts.torsoLower.body.getLinearVelocity();
    this.rideTilt = lerp(this.rideTilt ?? 0, Math.max(-0.4, Math.min(0.4, -v.x * 0.03 + this.facing * v.y * 0.02)), 0.15);
    const hip = this.endPoint('thighL', 1);
    const legs = this.parts.thighL.def.len + this.parts.shinL.def.len;
    const { l, w } = this.artScale;
    const c = Math.cos(this.rideTilt), s = Math.sin(this.rideTilt);
    const deck = Vec2.add(hip, new Vec2(s * legs * 0.5, -legs * 0.86)); // where the soles meet the board
    const up = new Vec2(-s, c), along = new Vec2(c, s);
    wb.body.setTransform(Vec2.add(deck, Vec2.mul(up, RIDE_SOLE * l)), this.rideTilt);
    wb.body.setLinearVelocity(v);
    wb.body.setAngularVelocity(0);
    const leftFirst = this.endPoint('shinL').x <= this.endPoint('shinR').x;
    for (const [name, side] of [['shinL', leftFirst ? -1 : 1], ['shinR', leftFirst ? 1 : -1]]) {
      const target = Vec2.add(deck, Vec2.mul(along, side * 0.42 * w));
      let d = Vec2.mul(Vec2.sub(target, this.endPoint(name)), ACT_GAIN);
      if (d.length() > ACT_MAX) d = Vec2.mul(d, ACT_MAX / d.length());
      this.parts[name].body.setLinearVelocity(Vec2.add(d, v));
    }
  }

  setWeaponHidden(hidden) {
    this.weaponIsHidden = hidden;
    this.syncWeaponSensors();
  }

  // Phased weapon: drawn and aimed as usual but passes through everything (Spear Throw stabs
  // with hitboxes instead of shoving with the shaft).
  setWeaponPhase(on) {
    this.weaponPhased = on;
    this.syncWeaponSensors();
  }

  // Ghost weapon: passes through terrain and other weapons but still hits fighters (Gyra-Smash,
  // Rocket Impulse). The engine skips weapon-on-weapon clashes while it is on.
  setWeaponGhost(on) {
    this.weaponGhost = on;
    this.syncWeaponSensors();
  }

  syncWeaponSensors() {
    const sensor = !!(this.riding || this.weaponIsHidden || this.weaponPhased || this.weaponGhost || this.attack?.through);
    const was = this.weaponSensor;
    this.weaponSensor = sensor;
    // v37: a weapon that turns solid inside the floor or someone's body would be thrown out of it by
    // the solver, wrenching the arm. It waits until it's clear (settleWeapon), at most 0.5 s.
    if (was && !sensor && this.weaponBodies.length) { this.weaponSettle = 0.5; return; }
    if (sensor) this.weaponSettle = 0;
    for (const wb of this.weaponBodies) for (let f = wb.body.getFixtureList(); f; f = f.getNext()) f.setSensor(sensor);
  }

  settleWeapon(dt) {
    if (!(this.weaponSettle > 0)) return;
    this.weaponSettle -= dt;
    const blocked = this.weaponSettle > 0 && this.weaponBodies.some(({ body }) => {
      for (let ce = body.getContactList(); ce; ce = ce.next) {
        if (!ce.contact.isTouching()) continue;
        const k = (ce.contact.getFixtureA().getBody() === body ? ce.contact.getFixtureB() : ce.contact.getFixtureA()).getUserData()?.kind;
        if (k === 'ground' || k === 'barrier' || k === 'part') return true;
      }
      return false;
    });
    if (blocked) return;
    this.weaponSettle = 0;
    for (const wb of this.weaponBodies) for (let f = wb.body.getFixtureList(); f; f = f.getNext()) f.setSensor(false);
  }

  // Phased body: passes through other fighters (and their weapons and shots) but still stands on
  // and bumps into the world, which uses its own collision category (WORLD_CATEGORY).
  setBodyPhase(on) {
    this.bodyPhased = on;
    for (const { body } of Object.values(this.parts)) {
      for (let f = body.getFixtureList(); f; f = f.getNext()) f.setFilterData({ groupIndex: this.group, categoryBits: 1, maskBits: on ? 0xffff & ~1 : 0xffff });
    }
  }

  get allBodies() {
    return [...Object.values(this.parts).map((p) => p.body), this.bout, ...this.weaponBodies.map((w) => w.body)];
  }

  get partBodies() {
    return Object.values(this.parts).map((p) => p.body);
  }

  get center() {
    return this.parts.torsoLower.body.getPosition();
  }

  get headPos() {
    return this.parts.head.body.getPosition();
  }

  // Tip of the main weapon (furthest point along the weapon axis).
  get weaponTip() {
    const wb = this.weaponBodies[0];
    if (!wb) return this.endPoint('handL');
    const len = Math.max(...wb.pieces.map((p) => (p.cy ?? 0) + (p.hy ?? p.r ?? 0))) * this.artScale.l;
    return wb.body.getWorldPoint(new Vec2(0, -len));
  }

  get mainWeaponBody() {
    return this.weaponBodies[0]?.body;
  }

  totalMass() {
    return this.allBodies.reduce((m, b) => m + b.getMass(), 0);
  }

  endPoint(name, sign = -1) {
    const { body, def } = this.parts[name];
    return body.getWorldPoint(new Vec2(0, (sign * def.len) / 2));
  }

  rayGround(from, length, dir = new Vec2(0, -1)) {
    let hit = null;
    this.world.rayCast(from, Vec2.add(from, Vec2.mul(dir, length)), (fixture, point, _n, fraction) => {
      if (fixture.getUserData()?.kind !== 'ground' || fixture.isSensor()) return -1; // fallen crumbling platforms don't count
      hit = { point, dist: fraction * length };
      return fraction;
    });
    return hit;
  }

  isGrounded() {
    return this.feet.shinL.touching || this.feet.shinR.touching;
  }

  addStatus(name, seconds, data) {
    if (this.statusCap?.[name]) seconds = Math.min(seconds, this.statusCap[name]);
    this.status[name] = Math.max(this.status[name], seconds);
    // An ability stun (not the brief flinch of every melee hit) drops the fighter as a full ragdoll.
    if (name === 'stun' && seconds >= 0.3) this.ragdoll = Math.max(this.ragdoll ?? 0, seconds);
    if (data) this.statusData[name] = data;
    if (name === 'hidden') this.setWeaponHidden(true);
  }

  clearStatus(name) {
    this.status[name] = 0;
    if (name === 'hidden') this.setWeaponHidden(false);
  }

  has(name) {
    return this.status[name] > 0;
  }

  // Multipliers used by the engine when this stickman takes / deals damage.
  get damageTakenMul() {
    return (this.has('shrink') ? 1.5 : 1) * (this.has('enlarge') ? 1.3 : 1) * (this.has('siphon') ? 1.5 : 1);
  }

  get damageDealtMul() {
    return (this.dealtScale ?? 1) * (this.boostMul ?? 1) * (this.has('giant') ? 1.6 : 1) * (this.has('dash') ? 1.8 : 1) * (this.has('car') ? 2 : 1) * (this.has('spin') ? 1.5 : 1);
  }

  get drawScale() {
    return (this.has('shrink') ? 0.7 : 1) * (this.has('enlarge') || this.has('giant') ? 1.3 : 1);
  }

  // Jump charge 0..1 for the HUD (PlayerAbility skill bar).
  get jumpChargeRatio() {
    return Math.min(1, this.jumpCharge / Math.max(1, this.jumpSteps ?? C.jumpSteps));
  }

  kill() {
    this.setRiding(false);
    this.alive = false;
    this.hp = 0;
  }

  tickStatus(dt) {
    for (const s of STATUS) {
      if (this.status[s] > 0) {
        this.status[s] -= dt;
        if (this.status[s] <= 0) {
          this.status[s] = 0;
          this.statusData[s]?.onEnd?.();
          delete this.statusData[s];
          if (s === 'hidden') this.setWeaponHidden(false);
        }
      }
    }
  }

  // Per fixed step.
  // input: { x, y } move stick, { ax, ay } aim (optional, e.g. mouse), jump (held), down,
  //        primary / special (held buttons; edges detected here), ability (classic trigger).
  // mode 'arcade': responsive controls (aim-driven weapon, direct run drive, instant + air jump).
  // mode 'classic': the decompiled Supreme Duelist controller (stick drags the hand tip).
  control(input, settings, dt, passive, mode = 'arcade') {
    this.tickStatus(dt);
    this.settleWeapon(dt);
    this.stepRagdoll(dt);
    if (!this.alive) return { trigger: false, primary: false, special: false };
    const arcade = mode === 'arcade';

    const move = new Vec2(input.x ?? 0, input.y ?? 0);
    const stick = arcade ? move : new Vec2(move.x, Math.max(move.y, input.jump ? 0.9 : -1));
    const aimIn = new Vec2(input.ax ?? 0, input.ay ?? 0);
    if (aimIn.length() > 0.1) this.aim = Vec2.mul(aimIn, 1 / aimIn.length());
    else if (stick.length() > 0.3) this.aim = Vec2.mul(stick, 1 / stick.length());
    // Cursor point in the world (mouse: aim direction + distance `ad`; a touch aim stick points 7
    // units out). Null for bots and keyboard auto-aim; things that follow it fall back to a foe.
    this.cursor = this.isBot || input.autoAim || aimIn.length() <= 0.1 ? null
      : Vec2.add(this.center, Vec2.mul(this.aim, input.ad ?? 7));

    const edge = (name, held) => { const e = !!held && !this.prev[name]; this.prev[name] = !!held; return e; };
    // Attack buttons are level-triggered (hold to repeat) with a short press buffer.
    const presses = {};
    const want = (name, held) => {
      presses[name] = edge(name, held);
      this.buf[name] = presses[name] ? INPUT_BUFFER : Math.max(0, (this.buf[name] ?? 0) - dt);
      return !!held || this.buf[name] > 0;
    };
    const trigger = edge('ability', input.ability);
    const primary = want('primary', input.primary);
    const special = want('special', input.special);
    // A jump pressed during a brief hit-stun stays buffered until control returns.
    const stuck = this.has('stun') || this.has('freeze') || this.has('trip') || this.has('launched');
    this.buf.jump = edge('jump', input.jump) ? INPUT_BUFFER : Math.max(0, (this.buf.jump ?? 0) - (stuck ? 0 : dt));
    const jumpPress = this.buf.jump > 0;

    const allBodies = this.allBodies;
    const gEff = Math.abs(this.world.getGravity().y) * BODY_GRAVITY_SCALE;

    if (this.has('freeze') || this.has('slow')) {
      const k = this.has('freeze') ? 0.82 : 0.94;
      for (const b of allBodies) {
        b.setLinearVelocity(Vec2.mul(b.getLinearVelocity(), k));
        b.setAngularVelocity(b.getAngularVelocity() * k);
      }
    }
    if (this.has('float') || this.has('fly') || this.has('glide') || this.has('hover')) {
      const k = this.has('fly') || this.has('glide') || this.has('hover') ? 1 : 0.75;
      for (const b of allBodies) b.applyForceToCenter(new Vec2(0, b.getMass() * gEff * k), true);
    }
    if (this.has('fly') && !this.has('stun')) {
      const speed = this.statusData.fly?.speed ?? 8;
      const v = Vec2.mul(stick.length() > 0.2 ? stick : new Vec2(0, 0), speed);
      for (const b of this.partBodies) {
        const lv = b.getLinearVelocity();
        b.setLinearVelocity(Vec2.add(Vec2.mul(lv, 0.85), Vec2.mul(v, 0.15)));
      }
    }
    if (this.has('trip')) this.parts.torsoLower.body.applyTorque(-this.facing * 90 * CHAR_SCALE * CHAR_SCALE, true);

    passive?.(this, input, dt);
    const riding = arcade && this.has('hover');
    if (riding !== !!this.riding) this.setRiding(riding);

    const canMove = !this.has('stun') && !this.has('freeze') && !this.has('bind') && !this.has('trip');
    const joy = canMove || this.has('bind') ? (this.has('drunk') ? new Vec2(-stick.x, stick.y) : stick) : new Vec2(0, 0);
    const dir = joy.length() > 1e-3 ? Vec2.mul(joy, 1 / joy.length()) : new Vec2(0, 0); // humCont: normalized
    const faceX = arcade ? this.aim.x : joy.x;
    if (Math.abs(faceX) > 0.2) this.facing = Math.sign(faceX);

    if (!riding) this.updateFeet();
    this.updateColTime(settings);
    const grounded = this.isGrounded();
    // GameManager.EnergyShield: holding down charges the shield instead of dropping (cie).
    const shieldMode = settings.EnergyShield !== false;
    this.updateShield(shieldMode && canMove && !riding && (arcade ? !!input.down : dir.y < C.shieldStick));
    if (arcade) {
      this.jumpLock = Math.max(0, this.jumpLock - dt);
      this.footing = !riding && this.hasFooting(grounded);
      // Hitstun: a launched fighter can't run, steer or jump until it wears off, so the launch
      // carries instead of being braked away by the run controller.
      if (canMove && !this.has('fly') && !riding && !this.has('launched')) {
        this.runArcade(joy, grounded, dt);
        if (this.has('pogo')) this.drivePogo(!!input.jump, !!input.down, dt);
        else this.jumpArcade(jumpPress, this.footing, dt, settings);
      }
      if (canMove && !riding) this.updateCrouch(new Vec2(joy.x, input.down && !shieldMode ? -1 : Math.max(joy.y, 0)), dir);
    } else {
      if (canMove && !shieldMode) this.updateCrouch(joy, dir);
      else if (shieldMode && !this.goUp) this.setCrouch(false);
      if (canMove && this.has('pogo')) this.drivePogo(stick.y > 0.7, stick.y < -0.7, dt);
      else if (canMove && !this.has('fly')) this.updateJump(joy, dir, settings);
    }
    const held = riding ? this.massVelocity() : null;
    const swinging = !riding && this.attack ? this.massVelocity().x : null;
    if (!this.has('stun') && !this.has('trip')) {
      this.balance();
      if (riding) this.stepRide();
      else if (this.legsEnabled) this.driveLegs(canMove && !this.has('pogo') && !this.has('fly') ? joy : new Vec2(0, 0), dt);
    }
    if (arcade) {
      const steer = this.has('bind') || canMove;
      const before = this.footing ? 0 : this.massVelocityY();
      this.stepAct(dt, steer);
      this.aimHand(steer ? this.aim : null);
      if (steer) this.aimWeapon(this.aim);
      // v37: every push needs something to push on. The hand and feet are driven by setting their
      // speed, which in mid-air would lift the whole fighter a little on every upward swing (enough
      // to climb for ever); the rest of the body takes the recoil instead.
      if (held) this.addVelocity(Vec2.sub(held, this.massVelocity())); // (balancing on a board takes it up completely)
      // a left-click swing moves you by its step and nothing else, whatever the arms are doing
      if (swinging !== null) this.addVelocity(v2(swinging - this.massVelocity().x, 0));
      if (!held && !this.footing) {
        const lift = this.massVelocityY() - before;
        if (lift > 0) this.addVelocity(v2(0, -lift));
      }
    } else if (this.has('pogo')) { this.aimHand(DOWN); this.aimWeapon(DOWN); }
    else this.driveHand(this.has('bind') || canMove ? dir : new Vec2(0, 0));
    // (arcade: spins and slashes move the whole arm, see stepAct / aimHand)
    if (arcade && (this.act || (this.has('spin') && this.statusData.spin?.arm !== false))) {
      // handled by the arm choreography
    } else if (this.has('spin')) {
      // Spin about the grip, not the weapon's centre of mass (a heavy head would otherwise drag the
      // hand round and the arm would brake the spin).
      const w0 = -this.spinDir * (this.statusData.spin?.speed ?? 19);
      const vGrip = this.bout.getLinearVelocity();
      for (const w of this.weaponBodies) {
        if (w.loose) continue;
        const r = Vec2.sub(w.body.getWorldCenter(), w.body.getPosition());
        w.body.setAngularVelocity(w0);
        w.body.setLinearVelocity(Vec2.add(vGrip, new Vec2(-w0 * r.y, w0 * r.x)));
      }
      this.bout.setAngularVelocity(w0);
    } else if (this.has('swing')) {
      // Remix slash: a quick wind-up the other way, then the sweep.
      const d = this.statusData.swing ?? {};
      const windingUp = (d.dur ?? 0) - this.status.swing < (d.windup ?? 0);
      const w = windingUp ? this.spinDir * (d.windupSpeed ?? 34) : -this.spinDir * (d.speed ?? 20);
      for (const wb of this.weaponBodies) if (!wb.loose) wb.body.setAngularVelocity(w);
    }
    const ok = !this.has('stun') && !this.has('freeze');
    return {
      trigger: trigger && ok, primary: primary && ok, special: special && ok,
      primaryPress: presses.primary && ok, specialPress: presses.special && ok, grounded,
    };
  }

  // Hit-stop frames: remember presses so they still fire once the action resumes.
  noteInput(input) {
    for (const name of ['primary', 'special', 'jump']) {
      const held = !!input[name];
      if (held && !this.prev[name]) this.buf[name] = INPUT_BUFFER;
      this.prev[name] = held;
    }
  }

  // Arcade run: track a target horizontal speed with a strong force on the torso (fast to start
  // and stop), weaker in the air.
  runArcade(joy, grounded) {
    const torso = this.parts.torsoLower.body;
    const chest = this.parts.head.body;
    const mass = this.totalMass();
    // instinctX: the side of a weakened foe while Primal Instinct is on (+50% running toward it)
    const instinct = this.has('instinct') && this.statusData.instinctX && Math.sign(joy.x) === this.statusData.instinctX ? 1.5 : 1;
    const target = joy.x * A.runSpeed * (this.statusData.speedMul ?? 1) * instinct * (this.has('car') ? 1.6 : 1) * (this.has('slow') ? 0.4 : 1);
    const vx = torso.getLinearVelocity().x;
    const k = (grounded ? (Math.abs(joy.x) > 0.1 ? A.groundAccel : A.groundBrake) : A.airAccel) * (grounded ? this.traction ?? 1 : 1); // ice: little traction
    if (!grounded && Math.abs(joy.x) < 0.1) return; // keep momentum in the air
    const f = mass * k * (target - vx);
    torso.applyForceToCenter(new Vec2(f * 0.6, 0), true);
    chest.applyForceToCenter(new Vec2(f * 0.4, 0), true);
  }

  // Arcade footing [TUNED]. The Pied foot-lift keeps the feet hopping off the floor, so foot
  // contact alone is true only ~20% of the time (and never while lying down), which used to
  // spend the air jump on the first press. Count as standing when a foot or the hips are just
  // above the floor, or any body part rests on it (not right after a jump).
  hasFooting(grounded) {
    if (this.jumpLock > 0) return false;
    if (grounded) return true;
    if (this.rayGround(this.endPoint('shinL'), A.footReach) || this.rayGround(this.endPoint('shinR'), A.footReach)) return true;
    if (this.rayGround(this.center, A.hipReach)) return true;
    return this.partBodies.some((b) => touchesGround(b));
  }

  // Arcade jump: instant on press with a short coyote window, plus one air jump.
  jumpArcade(pressed, footing, dt) {
    if (footing) { this.coyote = A.coyoteTime; this.airJumps = A.airJumps + (this.weapon.kit?.airJumps ?? 0); } else this.coyote -= dt;
    if (!pressed) return;
    let v = 0;
    if (this.coyote > 0) { v = A.jumpSpeed; this.coyote = 0; this.fx.push('jump'); } else if (this.airJumps > 0) { v = A.airJumpSpeed; this.airJumps--; this.fx.push('jump2'); }
    if (!v) return;
    this.buf.jump = 0;
    this.jumpLock = 0.15;
    v *= this.statusData.jumpMul ?? 1;
    for (const b of this.allBodies) {
      const lv = b.getLinearVelocity();
      b.setLinearVelocity(new Vec2(lv.x, Math.max(lv.y, 0) + v));
    }
    this.colTime = C.colTime; // counts as grounded for the extra-gravity timer
    this.jumpFx = 0.2;
  }

  // Pogo (Shovel Drop, v37): the shovel is held straight down under the fighter, and its blade, not
  // their feet, meets the ground. Every landing springs them back up: higher while jump is held,
  // lower (and a faster drop) while down is held. The move stick steers as in any jump.
  // Runs in the online predictor too; stomps and hazard bounces are the server's (garden.js).
  drivePogo(high, low, dt) {
    const torso = this.parts.torsoLower.body;
    this.pogoCd = Math.max(0, (this.pogoCd ?? 0) - dt);
    // heavier than a normal jump, so the bounces come quick
    for (const b of this.allBodies) b.applyForceToCenter(v2(0, -b.getMass() * (low ? 26 : 10)), true);
    if (this.pogoCd > 0 || torso.getLinearVelocity().y > 1) return;
    const len = this.pogoLength;
    const g = this.rayGround(this.center, len + Math.max(0.1, -torso.getLinearVelocity().y * dt * 1.5));
    if (g) this.pogoBounce(high ? 19 : low ? 10 : 14, len - g.dist);
  }

  // Hips to blade tip while riding the shovel.
  get pogoLength() { return 3.5; }

  // up: launch speed; lift: how far the blade would be in the floor (eased out with the bounce).
  pogoBounce(up, lift = 0) {
    this.pogoCd = 0.2;
    const v = this.parts.torsoLower.body.getLinearVelocity();
    this.steerVelocity(v2(v.x, up + Math.max(0, Math.min(1.2, lift)) * 3));
    this.colTime = C.colTime;
    this.airJumps = A.airJumps + (this.weapon.kit?.airJumps ?? 0); // a jump is ready when the ride ends
    this.jumpFx = 0.2;
    this.fx.push('pogo');
  }

  // Arcade aim: the hand tip chases shoulder + aim * reach at up to aimMaxSpeed, so the weapon
  // points where you aim almost immediately while still swinging physically.
  aimHand(aim) {
    if (aim && this.has('pogo')) aim = POGO_GRIP;
    if (this.has('parry') || this.statusData.lockAim) aim = this.aim;
    if (!aim || this.armStun > 1) return;
    const shoulder = this.endPoint('armL', 1);
    const pose = this.armPose();
    if (pose) {
      // Choreographed: the hand is driven hard along the scripted path, so gravity and the body's
      // own motion barely bend it.
      const reach = this.parts.armL.def.len + this.parts.handL.def.len;
      if (pose.hand === 'handR') this.driveOffHand(pose); // the main hand keeps aiming below
      else {
        // both: the off hand swings its weapon too, a beat behind (Dual Saber)
        if (pose.both) this.driveOffHand({ ...pose, angle: pose.angle - pose.lag });
        const target = Vec2.add(shoulder, Vec2.mul(v2(Math.cos(pose.angle), Math.sin(pose.angle)), reach * pose.r));
        let v = Vec2.mul(Vec2.sub(target, this.bout.getPosition()), ACT_GAIN);
        if (v.length() > ACT_MAX) v = Vec2.mul(v, ACT_MAX / v.length());
        this.bout.setLinearVelocity(Vec2.add(Vec2.mul(v, this.armEase()), this.parts.torsoLower.body.getLinearVelocity()));
        return;
      }
    }
    // reachBoost pushes the hand out past arm's length (Spear Throw thrusts).
    const reach = (this.parts.armL.def.len + this.parts.handL.def.len) * (1 + (this.statusData.reachBoost ?? 0));
    const target = Vec2.add(shoulder, Vec2.mul(aim, reach));
    let v = Vec2.mul(Vec2.sub(target, this.bout.getPosition()), A.aimGain);
    const max = A.aimMaxSpeed * (this.has('dash') || this.has('spin') ? 1.4 : 1);
    if (v.length() > max) v = Vec2.mul(v, max / v.length());
    this.bout.setLinearVelocity(Vec2.add(Vec2.mul(v, this.armEase()), this.parts.torsoLower.body.getLinearVelocity()));
  }

  // How hard the hand may be driven, 1..0 (v37). With the weapon wedged against someone or the floor
  // the drive would stretch the arm out of its joints until the jam popped; instead it lets up as the
  // joints start to give, and a bad jam lets the weapon slip through (as a ghost, so it still hits).
  armEase() {
    const gap = (j) => Vec2.distance(j.getAnchorA(), j.getAnchorB());
    const strain = Math.max(gap(this.joints.armL), gap(this.joints.handL), Vec2.distance(this.endPoint('handL'), this.bout.getPosition()));
    if (strain > 0.45 && !this.weaponSensor && !(this.weaponSettle > 0)) {
      for (const wb of this.weaponBodies) for (let f = wb.body.getFixtureList(); f; f = f.getNext()) f.setSensor(true);
      this.weaponSettle = 0.5; // solid again once it's clear
    }
    return Math.max(0, Math.min(1, 1 - (strain - 0.15) / 0.35));
  }

  // Arcade weapon servo: turn the held weapon (blade along its local -y) toward the aim at a
  // capped rate, so flicking the aim swings it. Spins / slashes take over while active.
  aimWeapon(aim) {
    if (this.has('pogo')) aim = DOWN;
    if (this.armStun > 1) return;
    const pose = this.armPose();
    if (pose && pose.hand !== 'handR') {
      // the weapon follows the arm's scripted path (plus its own wrist lead)
      for (const wb of this.weaponBodies) {
        const off = wb.hand === 'handR';
        if (wb.loose || (wb.hand !== 'handL' && !(off && pose.both))) continue;
        const dir = off ? pose.weapon - pose.lag : pose.weapon;
        const target = Math.atan2(Math.cos(dir), -Math.sin(dir));
        const w = Math.max(-ACT_SPIN, Math.min(ACT_SPIN, turn(wb.body.getAngle(), target) * ACT_GAIN));
        wb.body.setAngularVelocity(w);
        if (off) this.parts.handR.body.setAngularVelocity(w); // welded to the hand: turn both
      }
      return;
    }
    if (this.has('spin') || this.has('swing')) return;
    const wb = this.weaponBodies.find((w) => w.hand === 'handL');
    if (!wb) return;
    const target = Math.atan2(aim.x, -aim.y);
    const err = turn(wb.body.getAngle(), target);
    const max = A.swingMaxSpeed * (this.weapon.kit?.swingMul ?? 1) * (this.has('slow') ? 0.5 : 1);
    wb.body.setAngularVelocity(Math.max(-max, Math.min(max, err * A.swingGain)));
  }

  // ---- Choreographed moves (arcade) -----------------------------------------------------------
  // A move scripts the whole arm for a moment: the hand travels a path around the shoulder (in
  // the frame of the aim when the move started) and the weapon follows with its wrist lead, so a
  // slash raises the whole arm and brings it down, a stab draws the elbow back and drives the hand
  // past arm's length. kind: 'slash' | 'stab' | 'punch' | 'throw' | 'kick' | 'pull'.
  // o: { side (±1, slash direction), hand ('handL' | 'handR'), reach (stab extension), events:
  // [[phase 0..1, fn]] (fired once as the move passes them), onEnd }.
  startAct(kind, dur, o = {}) {
    this.act = { kind, dur, t: 0, a0: Math.atan2(this.aim.y, this.aim.x), side: 1, hand: 'handL', ...o, events: [...(o.events ?? [])] };
  }

  // A left-click melee attack (v37). It is live for part of its length ([from, to] of 0..1), hits each
  // enemy once in that time (engine.js stepAttacks sweeps the blade for it), and does nothing on the
  // wind-up and the way back. The weapon passes through people and floors meanwhile, so it draws a
  // clean arc instead of shoving and jamming (chained weapons stay solid: their head hangs free).
  // o: { dur, from, to, hands (which hold the weapon that hits; default the main one), reach (past
  //      the tip), damage / push (default: the weapon's own) }
  beginAttack(o) {
    const loose = this.weaponBodies.some((w) => w.loose);
    const through = !loose && this.weaponBodies.every((w) => w.hand !== 'shinL' && w.hand !== 'shinR'); // (feet have to stand)
    this.attack = { t: 0, hands: ['handL'], reach: 0, ...o, dir: Vec2.clone(this.aim), hits: new Map(), last: new Map(), through };
    // The blade trails its pose by a few steps (the arm pulls it along): judge it where it really is.
    const at = (u) => (u * o.dur + ATTACK_LAG) / (o.dur + ATTACK_LAG);
    Object.assign(this.attack, { dur: o.dur + ATTACK_LAG, from: at(o.from), to: at(o.to) });
    if (loose) this.attack.to = 1; // the head lags behind the handle
    if (through) this.syncWeaponSensors();
  }

  endAttack() {
    if (!this.attack) return;
    this.attack = null;
    this.syncWeaponSensors();
  }

  get attackLive() {
    const a = this.attack;
    if (!a || this.weaponIsHidden || this.has('stun') || this.has('freeze')) return false;
    const u = a.t / a.dur;
    return u >= a.from && u <= a.to;
  }

  stepAct(dt) {
    if (this.attack && (this.attack.t += dt) >= this.attack.dur) this.endAttack();
    const a = this.act;
    if (!a) return;
    a.t += dt;
    const u = Math.min(1, a.t / a.dur);
    while (a.events.length && a.events[0][0] <= u) a.events.shift()[1]();
    if (a.kind === 'kick') this.driveKick(a, u);
    if (a.t >= a.dur) { this.act = null; a.onEnd?.(); }
  }

  // Current arm pose: { angle (shoulder → hand, world radians), r (fraction of arm's reach),
  // weapon (world direction of the blade), hand }, from the active move or a spin; null when the
  // arm just follows the aim.
  armPose() {
    const a = this.act;
    if (a && a.kind !== 'kick') {
      const u = Math.min(1, a.t / a.dur);
      const p = ACT_POSES[a.kind]?.(u, a);
      if (p) return { angle: a.a0 + p.th * a.side, r: p.r, weapon: a.a0 + p.w * a.side, hand: a.hand, both: a.both, lag: 0.45 * a.side };
    }
    if (this.has('spin') && this.arcade && this.statusData.spin?.arm !== false) {
      // Spins swing the whole arm round the shoulder, the weapon pointing straight out
      // (arm: false: the weapon just whirls round the hand, Gyra-Smash).
      const d = this.statusData.spin ?? (this.statusData.spin = {});
      if (d.phase === undefined) d.phase = Math.atan2(this.aim.y, this.aim.x);
      d.phase -= this.spinDir * (d.speed ?? 19) * 0.02;
      return { angle: d.phase, r: 1, weapon: d.phase, hand: 'handL' };
    }
    return null;
  }

  // The off hand (Boxing Gloves' right glove) has no hand tip of its own: drive its body.
  driveOffHand(pose) {
    const shoulder = this.endPoint('armR', 1);
    const reach = this.parts.armR.def.len + this.parts.handR.def.len;
    const target = Vec2.add(shoulder, Vec2.mul(v2(Math.cos(pose.angle), Math.sin(pose.angle)), reach * pose.r));
    const hand = this.parts.handR.body;
    const tip = this.endPoint('handR');
    let v = Vec2.mul(Vec2.sub(target, tip), ACT_GAIN);
    if (v.length() > ACT_MAX) v = Vec2.mul(v, ACT_MAX / v.length());
    hand.setLinearVelocity(Vec2.add(v, this.parts.torsoLower.body.getLinearVelocity()));
  }

  // Kick: the legs swing out toward the aim and snap back (hold: stay out, a flying kick).
  driveKick(a, u) {
    const out = a.hold ? Math.min(1, u * 6) : u < 0.45 ? u / 0.45 : Math.max(0, 1 - (u - 0.45) / 0.55);
    const hip = this.endPoint('thighL', 1);
    const len = this.parts.thighL.def.len + this.parts.shinL.def.len;
    const dir = v2(Math.cos(a.a0), Math.sin(a.a0));
    const rest = v2(0, -1);
    const want = unitV(Vec2.add(Vec2.mul(rest, 1 - out), Vec2.mul(dir, out * 1.6)));
    for (const s of a.legs ?? ['shinL', 'shinR']) {
      const foot = this.endPoint(s);
      const target = Vec2.add(hip, Vec2.mul(want, len * 0.98));
      let v = Vec2.mul(Vec2.sub(target, foot), ACT_GAIN);
      if (v.length() > ACT_MAX) v = Vec2.mul(v, ACT_MAX / v.length());
      this.parts[s].body.setLinearVelocity(Vec2.add(v, this.parts.torsoLower.body.getLinearVelocity()));
    }
  }

  // Unity MovePosition / MoveRotation on a dynamic Rigidbody2D are emulated by setting the body's
  // velocity for the step (re-applied every step while the script drives it).

  // Pied: on contact the foot is moved upward at puissanceJump + 5.5 each step (MovePosition, so
  // its horizontal velocity is also pinned) for up to 100 steps; contact events refresh ColTime.
  updateFeet() {
    for (const [name, f] of Object.entries(this.feet)) {
      const touching = touchesGround(this.parts[name].body);
      if (touching && !f.touching) { f.haut = this.legsEnabled; f.timer = 0; this.colTime = C.colTime; }
      if (!touching && f.touching) { f.haut = false; this.colTime = C.colTime; }
      f.touching = touching;
      if (f.haut && this.legsEnabled) {
        this.parts[name].body.setLinearVelocity(new Vec2(0, C.footPush));
        if (++f.timer >= C.footPushSteps + 1) f.haut = false;
      }
    }
  }

  // PlayerDirection.FixedUpdate: ColTime countdown, DirectionHaut, extra gravity after ~2 s airborne.
  updateColTime(settings) {
    this.armStun /= C.armStunDecay;
    this.colTime -= 1;
    // v37: no extra pull on someone who is flying (it grew until it dragged them down)
    if (this.has('fly') || this.has('hover') || this.has('glide')) this.gravityForce = C.airGravityStart;
    else if (this.colTime >= 0) {
      if (settings.Gravity) this.gravityForce = C.airGravityStart;
    } else if (settings.Gravity) {
      this.gravityForce += C.airGravityStep;
      this.parts.torsoLower.body.applyForceToCenter(new Vec2(0, -this.gravityForce * CHAR_SCALE), true);
    }
    if (this.goDownCooldown > 0) this.goDownCooldown -= 0.02;
  }

  // PlayerDirection.cie: pulling the stick down drops the stickman (legs/feet off, loose joints,
  // small impulse along the stick); letting go restores the legs, which spring it back up.
  updateCrouch(joy, dir) {
    if (joy.y >= C.crouchStick) {
      if (!this.goUp) this.setCrouch(false);
      return;
    }
    if (this.goUp && this.colTime >= C.crouchColTime) {
      this.setCrouch(true);
      if (this.goDownCooldown <= 0) {
        this.parts.head.body.applyLinearImpulse(Vec2.mul(dir, C.crouchHeadImpulse), this.parts.head.body.getWorldCenter(), true);
        this.parts.torsoUpper.body.applyLinearImpulse(Vec2.mul(dir, C.crouchBodyImpulse), this.parts.torsoUpper.body.getWorldCenter(), true);
        this.goDownCooldown = C.crouchCooldown;
      }
    }
  }

  // Ragdoll (ability stuns): joints go loose and the legs stop holding the body up until it ends.
  stepRagdoll(dt) {
    if (!this.ragdoll) return;
    if (!this.ragdollOn) {
      this.ragdollOn = true;
      for (const t of ['torsoLower', 'thighL', 'thighR']) this.joints[t].setLimits(-LOOSE_LIMITS.hip * DEG, LOOSE_LIMITS.hip * DEG);
      for (const f of Object.values(this.feet)) f.haut = false;
    }
    this.legsEnabled = false;
    this.ragdoll = Math.max(0, this.ragdoll - dt);
    if (this.ragdoll > 0 && this.alive) return;
    this.ragdoll = 0;
    this.ragdollOn = false;
    this.setCrouch(!this.goUp); // back to the current stance's limits and legs
  }

  setCrouch(down) {
    this.goUp = !down;
    this.legsEnabled = !down;
    const lim = down ? LOOSE_LIMITS : NORMAL_LIMITS;
    this.joints.torsoLower.setLimits(-lim.torso * DEG, lim.torso * DEG);
    for (const t of ['thighL', 'thighR']) this.joints[t].setLimits(-lim.hip * DEG, lim.hip * DEG);
    if (down) for (const f of Object.values(this.feet)) f.haut = false;
  }

  // PlayerAbility: hold the stick up to charge; at JUMP_TIME steps an impulse of JUMP_FORCE along
  // the stick hits the upper torso, then ColTime resets so the next jump needs a landing.
  updateJump(joy, dir, settings) {
    this.abilityStart++;
    if (this.abilityStart <= 99) this.jumpArmed = true;
    const steps = Math.max(1, Math.round((settings.JumpCharge ?? 0.6) / 0.02));
    this.jumpSteps = steps;
    if (dir.y <= C.jumpStick && dir.y >= -0.8) this.jumpCharge = 0;
    if (this.colTime === C.colTime - 2) this.jumpArmed = true;
    const canCharge = this.colTime > steps || this.jumpCharge > 0 || this.abilityStart <= 149;
    if (!canCharge || dir.y <= C.jumpStick) return;
    if (this.jumpArmed) this.jumpCharge++;
    if (this.jumpCharge >= steps) {
      this.jumpCharge = 0;
      const force = (settings.JumpForce ?? 175) / 175 * C.jumpImpulse * (this.statusData.jumpMul ?? 1);
      const torso = this.parts.torsoUpper.body;
      torso.applyLinearImpulse(Vec2.mul(dir, force), torso.getWorldCenter(), true);
      this.colTime = 0;
      this.jumpArmed = false;
    }
  }

  // PlayerAbility energy shield: hold down for 45 steps while recently grounded (ColTime >= 46)
  // and the shield goes up; letting go resets the charge. Only one shield at a time, and none
  // while it recharges after the last one broke. The engine raises it on the 'shield' event.
  updateShield(holding) {
    this.shieldCd = Math.max(0, (this.shieldCd ?? 0) - 0.02);
    if (holding && this.colTime >= C.shieldColTime && !this.shield?.alive && this.shieldCd <= 0) {
      if (++this.shieldTime >= C.shieldSteps) { this.shieldTime = 0; this.fx.push('shield'); }
    } else this.shieldTime = 0;
  }

  get shieldCharge() {
    return this.shieldTime / C.shieldSteps;
  }

  // Equilibre: MoveRotation(rotation + revSpeed * dt) with revSpeed = -5000 * quaternion.z.
  balance() {
    for (const name of ['torsoLower', 'torsoUpper']) {
      if (name === 'torsoUpper' && !this.goUp) continue; // cie disables corps[0] while dropped
      const b = name === 'torsoUpper' ? this.parts.head.body : this.parts[name].body; // Corps is welded to Tete
      // align: the body's head-to-feet axis lines up with a direction (feet first when asked)
      const al = this.has('align') ? this.statusData.align : null;
      const lean = al ? Math.atan2(-(al.feet ? -al.dir.x : al.dir.x), al.feet ? -al.dir.y : al.dir.y) : this.has('car') ? -this.facing * 1.2 : this.riding ? (this.rideTilt ?? 0) * 0.8 : 0;
      const theta = wrap(b.getAngle() - lean);
      const revSpeedDeg = C.balanceGain * Math.sin(theta / 2);
      b.setAngularVelocity(revSpeedDeg * DEG);
    }
  }

  // Jambe: each thigh is spun at 700 deg/s (MoveRotation) against its +-50 deg hip limit; the two
  // legs scissor only while the stick has horizontal input, and knee limits follow the stick.
  // Unity's HingeJoint2D measures jointAngle with the opposite sign to planck's revolute joint,
  // so leg angles and limits are converted (unityAngle / setUnityLimits).
  driveLegs(joy) {
    const moving = Math.abs(joy.x) > C.gaitStick;
    const unityAngle = (j) => -j.getJointAngle() / DEG;
    const setUnityLimits = (j, min, max) => j.setLimits(-max * DEG, -min * DEG);
    // [TUNED] Not in the decompiled Jambe: when standing still, the leg whose foot is further left
    // pushes left (state 1) and the other pushes right (state 2), so a stop never leaves one leg
    // folded behind the body tilting the torso.
    if (Math.abs(joy.x) <= C.kneeStick) {
      const leftFirst = this.endPoint('shinL').x <= this.endPoint('shinR').x;
      this.legs.thighL.state = leftFirst ? 1 : 2;
      this.legs.thighR.state = leftFirst ? 2 : 1;
    }
    const pairs = [['thighL', 'thighR', 'shinL'], ['thighR', 'thighL', 'shinR']];
    for (const [name, otherName, shin] of pairs) {
      const leg = this.legs[name];
      const other = this.legs[otherName];
      const joint = this.joints[name];
      leg.angle = unityAngle(joint);
      // Knee limits (pied hinge): bend direction follows the stick; idle depends on gait state.
      const knee = this.joints[shin];
      if (joy.x > C.kneeStick) setUnityLimits(knee, 0, 90);
      else if (joy.x < -C.kneeStick) setUnityLimits(knee, -90, 0);
      else if (joy.x === 0) setUnityLimits(knee, leg.state === 1 ? -40 : 0, leg.state === 1 ? 0 : 40);

      if (leg.state === 1) {
        leg.dir = -1;
        if (++leg.time >= 3 && other.state === 1) {
          if (unityAngle(joint) > leg.angle) { leg.state = 2; other.state = 1; } else { leg.state = 1; other.state = 2; }
        }
        if (moving && leg.angle > C.gaitSplay && other.angle < -C.gaitSplay) { leg.state = 2; leg.time = 0; }
      } else {
        leg.dir = 1;
        if (++leg.time >= 3 && other.state === 2) {
          if (unityAngle(joint) < leg.angle) { leg.state = 1; other.state = 2; } else { leg.state = 2; other.state = 1; }
        }
        if (moving && leg.angle < -C.gaitSplay && other.angle > C.gaitSplay) { leg.state = 1; leg.time = 0; }
      }
      // MoveRotation(rotation + revSpeed * direction * dt): Unity rotation is counter-clockwise like planck.
      this.parts[name].body.setAngularVelocity(C.legSpeed * leg.dir * DEG);
    }
  }

  // PlayerDirection: bout.MovePosition(position + direction * speed * dt) — the joystick drags the
  // hand tip and the body follows through the arm. Weapon-locking abilities steer along the aim.
  driveHand(dir) {
    if (this.has('parry') || this.statusData.lockAim) dir = this.aim;
    if (this.armStun > 1 || dir.length() < 1e-3) return;
    const speed = C.handSpeed * (this.statusData.speedMul ?? 1) * (this.has('car') ? 1.8 : 1) * (this.has('dash') || this.has('spin') ? 1.4 : 1);
    this.bout.setLinearVelocity(Vec2.mul(dir, speed));
    // bout.AddForce(AvanceCorps.velocity): a small pull matching the body's own motion.
    this.bout.applyForceToCenter(this.parts.torsoLower.body.getLinearVelocity(), true);
  }

  // Moves every body by an offset (teleports, portals, position swaps).
  teleportBy(offset) {
    for (const b of this.allBodies) {
      b.setTransform(Vec2.add(b.getPosition(), offset), b.getAngle());
      b.setAwake(true);
    }
  }

  setVelocity(v) {
    for (const b of this.allBodies) b.setLinearVelocity(Vec2.clone(v));
  }

  // Make the fighter as a whole move at v, every body shifted by the same amount: unlike setVelocity,
  // limbs keep moving relative to each other, so it can be called every step without fighting the
  // joints (v37: guided dashes, carries, the pogo).
  steerVelocity(v) {
    let m = 0, x = 0, y = 0;
    for (const b of this.allBodies) { const q = b.getLinearVelocity(), k = b.getMass(); m += k; x += q.x * k; y += q.y * k; }
    this.addVelocity(new Vec2(v.x - x / m, v.y - y / m));
  }

  massVelocity() {
    let x = 0, y = 0, m = 0;
    for (const b of this.partBodies) { const v = b.getLinearVelocity(), k = b.getMass(); x += v.x * k; y += v.y * k; m += k; }
    return new Vec2(x / m, y / m);
  }

  massVelocityY() {
    let m = 0, y = 0;
    for (const b of this.allBodies) { const k = b.getMass(); m += k; y += b.getLinearVelocity().y * k; }
    return y / m;
  }

  addVelocity(v) {
    for (const b of this.allBodies) b.setLinearVelocity(Vec2.add(b.getLinearVelocity(), v));
  }

  destroy() {
    for (const b of this.allBodies) this.world.destroyBody(b);
  }
}

// Pied.OnCollisionEnter2D / Exit2D equivalent: is this body touching ground geometry right now?
function touchesGround(body) {
  for (let ce = body.getContactList(); ce; ce = ce.next) {
    const c = ce.contact;
    if (!c.isTouching()) continue;
    const other = c.getFixtureA().getBody() === body ? c.getFixtureB() : c.getFixtureA();
    if (other.getUserData()?.kind !== 'ground' || other.isSensor()) continue;
    // Floor only: the contact normal must push the foot upward (no gluing to ceilings / walls).
    const wm = c.getWorldManifold(null);
    if (!wm) continue;
    const ny = c.getFixtureA().getBody() === body ? -wm.normal.y : wm.normal.y;
    if (ny > 0.5) return true;
  }
  return false;
}

// Sets a body's total mass while keeping its fixture shapes (weapongroup Rigidbody2D masses).
function setBodyMass(body, mass) {
  body.resetMassData();
  const current = body.getMass();
  if (current <= 0) return;
  const k = mass / current;
  for (let f = body.getFixtureList(); f; f = f.getNext()) f.setDensity(f.getDensity() * k);
  body.resetMassData();
}
