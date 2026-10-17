import { Vec2 } from 'planck';
import { DMG, barrier, bullet, dash, explode, rot, shoot, summon, tether, throwWeapon, unit, v2, watch, zone } from '../fx.js';
import { PP } from './shapes.js';
import { arrow } from './ranged.js';

// Arcade kits [TUNED]: the 67 original weapons reworked for responsive online play. Nothing here
// adds weapons; each kit gives an existing weapon two buttons:
//   primary   a quick attack on a short cooldown (left click / J / joystick release); hold to repeat
//   specials  the weapon's own wiki abilities on the special button (right click / E / K / ★).
//             The next one is rolled at random each time (and shown on the HUD), except for
//             weapons the original fires in order (Portal Gun, Shovel, Dagger: select 'cycle')
//             or chooses by situation (Basketball: choose(ctx)); kit `order` overrides.
// The classic control mode keeps the original one-button behaviour from melee/ranged/special.js.
// Kit fields: primary, specials (ability ids or objects; { id, cd } overrides a cooldown), cd
// (special cooldown), choose(ctx) (pick a special by situation), swingMul (aim turn speed),
// kbTaken (knockback taken), meleeMul (melee damage), projMul (projectile damage), reflects (blade sends projectiles back; true or a function of the user),
// botRange / botLob / botRecover, tint(user) (colour for the held art, e.g. the equipped shell),
// parry { cooldown, cone } (Lance: hits from where the weapon points are parried, see engine.js).
// Primary `anim` picks the menu hover animation: slash, thrust, shoot, throw (the weapon itself is
// the projectile) or return (thrown and comes back).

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
    name, cooldown, melee: true, anim: 'thrust',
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
    name, cooldown, melee: true, anim: 'thrust',
    desc: desc ?? 'Snap your feet toward your aim.',
    fire(ctx) {
      const { user } = ctx;
      for (const s of ['shinL', 'shinR']) {
        const b = user.parts[s].body;
        b.applyLinearImpulse(Vec2.mul(ctx.dir, 5.5), b.getWorldCenter(), true);
      }
      user.addStatus('strike', 0.3);
      user.addVelocity(Vec2.add(Vec2.mul(ctx.dir, 4), v2(0, 2)));
    },
  };
}

