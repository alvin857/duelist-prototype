import { Vec2 } from 'planck';
import { CHAIN, DMG, drive, explode, rot, shoot, teleport, tether, throwWeapon, unit, v2, watch, zone } from '../fx.js';
import { aimSpot } from './olympus.js';
import { throwWeapon2 } from './ranged.js';

// Weapon tricks (v40): the original weapons whose specials were press-and-forget got something to
// play for. Two kinds:
//   second presses   a special that opens a window to press again (abilities.js openRecast): let go of
//                    the whirling flail, set the bomb off, teleport to a kunai, haul the anchor in
//   combos           a passive that pays off a setup (TRICKS below): hit your own turret to upgrade
//                    it, bat your own TNT, cut someone who is electrocuted
// The kits (weapons/arcade.js) use the functions; applyTricks adds the passives. Arcade mode only:
// Classic controls keep the original abilities. Damage is in exact HP.

const hp = (n) => n / 100;
const dist = (a, b) => Vec2.distance(a, b);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const face = (v) => (v.x < 0 ? -1 : 1);
const touches = (t, p, r) => t.partBodies.some((b) => dist(b.getPosition(), p) < r);
const helpless = (u) => !u.alive || u.has('stun') || u.has('freeze');
const foeWithin = (engine, user, p, r) => engine.foesOf(user).some((t) => dist(t.center, p) < r);
// A callout above fighter `over`, clear of their name and health bar.
const say = (engine, user, over, text, color) => engine.label(user, Vec2.add(over.headPos, v2(0, 2)), text, color);
const HIP = 2.3; // a standing fighter's centre above the floor

// Where a fighter's centre can go near p without ending up in the floor.
function standAt(user, p) {
  const g = user.rayGround(v2(p.x, p.y + 0.3), HIP + 0.3);
  return g ? v2(p.x, g.point.y + HIP) : Vec2.clone(p);
}

// ---- Flail: Wind-Up -----------------------------------------------------------------------------

// The ball whirls round on its chain, faster and faster. Press again to let it fly: the fuller the
// swing, the harder it hits, and a full one drags you along. Hold it too long and you get dizzy.
// The ball is moved along its circle directly (like the Yoyo's String Aura), not by the arm: a heavy
// weapon swung by the ragdoll's arm catches on the floor and thrashes about.
export function windUp(ctx) {
  const { user, engine } = ctx;
  const FULL = 1.5, DIZZY = 2.3, REACH = 2.7;
  const turn = -face(ctx.dir);
  const s = { charge: 0, done: false };
  const hitAt = new Map();
  let a = Math.atan2(ctx.dir.y, ctx.dir.x);
  user.addStatus('hidden', DIZZY + 0.2);
  const ball = chained(ctx, shoot(ctx, { pos: user.center, speed: 0.01, r: 0.45, life: DIZZY + 0.5, harmless: true, terrain: 'pass', blockable: false, reflectable: false, style: 'weapon', artKey: 'flailHead' }));
  watch(ctx, DIZZY, (w, dt) => {
    if (s.done) return true;
    if (helpless(user) || !ball.alive) { s.done = true; user.clearStatus('hidden'); return true; }
    const was = s.charge;
    s.charge = Math.min(1, w.age / FULL);
    a += turn * (9 + 12 * s.charge) * dt;
    const out = Math.min(REACH, 0.8 + w.age * 8);
    const at = Vec2.add(user.center, v2(Math.cos(a) * out, 0.35 + Math.sin(a) * out));
    ball.body.setTransform(at, a);
    ball.body.setLinearVelocity(v2(0, 0));
    if (was < 1 && s.charge === 1) {
      say(engine, user, user, 'FULL SWING!', '#d9b0ff');
      engine.addEffect({ kind: 'ring', x: user.center.x, y: user.center.y, r: REACH + 0.5, color: '#d9b0ff', life: 0.3, max: 0.3 });
    }
    if (s.charge === 1) engine.spark(at, '#d9b0ff', 1, { speed: 3, shape: 'streak', life: 0.3 });
    for (const t of engine.foesOf(user)) {
      if ((hitAt.get(t) ?? -9) > w.age - 0.4 || !touches(t, at, 0.9)) continue;
      hitAt.set(t, w.age);
      engine.damage(t, hp(5), { attacker: user, point: Vec2.clone(at), dir: unit(Vec2.sub(t.center, user.center)), push: 35, src: 'weapon', exact: true });
    }
    return false;
  }, () => {
    ball.expire('done');
    if (s.done || !user.alive) return;
    s.done = true;
    user.clearStatus('hidden');
    user.addStatus('stun', 0.7);
    say(engine, user, user, 'DIZZY!', '#ffe23c');
  });
  const letGo = (c) => {
    s.done = true;
    const k = s.charge;
    if (k === 1) engine.feat(user, 'trick', 'trick:fullSwing');
    const boom = (p, pos) => {
      if (p.boomed) return;
      p.boomed = true;
      explode(c, Vec2.clone(pos), { r: 1.6 + 1.2 * k, damage: hp(5 + 5 * k), push: 60 + 40 * k, color: '#b06bff', exact: true });
      p.o.returnAfter = 0;
    };
    user.startAct('throw', 0.22);
    user.addStatus('hidden', 1.6);
    const from = Vec2.add(user.center, Vec2.add(v2(0, 0.35), Vec2.mul(user.aim, 0.8)));
    chained(c, shoot(c, {
      pos: from, dir: user.aim, speed: 24 + 12 * k, gravity: 0.2, r: 0.45, life: 1.5, returnAfter: 0.28 + 0.14 * k, returnSpeed: 34, damage: hp(8 + 14 * k), exact: true, push: 45 + 60 * k,
      pierce: true, hitEvery: 2, terrain: 'pass', blockable: false, reflectable: false, style: 'weapon', artKey: 'flailHead', spin: 14, trail: 8, color: '#b06bff',
      onTerrain: (p, pos) => { if (p.age < p.o.returnAfter) boom(p, pos); return false; },
      onExpire: () => user.clearStatus('hidden'),
    }));
    if (k === 1) user.addVelocity(Vec2.mul(user.aim, 11)); // a full swing takes you with it
  };
  return { recast: { name: 'Let Go', quiet: true, life: DIZZY + 0.1, delay: 0.25, fire: letGo, ended: () => s.done,
    bot: (u, e, age) => (age > FULL && foeWithin(e, u, u.center, 9)) || age > DIZZY - 0.25 } };
}

