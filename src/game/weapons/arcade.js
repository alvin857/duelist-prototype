import { Vec2 } from 'planck';
import { DMG, bullet, dash, explode, rot, shoot, tether, unit, v2 } from '../fx.js';
import { buildSnowman } from './ranged.js';

// Arcade kits [TUNED]: the 67 original weapons reworked for responsive online play. Nothing here
// adds weapons; each kit gives an existing weapon two buttons:
//   primary   a quick attack on a short cooldown (left click / J / joystick release); hold to repeat
//   specials  the weapon's own wiki abilities on the special button (right click / E / K / ★),
//             fired in a fixed rotation (the next one is shown) instead of at random
// The classic control mode keeps the original one-button behaviour from melee/ranged/special.js.
// Kit fields: primary, specials (ability ids or objects; { id, cd } overrides a cooldown), cd
// (special cooldown), choose(ctx) (pick a special by situation), swingMul (aim turn speed),
// kbTaken (knockback taken), reflects (blade sends projectiles back), botRange / botLob / botRecover.

const WINDUP_SPEED = 34;
const G = 9.81 * 1.5; // projectile gravity (BODY_GRAVITY_SCALE), for bot lob aiming

// ---- Primary builders ---------------------------------------------------------------------------

// Slash: wind the weapon back past the aim, then sweep through it. Consecutive slashes alternate
// direction (overhead, then uppercut) like a combo.
function slash({ name = 'Slash', cooldown = 0.4, lunge = 5, speed = 22, sweep = 3.5, desc } = {}) {
  return {
    name, cooldown, melee: true,
    desc: desc ?? 'A fast swing through your aim with a short lunge; consecutive slashes alternate overhead and uppercut.',
    fire(ctx) {
      const { user } = ctx;
      const flip = (user.statusData.slashFlip = !user.statusData.slashFlip);
      user.spinDir = (ctx.dir.x >= 0 ? 1 : -1) * (flip ? 1 : -1);
      const windup = 1.7 / WINDUP_SPEED;
      const dur = windup + sweep / speed;
      user.addStatus('swing', dur, { speed, windup, windupSpeed: WINDUP_SPEED, dur });
      user.addVelocity(Vec2.mul(ctx.dir, lunge));
    },
  };
}
const LIGHT = { cooldown: 0.34, lunge: 4, speed: 27 };
const HEAVY = { cooldown: 0.75, lunge: 3, speed: 15, sweep: 3.8 };

// Poke: a short piercing hitbox that reaches past the tip (spears, lances, rapier, trident).
function poke({ name = 'Thrust', cooldown = 0.5, reach = 1.4, damage = 0.06, push = 45, lunge = 3, color = '#9fd0ff', desc } = {}) {
  return {
    name, cooldown, melee: true, poke: true,
    desc: desc ?? 'A quick piercing thrust that reaches past the tip.',
    fire(ctx) {
      ctx.user.addVelocity(Vec2.mul(ctx.dir, lunge));
      shoot({ ...ctx, tip: ctx.user.weaponTip }, { speed: 18, w: reach, h: 0.25, life: 0.1, damage, push, pierce: true, blockable: false, reflectable: false, style: 'thrust', color });
    },
  };
}

// Jab: alternating punches for weapons worn on both hands.
function jab({ name = 'Jab', cooldown = 0.2, power = 2.6, desc } = {}) {
  return {
    name, cooldown, melee: true,
    desc: desc ?? 'Rapid alternating punches toward your aim.',
    fire(ctx) {
      const { user } = ctx;
      user.statusData.jabSide = !user.statusData.jabSide;
      const hand = user.parts[user.statusData.jabSide ? 'handL' : 'handR'].body;
      hand.applyLinearImpulse(Vec2.mul(ctx.dir, power), hand.getWorldCenter(), true);
      user.addStatus('strike', 0.15);
      user.addVelocity(Vec2.mul(ctx.dir, 1.5));
    },
  };
}