// Lunge: a short burst forward with the weapon leading (dagger stab, gauntlet punch, saw ram).
function lunge({ name = 'Lunge', cooldown = 0.45, speed = 9, desc } = {}) {
  return {
    name, cooldown, melee: true, anim: 'thrust',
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
  axe: { primary: slash({ ...HEAVY, cooldown: 0.42, speed: 22 }), specials: ['crash'], cd: 3, swingMul: 1, meleeMul: 1.5, botRecover: { use: 'special' } },
  boots: {
    primary: {
      ...kick(), name: 'Flying Kick', cooldown: 0.5, desc: 'Dash a short way toward your aim, feet first.',
      fire(ctx) { kick().fire(ctx); dash(ctx, 11, 0.25); },
    },
    specials: ['boost'], cd: 3, meleeMul: 1.5, botRange: 2.4, botRecover: { use: 'special' },
  },
  boxingGloves: { primary: jab(), specials: ['barrage', 'rocket'], cd: 2.8, swingMul: 1.3, meleeMul: 1.35, botRange: 1.5 },
  circularSaw: {
    primary: slash({ name: 'Saw Swing', cooldown: 0.3, speed: 26, desc: 'Swing the buzzing blade; it shreds on contact even when barely moving.' }),
    specials: [{
      id: 'toss', name: 'Sawblade Toss', color: '#ff6a3c', tags: ['Damage', 'Zoning'],
      desc: 'Throw the spinning saw. It rolls along floors, grinding anyone it touches, then returns.',
      fire(ctx) {
        throwWeapon(ctx, { speed: 22, gravity: 0.6, r: 0.5, spin: 30, solid: true, bounce: 0.2, life: 2.2, hide: 2.2, returnAfter: 1.1, returnSpeed: 26, damage: 0.07, push: 40, pierce: true, tick: true, hitEvery: 0.15 });
      },
    }, {
      // Replaces Sticky Wheel (a wall-driving gimmick) in arcade play.
      id: 'grind', name: 'Grind Rush', color: '#ffb02e', tags: ['Burst', 'Mobility'],
      desc: 'Rocket forward saw-first, shredding through anyone in the way and stunning them.',
      fire: (ctx) => { dash(ctx, 21, 0.45); ctx.user.addStatus('bash', 0.45); },
    }], cd: 2.2, grind: true, meleeMul: 2.3, botRecover: { use: 'special' },
  },
  dagger: {
    primary: lunge({ name: 'Stab', cooldown: 0.35, speed: 10, desc: 'A quick stabbing lunge.' }),
    specials: [{
      id: 'thrust2', cd: 2,
      desc: 'The dark-blue upgraded Thrust: a longer, more agile dash dealing high damage. Every second one readies Energy Ball.',
      fire(ctx) { dash(ctx, 19, 0.5); ctx.user.statusData.thrusts = (ctx.user.statusData.thrusts ?? 0) + 1; },
    }, {
      id: 'energy', name: 'Energy Ball', color: '#8c5cff', tags: ['Mobility', 'Damage', 'Stun'], cd: 2,
      desc: 'Guaranteed after two Thrusts: become a ball of crackling energy for 3 s. Steer it anywhere (it floats and passes through fighters); anyone it touches is zapped many times a second.',
      fire: (ctx) => energyBall(ctx),
    }],
    // Two Thrusts, then Energy Ball, then back to Thrust.
    nextSpecial: (user) => ((user.statusData.thrusts ?? 0) >= 2 ? 1 : 0),
    meleeMul: 1.6, botRange: 1.6, botRecover: { use: 'special' },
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
    specials: ['push', 'discharge'], cd: 3.2, reflects: true, meleeMul: 1.75,
  },
  flail: { primary: slash({ ...HEAVY, cooldown: 0.45, speed: 21, sweep: 4.2 }), specials: ['lock'], cd: 2.6, swingMul: 1, meleeMul: 2.3 },
  hammer: { primary: slash({ ...HEAVY, name: 'Crusher', cooldown: 0.5, speed: 21 }), specials: [{ id: 'gyra', fire(ctx) { ctx.user.spinDir = Math.sign(ctx.dir.x || 1); ctx.user.addStatus('spin', 1, { speed: 23 }); } }], cd: 3, swingMul: 1, kbTaken: 0.65, meleeMul: 1.7 },
  iceCream: {
    primary: slash(),
    specials: [{
      id: 'mountain',
      desc: 'Fire a snowflake that raises a huge Ice Mountain where it lands. The mountain damages anyone touching it, blocks projectiles and melts just before the ability is ready again.',
      fire: (ctx) => iceMountain(ctx, 2.7 - 0.3),
    }], cd: 2.7, meleeMul: 1.2,
  },
  ironHand: {
    primary: shot('Repulsor', 0.42, { speed: 30, r: 0.17, life: 0.6, damage: 0.05, push: 40, style: 'orb', color: '#9ff3ff' }, 'A quick repulsor blast.'),
    specials: ['flame', 'bullet', 'burner'], cd: 2.8, projMul: 0.95, botRange: 5,
  },
  katana: { primary: slash({ ...LIGHT, name: 'Iaido', cooldown: 0.3, speed: 30, lunge: 6 }), specials: ['dragon', 'dash'], cd: 3, meleeMul: 1.25, botRecover: { use: 'special' } },
  lance: { primary: poke({ cooldown: 0.45, reach: 1.7, damage: 0.068, push: 55 }), specials: ['orb', 'circle'], cd: 4, swingMul: 0.9, botRange: 3.4, parry: { cooldown: 6, cone: 0.7 } },
  laserSword: { primary: slash({ ...LIGHT, name: 'Saber Slash' }), specials: ['lightning', 'push', 'throw'], cd: 4, reflects: true, meleeMul: 1.5 },
  lollipop: { primary: slash(), specials: ['sticky'], cd: 5, meleeMul: 0.85 },
  nunchucks: { primary: slash({ ...LIGHT, sweep: 4.5 }), specials: ['green', 'red'], cd: 3, meleeMul: 1.75 },
  pickaxe: { primary: slash({ cooldown: 0.28, speed: 25 }), specials: ['tnt', 'piston', 'stone'], cd: 2, swingMul: 1.15, kbTaken: 0.8, meleeMul: 2.5 },
  rapier: { primary: poke({ name: 'Lunge', cooldown: 0.35, reach: 1, damage: 0.055, push: 35, lunge: 5 }), specials: ['red', 'green', 'purple'], cd: 2.7, meleeMul: 1.25, botRange: 2.8, botRecover: { use: 'special' } },
  scythe: { primary: slash({ name: 'Reap', cooldown: 0.45, lunge: 4, speed: 22, sweep: 4.4 }), specials: ['soul'], cd: 4, meleeMul: 2.2, botRange: 2.8 },
  shield: {
    primary: { name: 'Shield Bash', cooldown: 0.7, melee: true, anim: 'thrust', desc: 'Charge behind the shield; a hit stuns for 0.6 s.', fire(ctx) { dash(ctx, 14, 0.24); ctx.user.addStatus('bash', 0.35); } },
    // While Enlargement is up (big shield) it sends projectiles back like a saber.
    specials: ['green', 'pink', 'red'], cd: 3, kbTaken: 0.8, meleeMul: 1.35, botRange: 1.6, reflects: (user) => user.weaponScale.l > 1.5,
  },
  spear: { primary: poke({ cooldown: 0.42, reach: 1.4, damage: 0.1, push: 65 }), specials: ['throw', 'tp'], cd: 3.5, swingMul: 0.95, meleeMul: 1.7, botRange: 3.4, botRecover: { use: 'special' } },
  staff: { primary: slash({ name: 'Staff Sweep', cooldown: 0.4, speed: 22, sweep: 4.2 }), specials: ['expand'], cd: 3, meleeMul: 1.35 },
  sword: { primary: slash({ cooldown: 0.3 }), specials: ['rocket'], cd: 2.2, meleeMul: 1.75, botRecover: { use: 'special' } },
  yoyo: { primary: own(0.5, { anim: 'return', needsWeapon: true, desc: 'Throw the yoyo; it snaps back after a hit.' }), specials: ['blue', 'red'], cd: 3.2, botRange: 4 },

  // Ranged
  armCannon: { primary: own(0.4, { desc: 'A plain cannon bullet.' }), specials: ['red', 'green', 'yellow'], cd: 4.5 },
  bazooka: {
    primary: shot('Rocket', 1.1, {
      speed: 16, r: 0.22, life: 2.5, damage: 0.03, push: 10, style: 'rocket', terrain: 'die', trail: 8, color: '#ff8a3c',
      blast: { r: 2.4, damage: 0.08, push: 110, color: '#ff8a3c', hitsOwner: true, selfPush: 95 },
    }, 'A rocket that explodes on contact. The blast pushes you too without hurting you, so shoot the floor to rocket-jump.'),
    specials: ['banana'], cd: 3.5, botRange: 8,
  },
  blades: { primary: own(0.6, { anim: 'return', desc: 'Throw a chakram that curves back to you.' }), specials: ['link'], cd: 5, projMul: 0.85, botRange: 6 },
  bomb: {
    primary: {
      ...shot('Bomb Throw', 1.5, {
        speed: 13, gravity: 1.3, r: 0.32, life: 2.4, solid: true, bounce: 0.3, damage: DMG.min, push: 5, style: 'bomb', color: '#30343e', terrain: 'bounce', minHitSpeed: 3,
        blast: { r: 2.8, damage: 0.075, push: 125, color: '#ffb02e', hitsOwner: true, selfPush: 50 }, onHit: (p) => p.expire('hit'),
      }, 'A heavy bomb with the biggest knockback radius in the game. It sits where it lands and explodes when its 2.4 s fuse runs out, or when it hits someone.'),
      anim: 'throw',
    },
    specials: [{
      id: 'mega', name: 'Mega Bomb', color: '#3cc8ff', tags: ['Burst', 'Knockback', 'AoE'],
      desc: 'Throw the glowing blue Mega Bomb: a huge blast radius and extremely high damage. It does not detonate on contact.',
      fire: (ctx) => shoot(ctx, { speed: 12, gravity: 1.3, r: 0.5, life: 3, solid: true, bounce: 0.3, damage: DMG.min, push: 5, style: 'megabomb', color: '#3cc8ff', terrain: 'bounce', blast: { r: 3.6, damage: 0.165, push: 160, color: '#3cc8ff', hitsOwner: true, selfPush: 60 } }),
    }], cd: 6, botRange: 6, botLob: { speed: 13, g: G * 1.3 },
  },
  boomerang: { primary: own(0.5, { anim: 'return', needsWeapon: true, desc: 'A returning boomerang; head hits deal extra damage, leg hits pop the target up.' }), specials: [{ id: 'shock', cd: 4, requires: null }], projMul: 1.25, botRange: 6 },
  bow: { primary: own(0.7, { desc: 'A gravity-arced arrow with good damage and knockback.' }), specials: ['rain'], cd: 4, botRange: 8, botLob: { speed: 22, g: G * 0.35 } },
  cards: {
    primary: { anim: 'throw', ...shot('Card Throw', 1, { speed: 20, gravity: 0.3, w: 0.3, h: 0.2, life: 2, damage: 0.068, push: 28, style: 'card', color: '#ffffff' }, 'Flick a playing card.') },
    specials: ['red', 'pink', 'green'], cd: 2.5, projMul: 1.15, botRange: 7,
  },
  crossbow: {
    primary: { name: 'Bolt', cooldown: 0.7, desc: 'A fast, flat, heavy bolt.', fire: (ctx) => { arrow(ctx, { speed: 32, gravity: 0.15, damage: 0.11, push: 80 }); } },
    specials: ['red', 'purple'], cd: 3.5, projMul: 1.15, botRange: 8, botLob: { speed: 32, g: G * 0.15 },
  },
  fan: {
    primary: {
      name: 'Gust', cooldown: 1, desc: 'Sweep the fan to send a semicircle of wind that passes through walls and blows away everyone it touches.',
      fire: (ctx) => gust(ctx),
    },
    specials: ['red'], cd: 3.5, botRange: 5,
  },
  flashlight: {
    primary: {
      name: 'Beam', cooldown: 0.5, desc: 'A short burst of hot light.',
      fire(ctx) { shoot(ctx, { speed: 40, w: 1.2, h: 0.12, life: 0.2, damage: 0.055, push: 24, pierce: true, style: 'thrust', color: '#fff7a0' }); },
    },
    specials: ['flash', 'laser'], cd: 4, botRange: 5,
  },
  football: {
    primary: {
      name: 'Football Kick', cooldown: 1.5, anim: 'throw', desc: 'Kick the ball; it charges on its own and a fuller charge kicks harder. The ball rolls around on platforms for a while.',
      fire(ctx) {
        const charge = ctx.user.statusData.kickCharge ?? 0;
        ctx.user.statusData.kickCharge = 0;
        shoot({ ...ctx, tip: ctx.user.endPoint('shinL') }, {
          speed: 14 + charge * 3, r: 0.32, gravity: 1.3, solid: true, bounce: 0.7, life: 3.5, damage: 0.1 + charge * 0.015, push: 55 + charge * 12, style: 'football', spin: 6, pierce: true, hitEvery: 0.5, terrain: 'bounce', minHitSpeed: 3,
        });
      },
    },
    specials: [{
      id: 'net',
      desc: 'Throw a big goal net where you aim. It opens up as it flies; anyone it touches is wrapped up and held in place for 1.5 s.',
      fire: (ctx) => goalNet(ctx),
    }], cd: 4, botRange: 6, botLob: { speed: 14, g: G * 1.3 },
  },
  gun: {
    primary: {
      name: 'Shot', cooldown: 0.5, desc: 'Hold to fire: one fast bullet every 0.5 s.',
      fire(ctx) { bullet(ctx, { speed: 36, damage: 0.07, push: 32, dir: rot(ctx.dir, (Math.random() - 0.5) * 0.05) }); },
    },
    specials: [{
      id: 'shotgun', cd: 3,
      fire(ctx) { spreadShot(ctx); },
    }], projMul: 1.15, botRange: 7,
  },
  kunai: {
    primary: own(0.95, { anim: 'throw', desc: 'Throw 1, then 2, then 3 kunai; some carry burning paper that explodes.' }),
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
    }], cd: 6, projMul: 0.72, botRange: 7,
  },
  laptop: {
    primary: shot('Data Bolt', 0.45, { speed: 22, r: 0.14, life: 0.8, damage: 0.04, push: 20, style: 'orb', color: '#7fe8ff' }, 'A quick bolt from the screen.'),
    specials: ['red', 'green', 'purple'], cd: 4, botRange: 6,
  },
  plasmaGuns: { primary: own(0.38, { desc: 'Short-range plasma that passes through walls and knocks back hard.' }), specials: ['red', 'green'], cd: 4, projMul: 0.6, botRange: 4.5 },
  shell: {
    primary: {
      name: 'Shell Throw', cooldown: 1.5, anim: 'throw',
      desc: 'Throw the equipped shell. Green is fast: it skids along platforms at full speed and bounces off walls. Red homes in on the nearest enemy. Blue follows your cursor and explodes. Each colour lasts 2 throws; then you are left with a plain grey shell until you swap.',
      fire(ctx) {
        const { user, engine } = ctx;
        const s = user.statusData;
        const type = s.shellType ?? 0;
        SHELLS[type].fire(ctx);
        if (type === GREY) return;
        s.shellUses = (s.shellUses ?? SHELL_USES) - 1;
        if (s.shellUses <= 0) {
          s.shellType = GREY;
          const h = user.headPos;
          engine.addEffect({ kind: 'num', x: h.x, y: h.y + 1.2, text: 'GREY SHELL', fill: '#c8ced8', life: 0.9, max: 0.9 });
        }
      },
    },
    specials: [{
      id: 'swap', name: 'Shell Swap', color: '#ffe23c', tags: ['Versatile'], quiet: true,
      desc: 'Switch shell colour: green → red → blue. Each colour lasts 2 throws (swapping between colours keeps the throws you have left); after that your shell turns grey, with no ability, until you swap to a fresh colour.',
      fire(ctx) {
        const s = ctx.user.statusData;
        const type = s.shellType ?? 0;
        if (type === GREY) { s.shellType = 0; s.shellUses = SHELL_USES; } else s.shellType = (type + 1) % 3;
        ctx.engine.sound('special', ctx.user.center, { color: SHELLS[s.shellType].color });
      },
    }], cd: 0.5, tint: (user) => SHELLS[user.statusData.shellType ?? 0].color, botRange: 6,
  },
  shuriken: {
    primary: {
      name: 'Shuriken Throw', cooldown: 0.55, anim: 'throw', desc: 'Shurikens pass through objects and stick in enemies, ticking damage for a moment. Three throws light up Fireball Ninja.',
      fire(ctx) {
        ctx.user.statusData.shurikens = (ctx.user.statusData.shurikens ?? 0) + 1;
        shoot(ctx, { speed: 20, r: 0.2, life: 1.6, spin: 25, damage: 0.045, push: 25, stick: true, tick: true, hitEvery: 0.6, terrain: 'pass', blockable: false, style: 'shuriken' });
      },
    },
    specials: [{ id: 'fireball', cd: 5 }], botRange: 7,
  },
  slingshot: {
    primary: shot('Pebble', 0.35, { speed: 22, gravity: 0.4, r: 0.12, life: 2, damage: 0.1, push: 42, style: 'pebble' }, 'A quick, hard-hitting pebble.'),
    specials: ['purple', 'red', 'green'], cd: 3, botRange: 7, botLob: { speed: 22, g: G * 0.4 },
  },
  sniper: {
    primary: own(1.6, { desc: 'A ricocheting, very fast bullet with the highest per-shot damage. Headshots refund the reload.' }),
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
    primary: { ...shot('Snowball Throw', 1.5, { speed: 20, gravity: 1.1, r: 0.3, life: 2, damage: 0.16, push: 70, style: 'snowball', blast: { r: 1.2, damage: 0.04, push: 35, color: '#e8f6ff' }, onHit: (p, t) => t.addStatus('slow', 1.2) }, 'A heavy packed snowball that bursts on impact and slows whoever it hits.'), anim: 'throw' },
    specials: [{
      id: 'snowman', name: 'Snowman', color: '#bfe9ff', tags: ['Summon', 'Zoning'],
      desc: 'Roll up a giant snowman in front of you. It hops around, bodies anyone close and lobs snowballs at the nearest enemy (one snowman at a time).',
      requires: (user) => !user.statusData.snowman?.alive,
      fire(ctx) { giantSnowman(ctx, Vec2.add(ctx.user.center, v2(ctx.dir.x >= 0 ? 2 : -2, 0.5))); },
    }], cd: 5, botRange: 6, botLob: { speed: 20, g: G * 1.1 },
  },
  thunderbolt: {
    primary: shot('Spark', 0.5, { speed: 30, r: 0.15, life: 0.6, damage: 0.045, push: 15, style: 'lightning', color: '#ffe23c', onHit: (p, t) => t.addStatus('stun', 0.15) }, 'A fast bolt that briefly stuns.'),
    specials: ['yellow', 'blue'], cd: 4.5, botRange: 7,
  },

  // Special
  anchor: { primary: slash({ ...HEAVY, cooldown: 0.65, speed: 16 }), specials: ['red', 'green', 'purple'], cd: 3.5, swingMul: 0.85, meleeMul: 1.25 },
  atom: {
    primary: shot('Electron', 0.4, { speed: 24, r: 0.16, life: 0.8, damage: 0.08, push: 35, style: 'orb', color: '#ff6bd8' }, 'Fire a small electron.'),
    specials: ['green', 'red', 'pink'], cd: 3.5, meleeMul: 1.5, botRange: 6,
  },
  battleAxe: { primary: slash({ ...HEAVY, cooldown: 0.5, speed: 19 }), specials: ['pink', 'red', 'green'], cd: 3, swingMul: 0.95, meleeMul: 3.3 },
  basketball: {
    primary: { ...shot('Chest Pass', 1.5, { speed: 19, gravity: 1.2, r: 0.3, solid: true, bounce: 0.8, life: 3, damage: 0.13, push: 55, pierce: true, hitEvery: 0.5, terrain: 'bounce', minHitSpeed: 3, style: 'weapon', artKey: 'basketball', spin: 8 }, 'A hard bouncing pass. The ball keeps bouncing around platforms for a few seconds.'), anim: 'throw' },
    specials: [{ id: 'red', cd: 2 }, { id: 'green', cd: 2.5 }, { id: 'purple', cd: 2.5 }], meleeMul: 1.4,
    // Airborne and aiming up: Slam Dunk. Enemy close (or aiming down): Dribble Quake. Else Bounce Pass.
    choose: (ctx) => {
      if (!ctx.grounded && ctx.dir.y > 0.45) return 2;
      const near = ctx.foe?.alive && Vec2.distance(ctx.foe.center, ctx.user.center) < 3.5;
      return near || ctx.dir.y < -0.45 ? 1 : 0;
    },
    botRange: 3, botLob: { speed: 19, g: G * 1.2 },
  },
  grapple: {
    primary: ab('gropple', 0.6),
    specials: [{
      id: 'yank', name: 'Yank Slam', color: '#ff9a2a', tags: ['Control', 'Stun'],
      desc: 'A heavy hook: anyone it catches is dragged in, slammed for big damage and stunned.',
      fire: (ctx) => yank(ctx),
    }], cd: 5, meleeMul: 0.6, botRange: 5, botRecover: { use: 'primary' },
  },
  gauntlet: { primary: lunge({ name: 'Gauntlet Punch', cooldown: 0.4, speed: 8, desc: 'A lunging punch.' }), specials: ['red', 'orange', 'green', 'purple', 'blue'], cd: 4, botRange: 1.8 },
  guitar: { primary: slash({ name: 'Riff Swing', cooldown: 0.35 }), specials: ['red', 'green', 'pink'], cd: 3.5, meleeMul: 1.25 },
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
    }], cd: 1, meleeMul: 0.85,
  },
  lantern: {
    primary: shot('Wisp', 0.6, { speed: 14, r: 0.22, life: 1, damage: 0.06, push: 25, style: 'flame', color: '#ff9a2a', pierce: true }, 'A slow flickering wisp that passes through enemies.'),
    specials: ['purple', 'green', 'red'], cd: 5, botRange: 6,
  },
  lightWheels: {
    primary: kick({ name: 'Wheel Kick', cooldown: 0.4 }),
    specials: [{
      id: 'turbo', name: 'Wheelie Mode', color: '#3cd8ff', tags: ['Mobility', 'Damage'],
      desc: 'Turn into a vehicle for 4 s: faster, with double damage, launching forward as it starts.',
      fire(ctx) { ctx.user.addStatus('car', 4); dash(ctx, 14, 0.3); },
    }], cd: 5, meleeMul: 1.3, botRange: 1.8,
  },
  magnet: {
    primary: slash({ cooldown: 0.35 }),
    specials: ['green', 'purple', {
      // Magnet Throw, but the magnet is back in your hand after 2 s instead of 4.6 s.
      id: 'red',
      fire(ctx) {
        ctx.user.weapon.abilities.find((a) => a.id === 'red').fire(ctx);
        watch(ctx, 2, () => false, () => ctx.user.clearStatus('hidden'));
      },
    }], cd: 3.5, meleeMul: 1.7,
  },
  paintBrush: {
    primary: slash({ name: 'Brush Stroke', cooldown: 0.35 }),
    specials: [{
      id: 'splash', name: 'Paint Splash', color: '#ff3c8c', tags: ['Spread', 'Slow'],
      desc: 'Flick five blobs of sticky paint in a fan; each hit slows the target.',
      fire(ctx) {
        for (const a of [-0.3, -0.15, 0, 0.15, 0.3]) shoot({ ...ctx, dir: rot(ctx.dir, a) }, { speed: 18, gravity: 0.5, r: 0.18, life: 1, damage: 0.045, push: 30, style: 'paint', color: '#ff3c8c', onHit: (p, t) => t.addStatus('slow', 1) });
      },
    }, 'paint'], cd: 2.5, meleeMul: 1.6,
  },
  portalGun: {
    // Its melee is one of the hardest-hitting in the game (120 head knockback), so swinging it is the primary.
    primary: slash({ name: 'Gun Whip', cooldown: 0.4 }),
    specials: [{ id: 'green', cd: 1.5 }, { id: 'blue', cd: 1.5 }], meleeMul: 1.45,
  },
  potion: { primary: ab('green', 2.2, { anim: 'throw' }), specials: ['purple'], cd: 5, meleeMul: 0.75, projMul: 0.8, botRange: 5, botLob: { speed: 12, g: G * 0.8 } },
  scepter: {
    primary: shot('Arcane Bolt', 0.45, { speed: 22, r: 0.18, life: 0.9, damage: 0.075, push: 32, style: 'orb', color: '#ff6bd8' }, 'A quick arcane bolt.'),
    specials: ['red', 'green', 'purple'], cd: 3, botRange: 6,
  },
  shovel: { primary: slash({ name: 'Dig', cooldown: 0.32, speed: 24 }), specials: ['red', 'purple'], cd: 2.2, meleeMul: 1.5 },
  snowflake: {
    primary: shot('Ice Shard', 0.45, { speed: 22, w: 0.5, h: 0.12, life: 0.9, damage: 0.04, push: 20, style: 'icespike', color: '#bff4ff', onHit: (p, t) => t.addStatus('slow', 0.8) }, 'A shard of ice that briefly slows.'),
    specials: ['spikes'], cd: 3, botRange: 6,
  },
  soap: {
    primary: shot('Bubble', 0.5, { speed: 9, r: 0.3, life: 1.5, damage: 0.03, push: 30, style: 'bubble', color: '#bfe9ff' }, 'A slow, pushy bubble.'),
    specials: ['red', 'green', 'purple'], cd: 4, botRange: 4,
  },
  spring: { primary: ab('red', 0.7, { anim: 'return' }), specials: ['green', 'purple'], cd: 3, botRange: 3.5 },
  trident: { primary: poke({ cooldown: 0.42, reach: 1.5, damage: 0.085, push: 55, color: '#7fc8ff' }), specials: ['red', 'blue', 'purple'], cd: 3, swingMul: 0.95, meleeMul: 1.2, botRange: 3.2 },
  umbrella: { primary: slash({ name: 'Canopy Swing', cooldown: 0.35 }), specials: ['red', 'green', 'pink'], cd: 3.5, meleeMul: 1.75 },
  wrench: { primary: slash({ name: 'Wrench Swing', cooldown: 0.35 }), specials: ['turret'], cd: 2.5, meleeMul: 1.45 },
};