// A chain from the fist to a thrown weapon, only to see.
function chained(ctx, p) {
  tether(ctx, { a: { point: () => ctx.user.endPoint('handL') }, b: { body: p.body }, k: 0, life: p.life + 0.1, color: CHAIN, until: () => !p.alive });
  return p;
}

// ---- Anchor: Chain Shield, Drop Anchor ----------------------------------------------------------

// Chain Shield: six links that each stop a shot. Press again and the chains lash out, harder for
// every shot they've stopped.
export function chainShield(ctx) {
  const { user } = ctx;
  const LINKS = 6;
  const z = zone(ctx, { follow: () => user.center, r: 2, life: 6, style: 'hexshield', color: '#c8d0da' });
  z.hp = LINKS;
  z.o.projectiles = (zz, p) => { zz.hp--; p.expire('blocked'); if (zz.hp <= 0) zz.life = 0; };
  return { recast: { name: 'Chain Lash', life: 6, delay: 0.3, ended: () => !z.alive || z.life <= 0, bot: (u, e) => foeWithin(e, u, u.center, 2.6),
    fire: (c) => {
      const stopped = LINKS - z.hp;
      z.life = 0;
      explode(c, Vec2.clone(user.center), { r: 3.4, damage: hp(7 + 3 * stopped), push: 90, color: '#c8d0da', exact: true });
    } } };
}

// Drop Anchor (was Anchor Spin): the anchor bites into the ground and chains up every enemy who comes
// near it. Press again to haul them all in; with nobody on a chain, it hauls you to the anchor.
export function dropAnchor(ctx) {
  const { user, engine } = ctx;
  const HOLD = 2.8, REACH = 5, SLACK = 3;
  const s = { pos: null, over: false, caught: new Map(), parts: [] };
  const end = () => {
    if (s.over) return;
    s.over = true;
    for (const p of s.parts) if (p.alive) { if (p.kill) p.kill(); p.alive = false; }
    for (const t of s.caught.values()) t.kill();
    user.clearStatus('hidden');
  };
  const moor = (at) => {
    const g = user.rayGround(v2(at.x, at.y + 0.4), 14);
    if (!g) { end(); return; } // nothing but a pit below
    const pos = Vec2.clone(g.point);
    s.pos = pos;
    engine.blast(pos, 1.6, '#9aa3ad');
    const stock = shoot(ctx, { pos: v2(pos.x, pos.y + 1.9), dir: v2(0, -1), speed: 0.01, r: 0.3, life: HOLD + 0.1, harmless: true, terrain: 'pass', blockable: false, reflectable: false, style: 'weapon', artKey: 'anchor', silent: true,
      onUpdate: (p) => p.body.setLinearVelocity(v2(0, 0)) });
    const field = zone(ctx, { pos, r: REACH, life: HOLD, every: 0.1, style: 'mooring', color: '#9aa3ad', onEnd: end,
      onTouch: (z, t) => {
        if (s.caught.has(t) || s.over) return;
        s.caught.set(t, tether(ctx, { a: { point: () => v2(pos.x, pos.y + 1) }, b: { body: t.parts.torsoLower.body }, len: SLACK, k: 150, life: z.life, color: CHAIN }));
        engine.damage(t, hp(4), { attacker: user, push: 0, src: 'weapon', exact: true });
        say(engine, user, t, 'CHAINED!', '#c8d0da');
      } });
    s.parts.push(stock, field);
  };
  user.startAct('throw', 0.24);
  throwWeapon(ctx, {
    speed: 18, gravity: 1, spin: 8, r: 0.45, life: 1.6, hide: 1.6 + HOLD, unhideOnExpire: false, damage: hp(6), exact: true, push: 10, terrain: 'die',
    onExpire: (p, why, pos) => { if (why === 'claimed' || why === 'timeout' || pos.y < engine.arena.deathY) end(); else moor(pos); },
  });
  const haul = (c) => {
    const foes = [...s.caught.keys()].filter((t) => t.alive);
    const pos = s.pos;
    const mid = v2(pos.x, pos.y + HIP);
    if (!foes.length) {
      end();
      watch(c, 0.6, () => {
        if (helpless(user) || dist(user.center, mid) < 1.3) return true;
        user.steerVelocity(Vec2.mul(unit(Vec2.sub(mid, user.center)), 24));
        return false;
      }, () => { if (user.alive && !user.has('stun')) user.steerVelocity(v2(user.aim.x * 5, 8)); });
      return;
    }
    engine.feat(user, 'trick', ...foes.map(() => 'trick:haul'));
    watch(c, 0.28, () => {
      for (const t of foes) if (t.alive && dist(t.center, mid) > 1) t.steerVelocity(Vec2.mul(unit(Vec2.sub(mid, t.center)), 22));
      return false;
    }, () => { end(); explode(c, mid, { r: 2.6, damage: hp(14), push: 100, color: '#c8d0da', exact: true }); });
  };
  return { recast: { name: 'Haul In', quiet: true, life: 1.6 + HOLD, delay: 0.2, ready: () => !!s.pos && !s.over, ended: () => s.over, fire: haul, bot: (u) => [...s.caught.keys()].some((t) => t.alive) || (s.pos && dist(u.center, s.pos) > 9) } };
}

