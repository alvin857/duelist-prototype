import { Vec2 } from 'planck';
import { areaOverTime, barrier, explode, ledgeAhead, rot, shoot, summon, unit, v2, watch, zone } from '../fx.js';
import { aimSpot, quietHeal, trackStrike } from './olympus.js';
import { grip, hit, main, orb } from './shapes.js';

// The Garden set (v37): six new weapons plus the reworked Shovel (still a Classic; its definition
// stays in special.js and uses the functions here). Damage is in exact HP.
//   Seed       ranged  Seed Shot, Sunflower, Snapdragon; passive Take Root (missed seeds sprout)
//   Pitchfork  melee   Jab, Skewer, Hay Bale; passive Pronged (every third jab pins)
//   Shovel     melee   Dig, Dirt Heave, Shovel Drop, Burrow; passive Buried Treasure
//   Rake       melee   Rake, Rake Trap, Till; passive Drag (hits pull enemies in)
//   Carrot     melee   Carrot Stab, Crunch, Uproot; passive Keen Eyes (head hits)
//   Tomato     ranged  Tomato Toss, Ketchup Slick, Cherry Bombs; passive Ripen
//   Vines      ranged  Vine Whip, Vine Grapple, Strangleroot; passive Leech Roots
// The set's shared mechanic is tilled soil (Shovel, Rake): a patch of ground that heals its
// owner's side 1 HP a second, and where their plants (Seed, Carrot, Vines) grow stronger and
// Tomatoes ripen twice as fast. One patch heals you at a time; plants read it when they're planted.

const hp = (n) => n / 100;
const DOWN = v2(0, -1);
const dist = (a, b) => Vec2.distance(a, b);
const face = (v) => (v.x < 0 ? -1 : 1);
// Per-fighter state for the set (a fresh fighter each round starts clean).
const st = (user) => (user.garden ??= {});
const touches = (t, p, r) => t.partBodies.some((b) => dist(b.getPosition(), p) < r);

// The floor under a point (a copy), or null over a pit.
function floorAt(user, p, depth = 8) {
  const g = user.rayGround(v2(p.x, p.y), depth, DOWN);
  return g ? Vec2.clone(g.point) : null;
}
// The floor under the fighter's feet, `ahead` units to the side when there is floor there.
function footing(user, ahead = 0) {
  return (ahead && floorAt(user, v2(user.center.x + ahead, user.center.y), 4)) || floorAt(user, user.center);
}
// How far level floor runs either side of a floor point: [left end, right end].
function floorSpan(user, at, left, right) {
  const STEP = 0.5;
  const reach = (s, max) => {
    let d = 0;
    while (d < max) {
      const next = Math.min(max, d + STEP);
      const g = user.rayGround(v2(at.x + s * next, at.y + 0.5), 1, DOWN);
      if (!g || Math.abs(g.point.y - at.y) > 0.3) break;
      d = next;
    }
    return d;
  };
  return [v2(at.x - reach(-1, left), at.y), v2(at.x + reach(1, right), at.y)];
}
// Floor for a plant to come up from: where you aim, or else under your feet.
function plantSpot(ctx) {
  const p = aimSpot(ctx);
  return floorAt(ctx.user, v2(p.x, p.y + 0.5), 1.5) ?? footing(ctx.user);
}
const overFloor = (user) => !!floorAt(user, user.center);

// ---- Tilled soil -------------------------------------------------------------------------------

const SOIL = '#7a4a26';

const onPatch = (z, p, up) => {
  const [a, b] = z.o.seg;
  return p.x > a.x - 0.3 && p.x < b.x + 0.3 && p.y > a.y - 0.6 && p.y < a.y + up;
};
// Is a floor point / fighter on soil tilled by their own side?
const soilAt = (engine, user, p, up = 1.2) => engine.entities.some((e) => e.alive && e.o?.soil && engine.allied(e.owner, user) && onPatch(e, p, up));

export function tillSoil(ctx, at, left, right = left, life = 8) {
  const { user, engine } = ctx;
  const seg = floorSpan(user, at, left, right);
  if (seg[1].x - seg[0].x < 0.8) return null;
  return zone(ctx, {
    seg, width: 0.6, life, style: 'soil', color: SOIL, affects: 'self', soil: true,
    onUpdate: (z) => {
      for (const f of engine.players) {
        if (!f.alive || (f.soilAt ?? 0) > engine.time || !engine.allied(f, user) || !onPatch(z, f.center, 3.4)) continue;
        f.soilAt = engine.time + 1; // (per fighter, so patches don't add up)
        quietHeal(engine, f, hp(1));
      }
    },
  });
}

// ---- Seed --------------------------------------------------------------------------------------

const LEAF = '#7ed957';
const SPROUTS_MAX = 3;

// Seed Shot: a quick seed (7). One that lands on a floor takes root (passive).
export function seedShot(ctx) {
  const { user } = ctx;
  shoot(ctx, {
    speed: 27, gravity: 0.45, r: 0.13, life: 1.1, damage: hp(8), exact: true, push: 16, style: 'seed', color: '#c99a55',
    onTerrain: (p, pos) => { const g = floorAt(user, v2(pos.x, pos.y + 0.4), 0.8); if (g) plantSprout(ctx, g); },
  });
}

