import { Vec2 } from 'planck';
import { Projectile, areaOverTime, barrier, explode, shoot, spread, summon, teleport, throwWeapon, unit, v2, watch, zone } from '../fx.js';
import { grip, held, hit, main } from './shapes.js';

// The Olympus set (v36): nine new weapons, one each for nine Olympians, not originals (so not on
// CLASSIC_KEYS). Like the Bloodlust set, each is a weapon definition (classic one-button play)
// plus the ability functions its arcade kit uses (weapons/arcade.js). Damage is in exact HP.
//   Javelin        Zeus        ranged   Spark Bolt (jumps to a second enemy), Skyfall, Thunderclap
//   Medusa Shield  Athena      melee    Shield Bash, Gorgon's Gaze, Owl Sentinel
//   Sun Disc       Apollo      ranged   Disc Throw, Sunbeam, Hymn of Healing
//   Moonblades     Artemis     melee    Double Slash, Moonlit Hunt, Crescent Snare
//   Forge Hammer   Hephaestus  melee    Slam, Anvil Drop, Molten Forge
//   Peacock Fan    Hera        ranged   Feather Darts, Hundred Eyes, Peacock's Pride
//   Mirror         Aphrodite   ranged   Heart Bolt, Enchant, Reflection
//   Golden Sickle  Demeter     melee    Slash, Entangling Grain, Reap
//   Goblet         Dionysus    ranged   Grape Lob, Wine Flood, Maenad Frenzy
// Passives use the weapon-level hooks: step (every step), onTakedown (K.O. or assist), and (v36)
// damageMul / onHurt / onDealt (engine.damage, see there).

export const OLYMPUS_COLOR = '#e8c15a'; // the set's label colour (marble gold)

const hp = (n) => n / 100;
const dist = (a, b) => Vec2.distance(a, b);
const byDistance = (from) => (a, b) => dist(a.center, from) - dist(b.center, from);
const face = (v) => (v.x < 0 ? -1 : 1);
// Per-fighter state for the set's abilities (a fresh fighter each round starts clean).
const st = (user) => (user.olympus ??= {});
// Heal without a floating number (regeneration ticks).
export function quietHeal(engine, t, amount) {
  if (!t?.alive || t.hp >= 1) return;
  t.hp = Math.min(1, t.hp + amount);
  engine.onEvent({ type: 'hit', hp: engine.players.map((q) => q.hp) });
}
// Is `from` in front of `target` (the side the target faces)?
const inFrontOf = (target, from) => Math.sign(from.x - target.center.x) === (target.facing < 0 ? -1 : 1);

// The spot an aimed ability lands on: the nearest enemy roughly where you aim (within 30°),
// otherwise 10 units along the aim; then dropped to the floor under it when there is one.
// (v37) With a mouse the enemy nearest the cursor counts, and with nobody near it, the cursor itself.
export function aimSpot(ctx, range = 24) {
  const { user } = ctx;
  const foe = aimFoe(ctx, range);
  const p = foe ? Vec2.clone(foe.center) : user.cursor ? Vec2.clone(user.cursor) : Vec2.add(user.center, Vec2.mul(unit(ctx.dir), 10));
  const ground = user.rayGround(v2(p.x, p.y + 0.5), 30, v2(0, -1));
  return ground ? Vec2.clone(ground.point) : p;
}
// The enemy being aimed at: near the cursor, or else the nearest within 30° of the aim.
export function aimFoe(ctx, range = 24) {
  const { user, engine } = ctx;
  const from = user.center, dir = unit(ctx.dir), cur = user.cursor;
  const near = engine.foesOf(user).filter((t) => dist(t.center, from) < range && !t.has('veil'));
  return (cur && near.filter((t) => dist(t.center, cur) < 5).sort(byDistance(cur))[0])
    ?? near.filter((t) => Vec2.dot(unit(Vec2.sub(t.center, from)), dir) > Math.cos(0.52)).sort(byDistance(from))[0] ?? null;
}

// A strike that marks its target first (v37: Skyfall, Uproot). The mark chases the enemy you aimed at
// along the ground, a little ahead of where they're running, then locks `lock` seconds before it
// lands. Standing still or running straight gets you hit; to escape, keep changing direction so the
// mark locks in the wrong place (reacting to the lock alone is usually too late).
// over: the mark may hang over a pit (a strike from the sky). onFire(pos) when it lands.
export function trackStrike(ctx, { r, delay, lock, style, color, chase = 17, over = false, onFire }) {
  const { user, engine } = ctx;
  const pos = aimSpot(ctx);
  const foe = aimFoe(ctx);
  let locked = false;
  zone(ctx, { follow: () => pos, r, life: delay, style, color, affects: 'self' });
  watch(ctx, delay, (w, dt) => {
    if (w.age >= delay - lock) {
      if (!locked) {
        locked = true;
        engine.addEffect({ kind: 'ring', x: pos.x, y: pos.y + 0.1, r: r * 1.3, color: '#ffffff', flat: true, life: 0.2, max: 0.2 });
        engine.spark(pos, color, 8, { speed: 5, dir: 'up', life: 0.3 });
      }
      return false;
    }
    if (!foe?.alive || foe.has('veil')) return false;
    const lead = Math.max(-3.5, Math.min(3.5, foe.parts.torsoLower.body.getLinearVelocity().x * lock));
    const x = pos.x + Math.max(-chase * dt, Math.min(chase * dt, foe.center.x + lead - pos.x));
    const g = user.rayGround(v2(x, foe.center.y + 0.5), 30, v2(0, -1));
    if (g) { pos.x = x; pos.y = g.point.y; } else if (over) { pos.x = x; pos.y = foe.center.y - 2.3; }
    return false;
  }, () => { if (user.alive) onFire(Vec2.clone(pos)); });
}

// ---- Javelin (Zeus) ----------------------------------------------------------------------------

