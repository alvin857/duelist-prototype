import { Vec2 } from 'planck';
import { areaOverTime, explode, shoot, summon, throwWeapon, unit, v2, watch, zone } from '../fx.js';
import { held, hit, main } from './shapes.js';

// The Bloodlust set (v23): new weapons, not originals (so not on CLASSIC_KEYS). Each is a normal
// weapon definition (classic one-button play) plus the ability functions its arcade kit uses
// (weapons/arcade.js). Damage numbers are written as in the descriptions (exact HP; all 1.5× in v23.2).
//   Rose   ranged: Spiky Ball (bursting into thorns), Bouncy Rosetty (a planted rose that leaps
//          at whoever comes near), Vinely Execute (passive: nearby enemies under 10% are finished)
//   Claws  melee on both hands: Furious Slashes (three claw imprints in front), Pounce (a
//          lightning leap through weapons), Primal Instinct (passive: faster toward a weakened
//          enemy, eyes ablaze)
//   Cross  melee: Mark (a nearby enemy bleeds 10 × 1.5 over 5 s), Judgement (the thrown cross
//          executes an enemy under 20%)
// v35, more Bloodlust:
//   Blood Magic   ranged, bloody particles streaming from the hand: Blood Bolt (costs 10 HP, heals you 15 on hit),
//                 Bloodclot (a map-long blood ball that bursts into a pool: 30 over 1 s, costs
//                 10 of your own HP), Hemograsp (a hand that grabs and holds an enemy for 2 s)
//   Crimson Staff ranged support: Crimson Bolt (instant, map-long, stopped by walls), Bloodpact
//                 (a 20 HP shield on the nearest ally, or you), Siphon (every enemy takes 1.5×
//                 damage for 5 s)
//   Both: Life Absorb (heal 20 for every K.O. or assist).

export const BLOODLUST_COLOR = '#a3132b'; // the set's label colour (deep red)

const hp = (n) => n / 100;
const near = (engine, user, r) => engine.foesOf(user).filter((t) => t.alive && Vec2.distance(t.center, user.center) < r);

// ---- Rose ------------------------------------------------------------------------------------------

const THORNS = 8;

// A ball of spikes that flies a medium distance, then bursts into thorns flying a short way. If it
// strikes someone, the thorns spray past them at whoever else is near.
export function spikyBall(ctx) {
  let struck = null;
  shoot(ctx, {
    speed: 15, r: 0.24, life: 0.5, gravity: 0.15, damage: hp(7.5), exact: true, push: 25, style: 'spikeball', color: '#b8243a', spin: 10,
    onHit: (p, t) => { struck = t; },
    onExpire: (p, reason, pos) => {
      if (reason === 'claimed') return;
      for (let i = 0; i < THORNS; i++) {
        const a = (i / THORNS) * Math.PI * 2 + Math.random() * 0.2;
        const thorn = shoot(ctx, { pos, dir: v2(Math.cos(a), Math.sin(a)), speed: 14, w: 0.34, h: 0.09, life: 0.27, damage: hp(4.5), exact: true, push: 14, style: 'thorn', color: '#5d7a2e', silent: true });
        if (struck) thorn.lastHit.set(struck, 0); // (lives shorter than a re-hit takes)
      }
      ctx.engine.spark(pos, '#b8243a', 8, { speed: 6, shape: 'star', life: 0.4 });
    },
  });
}

const ROSE_PRIME = 3; // s before a planted rose is armed
const ROSE_RANGE = 6; // how close an enemy must come to set it off
const ROSES_MAX = 2;