// Passive, Take Root: the seed sprouts; a second later (at once on tilled soil) it pops under the
// first enemy to step on it (8, or 12 on soil). Three at a time.
function plantSprout(ctx, g) {
  const { user, engine } = ctx;
  const s = st(user);
  const rich = soilAt(engine, user, g);
  s.sprouts = (s.sprouts ?? []).filter((e) => e.alive);
  while (s.sprouts.length >= SPROUTS_MAX) s.sprouts.shift().expire();
  const sprout = summon(ctx, {
    pos: v2(g.x, g.y + 0.35), style: 'sprout', r: 0.35, hp: 1, life: 12, color: LEAF,
    onUpdate(e) {
      e.data.primed = rich || e.age >= 1 ? 1 : 0;
      if (!e.data.primed || !user.alive) return;
      const prey = engine.foesOf(user).find((t) => touches(t, e.pos, 0.9));
      if (!prey) return;
      engine.damage(prey, hp(rich ? 12 : 8), { attacker: user, point: Vec2.clone(e.pos), dir: v2(0, 1), push: 45, src: 'sprout', exact: true });
      engine.spark(e.pos, LEAF, 10, { speed: 6, dir: 'up', life: 0.5 });
      e.expire();
    },
  });
  if (rich) sprout.data.size = 1.4;
  s.sprouts.push(sprout);
}

// Sunflower: grows at your feet for 6 s, healing you and allies near it 3 HP a second (4 on soil).
export function sunflower(ctx) {
  const { user, engine } = ctx;
  const s = st(user);
  const g = footing(user);
  if (!g) return { cooldown: 0.3 };
  if (s.sunflower?.alive) s.sunflower.expire();
  const rich = soilAt(engine, user, g);
  const R = 5;
  s.sunflower = summon(ctx, {
    pos: v2(g.x, g.y + 1.3), style: 'sunflower', r: 0.7, hp: 4, life: 6.05, color: '#ffd23c',
    onUpdate(e) {
      if (e.age < (e.data.next ?? 1)) return;
      e.data.next = (e.data.next ?? 1) + 1;
      for (const f of engine.players) if (f.alive && engine.allied(f, user) && dist(f.center, e.pos) < R) engine.heal(f, hp(rich ? 4 : 3));
      engine.addEffect({ kind: 'ring', x: e.pos.x, y: e.pos.y, r: R, color: '#ffe68a', life: 0.5, max: 0.5 });
    },
    onExpire: (e) => engine.spark(e.pos, '#ffd23c', 14, { speed: 5, life: 0.6, shape: 'dot' }),
  });
  if (rich) s.sunflower.data.size = 1.25;
  engine.spark(g, LEAF, 10, { speed: 5, dir: 'up', life: 0.5 });
}

// Snapdragon: a hungry plant that guards the ground ahead for 8 s, biting the nearest enemy in
// reach every 1.3 s (10 and a short hold; 14 on soil).
export function snapdragon(ctx) {
  const { user, engine } = ctx;
  const s = st(user);
  const g = footing(user, face(ctx.dir) * 1.8);
  if (!g) return { cooldown: 0.3 };
  if (s.snapper?.alive) s.snapper.expire();
  const rich = soilAt(engine, user, g);
  const reach = rich ? 3.4 : 2.8;
  s.snapper = summon(ctx, {
    pos: v2(g.x, g.y + 1.1), style: 'snapdragon', r: 0.7, hp: 4, life: 8, color: '#d83c6a',
    onUpdate(e, dt) {
      e.data.bite = (e.data.bite ?? 0.6) - dt;
      e.data.flash = Math.max(0, (e.data.flash ?? 0) - dt);
      const prey = engine.foesOf(user).filter((t) => touches(t, e.pos, reach)).sort((a, b) => dist(a.center, e.pos) - dist(b.center, e.pos))[0];
      const near = prey ?? engine.foeOf(user, e.pos);
      if (near) e.data.aim = unit(Vec2.sub(near.center, e.pos));
      if (!prey || !user.alive || e.data.bite > 0) return;
      e.data.bite = 1.3;
      e.data.flash = 0.3;
      engine.damage(prey, hp(rich ? 14 : 10), { attacker: user, dir: Vec2.neg(e.data.aim), push: 12, src: 'bite', exact: true });
      prey.addStatus('bind', 0.5);
      engine.spark(prey.center, '#ff8fb0', 8, { speed: 5, shape: 'star', life: 0.35 });
    },
    onExpire: (e) => engine.spark(e.pos, '#d83c6a', 14, { speed: 5, life: 0.6 }),
  });
  if (rich) s.snapper.data.size = 1.25;
  engine.spark(g, LEAF, 10, { speed: 5, dir: 'up', life: 0.5 });
}

// ---- Pitchfork ---------------------------------------------------------------------------------

const HAY = '#e2b84a';

