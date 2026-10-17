import { Vec2 } from 'planck';
import { DMG, S, barrier, bullet, dash, explode, rot, shoot, summon, teleport, tether, throwWeapon, unit, v2, watch, zone } from '../fx.js';
import { D, P, PP, held, hit, main, orb, pole } from './shapes.js';

// The weapons the wiki lists as Special: utility, traps, status effects and control (community-wiki
// behaviour, paraphrased). Since v10.1 each is melee or ranged by its primary (category below).

const pullTo = (point, strength) => (z, b) => Vec2.mul(unit(Vec2.sub(point(), b.getPosition())), strength);

export const SPECIAL = {
  anchor: {
    name: 'Anchor', category: 'melee', wasSpecial: true, hit: D.special, select: 'random',
    attach: main(pole(1.4, 0.45, 0.3, hit(0.07, 10, 60, 55, 50), null, 0.06)),
    summary: 'A ship\'s anchor that can be thrown, spun, or turned into a chain shield.',
    abilities: [
      {
        id: 'red', name: 'Anchor Throw', color: '#ff3c3c', tags: ['Damage', 'Skill Shot'], cooldown: 4,
        desc: 'Throw the anchor followed by its chain; the impact creates a small shockwave. Great for pinning.',
        fire(ctx) { throwWeapon(ctx, { speed: 16, gravity: 0.6, r: 0.45, life: 2, hide: 2, damage: DMG.high, push: 60, terrain: 'stop', onExpire: (p, r, pos) => explode(ctx, pos, { r: 1.6, damage: DMG.low, push: 60, color: '#9aa3ad' }), onTerrain: (p, pos) => { explode(ctx, pos, { r: 1.6, damage: DMG.low, push: 60, color: '#9aa3ad' }); return true; } }); },
      },
      {
        id: 'green', name: 'Chain Shield', color: '#3cff6a', tags: ['Defense'], cooldown: 5,
        desc: 'Surround yourself with a hexagonal shield of chains. A damaged chain turns red and breaks on the next hit; the hexagon spins as you move.',
        fire(ctx) {
          const { user } = ctx;
          const z = zone(ctx, { follow: () => user.center, r: 2, life: 6, style: 'hexshield', color: '#c8d0da' });
          z.hp = 6;
          z.o.projectiles = (zz, p) => { zz.hp--; p.expire('blocked'); if (zz.hp <= 0) zz.life = 0; };
        },
      },
      {
        id: 'purple', name: 'Anchor Spin', color: '#b06bff', tags: ['Damage', 'Defense'], cooldown: 4,
        desc: 'The anchor spins clockwise around you. Pinning a target while it swings downward does very high damage.',
        fire(ctx) { ctx.user.spinDir = 1; ctx.user.addStatus('spin', 1.6, { speed: 14 }); },
      },
    ],
  },

  atom: {
    name: 'Atom', category: 'ranged', wasSpecial: true, hit: hit(0.035, 6, 20, 20, 20), select: 'random',
    attach: main(orb(0.4, hit(0.035, 6, 20, 20, 20), 0.4)),
    summary: 'A large but weak melee hitbox with three strong size-changing abilities.',
    abilities: [
      {
        id: 'green', name: 'Shrink Ray', color: '#3cff6a', tags: ['Control', 'Shrink'], cooldown: 4,
        desc: 'Launch a green orb. The opponent hit (body, weapon and hitbox) shrinks and takes more damage. Works on projectiles too.',
        fire(ctx) { shoot(ctx, { speed: 13, r: 0.25, life: 2, damage: DMG.min, push: 5, style: 'orb', color: '#3cff6a', onHit: (p, t) => t.addStatus('shrink', 5), onProjectile: (p, o) => { o.scale = 0.5; } }); },
      },
      {
        id: 'red', name: 'Enlarge Ray', color: '#ff3c3c', tags: ['Control', 'Enlarge'], cooldown: 4,
        desc: 'Launch a red projectile for low damage that enlarges the opponent\'s hit area, like Radioactive mode.',
        fire(ctx) { shoot(ctx, { speed: 13, r: 0.25, life: 2, damage: DMG.low, push: 10, style: 'orb', color: '#ff3c3c', onHit: (p, t) => t.addStatus('enlarge', 5) }); },
      },
      {
        id: 'pink', name: 'Meditation', color: '#ff6bd8', tags: ['Defense', 'Mobility', 'AoE'], cooldown: 5,
        desc: 'Create a large circle that pushes away opponents and projectiles. You meditate in the middle and can fly for a few seconds while the atom orbits, dealing low damage.',
        fire(ctx) {
          const { user } = ctx;
          user.addStatus('fly', 3, { speed: 5 });
          zone(ctx, { follow: () => user.center, r: 3.2, life: 3, every: 0.4, damage: DMG.min, style: 'atomfield', color: '#ff6bd8', projectiles: 'reflect', force: (z, b) => Vec2.mul(unit(Vec2.sub(b.getPosition(), z.pos)), 45) });
          user.spinDir = -1;
          user.addStatus('spin', 3, { speed: 8 });
        },
      },
    ],
  },

  battleAxe: {
    name: 'Battle Axe', category: 'melee', wasSpecial: true, hit: P.battleAxe, select: 'random',
    attach: main([{ hx: 0.06, hy: 1.0, cy: 1.0, hit: P.battleAxeHandle }, { hx: 0.45, hy: 0.35, cy: 1.9, ox: 0.25, hit: P.battleAxe, density: 2 }]),
    summary: 'Modelled on Stormbreaker: three abilities that reward skill and knowledge.',
    abilities: [
      {
        // [PROVEN] WeaponData "BattleAxe": ActiveDuration 30 / 100 / 150, Cooldown 50 / 250 / 150 fixed steps.
        id: 'green', name: 'Wind Current', color: '#3cff6a', tags: ['Mobility', 'Push'], cooldown: 1,
        desc: 'Spawn a wind current that carries every player, including you, in the direction its little orbs travel. Useful to escape or recover.',
        fire(ctx) {
          const dir = Vec2.clone(ctx.dir);
          zone(ctx, { pos: Vec2.add(ctx.user.center, Vec2.mul(dir, 2)), seg: [Vec2.add(ctx.user.center, Vec2.mul(dir, -1.5)), Vec2.add(ctx.user.center, Vec2.mul(dir, 6))], width: 1.6, life: 0.6, affects: 'all', style: 'windtrail', color: '#9fffb0', force: () => Vec2.mul(dir, 70) });
        },
      },
      {
        id: 'red', name: 'Axe Throw', color: '#ff3c3c', tags: ['Control', 'Stun'], cooldown: 5,
        desc: 'Throw the axe; a hit stuns the opponent for low damage. Missing leaves you exposed.',
        fire(ctx) { throwWeapon(ctx, { speed: 18, spin: -16, r: 0.5, life: 2, hide: 2, returnAfter: 0.8, terrain: 'pass', damage: DMG.low, push: 20, onHit: (p, t) => { t.addStatus('stun', 2); p.o.returnAfter = 0; } }); },
      },
      {
        id: 'pink', name: 'Lunge Shock', color: '#ff6bd8', tags: ['Mobility', 'Knockback'], cooldown: 3,
        desc: 'Lunge toward your opponent and emit a small shockwave.',
        fire(ctx) {
          const d = ctx.foe?.alive ? unit(Vec2.sub(ctx.foe.center, ctx.user.center)) : ctx.dir;
          dash(ctx, 15, 0.5, { dir: d });
          watch(ctx, 0.45, () => false, () => explode(ctx, ctx.user.weaponTip, { r: 1.8, damage: DMG.med, push: 70, color: '#ff6bd8' }));
        },
      },
    ],
  },

  basketball: {
    name: 'Basketball', category: 'ranged', wasSpecial: true, hit: D.special, select: 'aim',
    attach: main(orb(0.33, hit(0.05, 6, 30, 25, 25), 0.33)),
    summary: 'Pass it, dribble a quake or slam-dunk it: the special depends on where you aim, and needs the ball in your hands.',
    pick(ctx) {
      if (ctx.dir.y < -0.45) return 1;
      if (!ctx.grounded && ctx.dir.y > 0.45) return 2;
      return 0;
    },
    abilities: [
      {
        id: 'red', name: 'Bounce Pass', color: '#ff3c3c', tags: ['Damage', 'Skill Shot'], cooldown: 1.5,
        desc: 'Aiming up or level (on the ground): launch the ball so it bounces off opponents and surfaces, then returns to your hand. Faster cooldown than the others.',
        fire(ctx) { throwWeapon(ctx, { speed: 15, gravity: 0.8, r: 0.33, solid: true, bounce: 0.85, life: 2.4, hide: 2.4, returnAfter: 1.8, damage: DMG.med, push: 30, pierce: true, hitEvery: 0.5 }); },
      },
      {
        id: 'green', name: 'Dribble Quake', color: '#3cff6a', tags: ['Burst', 'Knockback', 'AoE'], cooldown: 3,
        desc: 'Aiming down: dribble the ball, releasing shockwaves that deal heavy damage and medium knockback.',
        fire(ctx) {
          let n = 0;
          watch(ctx, 1.2, (w, dt) => {
            w.data.t = (w.data.t ?? 0) - dt;
            if (w.data.t <= 0 && n < 3) { w.data.t = 0.35; n++; explode(ctx, ctx.user.endPoint('shinL'), { r: 2.2, damage: DMG.med, push: 55, color: '#ff8a3c' }); }
            return n >= 3;
          });
        },
      },
      {
        id: 'purple', name: 'Slam Dunk', color: '#b06bff', tags: ['Mobility', 'Knockback'], cooldown: 3,
        desc: 'Airborne and aiming up: the ball drags you upward in an arc like a dunk. Steer the arc mid-air; landing makes a small shockwave.',
        fire(ctx) {
          ctx.user.setVelocity(v2(ctx.user.facing * 6, 14));
          watch(ctx, 0.5, () => { ctx.user.addVelocity(v2(ctx.user.aim.x * 0.6, 0)); return false; }, () => {
            watch(ctx, 2.5, () => ctx.user.isGrounded(), () => explode(ctx, ctx.user.endPoint('shinL'), { r: 2, damage: DMG.med, push: 60, color: '#b06bff' }));
          });
        },
      },
    ],
  },

  grapple: {
    name: 'Grapple', category: 'ranged', wasSpecial: true, hit: P.grapple,
    attach: main(held(0.22, 0.35, P.grapple, 0.3)),
    summary: 'A hook launcher: hook anything with collision and get pulled to it.',
    abilities: [{
      id: 'gropple', name: 'Gropple', color: '#9aa3ad', tags: ['Mobility', 'Control'], cooldown: 0.3,
      desc: 'Fire the blade (curving with gravity) for up to 1 s. If it hits a wall, ceiling, weapon, player or floor it hooks and pulls you there fast; otherwise it returns. Recharges instantly once back.',
      fire(ctx) {
        const { user } = ctx;
        user.addStatus('hidden', 1.2);
        const hook = shoot(ctx, {
          speed: 24, gravity: 0.6, r: 0.18, life: 1, damage: PP.grappleShot, push: 20, terrain: 'stick', stick: true, style: 'hook',
          onStick: (p) => {
            p.life = 1.2;
            tether(ctx, { a: { body: user.parts.head.body }, b: { body: p.body }, len: Vec2.distance(user.center, p.pos), reel: 22, minLen: 1, k: 140, pullB: 0.15, life: 1.2, color: '#9aa3ad', onEnd: () => { p.expire('done'); user.clearStatus('hidden'); } });
          },
          onExpire: () => user.clearStatus('hidden'),
        });
        user.statusData.hook = hook;
      },
    }],
  },

  gauntlet: {
    name: 'Gauntlet', category: 'melee', wasSpecial: true, hit: P.gauntlet, select: 'random',
    attach: main(held(0.2, 0.28, P.gauntlet, 0.22)),
    summary: 'The most versatile weapon: five Infinity Stone abilities.',
    abilities: [
      {
        id: 'red', name: 'Reality Stone', color: '#ff3c3c', tags: ['Defense', 'Burst'], cooldown: 4,
        desc: 'Wrap the gauntlet in an orb that blocks and redirects projectiles and skills, and hits very hard when you rush the opponent.',
        fire(ctx) { zone(ctx, { follow: () => ctx.user.weaponTip, r: 1.1, life: 3, every: 0.3, damage: DMG.high * 0.6, push: 60, projectiles: 'reflect', style: 'orbfill', color: '#ff3c3c' }); },
      },
      {
        id: 'orange', name: 'Soul Stone', color: '#ff9a2a', tags: ['Burst', 'Skill Shot'], cooldown: 4,
        desc: 'Fire a small, fast projectile. Precisely aimed, it deals very high damage (up to half the opponent\'s health).',
        fire(ctx) { shoot(ctx, { speed: 26, r: 0.1, life: 1.2, damage: 0.3, push: 40, style: 'orb', color: '#ff9a2a', trail: 6 }); },
      },
      {
        id: 'green', name: 'Time Stone', color: '#3cff6a', tags: ['Control', 'Slow'], cooldown: 4,
        desc: 'Slow your opponent down while you keep moving normally for the duration.',
        fire(ctx) { ctx.foe?.addStatus('slow', 4); ctx.engine.flash('#3cff6a'); },
      },
      {
        id: 'purple', name: 'Power Stone', color: '#b06bff', tags: ['AoE', 'Damage'], cooldown: 5,
        desc: 'Summon a meteor shower at random spots in your immediate vicinity. Stay outside its range to be safe.',
        fire(ctx) {
          let n = 0;
          watch(ctx, 2.5, (w, dt) => {
            w.data.t = (w.data.t ?? 0) - dt;
            if (w.data.t <= 0 && n < 10) {
              w.data.t = 0.22; n++;
              const x = ctx.user.center.x + (Math.random() - 0.5) * 9;
              shoot({ ...ctx, tip: v2(x, ctx.user.center.y + 9) }, { dir: v2(0.2, -1), speed: 14, r: 0.3, life: 2, damage: PP.meteor, push: 40, terrain: 'die', style: 'meteor', color: '#b06bff', onExpire: (p, r, pos) => ctx.engine.blast(pos, 0.8, '#b06bff') });
            }
            return n >= 10;
          });
        },
      },
      {
        id: 'blue', name: 'Space Stone', color: '#3c8cff', tags: ['Control', 'Pull', 'Damage'], cooldown: 5,
        desc: 'Create a black hole that drifts in the aimed direction, pulling and damaging your opponent. Brutal on maps with a void.',
        fire(ctx) {
          const dir = Vec2.clone(ctx.dir);
          const z = zone(ctx, { pos: Vec2.add(ctx.user.weaponTip, Vec2.mul(dir, 1.5)), r: 4.5, life: 3, every: 0.4, damage: DMG.min, style: 'blackhole', color: '#3c8cff', force: (zz, b) => Vec2.mul(unit(Vec2.sub(zz.pos, b.getPosition())), 55) });
          z.o.onUpdate = (zz, dt) => { zz.p = Vec2.add(zz.p, Vec2.mul(dir, 2 * dt)); };
        },
      },
    ],
  },

  guitar: {
    name: 'Guitar', category: 'melee', wasSpecial: true, hit: P.guitar, select: 'random',
    attach: main([{ hx: 0.05, hy: 0.6, cy: 0.6, hit: null }, { hx: 0.35, hy: 0.45, cy: 1.5, hit: P.guitar }]),
    summary: 'An electric guitar whose coloured notes push, float and freeze time.',
    abilities: [
      {
        id: 'red', name: 'Red Beam', color: '#ff3c3c', tags: ['Push', 'Damage'], cooldown: 4,
        desc: 'Release a powerful current of red notes where you point. You can rotate it; it pushes enemies (and projectiles) toward hazards for medium damage.',
        fire(ctx) {
          watch(ctx, 1.6, (w, dt) => {
            w.data.t = (w.data.t ?? 0) - dt;
            if (w.data.t <= 0) { w.data.t = 0.08; shoot({ ...ctx, tip: ctx.user.weaponTip, dir: rot(ctx.user.aim, (Math.random() - 0.5) * 0.2) }, { speed: 12, r: 0.2, life: 0.8, damage: PP.aggressiveNote / 16, push: 30, pierce: true, hitEvery: 0.3, hitsProjectiles: true, style: 'note', color: '#ff3c3c', blockable: false }); }
            return false;
          });
        },
      },
      {
        id: 'green', name: 'Green Float', color: '#3cff6a', tags: ['Mobility', 'Control', 'AoE'], cooldown: 4,
        desc: 'Green notes surround you: you float, and anyone nearby is lifted into the air for minor area damage. Great for saving yourself from hazards.',
        fire(ctx) {
          ctx.user.addStatus('float', 2.5);
          ctx.user.addVelocity(v2(0, 5));
          zone(ctx, { follow: () => ctx.user.center, r: 3, life: 2.5, every: 0.4, damage: DMG.min, style: 'notes', color: '#3cff6a', force: () => v2(0, 32) });
        },
      },
      {
        id: 'pink', name: 'Pink Slow', color: '#ff6bd8', tags: ['Control', 'Freeze', 'Damage'], cooldown: 5,
        desc: 'Throw the guitar for medium damage; where it lands, a field of purple notes freezes time for you, enemies and projectiles alike.',
        fire(ctx) {
          throwWeapon(ctx, { speed: 15, spin: 10, r: 0.45, life: 1, hide: 3.5, damage: DMG.med, push: 30,
            onExpire: (p, r, pos) => zone(ctx, { pos, r: 2.6, life: 2.5, affects: 'all', every: 0.2, status: { freeze: 0.3 }, projectiles: 'slow', style: 'notes', color: '#ff6bd8' }) });
        },
      },
    ],
  },

  harp: {
    name: 'Harp', category: 'ranged', wasSpecial: true, hit: P.harp, select: 'random',
    attach: main(held(0.35, 0.45, P.harp, 0.4)),
    summary: 'Works like the Guitar: notes that hit hard or bind the enemy.',
    abilities: [
      {
        id: 'red', name: 'Wavy Note', color: '#ff3c3c', tags: ['Damage', 'Knockback'], cooldown: 3,
        desc: 'A note that travels in a sine wave and explodes on the opponent for good damage and medium knockback.',
        fire(ctx) {
          const dir = Vec2.clone(ctx.dir), perp = v2(-ctx.dir.y, ctx.dir.x);
          shoot(ctx, { speed: 10, r: 0.22, life: 2.5, damage: DMG.med, push: 50, style: 'note', color: '#ff3c3c',
            onUpdate: (p) => p.body.setLinearVelocity(Vec2.add(Vec2.mul(dir, 10), Vec2.mul(perp, Math.cos(p.age * 9) * 7))),
            onHit: (p) => explode(ctx, p.pos, { r: 1.3, damage: DMG.low, push: 50, color: '#ff3c3c' }) });
        },
      },
      {
        id: 'green', name: 'Orbit Note', color: '#3cff6a', tags: ['Defense', 'Damage'], cooldown: 4,
        desc: 'A note orbits you in an ever-growing circle, damaging enemies and deflecting projectiles. Good for traps and dodgers.',
        fire(ctx) {
          const { user } = ctx;
          shoot(ctx, { speed: 1, r: 0.25, life: 5, damage: PP.followingNote / 3, push: 30, pierce: true, hitEvery: 0.5, hitsProjectiles: true, blockable: false, terrain: 'pass', style: 'note', color: '#3cff6a',
            onUpdate: (p) => { const a = p.age * 4; const r = 1.2 + p.age * 0.6; p.body.setTransform(Vec2.add(user.center, v2(Math.cos(a) * r, Math.sin(a) * r)), 0); p.body.setLinearVelocity(v2(0, 0)); } });
        },
      },
      {
        id: 'purple', name: 'Binding Note', color: '#b06bff', tags: ['Control', 'Disable'], cooldown: 3,
        desc: 'A fast, straight note that completely disables the enemy\'s movement (they can still use abilities). Damage depends on the body part hit.',
        fire(ctx) { shoot(ctx, { speed: 24, r: 0.2, life: 1.2, damage: DMG.low, push: 5, style: 'note', color: '#b06bff', onHit: (p, t, pos, body) => { t.addStatus('bind', 2.2); if (body === t.parts.head.body) ctx.engine.damage(t, DMG.low, { attacker: ctx.user, push: 0 }); } }); },
      },
    ],
  },

  hoverboard: {
    name: 'Hoverboard', category: 'melee', wasSpecial: true, hit: P.hoverboard, select: 'manual',
    attach: main(held(0.55, 0.12, P.hoverboard, 0.25)),
    summary: 'Held as a melee board; a charge bar powers flight and a board throw.',
    passiveDesc: 'A charge bar drains while you fly and refills on foot; more charge means longer flight.',
    passive(user, input, dt) {
      const s = user.statusData;
      s.bar = s.bar ?? 1;
      if (user.has('hover')) { s.bar = Math.max(0, s.bar - dt / 3); if (s.bar <= 0) user.clearStatus('hover'); }
      else s.bar = Math.min(1, s.bar + dt / 4);
      if (user.has('hover')) {
        const v = Vec2.mul(v2(input.x, input.y), 9);
        for (const b of user.partBodies) b.setLinearVelocity(Vec2.add(Vec2.mul(b.getLinearVelocity(), 0.9), Vec2.mul(v, 0.1)));
      }
    },
    abilities: [
      {
        id: 'flight', name: 'Flight', color: '#3cd8ff', tags: ['Mobility'], cooldown: 0.5,
        requires: (user) => !user.has('hover') && (user.statusData.bar ?? 1) > 0.3,
        desc: 'With enough charge, hop onto the board and take off. Bump into the opponent for medium damage or hover away; the bar drains while flying.',
        fire(ctx) { ctx.user.addStatus('hover', 10); ctx.user.addStatus('dash', 3); },
      },
      {
        id: 'throw', name: 'Board Throw', color: '#ff3c3c', tags: ['Damage', 'Skill Shot'], cooldown: 3.5,
        requires: (user) => user.has('hover'),
        desc: 'While airborne, throw the board at the opponent. Medium range, passes through walls, medium-high damage.',
        fire(ctx) { ctx.user.clearStatus('hover'); throwWeapon(ctx, { speed: 18, spin: 10, r: 0.5, life: 1, hide: 1.6, damage: DMG.high, push: 60, terrain: 'pass', blockable: false }); },
      },
    ],
  },

  lantern: {
    name: 'Lantern', category: 'ranged', wasSpecial: true, hit: P.lantern, select: 'timed', cycleTime: 3,
    attach: main(held(0.25, 0.3, P.lantern, 0.4)),
    summary: 'Gleam: every 3 s it flickers to a random ability. Unconventional, high-risk control tools.',
    abilities: [
      {
        id: 'purple', name: 'Spectral Prison', color: '#b06bff', tags: ['Summon', 'Control', 'Damage'], cooldown: 5,
        desc: 'Fire a fast dot that stops at the enemy\'s height or on the ground. After 1 s a spectral prison drops there for 5 s, blocking outside attacks and damaging on its border. You can stand on top.',
        fire(ctx) {
          const foeY = ctx.foe?.center.y ?? 0;
          shoot(ctx, { speed: 16, r: 0.15, life: 1.2, damage: 0, push: 0, pierce: true, terrain: 'die', style: 'orb', color: '#b06bff',
            onUpdate: (p) => { if (Math.abs(p.pos.y - foeY) < 0.4 && p.age > 0.15) p.expire('mark'); },
            onExpire: (p, r, pos) => watch(ctx, 1, () => false, () => prison(ctx, pos)) });
        },
      },
      {
        id: 'green', name: 'Energy Field', color: '#3cff6a', tags: ['Control', 'Zoning', 'AoE'], cooldown: 5,
        desc: 'A large field centred on you for 4.5 s. Enemies and projectiles inside are trapped with you; those at the green ring are pulled inward. It deflects some attacks and now deals damage.',
        fire(ctx) {
          const c = Vec2.clone(ctx.user.center);
          zone(ctx, { pos: c, r: 4.5, life: 4.5, every: 0.5, damage: DMG.min, style: 'ring', color: '#3cff6a', projectiles: 'reflect',
            force: (z, b) => { const d = Vec2.distance(b.getPosition(), c); return d > 3.3 ? Vec2.mul(unit(Vec2.sub(c, b.getPosition())), 70) : null; } });
        },
      },
      {
        id: 'red', name: 'Slow Flame', color: '#ff3c3c', tags: ['Zoning', 'Control', 'Damage'], cooldown: 5,
        desc: 'Release a slow red flame that travels forward for 5 s, continuously pushing enemies back with damage ticks.',
        fire(ctx) {
          const dir = Vec2.clone(ctx.dir);
          shoot(ctx, { speed: 2.5, r: 0.7, life: 5, damage: DMG.low * 0.7, push: 25, pierce: true, tick: true, hitEvery: 0.35, terrain: 'pass', blockable: false, style: 'flame', color: '#ff5a2a',
            onHit: (p, t) => t.addVelocity(Vec2.mul(dir, 2)) });
        },
      },
    ],
  },

  lightWheels: {
    name: 'Light Wheels', category: 'melee', wasSpecial: true, hit: P.wheel,
    attach: [{ hand: 'shinL', pieces: orb(0.3, P.wheel, 0.15), art: 'wheel' }, { hand: 'shinR', pieces: orb(0.3, P.wheel, 0.15), art: 'wheel' }],
    summary: 'Wheels on your feet. Releasing switches into a fast car mode with boosted damage.',
    abilities: [{
      id: 'car', name: 'Wheelie Mode', color: '#3cd8ff', tags: ['Mobility', 'Damage', 'Versatile'], cooldown: 0.8,
      desc: 'Turn into a vehicle: faster, with blue circles on the wheels meaning increased damage. Switch back mid-air while aiming to deliver a powerful kick with heavy knockback.',
      fire(ctx) {
        const { user } = ctx;
        if (user.has('car')) {
          user.clearStatus('car');
          if (!ctx.grounded) { dash(ctx, 12, 0.5); }
        } else user.addStatus('car', 30);
      },
    }],
  },

  magnet: {
    name: 'Magnet', category: 'melee', wasSpecial: true, hit: P.magnet, select: 'random',
    attach: main(held(0.35, 0.3, P.magnet, 0.3)),
    summary: 'Strong melee for a special weapon, with three abilities that hinder movement.',
    abilities: [
      {
        id: 'purple', name: 'Pole Exchange', color: '#b06bff', tags: ['Control', 'Pull', 'Push'], cooldown: 4,
        desc: 'Attract the opponent toward the magnet; if they get too close or touch it, attraction flips to repulsion. Aimed down, it slows your fall.',
        fire(ctx) {
          const { user } = ctx;
          if (ctx.dir.y < -0.5) user.addStatus('float', 3);
          zone(ctx, { follow: () => user.weaponTip, r: 8, life: 3, style: 'magnetfield', color: '#b06bff',
            force: (z, b) => { const d = Vec2.sub(user.weaponTip, b.getPosition()); return d.length() < 1.5 ? Vec2.mul(unit(d), -160) : Vec2.mul(unit(d), 35); } });
        },
      },
      {
        id: 'green', name: 'Grab Orb', color: '#3cff6a', tags: ['Control', 'Defense'], cooldown: 4,
        desc: 'Summon a green orb in front of the magnet that captures the opponent inside and drags them around with you. It also stops every projectile.',
        fire(ctx) {
          const { user } = ctx;
          const c = () => Vec2.add(user.weaponTip, Vec2.mul(user.aim, 1));
          zone(ctx, { follow: c, r: 1.3, life: 3, projectiles: 'destroy', style: 'orbfill', color: '#3cff6a', force: (z, b) => Vec2.mul(Vec2.sub(c(), b.getPosition()), 60), every: 0.5, damage: DMG.min });
        },
      },
      {
        id: 'red', name: 'Magnet Throw', color: '#ff3c3c', tags: ['Zoning', 'Pull', 'Damage'], cooldown: 4,
        desc: 'Throw the magnet; it stops at a set distance or on a surface and creates a gravitational circle attracting everything toward it with low-medium damage over time.',
        fire(ctx) {
          throwWeapon(ctx, { speed: 14, r: 0.35, life: 0.6, hide: 4.6, damage: DMG.low, push: 10, terrain: 'die',
            onExpire: (p, r, pos) => {
              zone(ctx, { pos, r: 4, life: 4, every: 0.4, damage: DMG.low, style: 'magnetfield', color: '#ff3c3c', force: pullTo(() => pos, 50) });
              zone(ctx, { pos, r: 0.4, life: 4, style: 'magnet', color: '#ff3c3c' });
            }, unhideOnExpire: false });
          watch(ctx, 4.6, () => false, () => ctx.user.clearStatus('hidden'));
        },
      },
    ],
  },

  paintBrush: {
    name: 'Paint Brush', category: 'melee', wasSpecial: true, hit: P.paintbrush,
    attach: main([{ hx: 0.05, hy: 0.8, cy: 0.8, hit: P.paintbrushHandle }, { hx: 0.16, hy: 0.25, cy: 1.75, hit: P.paintbrush }]),
    summary: 'One skill, three outcomes depending on what the paint beam hits.',
    abilities: [{
      id: 'paint', name: 'Paint Grapple', color: '#ff9a2a', tags: ['Control', 'Summon', 'Versatile'], cooldown: 3,
      desc: 'Fire a paint beam. On the enemy it latches at a fixed distance so you can fling them. On a surface it builds a bouncy steel beam as long as the paint line. If it hits nothing, it drops a heavy wooden crate.',
      fire(ctx) {
        const start = Vec2.clone(ctx.user.weaponTip);
        shoot(ctx, {
          speed: 20, r: 0.15, life: 0.6, damage: PP.ink / 2, push: 10, style: 'paint', color: '#ff9a2a', trail: 20,
          onHit: (p, t) => tether(ctx, { a: { body: ctx.user.mainWeaponBody, local: v2(0, -1.9 * S) }, b: { body: t.parts.torsoLower.body }, len: Vec2.distance(ctx.user.weaponTip, t.center), k: 160, life: 3, color: '#ff9a2a' }),
          onTerrain: (p, pos) => {
            const d = Vec2.sub(pos, start);
            barrier(ctx, { pos: Vec2.add(start, Vec2.mul(d, 0.5)), angle: Math.atan2(d.y, d.x), w: Math.max(1, d.length()), h: 0.25, life: 6, bounce: 0.8, style: 'steel', color: '#9aa3ad' });
            p.expire('built');
            return false;
          },
          onExpire: (p, reason, pos) => {
            if (reason !== 'timeout') return;
            const crate = barrier(ctx, { pos, w: 1.2, h: 1.2, type: 'dynamic', life: 6, density: 4, style: 'crate', color: '#a0703c' });
            zone(ctx, { follow: () => crate.pos, r: 1, life: 6, every: 0.5, style: 'none', onTouch: (z, t) => { if (crate.body.getLinearVelocity().length() > 4) ctx.engine.damage(t, PP.ink, { attacker: ctx.user, dir: v2(0, -1), push: 40 }); } });
          },
        });
      },
    }],
  },

  portalGun: {
    name: 'Portal Gun', category: 'melee', wasSpecial: true, hit: P.portalGun, select: 'cycle',
    attach: main(held(0.2, 0.4, P.portalGun, 0.3)),
    summary: 'The only weapon that teleports between two placed portals.',
    abilities: [
      {
        id: 'green', name: 'Green Portal', color: '#3cff6a', tags: ['Zoning', 'Push'], cooldown: 1,
        desc: 'Shoot a green projectile that opens an unconnected portal which repels anyone close by (about Magnet range).',
        fire(ctx) { portalShot(ctx, 'green'); },
      },
      {
        id: 'blue', name: 'Blue Portal', color: '#3c8cff', tags: ['Control', 'Pull', 'Mobility'], cooldown: 1,
        desc: 'Open a blue portal that attracts players. Once both exist they connect (black fill): enemies and projectiles touching one are teleported to the other, taking light damage. Portals fade after a while.',
        fire(ctx) { portalShot(ctx, 'blue'); },
      },
    ],
  },

  potion: {
    name: 'Potion', category: 'ranged', wasSpecial: true, hit: P.potion, select: 'random',
    attach: main(held(0.2, 0.3, P.potion, 0.3)),
    summary: 'Throw a green bottle or drink the purple one to grow (three uses).',
    abilities: [
      {
        id: 'green', name: 'Green Bottle', color: '#3cff6a', tags: ['Zoning', 'Push', 'Damage'], cooldown: 3,
        desc: 'Throw a bottle that shatters into a repelling cloud, damaging anything it touches. Bigger while the purple potion is active.',
        fire(ctx) {
          const big = ctx.user.has('giant') ? 1.6 : 1;
          shoot(ctx, { speed: 12, gravity: 0.8, r: 0.2, life: 3, damage: PP.potionThrow, push: 10, style: 'bottle', color: '#3cff6a', spin: 10,
            onExpire: (p, r, pos) => zone(ctx, { pos, r: 2 * big, life: 3, every: 0.35, damage: DMG.low, style: 'smoke', color: '#3cff6a', force: (z, b) => Vec2.mul(unit(Vec2.sub(b.getPosition(), z.pos)), 30) }) });
        },
      },
      {
        id: 'purple', name: 'Big Drink', color: '#b06bff', tags: ['Enlarge', 'Mobility', 'Burst'], cooldown: 3,
        requires: (user) => (user.statusData.drinks ?? 0) < 3,
        desc: 'Drink to enlarge yourself and your projectiles, and lunge forward. Only three per round; a landed lunge bursts into particles.',
        fire(ctx) {
          ctx.user.statusData.drinks = (ctx.user.statusData.drinks ?? 0) + 1;
          ctx.user.addStatus('giant', 6);
          ctx.user.setWeaponScale(1.4);
          watch(ctx, 6, () => false, () => ctx.user.setWeaponScale(1));
          dash(ctx, 12, 0.4);
        },
      },
    ],
  },

  scepter: {
    name: 'Scepter', category: 'ranged', wasSpecial: true, hit: P.scepter, select: 'timed', cycleTime: 3,
    attach: main([{ hx: 0.05, hy: 0.9, cy: 0.9, hit: null }, { hx: 0.22, hy: 0.22, cy: 1.95, hit: P.scepter }]),
    summary: 'One of the oldest, most powerful weapons; automatically cycles between three magic skills.',
    abilities: [
      {
        id: 'red', name: 'Arcane Blast', color: '#ff3c3c', tags: ['Skill Shot', 'Burst', 'Knockback'], cooldown: 3,
        desc: 'Fire a red blast that passes through terrain and only explodes on the opponent or their weapon. The centre deals the strongest damage and knockback.',
        fire(ctx) { shoot(ctx, { speed: 13, r: 0.45, life: 2, damage: DMG.high, push: 80, terrain: 'pass', blockable: 'destroy', style: 'orb', color: '#ff3c3c', onExpire: (p, r, pos) => { if (r !== 'timeout') explode(ctx, pos, { r: 1.5, damage: DMG.low, push: 50, color: '#ff3c3c' }); } }); },
      },
      {
        id: 'green', name: 'Green Barrier', color: '#3cff6a', tags: ['Defense', 'Zoning', 'Mobility'], cooldown: 3,
        desc: 'Create a small green wall in the aimed direction that blocks projectiles and works as a platform for a jump boost.',
        fire(ctx) {
          const pos = Vec2.add(ctx.user.weaponTip, Vec2.mul(ctx.dir, 1.4));
          barrier(ctx, { pos, angle: Math.atan2(ctx.dir.y, ctx.dir.x), w: 0.35, h: 2.2, life: 4, bounce: 0.5, style: 'energy', color: '#3cff6a' });
        },
      },
      {
        id: 'purple', name: 'Pink Blink', color: '#ff6bd8', tags: ['Mobility', 'Control', 'Poke'], cooldown: 3,
        desc: 'Fire a pink projectile; when it stops you teleport there in an explosion that deals light damage and knocks nearby enemies back.',
        fire(ctx) {
          shoot(ctx, { speed: 14, drag: 2.5, r: 0.25, life: 0.9, damage: 0, push: 0, pierce: true, terrain: 'die', style: 'orb', color: '#ff6bd8',
            onExpire: (p, r, pos) => { teleport(ctx.user, pos); explode(ctx, pos, { r: 2, damage: DMG.low, push: 60, color: '#ff6bd8' }); } });
        },
      },
    ],
  },

  shovel: {
    name: 'Shovel', category: 'melee', wasSpecial: true, hit: D.special, select: 'cycle',
    attach: main([{ hx: 0.05, hy: 0.75, cy: 0.75, hit: null }, { hx: 0.34, hy: 0.52, cy: 2.04, hit: hit(0.06, 8, 40, 40, 35) }]),
    summary: 'A Shovel Knight homage whose abilities cycle in a fixed order.',
    abilities: [
      {
        id: 'red', name: 'Dirt Shot', color: '#ff3c3c', tags: ['Damage', 'Spread'], cooldown: 3,
        desc: 'Launch 3 dirt chunks that deal damage at short range; works as a shotgun up close.',
        fire(ctx) { for (const a of [-0.3, 0, 0.3]) shoot(ctx, { dir: rot(ctx.dir, a), speed: 13, gravity: 0.8, r: 0.18, life: 1, damage: DMG.med, push: 30, style: 'dirt' }); },
      },
      {
        id: 'purple', name: 'Shovel Drop', color: '#b06bff', tags: ['Mobility', 'Damage'], cooldown: 3,
        desc: 'Ride the shovel like a pogo stick: bounce off the ground (spraying 2 dirt chunks each side) or off enemies for medium damage. Even works on hazards.',
        fire(ctx) {
          const { user, engine } = ctx;
          user.addStatus('pogo', 3);
          watch(ctx, 3, (w, dt) => {
            w.data.cd = (w.data.cd ?? 0) - dt;
            const foot = user.endPoint('shinL');
            const foe = ctx.foe;
            const onFoe = foe?.alive && foe.partBodies.some((b) => Vec2.distance(b.getPosition(), foot) < 0.8);
            const onGround = user.rayGround(foot, 0.6) || foot.y < engine.arena.deathY + 0.8;
            if (w.data.cd <= 0 && (onFoe || onGround) && user.parts.torsoLower.body.getLinearVelocity().y <= 0.5) {
              w.data.cd = 0.3;
              user.setVelocity(v2(user.aim.x * 4, 13));
              if (onFoe) engine.damage(foe, DMG.med, { attacker: user, dir: v2(0, -1), push: 40 });
              else for (const s of [-1, 1]) for (const a of [0.4, 0.8]) shoot({ ...ctx, tip: foot }, { dir: unit(v2(s * a, 1)), speed: 8, gravity: 1, r: 0.14, life: 0.8, damage: DMG.low, push: 15, style: 'dirt' });
            }
            return false;
          });
        },
      },
    ],
  },

  snowflake: {
    name: 'Snowflake', category: 'ranged', wasSpecial: true, hit: P.snowflake,
    attach: main(held(0.35, 0.35, P.snowflake, 0.35)),
    summary: 'A giant snowflake that fires ice spikes.',
    abilities: [{
      id: 'spikes', name: 'Ice Spikes', color: '#8fe8ff', tags: ['Damage', 'Zoning'], cooldown: 3,
      desc: 'Fire a burst of ice spikes in the stick direction. While airborne, the recoil pushes you back.',
      fire(ctx) {
        for (let i = 0; i < 5; i++) watch(ctx, 0.06 * i + 0.01, () => false, () => shoot({ ...ctx, tip: ctx.user.weaponTip }, { dir: rot(ctx.dir, (Math.random() - 0.5) * 0.3), speed: 18, w: 0.5, h: 0.12, life: 0.9, damage: PP.icePick * 1.5, push: 25, style: 'icespike', color: '#bff4ff' }));
        if (!ctx.grounded) ctx.user.addVelocity(Vec2.mul(ctx.dir, -7));
      },
    }],
  },

  soap: {
    name: 'Soap', category: 'ranged', wasSpecial: true, hit: D.special, select: 'random',
    attach: main(held(0.3, 0.18, hit(0.06, 6, 30, 30, 30), 0.2)),
    summary: 'Bubbles for hindrance, shielding and an invincible rush. Extreme recovery.',
    abilities: [
      {
        id: 'red', name: 'Bubble Throw', color: '#ff3c3c', tags: ['Zoning', 'Control'], cooldown: 3.5,
        desc: 'Throw the soap a medium distance; it drops and releases red bubbles that float up slowly (3 s each) for minimal damage. The bar trips opponents like a banana.',
        fire(ctx) {
          throwWeapon(ctx, { speed: 11, gravity: 1, w: 0.6, h: 0.3, solid: true, bounce: 0.2, life: 3, hide: 3, damage: DMG.min, push: 5, pierce: true, onHit: (p, t) => t.addStatus('trip', 0.8),
            onUpdate: (p, dt) => { p.data = (p.data ?? 0.5) - dt; if (p.data <= 0 && p.age > 0.5) { p.data = 0.35; shoot({ ...ctx, tip: p.pos }, { dir: v2((Math.random() - 0.5) * 0.4, 1), speed: 1.5, r: 0.25, life: 3, damage: DMG.min, push: 5, style: 'bubble', color: '#ff8a8a', pierce: true, blockable: false }); } } });
        },
      },
      {
        id: 'green', name: 'Bubble Shield', color: '#3cff6a', tags: ['Defense', 'Invulnerability', 'Mobility'], cooldown: 3.5,
        desc: 'A bubble surrounds you, blocking all damage and lifting you up. Bumping the enemy transfers the bubble to them for slight damage (it doesn\'t protect them).',
        fire(ctx) {
          const { user } = ctx;
          user.addStatus('invuln', 3);
          user.addStatus('float', 3);
          zone(ctx, { follow: () => user.center, r: 1.8, life: 3, once: true, style: 'bubblefill', color: '#bfffd0', projectiles: 'destroy',
            onTouch: (zz, t) => { user.clearStatus('invuln'); user.clearStatus('float'); zz.life = 0; t.addStatus('float', 2); ctx.engine.damage(t, DMG.low, { attacker: user, push: 10 }); zone({ ...ctx }, { follow: () => t.center, r: 1.8, life: 2, style: 'bubblefill', color: '#bfffd0' }); } });
        },
      },
      {
        id: 'purple', name: 'Bubble Rush', color: '#b06bff', tags: ['Mobility', 'Invulnerability', 'Damage'], cooldown: 3.5,
        desc: 'Covered in foam you become immune, and rush in the stick direction through the enemy, damaging them on the way. Doesn\'t pass through walls.',
        fire(ctx) {
          dash(ctx, 17, 0.6, { invuln: true, gravity: false });
          zone(ctx, { follow: () => ctx.user.center, r: 1.4, life: 0.6, once: true, damage: DMG.med, push: 30, style: 'foam', color: '#ffd0f0' });
        },
      },
    ],
  },

  spring: {
    name: 'Spring', category: 'ranged', wasSpecial: true, hit: D.special, select: 'random',
    attach: main(held(0.3, 0.3, hit(0.05, 8, 40, 35, 35), 0.3)),
    summary: 'A Sonic-style spring: punch with it, throw it, or place floating trampolines.',
    abilities: [
      {
        id: 'red', name: 'Spring Punch', color: '#ff3c3c', tags: ['Damage', 'Knockback', 'Defense'], cooldown: 3,
        desc: 'Fire the spring out on its chain very quickly for decent damage, pushing enemies (and some projectiles) back. It latches onto surfaces but doesn\'t pull you.',
        fire(ctx) {
          const p = shoot(ctx, { speed: 26, r: 0.3, life: 0.35, damage: DMG.med, push: 80, hitsProjectiles: true, style: 'spring', returnAfter: 0.2, returnSpeed: 26 });
          tether(ctx, { a: { body: ctx.user.mainWeaponBody }, b: { body: p.body }, len: 4, k: 0, life: 0.4, color: '#c8c8c8', until: () => !p.alive });
        },
      },
      {
        id: 'green', name: 'Bouncy Spring', color: '#3cff6a', tags: ['Damage', 'Knockback'], cooldown: 3,
        desc: 'Throw the spring as a bouncy projectile for ~3.5 s; slightly less damage than the punch but decent knockback.',
        fire(ctx) { shoot(ctx, { speed: 13, gravity: 0.9, r: 0.3, solid: true, bounce: 0.95, life: 3.5, damage: DMG.low, push: 70, pierce: true, hitEvery: 0.5, style: 'spring', spin: 6 }); },
      },
      {
        id: 'purple', name: 'Floating Spring', color: '#b06bff', tags: ['Summon', 'Zoning', 'Mobility'], cooldown: 3,
        desc: 'Place a slow floating spring trap for ~10.5 s (max 3) with minimal damage but great knockback. You can jump off it.',
        fire(ctx) {
          const { user } = ctx;
          user.statusData.springs = (user.statusData.springs ?? []).filter((s) => s.alive);
          if (user.statusData.springs.length >= 3) user.statusData.springs.shift().expire();
          const s = summon(ctx, { pos: user.weaponTip, vel: Vec2.mul(ctx.dir, 1.2), life: 10.5, r: 0.45, style: 'springtrap', platform: true, onUpdate: (ss, dt) => {
            ss.v = Vec2.mul(ss.v, 0.99);
            ss.data.cd = (ss.data.cd ?? 0) - dt;
            for (const p of ctx.engine.players) {
              if (!p.alive || ss.data.cd > 0 || !p.partBodies.some((b) => Vec2.distance(b.getPosition(), ss.pos) < 0.8)) continue;
              ss.data.cd = 0.4;
              p.addVelocity(v2(0, 16));
              if (p !== user) ctx.engine.damage(p, DMG.min, { attacker: user, dir: v2(0, 1), push: 60 });
            }
          } });
          user.statusData.springs.push(s);
        },
      },
    ],
  },

  trident: {
    name: 'Trident', category: 'melee', wasSpecial: true, hit: D.special, select: 'random',
    attach: main([{ hx: 0.05, hy: 1.4, cy: 1.3, hit: null }, { hx: 0.3, hy: 0.3, cy: 2.75, hit: hit(0.07, 8, 45, 40, 40) }]),
    summary: 'A pure white trident that lights up in the ready ability\'s colour.',
    abilities: [
      {
        id: 'red', name: 'Trident Throw', color: '#ff3c3c', tags: ['Damage', 'Control', 'Skill Shot'], cooldown: 3.5,
        desc: 'Throw the trident a great distance. It pushes any opponent it touches while continuously damaging them, then reappears in your hand after a second.',
        fire(ctx) { const dir = Vec2.clone(ctx.dir); throwWeapon(ctx, { speed: 22, w: 2.6, h: 0.2, life: 1, hide: 1, damage: DMG.low, push: 20, pierce: true, tick: true, hitEvery: 0.15, onHit: (p, t) => t.addVelocity(Vec2.mul(dir, 1.5)) }); },
      },
      {
        id: 'blue', name: 'Whirlpool Surf', color: '#3c8cff', tags: ['AoE', 'Control', 'Mobility'], cooldown: 3.5,
        desc: 'Surf forward on a large whirlpool for 1 s, dragging nearby opponents along and damaging them. Aim up to use it as recovery.',
        fire(ctx) {
          const { user } = ctx;
          dash(ctx, 12, 1, { gravity: false });
          zone(ctx, { follow: () => user.center, r: 2.4, life: 1, every: 0.2, damage: DMG.low * 0.6, style: 'whirlpool', color: '#3c8cff', force: (z, b) => Vec2.add(Vec2.mul(user.parts.torsoLower.body.getLinearVelocity(), 3), Vec2.mul(unit(Vec2.sub(z.pos, b.getPosition())), 20)) });
        },
      },
      {
        id: 'purple', name: 'Fish Missile', color: '#b06bff', tags: ['Homing', 'Damage', 'Summon'], cooldown: 3.5,
        desc: 'Summon a fish missile that rises for 1 s, then locks on and accelerates at the target. Easily pushed off course, and it has a platform on top you can stand on.',
        fire(ctx) {
          shoot(ctx, { pos: Vec2.add(ctx.user.center, v2(ctx.user.facing * 1.5, -1)), dir: v2(0, 1), speed: 3, r: 0.4, life: 4, damage: DMG.med, push: 40, pierce: true, hitEvery: 0.5, terrain: 'pass', style: 'fish',
            onUpdate: (p) => { if (p.age > 1) { const foe = ctx.engine.foeOf(ctx.user); if (foe?.alive) p.body.setLinearVelocity(Vec2.add(Vec2.mul(p.vel, 0.94), Vec2.mul(unit(Vec2.sub(foe.center, p.pos)), 1.1))); } } });
        },
      },
    ],
  },

  umbrella: {
    name: 'Umbrella', category: 'melee', wasSpecial: true, hit: hit(0.03, 6, 15, 15, 15), select: 'random',
    attach: main([{ hx: 0.04, hy: 0.9, cy: 0.9, hit: null }, { hx: 0.55, hy: 0.15, cy: 1.85, hit: hit(0.03, 6, 15, 15, 15) }]),
    summary: 'Minimal base damage, but a water stream, a floating shield and a spinning canopy.',
    abilities: [
      {
        id: 'red', name: 'Water Stream', color: '#3c8cff', tags: ['Damage', 'Mobility'], cooldown: 4,
        desc: 'Shoot a gravity-arced water stream where the stick points for 4 s, dealing decent damage. Aiming down propels you upward.',
        fire(ctx) {
          watch(ctx, 4, (w, dt) => {
            w.data.t = (w.data.t ?? 0) - dt;
            if (w.data.t <= 0) { w.data.t = 0.07; shoot({ ...ctx, tip: ctx.user.weaponTip, dir: ctx.user.aim }, { speed: 13, gravity: 0.6, r: 0.12, life: 0.9, damage: DMG.min, push: 10, pierce: true, hitEvery: 0.25, blockable: false, style: 'water', color: '#5cb8ff' }); }
            if (ctx.user.aim.y < -0.5) ctx.user.addVelocity(v2(0, 18 * dt));
            return false;
          });
        },
      },
      {
        id: 'green', name: 'Para-Float', color: '#3cff6a', tags: ['Mobility', 'Defense'], cooldown: 4,
        desc: 'Float in the stick\'s direction (straight up if released). The open canopy also acts as a shield.',
        fire(ctx) {
          const { user } = ctx;
          user.addStatus('float', 3);
          zone(ctx, { follow: () => user.weaponTip, r: 1, life: 3, projectiles: 'destroy', style: 'none' });
          watch(ctx, 3, () => { user.addVelocity(Vec2.mul(user.aim.length() > 0.3 ? user.aim : v2(0, 1), 0.35)); return false; });
        },
      },
      {
        id: 'pink', name: 'Umbrella Layer', color: '#ff6bd8', tags: ['Defense', 'Damage'], cooldown: 4,
        desc: 'The umbrella opens into a spinning protective layer around you that blocks attacks and hurts opponents. It angles toward where you face.',
        fire(ctx) {
          const { user } = ctx;
          user.setWeaponScale(1.7);
          user.addStatus('spin', 2.5, { speed: 12 });
          zone(ctx, { follow: () => user.center, r: 2.1, life: 2.5, every: 0.3, damage: DMG.low, push: 40, projectiles: 'destroy', style: 'ring', color: '#ff6bd8' });
          watch(ctx, 2.5, () => false, () => user.setWeaponScale(1));
        },
      },
    ],
  },

  wrench: {
    name: 'Wrench', category: 'melee', wasSpecial: true, hit: D.special,
    attach: main([{ hx: 0.06, hy: 0.7, cy: 0.7, hit: null }, { hx: 0.28, hy: 0.22, cy: 1.55, hit: hit(0.055, 8, 40, 40, 35) }]),
    summary: 'Builds floating turrets that fire normal bullets.',
    abilities: [{
      id: 'turret', name: 'Turret', color: '#ffb02e', tags: ['Summon', 'Zoning'], cooldown: 3,
      desc: 'Place a gravity-free turret on the wrench head. It shoots every 1.5 s, slowly drifts toward the enemy and survives 4 hits (white → pink → orange → red). Max 2; a third replaces the oldest.',
      fire(ctx) {
        const { user } = ctx;
        user.statusData.turrets = (user.statusData.turrets ?? []).filter((t) => t.alive);
        if (user.statusData.turrets.length >= 2) user.statusData.turrets.shift().expire();
        const t = summon(ctx, { pos: user.weaponTip, hp: 4, r: 0.45, style: 'turret', onUpdate: (s, dt) => {
          const foe = ctx.engine.foeOf(user);
          s.data.cd = (s.data.cd ?? 1.5) - dt;
          if (!foe?.alive) { s.v = v2(0, 0); return; }
          const d = unit(Vec2.sub(foe.center, s.pos));
          s.data.aim = d;
          s.v = Vec2.mul(d, 0.25);
          if (s.data.cd <= 0) { s.data.cd = 1.5; bullet({ ...ctx, tip: Vec2.add(s.pos, Vec2.mul(d, 0.5)), dir: rot(d, (Math.random() - 0.5) * 0.08) }, { life: 2 }); }
        } });
        user.statusData.turrets.push(t);
      },
    }],
  },
};