// Plant a rose on the ground under you. Armed after 3 s, it waits for an enemy to come close,
// then leaps and homes in on them (22.5 damage).
export function plantRose(ctx) {
  const { user, engine } = ctx;
  const ground = user.rayGround(user.center, 8, v2(0, -1));
  const pos = Vec2.add(ground ? ground.point : user.endPoint('shinL'), v2(0, 0.7));
  const roses = (user.statusData.roses ?? []).filter((r) => r.alive);
  while (roses.length >= ROSES_MAX) roses.shift().expire(); // the oldest wilts
  const rose = summon(ctx, {
    pos, style: 'rosebud', r: 0.7, hp: 2, life: 30, color: '#d8323c', // (2× the v23 size)
    onUpdate(s) {
      s.data.primed = s.age >= ROSE_PRIME ? 1 : 0;
      if (!s.data.primed || !user.alive) return;
      const prey = engine.foesOf(user).filter((t) => t.alive && Vec2.distance(t.center, s.pos) < ROSE_RANGE)
        .sort((a, b) => Vec2.distance(a.center, s.pos) - Vec2.distance(b.center, s.pos))[0];
      if (!prey) return;
      const dir = unit(Vec2.add(unit(Vec2.sub(prey.center, s.pos)), v2(0, 0.9)));
      shoot(ctx, {
        pos: Vec2.add(s.pos, v2(0, 0.6)), dir, speed: 17, r: 0.52, life: 1.4, homing: 9, damage: hp(22.5), exact: true, push: 55,
        style: 'rose', color: '#d8323c', trail: 6, reflectable: false,
      });
      engine.spark(s.pos, '#5d7a2e', 10, { speed: 5, dir: 'up', life: 0.5 });
      s.expire();
    },
  });
  roses.push(rose);
  user.statusData.roses = roses;
  engine.spark(pos, '#5d7a2e', 8, { speed: 4, dir: 'up', life: 0.4 });
}

// Passive: enemies near the rose's wielder under 10% are bound in thorny vines and finished.
const WRANGLE_RANGE = 3.5;
function vinelyExecute(user, engine) {
  for (const t of near(engine, user, WRANGLE_RANGE)) {
    if (t.hp >= 0.1) continue;
    const target = t;
    zone({ engine, user }, { follow: () => target.center, r: 1.1, life: 0.9, style: 'vines', color: '#4f7a2a' });
    engine.execute(target, user, 'Wrangled!', '#6fbf3a');
  }
}

// ---- Claws -----------------------------------------------------------------------------------------

// Three tiger-claw imprints torn into the air in front of you, one after another (10 each).
export function furiousSlashes(ctx) {
  const { user, engine } = ctx;
  const face = user.facing < 0 ? -1 : 1;
  let n = 0;
  const strike = () => {
    const c = Vec2.add(user.center, v2(face * 2.25, 0.5)); // (1.5× the v23 size)
    engine.addEffect({ kind: 'claw', x: c.x, y: c.y, face, tilt: n % 2 ? -0.35 : 0.35, size: 2.4, color: '#ff3b4f', life: 0.32, max: 0.32 });
    user.startAct('slash', 0.13, { side: face * (n % 2 ? -1 : 1), both: true });
    for (const t of engine.foesOf(user)) {
      if (t.alive && t.partBodies.some((b) => Vec2.distance(b.getPosition(), c) < 2.0)) {
        engine.damage(t, hp(15), { attacker: user, point: c, dir: v2(face, 0.25), push: 30, src: 'claw', exact: true });
      }
    }
    engine.sound('whoosh', c, { w: user.weaponKey });
    n++;
  };
  strike();
  watch(ctx, 0.3, (w) => {
    if (n < 3 && w.age >= n * 0.13) strike();
    return n >= 3;
  });
}

// Crouch for half a second, then leap forward lightning fast; the first enemy touched takes 20,
// straight through any weapon in the way.
export function pounce(ctx) {
  const { user, engine } = ctx;
  user.setVelocity(v2(0, 0));
  user.addStatus('glide', 0.5);
  user.startAct('pull', 0.5);
  watch(ctx, 0.5, () => { user.setVelocity(v2(0, 0)); return false; }, () => {
    if (!user.alive) return;
    const dir = Vec2.clone(user.aim);
    user.setVelocity(Vec2.mul(dir, 36)); // momentum ignored: always the same leap
    user.addStatus('dash', 0.32);
    user.addStatus('glide', 0.32);
    user.startAct('hold', 0.32, { reach: 1.3 });
    engine.spark(user.center, '#ff3b4f', 10, { speed: 7, shape: 'streak' });
    watch(ctx, 0.32, () => {
      const hands = [user.endPoint('handL'), user.endPoint('handR'), user.center];
      const prey = engine.foesOf(user).find((t) => t.alive && t.partBodies.some((b) => hands.some((h) => Vec2.distance(b.getPosition(), h) < 0.9)));
      if (!prey) return false;
      engine.damage(prey, hp(30), { attacker: user, dir, push: 70, src: 'claw', exact: true });
      engine.addEffect({ kind: 'claw', x: prey.center.x, y: prey.center.y, face: dir.x < 0 ? -1 : 1, tilt: 0.6, color: '#ff3b4f', life: 0.35, max: 0.35 });
      user.setVelocity(Vec2.mul(dir, 6));
      user.clearStatus('dash');
      user.clearStatus('glide');
      return true;
    });
  });
}