// Kick: snap both feet toward the aim (Boots, Light Wheels).
function kick({ name = 'Kick', cooldown = 0.45, desc } = {}) {
  return {
    name, cooldown, melee: true,
    desc: desc ?? 'Snap your feet toward your aim.',
    fire(ctx) {
      const { user } = ctx;
      for (const s of ['shinL', 'shinR']) {
        const b = user.parts[s].body;
        b.applyLinearImpulse(Vec2.mul(ctx.dir, 4.5), b.getWorldCenter(), true);
      }
      user.addStatus('strike', 0.25);
      user.addVelocity(Vec2.add(Vec2.mul(ctx.dir, 2), v2(0, 2)));
    },
  };
}

// Lunge: a short burst forward with the weapon leading (dagger stab, gauntlet punch, saw ram).
function lunge({ name = 'Lunge', cooldown = 0.45, speed = 9, desc } = {}) {
  return {
    name, cooldown, melee: true,
    desc: desc ?? 'Burst forward with the weapon leading.',
    fire(ctx) { ctx.user.addVelocity(Vec2.mul(ctx.dir, speed)); ctx.user.addStatus('strike', 0.25); },
  };
}

// A projectile primary.
function shot(name, cooldown, o, desc) {
  return { name, cooldown, desc, fire: (ctx) => { shoot(ctx, o); } };
}

// The weapon's own normal attack (melee/ranged/special.js `primary`) at a new cooldown.
const own = (cooldown, extra = {}) => (def) => ({ ...def.primary, cooldown, ...extra });
// One of the weapon's abilities used as its normal attack.
const ab = (id, cooldown, extra = {}) => (def) => {
  const a = def.abilities.find((x) => x.id === id);
  return { name: a.name, desc: a.desc, fire: a.fire, requires: a.requires, ...extra, cooldown };
};

// ---- Kits ---------------------------------------------------------------------------------------