const ZEUS = '#8fd8ff';
const CHAIN_RANGE = 6;

// Spark Bolt: a fast bolt of lightning (8; 10 while you're in the air) that jumps on to the
// nearest other enemy within reach of the one it hits.
export function sparkBolt(ctx) {
  const { user, engine } = ctx;
  const dmg = hp(ctx.grounded === false ? 10 : 8); // King of the Sky
  shoot(ctx, {
    speed: 32, r: 0.13, life: 0.45, damage: dmg, exact: true, push: 14, style: 'spark', color: ZEUS, trail: 5,
    onHit: (p, t) => {
      const next = engine.foesOf(user).filter((f) => f !== t && dist(f.center, t.center) < CHAIN_RANGE).sort(byDistance(t.center))[0];
      if (!next) return;
      zone(ctx, { seg: [Vec2.clone(t.center), Vec2.clone(next.center)], width: 0.1, life: 0.2, style: 'bolt', color: ZEUS });
      engine.damage(next, dmg, { attacker: user, dir: unit(Vec2.sub(next.center, t.center)), push: 10, src: 'spark', exact: true });
    },
  });
}

const SKYFALL_R = 2.2;

// Skyfall: mark the enemy you aim at (or the spot); 0.8 s later lightning strikes it from the sky
// (30, 0.8 s stun). The bolt hits everyone in its path, so jumping over the mark is no escape.
export function skyfall(ctx) {
  const { user, engine } = ctx;
  trackStrike(ctx, {
    r: SKYFALL_R, delay: 0.8, lock: 0.45, style: 'skymark', color: ZEUS, over: true,
    onFire: (spot) => {
      zone(ctx, { seg: [v2(spot.x + 0.4, spot.y + 22), Vec2.clone(spot)], width: 0.3, life: 0.25, style: 'bolt', color: ZEUS });
      engine.blast(spot, SKYFALL_R, '#dff4ff');
      engine.hitStop(3);
      for (const t of engine.foesOf(user)) {
        // judged by the body, not an outstretched arm, so what looks like a dodge is one
        const c = t.center, high = c.y - spot.y;
        if (Math.abs(c.x - spot.x) > SKYFALL_R - 0.1 || high < -1 || high > 22) continue;
        engine.damage(t, hp(30), { attacker: user, dir: high < 5 ? unit(v2((c.x - spot.x) * 0.5, 1)) : v2(0, -1), push: 60, src: 'blast', exact: true });
        t.addStatus('stun', 0.8);
      }
      engine.addEffect({ kind: 'flash', color: '#dff4ff', life: 0.15, max: 0.15 });
    },
  });
}

const PLANT_TIME = 3;

// Thunderclap: throw the javelin. Where it lands it stands for 3 s, zapping enemies near it
// (5 every 0.5 s). Use it again meanwhile to teleport to it in a clap of thunder (10).
export function thunderclap(ctx) {
  const { user, engine } = ctx;
  const s = st(user);
  const jav = s.javelin;
  if (jav?.zone) {
    const to = jav.zone.pos;
    zone(ctx, { seg: [Vec2.clone(user.center), Vec2.clone(to)], width: 0.2, life: 0.25, style: 'bolt', color: ZEUS });
    teleport(user, Vec2.add(to, v2(0, 2.2)));
    explode(ctx, to, { r: 2.4, damage: hp(10), exact: true, push: 55, color: ZEUS });
    s.javelin = null;
    jav.zone.life = 0;
    user.clearStatus('hidden');
    return { cooldown: 6 };
  }
  if (jav) return { cooldown: 0.3 }; // still in the air
  const mine = { zone: null };
  s.javelin = mine;
  user.startAct('throw', 0.22);
  const plant = (pos) => {
    if (s.javelin !== mine) return;
    mine.zone = zone(ctx, {
      pos, r: 3.2, life: PLANT_TIME, every: 0.5, damage: hp(5), exact: true, push: 6, style: 'stormjavelin', color: ZEUS,
      onEnd: () => {
        if (s.javelin !== mine) return; // recalled
        s.javelin = null;
        user.clearStatus('hidden');
        // not recalled: the rest of the 6 s cooldown, and a fresh roll for the next special
        if (user.ab) { user.ab.cd = Math.max(user.ab.cd, 2.5); user.ab.cdMax = 6; user.ab.next = Math.floor(Math.random() * 2); }
      },
    });
  };
  // Safety: a javelin that leaves the map without landing still plants (where you stand), so the
  // weapon always comes back.
  engine.timer(1.4, () => { if (!mine.zone && s.javelin === mine) plant(Vec2.clone(user.center)); });
  throwWeapon(ctx, {
    speed: 30, gravity: 0.35, r: 0.3, life: 1.1, hide: 30, damage: hp(12), exact: true, push: 40, terrain: 'die', unhideOnExpire: false,
    reflectable: false, blockable: false,
    onExpire: (p, reason, pos) => plant(reason === 'claimed' ? Vec2.clone(user.center) : pos),
  });
  return { cooldown: 0.3 };
}

// ---- Medusa Shield (Athena) --------------------------------------------------------------------

const ATHENA = '#7dffb0';
const GAZE_RANGE = 8, GAZE_ANGLE = 0.6;