// Passive: with an enemy under 50%, your eyes burn orange and you run 50% faster toward them.
function primalInstinct(user, engine) {
  const prey = engine.foesOf(user).filter((t) => t.alive && t.hp < 0.5)
    .sort((a, b) => Vec2.distance(a.center, user.center) - Vec2.distance(b.center, user.center))[0];
  if (!prey) { user.statusData.instinctX = 0; return; }
  user.statusData.instinctX = Math.sign(prey.center.x - user.center.x) || 1;
  user.addStatus('instinct', 0.1);
}

// ---- Cross -----------------------------------------------------------------------------------------

const MARK_RANGE = 5.5; // to any part of the enemy's body (was 3 to their centre: too hard to land)

// Curse every enemy close by: they bleed 1.5 HP every 0.5 s for 5 s.
export function mark(ctx) {
  const { user, engine } = ctx;
  const c = user.center;
  engine.addEffect({ kind: 'ring', x: c.x, y: c.y, r: MARK_RANGE, color: BLOODLUST_COLOR, life: 0.4, max: 0.4 });
  for (const t of engine.foesOf(user).filter((f) => f.alive && f.partBodies.some((b) => Vec2.distance(b.getPosition(), c) < MARK_RANGE))) {
    const target = t;
    engine.label(target, target.headPos, 'Marked!', '#ff3b4f');
    zone(ctx, { follow: () => Vec2.add(target.center, v2(0, 0.45)), r: 0.85, life: 5, style: 'curse', color: BLOODLUST_COLOR });
    let ticks = 0;
    watch(ctx, 5.1, (w) => {
      if (!target.alive) return true;
      while (ticks < 10 && w.age >= (ticks + 1) * 0.5) {
        ticks++;
        engine.damage(target, hp(1.5), { attacker: user, dir: v2(0, -1), push: 0, src: 'bleed', exact: true });
        engine.spark(target.center, '#b0102a', 5, { speed: 2, dir: 'up', gravity: 1.6, life: 0.6, shape: 'dot' });
      }
      return ticks >= 10;
    });
  }
}

// Throw the cross. Striking an enemy (10) or their weapon while they're under 20% executes them.
export function judgement(ctx) {
  const { user, engine } = ctx;
  const judge = (t) => t.hp < 0.2 && engine.execute(t, user, 'Judged!', '#ffd23f');
  user.startAct('throw', 0.22);
  throwWeapon(ctx, {
    speed: 26, spin: 14, r: 0.45, life: 1.6, hide: 1.6, returnAfter: 0.6, returnSpeed: 24, damage: 0, push: 0, reflectable: false,
    onHit: (p, t) => {
      if (!judge(t)) engine.damage(t, hp(15), { attacker: user, dir: unit(p.vel), push: 55, src: 'weapon', exact: true });
      p.o.returnAfter = 0;
    },
    onWeapon: (p, owner, pos) => {
      if (!judge(owner)) engine.spark(pos, '#ffd23f', 8);
      p.o.returnAfter = 0;
    },
  });
}

// ---- Shared (v35) --------------------------------------------------------------------------------

// Passive, Life Absorb: heal 20 for every enemy you K.O. or helped K.O. (engine.eliminated).
function lifeAbsorb(user, engine) {
  engine.heal(user, hp(20));
  engine.label(user, user.headPos, 'Life Absorb', '#ff4f6a');
}

// Pay health for a spell: never below 1 HP (a blood mage can't kill themselves casting).
function bloodCost(user, engine, n) {
  const cost = Math.min(hp(n), user.hp - hp(1));
  if (cost <= 0) return;
  user.hp -= cost;
  const p = user.headPos;
  engine.addEffect({ kind: 'num', x: p.x, y: p.y + 0.8, text: `-${Math.round(cost * 100)}`, fill: '#ff4f6a', life: 0.8, max: 0.8 });
  engine.spark(user.center, '#b0102a', 8, { speed: 3, dir: 'up', gravity: 1.6, life: 0.6, shape: 'dot' });
  engine.onEvent({ type: 'hit', hp: engine.players.map((q) => q.hp) });
}