// Skewer: charge tines first; the first enemy caught is carried along, then tossed (10 + 10).
export function skewer(ctx) {
  const { user, engine } = ctx;
  const dir = unit(v2(ctx.dir.x || face(ctx.dir), Math.max(-0.4, Math.min(0.6, ctx.dir.y))));
  const SPEED = 22, CHARGE = 0.5, CARRY = 0.4;
  let prey = null;
  user.addStatus('glide', CHARGE + CARRY);
  user.startAct('hold', CHARGE + CARRY, { reach: 1.3 });
  user.setWeaponPhase(true); // the charge does its own hitting
  watch(ctx, CHARGE, (w) => {
    const tip = user.weaponTip;
    if (ledgeAhead(user, dir, prey ? SPEED * 0.6 : SPEED, w.life)) { user.steerVelocity(v2(0, 0)); return true; }
    if (!prey) {
      user.steerVelocity(Vec2.mul(dir, SPEED));
      const mid = Vec2.mul(Vec2.add(tip, user.center), 0.5);
      prey = engine.foesOf(user).find((t) => !t.has('invuln') && (touches(t, tip, 1) || touches(t, mid, 0.8)));
      if (!prey) return false;
      w.life = CARRY;
      engine.damage(prey, hp(10), { attacker: user, point: Vec2.clone(tip), dir, push: 0, src: 'skewer', exact: true });
      prey.addStatus('stun', CARRY + 0.2);
      engine.label(prey, prey.headPos, 'Skewered!', HAY);
      return false;
    }
    if (!prey.alive) return true;
    user.steerVelocity(Vec2.mul(dir, SPEED * 0.6));
    prey.steerVelocity(Vec2.add(Vec2.mul(dir, SPEED * 0.6), Vec2.mul(Vec2.sub(tip, prey.center), 8)));
    return false;
  }, () => {
    user.setWeaponPhase(false);
    user.clearStatus('glide');
    if (user.alive && !user.has('stun')) user.steerVelocity(Vec2.mul(dir, 4)); // plant the feet for the toss
    if (prey?.alive && user.alive) engine.damage(prey, hp(10), { attacker: user, dir: unit(v2(dir.x, 0.9)), push: 85, src: 'skewer', exact: true });
  });
}

// Hay Bale: heave a bale in an arc (14). Where it lands it stays 5 s as cover that stops enemy
// shots but lets your side's through.
export function hayBale(ctx) {
  const { user, engine } = ctx;
  user.startAct('throw', 0.25);
  const puff = (pos) => engine.spark(pos, HAY, 18, { speed: 6, life: 0.7, shape: 'streak' });
  shoot(ctx, {
    speed: 16, gravity: 1.1, r: 0.45, life: 2, spin: -4 * face(ctx.dir), damage: hp(14), exact: true, push: 60, style: 'haybale', color: HAY, reflectable: false,
    onExpire: (p, reason, pos) => {
      puff(pos);
      if (reason !== 'terrain') return; // it burst on someone
      const g = floorAt(user, v2(pos.x, pos.y + 0.4), 5);
      if (!g) return;
      barrier(ctx, {
        pos: v2(g.x, g.y + 0.7), w: 1.9, h: 1.4, life: 5, hp: 6, style: 'hay', color: HAY,
        passable: (shot) => engine.allied(shot.owner, user), onExpire: (b) => puff(b.pos),
      });
    },
  });
}

// Passive, Pronged: every third jab that lands pins the enemy for 0.6 s.
function pronged(owner, engine, i) {
  if (i.src !== 'jab' || !i.target.alive) return;
  const s = st(owner);
  s.jabs = (s.jabs ?? 0) + 1;
  if (s.jabs % 3) return;
  i.target.addStatus('bind', 0.6);
  engine.label(i.target, i.target.headPos, 'Pinned!', HAY);
}

// ---- Shovel (reworked; defined in special.js) --------------------------------------------------

const DIRT = '#8a5a30';

// Dirt Heave: heave five clods of earth in a short fan (5 each). Dug from the ground, it leaves
// tilled soil at your feet.
export function dirtHeave(ctx) {
  const { user, engine } = ctx;
  user.startAct('throw', 0.22);
  for (const a of [-0.34, -0.17, 0, 0.17, 0.34]) {
    shoot(ctx, { dir: rot(ctx.dir, a), speed: 15, gravity: 0.8, r: 0.17, life: 0.8, damage: hp(5), exact: true, push: 24, style: 'dirt', color: DIRT, silent: a !== 0 });
  }
  const g = floorAt(user, user.center, 3.2);
  if (!g) return;
  tillSoil(ctx, g, 1.8);
  engine.spark(g, DIRT, 10, { speed: 5, dir: 'up', life: 0.5 });
}

// Shovel Drop: ride the shovel like a pogo stick for 3 s (Stickman.drivePogo): each landing springs you
// up (hold jump for a higher bounce, down for a quick low one), and enemies and hazards are bounced
// on too (10 a stomp).
export function shovelDrop(ctx) {
  const { user, engine } = ctx;
  const DUR = 3;
  const b = user.parts.torsoLower.body;
  user.act = null;
  user.addStatus('pogo', DUR);
  user.setWeaponPhase(true); // the blade does its hitting here, and can't snag on the way round
  // up onto the shovel from the ground; straight down from the air
  user.steerVelocity(v2(b.getLinearVelocity().x, ctx.grounded || floorAt(user, user.center, 2.8) ? 11 : -14));
  user.pogoCd = 0.12;
  const stomped = new Map();
  watch(ctx, DUR, (w) => {
    if (user.has('stun') || user.has('freeze')) return true;
    const v = b.getLinearVelocity();
    if (v.y > 2) return false;
    const c = user.center, tip = v2(c.x, c.y - user.pogoLength);
    const foe = engine.foesOf(user).find((t) => (stomped.get(t) ?? -1) < w.age && t.partBodies.some((q) => {
      const p = q.getPosition(); // anywhere under the fighter, down to the blade
      return Math.abs(p.x - c.x) < 0.95 && p.y < c.y - 0.6 && p.y > tip.y - 0.4;
    }));
    if (foe) {
      stomped.set(foe, w.age + 0.4);
      const at = Vec2.clone(foe.headPos);
      engine.damage(foe, hp(10), { attacker: user, point: at, dir: v2(Math.sign(foe.center.x - c.x) * 0.5, -1), push: 30, src: 'pogo', exact: true });
      user.pogoBounce(user.prev.jump ? 18 : 15);
    } else if (tip.y < engine.hazardY + 0.3) user.pogoBounce(17); // off water, lava or spikes
    return false;
  }, () => {
    user.clearStatus('pogo');
    user.setWeaponPhase(false);
  });
}