// Gorgon's Gaze: Medusa's eyes flash. Enemies in a cone in front of you who are looking your way
// turn to stone for 1.2 s, held where they stand.
export function gorgonGaze(ctx) {
  const { user, engine } = ctx;
  const c = user.headPos;
  const dir = unit(ctx.dir);
  zone(ctx, { pos: Vec2.clone(c), cone: { dir, angle: GAZE_ANGLE, range: GAZE_RANGE }, life: 0.35, style: 'gaze', color: ATHENA });
  for (const t of engine.foesOf(user)) {
    const d = Vec2.sub(t.center, c);
    if (d.length() > GAZE_RANGE + 1 || Vec2.dot(unit(d), dir) < Math.cos(GAZE_ANGLE)) continue;
    if (!inFrontOf(t, c)) { engine.label(t, t.headPos, 'Looked away!', '#cfd6dd'); continue; }
    const target = t;
    const anchor = Vec2.clone(target.center);
    target.addStatus('stun', 1.2);
    engine.label(target, target.headPos, 'Petrified!', '#cfd6dd');
    zone(ctx, {
      follow: () => target.center, r: 1.6, life: 1.2, style: 'petrify', color: '#9aa3ad', affects: 'self',
      onUpdate: (z) => {
        if (!target.alive) { z.life = 0; return; }
        target.setVelocity(Vec2.mul(Vec2.sub(anchor, target.center), 5)); // a statue stays put
      },
    });
  }
}

// Owl Sentinel: Athena's owl circles you for 5 s and takes the first 2 enemy shots, then dives at
// the nearest enemy (15).
export function owlSentinel(ctx) {
  const { user, engine } = ctx;
  const prev = st(user).owl;
  if (prev?.alive) prev.expire();
  st(user).owl = summon(ctx, {
    pos: Vec2.add(user.center, v2(0, 2.5)), style: 'owl', r: 0.6, hp: 2, life: 5, color: '#c9a86a',
    onUpdate(s) {
      if (!user.alive) { s.life = 0; return; }
      const a = s.age * 3.2;
      const want = Vec2.add(user.center, v2(Math.cos(a) * 2.4, 0.5 + Math.sin(a) * 0.7)); // (round the body, under the HP bar)
      s.v = Vec2.mul(Vec2.sub(want, s.pos), 10);
      for (const e of engine.entities) {
        if (!(e instanceof Projectile) || !e.alive || engine.allied(e.owner, user) || dist(e.pos, s.pos) > 1.5) continue;
        e.expire('blocked');
        engine.spark(e.pos, '#ffe8a8', 8, { speed: 5, shape: 'star', life: 0.4 });
        s.hurt(1);
        if (!s.alive) break;
      }
    },
    // (deferred: a melee hit can pop the owl inside a contact callback, where the world is locked)
    onExpire: (s) => engine.deferred.push(() => {
      if (!user.alive) return;
      const prey = engine.foesOf(user).filter((t) => dist(t.center, s.pos) < 16).sort(byDistance(s.pos))[0];
      if (!prey) return;
      shoot(ctx, {
        pos: Vec2.clone(s.pos), dir: unit(Vec2.sub(prey.center, s.pos)), speed: 20, homing: 8, r: 0.45, life: 1.3,
        damage: hp(15), exact: true, push: 45, style: 'owl', color: '#c9a86a', reflectable: false, blockable: false,
      });
    }),
  });
}

// Passive, Strategist: shots that hit you from the side you face lose half their damage.
function strategist(owner, engine, i) {
  if (i.target !== owner || !i.proj || !i.point || !inFrontOf(owner, i.point)) return 1;
  engine.spark(i.point, '#ffe8a8', 5, { speed: 4, shape: 'star', life: 0.3 });
  return 0.5;
}

// ---- Sun Disc (Apollo) -------------------------------------------------------------------------

const APOLLO = '#ffc93c';

// Disc Throw: the disc flies out and curves back to you: 10 on the way out, 5 on the way back.
export function discThrow(ctx) {
  const { user, engine } = ctx;
  user.startAct('throw', 0.2);
  throwWeapon(ctx, {
    speed: 24, spin: 18, r: 0.4, life: 1.6, hide: 1.6, returnAfter: 0.4, returnSpeed: 24, damage: 0, push: 0, pierce: true, reflectable: false,
    onHit: (p, t) => {
      const back = p.age > p.o.returnAfter;
      engine.damage(t, hp(back ? 5 : 10), { attacker: user, dir: unit(p.vel), push: back ? 15 : 30, src: 'sundisc', exact: true });
      engine.spark(p.pos, APOLLO, 6, { speed: 4, shape: 'star', life: 0.3 });
    },
  });
}

// Sunbeam: half a second to gather the sun, then a beam across the whole map for 1 s, through
// walls (25 in all).
export function sunbeam(ctx) {
  const { user, engine } = ctx;
  user.addStatus('glide', 0.5);
  zone(ctx, { follow: () => user.weaponTip, r: 0.9, life: 0.5, style: 'suncharge', color: APOLLO, affects: 'self' });
  watch(ctx, 0.5, () => { user.setVelocity(v2(0, 0)); return false; }, () => {
    if (!user.alive) return;
    const dir = unit(user.aim);
    const from = Vec2.clone(user.weaponTip);
    zone(ctx, { seg: [from, Vec2.add(from, Vec2.mul(dir, 60))], width: 0.6, life: 0.95, every: 0.1, damage: hp(2.5), exact: true, push: 6, style: 'sunbeam', color: APOLLO });
    engine.sound('shot', from, { style: 'laser', color: APOLLO });
  });
}

const HYMN_R = 6;

// Hymn of Healing: a golden ring of music heals you and allies near you (20) and hurts enemies
// in it (10).
export function hymn(ctx) {
  const { user, engine } = ctx;
  const c = Vec2.clone(user.center);
  zone(ctx, { pos: c, r: HYMN_R, life: 0.7, style: 'hymn', color: APOLLO, affects: 'self' });
  for (const f of engine.fighters) {
    if (!f.alive || dist(f.center, c) > HYMN_R) continue;
    if (engine.allied(f, user)) engine.heal(f, hp(20));
    else engine.damage(f, hp(10), { attacker: user, dir: unit(Vec2.sub(f.center, c)), push: 30, src: 'note', exact: true });
  }
}

// Passive, Daylight: you and allies near you regenerate 1 HP every second.
function daylight(user, engine, dt) {
  const s = st(user);
  s.sunT = (s.sunT ?? 0) + dt;
  if (s.sunT < 1) return;
  s.sunT -= 1;
  for (const f of engine.players) if (f.alive && engine.allied(f, user) && dist(f.center, user.center) < HYMN_R) quietHeal(engine, f, hp(1));
}