// ---- Blood Magic -----------------------------------------------------------------------------------

// A fast blood bolt that phases through walls and returns its damage as health.
// It costs 10 of your own HP to cast (never below 1), and heals you 15 when it hits.
export function bloodBolt(ctx) {
  const { user, engine } = ctx;
  bloodCost(user, engine, 10);
  shoot(ctx, {
    speed: 26, r: 0.15, life: 0.5, damage: hp(10), exact: true, push: 18, terrain: 'pass', style: 'bloodbolt', color: '#e0142f', trail: 5,
    onHit: () => engine.heal(user, hp(15)),
  });
}

// A big blood ball that phases through everything and flies the length of the map. It bursts on
// the first enemy it reaches (or at the end of its flight) into a pool dealing 30 over 1 s.
export function bloodclot(ctx) {
  const { user, engine } = ctx;
  bloodCost(user, engine, 10);
  shoot(ctx, {
    speed: 22, r: 0.8, life: 3.2, damage: 0, push: 12, terrain: 'pass', style: 'bloodclot', color: '#c8102e', reflectable: false, blockable: false,
    onExpire: (p, reason, pos) => {
      if (reason === 'claimed') return;
      areaOverTime(ctx, { pos, r: 2.3, total: 30, duration: 1, style: 'bloodpool', color: '#c8102e' });
      engine.spark(pos, '#e0142f', 18, { speed: 7, gravity: 1.2, life: 0.6, shape: 'dot' });
      engine.sound('hit', pos, { v: 0.2, kind: 'heavy' });
    },
  });
}

const GRASP_REACH = 10.5; // two fighters' heights
const GRASP_TIME = 2;

// A grasping hand flies out two fighters' lengths. The enemy it catches is held limp for 2 s,
// taking 20 damage over the hold.
export function hemograsp(ctx) {
  const { user, engine } = ctx;
  const speed = 15;
  shoot(ctx, {
    speed, r: 1.0, life: GRASP_REACH / speed, damage: 0, push: 0, style: 'hand', color: '#c8102e', reflectable: false, terrain: 'die', // (v35.1: 2× size)
    onHit: (p, t) => {
      const target = t;
      const anchor = Vec2.clone(target.center);
      target.addStatus('stun', GRASP_TIME);
      engine.label(target, target.headPos, 'Grasped!', '#ff4f6a');
      let ticks = 0;
      zone(ctx, {
        follow: () => target.center, r: 2, life: GRASP_TIME, style: 'grasp', color: '#c8102e', affects: 'self',
        onUpdate: (z) => {
          if (!target.alive) { z.life = 0; return; }
          target.setVelocity(Vec2.mul(Vec2.sub(anchor, target.center), 5)); // held where it caught them
          // the full 2 s, past arcade mode's 1.2 s stun cap (statusCap): the hold is the move
          target.status.stun = Math.max(target.status.stun, GRASP_TIME - z.age);
          while (ticks < 8 && z.age >= ticks * (GRASP_TIME / 8)) {
            ticks++;
            engine.damage(target, hp(2.5), { attacker: user, dir: v2(0, -1), push: 0, src: 'bleed', exact: true });
            engine.spark(target.center, '#b0102a', 4, { speed: 2, gravity: 1.6, life: 0.5, shape: 'dot' });
          }
        },
      });
    },
  });
}

// ---- Crimson Staff ---------------------------------------------------------------------------------

// An instant crimson bolt across the whole map, through enemy weapons; walls and platforms stop it.
export function crimsonBolt(ctx) {
  // (v35.1: passes straight through enemy weapons; terrain still stops it)
  shoot(ctx, { speed: 120, r: 0.1, life: 0.65, damage: hp(5), exact: true, push: 14, terrain: 'die', blockable: false, reflectable: false, style: 'crimsonbolt', color: '#ff2d4a', trail: 8 });
}

const PACT_SHIELD = 20, PACT_TIME = 5;