// Burrow: dive into the ground and tunnel the way you aim, out of reach, for up to 0.9 s, then burst
// out under whoever is above (16), leaving tilled soil. In the air you plunge to the floor first.
export function burrow(ctx) {
  const { user, engine } = ctx;
  if (!floorAt(user, user.center, 16)) return { cooldown: 0.3 };
  const emerge = () => {
    user.setBodyPhase(false);
    user.clearStatus('veil');
    user.clearStatus('hidden');
    user.clearStatus('invuln');
    if (!user.alive) return;
    const g = floorAt(user, user.center, 4) ?? Vec2.clone(user.endPoint('shinL'));
    explode(ctx, v2(g.x, g.y + 0.8), { r: 2.5, damage: hp(16), exact: true, push: 95, color: DIRT });
    engine.spark(g, DIRT, 24, { speed: 9, dir: 'up', life: 0.8 });
    tillSoil(ctx, g, 2.2);
    user.steerVelocity(v2(0, 13));
  };
  const tunnel = () => {
    if (!user.alive) return;
    const T = 0.9;
    user.setBodyPhase(true);
    user.addStatus('veil', T);
    user.addStatus('hidden', T);
    user.addStatus('invuln', T);
    const mound = zone(ctx, {
      follow: () => floorAt(user, user.center, 4) ?? user.endPoint('shinL'), r: 0.9, life: T + 0.1, style: 'mound', color: DIRT, affects: 'self',
    });
    watch(ctx, T, (w) => {
      const f = face(user.aim);
      const c = user.center;
      const ledge = !floorAt(user, v2(c.x + f * 1.2, c.y), 4);
      const wall = user.rayGround(c, 1, v2(f, 0));
      const vy = Math.min(0, user.parts.torsoLower.body.getLinearVelocity().y);
      user.steerVelocity(v2(ledge || wall ? 0 : f * 14, vy));
      return w.age > 0.2 && engine.foesOf(user).some((t) => Math.abs(t.center.x - c.x) < 0.8 && Math.abs(t.center.y - c.y) < 3);
    }, () => { mound.life = 0; emerge(); });
  };
  watch(ctx, 0.7, () => {
    if (floorAt(user, user.center, 2.8)) return true;
    user.steerVelocity(v2(0, -28));
    return false;
  }, tunnel);
}

// Passive, Buried Treasure: every fourth Dig hit turns something up: health (10), a golden shield
// (12 for 5 s) or a special that's ready at once.
export function buriedTreasure(owner, engine, i) {
  if (!i.melee || i.target === owner || !owner.alive) return;
  const s = st(owner);
  s.digs = (s.digs ?? 0) + 1;
  if (s.digs % 4) return;
  engine.spark(owner.center, '#ffd23c', 16, { speed: 6, shape: 'star', life: 0.6 });
  const find = Math.floor(Math.random() * 3);
  if (find === 0 && owner.hp < 0.99) { engine.label(owner, owner.headPos, 'Treasure: turnip!', '#7dff8a'); engine.heal(owner, hp(10)); return; }
  if (find === 2 && owner.ab?.cd > 0) { engine.label(owner, owner.headPos, 'Treasure: relic!', '#8fe8ff'); owner.ab.cd = 0; return; }
  engine.label(owner, owner.headPos, 'Treasure: gold!', '#ffd23c');
  const bubble = zone({ engine, user: owner }, {
    follow: () => owner.center, r: 1.8, life: 5, style: 'goldshield', color: '#ffd23c', affects: 'self', onUpdate: (z) => { if (!owner.alive) z.life = 0; },
  });
  engine.giveShield(owner, hp(12), 5, bubble);
}

// ---- Rake --------------------------------------------------------------------------------------

const RAKE = '#e0873c';
const TRAPS_MAX = 2;

// Rake Trap: leave a rake lying tines up. The first enemy to step on it gets the handle in the face
// (20, 0.9 s stun). Two at a time, 15 s each.
export function rakeTrap(ctx) {
  const { user, engine } = ctx;
  const s = st(user);
  const f = face(ctx.dir);
  const g = footing(user, f * 1.5);
  if (!g) return { cooldown: 0.3 };
  s.traps = (s.traps ?? []).filter((e) => e.alive);
  while (s.traps.length >= TRAPS_MAX) s.traps.shift().expire();
  const trap = summon(ctx, {
    pos: v2(g.x, g.y + 0.2), style: 'raketrap', r: 0.4, hp: 2, life: 15, color: RAKE,
    onUpdate(e) {
      e.data.primed = e.age >= 0.6 ? 1 : 0;
      if (!e.data.primed || !user.alive) return;
      const prey = engine.foesOf(user).find((t) => ['shinL', 'shinR'].some((n) => { const q = t.endPoint(n); return Math.abs(q.x - e.pos.x) < 0.8 && Math.abs(q.y - e.pos.y) < 0.7; }));
      if (!prey) return;
      const side = Math.sign(prey.center.x - e.pos.x) || f;
      zone(ctx, { seg: [Vec2.clone(e.pos), v2(e.pos.x + side * 3, e.pos.y)], width: 0.1, life: 0.45, style: 'rakesnap', color: user.color, affects: 'self' });
      engine.damage(prey, hp(20), { attacker: user, point: Vec2.clone(prey.headPos), dir: v2(side, 0.4), push: 55, src: 'blunt', exact: true, label: 'BONK!' });
      prey.addStatus('stun', 0.9);
      e.expire();
    },
  });
  trap.data.aim = v2(f, 0);
  s.traps.push(trap);
}