// ---- Thrown-object helpers -----------------------------------------------------------------------

// Shell types thrown by the Shell's primary (the special cycles them). A colour lasts
// SHELL_USES throws, then the shell turns grey (index GREY) until the next swap.
const SHELL_USES = 2;
const GREY = 3;
const SHELLS = [
  {
    // Green: fast. Never drops below skid speed, so it shoots along platforms and ricochets off walls.
    color: '#3cff6a',
    fire: (ctx) => shoot(ctx, {
      speed: 24, gravity: 1.2, r: 0.32, solid: true, bounce: 0.75, life: 3.5, damage: 0.08, push: 55, pierce: true, hitEvery: 0.4, terrain: 'bounce', minHitSpeed: 3, style: 'shell', color: '#3cff6a', trail: 5,
      onUpdate: (p) => {
        const v = p.vel;
        const sx = Math.sign(v.x) || p.owner.facing;
        if (Math.abs(v.x) < 17) p.body.setLinearVelocity(v2(sx * 17, v.y));
      },
    }),
  },
  {
    // Red: homes in hard on the nearest enemy, bouncing off whatever is in the way. The first
    // blade block knocks it back and it comes around again; a second one breaks it.
    color: '#ff3c3c',
    fire: (ctx) => shoot(ctx, {
      speed: 15, gravity: 0.25, r: 0.32, solid: true, bounce: 0.5, life: 4, homing: 4, homingDelay: 0.15, damage: 0.075, push: 45, pierce: true, hitEvery: 0.6, terrain: 'bounce', minHitSpeed: 2.5, style: 'shell', color: '#ff3c3c', trail: 5,
      onWeapon: (p, _o, pos) => {
        p.engine.spark(pos, '#ffe680', 6);
        if (p.deflected) { p.expire('blocked'); return; }
        p.deflected = true;
        p.body.setLinearVelocity(Vec2.mul(p.vel, -0.8));
      },
    }),
  },
  {
    // Blue: winged, flies through walls toward your cursor (bots and keyboard aim: the nearest
    // enemy) and explodes on whoever it touches.
    color: '#3c8cff',
    fire: (ctx) => shoot(ctx, {
      speed: 10, r: 0.32, life: 4, damage: 0.05, push: 30, terrain: 'pass', style: 'blueshell', color: '#3c8cff',
      onUpdate: (p) => {
        const u = p.owner;
        const target = u.cursor ?? p.engine.foeOf(u, p.pos)?.center;
        if (!target) return;
        const d = Vec2.sub(target, p.pos);
        const want = Vec2.mul(unit(d), Math.min(12, d.length() * 5));
        p.body.setLinearVelocity(Vec2.add(Vec2.mul(p.vel, 0.85), Vec2.mul(want, 0.15)));
      },
      blast: { r: 2.2, damage: 0.08, push: 95, color: '#3c8cff' },
    }),
  },
  {
    // Grey: a plain shell with no ability: an ordinary arc and a couple of bounces.
    color: '#9aa3ad',
    fire: (ctx) => shoot(ctx, { speed: 14, gravity: 1.4, r: 0.32, solid: true, bounce: 0.5, life: 2.5, damage: 0.06, push: 35, pierce: true, hitEvery: 0.5, terrain: 'bounce', minHitSpeed: 3, style: 'shell', color: '#9aa3ad' }),
  },
];