const KITS = {
  // Melee
  axe: { primary: slash({ ...HEAVY, cooldown: 0.6, speed: 18 }), specials: ['crash'], cd: 4.5, swingMul: 0.8, botRecover: { use: 'special' } },
  boots: { primary: kick(), specials: ['boost'], cd: 4, botRange: 1.6, botRecover: { use: 'special' } },
  boxingGloves: { primary: jab(), specials: ['barrage', 'rocket'], cd: 4, swingMul: 1.3, botRange: 1.5 },
  circularSaw: { primary: lunge({ name: 'Saw Ram', cooldown: 0.5, speed: 8, desc: 'Ram forward with the spinning blade.' }), specials: ['sticky'], cd: 4 },
  dagger: {
    primary: lunge({ name: 'Stab', cooldown: 0.4, speed: 10, desc: 'A quick stabbing lunge.' }),
    specials: [{ id: 'thrust2', cd: 3 }], botRange: 1.6, botRecover: { use: 'special' },
  },
  dualSaber: {
    primary: (def) => ({
      ...slash(LIGHT), name: 'Form Swap Slash',
      desc: 'Swap between Dual Wield and Saberstaff, slashing as you change.',
      fire(ctx) {
        const { user } = ctx;
        const form = user.statusData.form === 'staff' ? 'dual' : 'staff';
        user.statusData.form = form;
        user.attachWeapon(def.forms[form]);
        slash(LIGHT).fire(ctx);
      },
    }),
    specials: ['push', 'discharge'], cd: 5, reflects: true,
  },
  flail: { primary: slash({ ...HEAVY, cooldown: 0.6, speed: 16, sweep: 4.2 }), specials: ['lock'], cd: 3.5, swingMul: 0.75 },
  hammer: { primary: slash({ ...HEAVY, name: 'Crusher' }), specials: ['gyra'], cd: 4.5, swingMul: 0.65, kbTaken: 0.8 },
  iceCream: { primary: slash(), specials: ['mountain'], cd: 3.5 },
  ironHand: {
    primary: shot('Repulsor', 0.45, { speed: 26, r: 0.15, life: 0.6, damage: 0.045, push: 35, style: 'orb', color: '#9ff3ff' }, 'A quick repulsor blast.'),
    specials: ['flame', 'bullet', 'burner'], cd: 3.5, botRange: 5,
  },
  katana: { primary: slash({ ...LIGHT, name: 'Iaido', cooldown: 0.3, speed: 30, lunge: 6 }), specials: ['dragon', 'dash'], cd: 3.5, botRecover: { use: 'special' } },
  lance: { primary: poke({ reach: 1.6, damage: 0.065, push: 50 }), specials: ['orb', 'circle'], cd: 4.5, swingMul: 0.8, botRange: 3.4 },
  laserSword: { primary: slash({ ...LIGHT, name: 'Saber Slash' }), specials: ['lightning', 'push', 'throw'], cd: 5, reflects: true },
  lollipop: { primary: slash(), specials: ['sticky'], cd: 4 },
  nunchucks: { primary: slash({ ...LIGHT, sweep: 4.5 }), specials: ['red', 'green'], cd: 4.5 },
  pickaxe: { primary: slash(), specials: ['stone', 'piston', 'tnt'], cd: 3 },
  rapier: { primary: poke({ name: 'Lunge', cooldown: 0.35, reach: 1, damage: 0.055, push: 35, lunge: 5 }), specials: ['red', 'green', 'purple'], cd: 3.5, botRange: 2.8, botRecover: { use: 'special' } },
  scythe: { primary: slash({ name: 'Reap', cooldown: 0.6, lunge: 3, speed: 18, sweep: 4.4 }), specials: ['soul'], cd: 5, swingMul: 0.85, botRange: 2.8 },
  shield: {
    primary: { name: 'Shield Bash', cooldown: 0.9, melee: true, desc: 'Charge behind the shield; a hit stuns for 0.6 s.', fire(ctx) { dash(ctx, 12, 0.22); ctx.user.addStatus('bash', 0.3); } },
    specials: ['green', 'pink', 'red'], cd: 3.5, kbTaken: 0.85, botRange: 1.6,
  },
  spear: { primary: poke({ reach: 1.4, damage: 0.07, push: 55 }), specials: ['throw', 'tp'], cd: 4, swingMul: 0.85, botRange: 3.4, botRecover: { use: 'special' } },
  staff: { primary: slash({ name: 'Staff Sweep', cooldown: 0.45, speed: 20, sweep: 4.2 }), specials: ['expand'], cd: 3.5 },
  sword: { primary: slash(), specials: ['rocket'], cd: 3.5, botRecover: { use: 'special' } },
  yoyo: { primary: own(0.6, { needsWeapon: true, desc: 'Throw the yoyo; it snaps back after a hit.' }), specials: ['blue', 'red'], cd: 4, botRange: 4 },

  // Ranged
  armCannon: { primary: own(0.4, { desc: 'A plain cannon bullet.' }), specials: ['red', 'green', 'yellow'], cd: 4.5 },
  bazooka: {
    primary: shot('Rocket', 1.1, {
      speed: 16, r: 0.22, life: 2.5, damage: 0.03, push: 10, style: 'rocket', terrain: 'die', trail: 8, color: '#ff8a3c',
      blast: { r: 2.4, damage: 0.08, push: 110, color: '#ff8a3c', hitsOwner: true, selfPush: 95 },
    }, 'A rocket that explodes on contact. The blast pushes you too without hurting you, so shoot the floor to rocket-jump.'),
    specials: ['banana'], cd: 3.5, botRange: 8,
  },
  blades: { primary: own(0.6, { desc: 'Throw a chakram that curves back to you.' }), specials: ['link'], cd: 5, botRange: 6 },
  bomb: {
    primary: shot('Bomb Throw', 1.1, {
      speed: 12, gravity: 0.7, r: 0.32, life: 3, solid: true, bounce: 0.3, damage: DMG.min, push: 5, style: 'bomb', color: '#30343e',
      blast: { r: 2.8, damage: DMG.med, push: 120, color: '#ffb02e', hitsOwner: true, selfPush: 50 }, onHit: (p) => p.expire('hit'),
    }, 'A bomb with the biggest knockback radius in the game. Explodes on contact or after 3 s.'),
    specials: [{
      id: 'mega', name: 'Mega Bomb', color: '#3cc8ff', tags: ['Burst', 'Knockback', 'AoE'],
      desc: 'Throw the glowing blue Mega Bomb: a huge blast radius and extremely high damage. It does not detonate on contact.',
      fire: (ctx) => shoot(ctx, { speed: 11, gravity: 0.7, r: 0.5, life: 3, solid: true, bounce: 0.3, damage: DMG.min, push: 5, style: 'megabomb', color: '#3cc8ff', blast: { r: 3.6, damage: 0.165, push: 160, color: '#3cc8ff', hitsOwner: true, selfPush: 60 } }),
    }], cd: 6, botRange: 6, botLob: { speed: 12, g: G * 0.7 },
  },
  boomerang: { primary: own(0.5, { needsWeapon: true, desc: 'A returning boomerang; head hits deal extra damage, leg hits pop the target up.' }), specials: [{ id: 'shock', cd: 4, requires: null }], botRange: 6 },
  bow: { primary: own(0.55, { desc: 'A gravity-arced arrow with good damage and knockback.' }), specials: ['rain'], cd: 4, botRange: 8, botLob: { speed: 22, g: G * 0.35 } },
  cards: {
    primary: shot('Card Throw', 0.35, { speed: 16, gravity: 0.35, w: 0.3, h: 0.2, life: 2, damage: 0.04, push: 15, style: 'card', color: '#ffffff' }, 'Flick a playing card.'),
    specials: ['red', 'pink', 'green'], cd: 3, botRange: 7,
  },
  crossbow: { primary: own(0.8, { desc: 'A heavy bolt.' }), specials: ['red', 'purple'], cd: 4, botRange: 8, botLob: { speed: 24, g: G * 0.35 } },
  fan: {
    primary: {
      name: 'Gust', cooldown: 0.6, desc: 'A short cone of wind that shoves enemies away.',
      fire(ctx) {
        const dir = Vec2.clone(ctx.dir);
        zoneCone(ctx, dir, 4, 0.5, { damage: 0.02, push: 55, color: '#e8f4ff' });
      },
    },
    specials: ['red', 'blue'], cd: 4, botRange: 3.5,
  },
  flashlight: {
    primary: {
      name: 'Beam', cooldown: 0.5, desc: 'A short burst of hot light.',
      fire(ctx) { shoot(ctx, { speed: 40, w: 1.2, h: 0.12, life: 0.2, damage: 0.04, push: 20, pierce: true, style: 'thrust', color: '#fff7a0' }); },
    },
    specials: ['flash', 'laser'], cd: 4, botRange: 5,
  },
  football: {
    primary: {
      name: 'Football Kick', cooldown: 1, desc: 'Kick the ball instantly; it charges on its own and a fuller charge kicks harder.',
      fire(ctx) {
        const charge = ctx.user.statusData.kickCharge ?? 0;
        ctx.user.statusData.kickCharge = 0;
        shoot({ ...ctx, tip: ctx.user.endPoint('shinL') }, {
          speed: 9 + charge * 3, r: 0.32, gravity: 0.8, solid: true, bounce: 0.7, life: 4, damage: DMG.low + charge * 0.015, push: 35 + charge * 12, style: 'football', spin: 6, pierce: true,
        });
      },
    },
    specials: ['net'], cd: 4, botRange: 6,
  },
  gun: {
    primary: {
      name: 'Shot', cooldown: 0.22, desc: 'Hold to fire. Six shots per magazine, 1.2 s reload.',
      fire(ctx) {
        const s = ctx.user.statusData;
        bullet(ctx, { speed: 32, damage: 0.04, push: 25, dir: rot(ctx.dir, (Math.random() - 0.5) * 0.06) });
        s.mag = (s.mag ?? 6) - 1;
        if (s.mag <= 0) { s.mag = 6; return { cooldown: 1.2 }; }
        return null;
      },
    },
    specials: ['shotgun'], cd: 4, botRange: 7,
  },
  kunai: {
    primary: own(0.7, { desc: 'Throw 1, then 2, then 3 kunai; some carry burning paper that explodes.' }),
    specials: [{
      id: 'fan', name: 'Kunai Fan', color: '#ff3c3c', tags: ['Burst', 'Spread'],
      desc: 'Throw five burning kunai in a fan; each explodes where it sticks.',
      fire(ctx) {
        for (const a of [-0.4, -0.2, 0, 0.2, 0.4]) {
          shoot({ ...ctx, tip: ctx.user.weaponTip }, {
            dir: rot(ctx.dir, a), speed: 20, gravity: 0.25, w: 0.5, h: 0.1, life: 1.3, damage: DMG.med, push: 25, stick: true, terrain: 'stick', style: 'kunai', color: '#ff3c3c',
            blast: { r: 1.3, damage: DMG.low, push: 50, color: '#ff8a3c' },
          });
        }
      },
    }], cd: 5, botRange: 7,
  },
  laptop: {
    primary: shot('Data Bolt', 0.45, { speed: 22, r: 0.14, life: 0.8, damage: 0.04, push: 20, style: 'orb', color: '#7fe8ff' }, 'A quick bolt from the screen.'),
    specials: ['red', 'green', 'purple'], cd: 4, botRange: 6,
  },
  plasmaGuns: { primary: own(0.25, { desc: 'Short-range plasma that passes through walls and knocks back hard.' }), specials: ['red', 'green'], cd: 4, botRange: 4.5 },
  shell: {
    primary: shot('Shell Toss', 0.6, { speed: 15, r: 0.25, life: 1.2, damage: 0.05, push: 35, style: 'shell', color: '#3cff6a' }, 'Flick a small shell straight ahead.'),
    specials: ['green', 'red', 'blue'], cd: 3, botRange: 6,
  },
  shuriken: {
    primary: {
      name: 'Shuriken Throw', cooldown: 0.55, desc: 'Shurikens pass through objects and stick in enemies, ticking damage for a moment. Three throws light up Fireball Ninja.',
      fire(ctx) {
        ctx.user.statusData.shurikens = (ctx.user.statusData.shurikens ?? 0) + 1;
        shoot(ctx, { speed: 20, r: 0.2, life: 1.6, spin: 25, damage: 0.045, push: 25, stick: true, tick: true, hitEvery: 0.6, terrain: 'pass', blockable: false, style: 'shuriken' });
      },
    },
    specials: [{ id: 'fireball', cd: 5 }], botRange: 7,
  },
  slingshot: {
    primary: shot('Pebble', 0.45, { speed: 18, gravity: 0.5, r: 0.12, life: 2, damage: 0.045, push: 25, style: 'pebble' }, 'A quick pebble.'),
    specials: ['red', 'green', 'purple'], cd: 3.5, botRange: 7, botLob: { speed: 18, g: G * 0.5 },
  },
  sniper: {
    primary: own(2, { desc: 'A ricocheting, very fast bullet with the highest per-shot damage. Headshots refund the reload.' }),
    specials: [{
      id: 'recoil', name: 'Recoil Blast', color: '#ffe23c', tags: ['Mobility', 'Knockback'],
      desc: 'A concussive blast from the barrel that shoves enemies in front of you and launches you the other way.',
      fire(ctx) {
        explode(ctx, Vec2.add(ctx.user.weaponTip, Vec2.mul(ctx.dir, 1)), { r: 2.2, damage: 0.04, push: 120, color: '#ffe23c' });
        ctx.user.addVelocity(Vec2.mul(ctx.dir, -20));
      },
    }], cd: 5, laserSight: true, botRange: 11, botRecover: { use: 'special', away: true },
  },
  snowball: {
    primary: own(1.2, { desc: 'Snowballs roll and grow; two of yours touching build a snowman.' }),
    specials: [{
      id: 'snowman', name: 'Snowman', color: '#bfe9ff', tags: ['Summon', 'Zoning'],
      desc: 'Roll up a snowman right in front of you. It hops around and hits nearby enemies (one at a time).',
      requires: (user) => !user.statusData.snowman?.alive,
      fire(ctx) { buildSnowman(ctx, Vec2.add(ctx.user.weaponTip, Vec2.mul(ctx.dir, 1)), 1.8); },
    }], cd: 6, botRange: 6, botLob: { speed: 12, g: G },
  },
  thunderbolt: {
    primary: shot('Spark', 0.5, { speed: 30, r: 0.15, life: 0.6, damage: 0.045, push: 15, style: 'lightning', color: '#ffe23c', onHit: (p, t) => t.addStatus('stun', 0.15) }, 'A fast bolt that briefly stuns.'),
    specials: ['yellow', 'blue'], cd: 4.5, botRange: 7,
  },

  // Special
  anchor: { primary: slash({ ...HEAVY, cooldown: 0.65, speed: 16 }), specials: ['red', 'green', 'purple'], cd: 4, swingMul: 0.75 },
  atom: {
    primary: shot('Electron', 0.45, { speed: 20, r: 0.16, life: 0.8, damage: 0.04, push: 20, style: 'orb', color: '#ff6bd8' }, 'Fire a small electron.'),
    specials: ['green', 'red', 'pink'], cd: 4, botRange: 6,
  },
  battleAxe: { primary: slash({ ...HEAVY, cooldown: 0.65, speed: 16 }), specials: ['green', 'red', 'pink'], cd: 3.5, swingMul: 0.75 },
  basketball: {
    primary: ab('red', 1.2, { needsWeapon: true }),
    specials: [{ id: 'green', cd: 3.5 }, { id: 'purple', cd: 3.5 }],
    choose: (ctx) => (!ctx.grounded ? 1 : 0), // airborne: Slam Dunk, grounded: Dribble Quake
    botRange: 4,
  },
  grapple: {
    primary: ab('gropple', 0.6),
    specials: [{
      id: 'yank', name: 'Yank Slam', color: '#ff9a2a', tags: ['Control', 'Stun'],
      desc: 'A heavy hook: anyone it catches is dragged in, slammed for big damage and stunned.',
      fire: (ctx) => yank(ctx),
    }], cd: 5, botRange: 5, botRecover: { use: 'primary' },
  },
  gauntlet: { primary: lunge({ name: 'Gauntlet Punch', cooldown: 0.4, speed: 8, desc: 'A lunging punch.' }), specials: ['red', 'orange', 'green', 'purple', 'blue'], cd: 4, botRange: 1.8 },
  guitar: { primary: slash({ name: 'Riff Swing' }), specials: ['red', 'green', 'pink'], cd: 4 },
  harp: {
    primary: shot('Note', 0.45, { speed: 18, r: 0.18, life: 1, damage: 0.04, push: 20, style: 'note', color: '#ffd23c' }, 'Pluck a single note.'),
    specials: ['red', 'green', 'purple'], cd: 3.5, botRange: 6,
  },
  hoverboard: {
    primary: slash({ name: 'Board Swing' }),
    specials: [{
      id: 'ride', name: 'Flight', color: '#3cd8ff', tags: ['Mobility', 'Damage'],
      desc: 'Hop on the board and fly (the charge bar drains). Press again while flying to throw the board.',
      requires: (user) => user.has('hover') || (user.statusData.bar ?? 1) > 0.3,
      fire(ctx) {
        const { user } = ctx;
        const def = user.weapon;
        if (user.has('hover')) { def.abilities.find((a) => a.id === 'throw').fire(ctx); return { cooldown: 3.5 }; }
        def.abilities.find((a) => a.id === 'flight').fire(ctx);
        return { cooldown: 0.6 };
      },
    }], cd: 1,
  },
  lantern: {
    primary: shot('Wisp', 0.6, { speed: 12, r: 0.22, life: 1, damage: 0.045, push: 20, style: 'flame', color: '#ff9a2a', pierce: true }, 'A slow flickering wisp that passes through enemies.'),
    specials: ['purple', 'green', 'red'], cd: 5, botRange: 6,
  },
  lightWheels: {
    primary: kick({ name: 'Wheel Kick' }),
    specials: [{ id: 'car', cd: 0.8 }], botRange: 1.6,
  },
  magnet: { primary: slash(), specials: ['purple', 'green', 'red'], cd: 4 },
  paintBrush: { primary: slash({ name: 'Brush Stroke' }), specials: ['paint'], cd: 3 },
  portalGun: {
    primary: ab('green', 1),
    specials: [{ id: 'blue', cd: 1 }], botRange: 5,
  },
  potion: { primary: ab('green', 1.5), specials: ['purple'], cd: 4, botRange: 5, botLob: { speed: 12, g: G * 0.8 } },
  scepter: {
    primary: shot('Arcane Bolt', 0.5, { speed: 18, r: 0.18, life: 0.9, damage: 0.045, push: 25, style: 'orb', color: '#ff6bd8' }, 'A quick arcane bolt.'),
    specials: ['red', 'green', 'purple'], cd: 3, botRange: 6,
  },
  shovel: { primary: slash({ name: 'Dig' }), specials: ['red', 'purple'], cd: 3 },
  snowflake: {
    primary: shot('Ice Shard', 0.35, { speed: 22, w: 0.5, h: 0.12, life: 0.9, damage: 0.04, push: 20, style: 'icespike', color: '#bff4ff', onHit: (p, t) => t.addStatus('slow', 0.8) }, 'A shard of ice that briefly slows.'),
    specials: ['spikes'], cd: 3, botRange: 6,
  },
  soap: {
    primary: shot('Bubble', 0.5, { speed: 9, r: 0.3, life: 1.5, damage: 0.03, push: 30, style: 'bubble', color: '#bfe9ff' }, 'A slow, pushy bubble.'),
    specials: ['red', 'green', 'purple'], cd: 4, botRange: 4,
  },
  spring: { primary: ab('red', 0.7), specials: ['green', 'purple'], cd: 3, botRange: 3.5 },
  trident: { primary: poke({ reach: 1.5, damage: 0.065, push: 45, color: '#7fc8ff' }), specials: ['red', 'blue', 'purple'], cd: 3.5, swingMul: 0.85, botRange: 3.2 },
  umbrella: { primary: slash({ name: 'Canopy Swing' }), specials: ['red', 'green', 'pink'], cd: 4 },
  wrench: { primary: slash({ name: 'Wrench Swing' }), specials: ['turret'], cd: 3 },
};