// Till: the rake tears a furrow along the ground ahead, up to 9 units: 12 and a slow to everyone
// in its way, and the whole row becomes tilled soil.
export function till(ctx) {
  const { user, engine } = ctx;
  const f = face(ctx.dir);
  const g = footing(user, f * 0.8);
  if (!g) return { cooldown: 0.3 };
  user.startAct('slash', 0.3, { side: f });
  const [a, b] = floorSpan(user, g, f < 0 ? 9 : 0, f > 0 ? 9 : 0);
  const end = f > 0 ? b : a;
  const len = Math.abs(end.x - g.x);
  const hits = new Set();
  watch(ctx, Math.max(0.05, len / 20), (w) => {
    const x = g.x + f * Math.min(len, w.age * 20);
    engine.spark(v2(x, g.y + 0.1), DIRT, 3, { speed: 6, dir: 'up', life: 0.45 });
    for (const t of engine.foesOf(user)) {
      if (hits.has(t) || !t.partBodies.some((q) => { const p = q.getPosition(); return Math.abs(p.x - x) < 0.9 && p.y > g.y - 0.3 && p.y < g.y + 1.5; })) continue;
      hits.add(t);
      engine.damage(t, hp(12), { attacker: user, dir: v2(f * 0.3, 1), push: 50, src: 'till', exact: true });
      t.addStatus('slow', 1.2);
    }
    return false;
  }, () => tillSoil(ctx, g, f < 0 ? len : 0.8, f > 0 ? len : 0.8));
}

// Passive, Drag: melee hits hook the enemy and pull them toward you.
function drag(owner, engine, i) {
  if (!i.melee || i.target === owner || !i.target.alive) return;
  const d = Vec2.sub(owner.center, i.target.center);
  if (d.length() > 1.4) i.target.addVelocity(Vec2.mul(unit(d), 7));
}

// ---- Carrot ------------------------------------------------------------------------------------

const CARROT = '#ff8a2a';
const SNACK = 4;

// Crunch: take a bite: heal 12 and run 30% faster for 4 s, with a shorter carrot until it regrows.
export function crunch(ctx) {
  const { user, engine } = ctx;
  const s = st(user);
  user.startAct('drink', 0.4); // up to the mouth
  engine.heal(user, hp(12));
  engine.spark(user.headPos, CARROT, 14, { speed: 5, life: 0.5 });
  engine.sound('hit', user.headPos, { v: 0.12, kind: 'pierce' });
  user.statusData.speedMul = 1.3;
  if (!(s.snack > 0)) user.setWeaponScale(0.65, 1);
  s.snack = SNACK;
}
function regrow(user, engine, dt) {
  const s = st(user);
  if (!(s.snack > 0)) return;
  s.snack -= dt;
  if (Math.random() < dt * 12) engine.spark(user.endPoint('shinL'), '#8fe070', 1, { speed: 1.5, life: 0.4, shape: 'dot', gravity: 0 });
  if (s.snack > 0) return;
  user.statusData.speedMul = 1;
  user.setWeaponScale(1);
}

// Uproot: the ground trembles under the enemy you aim at, following them; 0.6 s later a giant carrot
// bursts up through it (22 and a launch; on tilled soil 30 and wider). It hurts while it's rising, so
// running onto it counts too.
export function uproot(ctx) {
  const { user, engine } = ctx;
  if (!plantSpot(ctx)) return { cooldown: 0.3 };
  trackStrike(ctx, {
    r: 1.4, delay: 0.6, lock: 0.4, style: 'carrotmark', color: CARROT,
    onFire: (at) => {
      const g = floorAt(user, v2(at.x, at.y + 0.5), 1.5);
      if (!g) return;
      const rich = soilAt(engine, user, g);
      const half = rich ? 1.8 : 1.4, tall = rich ? 6.5 : 5.5;
      zone(ctx, { pos: g, r: half, life: 0.8, style: 'bigcarrot', color: CARROT, affects: 'self' });
      engine.spark(g, DIRT, 24, { speed: 10, dir: 'up', life: 0.8 });
      engine.sound('boom', g, { v: 1.6 });
      const hit = new Set();
      watch(ctx, 0.22, () => {
        for (const t of engine.foesOf(user)) {
          if (hit.has(t) || Math.abs(t.center.x - g.x) > half + 0.25 || t.center.y < g.y - 0.5 || t.endPoint('shinL').y > g.y + tall) continue;
          hit.add(t);
          engine.damage(t, hp(rich ? 30 : 22), { attacker: user, dir: v2(Math.sign(t.center.x - g.x) * 0.15, 1), push: 85, src: 'blast', exact: true });
        }
        return false;
      });
    },
  });
}

// Passive, Keen Eyes: hits to the head deal 40% more.
function keenEyes(owner, engine, i) {
  if (i.attacker !== owner || i.target === owner || !i.point || dist(i.point, i.target.headPos) > 0.8) return 1;
  return 1.4;
}

// ---- Tomato ------------------------------------------------------------------------------------