// The outward normal of the axis-aligned surface a projectile moving against `back` struck.
const surfaceUp = (back) => (Math.abs(back.x) > Math.abs(back.y) ? v2(Math.sign(back.x), 0) : v2(0, Math.sign(back.y) || 1));

// Ice Cream special: a snowflake that raises a big Ice Mountain where it lands.
function iceMountain(ctx, life) {
  const K = 2.5;
  const raise = (pos, dir) => {
    const a = Math.atan2(dir.y, dir.x) - Math.PI / 2;
    const w = barrier(ctx, { pos, angle: a, life, poly: [[-0.9 * K, 0], [0.9 * K, 0], [0, 2.2 * K]], style: 'ice', color: '#bff4ff', bounce: 0.6 });
    zone(ctx, { follow: () => w.body.getWorldPoint(v2(0, 0.8 * K)), r: 1.2 * K, life, every: 0.3, damage: PP.iceMountain * 0.7, push: 25, projectiles: 'destroy', style: 'none' });
  };
  shoot(ctx, {
    speed: 15, r: 0.2, gravity: 0.3, life: 2, damage: DMG.low, style: 'snowflake', color: '#bff4ff',
    onHit: (p) => raise(p.pos, unit(p.vel)),
    // On terrain it grows straight out of the surface it hit (platforms are axis-aligned boxes).
    onTerrain: (p, pos) => { raise(pos, surfaceUp(Vec2.neg(p.vel))); p.expire('terrain'); return false; },
    onWeapon: (p, _o, pos) => { raise(pos, Vec2.neg(unit(p.vel))); p.expire('blocked'); },
  });
}