function prison(ctx, pos) {
  const walls = [[-1.6, 0, 0.2, 3.2], [1.6, 0, 0.2, 3.2], [0, 1.6, 3.4, 0.2]];
  for (const [x, y, w, h] of walls) barrier(ctx, { pos: Vec2.add(pos, v2(x, y + 0.4)), w, h, life: 5, style: 'prison', color: '#b06bff' });
  zone(ctx, { pos: Vec2.add(pos, v2(0, 0.4)), r: 1.9, life: 5, every: 0.5, damage: PP.cage, style: 'none' });
}

// Portal sizes [TUNED]: the oval is about a fighter tall; `enter` is how close a fighter's centre
// must come to be sent through, `field` the push / pull radius of a lone portal.
const PORTAL = { r: 1.6, enter: 2, field: 4.5 };

function portalShot(ctx, kind) {
  const { user, engine } = ctx;
  shoot(ctx, {
    speed: 15, r: 0.2, life: 0.7, damage: 0, push: 0, pierce: true, terrain: 'die', style: 'orb', color: kind === 'green' ? '#3cff6a' : '#3c8cff',
    onExpire: (p, r, pos) => {
      const portals = (user.statusData.portals ??= {});
      portals[kind]?.kill();
      const z = zone(ctx, {
        pos, r: PORTAL.r, life: 9, style: 'portal', color: kind === 'green' ? '#3cff6a' : '#3c8cff', affects: 'foe',
        force: (zz, b) => {
          const other = portals[kind === 'green' ? 'blue' : 'green'];
          if (other?.alive) return null;
          const d = Vec2.sub(b.getPosition(), zz.pos);
          return Vec2.mul(unit(d), kind === 'green' ? 60 : -45);
        },
        onUpdate: (zz) => {
          const other = portals[kind === 'green' ? 'blue' : 'green'];
          zz.linked = !!other?.alive;
          zz.r = zz.linked ? PORTAL.r : PORTAL.field;
          if (!zz.linked) return;
          for (const t of engine.players) {
            if (t === user || !t.alive) continue;
            const sd = t.statusData;
            const near = Vec2.distance(t.center, zz.pos) <= PORTAL.enter;
            // Someone who just came out of this portal must step out of it before it takes them back.
            if (sd.portalExit === zz) { if (!near) sd.portalExit = null; continue; }
            if (!near) continue;
            teleport(t, Vec2.add(other.pos, v2(0, 0.2)));
            engine.damage(t, DMG.low, { attacker: user, push: 0 });
            sd.portalExit = other;
          }
          for (const e of engine.entities) {
            if (e.body && e.style && e.vel && e.owner !== user && e.alive && Vec2.distance(e.pos, zz.pos) < PORTAL.enter * 0.85 && !e.teleported) {
              e.teleported = true;
              e.body.setTransform(Vec2.add(other.pos, Vec2.mul(unit(e.vel), PORTAL.enter)), e.body.getAngle());
            }
          }
        },
      });
      z.o.r = () => z.r ?? PORTAL.field;
      portals[kind] = z;
    },
  });
}