// ---- Moonblades (Artemis) ----------------------------------------------------------------------

const ARTEMIS = '#c4d4ff';

// Moonlit Hunt: fade almost invisible for 3 s. Your first hit out of hiding deals 15 more and
// stuns for 0.6 s.
export function moonlitHunt(ctx) {
  const { user, engine } = ctx;
  user.addStatus('veil', 3);
  engine.spark(user.center, ARTEMIS, 16, { speed: 4, shape: 'star', life: 0.6 });
}

// Crescent Snare: throw a spinning crescent that pins the enemy it hits for 1 s (10).
export function crescentSnare(ctx) {
  const { engine } = ctx;
  shoot(ctx, {
    speed: 24, r: 0.32, life: 0.8, spin: 16, damage: hp(10), exact: true, push: 12, style: 'crescent', color: ARTEMIS,
    onHit: (p, t) => { t.addStatus('bind', 1); engine.label(t, t.headPos, 'Snared!', ARTEMIS); },
  });
}

// Passive, Huntress (and the ambush out of Moonlit Hunt).
function artemisDamage(owner, engine, i) {
  if (i.attacker !== owner || i.target === owner || !i.target || inFrontOf(i.target, owner.center)) return 1;
  return 1.5; // from behind
}
function ambush(owner, engine, i) {
  if (!owner.has('veil') || i.src === 'ambush' || i.target === owner) return;
  owner.clearStatus('veil');
  if (!i.target.alive) return;
  i.target.addStatus('stun', 0.6);
  engine.damage(i.target, hp(15), { attacker: owner, push: 20, src: 'ambush', exact: true, label: 'AMBUSH!' });
}

// ---- Forge Hammer (Hephaestus) -----------------------------------------------------------------

const HEPH = '#ff7a2a';

// Anvil Drop: an anvil falls on the spot you aim at (25, 1 s stun) and stays 4 s as a block.
export function anvilDrop(ctx) {
  const { user, engine } = ctx;
  const spot = aimSpot(ctx);
  zone(ctx, { pos: spot, r: 1.4, life: 0.55, style: 'anvilmark', color: HEPH });
  let landed = false;
  const land = (pos) => {
    if (landed) return;
    landed = true;
    explode(ctx, pos, { r: 2.4, damage: hp(25), exact: true, push: 70, color: HEPH, status: { stun: 1 } });
    barrier(ctx, { pos: v2(spot.x, spot.y + 0.6), w: 2.2, h: 1.2, life: 4, hp: 8, style: 'anvil', color: '#3a3d46' });
    engine.sound('hit', pos, { v: 0.3, kind: 'heavy' });
  };
  shoot(ctx, {
    pos: v2(spot.x, spot.y + 16), dir: v2(0, -1), speed: 30, gravity: 1, r: 0.6, life: 2, damage: 0, push: 0, terrain: 'pass',
    style: 'anvil', color: '#3a3d46', reflectable: false, blockable: false,
    onUpdate: (p) => { if (p.pos.y <= spot.y + 0.7) p.expire('terrain'); },
    onExpire: (p, reason, pos) => { if (reason !== 'claimed') land(pos); },
  });
}

// Molten Forge: slam the ground; molten cracks run out to both sides, burning anyone on them
// (15 over 1.5 s).
export function moltenForge(ctx) {
  const { user, engine } = ctx;
  const ground = user.rayGround(user.center, 8, v2(0, -1));
  const g = ground ? ground.point : user.endPoint('shinL');
  const y = g.y + 0.35;
  user.startAct('slash', 0.25, { side: face(ctx.dir) });
  areaOverTime(ctx, { seg: [v2(g.x - 7, y), v2(g.x + 7, y)], width: 1, total: 15, duration: 1.5, ticks: 6, style: 'magma', color: HEPH });
  engine.spark(v2(g.x, y), HEPH, 18, { speed: 7, dir: 'up', life: 0.6 });
  engine.addEffect({ kind: 'ring', x: g.x, y, r: 3, color: HEPH, life: 0.35, max: 0.35 });
}

// Passive, Tempered: less knockback (kit.kbTaken), and enemies who hit you up close get burnt (3).
function tempered(owner, engine, i) {
  if (!i.melee || !i.attacker || i.attacker === owner || !i.attacker.alive) return;
  const s = st(owner);
  if ((s.burnAt ?? -1) > engine.time) return;
  s.burnAt = engine.time + 0.3;
  engine.damage(i.attacker, hp(3), { attacker: owner, push: 0, src: 'burn', exact: true });
  engine.spark(i.attacker.center, HEPH, 6, { speed: 3, dir: 'up', life: 0.5 });
}

// ---- Peacock Fan (Hera) ------------------------------------------------------------------------

const HERA = '#2fd0b8';

// Feather Darts: a spread of three feathers, 4 each.
export function featherDarts(ctx) {
  spread(ctx, 3, 16, { speed: 26, w: 0.5, h: 0.12, life: 0.5, damage: hp(4), exact: true, push: 10, style: 'feather', color: HERA });
}

// Hundred Eyes: every enemy is watched for 5 s and takes 25% more damage from you and your side.
export function hundredEyes(ctx) {
  const { user, engine } = ctx;
  for (const t of engine.foesOf(user)) {
    const target = t;
    target.heraEyes = { by: user, until: engine.time + 5 };
    engine.label(target, target.headPos, 'Watched!', HERA);
    zone(ctx, { follow: () => target.center, r: 1, life: 5, style: 'eyes', color: HERA, affects: 'self', onUpdate: (z) => { if (!target.alive) z.life = 0; } });
  }
  engine.addEffect({ kind: 'ring', x: user.center.x, y: user.center.y, r: 6, color: HERA, life: 0.45, max: 0.45 });
}