// Fan primary: a translucent half-disc of wind that sails through walls, shoving everyone it
// passes once, trailing little wind streaks.
function gust(ctx) {
  const { engine, user } = ctx;
  engine.sound('gust', user.weaponTip);
  return shoot({ ...ctx, tip: user.weaponTip }, {
    speed: 13, w: 1, h: 2.6, life: 0.85, damage: 0.05, push: 60, pierce: true, hitEvery: 5, terrain: 'pass',
    blockable: false, reflectable: false, style: 'gust', color: '#e8f4ff', silent: true,
    onUpdate: (p) => {
      if ((p.puff = (p.puff ?? 0) + 1) % 3) return;
      const side = rot(unit(p.vel), Math.PI / 2);
      const at = Vec2.add(p.pos, Vec2.mul(side, (Math.random() - 0.5) * 3.2));
      engine.spark(at, '#ffffff', 1, { speed: 1.5, life: 0.35, shape: 'dot', gravity: 0 });
    },
  });
}

// Football special: a goal net twice the original size that opens as it flies and wraps up the
// first enemies it touches, holding them in place.
function goalNet(ctx) {
  const caught = new Set();
  shoot(ctx, {
    speed: 13, gravity: 0.25, w: 2.8, h: 1.8, life: 1.3, damage: 0.02, push: 0, pierce: true, blockable: false, terrain: 'die', style: 'net', color: '#e8e8e8', drawScale: 2,
    onHit: (p, t) => {
      if (caught.has(t)) return;
      caught.add(t);
      const anchor = Vec2.clone(t.center);
      t.setVelocity(v2(0, 0));
      t.addStatus('bind', 1.5);
      tether(ctx, { a: { point: () => anchor }, b: { body: t.parts.torsoLower.body }, len: 0.2, k: 220, life: 1.5, color: '#e8e8e8' });
      zone(ctx, { follow: () => t.center, r: 1.4, life: 1.5, style: 'netwrap', color: '#e8e8e8' });
    },
  });
}

