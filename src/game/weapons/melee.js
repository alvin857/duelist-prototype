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
    summary: 'A heavy double-bladed axe: big cuts, and a leap that ends in an explosion where you land.',
    abilities: [{
      id: 'crash', name: 'Axe Crash', color: '#ff5a3c', tags: ['Burst', 'Knockback'], cooldown: 4,
      desc: 'Leap high with the axe overhead, then slam down. Where you land, a huge blast launches everyone near.',
      dmg: '18',
      fire(ctx) {
        const { user } = ctx;
        // Momentum is reset first, so the launch is always the same height.
        user.setVelocity(v2(ctx.dir.x * 3, 27));
        user.startAct('slash', 0.75, { side: user.facing });
        watch(ctx, 0.4, () => false, () => {
          user.setVelocity(v2(ctx.dir.x * 4, -26));
          user.addStatus('dash', 1.2);
          onLanding(ctx, 2.4, () => { user.clearStatus('dash'); explode(ctx, user.endPoint('shinL'), { r: 5.6, damage: 0.18, push: 95, color: '#ff8a3c', exact: true }); });
        });
      },
    }],
  },

  boots: {
    name: 'Boots', category: 'melee', hit: P.boot,
    attach: [{ hand: 'shinL', pieces: held(0.22, 0.2, P.boot, 0.08) }, { hand: 'shinR', pieces: held(0.22, 0.2, P.boot, 0.08) }],
    summary: 'Worn on your feet: bouncier walking, faster steps and higher jumps. No primary attack: everything goes into one devastating Flying Kick.',
    passiveDesc: 'Springy Step: you walk a little faster and jump higher than with any other weapon.',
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
        desc: 'Charge forward in a flurry of jabs: anyone right in front takes a rapid string of hits, then a finishing punch that knocks them away.',
        fire(ctx) {
          const { user, engine } = ctx;
          user.addStatus('dash', 1);
          const front = (t) => { const d = Vec2.sub(t.center, user.center); return d.length() < 2.6 && Vec2.dot(unit(d), user.aim) > 0.2; };
          watch(ctx, 1, (w, dt) => {
            w.data.t = (w.data.t ?? 0) - dt;
            user.parts.torsoLower.body.applyForceToCenter(Vec2.mul(ctx.dir, 160), true);
            if (w.data.t <= 0) {
              w.data.t = 0.09;
              w.data.side = !w.data.side;
              const hand = user.parts[w.data.side ? 'handL' : 'handR'].body;
              hand.applyLinearImpulse(Vec2.mul(user.aim, 2.6), hand.getWorldCenter(), true);
              for (const t of engine.foesOf(user)) if (front(t)) engine.damage(t, 0.018, { attacker: user, dir: user.aim, push: 12, src: 'blunt' });
            }
            return false;
          }, () => {
            for (const t of engine.foesOf(user)) if (front(t)) engine.damage(t, 0.06, { attacker: user, dir: unit(Vec2.add(user.aim, v2(0, 0.3))), push: 95, src: 'blunt' });
          });
        },
      },
      {
        id: 'rocket', name: 'Rocket Gloves', color: '#ff3b3b', tags: ['Burst', 'Mobility'], cooldown: 4,
        desc: 'After resting, the gloves glow red: they rocket forward in a straight line, briefly propelling you and growing bigger.',
        fire(ctx) {
          dash(ctx, 19, 0.6);
          ctx.user.addStatus('bash', 0.6); // a glove that connects during the rocket stuns
          ctx.user.setWeaponScale(1.6);
          watch(ctx, 1.2, () => false, () => ctx.user.setWeaponScale(1));
        },
      },
    ],
  },

  circularSaw: {
    name: 'Circular Saw', category: 'melee', hit: P.saw,
    attach: main([{ hx: 0.05, hy: 0.45, cy: 0.45, hit: P.sawHandle }, { r: 0.42, cy: 1.2, hit: P.saw }]),
    summary: 'A saw that never stops spinning: hold it against someone and it keeps biting. Throw it, or ride it forward.',
    passiveDesc: 'Always Spinning: the blade bites again and again for as long as it touches someone, even between swings.',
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
    summary: 'A short blade for one strong stab at a time, and a dash that goes straight through your aim.',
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
    summary: 'A lightsaber in each hand: quick double slashes, and five stunning bolts that go through walls.',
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
        fire(ctx) { shoot(ctx, { speed: 17, r: 0.6, life: 0.7, damage: 0.06, push: 150, style: 'bubble', color: '#bfe9ff', pierce: true }); },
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
    // The spiked head swings on its own chain from the handle (a separate body), so it can be
    // pinned in place while you swing from the handle.
    icon: 'flail', // menus show the whole flail (in hand it is handle + chained head)
    attach: main([{ hx: 0.065, hy: 0.42, cy: 0.42, hit: null }], { art: 'flailHandle', chain: { from: 0.84, gap: 0.42, r: 0.32, hit: P.flail, density: 3, art: 'flailHead' } }),
    summary: 'A spiked ball on a chain: heavy swings, and a wind-up that gets stronger the longer you dare to hold it.',
    abilities: [{
      id: 'lock', name: 'Anchor Lock', color: '#b06bff', tags: ['Knockback', 'Mobility', 'AoE'], cooldown: 3, dmg: '6',
      desc: 'The spiked ball stops dead with a shockwave and hangs in the air. Swing round it on the chain.',
      fire(ctx) {
        const { user } = ctx;
        const head = user.chainBody;
        if (!head) return;
        explode(ctx, head.getPosition(), { r: 3.6, damage: 0.06, push: 70, color: '#b06bff', exact: true });
        head.setType('static');
        user.chainRope?.setMaxLength(2.6);
        watch(ctx, 1.4, () => false, () => {
          if (user.chainBody !== head) return;
          head.setType('dynamic');
          user.chainRope?.setMaxLength(user.chainRest);
        });
      },
    }],
  },

  hammer: {
    name: 'Hammer', category: 'melee', hit: P.hammerHead,
    attach: main([{ hx: 0.06, hy: 0.9, cy: 0.9, hit: P.hammerHandle }, { hx: 0.42, hy: 0.28, cy: 1.95, hit: P.hammerHead, density: 3 }]),
    summary: 'A heavy hammer: slow, hard swings, or three full turns round you.',
    abilities: [{
      id: 'gyra', name: 'Gyra-Smash', color: '#30d8ff', tags: ['Burst', 'Knockback'], cooldown: 4,
      desc: 'The Hammer rotates around you 3 times over 1 second (about 0.33 s per turn), dealing high damage and knockback.',
      fire(ctx) { ctx.user.spinDir = Math.sign(ctx.dir.x || 1); ctx.user.addStatus('spin', 1, { speed: 19 }); },
    }],
  },

  iceCream: {
    name: 'Ice Cream', category: 'melee', hit: P.iceCream,
    attach: main([{ hx: 0.1, hy: 0.35, cy: 0.35, hit: null }, { r: 0.3, cy: 0.9, hit: P.iceCream }]),
    summary: 'An ice cream cone for hitting people, and an Ice Mountain that rises wherever its snowflake lands.',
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
    name: 'Iron Hand', category: 'ranged', hit: P.ironHand, select: 'random',
    attach: main(held(0.18, 0.25, P.ironHand, 0.2)),
    summary: 'An armoured glove that fires repulsor blasts, a bouncing ball, and flames to burn with or fly on.',
    abilities: [
      {
        // [PROVEN] WeaponData "IronHand": ActiveDuration 140/115/10, Cooldown 160 (fixed steps).
        id: 'flame', name: 'Red Flamethrower', color: '#ff4a2a', tags: ['Damage'], cooldown: 3.2,
        desc: 'Breathe fire from your palm at your aim for 2.8 s. Short range.',
        dmgs: ({ s }) => `${s(PP.flame / 4)} every 0.3 s`,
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
        desc: 'Shoot a pink ball that bounces off walls and floors for 3.5 s.',
        dmgs: ({ s }) => `${s(0.09)} per hit`,
        fire(ctx) { shoot(ctx, { speed: 21, r: 0.28, life: 3.5, solid: true, bounce: 1, gravity: 0.2, damage: 0.09, push: 55, hitEvery: 0.4, pierce: true, style: 'orb', color: '#ff6bf0' }); },
      },
      {
        id: 'burner', name: 'Green Burner', color: '#3cff6a', tags: ['Mobility', 'Knockback'], cooldown: 3.2,
        desc: 'Green fire shoots from your palm for 1.8 s and pushes you the other way: aim down to fly. It shoves enemies back.',
        dmgs: ({ s }) => `${s(0.03)} every 0.25 s`,
        fire(ctx) {
          watch(ctx, 1.8, (w, dt) => {
            ctx.user.addVelocity(Vec2.mul(ctx.user.aim, -38 * dt));
            w.data.t = (w.data.t ?? 0) - dt;
            if (w.data.t <= 0) {
              w.data.t = 0.08;
              shoot({ ...ctx, dir: ctx.user.aim, tip: ctx.user.weaponTip }, { speed: 13, r: 0.3, life: 0.45, damage: 0.03, push: 60, style: 'flame', color: '#5cff7a', pierce: true, hitEvery: 0.25, blockable: false });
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
    summary: 'A curved blade. It glows blue when a dragon is ready and red when the dash is.',
    abilities: [
      {
        id: 'dragon', name: 'Dragon', color: '#3c8cff', tags: ['Summon', 'Control', 'Knockback'], cooldown: 3.5,
        desc: 'Release a dragon for 2.5 s. It flies where you aim and goes after enemies near it.',
        fire(ctx) {
          const { user, engine } = ctx;
          const SPEED = 17;
          shoot(ctx, {
            speed: SPEED, r: 0.6, life: 2.5, damage: 0.07, push: 60, pierce: true, hitEvery: 0.25, style: 'dragon', trail: 26, blockable: false, terrain: 'pass',
            onUpdate: (p) => {
              // Steer toward the cursor point (mouse) or along the aim; snap toward a nearby enemy ahead.
              let want = user.cursor ? Vec2.sub(user.cursor, p.pos) : Vec2.clone(user.aim);
              const foe = engine.foeOf(user, p.pos);
              if (foe?.alive) {
                const d = Vec2.sub(foe.center, p.pos);
                if (d.length() < 6 && Vec2.dot(unit(d), unit(p.vel)) > 0.2) want = Vec2.add(unit(want), Vec2.mul(unit(d), 1.4));
              }
              if (want.length() > 0.3) p.body.setLinearVelocity(Vec2.add(Vec2.mul(p.vel, 0.82), Vec2.mul(unit(want), SPEED * 0.18)));
              // The trailing body bites too.
              for (let i = 0; i < p.trail.length; i += 4) {
                const q = p.trail[i];
                for (const t of engine.foesOf(user)) if (Vec2.distance(t.center, q) < 1.1) p.hitTarget(t, q, null);
              }
            },
          });
        },
      },
      {
        id: 'dash', name: 'Katana Dash', color: '#ff3c3c', tags: ['Burst', 'Mobility'], cooldown: 3.5,
        desc: 'Swing the blade back, then flash forward a long way blade-first, ignoring gravity and passing straight through enemies while slicing them. Can save you from a fall.',
        fire(ctx) {
          const { user } = ctx;
          user.setVelocity(Vec2.mul(ctx.dir, -3));
          watch(ctx, 0.14, () => false, () => {
            dash(ctx, 26, 0.55, { gravity: false });
            user.setBodyPhase(true);
            watch(ctx, 0.6, () => false, () => user.setBodyPhase(false));
          });
        },
      },
    ],
  },

  lance: {
    name: 'Lance', category: 'melee', hit: P.lance, select: 'random',
    attach: main([{ hx: 0.06, hy: 1.3, cy: 1.0, hit: P.lanceHandle }, { hx: 0.16, hy: 0.4, cy: 2.5, hit: P.lance }]),
    summary: 'A long jousting lance that thrusts from the elbow, fires a big electric orb through anything, and parries melee hits coming from where it points.',
    passiveDesc: 'Parry: a melee hit from the side the lance points at is blocked, and the attacker is bumped back. Once every 6 s.',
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
    summary: 'A red lightsaber: it sends shots back, turns blocked swings back on whoever swung them, and can be thrown clean across the stage.',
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
    summary: 'A sticky candy that works like a grappler: if it lands, it counts. Blocking with it charges an exploding Sugar Shot.',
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
    summary: 'Two sticks joined by a chain. The loose one does the hitting, and it can be let out for a longer reach.',
    abilities: [
      {
        id: 'red', name: 'Loose Chuck', color: '#ff3c3c', tags: ['Skill Shot', 'Versatile'], cooldown: 5,
        desc: 'For 4.5 s the chain is nearly five times as long, so your swings reach much further. You also hop toward your aim.',
        fire(ctx) {
          const { user } = ctx;
          user.addVelocity(Vec2.mul(ctx.dir, 10));
          user.chainRope?.setMaxLength(2.4);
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
            b.applyForceToCenter(Vec2.mul(tangent, 95 * b.getMass()), true);
            if (b.getLinearVelocity().length() < 2 && r.length() > 0.5) dirSign = -dirSign;
            return false;
          }, () => user.chainRope?.setMaxLength(0.5));
        },
      },
    ],
  },

  pickaxe: {
    name: 'Pickaxe', category: 'melee', hit: P.pickaxe, select: 'random',
    attach: main([{ hx: 0.06, hy: 0.75, cy: 0.75, hit: P.pickaxeHandle }, { hx: 0.72, hy: 0.15, cy: 1.52, hit: P.pickaxe }]),
    summary: 'A blocky pickaxe swung in big overhead chops that builds large Stone, Piston and TNT blocks (up to two at once).',
    abilities: [
      {
        id: 'stone', name: 'Stone', color: '#9aa3ad', tags: ['Defense', 'Zoning'], cooldown: 3, dmg: '4 every 0.3 s (spike)',
        desc: 'Place a stone block for 8 s. It stops shots and you can stand on it. The spike underneath hurts enemies. It breaks after 5 hits.',
        fire(ctx) {
          const b = placeBlock(ctx, { style: 'stone', hp: 5, life: 8 });
          zone(ctx, { follow: () => Vec2.add(b.pos, v2(0, -0.8 * BLOCK)), r: 0.55 * BLOCK, life: 8, every: 0.3, damage: 0.04, exact: true, push: 45, style: 'none' });
        },
      },
      {
        id: 'piston', name: 'Piston', color: '#d8b46a', tags: ['Control', 'Knockback'], cooldown: 3, dmg: '5 every 0.3 s',
        desc: 'Place a block that keeps moving toward your aim for 5 s, shoving enemies ahead of it.',
        fire(ctx) {
          const b = placeBlock(ctx, { style: 'piston', hp: 4, life: 5, type: 'kinematic', vel: Vec2.mul(ctx.dir, 6) });
          zone(ctx, { follow: () => b.pos, r: 1.1 * BLOCK, life: 5, every: 0.3, damage: 0.055, exact: true, push: 115, style: 'none' });
        },
      },
      {
        id: 'tnt', name: 'TNT', color: '#ff3c3c', tags: ['Burst', 'Knockback', 'AoE'], cooldown: 3, dmg: '18',
        desc: 'Place a block of TNT. It explodes when an enemy touches it, or after 2 s.',
        fire(ctx) {
          const b = placeBlock(ctx, { style: 'tnt', life: 2, onHurt: (w) => { if (w.age > 0.3) w.expire(); }, onExpire: (w) => {
            if (w.batted && ctx.engine.foesOf(ctx.user).some((t) => t.partBodies.some((b) => Vec2.distance(b.getPosition(), w.pos) < 3 * BLOCK))) ctx.engine.feat(ctx.user, 'trick:tnt');
            explode(ctx, w.pos, { r: 3 * BLOCK, damage: 0.18, exact: true, push: 120, color: '#ff6a3c' });
          } });
          zone(ctx, { follow: () => b.pos, r: 0.85 * BLOCK, delay: 0.3, life: 2, once: true, style: 'none', onTouch: () => b.expire() });
        },
      },
    ],
  },

  rapier: {
    name: 'Rapier', category: 'melee', hit: D.melee, select: 'random',
    attach: main(blade(2.0, 0.035, hit(0.07, 10, 40, 35, 35), 0.35)),
    summary: 'A fencing blade: quick thrusts, a charged dash, a parry and a flash step.',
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
    // Held backwards, reaper style: the blade hooks back toward the wielder.
    attach: main([{ hx: 0.05, hy: 1.3, cy: 1.3, hit: null }, { hx: 0.75, hy: 0.16, cy: 2.58, ox: -0.7, hit: P.scythe }]),
    summary: 'A reaper\'s scythe, held backwards, that fires big returning soul orbs.',
    abilities: [{
      id: 'soul', name: 'Soul Orb', color: '#9a6bff', tags: ['Skill Shot', 'Damage', 'Control', 'AoE'], cooldown: 6, dmg: '5 every 0.125 s',
      desc: 'Throw a big soul orb, through walls. It hurts enemies it passes, then flies back to you and drags them along.',
      fire(ctx) {
        const { user } = ctx;
        const p = shoot(ctx, { speed: 33, r: 0.525, life: 4, returnAfter: 0.7, returnSpeed: 36, pierce: true, hitEvery: 0.125, tick: true, damage: 0.05, exact: true, push: 8, style: 'soul', color: '#b48cff', trail: 12, blockable: false, reflectable: false, terrain: 'pass' });
        zone(ctx, { follow: () => p.pos, r: 1.95, life: 4, style: 'none',
          force: (z, b) => (p.age > 0.7 && p.alive ? Vec2.mul(unit(Vec2.sub(user.weaponTip, b.getPosition())), 40) : null),
          onUpdate: (z) => { if (!p.alive) z.life = 0; } });
      },
    }],
  },

  shield: {
    name: 'Shield', category: 'melee', hit: P.shield, select: 'random',
    attach: main([{ r: 0.55, cy: 0.4, hit: P.shield }]),
    summary: 'A round shield for stopping shots, and for running into people with.',
    abilities: [
      {
        id: 'green', name: 'Enlargement', color: '#3cff6a', tags: ['Defense', 'Mobility'], cooldown: 3.5,
        desc: 'For 2.2 s the shield is huge: it sends shots back and stuns enemies it hits for 0.6 s. In the air you also fall slowly.',
        fire(ctx) {
          const { user } = ctx;
          user.setWeaponScale(1.9);
          user.statusData.lockAim = true;
          user.addStatus('bash', 2.2); // the big shield stuns whoever it hits (and sends shots back: kit)
          if (!ctx.grounded) { user.addVelocity(v2(0, 5)); user.addStatus('float', 2.2); }
          watch(ctx, 2.2, () => false, () => { user.statusData.lockAim = false; user.setWeaponScale(1); });
        },
      },
      {
        id: 'pink', name: 'Shield Throw', color: '#ff6bd8', tags: ['Skill Shot', 'Damage'], cooldown: 3.5,
        desc: 'Throw the shield where you aim. It returns after hitting the enemy or reaching its range, and bounces off walls.',
        dmg: '9',
        // 1.5× faster than before (the same reach comes back sooner), with more knockback
        fire(ctx) { ctx.user.startAct('throw', 0.22); throwWeapon(ctx, { speed: 34.5, spin: 18, r: 0.6, life: 3, hide: 3, returnAfter: 0.47, returnSpeed: 26, damage: 0.09, exact: true, push: 135, solid: true, bounce: 0.8, terrain: 'bounce', onHit: (p, t) => { p.o.returnAfter = 0; t.addStatus('stun', 0.4); } }); },
      },
      {
        id: 'red', name: 'Vibration Wave', color: '#ff3c3c', tags: ['Damage', 'Defense'], cooldown: 3.5,
        desc: 'Send out a wide vibration wave that damages the enemy and destroys every projectile it passes through.',
        dmg: '8',
        fire(ctx) { shoot(ctx, { speed: 14, r: 1.2, life: 1.2, damage: 0.08, exact: true, push: 70, pierce: true, style: 'wave', color: '#ff6a6a', onProjectile: (p, other) => { other.expire('blocked'); }, blockable: false }); },
      },
    ],
  },

  spear: {
    name: 'Spear', category: 'melee', hit: P.spear, select: 'random',
    attach: main([{ hx: 0.05, hy: 1.6, cy: 1.1, hit: null }, { hx: 0.12, hy: 0.28, cy: 2.9, hit: P.spear }]),
    summary: 'The longest reach of any melee weapon. Throw it through people, or teleport to where it lands.',
    abilities: [
      {
        id: 'throw', name: 'Spear Throw', color: '#3c8cff', tags: ['Damage', 'Poke'], cooldown: 3.5,
        desc: 'Drive the spear forward in five rapid thrusts. Spear and wielder phase through enemies while it lasts, and each stab is a quick hit with little knockback.',
        fire(ctx) {
          const { user } = ctx;
          const N = 5, every = 0.13, reach = 0.75;
          let n = 0, t = 0;
          // Spear and body pass through fighters; the stabs do the damage.
          user.setWeaponPhase(true);
          user.setBodyPhase(true);
          const stab = () => {
            shoot({ ...ctx, dir: user.aim, tip: user.weaponTip }, { speed: 28, w: 1.5, h: 0.3, life: 0.12, damage: 0.045, push: 12, pierce: true, hitEvery: 0.1, blockable: false, reflectable: false, style: 'thrust', color: '#9fd0ff' });
            user.addVelocity(Vec2.mul(user.aim, 2.5));
          };
          watch(ctx, N * every + 0.06, (w, dt) => {
            t += dt;
            // the hand shoots out past arm's length and draws back: a physical thrust each beat
            const ph = (t % every) / every;
            user.statusData.reachBoost = reach * (ph < 0.4 ? ph / 0.4 : 1 - (ph - 0.4) / 0.6);
            if (n < N && t >= n * every + every * 0.3) { n++; stab(); }
            return false;
          }, () => {
            user.statusData.reachBoost = 0;
            user.setWeaponPhase(false);
            user.setBodyPhase(false);
          });
        },
      },
      {
        id: 'tp', name: 'Spear Teleport', color: '#2ad8c8', tags: ['Mobility'], cooldown: 3.5,
        desc: 'Throw the spear where you aim; when it lands on a surface you teleport to it with a slam that knocks nearby enemies away. Careful: throwing it into water drops you in.',
        fire(ctx) {
          throwWeapon(ctx, {
            speed: 22, gravity: 0.5, life: 1.6, hide: 1.6, damage: DMG.high, push: 50, terrain: 'stop', w: 1.4, h: 0.12, style: 'weapon',
            onTerrain: (p, pos) => {
              teleport(ctx.user, Vec2.add(pos, v2(0, 1.6)));
              explode(ctx, pos, { r: 2.2, damage: 0.07, push: 85, color: '#2ad8c8' }); // landing slam
              p.expire('landed');
              return false;
            },
            onUpdate: (p) => { if (p.pos.y < ctx.engine.arena.deathY) { teleport(ctx.user, p.pos); p.expire('water'); } },
          });
        },
      },
    ],
  },

  staff: {
    name: 'Staff', category: 'melee', hit: P.staff,
    attach: main([{ hx: 0.06, hy: 1.1, cy: 0.9, hit: P.staff }]),
    summary: 'A quarterstaff that extends like the Monkey King\'s Ruyi Jingu Bang, and can call up a clone of its wielder.',
    abilities: [{
      id: 'expand', name: 'Staff Expansion', color: '#ffd23c', tags: ['Zoning', 'Defense', 'Mobility'], cooldown: 3,
      desc: 'Extend the staff to the second-longest melee reach. Pins enemies, and releasing it downward can vault you back to safety.',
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
    summary: 'A simple, strong blade: quick cuts, and a rocket dash wherever you aim.',
    abilities: [{
      id: 'rocket', name: 'Rocket Impulse', color: '#2fb4ff', tags: ['Burst', 'Mobility'], cooldown: 3,
      desc: 'Fly in the direction the Sword was pointing for 1 second, dealing high damage and possibly impaling the opponent.',
      fire(ctx) { dash(ctx, 16, 1, { gravity: false }); },
    }],
  },

  yoyo: {
    name: 'Yoyo', category: 'ranged', hit: hit(0.04, 5, 30, 25, 25), select: 'random',
    attach: main([{ r: 0.32, cy: 0.35, hit: hit(0.04, 5, 30, 25, 25) }]),
    summary: 'A yoyo on a string: low damage but excellent mobility, and a string aura that swats away projectile spam.',
    primary: {
      name: 'Yoyo Throw', cooldown: 0.8,
      fire(ctx) { ctx.user.startAct('throw', 0.2); throwWeapon(ctx, { speed: 16, r: 0.32, life: 1.5, hide: 1.5, returnAfter: 0.45, damage: PP.yoyoBlast, push: 20, style: 'weapon', string: true, onHit: (p) => { p.o.returnAfter = 0; } }); },
    },
    abilities: [
      {
        id: 'blue', name: 'String Aura', color: '#3c8cff', tags: ['Defense', 'Counter', 'Zoning'], cooldown: 4,
        desc: 'Whirl the yoyo round you on its string for 4 s. It hits and pushes back enemies who come near, and destroys shots.',
        fire(ctx) {
          const { user } = ctx;
          zone(ctx, { follow: () => user.center, r: 3.2, life: 4, every: 0.25, damage: 0.045, push: 60, projectiles: 'destroy', style: 'ring', color: '#6ba8ff' });
          // the yoyo itself whirls round on its string (the zone does the hitting)
          let a = Math.atan2(ctx.dir.y, ctx.dir.x);
          throwWeapon(ctx, { speed: 1, r: 0.32, life: 4, hide: 4, harmless: true, pierce: true, terrain: 'pass', blockable: false, reflectable: false, string: true,
            onUpdate: (p) => {
              a -= 0.26;
              const out = Math.min(2.7, 0.8 + p.age * 8);
              p.body.setTransform(Vec2.add(user.center, v2(Math.cos(a) * out, Math.sin(a) * out)), a);
              p.body.setLinearVelocity(v2(0, 0));
            } });
        },
      },
      {
        id: 'red', name: 'Yoyo Kick', color: '#ff3c3c', tags: ['Mobility', 'Knockback'], cooldown: 4,
        desc: 'Shoot the yoyo; when it hits an enemy, wall or obstacle it pulls you to it in a kick. The kick knocks back hard for medium damage.',
        fire(ctx) {
          const { user } = ctx;
          const pull = (pos) => {
            user.setVelocity(Vec2.mul(unit(Vec2.sub(pos, user.center)), 22));
            user.addStatus('dash', 0.6);
            watch(ctx, 0.6, () => ctx.foe?.alive && Vec2.distance(ctx.foe.center, user.center) < 1.6, () => {
              if (ctx.foe?.alive && Vec2.distance(ctx.foe.center, user.center) < 2) ctx.engine.damage(ctx.foe, 0.1, { attacker: user, dir: unit(Vec2.sub(ctx.foe.center, user.center)), push: 150 });
            });
          };
          shoot(ctx, { speed: 28, r: 0.25, life: 0.7, damage: DMG.min, push: 5, style: 'orb', color: '#ff6a6a', terrain: 'die', onHit: (p) => pull(p.pos), onTerrain: (p, pos) => { pull(pos); p.expire('hit'); return false; } });
        },
      },
    ],
  },
};

// Pickaxe blocks are 1.5× their original size (v10.1), and everything about them scales with it.
const BLOCK = 1.5;

// Pickaxe helper: blocks spawn ahead of the weapon; only two per player (oldest removed).
function placeBlock(ctx, o) {
  const { user } = ctx;
  user.statusData.blocks = (user.statusData.blocks ?? []).filter((b) => b.alive);
  if (user.statusData.blocks.length >= 2) user.statusData.blocks.shift().expire();
  const pos = Vec2.add(user.center, Vec2.mul(ctx.dir, 3.2)); // always the same step away, wherever the pick is swinging
  const b = barrier(ctx, { pos, w: BLOCK, h: BLOCK, ...o });
  user.statusData.blocks.push(b);
  return b;
}