// Send enemy shots back at whoever fired them (Peacock's Pride, Mirror's Reflection).
function reflector(user, engine, label) {
  return (z, e) => {
    if (engine.allied(e.owner, user) || e.o.reflectable === false) return;
    e.body.setLinearVelocity(Vec2.mul(e.vel, -1.1));
    e.claimBy(user);
    engine.spark(e.pos, '#ffffff', 6, { speed: 4, shape: 'star', life: 0.3 });
    engine.label(user, e.pos, label, '#8fe8ff');
  };
}

// Peacock's Pride: a peacock's tail fans open round you for 2 s, sending shots back.
export function peacocksPride(ctx) {
  const { user, engine } = ctx;
  zone(ctx, {
    follow: () => user.center, r: 2.3, life: 2, style: 'peacocktail', color: HERA, affects: 'self',
    projectiles: reflector(user, engine, 'REFLECTED!'), onUpdate: (z) => { if (!user.alive) z.life = 0; },
  });
}

// Hundred Eyes' mark, and the passive Queen of Olympus: your side takes 15% less near you.
function heraDamage(owner, engine, i) {
  let k = 1;
  const m = i.target.heraEyes;
  if (m && m.by === owner && engine.time < m.until && i.attacker && engine.allied(i.attacker, owner)) k *= 1.25;
  if (engine.allied(i.target, owner) && dist(i.target.center, owner.center) < 6) k *= 0.85;
  return k;
}

// ---- Mirror (Aphrodite) ------------------------------------------------------------------------

const APHRODITE = '#ff6fb0';

// Heart Bolt: a gently homing heart (8).
export function heartBolt(ctx) {
  shoot(ctx, { speed: 18, r: 0.22, life: 0.9, homing: 3, damage: hp(8), exact: true, push: 14, style: 'heart', color: APHRODITE, trail: 4 });
}

// Enchant: blow a kiss; the enemy it hits is charmed for 1.2 s, drifting helplessly toward you.
export function enchant(ctx) {
  const { user, engine } = ctx;
  shoot(ctx, {
    speed: 17, r: 0.3, life: 1, damage: 0, push: 0, style: 'kiss', color: APHRODITE, reflectable: false,
    onHit: (p, t) => {
      const target = t;
      target.addStatus('stun', 1.2);
      engine.label(target, target.headPos, 'Charmed!', APHRODITE);
      zone(ctx, {
        follow: () => target.center, r: 1.2, life: 1.2, style: 'hearts', color: APHRODITE, affects: 'self',
        onUpdate: (z) => {
          if (!target.alive || !user.alive) { z.life = 0; return; }
          const d = user.center.x - target.center.x;
          if (Math.abs(d) < 1.6) return;
          const v = target.parts.torsoLower.body.getLinearVelocity();
          target.setVelocity(v2(Math.sign(d) * 4.5, Math.min(v.y, 2)));
        },
      });
    },
  });
}

// Reflection: the mirror shines for 1.5 s: shots fly back at their sender, and half of any melee
// hit goes back to the attacker.
export function reflection(ctx) {
  const { user, engine } = ctx;
  st(user).mirrorUntil = engine.time + 1.5;
  zone(ctx, {
    follow: () => user.center, r: 2, life: 1.5, style: 'mirrorshine', color: APHRODITE, affects: 'self',
    projectiles: reflector(user, engine, 'REFLECTED!'), onUpdate: (z) => { if (!user.alive) z.life = 0; },
  });
}
function mirrorMelee(owner, engine, i) {
  if (!i.melee || !i.attacker || i.attacker === owner || engine.time >= (st(owner).mirrorUntil ?? 0)) return;
  engine.damage(i.attacker, i.dealt * 0.5, { attacker: owner, push: 20, src: 'reflect', exact: true, label: 'MIRRORED!' });
}

// Passive, Heartbreaker: every third Heart Bolt that lands heals you 10.
function heartbreaker(owner, engine, i) {
  if (i.src !== 'heart' || i.target === owner) return;
  const s = st(owner);
  s.hearts = (s.hearts ?? 0) + 1;
  if (s.hearts % 3 === 0) engine.heal(owner, hp(10));
}

// ---- Golden Sickle (Demeter) -------------------------------------------------------------------

const DEMETER = '#e8c15a';

// Entangling Grain: wheat bursts from the ground ahead of you, binding enemies there for 1 s (10).
export function entanglingGrain(ctx) {
  const { user, engine } = ctx;
  const f = face(ctx.dir);
  const ground = user.rayGround(user.center, 8, v2(0, -1));
  const g = ground ? ground.point : user.endPoint('shinL');
  const y = g.y + 0.5;
  zone(ctx, {
    seg: [v2(g.x + f * 0.8, y), v2(g.x + f * 9, y)], width: 1.3, life: 0.8, once: true, damage: hp(10), exact: true, push: 0,
    status: { bind: 1 }, style: 'wheat', color: DEMETER,
    onTouch: (z, t) => engine.label(t, t.headPos, 'Entangled!', '#bfe07a'),
  });
  engine.spark(v2(g.x + f * 3, y), '#8fbf4a', 10, { speed: 4, dir: 'up', life: 0.5 });
}

const REAP_R = 4.8;

// Reap: a wide golden sweep in front of you (15, half again on enemies below 40%); you heal by
// what it deals.
export function reap(ctx) {
  const { user, engine } = ctx;
  const f = face(ctx.dir);
  const c = user.center;
  user.startAct('slash', 0.3, { side: f });
  zone(ctx, { seg: [Vec2.clone(c), v2(c.x + f * REAP_R, c.y)], width: 0.1, life: 0.3, style: 'reaparc', color: DEMETER, affects: 'self' });
  let gained = 0;
  for (const t of engine.foesOf(user)) {
    if (!t.partBodies.some((b) => { const q = b.getPosition(); return dist(q, c) < REAP_R && (q.x - c.x) * f > -0.6; })) continue;
    const before = t.hp;
    engine.damage(t, hp(t.hp < 0.4 ? 22.5 : 15), { attacker: user, dir: v2(f, 0.35), push: 45, src: 'reap', exact: true });
    gained += Math.max(0, before - t.hp);
  }
  if (gained > 0) engine.heal(user, gained);
}