// Snowball special: a giant snowman that hops, bodies nearby enemies and lobs snowballs.
function giantSnowman(ctx, pos) {
  const { user, engine } = ctx;
  const size = 2.2;
  const s = summon(ctx, {
    pos, hp: 10, r: 0.6 * size, style: 'snowman',
    onUpdate: (sm, dt) => {
      sm.data.hop = (sm.data.hop ?? 1.4) - dt;
      sm.v = v2(sm.v.x * 0.97, sm.v.y - 14 * dt);
      const ground = user.rayGround(sm.pos, 0.95 * size);
      if (ground && sm.v.y < 0) sm.v = v2(sm.v.x * 0.8, 0);
      if (ground && sm.data.hop <= 0) { sm.data.hop = 1.6; sm.v = v2((Math.random() - 0.5) * 6, 6); }
      if (sm.pos.y < engine.arena.deathY) sm.expire();
      const foe = engine.foeOf(user, sm.pos);
      sm.data.cd = (sm.data.cd ?? 0) - dt;
      sm.data.throw = (sm.data.throw ?? 1) - dt;
      if (!foe?.alive) return;
      if (sm.data.cd <= 0 && foe.partBodies.some((b) => Vec2.distance(b.getPosition(), sm.pos) < 0.9 * size)) {
        sm.data.cd = 0.8;
        engine.damage(foe, 0.06, { attacker: user, dir: unit(Vec2.sub(foe.center, sm.pos)), push: 70 });
      }
      const d = Vec2.sub(foe.headPos, sm.pos);
      if (sm.data.throw <= 0 && d.length() < 14) {
        sm.data.throw = 1.5;
        sm.data.arm = 0.3;
        const lift = Math.min(0.7, d.length() * 0.05);
        const dir = unit(v2(d.x, d.y + Math.abs(d.x) * lift));
        shoot({ ...ctx, tip: Vec2.add(sm.pos, v2(Math.sign(d.x) * 0.6 * size, 0.4 * size)), dir }, { speed: 17, gravity: 1, r: 0.3, life: 2, damage: 0.07, push: 45, style: 'snowball', onHit: (p, t) => t.addStatus('slow', 0.6) });
      }
      sm.data.arm = Math.max(0, (sm.data.arm ?? 0) - dt);
    },
  });
  s.data.size = size;
  user.statusData.snowman = s;
  engine.spark(pos, '#ffffff', 24, { speed: 6, shape: 'star' });
  return s;
}

