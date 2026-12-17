import { Vec2 } from 'planck';
import { CHAIN, DMG, S, barrier, bullet, dash, explode, rot, shoot, summon, teleport, tether, throwWeapon, unit, v2, watch, zone } from '../fx.js';
import { buriedTreasure, burrow, dirtHeave, shovelDrop } from './garden.js';
import { D, P, PP, held, hit, main, orb, pole } from './shapes.js';

// The weapons the wiki lists as Special: utility, traps, status effects and control (community-wiki
// behaviour, paraphrased). Since v10.1 each is melee or ranged by its primary (category below).

const pullTo = (point, strength) => (z, b) => Vec2.mul(unit(Vec2.sub(point(), b.getPosition())), strength);

export const SPECIAL = {
  anchor: {
    name: 'Anchor', category: 'melee', wasSpecial: true, hit: D.special, select: 'random',
    attach: main(pole(1.4, 0.45, 0.3, hit(0.07, 10, 60, 55, 50), null, 0.06)),
    summary: 'A ship\'s anchor on a chain: swing it, throw it, hide behind the chain, or moor it and drag people in.',
    abilities: [
      {
        id: 'red', name: 'Anchor Throw', color: '#ff3c3c', tags: ['Damage', 'Skill Shot'], cooldown: 4,
        desc: 'Throw the anchor on its chain. It ends in a shockwave on the first thing it hits.',
        dmgs: ({ a, s }) => `${s(DMG.high)} + ${a(DMG.low)} shockwave`,
        fire(ctx) {
          const p = throwWeapon(ctx, { speed: 16, gravity: 0.6, r: 0.45, life: 2, hide: 2, damage: DMG.high, push: 60, terrain: 'die', onExpire: (q, r, pos) => explode(ctx, pos, { r: 1.6, damage: DMG.low, push: 60, color: '#9aa3ad' }) });
          tether(ctx, { a: { point: () => ctx.user.endPoint('handL') }, b: { body: p.body }, k: 0, life: 2, color: CHAIN, until: () => !p.alive }); // (the chain, only to see)
        },
      },
      {
        id: 'green', name: 'Chain Shield', color: '#3cff6a', tags: ['Defense'], cooldown: 5,
        desc: 'Chains circle you for 6 s and stop the next 6 enemy shots. Melee hits still get through.',
        dmgs: ({ a }) => `none`,
        fire(ctx) {
          const { user } = ctx;
          const z = zone(ctx, { follow: () => user.center, r: 2, life: 6, style: 'hexshield', color: '#c8d0da' });
          z.hp = 6;
          z.o.projectiles = (zz, p) => { zz.hp--; p.expire('blocked'); if (zz.hp <= 0) zz.life = 0; };
        },
      },
      {
        id: 'purple', name: 'Anchor Spin', color: '#b06bff', tags: ['Damage', 'Defense'], cooldown: 4,
        desc: 'Whirl the anchor round you at arm\'s length for 1.6 s, hitting everyone it passes.',
        dmgs: ({ m }) => `${m(1.5)} per hit`,
        fire(ctx) { ctx.user.spinDir = 1; ctx.user.addStatus('spin', 1.6, { speed: 14 }); },
      },
    ],
  },

  atom: {
    name: 'Atom', category: 'ranged', wasSpecial: true, hit: hit(0.035, 6, 20, 20, 20), select: 'random',
    attach: main(orb(0.4, hit(0.035, 6, 20, 20, 20), 0.4)),
    summary: 'An atom that fires electrons, shrinks or enlarges people, and pushes everything away.',
    abilities: [
      {
        id: 'green', name: 'Shrink Ray', color: '#3cff6a', tags: ['Control', 'Shrink'], cooldown: 4,
        desc: 'Fire a green orb. The enemy it hits shrinks for 5 s and takes more damage. It also shrinks shots.',
        dmgs: ({ s }) => `${s(DMG.min)}`,
        fire(ctx) { shoot(ctx, { speed: 13, r: 0.25, life: 2, damage: DMG.min, push: 5, style: 'orb', color: '#3cff6a', onHit: (p, t) => t.addStatus('shrink', 5), onProjectile: (p, o) => { o.scale = 0.5; } }); },
      },
      {
        id: 'red', name: 'Enlarge Ray', color: '#ff3c3c', tags: ['Control', 'Enlarge'], cooldown: 4,
        desc: 'Fire a red orb. The enemy it hits grows for 5 s, which makes them easier to hit.',
        dmgs: ({ s }) => `${s(DMG.low)}`,
        fire(ctx) { shoot(ctx, { speed: 13, r: 0.25, life: 2, damage: DMG.low, push: 10, style: 'orb', color: '#ff3c3c', onHit: (p, t) => t.addStatus('enlarge', 5) }); },
      },
      {
        id: 'pink', name: 'Meditation', color: '#ff6bd8', tags: ['Defense', 'Mobility', 'AoE'], cooldown: 5,
        desc: 'Rise into the air and float for 3 s inside a field that pushes enemies away and sends shots back. Move to drift.',
        dmgs: ({ a }) => `${a(DMG.min)} every 0.4 s`,
        fire(ctx) {
          const { user } = ctx;
          user.addVelocity(v2(0, 14)); // rises off the ground and hangs there
          user.addStatus('fly', 3, { speed: 5 });
          zone(ctx, { follow: () => user.center, r: 3.2, life: 3, every: 0.4, damage: DMG.min, style: 'atomfield', color: '#ff6bd8', projectiles: 'reflect', force: (z, b) => Vec2.mul(unit(Vec2.sub(b.getPosition(), z.pos)), 45) });
          user.spinDir = -1;
          user.addStatus('spin', 3, { speed: 8 });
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
    summary: 'A hook launcher: pull yourself to walls and people, or drag them to you.',
    abilities: [{
      id: 'gropple', name: 'Gropple', color: '#9aa3ad', tags: ['Mobility', 'Control'], cooldown: 0.3,
      desc: 'Fire the hook. When it catches a wall or an enemy, it pulls you there fast.',
        dmgs: ({ s }) => `${s(PP.grappleShot)}`,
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
    summary: 'A heavy gauntlet with five stones, each with its own power. Its glow shows which one is next.',
    abilities: [
      {
        id: 'red', name: 'Reality Stone', color: '#ff3c3c', tags: ['Defense', 'Burst'], cooldown: 4,
        desc: 'A red orb surrounds your fist for 3 s. It hurts enemies it touches and sends shots back.',
        dmgs: ({ a }) => `${a(DMG.high * 0.6)} every 0.3 s`,
        fire(ctx) { zone(ctx, { follow: () => ctx.user.weaponTip, r: 1.1, life: 3, every: 0.3, damage: DMG.high * 0.6, push: 60, projectiles: 'reflect', style: 'orbfill', color: '#ff3c3c' }); },
      },
      {
        id: 'orange', name: 'Soul Stone', color: '#ff9a2a', tags: ['Burst', 'Skill Shot'], cooldown: 4,
        desc: 'Fire a tiny, fast shot. Hard to land, but it takes about half of the enemy\'s health.',
        dmgs: ({ s }) => `${s(0.3)}`,
        fire(ctx) { shoot(ctx, { speed: 26, r: 0.1, life: 1.2, damage: 0.3, push: 40, style: 'orb', color: '#ff9a2a', trail: 6 }); },
      },
      {
        id: 'green', name: 'Time Stone', color: '#3cff6a', tags: ['Control', 'Slow'], cooldown: 4,
        desc: 'Slow the nearest enemy for 4 s, wherever they are.',
        dmgs: ({ a }) => `none`,
        fire(ctx) { ctx.foe?.addStatus('slow', 4); ctx.engine.flash('#3cff6a'); },
      },
      {
        id: 'purple', name: 'Power Stone', color: '#b06bff', tags: ['AoE', 'Damage'], cooldown: 5,
        desc: 'Ten meteors rain down around the nearest enemy over 2.5 s. With nobody in range they fall around you.',
        dmgs: ({ s }) => `${s(PP.meteor)} per meteor`,
        fire(ctx) {
          let n = 0;
          watch(ctx, 2.5, (w, dt) => {
            w.data.t = (w.data.t ?? 0) - dt;
            if (w.data.t <= 0 && n < 10) {
              w.data.t = 0.22; n++;
              const foe = ctx.engine.foeOf(ctx.user);
              const c = foe?.alive && Vec2.distance(foe.center, ctx.user.center) < 12 ? foe.center : ctx.user.center;
              const x = c.x - 1.5 + (Math.random() - 0.5) * 7;
              shoot({ ...ctx, tip: v2(x, c.y + 9) }, { dir: v2(0.2, -1), speed: 14, r: 0.3, life: 2, damage: PP.meteor, push: 40, terrain: 'die', style: 'meteor', color: '#b06bff', onExpire: (p, r, pos) => ctx.engine.blast(pos, 0.8, '#b06bff') });
            }
            return n >= 10;
          });
        },
      },
      {
        id: 'blue', name: 'Space Stone', color: '#3c8cff', tags: ['Control', 'Pull', 'Damage'], cooldown: 5,
        desc: 'Open a black hole that drifts toward your aim for 3 s, pulling enemies in and hurting them.',
        dmgs: ({ a }) => `${a(DMG.min)} every 0.4 s`,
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
    summary: 'An electric guitar for hitting people, and notes that push, lift or freeze.',
    abilities: [
      {
        id: 'red', name: 'Red Beam', color: '#ff3c3c', tags: ['Push', 'Damage'], cooldown: 4,
        desc: 'Play a stream of red notes at your aim for 1.6 s. They push enemies back and destroy shots.',
        dmgs: ({ s }) => `${s(PP.aggressiveNote / 16)} per note`,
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
        desc: 'For 2.5 s green notes lift you and every enemy near you into the air.',
        dmgs: ({ a }) => `${a(DMG.min)} every 0.4 s`,
        fire(ctx) {
          ctx.user.addStatus('float', 2.5);
          ctx.user.addVelocity(v2(0, 5));
          zone(ctx, { follow: () => ctx.user.center, r: 3, life: 2.5, every: 0.4, damage: DMG.min, style: 'notes', color: '#3cff6a', force: () => v2(0, 32) });
        },
      },
      {
        id: 'pink', name: 'Pink Slow', color: '#ff6bd8', tags: ['Control', 'Freeze', 'Damage'], cooldown: 5,
        desc: 'Throw the guitar. Where it lands, pink notes freeze everyone near for 2.5 s, you included. You\'re unarmed until it\'s back.',
        dmgs: ({ s }) => `${s(DMG.med)}`,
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
    summary: 'A harp whose notes explode, circle round you, or hold people in place.',
    abilities: [
      {
        id: 'red', name: 'Wavy Note', color: '#ff3c3c', tags: ['Damage', 'Knockback'], cooldown: 3,
        desc: 'A note that flies in waves and explodes on the enemy it hits.',
        dmgs: ({ a, s }) => `${s(DMG.med)} + ${a(DMG.low)} blast`,
        fire(ctx) {
          const dir = Vec2.clone(ctx.dir), perp = v2(-ctx.dir.y, ctx.dir.x);
          shoot(ctx, { speed: 10, r: 0.22, life: 2.5, damage: DMG.med, push: 50, style: 'note', color: '#ff3c3c',
            onUpdate: (p) => p.body.setLinearVelocity(Vec2.add(Vec2.mul(dir, 10), Vec2.mul(perp, Math.cos(p.age * 9) * 7))),
            onHit: (p) => explode(ctx, p.pos, { r: 1.3, damage: DMG.low, push: 50, color: '#ff3c3c' }) });
        },
      },
      {
        id: 'green', name: 'Orbit Note', color: '#3cff6a', tags: ['Defense', 'Damage'], cooldown: 4,
        desc: 'A note circles you for 5 s, wider and wider. It hurts enemies and destroys shots it meets.',
        dmgs: ({ s }) => `${s(PP.followingNote / 3)} per hit`,
        fire(ctx) {
          const { user } = ctx;
          shoot(ctx, { speed: 1, r: 0.25, life: 5, damage: PP.followingNote / 3, push: 30, pierce: true, hitEvery: 0.5, hitsProjectiles: true, blockable: false, terrain: 'pass', style: 'note', color: '#3cff6a',
            onUpdate: (p) => { const a = p.age * 4; const r = 1.2 + p.age * 0.6; p.body.setTransform(Vec2.add(user.center, v2(Math.cos(a) * r, Math.sin(a) * r)), 0); p.body.setLinearVelocity(v2(0, 0)); } });
        },
      },
      {
        id: 'purple', name: 'Binding Note', color: '#b06bff', tags: ['Control', 'Disable'], cooldown: 3,
        desc: 'A fast note that roots the enemy for 2.2 s. They can\'t move, but they can still attack. Head hits deal double.',
        dmgs: ({ s }) => `${s(DMG.low)}`,
        fire(ctx) { shoot(ctx, { speed: 24, r: 0.2, life: 1.2, damage: DMG.low, push: 5, style: 'note', color: '#b06bff', onHit: (p, t, pos, body) => { t.addStatus('bind', 2.2); if (body === t.parts.head.body) ctx.engine.damage(t, DMG.low, { attacker: ctx.user, push: 0 }); } }); },
      },
    ],
  },

  hoverboard: {
    name: 'Hoverboard', category: 'melee', wasSpecial: true, hit: P.hoverboard, select: 'manual',
    attach: main(held(0.55, 0.12, P.hoverboard, 0.25)),
    summary: 'Swing it, or stand on it and fly: a board you ride, ram people with, and throw out from under your own feet.',
    passiveDesc: 'Charge: flying uses up the board\'s charge (3 s from full) and it refills while you\'re off it (4 s).',
    passive(user, input, dt) {
      const s = user.statusData;
      s.bar = s.bar ?? 1;
      s.ram = Math.max(0, (s.ram ?? 0) - dt);
      if (!user.has('hover')) { s.bar = Math.min(1, s.bar + dt / 4); return; }
      s.bar = Math.max(0, s.bar - dt / 3);
      // out of charge, or knocked off it
      if (s.bar <= 0 || user.has('freeze') || user.has('trip') || user.ragdoll > 0 || user.status.launched > 0.35) { user.clearStatus('hover'); return; }
      if (user.has('stun') || user.has('launched')) return;
      const y = user.isBot ? user.aim.y : input.y ?? 0;
      let want = v2((input.x ?? 0) * 11, y * 9);
      if (s.ram > 0) want = Vec2.mul(s.ramDir, 19);
      else if (Math.abs(y) < 0.1) want.y = Math.sin((s.bob = (s.bob ?? 0) + dt) * 5) * 0.7; // hovers in place
      if (want.y < 1.5 && user.rayGround(user.center, 3.1)) want.y = Math.max(want.y, 2); // clear of the floor
      const k = s.ram > 0 ? 0.35 : 0.16;
      const now = user.massVelocity();
      user.addVelocity(v2((want.x - now.x) * k, (want.y - now.y) * k));
    },
    abilities: [
      {
        id: 'flight', name: 'Flight', color: '#3cd8ff', tags: ['Mobility'], cooldown: 0.5, dmg: '10 per ram',
        requires: (user) => !user.has('hover') && (user.statusData.bar ?? 1) > 0.3,
        desc: 'Step onto the board and fly: steer in any direction until the charge runs out. Fly into enemies to ram them.',
        fire(ctx) {
          const { user, engine } = ctx;
          const rammed = new Map();
          user.addStatus('hover', 10);
          user.addVelocity(v2(0, 7));
          watch(ctx, 10, (w) => {
            const t = w.age;
            if (!user.has('hover')) return true;
            const wb = user.weaponBodies[0];
            const v = user.parts.torsoLower.body.getLinearVelocity();
            if (!wb || !user.riding || v.length() < 5) return false;
            for (const f of engine.foesOf(user)) {
              if (!f.alive || f.hp <= 0 || t - (rammed.get(f) ?? -9) < 0.8) continue;
              if (!f.partBodies.some((b) => Vec2.distance(b.getPosition(), wb.body.getPosition()) < 1.1 || Vec2.distance(b.getPosition(), user.center) < 0.9)) continue;
              rammed.set(f, t);
              engine.damage(f, 0.1, { attacker: user, dir: unit(v), push: 45, src: 'weapon', exact: true });
            }
            return false;
          }, () => {});
        },
      },
      {
        id: 'throw', name: 'Board Throw', color: '#ff3c3c', tags: ['Damage', 'Skill Shot'], cooldown: 3.5,
        requires: (user) => user.has('hover'),
        desc: 'While flying: kick the board away at your aim. It passes through walls, and you drop until it comes back.',
        fire(ctx) {
          const { user } = ctx;
          const from = user.weaponBodies[0] ? Vec2.clone(user.weaponBodies[0].body.getPosition()) : user.center;
          user.clearStatus('hover');
          user.startAct('kick', 0.3);
          throwWeapon({ ...ctx, tip: from }, { pos: from, speed: 18, spin: 10, r: 0.5, life: 1, hide: 1.6, damage: DMG.high, push: 60, terrain: 'pass', blockable: false });
        },
      },
    ],
  },

  lantern: {
    name: 'Lantern', category: 'ranged', wasSpecial: true, hit: P.lantern, select: 'timed', cycleTime: 3,
    attach: main(held(0.25, 0.3, P.lantern, 0.4)),
    summary: 'A lantern of ghost fire: slow flames, a cage and a field nobody gets out of. Its glow shows which is next.',
    abilities: [
      {
        id: 'purple', name: 'Spectral Prison', color: '#b06bff', tags: ['Summon', 'Control', 'Damage'], cooldown: 5,
        desc: 'Fire a small light that stops level with the enemy. 1 s later a cage closes there for 5 s, hurting whoever is inside.',
        dmgs: ({ a }) => `${a(PP.cage)} every 0.5 s`,
        fire(ctx) {
          const foeY = ctx.foe?.center.y ?? 0;
          shoot(ctx, { speed: 16, r: 0.15, life: 1.2, damage: 0, push: 0, pierce: true, terrain: 'die', style: 'orb', color: '#b06bff',
            onUpdate: (p) => { if (Math.abs(p.pos.y - foeY) < 0.4 && p.age > 0.15) p.expire('mark'); },
            onExpire: (p, r, pos) => watch(ctx, 1, () => false, () => prison(ctx, pos)) });
        },
      },
      {
        id: 'green', name: 'Energy Field', color: '#3cff6a', tags: ['Control', 'Zoning', 'AoE'], cooldown: 5,
        desc: 'A ring appears around you for 4.5 s. Enemies inside are pulled back when they try to leave, and shots are sent back.',
        dmgs: ({ a }) => `${a(DMG.min)} every 0.5 s`,
        fire(ctx) {
          const c = Vec2.clone(ctx.user.center);
          zone(ctx, { pos: c, r: 4.5, life: 4.5, every: 0.5, damage: DMG.min, style: 'ring', color: '#3cff6a', projectiles: 'reflect',
            force: (z, b) => { const d = Vec2.distance(b.getPosition(), c); return d > 3.3 ? Vec2.mul(unit(Vec2.sub(c, b.getPosition())), 70) : null; } });
        },
      },
      {
        id: 'red', name: 'Slow Flame', color: '#ff3c3c', tags: ['Zoning', 'Control', 'Damage'], cooldown: 5,
        desc: 'Release a big flame that creeps forward for 5 s, through walls, burning enemies and pushing them along.',
        dmgs: ({ s }) => `${s(DMG.low * 0.7)} every 0.35 s`,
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
    summary: 'Wheels on your feet: kick with them, or drop into a wheelie and drive.',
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
    summary: 'A magnet to hit people with, and to pull, push and drag them around.',
    abilities: [
      {
        id: 'purple', name: 'Pole Exchange', color: '#b06bff', tags: ['Control', 'Pull', 'Push'], cooldown: 4,
        desc: 'For 3 s the magnet pulls enemies toward it, then shoves them away once they\'re close. Aim down as you use it to fall slowly.',
        dmgs: ({ a }) => `none`,
        fire(ctx) {
          const { user } = ctx;
          if (ctx.dir.y < -0.5) user.addStatus('float', 3);
          zone(ctx, { follow: () => user.weaponTip, r: 8, life: 3, style: 'magnetfield', color: '#b06bff',
            force: (z, b) => { const d = Vec2.sub(user.weaponTip, b.getPosition()); return d.length() < 1.5 ? Vec2.mul(unit(d), -160) : Vec2.mul(unit(d), 35); } });
        },
      },
      {
        id: 'green', name: 'Grab Orb', color: '#3cff6a', tags: ['Control', 'Defense'], cooldown: 4,
        desc: 'An orb in front of the magnet for 3 s. It holds enemies it touches, so you can drag them around, and destroys shots.',
        dmgs: ({ a }) => `${a(DMG.min)} every 0.5 s`,
        fire(ctx) {
          const { user } = ctx;
          const c = () => Vec2.add(user.weaponTip, Vec2.mul(user.aim, 1));
          zone(ctx, { follow: c, r: 1.3, life: 3, projectiles: 'destroy', style: 'orbfill', color: '#3cff6a', force: (z, b) => Vec2.mul(Vec2.sub(c(), b.getPosition()), 60), every: 0.5, damage: DMG.min });
        },
      },
      {
        id: 'red', name: 'Magnet Throw', color: '#ff3c3c', tags: ['Zoning', 'Pull', 'Damage'], cooldown: 4,
        desc: 'Throw the magnet. Where it lands it pulls enemies in and hurts them for 4 s.',
        dmgs: ({ a, s }) => `${s(DMG.low)}, then ${a(DMG.low)} every 0.4 s`,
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
    summary: 'A big brush: hit people with it, splash them with sticky paint, or catch them on a line of it.',
    abilities: [{
      id: 'paint', name: 'Paint Grapple', color: '#ff9a2a', tags: ['Control', 'Summon', 'Versatile'], cooldown: 3,
      desc: 'Fire a line of paint. It ties an enemy to your brush for 3 s so you can fling them. On a wall it leaves a bouncy beam; if it hits nothing, a crate drops.',
        dmgs: ({ s }) => `${s(PP.ink / 2)}`,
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
    summary: 'Two portals that send enemies, and their shots, from one to the other. With both open you can go through them too.',
    abilities: [
      {
        id: 'green', name: 'Green Portal', color: '#3cff6a', tags: ['Zoning', 'Push'], cooldown: 1,
        desc: 'Open a green portal for 9 s. On its own it pushes enemies away. With the blue one open, enemies and shots that enter one come out of the other.',
        dmgs: ({ a }) => `${a(DMG.low)} per trip`,
        fire(ctx) { portalShot(ctx, 'green'); },
      },
      {
        id: 'blue', name: 'Blue Portal', color: '#3c8cff', tags: ['Control', 'Pull'], cooldown: 1,
        desc: 'Open a blue portal for 9 s. On its own it pulls enemies in. With the green one open, enemies and shots that enter one come out of the other.',
        dmgs: ({ a }) => `${a(DMG.low)} per trip`,
        fire(ctx) { portalShot(ctx, 'blue'); },
      },
    ],
  },

  potion: {
    name: 'Potion', category: 'ranged', wasSpecial: true, hit: P.potion, select: 'random',
    attach: main(held(0.2, 0.3, P.potion, 0.3)),
    summary: 'Throw the green bottles and drink the purple ones.',
    abilities: [
      {
        id: 'green', name: 'Green Bottle', color: '#3cff6a', tags: ['Zoning', 'Push', 'Damage'], cooldown: 3,
        desc: 'Throw a bottle that shatters into a cloud for 3 s. It hurts enemies and pushes them out.',
        dmgs: ({ a, s }) => `${s(PP.potionThrow)}, then ${a(DMG.low)} every 0.35 s`,
        fire(ctx) {
          const big = ctx.user.has('giant') ? 1.6 : 1;
          shoot(ctx, { speed: 12, gravity: 0.8, r: 0.2, life: 3, damage: PP.potionThrow, push: 10, style: 'bottle', color: '#3cff6a', spin: 10,
            onExpire: (p, r, pos) => zone(ctx, { pos, r: 2 * big, life: 3, every: 0.35, damage: DMG.low, style: 'smoke', color: '#3cff6a', force: (z, b) => Vec2.mul(unit(Vec2.sub(b.getPosition(), z.pos)), 30) }) });
        },
      },
      {
        id: 'purple', name: 'Big Drink', color: '#b06bff', tags: ['Enlarge', 'Mobility', 'Burst'], cooldown: 3,
        requires: (user) => (user.statusData.drinks ?? 0) < 3,
        desc: 'Drink up and grow for 6 s: you\'re bigger, deal 60% more damage, and lunge forward. Three per round.',
        dmgs: ({ a }) => `none (60% more from you)`,
        fire(ctx) {
          ctx.user.statusData.drinks = (ctx.user.statusData.drinks ?? 0) + 1;
          ctx.user.startAct('drink', 0.5);
          watch(ctx, 0.4, () => !ctx.user.alive, () => { // drink first, then grow and go
            if (!ctx.user.alive) return;
            ctx.user.addStatus('giant', 6);
            ctx.user.setWeaponScale(1.4);
            watch(ctx, 6, () => false, () => ctx.user.setWeaponScale(1));
            dash({ ...ctx, dir: Vec2.clone(ctx.user.aim) }, 12, 0.4);
          });
        },
      },
    ],
  },

  scepter: {
    name: 'Scepter', category: 'ranged', wasSpecial: true, hit: P.scepter, select: 'timed', cycleTime: 3,
    attach: main([{ hx: 0.05, hy: 0.9, cy: 0.9, hit: null }, { hx: 0.22, hy: 0.22, cy: 1.95, hit: P.scepter }]),
    summary: 'A magic scepter: a blast, a barrier and a teleport. Its glow shows which is next.',
    abilities: [
      {
        id: 'red', name: 'Arcane Blast', color: '#ff3c3c', tags: ['Skill Shot', 'Burst', 'Knockback'], cooldown: 3,
        desc: 'Fire a red orb through walls. It explodes when it meets an enemy or their weapon.',
        dmgs: ({ a, s }) => `${s(DMG.high)} + ${a(DMG.low)} blast`,
        fire(ctx) { shoot(ctx, { speed: 13, r: 0.45, life: 2, damage: DMG.high, push: 80, terrain: 'pass', onWeapon: (p) => p.expire('weapon'), style: 'orb', color: '#ff3c3c', onExpire: (p, r, pos) => { if (r !== 'timeout') explode(ctx, pos, { r: 1.5, damage: DMG.low, push: 50, color: '#ff3c3c' }); } }); },
      },
      {
        id: 'green', name: 'Green Barrier', color: '#3cff6a', tags: ['Defense', 'Zoning', 'Mobility'], cooldown: 3,
        desc: 'Raise a green wall in front of you for 4 s. It stops shots and people. Aim down to make a bouncy step.',
        dmgs: ({ a }) => `none`,
        fire(ctx) {
          const pos = Vec2.add(ctx.user.center, Vec2.mul(ctx.dir, 2.8));
          barrier(ctx, { pos, angle: Math.atan2(ctx.dir.y, ctx.dir.x), w: 0.35, h: 2.2, life: 4, bounce: 0.5, style: 'energy', color: '#3cff6a' });
        },
      },
      {
        id: 'purple', name: 'Pink Blink', color: '#ff6bd8', tags: ['Mobility', 'Control', 'Poke'], cooldown: 3,
        desc: 'Fire a pink orb. You teleport to where it stops, and the burst knocks enemies there away.',
        dmgs: ({ a }) => `${a(DMG.low)} burst`,
        fire(ctx) {
          shoot(ctx, { speed: 14, drag: 2.5, r: 0.25, life: 0.9, damage: 0, push: 0, pierce: true, terrain: 'die', style: 'orb', color: '#ff6bd8',
            onExpire: (p, r, pos) => { teleport(ctx.user, pos); explode(ctx, pos, { r: 2, damage: DMG.low, push: 60, color: '#ff6bd8' }); } });
        },
      },
    ],
  },

  // v37 rework, part of the Garden set as well (abilities in garden.js)
  shovel: {
    name: 'Shovel', category: 'melee', set: 'garden', wasSpecial: true, hit: D.special, select: 'cycle',
    attach: main([{ hx: 0.05, hy: 0.75, cy: 0.75, hit: null }, { hx: 0.34, hy: 0.52, cy: 2.04, hit: hit(0.06, 8, 40, 40, 35) }]),
    summary: 'For digging, pogoing and tunnelling: heave dirt, bounce on heads, and burst out of the ground where nobody expects you.',
    passiveDesc: 'Buried Treasure: every fourth Dig hit turns something up: 10 health, a 12 HP gold shield, or your special ready at once.',
    onDealt: buriedTreasure,
    abilities: [
      {
        id: 'red', name: 'Dirt Heave', color: '#ff8a5a', tags: ['Damage', 'Spread'], cooldown: 3, dmg: '5 per clod, ×5',
        desc: 'Heave five clods of earth in a short fan. On the ground it leaves tilled soil at your feet that heals your side 1 HP every second.',
        fire: (ctx) => dirtHeave(ctx),
      },
      {
        id: 'purple', name: 'Shovel Drop', color: '#b06bff', tags: ['Mobility', 'Damage'], cooldown: 3, dmg: '10 per stomp',
        desc: 'Ride the shovel like a pogo stick for 3 s, bouncing off the ground, hazards and enemies. Hold jump to bounce higher, down to drop fast.',
        fire: (ctx) => shovelDrop(ctx),
      },
      {
        id: 'burrow', name: 'Burrow', color: '#c98a4a', tags: ['Mobility', 'Burst', 'Knockback'], cooldown: 4, dmg: '16',
        desc: 'Dive underground and tunnel the way you aim, safe from everything, then burst out under an enemy.',
        fire: (ctx) => burrow(ctx),
      },
    ],
  },

  snowflake: {
    name: 'Snowflake', category: 'ranged', wasSpecial: true, hit: P.snowflake,
    attach: main(held(0.35, 0.35, P.snowflake, 0.35)),
    summary: 'A giant snowflake that fires slowing shards and bursts of ice spikes.',
    abilities: [{
      id: 'spikes', name: 'Ice Spikes', color: '#8fe8ff', tags: ['Damage', 'Zoning'], cooldown: 3,
      desc: 'Fire 5 ice spikes at your aim, one after another. In the air the recoil pushes you back.',
        dmgs: ({ s }) => `${s(PP.icePick * 1.5)} per spike, ×5`,
      fire(ctx) {
        for (let i = 0; i < 5; i++) watch(ctx, 0.06 * i + 0.01, () => false, () => shoot({ ...ctx, tip: ctx.user.weaponTip }, { dir: rot(ctx.dir, (Math.random() - 0.5) * 0.3), speed: 18, w: 0.5, h: 0.12, life: 0.9, damage: PP.icePick * 1.5, push: 25, style: 'icespike', color: '#bff4ff' }));
        if (!ctx.grounded) ctx.user.addVelocity(Vec2.mul(ctx.dir, -7));
      },
    }],
  },

  soap: {
    name: 'Soap', category: 'ranged', wasSpecial: true, hit: D.special, select: 'random',
    attach: main(held(0.3, 0.18, hit(0.06, 6, 30, 30, 30), 0.2)),
    summary: 'Slippery soap and bubbles: trip people, float out of danger, or rush through untouched.',
    abilities: [
      {
        id: 'red', name: 'Bubble Throw', color: '#ff3c3c', tags: ['Zoning', 'Control'], cooldown: 3.5,
        desc: 'Throw the soap. Enemies who touch it slip over, and bubbles rise from it while it slides.',
        dmgs: ({ s }) => `${s(DMG.min)}`,
        fire(ctx) {
          throwWeapon(ctx, { speed: 11, gravity: 1, w: 0.6, h: 0.3, solid: true, bounce: 0.2, life: 3, hide: 3, damage: DMG.min, push: 5, pierce: true, onHit: (p, t) => t.addStatus('trip', 0.8),
            onUpdate: (p, dt) => { p.data = (p.data ?? 0.5) - dt; if (p.data <= 0 && p.age > 0.5) { p.data = 0.35; shoot({ ...ctx, tip: p.pos }, { dir: v2((Math.random() - 0.5) * 0.4, 1), speed: 1.5, r: 0.25, life: 3, damage: DMG.min, push: 5, style: 'bubble', color: '#ff8a8a', pierce: true, blockable: false }); } } });
        },
      },
      {
        id: 'green', name: 'Bubble Shield', color: '#3cff6a', tags: ['Defense', 'Invulnerability', 'Mobility'], cooldown: 3.5,
        desc: 'Float up in a bubble for 3 s. Nothing can hurt you in it. Touch an enemy and it goes to them: they float off and you drop.',
        dmgs: ({ a }) => `${a(DMG.low)} when passed on`,
        fire(ctx) {
          const { user } = ctx;
          user.addStatus('invuln', 3);
          user.addStatus('float', 3);
          watch(ctx, 3, () => { // the bubble rises, slowly
            if (!user.has('invuln')) return true;
            const up = 2.6 - user.massVelocityY();
            if (up > 0) user.addVelocity(v2(0, Math.min(0.8, up)));
            return false;
          });
          zone(ctx, { follow: () => user.center, r: 1.8, life: 3, once: true, style: 'bubblefill', color: '#bfffd0', projectiles: 'destroy',
            onTouch: (zz, t) => { user.clearStatus('invuln'); user.clearStatus('float'); zz.life = 0; t.addStatus('float', 2); ctx.engine.damage(t, DMG.low, { attacker: user, push: 10 }); zone({ ...ctx }, { follow: () => t.center, r: 1.8, life: 2, style: 'bubblefill', color: '#bfffd0' }); } });
        },
      },
      {
        id: 'purple', name: 'Bubble Rush', color: '#b06bff', tags: ['Mobility', 'Invulnerability', 'Damage'], cooldown: 3.5,
        desc: 'Rush forward through enemies, covered in foam. Nothing can hurt you for the 0.6 s it lasts. Walls stop you.',
        dmgs: ({ a }) => `${a(DMG.med)}`,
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
    summary: 'A coiled spring: punch with it, throw it, or leave it floating as a trampoline.',
    abilities: [
      {
        id: 'red', name: 'Spring Punch', color: '#ff3c3c', tags: ['Damage', 'Knockback', 'Defense'], cooldown: 3,
        desc: 'Shoot the spring out on its chain and back. It knocks enemies away and destroys shots.',
        dmgs: ({ s }) => `${s(DMG.med)}`,
        fire(ctx) {
          const p = shoot(ctx, { speed: 26, r: 0.3, life: 0.35, damage: DMG.med, push: 80, hitsProjectiles: true, style: 'spring', returnAfter: 0.2, returnSpeed: 26 });
          tether(ctx, { a: { body: ctx.user.mainWeaponBody }, b: { body: p.body }, len: 4, k: 0, life: 0.4, color: '#c8c8c8', until: () => !p.alive });
        },
      },
      {
        id: 'green', name: 'Bouncy Spring', color: '#3cff6a', tags: ['Damage', 'Knockback'], cooldown: 3,
        desc: 'Throw a spring that bounces around for 3.5 s and knocks back every enemy it hits.',
        dmgs: ({ s }) => `${s(DMG.low)} per hit`,
        fire(ctx) { shoot(ctx, { speed: 13, gravity: 0.9, r: 0.3, solid: true, bounce: 0.95, life: 3.5, damage: DMG.low, push: 70, pierce: true, hitEvery: 0.5, style: 'spring', spin: 6 }); },
      },
      {
        id: 'purple', name: 'Floating Spring', color: '#b06bff', tags: ['Summon', 'Zoning', 'Mobility'], cooldown: 3,
        desc: 'Leave a floating spring for 10 s, up to three. Whoever touches it is launched upward, you too.',
        dmgs: ({ a }) => `${a(DMG.min)} to enemies`,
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
    summary: 'A long trident that can be thrown, surfed on a whirlpool, or used to call a fish.',
    abilities: [
      {
        id: 'red', name: 'Trident Throw', color: '#ff3c3c', tags: ['Damage', 'Control', 'Skill Shot'], cooldown: 3.5,
        desc: 'Throw the trident through everyone in line. It carries them along and keeps hurting them while it touches them.',
        dmgs: ({ raw }) => `${raw(DMG.low)} every 0.15 s`,
        fire(ctx) { const dir = Vec2.clone(ctx.dir); throwWeapon(ctx, { speed: 22, w: 2.6, h: 0.2, life: 1, hide: 1, damage: DMG.low, push: 20, pierce: true, tick: true, hitEvery: 0.15, onHit: (p, t) => t.addVelocity(Vec2.mul(dir, 1.5)) }); },
      },
      {
        id: 'blue', name: 'Whirlpool Surf', color: '#3c8cff', tags: ['AoE', 'Control', 'Mobility'], cooldown: 3.5,
        desc: 'Ride a whirlpool toward your aim for 1 s, through the air if you like, dragging enemies with you.',
        dmgs: ({ a }) => `${a(DMG.low * 0.6)} every 0.2 s`,
        fire(ctx) {
          const { user } = ctx;
          dash(ctx, 12, 1, { gravity: false });
          zone(ctx, { follow: () => user.center, r: 2.4, life: 1, every: 0.2, damage: DMG.low * 0.6, style: 'whirlpool', color: '#3c8cff', force: (z, b) => Vec2.add(Vec2.mul(user.parts.torsoLower.body.getLinearVelocity(), 3), Vec2.mul(unit(Vec2.sub(z.pos, b.getPosition())), 20)) });
        },
      },
      {
        id: 'purple', name: 'Fish Missile', color: '#b06bff', tags: ['Homing', 'Damage', 'Summon'], cooldown: 3.5,
        desc: 'Call up a fish. It rises for 1 s, then chases the nearest enemy through walls for 3 s.',
        dmgs: ({ s }) => `${s(DMG.med)} per hit`,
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
    summary: 'An umbrella that sprays water, floats you through the air and opens into a shield.',
    abilities: [
      {
        id: 'red', name: 'Water Stream', color: '#3c8cff', tags: ['Damage', 'Mobility'], cooldown: 4,
        desc: 'Spray water at your aim for 4 s. Aim down and it pushes you up.',
        dmgs: ({ s }) => `${s(DMG.min)} per hit`,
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
        desc: 'Hang from the umbrella and float toward your aim for 3 s. The canopy destroys shots that hit it.',
        dmgs: ({ a }) => `none`,
        fire(ctx) {
          const { user } = ctx;
          user.addStatus('float', 3);
          zone(ctx, { follow: () => user.weaponTip, r: 1, life: 3, projectiles: 'destroy', style: 'none' });
          watch(ctx, 3, () => { user.addVelocity(Vec2.mul(user.aim.length() > 0.3 ? user.aim : v2(0, 1), 0.35)); return false; });
        },
      },
      {
        id: 'pink', name: 'Umbrella Layer', color: '#ff6bd8', tags: ['Defense', 'Damage'], cooldown: 4,
        desc: 'Open the umbrella wide and spin it round you for 2.5 s. It destroys shots and hurts enemies who come near.',
        dmgs: ({ a }) => `${a(DMG.low)} every 0.3 s`,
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
    summary: 'A wrench for hitting people, and for building floating turrets that shoot at them.',
    abilities: [{
      id: 'turret', name: 'Turret', color: '#ffb02e', tags: ['Summon', 'Zoning'], cooldown: 3,
      desc: 'Build a floating turret that drifts after the nearest enemy and shoots every 1.5 s. It breaks after 4 hits. Two at a time.',
        dmgs: ({ s }) => `${s(DMG.med)} per bullet`,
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

// Portal sizes [TUNED]: the oval is half again a fighter's height (1.5× since v40); `enter` is how close a fighter's centre
// must come to be sent through, `field` the push / pull radius of a lone portal.
const PORTAL = { r: 2.4, enter: 3, field: 4.5 };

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
            if ((t === user && !user.arcade) || !t.alive) continue;
            const sd = t.statusData;
            const near = Vec2.distance(t.center, zz.pos) <= PORTAL.enter;
            // Someone who just came out of this portal must step out of it before it takes them back.
            if (sd.portalExit === zz) { if (!near) sd.portalExit = null; continue; }
            if (!near) continue;
            if (t === user) { // v40: your own portals carry you as well, speed and all
              t.teleportBy(Vec2.sub(Vec2.add(other.pos, v2(0, 0.2)), t.center));
              sd.portalExit = other;
              engine.sound('gust', other.pos);
              continue;
            }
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