// Passive, Bountiful Earth: stand still on the ground for 1.5 s and flowers grow round your feet,
// healing you 2 HP every second while you stay.
// "Still": not steering or jumping, on the floor, and not pushed more than a step from where you
// stopped (the ragdoll always sways a little, so velocity alone can't tell).
function bountifulEarth(user, engine, dt, input) {
  const s = st(user);
  const c = user.center;
  const idle = Math.abs(input?.x ?? 0) < 0.15 && !input?.jump && !!user.rayGround(c, 3, v2(0, -1));
  if (!idle || !s.anchor || dist(c, s.anchor) > 0.9) { s.anchor = Vec2.clone(c); s.stillT = 0; }
  else s.stillT = (s.stillT ?? 0) + dt;
  if (s.stillT < 1.5) { if (s.flowers?.alive) s.flowers.life = 0; s.flowers = null; s.bloomT = 0; return; }
  if (!s.flowers?.alive) {
    const g = user.rayGround(user.center, 8, v2(0, -1));
    s.flowers = zone({ engine, user }, { pos: g ? Vec2.add(g.point, v2(0, 0.2)) : user.endPoint('shinL'), r: 1.3, life: 600, style: 'flowers', color: '#ff9ad0', affects: 'self' });
  }
  s.bloomT = (s.bloomT ?? 0) + dt;
  if (s.bloomT >= 0.5) { s.bloomT -= 0.5; quietHeal(engine, user, hp(1)); }
}

// ---- Goblet (Dionysus) -------------------------------------------------------------------------

const DIONYSUS = '#9b3fbf';

// Grape Lob: lob a bunch of grapes that bursts in a splash of wine (9).
export function grapeLob(ctx) {
  shoot(ctx, {
    speed: 15, gravity: 1, r: 0.24, life: 1.4, damage: 0, push: 0, terrain: 'die', style: 'grapes', color: DIONYSUS, spin: 6,
    onExpire: (p, reason, pos) => { if (reason !== 'claimed') explode(ctx, pos, { r: 1.5, damage: hp(11), exact: true, push: 25, color: '#b04fd0' }); },
  });
}

// Wine Flood: throw an amphora that leaves a pool of wine for 4 s; enemies in it are drunk
// (left and right swap).
export function wineFlood(ctx) {
  const { engine } = ctx;
  shoot(ctx, {
    speed: 14, gravity: 1.2, r: 0.34, life: 1.6, damage: 0, push: 0, terrain: 'die', style: 'amphora', color: '#c86a3c', spin: 5,
    onExpire: (p, reason, pos) => {
      if (reason === 'claimed') return;
      const told = new Set(); // "Drunk!" once per fighter
      zone(ctx, {
        pos, r: 3, life: 4, every: 0.2, status: { drunk: 0.6 }, style: 'winepool', color: DIONYSUS,
        onTouch: (z, t) => { if (!told.has(t)) { told.add(t); engine.label(t, t.headPos, 'Drunk!', '#d08aff'); } },
      });
      engine.spark(pos, '#8e2a6a', 16, { speed: 6, gravity: 1.2, life: 0.6, shape: 'dot' });
      engine.sound('hit', pos, { v: 0.15, kind: 'glass' });
    },
  });
}

// Maenad Frenzy: for 4 s you attack 30% faster and take 30% less knockback.
export function maenadFrenzy(ctx) {
  const { user, engine } = ctx;
  st(user).frenzy = 4;
  engine.spark(user.center, '#d08aff', 14, { speed: 5, shape: 'star', life: 0.5 });
  zone(ctx, { follow: () => user.center, r: 1.7, life: 4, style: 'frenzy', color: DIONYSUS, affects: 'self', onUpdate: (z) => { if (!user.alive) z.life = 0; } });
}
export const inFrenzy = (user) => (user.olympus?.frenzy ?? 0) > 0;
function frenzyTimer(user, engine, dt) {
  const s = st(user);
  if (s.frenzy > 0) s.frenzy = Math.max(0, s.frenzy - dt);
}

// Passive, Revelry: every K.O. or assist resets your special.
function revelry(user, engine) {
  if (user.ab) { user.ab.cd = 0; }
  engine.label(user, user.headPos, 'Revelry!', '#d08aff');
}

// ---- Definitions -------------------------------------------------------------------------------

const JAV_HIT = hit(0.05, 6, 30, 25, 25);
const SHIELD_HIT = hit(0.1, 10, 100, 100, 100);
const DISC_HIT = hit(0.06, 8, 35, 30, 30);
const MOON_HIT = hit(0.06, 8, 40, 35, 35);
const FORGE_HEAD = hit(0.1, 10, 60, 70, 75);
const FORGE_HANDLE = hit(0.01, 10, 30, 50, 20);
const FAN_HIT = hit(0.04, 6, 25, 25, 20);
const MIRROR_HIT = hit(0.04, 6, 25, 25, 20);
const SICKLE_HIT = hit(0.065, 9, 40, 35, 40);
const GOBLET_HIT = hit(0.04, 6, 25, 25, 20);

const set = 'olympus';