// Dagger: Energy Ball. For 3 s the fighter is a steerable ball of energy: no gravity, steered by
// the move stick (fly), passing through other fighters, zapping anyone it touches every 0.1 s.
function energyBall(ctx) {
  const { user } = ctx;
  const dur = 3;
  user.statusData.thrusts = 0;
  user.addStatus('ball', dur);
  user.addStatus('fly', dur, { speed: 15 });
  user.addStatus('hidden', dur);
  user.setBodyPhase(true);
  user.addVelocity(Vec2.mul(ctx.dir, 10));
  zone(ctx, {
    follow: () => user.center, r: 1.7, life: dur, every: 0.1, damage: 0.017, push: 22, status: { stun: 0.15 }, style: 'none',
    onTouch: (z, t) => ctx.engine.spark(t.center, '#c8a8ff', 4, { speed: 6, shape: 'streak', life: 0.25 }),
  });
  watch(ctx, dur, () => !user.alive, () => user.setBodyPhase(false));
  ctx.engine.sound('special', user.center, { color: '#8c5cff' });
}

// Gun special: the original 3-bullet Shotgun widened to 5 pellets with a recoil hop.
function spreadShot(ctx) {
  for (const a of [-0.22, -0.11, 0, 0.11, 0.22]) bullet({ ...ctx, dir: rot(ctx.dir, a) }, { speed: 30, damage: 0.06, push: 40, life: 0.8 });
  ctx.user.addVelocity(Vec2.mul(ctx.dir, -6));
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
// Damage multiplier per weapon [TUNED]: evens out bot-vs-bot win rates after the bots were
// trained (trained bots kite well with ranged weapons and struggle with some gimmick weapons).
const POWER = {
  football: 1.75, cards: 1.9, paintBrush: 1.5, laptop: 1.3, anchor: 1.4, gauntlet: 1.9, hoverboard: 1.25,
  lightWheels: 1.5, lantern: 1.12, nunchucks: 1.25, wrench: 1.1, ironHand: 1.08, iceCream: 1.06,
  spear: 0.55, snowflake: 0.8, kunai: 0.62, bazooka: 0.8, lance: 0.82, crossbow: 0.74, bow: 0.7,
  atom: 0.75, shell: 0.85, potion: 0.85, thunderbolt: 0.85, slingshot: 0.78, sniper: 0.65, gun: 0.78,
  grapple: 0.72, shield: 0.92,
  yoyo: 1.4, boots: 1.3, scepter: 0.85, shovel: 0.88, pickaxe: 1.15,
  boomerang: 1.45, blades: 1.25, flashlight: 1.2, snowball: 1.2, harp: 1.15,
  flail: 1.4, bomb: 1.5, battleAxe: 1.2, portalGun: 1.4, trident: 1, soap: 1.15, guitar: 1.1,
};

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
    const order = k.order ?? (k.choose ? 'choose' : ['cycle', 'manual'].includes(def.select) ? 'cycle' : 'random');
    def.kit = {
      ...k, primary, specials, order, power: k.power ?? POWER[key] ?? 1,
      botRange: k.botRange ?? (primary.poke ? 3.2 : primary.melee ? 2.4 : 6),
    };
  }
}