const RED = '#e8352a';
const RIPE_TIME = 2.5;
const ripeness = (user) => Math.min(1, (user.garden?.ripe ?? 0) / RIPE_TIME);
// Green to red, in five steps (each is one baked weapon texture).
const RIPE_COLORS = ['#7fae3a', '#b5b23a', '#e0a832', '#ee7a2e', RED];
export const tomatoTint = (user) => RIPE_COLORS[Math.floor(ripeness(user) * 4)];

// Tomato Toss: lob a tomato that splats (9). Held for 2.5 s without throwing it ripens (passive):
// 18, a bigger splat and a 1 s slow.
export function tomatoToss(ctx) {
  const { user, engine } = ctx;
  const ripe = ripeness(user) >= 1;
  st(user).ripe = 0;
  user.startAct('throw', 0.2);
  shoot(ctx, {
    speed: 18, gravity: 0.9, r: ripe ? 0.34 : 0.22, life: 1.6, spin: -6 * face(ctx.dir), damage: 0, push: 0, style: ripe ? 'ripetomato' : 'tomato', color: ripe ? RED : '#e0a832',
    onExpire: (p, reason, pos) => {
      if (reason === 'claimed') return;
      explode(ctx, pos, { r: ripe ? 2.3 : 1.5, damage: hp(ripe ? 18 : 9), exact: true, push: ripe ? 50 : 25, color: RED, status: ripe ? { slow: 1 } : undefined });
      engine.spark(pos, '#ff6a4a', ripe ? 16 : 8, { speed: 6, gravity: 1.2, life: 0.6, shape: 'dot' });
    },
  });
}
// Passive, Ripen: twice as fast on your side's tilled soil.
function ripen(user, engine, dt) {
  const s = st(user);
  const was = s.ripe ?? 0;
  if (was >= RIPE_TIME) return;
  s.ripe = was + dt * (soilAt(engine, user, user.center, 3.4) ? 2 : 1);
  if (s.ripe >= RIPE_TIME) engine.spark(user.weaponTip, '#ff8a6a', 8, { speed: 3, shape: 'star', life: 0.4 });
}

// Ketchup Slick: squash a tomato into a slippery puddle for 4 s. Each enemy who touches it goes
// head over heels once (8).
export function ketchupSlick(ctx) {
  const { user, engine } = ctx;
  user.startAct('throw', 0.2);
  shoot(ctx, {
    speed: 16, gravity: 1.2, r: 0.28, life: 1.8, damage: 0, push: 0, style: 'ripetomato', color: RED, spin: 6,
    onExpire: (p, reason, pos) => {
      if (reason === 'claimed') return;
      engine.spark(pos, RED, 18, { speed: 7, gravity: 1.2, life: 0.6, shape: 'dot' });
      const g = floorAt(user, v2(pos.x, pos.y + 0.4), 6);
      if (!g) return;
      zone(ctx, {
        seg: floorSpan(user, g, 2.8, 2.8), width: 0.75, life: 4, every: 0.06, once: true, damage: hp(8), exact: true, push: 10, status: { trip: 0.9 },
        style: 'ketchup', color: RED, onTouch: (z, t) => engine.label(t, t.headPos, 'Slipped!', '#ff8a6a'),
      });
    },
  });
}

// Cherry Bombs: scatter five cherry tomatoes that bounce about and burst on a touch or after a
// second (6 each).
export function cherryBombs(ctx) {
  const { user } = ctx;
  user.startAct('throw', 0.22);
  for (let i = 0; i < 5; i++) {
    shoot(ctx, {
      dir: rot(ctx.dir, (i - 2) * 0.16), speed: 13 + i % 2 * 3, gravity: 1.1, r: 0.17, solid: true, bounce: 0.6, terrain: 'bounce', life: 0.9 + i * 0.08, damage: 0, push: 0,
      style: 'cherry', color: RED, silent: i > 0, onHit: (p) => p.expire('hit'),
      blast: { r: 1.4, damage: hp(6), exact: true, push: 35, color: RED },
    });
  }
}

// ---- Vines -------------------------------------------------------------------------------------

const VINE = '#4fae4a';
const WHIP = 5;

// Vine Whip: a lash straight out from the hand, stopped by walls (8).
export function vineWhip(ctx) {
  const { user } = ctx;
  const dir = unit(ctx.dir);
  const wall = user.rayGround(user.endPoint('handL'), WHIP, dir);
  const len = wall ? wall.dist : WHIP;
  user.startAct('punch', 0.2, { reach: 1.3 });
  zone(ctx, {
    seg: [() => user.endPoint('handL'), () => Vec2.add(user.endPoint('handL'), Vec2.mul(dir, len))],
    width: 0.4, life: 0.18, once: true, every: 0.02, damage: hp(8), exact: true, push: 22, style: 'vinewhip', color: VINE,
  });
}