// ---- Melee --------------------------------------------------------------------------------------

// Axe Crash: the further the fall, the bigger the hit.
export function axeCrash(ctx) {
  const { user, engine } = ctx;
  user.setVelocity(v2(ctx.dir.x * 3, 27)); // (momentum is reset first, so the leap is always as high)
  user.startAct('slash', 0.75, { side: user.facing });
  watch(ctx, 0.4, () => false, () => {
    if (!user.alive) return;
    const top = user.center.y;
    user.setVelocity(v2(user.aim.x * 5, -26));
    user.addStatus('dash', 1.2);
    watch(ctx, 2.4, (w) => {
      if (w.age < 0.08) return false;
      if (!user.isGrounded() && !foeWithin(engine, user, user.center, 1.6)) return false;
      user.clearStatus('dash');
      const fall = top - user.center.y;
      const dmg = clamp(Math.round(18 + (fall - 7) * 1.6), 18, 30) /* (the leap alone is about 7) */;
      explode(ctx, user.endPoint('shinL'), { r: 5.2 + dmg * 0.03, damage: hp(dmg), push: 75 + dmg, color: dmg > 22 ? '#ffd23f' : '#ff8a3c', exact: true });
      if (dmg > 22) say(engine, user, user, 'TIMBER!', '#ffd23f');
      return true;
    });
  });
}

// Dagger Dash, then Shadow Step: hit someone with the dash and you can appear behind them.
export function daggerDash(ctx) {
  const { user, engine } = ctx;
  const t0 = engine.time, s = { prey: null, over: false };
  user.startAct('hold', 0.5, { reach: 1.3 });
  drive(ctx, { speed: 20, dur: 0.5, turn: 3, afterHit: 0.25,
    step: () => { s.prey ??= engine.foesOf(user).find((t) => t.lastHit?.by === user && t.lastHit.t > t0) ?? null; return false; },
    onEnd: () => { s.over = true; } });
  return { recast: { name: 'Shadow Step', life: 2, delay: 0.2, cooldown: 2, ready: () => s.prey?.alive, ended: () => (s.over && !s.prey) || (s.prey && !s.prey.alive),
    fire: () => {
      const t = s.prey, back = -(t.facing < 0 ? -1 : 1);
      const from = Vec2.clone(user.center);
      // behind them, or on the other side if a wall or a drop is there
      const side = [back, -back].find((d) => !user.rayGround(t.center, 2, v2(d, 0)) && user.rayGround(v2(t.center.x + d * 1.6, t.center.y), 9)) ?? back;
      teleport(user, standAt(user, v2(t.center.x + side * 1.6, t.center.y)));
      engine.slash(from, Vec2.clone(user.center), '#2546d8');
      engine.spark(from, '#2546d8', 14, { speed: 4, shape: 'smoke', life: 0.5 });
      user.ab.pcd = 0; // the next stab is ready at once
    } } };
}

// Gyra-Smash: every hit of the whirl makes the slam that ends it bigger.
export function gyraSmash(ctx) {
  const { user, engine } = ctx;
  user.spinDir = face(ctx.dir);
  user.addStatus('spin', 1, { speed: 21, arm: false }); // the hammer whirls round the hand: three turns in the second
  user.setWeaponGhost(true);
  let hits = 0, seen = engine.time;
  watch(ctx, 1, () => {
    const last = Math.max(...engine.foesOf(user).map((t) => (t.lastHit?.by === user ? t.lastHit.t : 0)), 0);
    if (last > seen) { seen = last; hits = Math.min(4, hits + 1); }
    return false;
  }, () => {
    user.setWeaponGhost(false);
    if (helpless(user)) return;
    const d = face(user.aim);
    const at = Vec2.add(user.center, v2(d * 1.6, -0.8));
    user.startAct('slash', 0.3, { side: d });
    engine.timer(0.14, () => { if (user.alive) explode(ctx, at, { r: 2.2 + hits * 0.4, damage: hp(7 + hits * 3), push: 80 + hits * 10, color: '#30d8ff', exact: true }); });
  });
}

// Katana Dash's echo: everyone it passed is cut once more, a beat after it ends.
export function delayedCut(ctx, cut) {
  const { user, engine } = ctx;
  engine.timer(0.4, () => {
    for (const t of cut) {
      if (!t.alive || !user.alive) continue;
      const c = Vec2.clone(t.center);
      for (const a of [0.7, 2.3]) { const d = v2(Math.cos(a) * 1.7, Math.sin(a) * 1.7); engine.slash(Vec2.sub(c, d), Vec2.add(c, d), '#ff3c3c'); }
      engine.damage(t, hp(8), { attacker: user, dir: v2(user.facing * 0.3, 1), push: 45, src: 'weapon', exact: true });
    }
  });
}

// Rocket Impulse's second press (arcade.js): a crescent of light.
export const CRESCENT = { speed: 22, r: 0.8, life: 0.65, damage: hp(9), exact: true, push: 65, pierce: true, hitEvery: 2, blockable: false, terrain: 'die', style: 'wave', color: '#2fb4ff' };

