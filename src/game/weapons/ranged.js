import { Vec2 } from 'planck';
import { DMG, S, bullet, explode, rot, shoot, spread, summon, teleport, tether, unit, v2, watch, zone } from '../fx.js';
import { D, P, PP, held, hit, main, orb } from './shapes.js';

// Ranged weapons (community-wiki behaviour, paraphrased). Most have a normal `primary` shot
// fired whenever the special ability isn't ready.

const count = (user, key) => (user.statusData[key] = (user.statusData[key] ?? 0) + 1);

export const RANGED = {
  armCannon: {
    name: 'Arm Cannon', category: 'ranged', hit: P.armCannon, select: 'random',
    attach: main(held(0.22, 0.45, P.armCannon, 0.35)),
    summary: 'A sci-fi cannon on your arm; the laser inside changes colour with the ready ability.',
    primary: { name: 'Bullet', cooldown: 0.7, fire(ctx) { bullet(ctx); } },
    abilities: [
      {
        id: 'red', name: 'Charged Blast', color: '#ff3c3c', tags: ['Burst', 'Skill Shot'], cooldown: 4,
        desc: 'Charge a massive red blast (you hold still) and fire it. It is one of the fastest projectiles and lasts 1 s, dealing huge damage.',
        fire(ctx) {
          ctx.user.addStatus('bind', 1);
          watch(ctx, 1, () => false, () => shoot({ ...ctx, tip: ctx.user.weaponTip, dir: ctx.user.aim }, { speed: 40, r: 0.35, life: 1, damage: PP.powerRed * 0.8, push: 90, style: 'orb', color: '#ff3c3c', trail: 8 }));
        },
      },
      {
        id: 'green', name: 'Sticky Bomb', color: '#3cff6a', tags: ['Skill Shot', 'Control'], cooldown: 4,
        desc: 'Lob a gravity-affected sticky bomb that phases through platforms. It latches onto the enemy, nudges them around for 3 s, then explodes and launches them.',
        fire(ctx) {
          shoot(ctx, {
            speed: 12, gravity: 0.6, r: 0.22, life: 4, damage: PP.greenGrenade, push: 5, stick: true, terrain: 'pass', style: 'bomb', color: '#3cff6a',
            onStick: (p) => watch(ctx, 3, (w) => { p.stuck?.body.applyForceToCenter(v2(Math.sin(w.age * 6) * 30, 10), true); return !p.alive; }, () => {
              if (p.alive) { explode(ctx, p.pos, { r: 1.8, damage: DMG.med, push: 140, color: '#3cff6a' }); p.expire('boom'); }
            }),
          });
        },
      },
      {
        id: 'yellow', name: 'Anti-Gravity Bomb', color: '#ffe23c', tags: ['Control', 'Zoning', 'AoE'], cooldown: 4,
        desc: 'Fire a slow glowing bomb. After 3 s or on collision it raises a thin anti-gravity pillar for 7 s that forces anything touching it upward.',
        fire(ctx) {
          const pillar = (pos) => zone(ctx, { pos, seg: [Vec2.add(pos, v2(0, -6)), Vec2.add(pos, v2(0, 6))], width: 0.45, life: 7, affects: 'all', style: 'pillar', color: '#ffe23c', force: () => v2(0, 40) });
          shoot(ctx, { speed: 5, r: 0.28, life: 3, damage: DMG.min, push: 5, style: 'orb', color: '#ffe23c', onExpire: (p, r, pos) => pillar(pos) });
        },
      },
    ],
  },

  bazooka: {
    name: 'Bazooka', category: 'ranged', hit: P.bazooka,
    attach: main(held(0.18, 0.7, P.bazooka, 0.3)),
    summary: 'An automatic launcher that fires homing bananas.',
    abilities: [{
      id: 'banana', name: 'Homing Banana', color: '#ffe23c', tags: ['Homing', 'Poke', 'Control'], cooldown: 2,
      desc: 'Shoot a homing banana. If it hits, the opponent slips and spins briefly before it explodes; otherwise it explodes after a while.',
      fire(ctx) {
        shoot(ctx, {
          speed: 9, r: 0.25, life: 3, homing: 2.5, homingDelay: 0.2, damage: PP.banana, push: 10, style: 'banana', spin: 8,
          onHit: (p, t) => { t.addStatus('trip', 0.7); watch(ctx, 0.7, () => false, () => explode(ctx, t.center, { r: 1.6, damage: DMG.med, push: 60, color: '#ffe23c' })); },
          onExpire: (p, reason, pos) => { if (reason === 'timeout') explode(ctx, pos, { r: 1.6, damage: DMG.low, push: 50, color: '#ffe23c' }); },
        });
      },
    }],
  },

  blades: {
    name: 'Blades', category: 'ranged', hit: P.blades,
    attach: [{ hand: 'handL', pieces: orb(0.3, P.blades, 0.25), art: 'chakram' }, { hand: 'handR', pieces: orb(0.3, P.blades, 0.25), art: 'chakram' }],
    summary: 'Twin chakrams thrown like slower boomerangs. A gauge fills to link them with a stunning wire.',
    primary: {
      name: 'Blade Throw', cooldown: 0.7,
      fire(ctx) { shoot(ctx, { speed: 13, r: 0.3, life: 2, returnAfter: 0.6, spin: 20, damage: P.blades.damage, push: 30, pierce: true, hitEvery: 0.4, style: 'chakram' }); },
    },
    abilities: [{
      id: 'link', name: 'Shocking Link', color: '#3cd8ff', tags: ['Control', 'Stun', 'Defense'], cooldown: 5,
      desc: 'When the square gauge is full, throw both blades with an electric wire between them that stuns enemies and blocks projectiles crossing it.',
      fire(ctx) {
        const a = shoot(ctx, { dir: rot(ctx.dir, 0.25), speed: 12, r: 0.3, life: 2.4, returnAfter: 0.9, spin: 20, damage: P.blades.damage, push: 30, pierce: true, style: 'chakram' });
        const b = shoot(ctx, { dir: rot(ctx.dir, -0.25), speed: 12, r: 0.3, life: 2.4, returnAfter: 0.9, spin: -20, damage: P.blades.damage, push: 30, pierce: true, style: 'chakram' });
        zone(ctx, { seg: [() => a.pos, () => b.pos], width: 0.25, life: 2.4, every: 0.3, damage: DMG.low, push: 10, status: { stun: 1.2 }, projectiles: 'destroy', style: 'wire', color: '#7fe8ff', onUpdate: (z) => { if (!a.alive || !b.alive) z.life = 0; } });
      },
    }],
  },

  bomb: {
    name: 'Bomb', category: 'ranged', hit: P.bomb,
    attach: main(orb(0.35, P.bomb, 0.35)),
    summary: 'Throws bombs with the largest knockback radius in the game. Sometimes a glowing blue Mega Bomb comes out instead.',
    primary: {
      name: 'Bomb Throw', cooldown: 1.4,
      fire(ctx) {
        if (Math.random() < 0.25) {
          shoot(ctx, { speed: 11, gravity: 0.7, r: 0.5, life: 3, solid: true, bounce: 0.3, damage: DMG.min, push: 5, style: 'megabomb', color: '#3cc8ff', onExpire: (p, r, pos) => explode(ctx, pos, { r: 3.6, damage: PP.megaBall, push: 160, color: '#3cc8ff', hitsOwner: true, selfPush: 60 }) });
          return { announce: MEGA_BOMB };
        }
        shoot(ctx, { speed: 12, gravity: 0.7, r: 0.32, life: 3, solid: true, bounce: 0.3, damage: DMG.min, push: 5, style: 'bomb', color: '#30343e', onHit: (p) => p.expire('hit'), onExpire: (p, r, pos) => explode(ctx, pos, { r: 2.8, damage: DMG.med, push: 120, color: '#ffb02e', hitsOwner: true, selfPush: 50 }) });
        return null;
      },
    },
    abilities: [],
  },

  boomerang: {
    name: 'Boomerang', category: 'ranged', hit: P.boomerang, select: 'manual',
    attach: main(held(0.45, 0.12, P.boomerang, 0.3)),
    summary: 'A returning boomerang that is easy to use and has great combo potential.',
    primary: {
      name: 'Boomerang Throw', cooldown: 0.6,
      fire(ctx) {
        throwWeapon2(ctx, { onHit: () => count(ctx.user, 'boomHits') });
      },
    },
    abilities: [{
      id: 'shock', name: 'Shock-Merang', color: '#ffe23c', tags: ['Knockback', 'Poke'], cooldown: 0.6,
      requires: (user) => (user.statusData.boomHits ?? 0) >= 3,
      desc: 'After a few hits the boomerang grows bigger; the enlarged throw releases shockwaves that knock back enemies and projectiles until it hits or returns.',
      fire(ctx) {
        ctx.user.statusData.boomHits = 0;
        const p = throwWeapon2(ctx, { scale: 1.6 });
        watch(ctx, 2, (w, dt) => {
          w.data.t = (w.data.t ?? 0) - dt;
          if (w.data.t <= 0 && p.alive) { w.data.t = 0.35; explode(ctx, p.pos, { r: 1.6, damage: DMG.low, push: 60, color: '#ffe23c' }); }
          return !p.alive;
        });
      },
    }],
  },

  bow: {
    name: 'Bow', category: 'ranged', hit: P.bow,
    attach: main(held(0.12, 0.7, P.bow, 0.1)),
    summary: 'One of the original weapons. Arrows have good damage and knockback.',
    primary: { name: 'Arrow', cooldown: 0.8, fire(ctx) { arrow(ctx); } },
    abilities: [{
      id: 'rain', name: 'Arrow Rain', color: '#ffb02e', tags: ['Damage', 'Mobility'], cooldown: 4,
      desc: 'Fire 5 arrows in 2 seconds; each shot pushes you backward, which doubles as recovery.',
      fire(ctx) {
        let n = 0;
        watch(ctx, 2, (w, dt) => {
          w.data.t = (w.data.t ?? 0) - dt;
          if (w.data.t <= 0 && n < 5) { w.data.t = 0.4; n++; arrow({ ...ctx, dir: ctx.user.aim, tip: ctx.user.weaponTip }); ctx.user.addVelocity(Vec2.mul(ctx.user.aim, -3)); }
          return n >= 5;
        });
      },
    }],
  },

  cards: {
    name: 'Cards', category: 'ranged', hit: P.cards, select: 'random',
    attach: main(held(0.18, 0.25, P.cards, 0.2)),
    summary: 'A magician\'s deck: gravity-affected cards that can\'t hit allies.',
    abilities: [
      {
        id: 'red', name: 'Explosive Card', color: '#ff3c3c', tags: ['Burst', 'AoE'], cooldown: 2.5,
        desc: 'The card explodes on an enemy, projectile or after a while. Its trail grows the longer it flies, increasing damage, area and knockback.',
        fire(ctx) {
          shoot(ctx, { speed: 15, gravity: 0.35, w: 0.3, h: 0.2, life: 3, damage: DMG.low, push: 10, style: 'card', color: '#ff3c3c', trail: 30,
            onExpire: (p, r, pos) => explode(ctx, pos, { r: 1.2 + p.age, damage: PP.card * (0.6 + p.age), push: 40 + p.age * 40, color: '#ff6a3c' }) });
        },
      },
      {
        id: 'pink', name: 'Swap Card', color: '#ff6bd8', tags: ['Control', 'Mobility'], cooldown: 2.5,
        desc: 'Hitting the enemy swaps your positions, perfect for dropping them into hazards. Deals minor damage.',
        fire(ctx) {
          shoot(ctx, { speed: 16, gravity: 0.35, w: 0.3, h: 0.2, life: 3, damage: DMG.min, push: 5, style: 'card', color: '#ff6bd8',
            onHit: (p, t) => { const a = Vec2.clone(ctx.user.center), b = Vec2.clone(t.center); teleport(ctx.user, b); teleport(t, a); } });
        },
      },
      {
        id: 'green', name: 'Trap Card', color: '#3cff6a', tags: ['Control', 'Defense'], cooldown: 2.5,
        desc: 'On hit the card freezes in place and ties a green rope to the enemy (or their weapon / a projectile), restraining it. Light damage.',
        fire(ctx) {
          shoot(ctx, { speed: 16, gravity: 0.35, w: 0.3, h: 0.2, life: 3, damage: DMG.low, push: 5, style: 'card', color: '#3cff6a',
            onHit: (p, t, pos, body) => {
              const anchor = Vec2.clone(p.pos);
              tether(ctx, { a: { point: () => anchor }, b: { body: body ?? t.parts.torsoLower.body }, len: 0.6, k: 90, life: 3, color: '#3cff6a' });
              zone(ctx, { pos: anchor, r: 0.3, life: 3, style: 'card', color: '#3cff6a' });
            } });
        },
      },
    ],
  },

  crossbow: {
    name: 'Crossbow', category: 'ranged', hit: P.crossbow, select: 'random',
    attach: main(held(0.35, 0.3, P.crossbow, 0.25)),
    summary: 'Slow-firing bolts with average damage plus two unique abilities.',
    primary: { name: 'Bolt', cooldown: 1.2, fire(ctx) { arrow(ctx, { speed: 24, damage: DMG.med }); } },
    abilities: [
      {
        id: 'red', name: 'Hexa-Beam', color: '#ff3c3c', tags: ['Burst', 'Spread'], cooldown: 4,
        desc: 'Fire a red bolt that bursts into 6 smaller red projectiles at max distance. Split inside the enemy for massive damage.',
        fire(ctx) {
          shoot(ctx, { speed: 18, r: 0.2, life: 0.6, damage: DMG.med, push: 30, style: 'orb', color: '#ff3c3c',
            onExpire: (p, r, pos) => { for (let i = 0; i < 6; i++) shoot({ ...ctx, tip: pos }, { dir: rot(v2(1, 0), (i / 6) * Math.PI * 2), speed: 12, r: 0.12, life: 0.5, damage: DMG.med, push: 25, style: 'orb', color: '#ff6a6a' }); } });
        },
      },
      {
        id: 'purple', name: 'Smoke Dash', color: '#b06bff', tags: ['Mobility', 'Damage'], cooldown: 4,
        desc: 'Boost in the direction you look, leaving a big purple smoke cloud behind you that damages anyone inside.',
        fire(ctx) {
          zone(ctx, { pos: ctx.user.center, r: 2.6, life: 3, every: 0.3, damage: DMG.low, style: 'smoke', color: '#b06bff' });
          ctx.user.addVelocity(Vec2.mul(ctx.dir, 14));
        },
      },
    ],
  },

  fan: {
    name: 'Fan', category: 'ranged', hit: D.ranged, select: 'random',
    attach: main(held(0.5, 0.35, hit(0.05, 6, 30, 25, 25), 0.35)),
    summary: 'A Japanese war fan with gimmicky wind abilities and a passive that slows your fall.',
    passiveDesc: 'Slows your fall while airborne.',
    passive(user) { if (!user.isGrounded() && user.center && user.parts.torsoLower.body.getLinearVelocity().y < 0) user.addStatus('float', 0.05); },
    abilities: [
      {
        id: 'red', name: 'Tornado', color: '#ff3c3c', tags: ['Control', 'Zoning'], cooldown: 4,
        desc: 'Charge a tornado you can steer before it forms, then summon it; it lifts anyone caught upward.',
        fire(ctx) {
          const { user } = ctx;
          const z = zone(ctx, { pos: Vec2.add(user.center, Vec2.mul(ctx.dir, 3)), r: 1.6, life: 3, delay: 0.6, every: 0.3, damage: DMG.min, style: 'tornado', color: '#e8f4ff', force: (zz, b) => v2((zz.pos.x - b.getPosition().x) * 6, 38) });
          watch(ctx, 0.6, () => { z.p = Vec2.add(z.p, Vec2.mul(user.aim, 0.12)); return false; });
        },
      },
      {
        id: 'blue', name: 'Straight Wind', color: '#3c8cff', tags: ['Control', 'Push'], cooldown: 4,
        desc: 'Charge, then fire a straight wind projectile with a lingering trail. Players and objects touching the trail are propelled.',
        fire(ctx) {
          const dir = Vec2.clone(ctx.dir);
          watch(ctx, 0.4, () => false, () => {
            const start = Vec2.clone(ctx.user.weaponTip);
            const p = shoot({ ...ctx, tip: start, dir }, { speed: 18, r: 0.3, life: 1, damage: DMG.low, push: 50, pierce: true, style: 'wind', color: '#bfe9ff' });
            zone(ctx, { seg: [start, () => p.pos], width: 0.6, life: 2.2, affects: 'all', style: 'windtrail', color: '#bfe9ff', force: () => Vec2.mul(dir, 45) });
          });
        },
      },
    ],
  },

  flashlight: {
    name: 'Flashlight', category: 'ranged', hit: P.flashlight, select: 'random',
    attach: main(held(0.14, 0.4, P.flashlight, 0.3)),
    summary: 'Projects either a stunning flicker or a pushing laser. Highly unpredictable.',
    abilities: [
      {
        id: 'flash', name: 'Flash', color: '#ffe23c', tags: ['Control', 'Stun'], cooldown: 3.5,
        desc: 'Create an unpredictable flickering light that passes through walls and stuns the opponent for a few seconds.',
        fire(ctx) {
          const { user } = ctx;
          zone(ctx, { follow: () => user.weaponTip, cone: { dir: () => user.aim, angle: 0.45, range: 7 }, life: 1.5, every: 0.25, style: 'beam', color: '#fff7a0',
            onTouch: (z, t) => { if (Math.random() < 0.45) t.addStatus('stun', 2); } });
        },
      },
      {
        id: 'laser', name: 'Laser', color: '#ff3c3c', tags: ['Damage', 'Push'], cooldown: 3.5,
        desc: 'Fire a red laser that damages continuously and pushes the opponent. Blocked by walls and columns.',
        fire(ctx) {
          const { user } = ctx;
          const end = () => { const hitW = user.rayGround(user.weaponTip, 10, user.aim); return Vec2.add(user.weaponTip, Vec2.mul(user.aim, hitW ? hitW.dist : 10)); };
          zone(ctx, { seg: [() => user.weaponTip, end], width: 0.25, life: 1.5, every: 0.15, damage: PP.laserRay / 8, push: 15, style: 'laser', color: '#ff3c3c', force: () => Vec2.mul(user.aim, 30) });
        },
      },
    ],
  },

  football: {
    name: 'Football', category: 'ranged', hit: D.ranged, select: 'random',
    attach: main(orb(0.32, hit(0.04, 6, 25, 25, 25), 0.3)),
    summary: 'A charged kick that turns rainbow colours as it powers up, plus a goal net.',
    passiveDesc: 'The kick charges on its own over ~5 seconds; a fuller charge kicks harder.',
    passive(user, input, dt) { user.statusData.kickCharge = Math.min(5, (user.statusData.kickCharge ?? 0) + dt); },
    abilities: [
      {
        id: 'kick', name: 'Football Kick', color: '#ff3c3c', tags: ['Skill Shot', 'Knockback'], cooldown: 1,
        desc: 'Charges up to ~5 s, cycling through rainbow colours until red. Releasing positions you for a second, then kicks the ball; force scales with charge. You can kick the ball again with your legs.',
        fire(ctx) {
          const charge = ctx.user.statusData.kickCharge ?? 0;
          ctx.user.statusData.kickCharge = 0;
          ctx.user.addStatus('bind', 0.6);
          watch(ctx, 0.6, () => false, () => shoot({ ...ctx, tip: ctx.user.endPoint('shinL'), dir: ctx.user.aim }, {
            speed: 8 + charge * 4, r: 0.32, gravity: 0.8, solid: true, bounce: 0.7, life: 5, damage: DMG.low + charge * 0.02, push: 30 + charge * 15, style: 'football', spin: 6, pierce: true,
          }));
        },
      },
      {
        id: 'net', name: 'Goal Net', color: '#b06bff', tags: ['Control', 'Zoning'], cooldown: 4,
        desc: 'Throw a goal net in the direction you face; anyone caught is held in place.',
        fire(ctx) {
          shoot(ctx, { dir: v2(ctx.user.facing, 0.2), speed: 10, gravity: 0.5, w: 1.4, h: 0.9, life: 2, damage: DMG.min, push: 0, style: 'net', color: '#e8e8e8', onHit: (p, t) => t.addStatus('bind', 2) });
        },
      },
    ],
  },

  gun: {
    name: 'Gun', category: 'ranged', hit: P.gun,
    attach: main(held(0.12, 0.32, P.gun, 0.25)),
    summary: 'A simple, deadly pistol. Three shots, then a reload shown by smoke.',
    primary: {
      name: 'Shot', cooldown: 0.45,
      fire(ctx) {
        bullet(ctx);
        if (count(ctx.user, 'gunShots') >= 3) { ctx.user.statusData.gunShots = 0; return { cooldown: 2 }; }
        return null;
      },
    },
    abilities: [{
      id: 'shotgun', name: 'Shotgun', color: '#ffb02e', tags: ['Burst', 'Spread', 'Knockback'], cooldown: 4,
      desc: 'Fire 3 bullets in a spread like a shotgun. Heavy damage at point blank with decent knockback.',
      fire(ctx) { spread(ctx, 3, 22, { speed: 30, r: 0.08, damage: DMG.med, push: 40, life: 1.2, style: 'bullet' }); ctx.user.addVelocity(Vec2.mul(ctx.dir, -3)); },
    }],
  },

  kunai: {
    name: 'Kunai', category: 'ranged', hit: D.ranged,
    attach: main(held(0.07, 0.4, hit(0.05, 8, 40, 35, 35), 0.35)),
    summary: 'No secondary ability: throw sequences of 1, then 2, then 3 kunai. Some carry burning paper that explodes.',
    primary: {
      name: 'Kunai Sequence', cooldown: 0.9,
      fire(ctx) {
        const step = (ctx.user.statusData.kunaiStep = ((ctx.user.statusData.kunaiStep ?? 0) % 3) + 1);
        const throwOne = (dir, burning) => shoot({ ...ctx, tip: ctx.user.weaponTip }, {
          dir, speed: 20, gravity: 0.25, w: 0.5, h: 0.1, life: burning ? 1.3 : 3, damage: DMG.med, push: 25, stick: true, terrain: 'stick', style: 'kunai', color: burning ? '#ff3c3c' : '#ffffff',
          onExpire: (p, r, pos) => { if (burning) explode(ctx, pos, { r: 1.3, damage: DMG.low, push: 50, color: '#ff8a3c' }); },
        });
        if (step === 1) throwOne(ctx.dir, true);
        if (step === 2) { throwOne(ctx.dir, true); watch(ctx, 0.15, () => false, () => throwOne(ctx.user.aim, false)); }
        if (step === 3) [-0.25, 0, 0.25].forEach((a, i) => throwOne(rot(ctx.dir, a), i === 1));
        return null;
      },
    },
    abilities: [],
  },

  laptop: {
    name: 'Laptop', category: 'ranged', hit: D.special, select: 'random',
    attach: main(held(0.45, 0.3, hit(0.05, 8, 35, 30, 30), 0.3)),
    summary: 'Summons cursors and a recycle bin from the screen.',
    abilities: [
      {
        id: 'red', name: 'Cursor', color: '#ff3c3c', tags: ['Summon', 'Homing', 'Damage'], cooldown: 4,
        desc: 'Summon a cursor that clicks every second for average damage. It homes in on enemies it touches, and lasts 3.5 s.',
        fire(ctx) {
          const dir = Vec2.clone(ctx.dir);
          summon(ctx, { pos: ctx.user.weaponTip, vel: Vec2.mul(dir, 4), life: 3.5, style: 'cursor', r: 0.35, onUpdate: (s, dt) => {
            s.data.click = (s.data.click ?? 1) - dt;
            const foe = ctx.engine.foeOf(ctx.user);
            if (foe?.alive && Vec2.distance(foe.center, s.pos) < 2.2) s.v = Vec2.mul(unit(Vec2.sub(foe.center, s.pos)), 5);
            if (s.data.click <= 0) { s.data.click = 1; s.data.flash = 0.15; if (foe?.alive && foe.partBodies.some((b) => Vec2.distance(b.getPosition(), s.pos) < 0.8)) ctx.engine.damage(foe, DMG.med, { attacker: ctx.user, dir: v2(0, -1), push: 15 }); }
            s.data.flash = Math.max(0, (s.data.flash ?? 0) - dt);
          } });
        },
      },
      {
        id: 'green', name: 'Grabber', color: '#3cff6a', tags: ['Summon', 'Control', 'Mobility'], cooldown: 4,
        desc: 'Summon a grabber cursor that slows to a stop and holds anything that touches it, damaging grabbed enemies. You can also grab it to swing or fly.',
        fire(ctx) {
          summon(ctx, { pos: ctx.user.weaponTip, vel: Vec2.mul(ctx.dir, 7), life: 4, style: 'grabber', r: 0.4, onUpdate: (s) => {
            s.v = Vec2.mul(s.v, 0.94);
            if (s.data.held) return;
            for (const p of ctx.engine.players) {
              if (!p.alive || !p.partBodies.some((b) => Vec2.distance(b.getPosition(), s.pos) < 0.7)) continue;
              s.data.held = p;
              tether(ctx, { a: { point: () => s.pos }, b: { body: p.parts.head.body }, len: 0.3, k: 120, life: s.life, color: '#3cff6a' });
              if (p !== ctx.user) zone(ctx, { follow: () => s.pos, r: 1, life: s.life, every: 0.4, damage: DMG.min, style: 'none' });
            }
          } });
        },
      },
      {
        id: 'purple', name: 'Recycle Bin', color: '#b06bff', tags: ['Summon', 'Control'], cooldown: 5,
        desc: 'Shoot out a bouncy recycle bin that traps the opponent or their projectiles, then launches its contents in the direction it faces a few seconds later.',
        fire(ctx) {
          const dir = Vec2.clone(ctx.dir);
          shoot(ctx, { speed: 9, gravity: 0.8, r: 0.5, solid: true, bounce: 0.6, life: 4, damage: DMG.low, push: 0, style: 'trash', hitsProjectiles: true,
            onHit: (p, t) => {
              t.addStatus('bind', 2);
              tether(ctx, { a: { point: () => p.pos }, b: { body: t.parts.torsoLower.body }, len: 0.2, k: 150, life: 2, color: '#888888',
                onEnd: () => { t.addVelocity(Vec2.mul(dir, 18)); ctx.engine.damage(t, DMG.med, { attacker: ctx.user, dir, push: 30 }); } });
            } });
        },
      },
    ],
  },

  plasmaGuns: {
    name: 'Plasma Guns', category: 'ranged', hit: D.ranged, select: 'random',
    attach: [{ hand: 'handL', pieces: held(0.14, 0.3, D.ranged, 0.25), art: 'plasmaGun' }, { hand: 'handR', pieces: held(0.14, 0.3, D.ranged, 0.25), art: 'plasmaGun' }],
    summary: 'Twin futuristic blasters: fast, short-range shots that pass through walls and knock back hard.',
    primary: { name: 'Plasma Shot', cooldown: 0.35, fire(ctx) { plasma(ctx, ctx.dir, 0.35); } },
    abilities: [
      {
        id: 'red', name: 'Rapid Fire', color: '#ff3c3c', tags: ['Damage', 'Poke'], cooldown: 4,
        desc: 'Fire 8 rapid, longer-range shots while frozen in pose. In the air the recoil can break your fall.',
        fire(ctx) {
          ctx.user.addStatus('bind', 1);
          let n = 0;
          watch(ctx, 1, (w, dt) => {
            w.data.t = (w.data.t ?? 0) - dt;
            if (w.data.t <= 0 && n < 8) { w.data.t = 0.1; n++; plasma({ ...ctx, tip: ctx.user.weaponTip }, ctx.user.aim, 0.7, PP.redPlasma / 3, '#ff3c3c'); ctx.user.addVelocity(Vec2.mul(ctx.user.aim, -1.2)); }
            return n >= 8;
          });
        },
      },
      {
        id: 'green', name: 'Balance Shot', color: '#3cff6a', tags: ['Defense', 'Mobility'], cooldown: 4,
        desc: 'Shoot both guns in opposite directions (4 shots each side), balancing you and buying time before falling into the void.',
        fire(ctx) {
          ctx.user.addStatus('float', 1.2);
          let n = 0;
          watch(ctx, 1.2, (w, dt) => {
            w.data.t = (w.data.t ?? 0) - dt;
            if (w.data.t <= 0 && n < 4) {
              w.data.t = 0.25; n++;
              plasma({ ...ctx, tip: ctx.user.endPoint('handL') }, ctx.user.aim, 0.5, PP.plasma, '#3cff6a');
              plasma({ ...ctx, tip: ctx.user.endPoint('handR') }, Vec2.neg(ctx.user.aim), 0.5, PP.plasma, '#3cff6a');
            }
            return n >= 4;
          });
        },
      },
    ],
  },

  shell: {
    name: 'Shell', category: 'ranged', hit: P.shell, select: 'random',
    attach: main(orb(0.35, P.shell, 0.3)),
    summary: 'Koopa-style shells: green bounces, red homes in, blue flies under your control and explodes.',
    abilities: [
      {
        id: 'green', name: 'Green Shell', color: '#3cff6a', tags: ['Damage', 'Poke'], cooldown: 3,
        desc: 'Thrown forward; it bounces, can be deflected and simply falls off ledges, damaging continuously on contact.',
        fire(ctx) { shoot(ctx, { speed: 11, gravity: 1, r: 0.32, solid: true, bounce: 0.5, life: 5, damage: 0.07, push: 40, pierce: true, tick: true, hitEvery: 0.5, style: 'shell', color: '#3cff6a' }); },
      },
      {
        id: 'red', name: 'Red Shell', color: '#ff3c3c', tags: ['Homing', 'Damage'], cooldown: 3,
        desc: 'Moves like the green shell but keeps pursuing your opponent. Its targeting is sloppy, especially after being deflected.',
        fire(ctx) { shoot(ctx, { speed: 9, gravity: 0.6, r: 0.32, solid: true, bounce: 0.5, life: 6, homing: 1.4, damage: 0.04, push: 35, pierce: true, tick: true, hitEvery: 0.6, style: 'shell', color: '#ff3c3c' }); },
      },
      {
        id: 'blue', name: 'Blue Shell', color: '#3c8cff', tags: ['Skill Shot', 'Burst'], cooldown: 3,
        desc: 'A winged shell unaffected by gravity that you steer with the stick. It explodes on contact with anything for decent damage and knockback.',
        fire(ctx) {
          shoot(ctx, { speed: 9, r: 0.32, life: 4, damage: DMG.med, push: 30, style: 'blueshell', color: '#3c8cff',
            onUpdate: (p) => p.body.setLinearVelocity(Vec2.add(Vec2.mul(p.vel, 0.9), Vec2.mul(ctx.user.aim, 0.9))),
            onExpire: (p, r, pos) => explode(ctx, pos, { r: 2, damage: DMG.med, push: 90, color: '#3c8cff' }) });
        },
      },
    ],
  },

  shuriken: {
    name: 'Shuriken', category: 'ranged', hit: P.shuriken, select: 'manual',
    attach: main(held(0.25, 0.25, P.shuriken, 0.25)),
    summary: 'Among the strongest weapons: shurikens pass through objects, stick in enemies and stack damage.',
    primary: {
      name: 'Shuriken Throw', cooldown: 0.7,
      fire(ctx) {
        count(ctx.user, 'shurikens');
        shoot(ctx, { speed: 20, r: 0.2, life: 3, spin: 25, damage: PP.shuriken, push: 30, stick: true, tick: true, hitEvery: 0.6, terrain: 'pass', blockable: false, style: 'shuriken' });
      },
    },
    abilities: [{
      id: 'fireball', name: 'Fireball Ninja', color: '#ff6a2a', tags: ['Mobility', 'Invulnerability'], cooldown: 0.7,
      requires: (user) => (user.statusData.shurikens ?? 0) >= 3,
      desc: 'After 3 throws your hand catches fire. Release to become a fireball: invincible, free of gravity and able to fly in all directions (a bit unstable).',
      fire(ctx) {
        ctx.user.statusData.shurikens = 0;
        ctx.user.addStatus('fly', 2, { speed: 10 });
        ctx.user.addStatus('invuln', 2);
        zone(ctx, { follow: () => ctx.user.center, r: 1.3, life: 2, every: 0.3, damage: DMG.low, push: 30, style: 'fire', color: '#ff6a2a' });
      },
    }],
  },

  slingshot: {
    name: 'Slingshot', category: 'ranged', hit: D.ranged, select: 'random',
    attach: main(held(0.3, 0.35, hit(0.03, 6, 20, 25, 15), 0.3)),
    summary: 'A wooden Y-slingshot whose prongs light up with the chosen shot. Trajectory arcs show before firing.',
    aimArc: 0.9,
    abilities: [
      {
        id: 'red', name: 'Roped Rocket', color: '#ff3c3c', tags: ['Control', 'Skill Shot'], cooldown: 3,
        desc: 'Launch a rocket that ropes onto any opponent it hits and drags them along its path. It falls fast at first, then floats; weak bounce, little damage.',
        fire(ctx) {
          shoot(ctx, { speed: 14, gravity: 0.9, r: 0.22, life: 3, solid: true, bounce: 0.3, damage: DMG.low, push: 10, pierce: true, style: 'rocket', color: '#ff3c3c',
            onHit: (p, t) => { if (!p.data) { p.data = 1; tether(ctx, { a: { body: p.body }, b: { body: t.parts.torsoLower.body }, len: 0.6, k: 120, life: 2.5, color: '#ffffff' }); p.body.setGravityScale(-0.3); } } });
        },
      },
      {
        id: 'green', name: 'Net Shot', color: '#3cff6a', tags: ['Control', 'Defense'], cooldown: 3,
        desc: 'Fire two pebbles with a rope between them. Anyone touching the rope gets stuck briefly; it also captures projectiles. Lasts ~4.5 s.',
        fire(ctx) {
          const a = shoot(ctx, { dir: rot(ctx.dir, 0.18), speed: 13, r: 0.12, life: 4.5, drag: 1.2, damage: DMG.min, push: 0, pierce: true, style: 'pebble' });
          const b = shoot(ctx, { dir: rot(ctx.dir, -0.18), speed: 13, r: 0.12, life: 4.5, drag: 1.2, damage: DMG.min, push: 0, pierce: true, style: 'pebble' });
          zone(ctx, { seg: [() => a.pos, () => b.pos], width: 0.2, life: 4.5, affects: 'all', every: 0.3, status: { bind: 0.8 }, projectiles: 'destroy', style: 'wire', color: '#e8e8e8', onUpdate: (z) => { if (!a.alive || !b.alive) z.life = 0; } });
        },
      },
      {
        id: 'purple', name: 'Boulder Shot', color: '#b06bff', tags: ['Damage', 'Zoning'], cooldown: 3,
        desc: 'Launch a giant boulder that bounces strongly off surfaces for about 4 s, dealing medium damage with little knockback.',
        fire(ctx) { shoot(ctx, { speed: 13, gravity: 1, r: 0.6, solid: true, bounce: 0.85, life: 4, density: 3, damage: DMG.med, push: 15, pierce: true, hitEvery: 0.6, style: 'boulder', spin: 4 }); },
      },
    ],
  },

  sniper: {
    name: 'Sniper', category: 'ranged', hit: P.sniper,
    attach: main(held(0.1, 0.8, P.sniper, 0.55)),
    summary: 'No active ability. A ricocheting, high-speed bullet with the highest per-shot damage; slow reload, refunded by good hits.',
    primary: {
      name: 'Rifle Shot', cooldown: 3,
      fire(ctx) {
        const { user } = ctx;
        shoot(ctx, {
          speed: 45, r: 0.07, life: 1.6, damage: 0.33, push: 40, style: 'bullet', color: '#ffe8a0', terrain: 'bounce', solid: false, trail: 6,
          damageScale: () => 1,
          onHit: (p, t, pos, body) => {
            const head = body === t.parts.head.body;
            if (head) { ctx.engine.damage(t, 0.12, { attacker: user, push: 0 }); user.ab.pcd = 0; } else user.ab.pcd = Math.min(user.ab.pcd, 1.5);
          },
          onTerrain: (p, pos) => {
            explode(ctx, pos, { r: 1.6, damage: 0, push: 0, hitsOwner: true, selfPush: 110, color: '#222222' });
            const v = p.vel;
            const shallow = Math.abs(v.y) < Math.abs(v.x);
            if (shallow && !p.data) { p.data = 1; p.body.setLinearVelocity(v2(v.x, -v.y)); return false; }
            p.expire('terrain');
            return false;
          },
        });
        return null;
      },
    },
    abilities: [],
  },

  snowball: {
    name: 'Snowball', category: 'ranged', hit: D.ranged,
    attach: main(orb(0.3, hit(0.04, 6, 30, 25, 25), 0.3)),
    summary: 'Throw snowballs that roll and grow; two colliding snowballs build a snowman with its own health bar.',
    primary: {
      name: 'Snowball Throw', cooldown: 2.75,
      fire(ctx) {
        const { user, engine } = ctx;
        shoot(ctx, {
          speed: 12, gravity: 1, r: 0.25, solid: true, bounce: 0.2, life: 9.5, damage: DMG.low, push: 25, pierce: true, hitEvery: 0.6, style: 'snowball',
          damageScale: (p) => p.scale,
          onUpdate: (p) => {
            p.scale = Math.min(2.2, 1 + p.age * 0.3);
            const f = p.body.getFixtureList();
            f.getShape().m_radius = 0.25 * p.scale * S;
            // Two snowballs touching build a snowman (one per player).
            if (user.statusData.snowman?.alive) return;
            for (const e of engine.entities) {
              if (e !== p && e.alive && e.style === 'snowball' && e.owner === user && Vec2.distance(e.pos, p.pos) < (e.scale + p.scale) * 0.27 * S) {
                buildSnowman(ctx, p.pos, p.scale + e.scale);
                e.expire('merged'); p.expire('merged');
                return;
              }
            }
          },
        });
        return null;
      },
    },
    abilities: [],
  },

  thunderbolt: {
    name: 'Thunderbolt', category: 'ranged', hit: D.ranged, select: 'random',
    attach: main(held(0.2, 0.5, hit(0.05, 8, 30, 30, 30), 0.4)),
    summary: 'Controlled lightning bolts that paralyse. Careful: the stun can hit you too.',
    abilities: [
      {
        id: 'yellow', name: 'Yellow Charge', color: '#ffe23c', tags: ['Control', 'Stun', 'Burst'], cooldown: 4,
        desc: 'Throw a bolt you steer. On impact or when its charge runs out it bursts in an electric flash that paralyses and damages.',
        fire(ctx) {
          shoot(ctx, { speed: 12, r: 0.25, life: 1.6, damage: DMG.low, push: 10, style: 'lightningball', color: '#ffe23c',
            onUpdate: (p) => p.body.setLinearVelocity(Vec2.add(Vec2.mul(p.vel, 0.92), Vec2.mul(ctx.user.aim, 1))),
            onExpire: (p, r, pos) => explode(ctx, pos, { r: 2, damage: DMG.med, push: 30, color: '#ffe23c', hitsOwner: true, selfPush: 10, status: { stun: 1.5 }, selfStatus: { stun: 1.5 } }) });
        },
      },
      {
        id: 'blue', name: 'Blue Charge', color: '#3c8cff', tags: ['Summon', 'Stun', 'Zoning'], cooldown: 5,
        desc: 'Throw a steerable bolt that creates a thundercloud on impact. The cloud strikes 9 times, paralysing and damaging, slowly follows the target, and can be ridden.',
        fire(ctx) {
          shoot(ctx, { speed: 12, r: 0.25, life: 1.6, damage: DMG.low, push: 10, style: 'lightningball', color: '#3c8cff',
            onUpdate: (p) => p.body.setLinearVelocity(Vec2.add(Vec2.mul(p.vel, 0.92), Vec2.mul(ctx.user.aim, 1))),
            onExpire: (p, r, pos) => thundercloud(ctx, Vec2.add(pos, v2(0, 3))) });
        },
      },
    ],
  },
};