// Vine Grapple: throw a long vine. It drags an enemy it catches to you (8, held 0.6 s), or pulls
// you to the wall or floor it catches on.
export function vineGrapple(ctx) {
  const { user, engine } = ctx;
  user.startAct('throw', 0.2);
  let end = Vec2.clone(ctx.tip);
  let hook = null;
  const rope = zone(ctx, {
    seg: [() => user.endPoint('handL'), () => end], width: 0.1, life: 1.6, style: 'vinerope', color: VINE, affects: 'self',
    onUpdate: (z) => { if (hook?.alive) end = Vec2.clone(hook.pos); if (!user.alive) z.life = 0; },
  });
  hook = shoot(ctx, {
    speed: 34, r: 0.22, life: 0.45, damage: hp(8), exact: true, push: 0, style: 'vinehook', color: VINE, reflectable: false, blockable: false,
    onHit: (p, t) => {
      p.grabbed = true;
      rope.o.seg[1] = () => t.center;
      rope.life = 0.6;
      t.addStatus('bind', 0.6);
      // reeled in at a steady speed, and let go within arm's reach
      watch(ctx, 0.5, () => {
        const d = Vec2.sub(user.center, t.center);
        if (!t.alive || d.length() < 2.2) return true;
        t.setVelocity(Vec2.mul(unit(d), 24));
        return false;
      }, () => { rope.life = 0; if (t.alive) t.setVelocity(v2(0, 2)); });
    },
    onTerrain: (p, pos) => {
      p.grabbed = true;
      const to = Vec2.clone(pos);
      end = to;
      rope.life = 0.6;
      watch(ctx, 0.55, () => {
        const d = Vec2.sub(to, user.center);
        if (d.length() < 2) return true;
        user.setVelocity(Vec2.mul(unit(d), 24));
        return false;
      }, () => { rope.life = 0; if (user.alive) user.setVelocity(v2(user.aim.x * 5, 9)); });
    },
    onExpire: (p) => { if (!p.grabbed) rope.life = 0; },
  });
}

// Strangleroot: roots burst up where you aim, holding everyone there for 1.2 s (15 over it; 21 on soil).
export function strangleroot(ctx) {
  const { user, engine } = ctx;
  const g = plantSpot(ctx);
  if (!g) return { cooldown: 0.3 };
  const rich = soilAt(engine, user, g);
  const seg = floorSpan(user, g, 2.4, 2.4);
  zone(ctx, { seg, width: 0.3, life: 0.4, style: 'rootmark', color: VINE, affects: 'self' });
  engine.timer(0.4, () => {
    if (!user.alive) return;
    const told = new Set();
    areaOverTime(ctx, {
      seg, width: 1.5, total: rich ? 21 : 15, duration: 1.2, ticks: 6, status: { bind: 0.3 }, style: 'strangle', color: VINE,
      onTouch: (z, t) => { if (!told.has(t)) { told.add(t); engine.label(t, t.headPos, 'Strangled!', '#9be07a'); } },
    });
    engine.spark(g, VINE, 16, { speed: 7, dir: 'up', life: 0.5 });
  });
}

// Passive, Leech Roots: damage you deal to a bound enemy heals you for 40% of it.
function leechRoots(owner, engine, i) {
  if (i.target !== owner && owner.alive && i.target.has('bind')) quietHeal(engine, owner, i.dealt * 0.4);
}

// ---- Definitions -------------------------------------------------------------------------------

const SEED_HIT = hit(0.04, 6, 25, 25, 20);
const FORK_HIT = hit(0.06, 7, 45, 38, 38);
const RAKE_HIT = hit(0.065, 8, 12, 12, 12); // little launch: Drag pulls them in
const CARROT_HIT = hit(0.065, 8, 40, 35, 35);
const TOMATO_HIT = hit(0.04, 6, 25, 25, 20);
const VINE_HIT = hit(0.04, 6, 20, 20, 20);

const set = 'garden';