// Soul Orb: spends the souls your swings have reaped. Each makes the orb bigger and heals you.
export function soulOrb(ctx) {
  const { user, engine } = ctx;
  const souls = user.statusData.souls ?? 0;
  user.statusData.souls = 0;
  let fed = false;
  const p = shoot(ctx, {
    speed: 33, r: 0.46 + souls * 0.06, life: 4, returnAfter: 0.7, returnSpeed: 36, pierce: true, hitEvery: 0.125, tick: true, damage: hp(4 + souls * 0.6), exact: true, push: 8, style: 'soul', color: '#b48cff', trail: 12, blockable: false, reflectable: false, terrain: 'pass',
    onHit: () => { if (fed || !souls) return; fed = true; engine.heal(user, hp(3 * souls)); },
  });
  zone(ctx, { follow: () => p.pos, r: 1.95, life: 4, style: 'none',
    force: (z, b) => (p.age > 0.7 && p.alive ? Vec2.mul(unit(Vec2.sub(user.weaponTip, b.getPosition())), 40) : null),
    onUpdate: (z) => { if (!p.alive) z.life = 0; } });
}

// Loose Chuck: the long chain cracks like a whip on whoever is at the far end of it.
export function looseChuck(ctx) {
  const { user } = ctx;
  const DUR = 4.5;
  user.addVelocity(Vec2.mul(ctx.dir, 10));
  user.statusData.loose = DUR;
  user.chainRope?.setMaxLength(2.4);
  watch(ctx, DUR, () => false, () => user.chainRope?.setMaxLength(user.chainRest));
}

// ---- Ranged -------------------------------------------------------------------------------------

// Mega Bomb: goes off after 3 s, or when you say so.
export function megaBomb(ctx) {
  const p = shoot(ctx, { speed: 12, gravity: 1.3, r: 0.5, life: 3, solid: true, bounce: 0.3, damage: DMG.min, push: 5, style: 'megabomb', color: '#3cc8ff', terrain: 'bounce', blast: { r: 3.6, damage: 0.165, push: 160, color: '#3cc8ff', hitsOwner: true, selfPush: 60 } });
  return { recast: { name: 'Detonate', life: 3.1, delay: 0.25, ended: () => !p.alive, fire: () => p.expire('set off'), bot: (u, e) => foeWithin(e, u, p.pos, 2.8) } };
}

// Shock-Merang: press again to throw it off again from wherever it is, toward your aim.
export function shockMerang(ctx) {
  const { user } = ctx;
  user.statusData.boomHits = 0;
  const p = throwWeapon2(ctx, { scale: 1.6 });
  user.addStatus('hidden', 3);
  p.life = 3;
  watch(ctx, 3, (w, dt) => {
    w.data.t = (w.data.t ?? 0) - dt;
    if (w.data.t <= 0 && p.alive) { w.data.t = 0.35; explode(ctx, p.pos, { r: 1.6, damage: DMG.low, push: 60, color: '#ffe23c' }); }
    return !p.alive;
  });
  return { recast: { name: 'Bend', life: 3, delay: 0.25, ended: () => !p.alive, bot: (u, e, age) => age > 0.6,
    fire: () => {
      const to = user.cursor ? Vec2.sub(user.cursor, p.pos) : Vec2.sub(p.engine.foeOf(user, p.pos)?.center ?? Vec2.add(p.pos, user.aim), p.pos);
      p.body.setLinearVelocity(Vec2.mul(unit(to), 22));
      p.o.returnAfter = p.age + 0.5;
      p.lastHit.clear();
      p.engine.spark(p.pos, '#ffe23c', 12, { speed: 6, shape: 'streak', life: 0.3 });
    } } };
}

// Arrow Rain: a volley into the sky that comes down on the spot you aimed at.
export function arrowRain(ctx) {
  const { user, engine } = ctx;
  const N = 9, WIDE = 5;
  const spot = aimSpot(ctx);
  for (const a of [-0.12, 0, 0.12]) shoot(ctx, { dir: rot(v2(face(ctx.dir) * 0.15, 1), a), speed: 34, w: 0.7, h: 0.08, life: 0.5, harmless: true, terrain: 'pass', blockable: false, reflectable: false, style: 'arrow' });
  zone(ctx, { pos: spot, r: WIDE / 2, life: 1.3, style: 'rainmark', color: '#ffb02e', affects: 'self' });
  let n = 0;
  watch(ctx, 1.6, (w) => {
    while (n < N && w.age >= 0.6 + n * 0.07) {
      const x = spot.x + (((n * 4) % N) / (N - 1) - 0.5) * WIDE; // (evenly spread, in a jumbled order)
      n++;
      // (from just under a roof, if there is one)
      const roof = user.rayGround(v2(x, spot.y + 0.6), 11.4, v2(0, 1));
      const up = roof ? roof.dist : 12;
      shoot(ctx, { pos: v2(x - up * 0.08, spot.y + up), dir: unit(v2(0.08, -1)), speed: 30, w: 0.7, h: 0.08, life: 1.2, damage: hp(7), exact: true, push: 30, terrain: 'die', style: 'arrow', silent: n % 3 !== 1 });
    }
    return n >= N;
  });
  engine.sound('gust', user.weaponTip);
}

// Flash: three flickers in a row (0.75 s in the light) blind.
export function flash(ctx) {
  const { user, engine } = ctx;
  const seen = new Map(); // fighter → { n, t }
  zone(ctx, { follow: () => user.weaponTip, cone: { dir: () => user.aim, angle: 0.42, range: 7 }, life: 3.2, every: 0.25, style: 'beam', color: '#fff7a0',
    onTouch: (z, t) => {
      const s = seen.get(t) ?? { n: 0, t: z.age };
      s.n = z.age - s.t < 0.3 ? s.n + 1 : 1;
      s.t = z.age;
      seen.set(t, s);
      if (s.n !== 3) return;
      t.addStatus('stun', 1.2);
      engine.damage(t, hp(6), { attacker: user, push: 0, src: 'orb', exact: true });
      engine.feat(user, 'trick');
      say(engine, user, t, 'BLINDED!', '#fff7a0');
    } });
}