function zoneCone(ctx, dir, range, angle, { damage, push, color }) {
  const { user, engine } = ctx;
  for (const t of engine.foesOf(user)) {
    const d = Vec2.sub(t.center, user.center);
    if (d.length() > range) continue;
    const a = Math.acos(Math.max(-1, Math.min(1, Vec2.dot(unit(d), dir))));
    if (a <= angle) engine.damage(t, damage, { attacker: user, dir, push });
  }
  engine.slash(user.weaponTip, Vec2.add(user.weaponTip, Vec2.mul(dir, range * 0.8)), color);
}

// Grapple special: a heavy hook that drags a caught enemy in and slams them.
function yank(ctx) {
  const { user, engine } = ctx;
  user.addStatus('hidden', 1.2);
  shoot(ctx, {
    speed: 24, gravity: 0.4, r: 0.2, life: 0.8, damage: 0.03, push: 5, style: 'hook', reflectable: false,
    onHit: (p, t) => {
      p.expire('caught');
      tether(ctx, {
        a: { body: user.parts.head.body }, b: { body: t.parts.torsoLower.body }, len: Vec2.distance(user.center, t.center), reel: 30, minLen: 1.2, k: 200, pullA: 0.15, life: 0.7, color: '#ff9a2a',
        onEnd: () => {
          if (!t.alive) return;
          engine.damage(t, 0.12, { attacker: user, dir: v2(0, -1), push: 60 });
          t.addStatus('stun', 0.8);
          engine.blast(t.center, 1.2, '#ff9a2a');
        },
      });
    },
    onExpire: () => user.clearStatus('hidden'),
  });
}
// Attach a resolved kit (def.kit) to every weapon.
export function applyArcadeKits(weapons) {
  for (const [key, def] of Object.entries(weapons)) {
    const k = KITS[key];
    if (!k) throw new Error(`No arcade kit for ${key}`);
    const primary = typeof k.primary === 'function' ? k.primary(def) : k.primary;
    const specials = k.specials.map((s) => {
      const spec = typeof s === 'string' ? { id: s } : s;
      const base = def.abilities.find((a) => a.id === spec.id);
      const out = { ...(base ?? {}), ...spec };
      if ('requires' in spec && spec.requires === null) delete out.requires;
      out.cooldown = spec.cd ?? k.cd ?? base?.cooldown ?? 4;
      if (!out.fire) throw new Error(`Kit special ${key}.${spec.id} has no fire()`);
      return out;
    });
    def.kit = {
      ...k, primary, specials,
      botRange: k.botRange ?? (primary.poke ? 3.2 : primary.melee ? 2.4 : 6),
    };
  }
}
