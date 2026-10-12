import { Vec2 } from 'planck';
import { DMG, S, barrier, dash, explode, rot, shoot, teleport, tether, throwWeapon, unit, v2, watch, zone } from '../fx.js';
import { D, P, PP, blade, grip, held, hit, main, orb, pole } from './shapes.js';

// Melee weapons. Ability names, colours, numbers and behaviour follow the community wiki's
// weapon pages (supreme-duelist-community-wiki.fandom.com); descriptions are paraphrased.

// Wait until the user lands (or hits the foe), then run fn.
const onLanding = (ctx, life, fn) => watch(ctx, life, (w) => {
  if (w.age < 0.15) return false;
  const near = ctx.foe?.alive && Vec2.distance(ctx.foe.center, ctx.user.center) < 1.6;
  if (ctx.user.isGrounded() || near) { fn(w); return true; }
  return false;
});

export const MELEE = {
  axe: {
    name: 'Axe', category: 'melee', hit: P.axe, attach: main(pole(1.6, 0.5, 0.25, P.axe, null, 0.06)),
    summary: 'A double-bladed labrys. Releasing the stick launches you upward, then you plummet and explode on landing.',
    abilities: [{
      id: 'crash', name: 'Axe Crash', color: '#ff5a3c', tags: ['Burst', 'Knockback'], cooldown: 4,
      desc: 'Fly up, then slam down until you touch a surface. The impact explodes for high damage and high knockback.',
      fire(ctx) {
        ctx.user.setVelocity(v2(ctx.dir.x * 3, 15));
        watch(ctx, 0.4, () => false, () => {
          ctx.user.setVelocity(v2(ctx.dir.x * 4, -22));
          ctx.user.addStatus('dash', 1.2);
          onLanding(ctx, 2, () => explode(ctx, ctx.user.endPoint('shinL'), { r: 2.8, damage: DMG.high, push: 95, color: '#ff8a3c' }));
        });
      },
    }],
  },

  boots: {
    name: 'Boots', category: 'melee', hit: P.boot,
    attach: [{ hand: 'shinL', pieces: held(0.22, 0.2, P.boot, 0.08) }, { hand: 'shinR', pieces: held(0.22, 0.2, P.boot, 0.08) }],
    summary: 'Worn on your feet: bouncier walking, faster steps and higher jumps. Glide where you release the stick and explode on contact.',
    passiveDesc: 'Walking gets a bouncy rhythm, steps are slightly faster and jumps go higher than with other weapons.',
    passive(user) { user.statusData.jumpMul = 1.35; user.statusData.speedMul = 1.15; },
    abilities: [{
      id: 'boost', name: 'Aerial Boost', color: '#ffb02e', tags: ['Mobility', 'Burst', 'Knockback'], cooldown: 4,
      desc: 'Glide up to 2 seconds toward the released direction, storing power. Colliding with anything releases a short, powerful shockwave.',
      fire(ctx) {
        const { user } = ctx;
        user.addStatus('glide', 2);
        watch(ctx, 2, (w) => {
          user.setVelocity(Vec2.mul(ctx.dir, 13));
          if (w.age < 0.12) return false;
          const foeNear = ctx.foe?.alive && Vec2.distance(ctx.foe.center, user.center) < 1.8;
          const wall = user.rayGround(user.center, 1.6, ctx.dir) || user.isGrounded();
          return foeNear || wall;
        }, () => {
          user.clearStatus('glide');
          explode(ctx, user.endPoint('shinL'), { r: 3, damage: DMG.high, push: 110, color: '#ffb02e' });
        });
      },
    }],
  },

  boxingGloves: {
    name: 'Boxing Gloves', category: 'melee', hit: P.gloves, select: 'random',
    attach: [{ hand: 'handL', pieces: orb(0.27, P.gloves, 0.2), art: 'glove' }, { hand: 'handR', pieces: orb(0.27, P.gloves, 0.2), art: 'glove' }],
    summary: 'Rocket-boosted gloves on both hands with two simple but effective skills.',
    abilities: [
      {
        id: 'barrage', name: 'Barrage', color: '#ffd23c', tags: ['Damage', 'Poke'], cooldown: 3,
        desc: 'Unleash a barrage of jabs while moving forward for a short time.',
        fire(ctx) {
          const { user } = ctx;
          user.addStatus('dash', 1.2);
          watch(ctx, 1.2, (w, dt) => {
            w.data.t = (w.data.t ?? 0) - dt;
            user.parts.torsoLower.body.applyForceToCenter(Vec2.mul(ctx.dir, 120), true);
            if (w.data.t <= 0) {
              w.data.t = 0.1;
              w.data.side = !w.data.side;
              const hand = user.parts[w.data.side ? 'handL' : 'handR'].body;
              hand.applyLinearImpulse(Vec2.mul(ctx.dir, 2.2), hand.getWorldCenter(), true);
            }
          });
        },
      },
      {
        id: 'rocket', name: 'Rocket Gloves', color: '#ff3b3b', tags: ['Burst', 'Mobility'], cooldown: 4,
        desc: 'After resting, the gloves glow red: they rocket forward in a straight line, briefly propelling you and growing bigger.',
        fire(ctx) {
          dash(ctx, 15, 0.6);
          ctx.user.setWeaponScale(1.5);
          watch(ctx, 1.2, () => false, () => ctx.user.setWeaponScale(1));
        },
      },
    ],
  },

  circularSaw: {
    name: 'Circular Saw', category: 'melee', hit: P.saw,
    attach: main([{ hx: 0.05, hy: 0.45, cy: 0.45, hit: P.sawHandle }, { r: 0.42, cy: 1.2, hit: P.saw }]),
    summary: 'A constantly spinning blade with high DPS. Its ability turns it into a wall-climbing vehicle.',
    passiveDesc: 'The blade spins continuously, giving it high damage per second on contact.',
    passive(user) { const b = user.mainWeaponBody; if (b) b.setAngularVelocity(b.getAngularVelocity() * 0.9 - 2); },
    abilities: [{
      id: 'sticky', name: 'Sticky Wheel', color: '#ff6a3c', tags: ['Mobility', 'Damage'], cooldown: 2,
      desc: 'For about 3 seconds the saw sticks to walls, ceilings and floors so you can drive along them like a car.',
      fire(ctx) {
        const { user } = ctx;
        user.addStatus('wallride', 3);
        watch(ctx, 3, () => {
          const saw = user.weaponTip;
          const near = [v2(1, 0), v2(-1, 0), v2(0, 1), v2(0, -1)].some((d) => user.rayGround(saw, 0.9, d));
          if (near) {
            user.addStatus('fly', 0.05, { speed: 9 });
          }
          return false;
        });
      },
    }],
  },

  dagger: {
    name: 'Dagger', category: 'melee', hit: P.dagger, select: 'cycle',
    attach: main(blade(0.95, 0.07, P.dagger, 0.3)),
    summary: 'A short, versatile blade with one dash ability that comes in two stages.',
    abilities: [
      {
        id: 'thrust', name: 'Thrust', color: '#38e0ff', tags: ['Burst', 'Mobility'], cooldown: 0.35,
        desc: 'A quick, short dash forward. Using it immediately readies the upgraded dark-blue Thrust.',
        fire(ctx) { dash(ctx, 13, 0.3); },
      },
      {
        id: 'thrust2', name: 'Thrust (Upgraded)', color: '#2546d8', tags: ['Burst', 'Mobility'], cooldown: 3,
        desc: 'The dark-blue follow-up: a longer, more agile dash dealing high damage.',
        fire(ctx) { dash(ctx, 19, 0.5); },
      },
    ],
  },

  dualSaber: {
    name: 'Dual Saber', category: 'melee', hit: P.saber, select: 'random',
    attach: [{ hand: 'handL', pieces: blade(1.6, 0.06, P.saber, 0.28), art: 'saber' }, { hand: 'handR', pieces: blade(1.6, 0.06, P.saber, 0.28), art: 'saber' }],
    forms: {
      dual: [{ hand: 'handL', pieces: blade(1.6, 0.06, P.saber, 0.28), art: 'saber' }, { hand: 'handR', pieces: blade(1.6, 0.06, P.saber, 0.28), art: 'saber' }],
      staff: main([{ hx: 0.06, hy: 1.4, cy: 0.2, hit: P.saber }, grip(0.3)], { art: 'saberstaff' }),
    },
    summary: 'Two lightsabers. Every release swaps between Dual Wield and a Saberstaff; it also inherits Force Push and Electric Discharge from the Laser Sword.',
    primary: {
      name: 'Form Swap', cooldown: 0.4,
      fire(ctx) {
        const { user } = ctx;
        const form = user.statusData.form === 'staff' ? 'dual' : 'staff';
        user.statusData.form = form;
        user.attachWeapon(MELEE.dualSaber.forms[form]);
      },
    },
    abilities: [
      {
        id: 'push', name: 'Force Push', color: '#7fd8ff', tags: ['Control', 'Knockback'], cooldown: 6,
        desc: 'Fire a medium-short range bubble that knocks the opponent back a good distance and chips their health.',
        fire(ctx) { shoot(ctx, { speed: 12, r: 0.5, life: 0.7, damage: DMG.low, push: 140, style: 'bubble', color: '#bfe9ff', pierce: true }); },
      },
      {
        id: 'discharge', name: 'Electric Discharge', color: '#ffe23c', tags: ['Control', 'Stun'], cooldown: 6,
        desc: 'Release a bolt of lightning that deals minor damage and stuns for 2.5 seconds.',
        fire(ctx) { shoot(ctx, { speed: 30, r: 0.15, life: 0.6, damage: DMG.low, push: 10, style: 'lightning', color: '#ffe23c', onHit: (p, t) => t.addStatus('stun', 2.5) }); },
      },
    ],
  },

  flail: {
    name: 'Flail', category: 'melee', hit: P.flail,
    attach: main([{ hx: 0.05, hy: 0.4, cy: 0.4, hit: null }, { r: 0.32, cy: 1.35, hit: P.flail, density: 3 }]),
    summary: 'A spiked ball on a chain. Its single ability anchors the head in place with a shockwave.',
    abilities: [{
      id: 'lock', name: 'Anchor Lock', color: '#b06bff', tags: ['Knockback', 'Mobility'], cooldown: 3,
      desc: 'Lock the flail head where it is and emit a brief shockwave. Lets you stall mid-air or swap directions mid-jump.',
      fire(ctx) {
        const head = ctx.user.mainWeaponBody;
        const pos = ctx.user.weaponTip;
        explode(ctx, pos, { r: 1.8, damage: DMG.med, push: 70, color: '#b06bff' });
        head.setType('static');
        watch(ctx, 0.9, () => false, () => head.setType('dynamic'));
      },
    }],
  },

  hammer: {
    name: 'Hammer', category: 'melee', hit: P.hammerHead,
    attach: main([{ hx: 0.06, hy: 0.9, cy: 0.9, hit: P.hammerHandle }, { hx: 0.42, hy: 0.28, cy: 1.95, hit: P.hammerHead, density: 3 }]),
    summary: 'A heavy hammer that follows your stick. Release to spin it around you three times.',
    abilities: [{
      id: 'gyra', name: 'Gyra-Smash', color: '#30d8ff', tags: ['Burst', 'Knockback'], cooldown: 4,
      desc: 'The Hammer rotates around you 3 times over 1 second (about 0.33 s per turn), dealing high damage and knockback.',
      fire(ctx) { ctx.user.spinDir = Math.sign(ctx.dir.x || 1); ctx.user.addStatus('spin', 1, { speed: 19 }); },
    }],
  },

  iceCream: {
    name: 'Ice Cream', category: 'melee', hit: P.iceCream,
    attach: main([{ hx: 0.1, hy: 0.35, cy: 0.35, hit: null }, { r: 0.3, cy: 0.9, hit: P.iceCream }]),
    summary: 'Throws a snowflake that raises an Ice Mountain wherever it lands.',
    abilities: [{
      id: 'mountain', name: 'Ice Mountain', color: '#8fe8ff', tags: ['Zoning', 'Damage', 'Defense'], cooldown: 3,
      desc: 'Fire a snowflake. Hitting a body raises an ice cone along its path; hitting a surface, weapon or projectile raises it the opposite way. The cone lasts ~3 s, damages every 0.2 s and blocks projectiles.',
      fire(ctx) {
        const raise = (pos, dir) => {
          const a = Math.atan2(dir.y, dir.x) - Math.PI / 2;
          const w = barrier(ctx, { pos, angle: a, life: 3, poly: [[-0.9, 0], [0.9, 0], [0, 2.2]], style: 'ice', color: '#bff4ff', bounce: 0.6 });
          zone(ctx, { follow: () => w.body.getWorldPoint(v2(0, 0.8)), r: 1.2, life: 3, every: 0.2, damage: PP.iceMountain, push: 20, projectiles: 'destroy', style: 'none' });
        };
        shoot(ctx, {
          speed: 15, r: 0.2, gravity: 0.3, life: 2, damage: DMG.low, style: 'snowflake', color: '#bff4ff',
          onHit: (p) => raise(p.pos, unit(p.vel)),
          onTerrain: (p, pos) => { raise(pos, Vec2.neg(unit(p.vel))); p.expire('terrain'); return false; },
          onWeapon: (p, _o, pos) => { raise(pos, Vec2.neg(unit(p.vel))); p.expire('blocked'); },
        });
      },
    }],
  },

  ironHand: {
    name: 'Iron Hand', category: 'melee', hit: P.ironHand, select: 'random',
    attach: main(held(0.18, 0.25, P.ironHand, 0.2)),
    summary: 'An armoured repulsor glove with three special abilities.',
    abilities: [
      {
        // [PROVEN] WeaponData "IronHand": ActiveDuration 140/115/10, Cooldown 160 (fixed steps).
        id: 'flame', name: 'Red Flamethrower', color: '#ff4a2a', tags: ['Damage'], cooldown: 3.2,
        desc: 'Spray fire like a flamethrower: decent damage with little knockback, tricky but rewarding to land.',
        fire(ctx) {
          watch(ctx, 2.8, (w, dt) => {
            w.data.t = (w.data.t ?? 0) - dt;
            if (w.data.t > 0) return false;
            w.data.t = 0.06;
            const c = { ...ctx, dir: rot(ctx.user.aim, (Math.random() - 0.5) * 0.4), tip: ctx.user.weaponTip };
            shoot(c, { speed: 9, r: 0.22, life: 0.45, damage: PP.flame / 4, push: 6, style: 'flame', color: '#ff7a2a', pierce: true, hitEvery: 0.3, blockable: false });
            return false;
          });
        },
      },
      {
        id: 'bullet', name: 'Purple Bullet', color: '#c35bff', tags: ['Poke', 'Skill Shot'], cooldown: 3.2,
        desc: 'Shoot a bouncing pink ball. Great on walled maps where it ricochets around.',
        fire(ctx) { shoot(ctx, { speed: 14, r: 0.25, life: 5, solid: true, bounce: 1, gravity: 0.2, damage: DMG.med, push: 35, style: 'orb', color: '#ff6bf0' }); },
      },
      {
        id: 'burner', name: 'Green Burner', color: '#3cff6a', tags: ['Mobility', 'Knockback'], cooldown: 3.2,
        desc: 'Blast fire from your hand that works as a jetpack when aimed down. Great knockback but weak damage.',
        fire(ctx) {
          watch(ctx, 2.3, (w, dt) => {
            ctx.user.addVelocity(Vec2.mul(ctx.user.aim, -26 * dt));
            w.data.t = (w.data.t ?? 0) - dt;
            if (w.data.t <= 0) {
              w.data.t = 0.08;
              shoot({ ...ctx, dir: ctx.user.aim, tip: ctx.user.weaponTip }, { speed: 10, r: 0.25, life: 0.4, damage: DMG.min, push: 45, style: 'flame', color: '#5cff7a', pierce: true, blockable: false });
            }
            return false;
          });
        },
      },
    ],
  },

  katana: {
    name: 'Katana', category: 'melee', hit: P.katana, select: 'random',
    attach: main(blade(2.55, 0.06, P.katana, 0.6)),
    summary: 'A curved blade with two abilities, shown by the blade turning blue or red.',
    abilities: [
      {
        id: 'dragon', name: 'Dragon', color: '#3c8cff', tags: ['Summon', 'Control', 'Knockback'], cooldown: 3.5,
        desc: 'Release a dragon you steer with the stick for 2 seconds. It deals solid damage, knocks back, and turns when it hits projectiles or weapons.',
        fire(ctx) {
          const { user } = ctx;
          shoot(ctx, {
            speed: 11, r: 0.35, life: 2, damage: PP.dragon, push: 60, pierce: true, hitEvery: 0.3, style: 'dragon', trail: 14, blockable: 'deflect', terrain: 'pass',
            onUpdate: (p) => { const want = Vec2.mul(user.aim, 11); p.body.setLinearVelocity(Vec2.add(Vec2.mul(p.vel, 0.9), Vec2.mul(want, 0.1))); },
          });
        },
      },
      {
        id: 'dash', name: 'Katana Dash', color: '#ff3c3c', tags: ['Burst', 'Mobility'], cooldown: 3.5,
        desc: 'Swing the blade back, then lunge forward blade-first. Can lodge in the enemy for heavy damage or save you from a fall.',
        fire(ctx) { ctx.user.setVelocity(Vec2.mul(ctx.dir, -3)); watch(ctx, 0.18, () => false, () => dash(ctx, 17, 0.5)); },
      },
    ],
  },

  lance: {
    name: 'Lance', category: 'melee', hit: P.lance, select: 'random',
    attach: main([{ hx: 0.06, hy: 1.3, cy: 1.0, hit: P.lanceHandle }, { hx: 0.16, hy: 0.4, cy: 2.5, hit: P.lance }]),
    summary: 'A long jousting lance with two electric abilities; one of the strongest weapons on most maps.',
    abilities: [
      {
        id: 'orb', name: 'Electric Orb', color: '#3cd8ff', tags: ['Control', 'Stun'], cooldown: 4,
        desc: 'The lance head lights up and fires an orb that paralyses the opponent for small damage.',
        fire(ctx) { shoot(ctx, { speed: 13, r: 0.25, life: 1.4, damage: DMG.low, push: 10, style: 'orb', color: '#7fe8ff', onHit: (p, t) => t.addStatus('stun', 1.6) }); },
      },
      {
        id: 'circle', name: 'Electric Circle', color: '#2a6bff', tags: ['Control', 'Defense', 'AoE'], cooldown: 4,
        desc: 'Spin the lance around you five times. Touching the circle deals small damage, pushes and paralyses. You can jump but not walk while spinning.',
        fire(ctx) {
          ctx.user.spinDir = Math.sign(ctx.dir.x || 1);
          ctx.user.addStatus('spin', 2, { speed: 16 });
          ctx.user.addStatus('bind', 2);
          zone(ctx, { follow: () => ctx.user.center, r: 2.9, life: 2, every: 0.35, damage: DMG.min, push: 50, status: { stun: 0.8 }, style: 'ring', color: '#5cc8ff' });
        },
      },
    ],
  },

  laserSword: {
    name: 'Laser Sword', category: 'melee', hit: P.laserSword, select: 'random',
    attach: main(blade(2.0, 0.07, P.laserSword, 0.4)),
    summary: 'A lightsaber that deflects almost every projectile, with three randomly chosen powers.',
    abilities: [
      {
        id: 'lightning', name: 'Force Lightning', color: '#ffe23c', tags: ['Control', 'Stun'], cooldown: 6,
        desc: 'Electricity crackles from the hilt; fire a ranged lightning bolt that deals minor damage and stuns for 2.5 seconds.',
        fire(ctx) { shoot(ctx, { speed: 30, r: 0.15, life: 0.6, damage: DMG.low, push: 10, style: 'lightning', color: '#ffe23c', onHit: (p, t) => t.addStatus('stun', 2.5) }); },
      },
      {
        id: 'push', name: 'Force Push', color: '#7fd8ff', tags: ['Control', 'Knockback'], cooldown: 6,
        desc: 'Bubbles stream from the hilt; shoot a medium-short range bubble that knocks the opponent back and takes some health.',
        fire(ctx) { shoot(ctx, { speed: 12, r: 0.5, life: 0.7, damage: DMG.low, push: 140, style: 'bubble', color: '#bfe9ff', pierce: true }); },
      },
      {
        id: 'throw', name: 'Force Throw', color: '#e8f4ff', tags: ['Damage', 'Skill Shot'], cooldown: 6,
        desc: 'Wind lines trail the blade; throw the sword for medium damage and a light push. It can lodge in the enemy, leaving you unarmed for a few seconds.',
        fire(ctx) { throwWeapon(ctx, { speed: 18, spin: 18, life: 2.2, hide: 2.8, damage: DMG.med, push: 30, stick: true, hitEvery: 0.4, tick: true, terrain: 'stick' }); },
      },
    ],
  },

  lollipop: {
    name: 'Lollipop', category: 'melee', hit: P.lollipop,
    attach: main([{ hx: 0.04, hy: 0.7, cy: 0.7, hit: null }, { r: 0.45, cy: 1.75, hit: P.lollipop }]),
    summary: 'A sticky candy that works like a grappler: if it lands, it counts.',
    abilities: [{
      id: 'sticky', name: 'Sticky Spin', color: '#ff6bd8', tags: ['Control', 'Mobility', 'Burst'], cooldown: 4,
      desc: 'Dash slightly and make the candy sticky. Touching the opponent grabs them, spins 3 times and hurls them. Parrying a weapon or projectile instead charges and fires a big exploding bullet.',
      fire(ctx) {
        const { user, engine } = ctx;
        dash(ctx, 9, 0.3);
        user.addStatus('sticky', 1.3, {
          onGrab: (target) => {
            user.clearStatus('sticky');
            const t = tether(ctx, { a: { body: user.mainWeaponBody, local: v2(0, -1.75 * S) }, b: { body: target.parts.torsoLower.body }, len: 0.3, k: 200, life: 1.1, color: '#ff6bd8' });
            user.spinDir = Math.sign(ctx.dir.x || 1);
            user.addStatus('spin', 1.1, { speed: 17 });
            watch(ctx, 1.1, () => false, () => {
              t.kill();
              target.addVelocity(Vec2.mul(user.aim, 22));
              engine.damage(target, DMG.med, { attacker: user, dir: user.aim, push: 40 });
            });
          },
          onParry: () => {
            user.clearStatus('sticky');
            shoot({ ...ctx, tip: user.weaponTip, dir: user.aim }, {
              speed: 13, r: 0.4, life: 2, damage: DMG.high, push: 60, style: 'orb', color: '#ff6bd8',
              onExpire: (p, reason, pos) => explode({ engine, user }, pos, { r: 1.8, damage: DMG.low, push: 50, color: '#ff6bd8' }),
            });
          },
        });
      },
    }],
  },

  nunchucks: {
    name: 'Nunchucks', category: 'melee', hit: D.melee, select: 'random',
    attach: main([{ hx: 0.07, hy: 0.4, cy: 0.4, hit: D.melee }], { chain: { from: 0.8, gap: 0.45, len: 0.8, hx: 0.07, hit: hit(0.07, 10, 50, 45, 45), art: 'nunchuckStick' } }),
    summary: 'Two sticks joined by a chain; the bars light up in the colour of the ready ability.',
    abilities: [
      {
        id: 'red', name: 'Loose Chuck', color: '#ff3c3c', tags: ['Skill Shot', 'Versatile'], cooldown: 5,
        desc: 'One nunchuck loosens and boosts you in its direction, letting you whip it at long range for 4.5 s. You must swing it yourself.',
        fire(ctx) {
          const { user } = ctx;
          user.addVelocity(Vec2.mul(ctx.dir, 7));
          user.chainRope?.setMaxLength(2.2);
          watch(ctx, 4.5, () => false, () => user.chainRope?.setMaxLength(0.5));
        },
      },
      {
        id: 'green', name: 'Auto Whip', color: '#3cff6a', tags: ['Poke', 'AoE'], cooldown: 4,
        desc: 'The loose nunchuck spins full circles on its own for 2.5 s (up to 4 times), reversing direction whenever it hits something.',
        fire(ctx) {
          const { user } = ctx;
          user.chainRope?.setMaxLength(1.6);
          let dirSign = 1;
          watch(ctx, 2.5, () => {
            const b = user.chainBody;
            if (!b) return true;
            const hand = user.endPoint('handL');
            const r = Vec2.sub(b.getPosition(), hand);
            const tangent = unit(v2(-r.y * dirSign, r.x * dirSign));
            b.applyForceToCenter(Vec2.mul(tangent, 60 * b.getMass()), true);
            if (b.getLinearVelocity().length() < 2 && r.length() > 0.5) dirSign = -dirSign;
            return false;
          }, () => user.chainRope?.setMaxLength(0.5));
        },
      },
    ],
  },

  pickaxe: {
    name: 'Pickaxe', category: 'melee', hit: P.pickaxe, select: 'random',
    attach: main([{ hx: 0.06, hy: 0.75, cy: 0.75, hit: P.pickaxeHandle }, { hx: 0.6, hy: 0.12, cy: 1.5, hit: P.pickaxe }]),
    summary: 'A blocky pickaxe that builds Stone, Piston and TNT blocks (up to two at once).',
    abilities: [
      {
        id: 'stone', name: 'Stone', color: '#9aa3ad', tags: ['Defense', 'Zoning'], cooldown: 3,
        desc: 'Place a stone block that stops bullets, has a team-coloured spike underneath and works as a stepping platform. It breaks after a few hits.',
        fire(ctx) {
          const b = placeBlock(ctx, { style: 'stone', hp: 4, life: 8 });
          zone(ctx, { follow: () => Vec2.add(b.pos, v2(0, -0.8)), r: 0.45, life: 8, every: 0.3, damage: DMG.low, push: 30, style: 'none' });
        },
      },
      {
        id: 'piston', name: 'Piston', color: '#d8b46a', tags: ['Control', 'Knockback'], cooldown: 3,
        desc: 'Place a piston block that keeps moving forward, shoving the opponent back for minor damage.',
        fire(ctx) {
          const b = placeBlock(ctx, { style: 'piston', hp: 3, life: 6, type: 'kinematic', vel: Vec2.mul(ctx.dir, 3) });
          zone(ctx, { follow: () => b.pos, r: 0.9, life: 6, every: 0.4, damage: PP.piston, push: 70, style: 'none' });
        },
      },
      {
        id: 'tnt', name: 'TNT', color: '#ff3c3c', tags: ['Burst', 'Knockback'], cooldown: 3,
        desc: 'Place a TNT block that explodes on contact (or after a few seconds) for burst damage and strong push.',
        fire(ctx) {
          const b = placeBlock(ctx, { style: 'tnt', hp: 1, life: 3, onExpire: (w) => explode(ctx, w.pos, { r: 2.4, damage: DMG.vhigh, push: 100, color: '#ff6a3c' }) });
          zone(ctx, { follow: () => b.pos, r: 0.9, life: 3, once: true, style: 'none', onTouch: () => b.expire() });
        },
      },
    ],
  },

  rapier: {
    name: 'Rapier', category: 'melee', hit: D.melee, select: 'random',
    attach: main(blade(2.0, 0.035, hit(0.07, 10, 40, 35, 35), 0.35)),
    summary: 'A fencing blade with a stall-and-lunge, a parry stance and a flash step.',
    abilities: [
      {
        id: 'red', name: 'Impalement', color: '#ff3c3c', tags: ['Burst', 'Mobility'], cooldown: 3,
        desc: 'Stall in place, then dash in any direction for about 0.75 s with very strong damage. Speed depends on your current velocity.',
        fire(ctx) {
          ctx.user.addStatus('glide', 0.3);
          ctx.user.setVelocity(v2(0, 0));
          watch(ctx, 0.3, () => { ctx.user.setVelocity(v2(0, 0)); return false; }, () => dash(ctx, 18, 0.75));
        },
      },
      {
        id: 'green', name: 'En Garde!', color: '#3cff6a', tags: ['Counter', 'Defense'], cooldown: 3,
        desc: 'Hold the rapier at an angle to parry melee weapons and projectiles. A successful parry releases a force field with heavy knockback.',
        fire(ctx) {
          const { user } = ctx;
          user.addStatus('parry', 1.8, {
            onParry: (pos) => { explode(ctx, pos, { r: 2.4, damage: DMG.low, push: 130, color: '#3cff6a' }); user.clearStatus('parry'); },
          });
          zone(ctx, { follow: () => user.weaponTip, r: 1.2, life: 1.8, projectiles: (z, p) => { user.statusData.parry?.onParry(p.pos); p.expire('blocked'); }, style: 'ring', color: '#3cff6a' });
        },
      },
      {
        id: 'purple', name: 'Quick-Time Slash', color: '#b06bff', tags: ['Burst', 'Mobility', 'Stun'], cooldown: 3,
        desc: 'Dash so fast it looks like a teleport. Enemies in the path take heavy damage, are briefly stunned and launched upward.',
        fire(ctx) {
          const { user, engine } = ctx;
          const from = Vec2.clone(user.center);
          let to = Vec2.add(from, Vec2.mul(ctx.dir, 5));
          const wall = user.rayGround(from, 5, ctx.dir);
          if (wall) to = Vec2.add(from, Vec2.mul(ctx.dir, Math.max(0, wall.dist - 0.6)));
          teleport(user, to);
          engine.slash(from, to, '#b06bff');
          const foe = ctx.foe;
          if (foe?.alive) {
            const seg = Vec2.sub(to, from);
            const t = Math.max(0, Math.min(1, Vec2.dot(Vec2.sub(foe.center, from), seg) / Math.max(0.01, Vec2.dot(seg, seg))));
            if (Vec2.distance(foe.center, Vec2.add(from, Vec2.mul(seg, t))) < 1.4) {
              engine.damage(foe, DMG.high, { attacker: user, dir: v2(ctx.dir.x * 0.3, 1), push: 60 });
              foe.addStatus('stun', 0.6);
            }
          }
        },
      },
    ],
  },

  scythe: {
    name: 'Scythe', category: 'melee', hit: P.scythe,
    attach: main([{ hx: 0.05, hy: 1.3, cy: 1.3, hit: null }, { hx: 0.7, hy: 0.07, cy: 2.55, ox: 0.6, hit: P.scythe }]),
    summary: 'A reaper\'s scythe that fires returning soul orbs.',
    abilities: [{
      id: 'soul', name: 'Soul Orb', color: '#9a6bff', tags: ['Skill Shot', 'Damage', 'Control', 'AoE'], cooldown: 6,
      desc: 'Fire a soul orb along a mid-range path, damaging enemies it passes. At max distance it returns to the Scythe, dragging caught enemies with continuous damage.',
      fire(ctx) {
        const { user } = ctx;
        const p = shoot(ctx, { speed: 11, r: 0.35, life: 4, returnAfter: 0.7, returnSpeed: 12, pierce: true, hitEvery: 0.25, tick: true, damage: DMG.low * 0.6, push: 8, style: 'soul', color: '#b48cff', trail: 10, blockable: false });
        zone(ctx, { follow: () => p.pos, r: 1.3, life: 4, style: 'none',
          force: (z, b) => (p.age > 0.7 && p.alive ? Vec2.mul(unit(Vec2.sub(user.weaponTip, b.getPosition())), 40) : null),
          onUpdate: (z) => { if (!p.alive) z.life = 0; } });
      },
    }],
  },

  shield: {
    name: 'Shield', category: 'melee', hit: P.shield, select: 'random',
    attach: main([{ r: 0.55, cy: 0.4, hit: P.shield }]),
    summary: 'A round star-spangled shield with solid defence against ranged weapons.',
    abilities: [
      {
        id: 'green', name: 'Enlargement', color: '#3cff6a', tags: ['Defense', 'Mobility'], cooldown: 3.5,
        desc: 'The shield grows bigger and steadier. You can\'t aim it, but it blocks projectiles and hits hard. In the air it boosts you up and slows your fall.',
        fire(ctx) {
          const { user } = ctx;
          user.setWeaponScale(1.9);
          user.statusData.lockAim = true;
          if (!ctx.grounded) { user.addVelocity(v2(0, 5)); user.addStatus('float', 2.2); }
          watch(ctx, 2.2, () => false, () => { user.statusData.lockAim = false; user.setWeaponScale(1); });
        },
      },
      {
        id: 'pink', name: 'Shield Throw', color: '#ff6bd8', tags: ['Skill Shot', 'Damage'], cooldown: 3.5,
        desc: 'Throw the shield where you aim. It returns after hitting the enemy or reaching its range, and bounces off walls.',
        fire(ctx) { throwWeapon(ctx, { speed: 17, spin: 14, r: 0.55, life: 3, hide: 3, returnAfter: 0.6, damage: DMG.med, push: 70, solid: true, bounce: 0.8, terrain: 'bounce', onHit: (p) => { p.o.returnAfter = 0; } }); },
      },
      {
        id: 'red', name: 'Vibration Wave', color: '#ff3c3c', tags: ['Damage', 'Defense'], cooldown: 3.5,
        desc: 'Send out a vibration wave that damages the enemy and blocks projectiles until a projectile stops it.',
        fire(ctx) { shoot(ctx, { speed: 10, r: 0.6, life: 1.2, damage: DMG.med, push: 50, pierce: true, style: 'wave', color: '#ff6a6a', onProjectile: (p, other) => { other.expire('blocked'); p.expire('blocked'); }, blockable: false }); },
      },
    ],
  },

  spear: {
    name: 'Spear', category: 'melee', hit: P.spear, select: 'random',
    attach: main([{ hx: 0.05, hy: 1.6, cy: 1.1, hit: null }, { hx: 0.12, hy: 0.28, cy: 2.9, hit: P.spear }]),
    summary: 'The longest non-projectile reach of any melee weapon, with a piercing throw and a teleport throw.',
    abilities: [
      {
        id: 'throw', name: 'Spear Throw', color: '#3c8cff', tags: ['Damage', 'Push'], cooldown: 3.5,
        desc: 'Two piercing thrusts in the aimed direction that pass through any weapon for significant damage. Direction is locked once started.',
        fire(ctx) {
          const thrust = () => shoot({ ...ctx, tip: ctx.user.weaponTip }, { speed: 30, w: 1.2, h: 0.2, life: 0.18, damage: DMG.high, push: 55, pierce: true, blockable: false, style: 'thrust', color: '#9fd0ff' });
          thrust();
          watch(ctx, 0.22, () => false, thrust);
          ctx.user.addVelocity(Vec2.mul(ctx.dir, 4));
        },
      },
      {
        id: 'tp', name: 'Spear Teleport', color: '#2ad8c8', tags: ['Mobility'], cooldown: 3.5,
        desc: 'Throw the spear where you aim; when it lands on a surface you teleport to it. Careful: throwing it into water drops you in.',
        fire(ctx) {
          throwWeapon(ctx, {
            speed: 22, gravity: 0.5, life: 1.6, hide: 1.6, damage: DMG.high, push: 50, terrain: 'stop', w: 1.4, h: 0.12, style: 'weapon',
            onTerrain: (p, pos) => { teleport(ctx.user, Vec2.add(pos, v2(0, 1.6))); p.expire('landed'); return false; },
            onUpdate: (p) => { if (p.pos.y < ctx.engine.arena.deathY) { teleport(ctx.user, p.pos); p.expire('water'); } },
          });
        },
      },
    ],
  },

  staff: {
    name: 'Staff', category: 'melee', hit: P.staff,
    attach: main([{ hx: 0.06, hy: 1.1, cy: 0.9, hit: P.staff }]),
    summary: 'A quarterstaff that extends like the Monkey King\'s Ruyi Jingu Bang.',
    abilities: [{
      id: 'expand', name: 'Staff Expansion', color: '#ffd23c', tags: ['Zoning', 'Defense', 'Mobility'], cooldown: 3,
      desc: 'Extend the staff to the second-longest melee reach. Pins enemies, blocks bullets and arrows, and releasing it downward can vault you back to safety.',
      fire(ctx) {
        ctx.user.setWeaponScale(2.3, 1);
        if (ctx.dir.y < -0.5) ctx.user.addVelocity(v2(0, 9));
        watch(ctx, 1.6, () => false, () => ctx.user.setWeaponScale(1));
      },
    }],
  },

  sword: {
    name: 'Sword', category: 'melee', hit: P.sword,
    attach: main(blade(2.3, 0.1, P.sword, 0.3)),
    summary: 'Beginner-friendly blade that follows your stick. Release to rocket toward where it pointed.',
    abilities: [{
      id: 'rocket', name: 'Rocket Impulse', color: '#2fb4ff', tags: ['Burst', 'Mobility'], cooldown: 3,
      desc: 'Fly in the direction the Sword was pointing for 1 second, dealing high damage and possibly impaling the opponent.',
      fire(ctx) { dash(ctx, 16, 1, { gravity: false }); },
    }],
  },

  yoyo: {
    name: 'Yoyo', category: 'melee', hit: hit(0.04, 5, 30, 25, 25), select: 'random',
    attach: main([{ r: 0.32, cy: 0.35, hit: hit(0.04, 5, 30, 25, 25) }]),
    summary: 'Low damage but excellent mobility and resistance to projectile spam.',
    primary: {
      name: 'Yoyo Throw', cooldown: 0.8,
      fire(ctx) { throwWeapon(ctx, { speed: 16, r: 0.32, life: 1.5, hide: 1.5, returnAfter: 0.45, damage: PP.yoyoBlast, push: 20, style: 'weapon', onHit: (p) => { p.o.returnAfter = 0; } }); },
    },
    abilities: [
      {
        id: 'blue', name: 'String Aura', color: '#3c8cff', tags: ['Defense', 'Counter', 'Zoning'], cooldown: 4,
        desc: 'Create a zone around you; anything entering it (enemies, weapons or projectiles) is instantly struck by a quick yoyo attack that pushes it away.',
        fire(ctx) {
          zone(ctx, { follow: () => ctx.user.center, r: 3, life: 4, every: 0.3, damage: DMG.low, push: 45, projectiles: 'destroy', style: 'ring', color: '#6ba8ff' });
        },
      },
      {
        id: 'red', name: 'Yoyo Kick', color: '#ff3c3c', tags: ['Mobility', 'Knockback'], cooldown: 4,
        desc: 'Shoot the yoyo; when it hits an enemy, wall or obstacle it pulls you to it in a kick. The kick knocks back hard for medium damage.',
        fire(ctx) {
          const { user } = ctx;
          const pull = (pos) => {
            user.setVelocity(Vec2.mul(unit(Vec2.sub(pos, user.center)), 18));
            user.addStatus('dash', 0.6);
            watch(ctx, 0.6, () => ctx.foe?.alive && Vec2.distance(ctx.foe.center, user.center) < 1.6, () => {
              if (ctx.foe?.alive && Vec2.distance(ctx.foe.center, user.center) < 1.8) ctx.engine.damage(ctx.foe, DMG.med, { attacker: user, dir: unit(Vec2.sub(ctx.foe.center, user.center)), push: 120 });
            });
          };
          shoot(ctx, { speed: 20, r: 0.25, life: 0.8, damage: DMG.min, push: 5, style: 'orb', color: '#ff6a6a', terrain: 'die', onHit: (p) => pull(p.pos), onTerrain: (p, pos) => { pull(pos); p.expire('hit'); return false; } });
        },
      },
    ],
  },
};

// Pickaxe helper: blocks spawn ahead of the weapon; only two per player (oldest removed).
function placeBlock(ctx, o) {
  const { user } = ctx;
  user.statusData.blocks = (user.statusData.blocks ?? []).filter((b) => b.alive);
  if (user.statusData.blocks.length >= 2) user.statusData.blocks.shift().expire();
  const pos = Vec2.add(user.weaponTip, Vec2.mul(ctx.dir, 0.9));
  const b = barrier(ctx, { pos, w: 1, h: 1, ...o });
  user.statusData.blocks.push(b);
  return b;
}