// Tornado: blow your own with a Gust and it tears off that way, twice as strong (blowTornado).
export function tornado(ctx) {
  ctx.user.weapon.abilities.find((x) => x.id === 'red').fire(ctx);
  const z = ctx.engine.entities[ctx.engine.entities.length - 1];
  const chase = z.o.onUpdate;
  z.o.onUpdate = (zz, dt) => {
    if (!(zz.blown > 0)) { chase(zz, dt); return; }
    zz.blown -= dt;
    zz.p = Vec2.add(zz.p, Vec2.mul(zz.blowDir, 12 * dt));
  };
  ctx.user.statusData.tornado = z;
}
export function blowTornado(user, p) {
  const z = user.statusData.tornado;
  if (!z?.alive || z.delay > 0 || z.gale || dist(z.p, p.pos) > 2.6) return;
  z.gale = true;
  z.blown = 0.9;
  z.blowDir = unit(p.vel);
  z.o.damage = DMG.low * 1.3;
  z.life = Math.max(z.life, 2.2);
  z.engine.feat(user, 'trick');
  z.engine.label(user, z.p, 'GALE!', '#e8f4ff');
}

// Kunai Fan: press again to teleport to the kunai nearest your aim.
export function kunaiFan(ctx) {
  const { user, engine } = ctx;
  const flying = [-0.4, -0.2, 0, 0.2, 0.4].map((a) => shoot({ ...ctx, tip: user.weaponTip }, {
    dir: rot(ctx.dir, a), speed: 20, gravity: 0.25, w: 0.5, h: 0.1, life: 1.3, damage: DMG.med, push: 25, stick: true, terrain: 'stick', style: 'kunai', color: '#ff3c3c',
    onUpdate: (p) => { if (!p.stuck) p.way = unit(p.vel); },
    blast: { r: 1.3, damage: DMG.low, push: 50, color: '#ff8a3c' },
  }));
  const live = () => flying.filter((p) => p.alive && p.owner === user && p.pos.y > engine.arena.deathY + 1);
  return { recast: { name: 'Flicker', life: 1.4, delay: 0.2, ready: () => live().length > 0, ended: () => !flying.some((p) => p.alive),
    bot: (u, e) => !foeWithin(e, u, u.center, 4.5),
    fire: () => {
      const from = Vec2.clone(user.center);
      const score = (p) => (user.cursor ? -dist(p.pos, user.cursor) : Vec2.dot(unit(Vec2.sub(p.pos, from)), user.aim));
      const p = live().sort((x, y) => score(y) - score(x))[0];
      if (!p) return;
      teleport(user, standAt(user, Vec2.sub(p.pos, Vec2.mul(p.way ?? user.aim, 1))));
      user.addVelocity(v2(0, 6));
      user.ab.pcd = 0;
      engine.slash(from, Vec2.clone(user.center), '#ffd23c');
      engine.spark(from, '#ffffff', 14, { speed: 4, shape: 'smoke', life: 0.5 });
    } } };
}

// Orbit Note: press again to fling it at your aim.
export function orbitNote(ctx) {
  const { user } = ctx;
  const p = shoot(ctx, { speed: 1, r: 0.25, life: 5, damage: 0.083, push: 30, pierce: true, hitEvery: 0.5, hitsProjectiles: true, blockable: false, terrain: 'pass', style: 'note', color: '#3cff6a',
    onUpdate: (q) => { const a = q.age * 4, r = 1.2 + q.age * 0.6; q.body.setTransform(Vec2.add(user.center, v2(Math.cos(a) * r, Math.sin(a) * r)), 0); q.body.setLinearVelocity(v2(0, 0)); } });
  return { recast: { name: 'Crescendo', life: 5, delay: 0.3, ended: () => !p.alive, bot: (u, e, age) => age > 1.5 && foeWithin(e, u, u.center, 10),
    fire: () => {
      const grown = Math.min(1, p.age / 4); // the longer it has circled, the harder it lands
      const to = user.cursor ? unit(Vec2.sub(user.cursor, p.pos)) : unit(Vec2.sub(Vec2.add(user.center, Vec2.mul(user.aim, 9)), p.pos));
      Object.assign(p.o, { onUpdate: null, damage: hp(8 + 8 * grown), exact: true, push: 60 + 40 * grown, hitEvery: 2, trail: 8 });
      p.lastHit.clear();
      p.life = 1;
      p.body.setLinearVelocity(Vec2.mul(to, 26));
    } } };
}

// ---- The old specials ---------------------------------------------------------------------------

// Atom: an enemy who is both shrunk and enlarged splits: Fission.
export function ray(status, other) {
  return (ctx) => {
    const { engine, user } = ctx;
    const green = status === 'shrink';
    shoot(ctx, { speed: 15, r: 0.28, life: 2, damage: green ? DMG.min : DMG.low, push: green ? 5 : 10, style: 'orb', color: green ? '#3cff6a' : '#ff3c3c',
      ...(green ? { onProjectile: (p, o) => { o.scale = 0.5; } } : {}),
      onHit: (p, t) => {
        if (!t.has(other)) { t.addStatus(status, 5); return; }
        t.clearStatus(other);
        const at = Vec2.clone(t.center);
        engine.deferred.push(() => {
          explode(ctx, at, { r: 2.8, damage: hp(24), push: 110, color: '#ffe23c', exact: true });
          engine.feat(user, 'trick', 'trick:fission');
          engine.label(user, at, 'FISSION!', '#ffe23c');
        });
      } });
  };
}

// Meditation without the arm whirling about.
export function meditate(ctx) {
  const { user } = ctx;
  user.addVelocity(v2(0, 14));
  user.addStatus('fly', 3, { speed: 5 });
  zone(ctx, { follow: () => user.center, r: 3.2, life: 3, every: 0.4, damage: hp(4), exact: true, style: 'atomfield', color: '#ff6bd8', projectiles: 'reflect', force: (z, b) => Vec2.mul(unit(Vec2.sub(b.getPosition(), z.pos)), 45) });
}

