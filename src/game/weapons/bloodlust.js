import { Vec2 } from 'planck';
import { explode, shoot, summon, throwWeapon, unit, v2, watch, zone } from '../fx.js';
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

// ---- Definitions -------------------------------------------------------------------------------

const ROSE_HIT = hit(0.06, 6, 25, 25, 20);
const CLAW_HIT = hit(0.1125, 8, 50, 45, 45);
const CROSS_HIT = hit(0.0975, 9, 55, 45, 45);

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
      desc: 'Plant a rose at your feet. After 3 s it is armed: the moment an enemy comes close, it leaps up and homes in on them for 22.5 damage. Up to two can wait at once.',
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
      desc: 'Crouch for half a second, then leap forward lightning fast, ignoring your momentum. The first enemy you touch takes 30 damage, straight through their weapon.',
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
      desc: 'Throw the cross. It deals 15 damage, but if it strikes an enemy (or their weapon) while they are below 20%, they are executed on the spot.',
      fire: (ctx) => judgement(ctx),
    }],
  },
};