export const GARDEN = {
  seed: {
    name: 'Seed', category: 'ranged', set, hit: SEED_HIT,
    attach: main(orb(0.3, SEED_HIT, 0.36)),
    summary: 'One big seed and a whole garden waiting inside it: plant flowers that heal, flowers that bite, and sprouts underfoot.',
    passiveDesc: 'Take Root: a Seed Shot that lands on the ground sprouts, then pops under the first enemy to step on it for 8 (3 at a time). Everything you plant on your side\'s tilled soil is stronger.',
    primary: { name: 'Seed Shot', cooldown: 0.4, fire(ctx) { seedShot(ctx); return null; } },
    abilities: [{
      id: 'sunflower', name: 'Sunflower', color: '#ffd23c', tags: ['Support', 'Healing', 'Summon'], cooldown: 7, dmg: 'none (heals 3 every second)',
      desc: 'Grow a sunflower at your feet for 6 s that heals you and allies near it. Enemies can cut it down.',
      requires: overFloor, fire: (ctx) => sunflower(ctx),
    }, {
      id: 'snapdragon', name: 'Snapdragon', color: '#ff6a94', tags: ['Summon', 'Zoning', 'Control'], cooldown: 7, dmg: '10 per bite, 0.5 s hold',
      desc: 'Plant a hungry snapdragon ahead of you for 8 s. It bites and holds enemies who come close.',
      requires: overFloor, fire: (ctx) => snapdragon(ctx),
    }],
  },

  pitchfork: {
    name: 'Pitchfork', category: 'melee', set, hit: FORK_HIT, select: 'random',
    attach: main([{ hx: 0.05, hy: 0.8, cy: 0.75, hit: null }, { hx: 0.26, hy: 0.34, cy: 1.85, hit: FORK_HIT }]),
    summary: 'A farmer\'s long-reaching fork: pin them, carry them off on the tines, and take cover behind the hay.',
    passiveDesc: 'Pronged: every third jab that lands pins the enemy in place for 0.6 s.',
    onDealt: pronged,
    abilities: [{
      id: 'skewer', name: 'Skewer', color: '#ffb84a', tags: ['Burst', 'Mobility', 'Control'], cooldown: 5, dmg: '10 + 10 toss',
      desc: 'Charge tines first. The first enemy you catch is carried along on the fork, then tossed away.',
      fire: (ctx) => skewer(ctx),
    }, {
      id: 'hay', name: 'Hay Bale', color: HAY, tags: ['Damage', 'Defense', 'Zoning'], cooldown: 5, dmg: '14',
      desc: 'Heave a hay bale. Where it lands it stays for 5 s as cover: it stops enemy shots and lets yours through.',
      fire: (ctx) => hayBale(ctx),
    }],
  },

  rake: {
    name: 'Rake', category: 'melee', set, hit: RAKE_HIT, select: 'random',
    attach: main([{ hx: 0.045, hy: 0.85, cy: 0.8, hit: null }, { hx: 0.42, hy: 0.16, cy: 1.8, hit: RAKE_HIT }]),
    summary: 'Drags enemies in, tears up the ground, and is best left lying around for someone to step on.',
    passiveDesc: 'Drag: your swings hook enemies and pull them toward you instead of knocking them away.',
    onDealt: drag,
    abilities: [{
      id: 'trap', name: 'Rake Trap', color: RAKE, tags: ['Stun', 'Zoning'], cooldown: 4, dmg: '20, 0.9 s stun',
      desc: 'Leave a rake lying on the ground. The first enemy to step on it gets the handle in the face. 2 at a time.',
      requires: overFloor, fire: (ctx) => rakeTrap(ctx),
    }, {
      id: 'till', name: 'Till', color: '#b8793f', tags: ['Damage', 'Slow', 'Zoning'], cooldown: 5, dmg: '12, 1.2 s slow',
      desc: 'Tear a furrow along the ground ahead, leaving tilled soil for 8 s that heals your side 1 HP every second.',
      requires: overFloor, fire: (ctx) => till(ctx),
    }],
  },

  carrot: {
    name: 'Carrot', category: 'melee', set, hit: CARROT_HIT, select: 'random',
    attach: main([grip(0.3), { hx: 0.17, hy: 0.62, cy: 0.9, hit: CARROT_HIT }]),
    summary: 'A prize-winning carrot, sharp enough to fight with and good enough to eat.',
    passiveDesc: 'Keen Eyes: hits to the head deal 40% more.',
    damageMul: keenEyes,
    step: regrow,
    abilities: [{
      id: 'crunch', name: 'Crunch', color: '#8fe070', tags: ['Healing', 'Buff'], cooldown: 6, dmg: 'none (heals 12)',
      desc: 'Take a bite: heal and run 30% faster for 4 s. Your carrot is shorter until it grows back.',
      fire: (ctx) => crunch(ctx),
    }, {
      id: 'uproot', name: 'Uproot', color: CARROT, tags: ['Damage', 'Knockback', 'Skill Shot'], cooldown: 5, dmg: '22 (30 on tilled soil)',
      desc: 'The ground trembles under the enemy you aim at and follows them. 0.6 s later a giant carrot bursts up and launches them into the air.',
      requires: overFloor, fire: (ctx) => uproot(ctx),
    }],
  },

  tomato: {
    name: 'Tomato', category: 'ranged', set, hit: TOMATO_HIT,
    attach: main(orb(0.32, TOMATO_HIT, 0.38)),
    summary: 'Hold on until it\'s ripe, or make a mess right away: splats, slippery ketchup and bouncing cherry tomatoes.',
    passiveDesc: 'Ripen: go 2.5 s without throwing and your next Tomato Toss is ripe: 18 damage, a bigger splat and a 1 s slow. Twice as fast on your side\'s tilled soil.',
    step: ripen,
    primary: { name: 'Tomato Toss', cooldown: 0.75, fire(ctx) { tomatoToss(ctx); return null; } },
    abilities: [{
      id: 'ketchup', name: 'Ketchup Slick', color: '#ff5a4a', tags: ['Control', 'Zoning'], cooldown: 6, dmg: '8, 0.9 s slip',
      desc: 'Squash a tomato into a puddle of ketchup for 4 s. Each enemy who touches it slips over once.',
      fire: (ctx) => ketchupSlick(ctx),
    }, {
      id: 'cherry', name: 'Cherry Bombs', color: '#ff8a6a', tags: ['Damage', 'Spread', 'AoE'], cooldown: 5, dmg: '6 per tomato, ×5',
      desc: 'Scatter five cherry tomatoes that bounce around and burst on a touch or after a second.',
      fire: (ctx) => cherryBombs(ctx),
    }],
  },

  vines: {
    name: 'Vines', category: 'ranged', set, hit: VINE_HIT,
    attach: main(orb(0.28, VINE_HIT, 0.2)),
    summary: 'Living vines coiled round your arm: whip from a distance, swing to safety, and squeeze the life out of whoever you catch.',
    passiveDesc: 'Leech Roots: damage you deal to an enemy who is bound heals you for 40% of it.',
    onDealt: leechRoots,
    primary: { name: 'Vine Whip', cooldown: 0.5, fire(ctx) { vineWhip(ctx); return null; } },
    abilities: [{
      id: 'grapple', name: 'Vine Grapple', color: '#8fe070', tags: ['Mobility', 'Control', 'Skill Shot'], cooldown: 5, dmg: '8, 0.6 s bind',
      desc: 'Throw a long vine. It drags an enemy to you, or pulls you to the wall or floor it catches on.',
      fire: (ctx) => vineGrapple(ctx),
    }, {
      id: 'strangle', name: 'Strangleroot', color: VINE, tags: ['Control', 'Damage', 'AoE'], cooldown: 6, dmg: '15 over 1.2 s (21 on tilled soil)',
      desc: 'Roots burst from the ground where you aim, binding and crushing everyone there for 1.2 s.',
      requires: overFloor, fire: (ctx) => strangleroot(ctx),
    }],
  },
};