// Shield the nearest ally for 20 (you, with no ally on your side) for 5 s, inside a see-through
// blood bubble that shrinks as it soaks damage.
export function bloodpact(ctx) {
  const { user, engine } = ctx;
  const ally = engine.fighters.filter((f) => f !== user && f.alive && engine.allied(f, user) && !f.isClone)
    .sort((a, b) => Vec2.distance(a.center, user.center) - Vec2.distance(b.center, user.center))[0] ?? user;
  const target = ally;
  const bubble = zone(ctx, {
    follow: () => target.center, life: PACT_TIME, style: 'pactbubble', color: '#c8102e', affects: 'self',
    r: () => 1.9 * (0.6 + 0.4 * Math.max(0, target.shieldHp ?? 0) / hp(PACT_SHIELD)),
    onUpdate: (z) => { if (!target.alive) z.life = 0; },
  });
  engine.giveShield(target, hp(PACT_SHIELD), PACT_TIME, bubble);
  engine.label(target, target.headPos, 'Bloodpact', '#ff8fa0');
  if (target !== user) {
    engine.spark(user.weaponTip ?? user.center, '#ff2d4a', 8, { speed: 4, life: 0.4, shape: 'star' });
  }
}

const SIPHON_TIME = 5;

// Every enemy on the map takes 1.5× damage for 5 s.
export function siphon(ctx) {
  const { user, engine } = ctx;
  for (const t of engine.foesOf(user)) {
    const target = t;
    target.addStatus('siphon', SIPHON_TIME);
    engine.label(target, target.headPos, 'Siphoned!', '#ff4f6a');
    zone(ctx, { follow: () => target.center, r: 1.1, life: SIPHON_TIME, style: 'siphon', color: '#c8102e', affects: 'self', onUpdate: (z) => { if (!target.alive) z.life = 0; } });
  }
  engine.addEffect({ kind: 'ring', x: user.center.x, y: user.center.y, r: 6, color: '#c8102e', life: 0.45, max: 0.45 });
}

// ---- Definitions -------------------------------------------------------------------------------

const ROSE_HIT = hit(0.06, 6, 25, 25, 20);
const CLAW_HIT = hit(0.1125, 8, 50, 45, 45);
const CROSS_HIT = hit(0.0975, 9, 55, 45, 45);
const BLOOD_HIT = hit(0.02, 4, 10, 10, 10); // (the hand itself barely hurts)
const STAFF_HIT = hit(0.05, 6, 30, 25, 25);