// Gauntlet: the five stones come up in a shuffled order, each once; then The Snap.
const STONES = 5;
export function nextStone(user) {
  const s = user.statusData;
  if (!s.stones) s.stones = [0, 1, 2, 3, 4].map((i) => [Math.random(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  if (s.stones.length) return s.stones.pop();
  s.stones = null;
  return STONES;
}
export function snap(ctx) {
  const { user, engine } = ctx;
  user.startAct('hold', 0.6, { reach: 1.1 });
  zone(ctx, { follow: () => user.weaponTip, r: (z) => 0.2 + z.age * 1.4, life: 0.55, style: 'orbfill', color: '#ffd23f', affects: 'self' });
  watch(ctx, 0.55, () => helpless(user), (w) => {
    if (helpless(user) || w.life > 0.02) return; // knocked out of it
    engine.flash('#ffffff');
    engine.feat(user, 'trick', 'trick:snap');
    say(engine, user, user, 'SNAP!', '#ffd23f');
    for (const t of engine.foesOf(user)) {
      engine.spark(t.center, '#b89a6a', 30, { speed: 4, dir: 'up', shape: 'dot', life: 1.1, gravity: -0.4 });
      engine.damage(t, Math.min(hp(35), t.hp / 2), { attacker: user, push: 0, src: 'curse', exact: true });
    }
  });
}

// Green Float: everyone near you goes up. Press again to drop the beat, and them.
export function floatBeat(ctx) {
  const { user, engine } = ctx;
  user.addStatus('float', 2.5);
  user.addVelocity(v2(0, 5));
  const z = zone(ctx, { follow: () => user.center, r: 3.4, life: 2.5, every: 0.4, damage: DMG.min, style: 'notes', color: '#3cff6a', force: () => v2(0, 32) });
  return { recast: { name: 'Drop the Beat', life: 2.5, delay: 0.35, ended: () => !z.alive, bot: (u, e, age) => age > 0.9 && foeWithin(e, u, u.center, 3.4),
    fire: () => {
      const foes = engine.foesOf(user).filter((t) => dist(t.center, user.center) < 4);
      z.life = 0;
      user.clearStatus('float');
      engine.addEffect({ kind: 'ring', x: user.center.x, y: user.center.y, r: 4, color: '#3cff6a', life: 0.35, max: 0.35 });
      for (const t of foes) {
        const g = t.rayGround(t.center, 14);
        const up = g ? Math.max(0, g.dist - HIP) : 4; // the higher they were, the harder they land
        t.steerVelocity(v2(0, -28));
        engine.damage(t, hp(8 + Math.min(10, up * 2)), { attacker: user, dir: v2(0, -1), push: 0, src: 'blast', exact: true });
        t.addStatus('stun', 0.4);
      }
    } } };
}

// Magnet Throw: it pulls enemies in. Press again to swap its poles and blast them away.
export function magnetThrow(ctx) {
  const { user, engine } = ctx;
  const s = { pos: null, zones: [], over: false };
  throwWeapon(ctx, { speed: 14, r: 0.35, life: 0.6, hide: 2, damage: DMG.low, push: 10, terrain: 'die', unhideOnExpire: false,
    onExpire: (p, r, pos) => {
      if (r === 'claimed') { s.over = true; user.clearStatus('hidden'); return; }
      s.pos = pos;
      s.zones = [
        zone(ctx, { pos, r: 4, life: 4, every: 0.4, damage: DMG.low * 0.8, style: 'magnetfield', color: '#ff3c3c', force: (z, b) => Vec2.mul(unit(Vec2.sub(pos, b.getPosition())), 50) }),
        zone(ctx, { pos, r: 0.4, life: 4, style: 'magnet', color: '#ff3c3c' }),
      ];
    } });
  return { recast: { name: 'Swap Poles', life: 4.6, delay: 0.2, ready: () => s.zones[0]?.alive, ended: () => s.over || (s.zones.length && !s.zones[0].alive),
    bot: (u, e, age) => age > 1.6 && foeWithin(e, u, s.pos, 3),
    fire: (c) => {
      for (const z of s.zones) z.life = 0;
      user.clearStatus('hidden');
      engine.label(user, s.pos, 'REPEL!', '#6ba8ff');
      explode(c, s.pos, { r: 4, damage: hp(10), push: 130, color: '#3c8cff', exact: true });
    } } };
}

// Umbrella Layer: opened wide toward your aim. It stops shots and shoves people; press again to snap
// it shut in a burst of water, bigger for every shot it stopped.
export function openUmbrella(ctx) {
  const { user } = ctx;
  let stopped = 0;
  user.setWeaponPhase(true); // (the canopy shoves by itself; a solid one this big would catch on the floor)
  user.setWeaponScale(1, 2.2); // wide, not longer
  const at = () => user.weaponTip;
  const z = zone(ctx, { follow: at, r: 2, life: 2.5, every: 0.3, damage: DMG.min, push: 25, style: 'ring', color: '#ff6bd8',
    projectiles: (zz, p) => { stopped++; p.expire('blocked'); zz.engine.spark(p.pos, '#5cb8ff', 5); },
    force: () => Vec2.mul(user.aim, 45) });
  watch(ctx, 2.6, () => !z.alive, () => { user.setWeaponPhase(false); user.setWeaponScale(1); });
  return { recast: { name: 'Cloudburst', life: 2.5, delay: 0.3, ended: () => !z.alive, bot: (u, e, age) => age > 1.2 && foeWithin(e, u, u.center, 7),
    fire: (c) => {
      const k = Math.min(5, stopped);
      z.life = 0;
      shoot({ ...c, tip: at(), dir: user.aim }, { speed: 18, r: 1 + k * 0.08, life: 0.7, damage: hp(13 + 3 * k), exact: true, push: 80 + 8 * k, pierce: true, hitEvery: 2, blockable: false, terrain: 'die', style: 'wave', color: '#5cb8ff' });
      if (!user.footing) user.addVelocity(Vec2.mul(user.aim, -8));
    } } };
}

// ---- Passives -----------------------------------------------------------------------------------

const mine = (owner, i) => i.attacker === owner;
const swung = (i) => i.melee; // the weapon itself landed
const bonus = (owner, engine, t, n, o = {}) => engine.damage(t, hp(n), { attacker: owner, push: 0, src: 'ambush', exact: true, ...o });

// Is the swing under way passing through p?
const swings = (user, p, r) => user.attackLive && dist(user.weaponTip, p) < r;

export const TRICKS = {
  boxingGloves: {
    passiveDesc: 'One-Two: every fourth punch you land in a row is an uppercut, for 6 extra damage and a big launch.',
    onDealt(u, engine, i) {
      if (!swung(i)) return;
      const s = u.statusData;
      s.jabs = engine.time - (s.jabAt ?? -9) < 1.5 ? s.jabs + 1 : 1;
      s.jabAt = engine.time;
      if (s.jabs < 4) return;
      s.jabs = 0;
      engine.feat(u, 'trick', 'trick:uppercut');
      say(engine, u, i.target, 'UPPERCUT!', '#ffd23c');
      bonus(u, engine, i.target, 6, { dir: v2(u.facing * 0.25, 1), push: 190 });
    },
  },
  dualSaber: {
    passiveDesc: 'Conductor: your sabers deal 50% more to enemies your lightning is stunning.',
    onDealt(u, engine, i) { if (i.src === 'lightning') i.target.conducts = engine.time + 1.2; },
    damageMul: (u, engine, i) => (swung(i) && i.target.conducts > engine.time ? 1.5 : 1),
  },
  iceCream: {
    passiveDesc: 'Shatter: hit your own Ice Mountain with the cone to break it into shards that fly where you aim, 5 damage each, and slow.',
    step(u, engine) {
      const list = u.statusData.mountains;
      if (!list?.length) return;
      u.statusData.mountains = list.filter((m) => m.wall.alive);
      for (const m of u.statusData.mountains) {
        const c = m.wall.body.getWorldPoint(v2(0, 2));
        if (!swings(u, c, 2.6)) continue;
        m.wall.expire();
        engine.feat(u, 'trick');
        m.zone.life = 0;
        engine.blast(c, 1.6, '#bff4ff');
        const ctx = { engine, user: u, dir: Vec2.clone(u.aim), tip: Vec2.clone(c) };
        for (let k = 0; k < 7; k++) shoot(ctx, { pos: Vec2.clone(c), dir: rot(u.aim, (k - 3) * 0.14), speed: 20 + (k % 3) * 2, w: 0.6, h: 0.16, life: 0.8, damage: hp(5), exact: true, push: 30, style: 'icespike', color: '#bff4ff', silent: k > 0, onHit: (p, t) => t.addStatus('slow', 1.2) });
      }
    },
  },
  lance: {
    passiveDesc: 'Joust: the faster you\'re moving at your target, the harder you hit, up to 40% more. Parry: a melee hit from the side the lance points at is blocked, and the attacker is bumped back (once every 6 s).',
    damageMul(u, engine, i) {
      if (!swung(i)) return 1;
      const v = Vec2.dot(u.massVelocity(), unit(Vec2.sub(i.target.center, u.center)));
      return 1 + 0.4 * clamp((v - 3) / 10, 0, 1);
    },
  },
  nunchucks: {
    passiveDesc: 'Flow: each hit in a row makes your swings faster, up to 30%. It fades after 1.6 s without one, or when you\'re hit.',
    step(u, engine, dt) {
      const s = u.statusData;
      s.loose = Math.max(0, (s.loose ?? 0) - dt);
      if (s.flow && (s.flowT -= dt) <= 0) s.flow = 0;
      if (s.flow >= 5 && engine.stepCount % 6 === 0) engine.spark(u.weaponTip, '#ff8a3c', 1, { speed: 2, shape: 'star', life: 0.3 });
    },
    onDealt(u, engine, i) {
      if (!swung(i)) return;
      const s = u.statusData;
      s.flow = Math.min(5, (s.flow ?? 0) + 1);
      s.flowT = 1.6;
      if (s.flow === 5 && !s.flowing) say(engine, u, u, 'FLOW!', '#ff8a3c');
      s.flowing = s.flow === 5;
    },
    onHurt(u) { u.statusData.flow = 0; },
    damageMul: (u, engine, i) => (swung(i) && u.statusData.loose > 0 && dist(i.target.center, u.center) > 3.2 ? 1.5 : 1), // Loose Chuck's crack
  },
  pickaxe: {
    passiveDesc: 'Batter Up: hit your own block with the pick to send it flying where you aim. TNT explodes on whatever it meets; the others deal 12.',
    step(u, engine) {
      for (const b of u.statusData.blocks ?? []) if (b.alive && !b.batted && swings(u, b.pos, 1.9)) batBlock(u, engine, b);
    },
  },
  rapier: {
    passiveDesc: 'Riposte: after an En Garde! parry, your next Lunge within 2.5 s deals double.',
    damageMul: (u, engine, i) => (swung(i) && u.statusData.riposte > engine.time ? 2 : 1),
    onDealt(u, engine, i) {
      if (!swung(i) || !(u.statusData.riposte > engine.time)) return;
      u.statusData.riposte = 0;
      engine.feat(u, 'trick');
      say(engine, u, i.target, 'RIPOSTE!', '#3cff6a');
    },
  },
  scythe: {
    passiveDesc: 'Reaper: every Reap that lands keeps a soul, up to 4. Soul Orb spends them: each makes it bigger and stronger, and heals you 3 if it hits.',
    onDealt(u, engine, i) {
      if (!swung(i) || (u.statusData.souls ?? 0) >= 4) return;
      u.statusData.souls = (u.statusData.souls ?? 0) + 1;
      engine.spark(i.target.center, '#b48cff', 8, { speed: 3, dir: 'up', shape: 'dot', life: 0.7, gravity: -0.5 });
      say(engine, u, u, u.statusData.souls === 4 ? '4 SOULS!' : `SOUL ${u.statusData.souls}`, '#b48cff');
    },
  },
  paintBrush: {
    passiveDesc: 'Wet Paint: paint sticks to enemies for 4 s. Hit a painted enemy with the brush and it bursts for 7 extra damage.',
    onDealt(u, engine, i) {
      const t = i.target;
      if (i.src === 'paint') { t.wetPaint = engine.time + 4; return; }
      if (!swung(i) || !(t.wetPaint > engine.time)) return;
      t.wetPaint = 0;
      const c = t.center;
      ['#ff3c8c', '#ffd23c', '#3cd8ff', '#3cff6a'].forEach((col) => engine.spark(c, col, 8, { speed: 8, shape: 'dot', life: 0.6 }));
      engine.feat(u, 'trick', 'trick:splat');
      say(engine, u, t, 'SPLAT!', '#ff3c8c');
      bonus(u, engine, t, 7, { push: 40, dir: Vec2.clone(u.aim) });
    },
  },
  snowflake: {
    passiveDesc: 'Deep Freeze: three Ice Shards within 3 s freeze an enemy solid for 0.7 s. Ice that hits a frozen enemy deals 3 more.',
    onDealt(u, engine, i) {
      const t = i.target;
      if (i.src !== 'icespike' || !t.alive) return;
      if (t.has('freeze')) { bonus(u, engine, t, 3); return; }
      const c = t.chill;
      t.chill = c && engine.time - c.t < 3 && c.by === u ? { n: c.n + 1, t: c.t, by: u } : { n: 1, t: engine.time, by: u };
      if (t.chill.n < 3) return;
      t.chill = null;
      t.addStatus('freeze', 0.7);
      engine.feat(u, 'trick');
      say(engine, u, t, 'FROZEN!', '#8fe8ff');
    },
  },
  wrench: {
    passiveDesc: 'Engineer: hit your own turret with the wrench to upgrade it, up to level 3. Each level shoots faster. At level 3 it repairs instead.',
    step(u, engine, dt) {
      for (const t of u.statusData.turrets ?? []) {
        if (!t.alive) continue;
        const d = t.data, lv = d.level ?? 1;
        d.cd = (d.cd ?? 1.5) - dt * (lv - 1) * 0.6;
        d.work = Math.max(0, (d.work ?? 0) - dt);
        if (d.work > 0 || !(swings(u, t.pos, 1.8) || (u.attackLive && dist(u.center, t.pos) < 1.8))) continue;
        d.work = 0.6; // once a swing
        engine.spark(t.pos, '#ffb02e', 12, { speed: 6, shape: 'streak', life: 0.4 });
        engine.sound('clash', t.pos);
        if (lv < 3) { engine.feat(u, 'trick', 'trick:turret'); d.level = lv + 1; d.size = 1 + 0.18 * lv; t.hp = t.maxHp; engine.label(u, t.pos, `LEVEL ${d.level}!`, '#ffb02e'); }
        else if (t.hp < t.maxHp) { t.hp = t.maxHp; engine.label(u, t.pos, 'REPAIRED!', '#ffb02e'); }
      }
    },
  },
};

// Pickaxe: a block knocked loose flies along the aim until it meets a wall.
function batBlock(u, engine, b) {
  const SPEED = 17, dir = Vec2.clone(u.aim), half = b.w / 2;
  const ctx = { engine, user: u, dir, tip: b.pos };
  b.batted = true;
  b.life = b.style === 'tnt' ? Math.max(b.life, 1.2) : Math.min(b.life, 1.6);
  b.body.setType('kinematic');
  b.body.setLinearVelocity(Vec2.mul(dir, SPEED));
  b.o.onUpdate = () => {
    if (!u.rayGround(Vec2.add(b.pos, Vec2.mul(dir, half * 1.45)), 0.45, dir)) return;
    if (b.style === 'tnt') { b.expire(); return; }
    b.body.setLinearVelocity(v2(0, 0));
    b.o.onUpdate = null;
  };
  if (b.style !== 'tnt') zone(ctx, { follow: () => b.pos, r: half + 0.55, life: 1.2, once: true, damage: hp(12), exact: true, push: 95, style: 'none', onUpdate: (z) => { if (!b.alive || !b.o.onUpdate) z.life = 0; } });
  engine.feat(u, 'trick');
  engine.label(u, b.pos, 'BATTER UP!', '#ffd23f');
  engine.sound('clash', b.pos);
}

// Add the passives to the weapon definitions (they only act in arcade mode, for the real fighters).
export function applyTricks(weapons) {
  for (const [key, t] of Object.entries(TRICKS)) {
    const def = weapons[key];
    if (t.passiveDesc) def.passiveDesc = t.passiveDesc;
    if (t.step) def.step = (u, engine, dt, input) => { if (u.arcade) t.step(u, engine, dt, input); };
    if (t.onHurt) def.onHurt = (u, engine, i) => { if (u.arcade) t.onHurt(u, engine, i); };
    if (t.onDealt) def.onDealt = (u, engine, i) => { if (u.arcade) t.onDealt(u, engine, i); };
    if (t.damageMul) def.damageMul = (u, engine, i) => (u.arcade && mine(u, i) ? t.damageMul(u, engine, i) : 1);
  }
}