export const OLYMPUS = {
  javelin: {
    name: 'Javelin', category: 'ranged', set, hit: JAV_HIT,
    attach: main([{ hx: 0.06, hy: 1.25, cy: 0.85, hit: JAV_HIT }]),
    summary: 'Zeus\'s javelin of lightning: sparks that leap between enemies, a strike from the sky, and a javelin you can follow.',
    passiveDesc: 'King of the Sky: a third jump in the air, and Spark Bolt deals 10 instead of 8 while you\'re airborne.',
    primary: { name: 'Spark Bolt', cooldown: 0.6, fire(ctx) { sparkBolt(ctx); return null; } },
    abilities: [{
      id: 'skyfall', name: 'Skyfall', color: '#bfe6ff', tags: ['Damage', 'Stun', 'Skill Shot'], cooldown: 5, dmg: '30, 0.8 s stun',
      desc: 'Mark the enemy you aim at. The mark follows them, then locks, and 0.8 s after casting lightning strikes everyone under it.',
      fire: (ctx) => skyfall(ctx),
    }, {
      id: 'thunderclap', name: 'Thunderclap', color: ZEUS, tags: ['Zoning', 'Mobility'], cooldown: 6, dmg: '12 hit, 5 every 0.5 s, 10 clap',
      desc: 'Throw the javelin. It stands where it lands for 3 s, zapping enemies near it. Use it again to teleport to it with a clap of thunder.',
      fire: (ctx) => thunderclap(ctx),
    }],
  },

  medusaShield: {
    name: 'Medusa Shield', category: 'melee', set, hit: SHIELD_HIT, select: 'random',
    attach: main([{ r: 0.6, cy: 0.45, hit: SHIELD_HIT }], { art: 'medusaShield' }),
    summary: 'Athena\'s bronze shield with Medusa\'s face: a gaze that turns enemies to stone, and a watchful owl.',
    passiveDesc: 'Strategist: shots that hit you from the side you face deal half damage.',
    damageMul: strategist,
    abilities: [{
      id: 'gaze', name: 'Gorgon\'s Gaze', color: ATHENA, tags: ['Control', 'Stun'], cooldown: 6, dmg: '1.2 s stone',
      desc: 'Medusa\'s eyes flash. Enemies in front of you who are looking your way turn to stone for 1.2 s.',
      fire: (ctx) => gorgonGaze(ctx),
    }, {
      id: 'owl', name: 'Owl Sentinel', color: '#e8c98a', tags: ['Defense', 'Summon'], cooldown: 6, dmg: '15 dive',
      desc: 'An owl circles you for 5 s and blocks 2 enemy shots, then dives at the nearest enemy.',
      fire: (ctx) => owlSentinel(ctx),
    }],
  },

  sunDisc: {
    name: 'Sun Disc', category: 'ranged', set, hit: DISC_HIT,
    attach: main([{ r: 0.42, cy: 0.42, hit: DISC_HIT }], { art: 'sunDisc' }),
    summary: 'Apollo\'s blazing disc: thrown like a chakram, it burns a beam across the map and sings your side back to health.',
    passiveDesc: 'Daylight: you and allies near you regenerate 1 HP every second.',
    step: (user, engine, dt) => daylight(user, engine, dt),
    primary: { name: 'Disc Throw', cooldown: 1, fire(ctx) { discThrow(ctx); return null; } },
    abilities: [{
      id: 'sunbeam', name: 'Sunbeam', color: APOLLO, tags: ['Damage', 'Skill Shot'], cooldown: 6, dmg: '25 over 1 s',
      desc: 'Gather the sun for half a second, then fire a beam across the whole map, through walls, for 1 s.',
      fire: (ctx) => sunbeam(ctx),
    }, {
      id: 'hymn', name: 'Hymn of Healing', color: '#ffe68a', tags: ['Support', 'Healing'], cooldown: 7, dmg: '10 (heals 20)',
      desc: 'A golden ring of music heals you and allies near you for 20 and hurts enemies in it.',
      fire: (ctx) => hymn(ctx),
    }],
  },

  moonblades: {
    name: 'Moonblades', category: 'melee', set, hit: MOON_HIT, select: 'random',
    attach: [{ hand: 'handL', pieces: held(0.2, 0.42, MOON_HIT, 0.4), art: 'moonblade' }, { hand: 'handR', pieces: held(0.2, 0.42, MOON_HIT, 0.4), art: 'moonblade' }],
    summary: 'Artemis\'s twin silver crescents for the hunt: vanish into moonlight, snare your prey, strike from behind.',
    passiveDesc: 'Huntress: hits from behind deal 50% more damage.',
    damageMul: artemisDamage,
    onDealt: ambush,
    abilities: [{
      id: 'hunt', name: 'Moonlit Hunt', color: ARTEMIS, tags: ['Stealth', 'Burst'], cooldown: 6, dmg: '+15 and 0.6 s stun',
      desc: 'Fade almost invisible for 3 s. Your first hit out of hiding deals 15 more and stuns for 0.6 s.',
      fire: (ctx) => moonlitHunt(ctx),
    }, {
      id: 'snare', name: 'Crescent Snare', color: '#8fb0ff', tags: ['Control', 'Skill Shot'], cooldown: 5, dmg: '10, 1 s pin',
      desc: 'Throw a spinning crescent that pins the enemy it hits for 1 s.',
      fire: (ctx) => crescentSnare(ctx),
    }],
  },

  forgeHammer: {
    name: 'Forge Hammer', category: 'melee', set, hit: FORGE_HEAD, select: 'random',
    attach: main([{ hx: 0.06, hy: 0.9, cy: 0.9, hit: FORGE_HANDLE }, { hx: 0.42, hy: 0.28, cy: 1.95, hit: FORGE_HEAD, density: 3 }], { art: 'forgeHammer' }),
    summary: 'Hephaestus\'s smithing hammer, glowing from the forge: anvils from the sky and molten cracks in the floor.',
    passiveDesc: 'Tempered: you take 25% less knockback, and enemies who hit you up close take 3 burn damage.',
    onHurt: tempered,
    abilities: [{
      id: 'anvil', name: 'Anvil Drop', color: HEPH, tags: ['Damage', 'Stun', 'Zoning'], cooldown: 6, dmg: '25, 1 s stun',
      desc: 'An anvil falls on the spot you aim at, then stays for 4 s as a block you can stand on.',
      fire: (ctx) => anvilDrop(ctx),
    }, {
      id: 'forge', name: 'Molten Forge', color: '#ffb02e', tags: ['Damage', 'AoE'], cooldown: 6, dmg: '15 over 1.5 s',
      desc: 'Slam the ground: molten cracks run out to both sides, burning anyone standing on them.',
      fire: (ctx) => moltenForge(ctx),
    }],
  },

  peacockFan: {
    name: 'Peacock Fan', category: 'ranged', set, hit: FAN_HIT,
    attach: main([{ hx: 0.5, hy: 0.4, cy: 0.75, hit: FAN_HIT }], { art: 'peacockFan' }),
    summary: 'Hera\'s regal fan of peacock feathers: a hundred watching eyes, and a tail that turns shots around.',
    passiveDesc: 'Queen of Olympus: you and allies near you take 15% less damage.',
    damageMul: heraDamage,
    primary: { name: 'Feather Darts', cooldown: 0.7, fire(ctx) { featherDarts(ctx); return null; } },
    abilities: [{
      id: 'eyes', name: 'Hundred Eyes', color: HERA, tags: ['Support', 'Damage'], cooldown: 7,
      desc: 'Every enemy is watched for 5 s and takes 25% more damage from you and your allies.',
      fire: (ctx) => hundredEyes(ctx),
    }, {
      id: 'pride', name: 'Peacock\'s Pride', color: '#3c8cff', tags: ['Defense', 'Reflect'], cooldown: 6,
      desc: 'A peacock\'s tail fans open round you for 2 s, sending enemy shots back.',
      fire: (ctx) => peacocksPride(ctx),
    }],
  },

  mirror: {
    name: 'Mirror', category: 'ranged', set, hit: MIRROR_HIT,
    attach: main([{ hx: 0.3, hy: 0.55, cy: 0.6, hit: MIRROR_HIT }], { art: 'mirror' }),
    summary: 'Aphrodite\'s rose-gold hand mirror: hearts, a charming kiss, and a shine that turns attacks around.',
    passiveDesc: 'Heartbreaker: every third Heart Bolt that lands heals you 10.',
    onDealt: heartbreaker,
    onHurt: mirrorMelee,
    primary: { name: 'Heart Bolt', cooldown: 0.6, fire(ctx) { heartBolt(ctx); return null; } },
    abilities: [{
      id: 'enchant', name: 'Enchant', color: APHRODITE, tags: ['Control', 'Skill Shot'], cooldown: 6, dmg: '1.2 s charm',
      desc: 'Blow a kiss. The enemy it hits is charmed for 1.2 s and drifts helplessly toward you.',
      fire: (ctx) => enchant(ctx),
    }, {
      id: 'reflection', name: 'Reflection', color: '#ffd0e6', tags: ['Defense', 'Reflect'], cooldown: 7, dmg: 'half of each melee hit back',
      desc: 'The mirror shines for 1.5 s: shots fly back at their sender, and half of any melee hit goes back to the attacker.',
      fire: (ctx) => reflection(ctx),
    }],
  },

  goldenSickle: {
    name: 'Golden Sickle', category: 'melee', set, hit: SICKLE_HIT, select: 'random',
    attach: main([grip(0.5), { hx: 0.34, hy: 0.36, cy: 0.86, hit: SICKLE_HIT }], { art: 'goldenSickle' }),
    summary: 'Demeter\'s golden harvest sickle: grain that binds, a reaping sweep that feeds you, and an earth that heals.',
    passiveDesc: 'Bountiful Earth: stand still on the ground for 1.5 s and flowers grow, healing you 2 HP every second.',
    step: (user, engine, dt, input) => bountifulEarth(user, engine, dt, input),
    abilities: [{
      id: 'grain', name: 'Entangling Grain', color: '#bfe07a', tags: ['Control', 'Zoning'], cooldown: 5, dmg: '10, 1 s bind',
      desc: 'Wheat bursts from the ground ahead of you, binding enemies there for 1 s.',
      fire: (ctx) => entanglingGrain(ctx),
    }, {
      id: 'reap', name: 'Reap', color: DEMETER, tags: ['Damage', 'Healing'], cooldown: 6, dmg: '15, 22.5 below 40%',
      desc: 'A wide golden sweep in front of you, half again as strong on enemies below 40%. You heal by what it deals.',
      fire: (ctx) => reap(ctx),
    }],
  },

  goblet: {
    name: 'Goblet', category: 'ranged', set, hit: GOBLET_HIT,
    attach: main([{ hx: 0.26, hy: 0.4, cy: 0.42, hit: GOBLET_HIT }], { art: 'goblet' }),
    summary: 'Dionysus\'s golden goblet: grapes, a flood of wine that leaves enemies staggering, and a party that never stops.',
    passiveDesc: 'Revelry: every K.O. or assist resets your special.',
    onTakedown: (user, engine) => revelry(user, engine),
    step: (user, engine, dt) => frenzyTimer(user, engine, dt),
    primary: { name: 'Grape Lob', cooldown: 0.8, fire(ctx) { grapeLob(ctx); return null; } },
    abilities: [{
      id: 'wine', name: 'Wine Flood', color: DIONYSUS, tags: ['Control', 'Zoning'], cooldown: 7,
      desc: 'Throw an amphora that leaves a pool of wine for 4 s. Enemies in it are drunk: their left and right swap.',
      fire: (ctx) => wineFlood(ctx),
    }, {
      id: 'frenzy', name: 'Maenad Frenzy', color: '#d08aff', tags: ['Buff'], cooldown: 6,
      desc: 'For 4 s you attack 30% faster and take 30% less knockback.',
      fire: (ctx) => maenadFrenzy(ctx),
    }],
  },
};