export const BLOODLUST = {
  rose: {
    name: 'Rose', category: 'ranged', set: 'bloodlust', hit: ROSE_HIT,
    attach: main(held(0.13, 0.62, ROSE_HIT, 0.62)),
    summary: 'A beautiful, vicious rose: spiky balls that burst into thorns, roses that lie in wait, and vines that finish off the weak.',
    passiveDesc: 'Vinely Execute: enemies near you below 10% are wrangled in thorny vines and executed.',
    step: (user, engine) => vinelyExecute(user, engine),
    primary: { name: 'Spiky Ball', cooldown: 2, fire(ctx) { spikyBall(ctx); return null; } },
    abilities: [{
      id: 'rosetty', name: 'Bouncy Rosetty', color: '#ff4f7a', tags: ['Summon', 'Homing', 'Zoning'], cooldown: 5, dmg: '22.5',
      desc: 'Plant a rose. After 3 s it leaps at the first enemy to come close. Up to two at once.',
      fire: (ctx) => plantRose(ctx),
    }],
  },

  claws: {
    name: 'Claws', category: 'melee', set: 'bloodlust', hit: CLAW_HIT, select: 'random',
    attach: [{ hand: 'handL', pieces: held(0.2, 0.42, CLAW_HIT, 0.4), art: 'claw' }, { hand: 'handR', pieces: held(0.2, 0.42, CLAW_HIT, 0.4), art: 'claw' }],
    summary: 'Steel claws on both hands for a hunter: claw marks torn into the air, a lightning pounce, and a predator\'s instinct for the wounded.',
    passiveDesc: 'Primal Instinct: while an enemy is below 50%, your eyes blaze orange and you run 50% faster toward them.',
    step: (user, engine) => primalInstinct(user, engine),
    abilities: [{
      id: 'furious', name: 'Furious Slashes', color: '#ff3b4f', tags: ['Damage', 'Burst'], cooldown: 4, dmg: '15 per imprint, ×3',
      desc: 'Tear three tiger-claw imprints into the air in front of you, one after another. Each deals 15 damage.',
      fire: (ctx) => furiousSlashes(ctx),
    }, {
      id: 'pounce', name: 'Pounce', color: '#ff8a1a', tags: ['Mobility', 'Burst'], cooldown: 4, dmg: '30',
      desc: 'Crouch, then leap forward lightning fast. The first enemy you touch is hit straight through their weapon.',
      fire: (ctx) => pounce(ctx),
    }],
  },

  cross: {
    name: 'Cross', category: 'melee', set: 'bloodlust', hit: CROSS_HIT, select: 'random',
    attach: main([{ hx: 0.07, hy: 0.72, cy: 0.72, hit: CROSS_HIT }, { hx: 0.36, hy: 0.07, cy: 1.05, hit: CROSS_HIT }]),
    summary: 'A heavy wooden cross: curse your enemies to bleed, then throw it in judgement.',
    abilities: [{
      id: 'mark', name: 'Mark', color: '#c8102e', tags: ['Damage', 'Control'], cooldown: 3, dmg: '1.5 every 0.5 s, 15 in all',
      desc: 'Curse every enemy close to you: they bleed 1.5 HP every half second for 5 seconds.',
      fire: (ctx) => mark(ctx),
    }, {
      id: 'judgement', name: 'Judgement', color: '#ffd23f', tags: ['Skill Shot', 'Damage'], cooldown: 4, dmg: '15, or an execute below 20%',
      desc: 'Throw the cross. Enemies below 20% are executed on the spot.',
      fire: (ctx) => judgement(ctx),
    }],
  },
  bloodMagic: {
    name: 'Blood Magic', category: 'ranged', set: 'bloodlust', hit: BLOOD_HIT,
    attach: [{ hand: 'handL', pieces: held(0.32, 0.36, BLOOD_HIT, 0.24), art: 'bloodMagic' }],
    summary: 'Bloody particles pour from your hand: bolts that drain life, a ball of blood, and a grasping hand.',
    passiveDesc: 'Life Absorb: heal 20 for every enemy you K.O. or assist on.',
    onTakedown: (user, engine) => lifeAbsorb(user, engine),
    primary: { name: 'Blood Bolt', cooldown: 0.45, fire(ctx) { bloodBolt(ctx); return null; } },
    abilities: [{
      id: 'bloodclot', name: 'Bloodclot', color: '#e0142f', tags: ['Damage', 'Zoning'], cooldown: 5, dmg: '30 over 1 s (costs you 10)',
      desc: 'Hurl a huge ball of blood that passes through walls and crosses the map. It bursts into a pool that deals 30 over 1 s.',
      fire: (ctx) => bloodclot(ctx),
    }, {
      id: 'hemograsp', name: 'Hemograsp', color: '#ff4f6a', tags: ['Control', 'Damage'], cooldown: 5, dmg: '20 over 2 s',
      desc: 'Send out a grasping hand. The enemy it catches is held stunned for 2 s and takes 20 damage.',
      fire: (ctx) => hemograsp(ctx),
    }],
  },

  crimsonStaff: {
    name: 'Crimson Staff', category: 'ranged', set: 'bloodlust', hit: STAFF_HIT,
    attach: main([{ hx: 0.06, hy: 1.0, cy: 0.85, hit: STAFF_HIT }], { art: 'crimsonStaff' }),
    summary: 'A rose-crowned staff for supporting your side: shields for allies and a curse that makes enemies fragile.',
    passiveDesc: 'Life Absorb: heal 20 for every enemy you K.O. or assist on.',
    onTakedown: (user, engine) => lifeAbsorb(user, engine),
    primary: { name: 'Crimson Bolt', cooldown: 2, fire(ctx) { crimsonBolt(ctx); return null; } },
    abilities: [{
      id: 'bloodpact', name: 'Bloodpact', color: '#ff8fa0', tags: ['Defense', 'Support'], cooldown: 5,
      desc: 'Wrap your nearest ally in a 20 HP blood shield for 5 s. With no ally, it shields you.',
      fire: (ctx) => bloodpact(ctx),
    }, {
      id: 'siphon', name: 'Siphon', color: '#c8102e', tags: ['Support', 'Damage'], cooldown: 5,
      desc: 'Every enemy on the map takes 50% more damage for 5 s.',
      fire: (ctx) => siphon(ctx),
    }],
  },
};