const MEGA_BOMB = { id: 'mega', name: 'Mega Bomb', color: '#3cc8ff', tags: ['Burst', 'Knockback', 'AoE'], desc: 'A random bigger, glowing blue bomb with a huge blast radius and extremely high damage. It does not detonate on contact.' };
RANGED.bomb.chanceAbilities = [MEGA_BOMB];

export function arrow(ctx, o = {}) {
  return shoot(ctx, { speed: 22, gravity: 0.35, w: 0.7, h: 0.08, life: 2.5, damage: PP.arrow, push: 90, style: 'arrow', stick: false, ...o });
}

function plasma(ctx, dir, life, damage = PP.plasma, color = '#ffe23c') {
  return shoot(ctx, { dir, speed: 24, r: 0.12, life, damage, push: 55, terrain: 'pass', blockable: false, style: 'orb', color });
}

function throwWeapon2(ctx, { onHit, scale = 1 } = {}) {
  const { user } = ctx;
  user.addStatus('hidden', 2);
  return shoot(ctx, {
    speed: 15, r: 0.35 * scale, life: 2, returnAfter: 0.55, spin: 18, damage: P.boomerang.damage * scale, push: 35 * scale, pierce: true, hitEvery: 0.5,
    style: 'weapon', artKey: 'boomerang', drawScale: scale,
    onHit: (p, t, pos, body) => {
      onHit?.();
      if (body === t.parts.head.body) ctx.engine.damage(t, 0.03, { attacker: user, push: 0 });
      if (body === t.parts.shinL.body || body === t.parts.shinR.body) t.addVelocity(v2(0, 6));
    },
    onExpire: () => user.clearStatus('hidden'),
  });
}

export function buildSnowman(ctx, pos, size) {
  const { user, engine } = ctx;
  const hp = Math.round(size * 4);
  const s = summonSnowman(ctx, pos, hp);
  user.statusData.snowman = s;
  engine.spark(pos, '#ffffff', 16);
}

function summonSnowman(ctx, pos, hp) {
  return summon(ctx, { pos: Vec2.add(pos, v2(0, 0.6)), hp, r: 0.6, style: 'snowman', platform: false, onUpdate: (s, dt) => {
    s.data.hop = (s.data.hop ?? 1) - dt;
    s.v = v2(s.v.x * 0.97, s.v.y - 14 * dt);
    const ground = ctx.user.rayGround(s.pos, 0.8);
    if (ground && s.v.y < 0) s.v = v2(s.v.x * 0.8, 0);
    if (ground && s.data.hop <= 0) { s.data.hop = 1.2; s.v = v2((Math.random() - 0.5) * 10, 7); }
    if (s.pos.y < ctx.engine.arena.deathY) s.expire();
    const foe = ctx.engine.foeOf(ctx.user);
    s.data.cd = (s.data.cd ?? 0) - dt;
    if (foe?.alive && s.data.cd <= 0 && foe.partBodies.some((b) => Vec2.distance(b.getPosition(), s.pos) < 1)) {
      s.data.cd = 0.6;
      ctx.engine.damage(foe, DMG.med, { attacker: ctx.user, dir: unit(Vec2.sub(foe.center, s.pos)), push: 50 });
    }
  } });
}

function thundercloud(ctx, pos) {
  let strikes = 0;
  const cloud = summon(ctx, { pos, r: 0.9, life: 9, style: 'cloud', platform: true, onUpdate: (s, dt) => {
    const foe = ctx.engine.foeOf(ctx.user);
    if (foe?.alive) s.v = v2((foe.center.x - s.pos.x) * 0.6, 0);
    s.data.t = (s.data.t ?? 0.6) - dt;
    if (s.data.t <= 0 && strikes < 9) {
      s.data.t = 0.9;
      strikes++;
      const bottom = Vec2.add(s.pos, v2(0, -0.6));
      const groundHit = ctx.user.rayGround(bottom, 12);
      const end = groundHit ? groundHit.point : Vec2.add(bottom, v2(0, -12));
      zone(ctx, { seg: [bottom, end], width: 0.45, life: 0.25, once: true, affects: 'all', damage: DMG.low, push: 10, status: { stun: 1 }, style: 'bolt', color: '#7fc8ff' });
    }
    if (strikes >= 9 && s.data.t <= 0) s.expire();
  } });
  return cloud;
}
