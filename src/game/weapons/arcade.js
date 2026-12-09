import { Vec2 } from 'planck';
import { DMG, barrier, bullet, dash, explode, rot, shoot, summon, teleport, tether, throwWeapon, unit, v2, watch, zone } from '../fx.js';
import { PP } from './shapes.js';
import { CHAR_SCALE, WEAPON_SCALE as WS } from '../constants.js';
import { arrow } from './ranged.js';
import { bloodBolt, bloodclot, bloodpact, crimsonBolt, furiousSlashes, hemograsp, judgement, mark, plantRose, pounce, siphon, spikyBall } from './bloodlust.js';
import {
  anvilDrop, crescentSnare, discThrow, enchant, entanglingGrain, featherDarts, gorgonGaze, grapeLob, heartBolt, hundredEyes, hymn,
  inFrenzy, maenadFrenzy, moltenForge, moonlitHunt, owlSentinel, peacocksPride, reap, reflection, skyfall, sparkBolt,
  sunbeam, thunderclap, wineFlood,
} from './olympus.js';

// Held-weapon local units → world units.
const WEAPON_LEN = CHAR_SCALE * WS;

// Arcade kits [TUNED]: the 67 original weapons reworked for responsive online play. Nothing here
// adds weapons; each kit gives an existing weapon two buttons:
//   primary   a quick attack on a short cooldown (left click / J / joystick release); hold to repeat
//   specials  the weapon's own wiki abilities on the special button (E / K / ★).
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

const G = 9.81 * 1.5; // projectile gravity (BODY_GRAVITY_SCALE), for bot lob aiming

// ---- Primary builders ---------------------------------------------------------------------------

// Slash: the whole arm rises back over the shoulder and comes down through the aim (stickman.js
// startAct 'slash'). Consecutive slashes alternate direction (overhead, then uppercut) like a combo.
// both: the off hand's weapon swings too, a beat behind (Dual Saber).
function slash({ name = 'Slash', cooldown = 0.4, lunge = 5, speed = 22, sweep = 3.5, overhead = false, both = false, desc } = {}) {
  return {
    name, cooldown, melee: true,
    desc: desc ?? 'A swing of the whole arm through your aim with a short step in; consecutive slashes alternate overhead and uppercut.',
    fire(ctx) {
      const { user } = ctx;
      // overhead: every swing comes down from above (Pickaxe chops)
      const flip = overhead || (user.statusData.slashFlip = !user.statusData.slashFlip);
      const side = (ctx.dir.x >= 0 ? 1 : -1) * (flip ? 1 : -1);
      user.spinDir = side;
      const dur = 0.1 + (sweep / speed) * 1.15;
      user.addStatus('swing', dur);
      user.startAct('slash', dur, { side, both });
      if (lunge) user.addVelocity(Vec2.mul(ctx.dir, lunge));
    },
  };
}
const LIGHT = { cooldown: 0.34, lunge: 4, speed: 27 };
const HEAVY = { cooldown: 0.75, lunge: 3, speed: 15, sweep: 3.8 };

// Damage in HP, the number a description quotes; used with `exact: true` (dealt as written).
const hp = (n) => n / 100;

// No primary attack (Boots): the left button does nothing.
const NONE = { name: 'None', none: true, cooldown: 0.3, desc: 'No primary attack: left click does nothing.', fire: () => null };

// Poke: draw the elbow back, then drive the weapon out past arm's length (startAct 'stab'), with a
// short piercing hitbox reaching past the tip as it lands (spears, lances, rapier, trident).
function poke({ name = 'Thrust', cooldown = 0.5, reach = 1.4, damage = 0.06, push = 45, lunge = 3, color = '#9fd0ff', desc } = {}) {
  return {
    name, cooldown, melee: true, poke: true, damage,
    desc: desc ?? 'Draw the elbow back and thrust, reaching past the tip.',
    fire(ctx) {
      const { user } = ctx;
      user.addStatus('strike', 0.3);
      user.startAct('stab', 0.28, {
        events: [[0.4, () => {
          user.addVelocity(Vec2.mul(user.aim, lunge));
          shoot({ ...ctx, dir: user.aim, tip: user.weaponTip }, { speed: 18, w: reach, h: 0.25, life: 0.1, damage, push, pierce: true, blockable: false, reflectable: false, style: 'thrust', color });
        }]],
      });
    },
  };
}

// Jab: alternating punches for weapons worn on both hands: each fist is pulled back to the
// shoulder and thrown out past arm's length (startAct 'punch').
function jab({ name = 'Jab', cooldown = 0.2, desc } = {}) {
  return {
    name, cooldown, melee: true, anim: 'thrust',
    desc: desc ?? 'Rapid alternating punches toward your aim.',
    fire(ctx) {
      const { user } = ctx;
      user.statusData.jabSide = !user.statusData.jabSide;
      user.startAct('punch', Math.max(0.16, cooldown * 0.95), { hand: user.statusData.jabSide ? 'handL' : 'handR', reach: 1.35 });
      user.addStatus('strike', 0.18);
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
      user.startAct('kick', 0.32);
      user.addStatus('strike', 0.3);
      user.addVelocity(Vec2.add(Vec2.mul(ctx.dir, 4), v2(0, 2)));
    },
  };
}

// Lunge: elbow drawn back, then a burst forward with the weapon leading (dagger stab, gauntlet
// punch): like a stab, with the whole body behind it.
function lunge({ name = 'Lunge', cooldown = 0.45, speed = 9, desc } = {}) {
  return {
    name, cooldown, melee: true, anim: 'thrust',
    desc: desc ?? 'Draw back, then burst forward with the weapon leading.',
    fire(ctx) {
      const { user } = ctx;
      user.addStatus('strike', 0.4);
      user.startAct('stab', 0.3, { reach: 1.5, events: [[0.35, () => user.addVelocity(Vec2.mul(user.aim, speed))]] });
    },
  };
}

// A projectile primary.
function shot(name, cooldown, o, desc) {
  return { name, cooldown, desc, proj: o, fire: (ctx) => { shoot(ctx, o); } };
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
    primary: NONE,
    specials: [{
      id: 'kick', name: 'Flying Kick', color: '#ffb02e', tags: ['Burst', 'Mobility', 'Knockback'], dmg: '20',
      desc: 'Kick forward feet first in a straight line. Whatever your feet hit explodes, hurting everyone in the blast.',
      fire: (ctx) => flyingKick(ctx),
    }],
    cd: 4, botRange: 5, botRecover: { use: 'special' },
  },
  boxingGloves: {
    primary: jab({ desc: 'Alternating punches: each fist is pulled back to the shoulder and thrown out past arm\'s length.' }),
    specials: [{
      id: 'barrage', name: 'Barrage', color: '#ffd23c', tags: ['Damage', 'Control'], dmg: '2 per punch (about 15), then 10',
      desc: 'Stand still and unleash a storm of punches at everyone in front of you, ending with a finisher that knocks them away.',
      fire: (ctx) => barrage(ctx),
    }, {
      id: 'rocket', name: 'Rocket Gloves', color: '#ff3b3b', tags: ['Damage', 'Skill Shot', 'Knockback'], dmg: '6 + 10 blast, per glove',
      desc: 'Fire both gloves straight ahead. Each explodes on impact. Your hands are bare until they do.',
      fire: (ctx) => rocketGloves(ctx),
    }],
    cd: 2.8, swingMul: 1.3, meleeMul: 1.35, botRange: 1.5,
  },
  circularSaw: {
    primary: slash({ name: 'Saw Swing', cooldown: 0.3, speed: 26, desc: 'Swing the buzzing blade; it shreds on contact even when barely moving.' }),
    specials: [{
      id: 'toss', name: 'Sawblade Toss', color: '#ff6a3c', tags: ['Damage', 'Zoning', 'AoE'], dmg: '8 blast, then 5 per grind',
      desc: 'Hurl the spinning saw far. It explodes on its first hit, grinds along floors, then flies back.',
      fire: (ctx) => sawToss(ctx),
    }, {
      id: 'grind', name: 'Grind Rush', color: '#ffb02e', tags: ['Burst', 'Mobility', 'Stun'], dmg: 'melee hits × 1.8',
      desc: 'Rocket saw-first in a straight line, shredding and stunning anyone in the way.',
      fire(ctx) {
        ctx.user.setVelocity(v2(0, 0));
        dash(ctx, 30, 0.95, { gravity: false });
        ctx.user.addStatus('bash', 0.95);
        ctx.user.startAct('hold', 0.95, { reach: 1.25 });
      },
    }], cd: 2.2, grind: true, meleeMul: 2.3, botRecover: { use: 'special' },
  },
  dagger: {
    primary: lunge({ name: 'Stab', cooldown: 1, speed: 10, desc: 'Draw the dagger back to your shoulder, then lunge into a stab.' }),
    specials: [{
      id: 'thrust2', cd: 2, tags: ['Burst', 'Mobility'], dmg: 'melee hits × 1.8',
      desc: 'The dark-blue upgraded Thrust: drop your momentum and dash in a straight line, blade first, dealing high damage.',
      fire(ctx) {
        ctx.user.setVelocity(v2(0, 0));
        dash(ctx, 19, 0.5, { gravity: false });
        ctx.user.startAct('hold', 0.5, { reach: 1.3 });
      },
    }],
    meleeMul: 1.6, botRange: 1.6, botRecover: { use: 'special' },
  },
  dualSaber: {
    primary: slash({ ...LIGHT, both: true, desc: 'Both sabers slash together, each arm swinging through your aim; consecutive slashes alternate overhead and uppercut.' }),
    specials: [{
      id: 'discharge', name: 'Electric Discharge', color: '#ffe23c', tags: ['Control', 'Stun', 'Spread'], dmg: '4 per bolt',
      desc: 'Fire five lightning bolts that pass through terrain. Each stuns.',
      fire(ctx) {
        for (const a of [-0.1, -0.05, 0, 0.05, 0.1]) {
          shoot({ ...ctx, dir: rot(ctx.dir, a) }, { speed: 34, w: 2.2, h: 0.14, drawScale: 1.85, life: 0.6, damage: hp(4), exact: true, push: 12, style: 'lightning', color: '#ffe23c', terrain: 'pass', blockable: false, reflectable: false, pierce: true, hitEvery: 1, onHit: (p, t) => t.addStatus('stun', 2.5) });
        }
      },
    }], cd: 3.2, meleeMul: 1.75,
  },
  flail: { primary: slash({ ...HEAVY, cooldown: 0.45, speed: 21, sweep: 4.2 }), specials: ['lock'], cd: 2.6, swingMul: 1, meleeMul: 2.3 },
  hammer: {
    primary: slash({ ...HEAVY, name: 'Crusher', cooldown: 0.5, speed: 21 }),
    specials: [{
      id: 'gyra', dmg: 'melee hits × 1.5',
      desc: 'The hammer swings around you three times, through terrain and weapons, with high knockback.',
      fire(ctx) {
        const { user } = ctx;
        user.spinDir = Math.sign(ctx.dir.x || 1);
        user.addStatus('spin', 1, { speed: 21, arm: false }); // the hammer whirls round the hand: three turns in the second
        user.setWeaponGhost(true);
        watch(ctx, 1, () => false, () => user.setWeaponGhost(false));
      },
    }], cd: 3, swingMul: 1, kbTaken: 0.65, meleeMul: 1.7,
  },
  iceCream: {
    primary: slash(),
    specials: [{
      id: 'mountain', dmg: '7 every 0.3 s',
      desc: 'Fire a snowflake that raises an Ice Mountain where it lands. It hurts anyone touching it and blocks projectiles.',
      fire: (ctx) => iceMountain(ctx, 2.7 - 0.3),
    }], cd: 2.7, meleeMul: 1.2,
  },
  ironHand: {
    primary: shot('Repulsor', 0.42, { speed: 30, r: 0.17, life: 0.6, damage: 0.05, push: 40, style: 'orb', color: '#9ff3ff' }, 'A quick repulsor blast.'),
    specials: ['flame', 'bullet', 'burner'], cd: 2.8, projMul: 0.95, botRange: 5,
  },
  katana: {
    primary: slash({ ...LIGHT, cooldown: 0.3, speed: 27, lunge: 2, desc: 'A clean swing of the blade with the whole arm.' }),
    specials: [{ id: 'dragon', dmg: '6 per bite' }, {
      id: 'dash', dmg: 'melee hits × 1.8',
      desc: 'Flash forward a long way blade-first, slicing through enemies. Ignores gravity, so it can save you from a fall.',
      fire: (ctx) => katanaDash(ctx),
    }], cd: 3, meleeMul: 1.25, botRecover: { use: 'special' },
  },
  lance: {
    primary: poke({ cooldown: 0.45, reach: 1.7, damage: 0.068, push: 55 }),
    specials: [{
      id: 'orb', dmg: '15',
      desc: 'Fire a big electric orb that passes through terrain and paralyses whoever it touches.',
      fire(ctx) { shoot(ctx, { speed: 13, r: 0.5, life: 1.4, damage: hp(15), exact: true, push: 10, style: 'orb', color: '#7fe8ff', terrain: 'pass', blockable: false, reflectable: false, onHit: (p, t) => t.addStatus('stun', 1.6) }); },
    }], cd: 4, swingMul: 0.9, botRange: 3.4, parry: { cooldown: 6, cone: 0.7 },
  },
  laserSword: {
    primary: slash({ ...LIGHT, name: 'Saber Slash', desc: 'A saber slash with the whole arm; consecutive slashes alternate overhead and uppercut.' }),
    specials: [{
      id: 'throw', name: 'Saber Throw', color: '#ff3c3c', tags: ['Damage', 'Skill Shot'], dmg: '22',
      desc: 'Throw the saber in a straight line through fighters until it sticks in terrain. You\'re unarmed until the ability recharges.',
      fire: (ctx) => saberThrow(ctx, 4),
    }],
    cd: 4, reflects: true, deflectMelee: 5, meleeMul: 1.5,
    passiveDesc: 'Deflector: shots that hit the blade fly back as your own, and blocked melee swings hurt their attacker (5 s cooldown).',
  },
  lollipop: {
    primary: slash(),
    specials: [{
      id: 'sticky', dmg: '12 + the throw',
      desc: 'Dash and make the candy sticky. Touch the enemy to glue them on, spin them four times, then hurl them.',
      fire: (ctx) => stickySpin(ctx),
    }], cd: 5, meleeMul: 0.85, onBlock: lollipopShot,
    passiveDesc: 'Sugar Shot: blocking a weapon or shot with the candy fires a big exploding candy ball. 3 s cooldown.',
  },
  // 1.3× the damage since v10.1 (Auto Whip removed)
  nunchucks: { primary: slash({ ...LIGHT, sweep: 4.5 }), specials: [{ id: 'red', dmg: 'melee hits' }], cd: 3, meleeMul: 1.75 * 1.3 },
  pickaxe: {
    primary: slash({ name: 'Pick Swing', cooldown: 0.28, speed: 25, sweep: 4.2, overhead: true, desc: 'A big overhead chop: the arm swings the pick up over your head and drives it down through your aim.' }),
    specials: ['tnt', 'piston', 'stone'], cd: 2, swingMul: 1.15, kbTaken: 0.8, meleeMul: 2.5,
  },
  rapier: {
    primary: poke({ name: 'Lunge', cooldown: 0.35, reach: 1, damage: 0.055, push: 35, lunge: 5 }),
    specials: [{
      id: 'red', dmg: 'melee hits × 2.7',
      desc: 'Stall, then dash blade-first in any direction for extra dash damage.',
      fire(ctx) {
        const { user } = ctx;
        user.addStatus('glide', 0.3);
        user.setVelocity(v2(0, 0));
        user.startAct('pull', 0.3);
        watch(ctx, 0.3, () => { user.setVelocity(v2(0, 0)); return false; }, () => {
          dash(ctx, 27, 1, { dir: user.aim });
          user.startAct('hold', 1, { reach: 1.3 });
          user.boostMul = 1.5;
          watch(ctx, 1, () => false, () => { user.boostMul = 1; });
        });
      },
    }, {
      id: 'green', dmg: '5',
      desc: 'Angle the rapier to parry weapons and projectiles. A parry releases a force field that knocks attackers back.',
      fire(ctx) {
        const { user } = ctx;
        user.addStatus('parry', 1.8, {
          onParry: (pos) => { explode(ctx, pos, { r: 2.4, damage: hp(5), exact: true, push: 65, color: '#3cff6a' }); user.clearStatus('parry'); },
        });
        zone(ctx, { follow: () => user.weaponTip, r: 1.2, life: 1.8, projectiles: (z, p) => { user.statusData.parry?.onParry(p.pos); p.expire('blocked'); }, style: 'ring', color: '#3cff6a' });
      },
    }, {
      id: 'purple', dmg: '15',
      desc: 'Dash so fast it looks like a teleport. Enemies in the path are stunned and launched upward.',
      fire(ctx) {
        const { user, engine } = ctx;
        const from = Vec2.clone(user.center);
        let to = Vec2.add(from, Vec2.mul(ctx.dir, 5));
        const wall = user.rayGround(from, 5, ctx.dir);
        if (wall) to = Vec2.add(from, Vec2.mul(ctx.dir, Math.max(0, wall.dist - 0.6)));
        teleport(user, to);
        engine.slash(from, to, '#b06bff');
        for (const foe of engine.foesOf(user)) {
          const seg = Vec2.sub(to, from);
          const t = Math.max(0, Math.min(1, Vec2.dot(Vec2.sub(foe.center, from), seg) / Math.max(0.01, Vec2.dot(seg, seg))));
          if (Vec2.distance(foe.center, Vec2.add(from, Vec2.mul(seg, t))) < 1.4) {
            engine.damage(foe, hp(15), { attacker: user, dir: v2(ctx.dir.x * 0.3, 1), push: 60, exact: true });
            foe.addStatus('stun', 0.6);
          }
        }
      },
    }], cd: 2.7, meleeMul: 1.25, botRange: 2.8, botRecover: { use: 'special' },
  },
  scythe: { primary: slash({ name: 'Reap', cooldown: 0.45, lunge: 4, speed: 22, sweep: 4.4, desc: 'Reap with the whole arm, the blade hooked back toward you.' }), specials: ['soul'], cd: 4, meleeMul: 2.2, botRange: 2.8 },
  shield: {
    primary: { name: 'Shield Bash', cooldown: 0.7, melee: true, anim: 'thrust', desc: 'Charge behind the shield; a hit stuns for 0.6 s.', fire(ctx) { dash(ctx, 14, 0.24); ctx.user.addStatus('bash', 0.35); ctx.user.startAct('hold', 0.3, { reach: 1.2 }); } },
    // While Enlargement is up (big shield) it sends projectiles back like a saber.
    specials: [{ id: 'green', dmg: 'none (stuns on contact)' }, {
      id: 'pink', dmg: '15',
      desc: 'Throw the shield hard where you aim. It bounces off walls and returns after a hit.',
      fire(ctx) { ctx.user.startAct('throw', 0.22); throwWeapon(ctx, { speed: 34.5, spin: 18, r: 0.6, life: 3, hide: 3, returnAfter: 0.47, returnSpeed: 26, damage: hp(15), exact: true, push: 135, solid: true, bounce: 0.8, terrain: 'bounce', onHit: (p, t) => { p.o.returnAfter = 0; t.addStatus('stun', 0.4); } }); },
    }, {
      id: 'red', dmg: '15',
      desc: 'Send out a wide, rumbling vibration wave (15 damage) that destroys every projectile it passes through.',
      fire(ctx) { shoot(ctx, { speed: 14, r: 1.2, life: 1.2, damage: hp(15), exact: true, push: 70, pierce: true, style: 'wave', color: '#ff6a6a', onProjectile: (p, other) => { other.expire('blocked'); }, blockable: false }); },
    }], cd: 3, kbTaken: 0.8, meleeMul: 1.35, botRange: 1.6, reflects: (user) => user.weaponScale.l > 1.5, reflectLabel: 'REFLECTED!',
  },
  spear: {
    primary: poke({ cooldown: 0.42, reach: 1.4, damage: 0.1, push: 65 }),
    specials: [{
      id: 'throw', name: 'Spear Throw', color: '#3c8cff', tags: ['Damage', 'Skill Shot'], dmg: '16',
      desc: 'Throw the spear hard where you aim. It pierces, then returns; you\'re defenceless until it\'s back.',
      fire: (ctx) => spearThrow(ctx),
    }, {
      id: 'tp', dmg: '18 slam',
      desc: 'Throw the spear and teleport to where it lands, slamming nearby enemies away. Don\'t throw it into water.',
      fire: (ctx) => spearTeleport(ctx),
    }], cd: 3.5, swingMul: 0.95, meleeMul: 1.7, botRange: 3.4, botRecover: { use: 'special' },
  },
  staff: {
    primary: slash({ name: 'Staff Sweep', cooldown: 0.4, speed: 22, sweep: 4.2 }),
    specials: [{
      id: 'expand', dmg: 'melee hits',
      desc: 'The staff grows to a huge reach, pinning enemies. Point it down to vault to safety.',
      fire: (ctx) => staffExpand(ctx),
    }, {
      id: 'clone', name: 'Clone', color: '#ffd23c', tags: ['Summon', 'Damage'], cd: 20, dmg: '¼ of yours',
      desc: 'Summon a clone of yourself for 12 s that fights on its own at a quarter of your damage.',
      requires: (user) => !user.statusData.clone?.alive,
      fire: (ctx) => ctx.engine.spawnClone(ctx.user, { life: 12, level: 2, damage: 0.25 }),
    }], cd: 3, meleeMul: 1.35,
  },
  sword: {
    primary: slash({ cooldown: 0.3 }),
    specials: [{
      id: 'rocket', dmg: 'melee hits × 1.8',
      desc: 'Rocket the way the sword points for 1 s, blade first. It slips through weapons and can impale the enemy.',
      fire: (ctx) => rocketImpulse(ctx),
    }], cd: 2.2, meleeMul: 1.75, botRecover: { use: 'special' },
  },
  yoyo: {
    primary: own(0.5, { anim: 'return', needsWeapon: true, dmg: '6', desc: 'Throw the yoyo on its string (6 damage); it snaps back after a hit.' }),
    specials: [{ id: 'blue', dmg: '6 every 0.25 s' }, {
      id: 'red', dmg: '2 shot, 10 kick',
      desc: 'Shoot the big yoyo. When it hits something, it reels you in for a hard flying kick.',
      fire: (ctx) => yoyoKick(ctx),
    }], cd: 3.2, botRange: 4,
  },

  // Bloodlust set (v23, weapons/bloodlust.js)
  claws: {
    primary: slash({ ...LIGHT, both: true, desc: 'Both claws rake through your aim; consecutive slashes alternate overhead and uppercut.' }),
    specials: [{ id: 'furious', fire: furiousSlashes }, { id: 'pounce', fire: pounce }],
    meleeMul: 1.3, botRange: 1.8,
  },
  cross: {
    primary: poke({ name: 'Jab', cooldown: 0.36, reach: 1.1, damage: 0.0975, push: 50, color: '#ffd23f', desc: 'Jab the cross forward, reaching past its tip.' }),
    specials: [{ id: 'mark', fire: mark }, { id: 'judgement', fire: judgement }],
    meleeMul: 1.2, botRange: 2.6,
  },
  rose: {
    primary: {
      name: 'Spiky Ball', cooldown: 2, anim: 'shoot', dmg: '7.5, then 4.5 per thorn',
      desc: 'Throw a ball of spikes that bursts into 8 thorns on a hit or after a medium distance.',
      fire: (ctx) => { spikyBall(ctx); },
    },
    specials: [{ id: 'rosetty', fire: plantRose }],
    botRange: 6,
  },
  // v35
  bloodMagic: {
    primary: {
      name: 'Blood Bolt', cooldown: 0.45, anim: 'shoot', dmg: '10 (costs you 10, heals you 15 on hit)',
      desc: 'A fast bolt that passes through walls. Costs you 10 HP to cast and heals you 15 on hit.',
      fire: (ctx) => { bloodBolt(ctx); },
    },
    specials: [{ id: 'bloodclot', fire: bloodclot }, { id: 'hemograsp', fire: hemograsp }],
    botRange: 9,
  },
  crimsonStaff: {
    primary: {
      name: 'Crimson Bolt', cooldown: 2, anim: 'shoot', dmg: '5',
      desc: 'An instant bolt across the whole map. Walls stop it.',
      fire: (ctx) => { crimsonBolt(ctx); },
    },
    specials: [{ id: 'bloodpact', fire: bloodpact }, { id: 'siphon', fire: siphon }],
    botRange: 14,
  },

  // Olympus set (v36, weapons/olympus.js)
  javelin: {
    primary: {
      name: 'Spark Bolt', cooldown: 0.6, anim: 'shoot', needsWeapon: true, dmg: '8 (10 in the air), jumps to a second enemy',
      desc: 'A fast bolt of lightning that jumps on to the nearest other enemy. Not while the javelin is thrown.',
      fire: (ctx) => { sparkBolt(ctx); },
    },
    specials: [{ id: 'skyfall', fire: skyfall }, { id: 'thunderclap', fire: thunderclap }],
    // a planted javelin keeps Thunderclap up next, so the second press teleports to it
    nextSpecial: (user) => (user.olympus?.javelin ? 1 : Math.floor(Math.random() * 2)),
    airJumps: 1, botRange: 8,
  },
  medusaShield: {
    primary: lunge({ name: 'Shield Bash', cooldown: 0.5, speed: 8, desc: 'Draw the shield back, then bash forward with it.' }),
    specials: [{ id: 'gaze', fire: gorgonGaze }, { id: 'owl', fire: owlSentinel }],
    kbTaken: 0.85, meleeMul: 1.1, botRange: 1.8,
  },
  sunDisc: {
    primary: {
      name: 'Disc Throw', cooldown: 1, anim: 'return', needsWeapon: true, dmg: '10 out, 5 back',
      desc: 'Throw the disc: it curves back to you, hitting on the way out and on the way back.',
      fire: (ctx) => { discThrow(ctx); },
    },
    specials: [{ id: 'sunbeam', fire: sunbeam }, { id: 'hymn', fire: hymn }],
    botRange: 7,
  },
  moonblades: {
    primary: slash({ ...LIGHT, both: true, desc: 'Both crescents slash through your aim; consecutive slashes alternate overhead and uppercut.' }),
    specials: [{ id: 'hunt', fire: moonlitHunt }, { id: 'snare', fire: crescentSnare }],
    meleeMul: 1.2, botRange: 1.8,
  },
  forgeHammer: {
    primary: slash({ ...HEAVY, name: 'Slam', cooldown: 1, desc: 'A heavy, slow swing of the forge hammer.' }),
    specials: [{ id: 'anvil', fire: anvilDrop }, { id: 'forge', fire: moltenForge }],
    kbTaken: 0.75, swingMul: 0.9, meleeMul: 1.5,
  },
  peacockFan: {
    primary: {
      name: 'Feather Darts', cooldown: 0.7, anim: 'shoot', dmg: '4 per feather, ×3',
      desc: 'Flick a spread of three feather darts.',
      fire: (ctx) => { featherDarts(ctx); },
    },
    specials: [{ id: 'eyes', fire: hundredEyes }, { id: 'pride', fire: peacocksPride }],
    botRange: 6,
  },
  mirror: {
    primary: {
      name: 'Heart Bolt', cooldown: 0.6, anim: 'shoot', dmg: '8',
      desc: 'A heart that gently homes in on the nearest enemy.',
      fire: (ctx) => { heartBolt(ctx); },
    },
    specials: [{ id: 'enchant', fire: enchant }, { id: 'reflection', fire: reflection }],
    botRange: 7,
  },
  goldenSickle: {
    primary: slash({ ...LIGHT, cooldown: 0.36, desc: 'A quick swing of the sickle through your aim; consecutive slashes alternate overhead and uppercut.' }),
    specials: [{ id: 'grain', fire: entanglingGrain }, { id: 'reap', fire: reap }],
    meleeMul: 1.5,
  },
  goblet: {
    primary: {
      name: 'Grape Lob', cooldown: 0.8, anim: 'shoot', dmg: '9 splash',
      desc: 'Lob a bunch of grapes that bursts in a splash of wine.',
      fire: (ctx) => { grapeLob(ctx); },
    },
    specials: [{ id: 'wine', fire: wineFlood }, { id: 'frenzy', fire: maenadFrenzy }],
    primaryCdMul: (user) => (inFrenzy(user) ? 0.7 : 1),
    kbTaken: (user) => (inFrenzy(user) ? 0.7 : 1),
    botRange: 6, botLob: { speed: 15, g: G },
  },

  // Ranged
  armCannon: { primary: own(0.4, { desc: 'A plain cannon bullet.' }), specials: ['red', 'green', 'yellow'], cd: 4.5 },
  bazooka: {
    primary: shot('Rocket', 1.1, {
      speed: 16, r: 0.22, life: 2.5, damage: 0.03, push: 10, style: 'rocket', terrain: 'die', trail: 8, color: '#ff8a3c',
      blast: { r: 2.4, damage: 0.08, push: 110, color: '#ff8a3c', hitsOwner: true, selfPush: 95 },
    }, 'A rocket that explodes on contact. The blast pushes you too without hurting you, so shoot the floor to rocket-jump.'),
    specials: ['banana'], cd: 3.5, botRange: 8,
  },
  bomb: {
    primary: {
      ...shot('Bomb Throw', 1.5, {
        speed: 13, gravity: 1.3, r: 0.32, life: 2.4, solid: true, bounce: 0.3, damage: DMG.min, push: 5, style: 'bomb', color: '#30343e', terrain: 'bounce', minHitSpeed: 3,
        blast: { r: 2.8, damage: 0.075, push: 125, color: '#ffb02e', hitsOwner: true, selfPush: 50 }, onHit: (p) => p.expire('hit'),
      }, 'A heavy bomb with the biggest knockback in the game. It explodes on a hit or when its 2.4 s fuse runs out.'),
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
      name: 'Football Kick', cooldown: 1.5, anim: 'throw', dmg: '10',
      desc: 'Kick the ball toward your aim; it charges on its own, and a fuller charge kicks harder. It rolls around until your next kick is ready.',
      fire(ctx) {
        const { user } = ctx;
        const charge = user.statusData.kickCharge ?? 0;
        user.statusData.kickCharge = 0;
        user.addStatus('hidden', 1.5); // the ball is on the pitch until the next kick is ready
        user.startAct('kick', 0.32, {
          legs: ['shinL'],
          events: [[0.38, () => {
            if (!user.alive) return;
            shoot({ ...ctx, dir: user.aim, tip: user.endPoint('shinL') }, {
              speed: 14 + charge * 3, r: 0.32, gravity: 1.3, solid: true, bounce: 0.7, life: 3.5, damage: hp(10), exact: true, push: 55 + charge * 12, style: 'football', spin: 6, pierce: true, hitEvery: 0.5, terrain: 'bounce', minHitSpeed: 3,
            });
          }]],
        });
      },
    },
    specials: [{
      id: 'net', dmg: '2',
      desc: 'Throw a goal net. Anyone it touches is wrapped up and held for 1.5 s.',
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
      desc: 'Throw the equipped shell. Green skids and bounces, red homes, blue follows your aim and explodes. Each colour lasts 2 throws.',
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
      desc: 'Switch shell colour: green → red → blue. Each lasts 2 throws, then your shell turns grey until you swap.',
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
      name: 'Shuriken Throw', cooldown: 0.55, anim: 'throw', dmg: '4 per tick',
      desc: 'Shurikens pass through objects and stick in enemies, dealing damage over time. Three throws unlock Fireball.',
      fire(ctx) {
        ctx.user.statusData.shurikens = (ctx.user.statusData.shurikens ?? 0) + 1;
        ctx.user.startAct('throw', 0.2);
        shoot(ctx, { speed: 20, r: 0.2, life: 1.6, spin: 25, damage: hp(4), exact: true, push: 25, stick: true, tick: true, hitEvery: 0.6, terrain: 'pass', blockable: false, style: 'shuriken' });
      },
    },
    specials: [{
      id: 'fireball', name: 'Fireball', color: '#ff6a2a', tags: ['Mobility', 'Damage', 'Stun'], cd: 10, dmg: '2 every 0.1 s',
      desc: 'Turn into a fireball for 3 s. Steer it with the move stick to scorch anyone you touch.',
      fire: (ctx) => energyBall(ctx, 'fire'),
    }], botRange: 7,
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
    primary: {
      name: 'Snowball Throw', cooldown: 1.5, anim: 'throw', dmg: '16 + 5 burst',
      desc: 'A heavy snowball that bursts on impact and slows whoever it hits.',
      fire(ctx) {
        const { user } = ctx;
        user.addStatus('hidden', 1.5);
        user.startAct('throw', 0.26, {
          events: [[0.55, () => {
            if (!user.alive) return;
            shoot({ ...ctx, dir: user.aim, tip: user.endPoint('handL') }, { speed: 20, gravity: 1.1, r: 0.3, life: 2, damage: hp(16), exact: true, push: 70, style: 'snowball', blast: { r: 1.2, damage: hp(5), push: 35, color: '#e8f6ff', exact: true }, onHit: (p, t) => t.addStatus('slow', 1.2) });
          }]],
        });
      },
    },
    specials: [{
      id: 'snowman', name: 'Snowman', color: '#bfe9ff', tags: ['Summon', 'Zoning'], dmg: '6 body, 7 snowball',
      desc: 'Build a giant snowman that hops around, bodies anyone close and lobs snowballs at the nearest enemy. One at a time.',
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
  basketball: {
    primary: {
      name: 'Chest Pass', cooldown: 1.5, anim: 'throw', needsWeapon: true, dmg: '11',
      desc: 'Throw a hard bouncing pass. The ball bounces around until your next pass is ready.',
      fire(ctx) {
        const { user } = ctx;
        user.addStatus('hidden', 1.5);
        user.startAct('throw', 0.24, {
          events: [[0.55, () => {
            if (!user.alive) return;
            shoot({ ...ctx, dir: user.aim, tip: user.endPoint('handL') }, { speed: 19, gravity: 1.2, r: 0.3, solid: true, bounce: 0.8, life: 3, damage: hp(11), exact: true, push: 55, pierce: true, hitEvery: 0.5, terrain: 'bounce', minHitSpeed: 3, style: 'weapon', artKey: 'basketball', spin: 8 });
          }]],
        });
      },
    },
    specials: [{
      id: 'green', name: 'Dribble Quake', color: '#3cff6a', tags: ['Burst', 'Knockback', 'AoE'], cd: 2.5, dmg: '15 / 10 / 5',
      desc: 'Aim down to slam the ball into the floor, sending three quake waves rolling out along the ground.',
      requires: (user) => !user.weaponIsHidden,
      fire: (ctx) => dribbleQuake(ctx),
    }, {
      id: 'purple', name: 'Slam Dunk', color: '#b06bff', tags: ['Burst', 'Mobility', 'AoE'], cd: 5, dmg: '20',
      desc: 'Aim anywhere else to home in on the nearest enemy and dunk on them in a large blast.',
      requires: (user) => !user.weaponIsHidden,
      fire: (ctx) => slamDunk(ctx),
    }], meleeMul: 1.4,
    // Aiming down: Dribble Quake. Anything else: Slam Dunk.
    choose: (ctx) => (ctx.dir.y < -0.45 ? 0 : 1),
    chooseDesc: 'Which special fires depends on your aim: Dribble Quake when you aim down, Slam Dunk otherwise. Both need the ball in your hands.',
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


// ---- Melee ability helpers (v10.1) ----------------------------------------------------------------

// Boots: Flying Kick. Feet first in a straight line at a fixed speed (momentum dropped); the first
// fighter, weapon or surface the feet reach explodes for 20 damage.
function flyingKick(ctx) {
  const { user, engine } = ctx;
  const dir = unit(ctx.dir);
  const SPEED = 26, DUR = 0.85;
  user.setVelocity(Vec2.mul(dir, SPEED));
  user.addStatus('glide', DUR);
  user.addStatus('align', DUR, { dir, feet: true });
  user.startAct('kick', DUR, { hold: true });
  const near = (a, b, r) => Vec2.distance(a, b) < r;
  watch(ctx, DUR, (w) => {
    user.setVelocity(Vec2.mul(dir, SPEED));
    const foot = Vec2.mul(Vec2.add(user.endPoint('shinL'), user.endPoint('shinR')), 0.5);
    w.data.at = foot;
    if (w.age < 0.05) return false;
    let hit = !!user.rayGround(foot, 0.55, dir);
    for (const t of engine.foesOf(user)) {
      if (hit) break;
      hit = t.partBodies.some((b) => near(b.getPosition(), foot, 0.75))
        || (!t.weaponIsHidden && t.weaponBodies.some((wb) => near(wb.body.getPosition(), foot, 0.6)) && near(t.weaponTip, foot, 1.6));
    }
    w.data.hit = hit;
    return hit;
  }, (w) => {
    user.clearStatus('align');
    user.clearStatus('glide');
    if (w.data.hit && user.alive) explode(ctx, w.data.at, { r: 2.6, damage: hp(20), push: 170, color: '#ffb02e', exact: true });
  });
}

// Boxing Gloves: Barrage. Both arms hammer back and forth while "stand" fists flicker in front.
function barrage(ctx) {
  const { user, engine } = ctx;
  const DUR = 1.2, EVERY = 0.08;
  const front = (t) => { const d = Vec2.sub(t.center, user.center); return d.length() < 2.8 && Vec2.dot(unit(d), user.aim) > 0.2; };
  let left = false;
  user.addStatus('strike', DUR);
  watch(ctx, DUR, (w, dt) => {
    w.data.t = (w.data.t ?? 0) - dt;
    user.parts.torsoLower.body.applyForceToCenter(Vec2.mul(user.aim, 50), true);
    if (w.data.t > 0) return false;
    w.data.t = EVERY;
    left = !left;
    user.startAct('punch', EVERY * 1.5, { hand: left ? 'handL' : 'handR', reach: 1.45 });
    const shoulder = user.endPoint('armL', 1);
    const base = Math.atan2(user.aim.y, user.aim.x);
    for (let i = 0; i < 3; i++) {
      const a = (Math.random() - 0.5) * 0.9;
      const at = Vec2.add(shoulder, Vec2.mul(rot(user.aim, a), 1 + Math.random() * 1.4));
      engine.addEffect({ kind: 'fist', x: at.x, y: at.y, angle: base + a * 0.4, color: user.color, life: 0.13, max: 0.13 });
    }
    for (const t of engine.foesOf(user)) if (front(t)) engine.damage(t, hp(2), { attacker: user, dir: user.aim, push: 8, src: 'blunt', exact: true });
    return false;
  }, () => {
    for (const t of engine.foesOf(user)) if (front(t)) engine.damage(t, hp(10), { attacker: user, dir: unit(Vec2.add(user.aim, v2(0, 0.3))), push: 110, src: 'blunt', exact: true });
  });
}

// Boxing Gloves: Rocket Gloves. Both gloves fly off side by side and explode on impact.
function rocketGloves(ctx) {
  const { user } = ctx;
  const side = rot(user.aim, Math.PI / 2);
  let left = 2;
  user.addStatus('hidden', 2);
  user.startAct('punch', 0.22, { reach: 1.4 });
  for (const k of [-1, 1]) {
    shoot({ ...ctx, dir: user.aim, tip: Vec2.add(user.endPoint('handL'), Vec2.mul(side, 0.4 * k)) }, {
      speed: 26, r: 0.3, life: 1.1, damage: hp(6), exact: true, push: 40, style: 'weapon', artKey: 'glove', trail: 6, color: '#ff3b3b', terrain: 'die',
      blast: { r: 1.5, damage: hp(10), push: 80, color: '#ff3b3b', exact: true },
      onExpire: () => { if (--left <= 0) user.clearStatus('hidden'); },
    });
  }
}

// Circular Saw: Sawblade Toss. A long throw; the first impact explodes, then it rolls and returns.
function sawToss(ctx) {
  const { user, engine } = ctx;
  const boom = (p) => {
    if (p.boomed) return;
    p.boomed = true;
    explode({ engine, user }, Vec2.clone(p.pos), { r: 1.3, damage: hp(8), push: 70, color: '#ff8a3c', exact: true });
  };
  user.startAct('throw', 0.25);
  throwWeapon(ctx, {
    speed: 34, gravity: 0.35, r: 0.5, spin: 30, solid: true, bounce: 0.2, terrain: 'bounce', life: 4.6, hide: 4.6, returnAfter: 2.2, returnSpeed: 30,
    damage: hp(5), exact: true, push: 40, pierce: true, tick: true, hitEvery: 0.15,
    onHit: (p) => boom(p),
    onTerrain: (p) => { boom(p); },
  });
}

// Katana Dash: the blade is drawn back to the hip, then the fighter flashes forward leaning into it.
function katanaDash(ctx) {
  const { user } = ctx;
  const dir = unit(ctx.dir);
  user.setVelocity(Vec2.mul(dir, -3));
  user.startAct('pull', 0.16);
  watch(ctx, 0.16, () => false, () => {
    user.setVelocity(v2(0, 0));
    dash(ctx, 26, 0.55, { gravity: false, dir });
    user.startAct('hold', 0.55, { reach: 1.3 });
    user.addStatus('align', 0.55, { dir: unit(Vec2.add(dir, v2(0, 1.3))) });
    user.setBodyPhase(true);
    watch(ctx, 0.6, () => false, () => user.setBodyPhase(false));
  });
}

// Laser Sword: Saber Throw. Thrown fast and straight, through fighters and weapons, until it hits
// terrain and sticks. The fighter is unarmed for the whole cooldown.
function saberThrow(ctx, cooldown) {
  const { user } = ctx;
  user.startAct('throw', 0.3, {
    events: [[0.55, () => {
      if (!user.alive) return;
      throwWeapon({ ...ctx, dir: user.aim, tip: user.weaponTip }, {
        speed: 40, spin: 0, w: 2, h: 0.14, life: cooldown - 0.17, hide: cooldown - 0.17, damage: hp(22), exact: true, push: 60,
        pierce: true, hitEvery: 1, blockable: false, reflectable: false, terrain: 'stick', trail: 8, color: '#ff3c3c',
      });
    }]],
  });
}

// Lollipop: Sticky Spin. The candy grabs on tight, spins the victim hard four times, then hurls them.
function stickySpin(ctx) {
  const { user, engine } = ctx;
  dash(ctx, 9, 0.3);
  user.addStatus('sticky', 1.3, {
    onGrab: (target) => {
      user.clearStatus('sticky');
      const t = tether(ctx, { a: { body: user.mainWeaponBody, local: v2(0, -1.75 * WEAPON_LEN) }, b: { body: target.parts.torsoLower.body }, len: 0.1, k: 480, life: 1.4, color: '#ff6bd8' });
      user.spinDir = Math.sign(ctx.dir.x || 1);
      user.addStatus('spin', 1.4, { speed: 27 });
      target.addStatus('stun', 1.4);
      watch(ctx, 1.4, () => false, () => {
        t.kill();
        target.addVelocity(Vec2.mul(user.aim, 30));
        engine.damage(target, hp(12), { attacker: user, dir: user.aim, push: 60, exact: true });
      });
    },
  });
}

// Lollipop passive: blocking a weapon or a shot with the candy fires a big exploding candy ball.
function lollipopShot(user, engine, at) {
  if ((user.lolliReadyAt ?? 0) > engine.time || user.weaponIsHidden) return;
  user.lolliReadyAt = engine.time + 3;
  engine.deferred.push(() => {
    if (!user.alive) return;
    const ctx = { engine, user, dir: Vec2.clone(user.aim), tip: user.weaponTip };
    engine.label(user, at, 'SUGAR SHOT!', '#ff6bd8');
    shoot(ctx, {
      speed: 15, r: 0.42, life: 2, damage: hp(10), exact: true, push: 60, style: 'orb', color: '#ff6bd8', trail: 6,
      blast: { r: 1.8, damage: hp(4), push: 55, color: '#ff6bd8', exact: true },
    });
  });
}

// Spear: Spear Throw. The spear itself flies, then comes back; the fighter is unarmed meanwhile.
function spearThrow(ctx) {
  const { user } = ctx;
  user.startAct('throw', 0.28, {
    events: [[0.55, () => {
      if (!user.alive) return;
      throwWeapon({ ...ctx, dir: user.aim, tip: user.weaponTip }, {
        speed: 32, gravity: 0.35, w: 3, h: 0.14, life: 2.6, hide: 2.6, returnAfter: 0.75, returnSpeed: 30, damage: hp(16), exact: true, push: 70,
        pierce: true, hitEvery: 1, terrain: 'pass', reflectable: false,
      });
    }]],
  });
}

// Spear: Spear Teleport. Lands on a surface or strikes a weapon: the fighter teleports to it.
function spearTeleport(ctx) {
  const { user } = ctx;
  const arrive = (p, pos) => {
    teleport(user, Vec2.add(pos, v2(0, 1.6)));
    explode(ctx, pos, { r: 2.4, damage: hp(18), push: 95, color: '#2ad8c8', exact: true });
    p.expire('landed');
  };
  user.startAct('throw', 0.25);
  throwWeapon(ctx, {
    speed: 22, gravity: 0.5, life: 1.6, hide: 1.6, damage: hp(10), exact: true, push: 50, terrain: 'stop', w: 1.4, h: 0.12, style: 'weapon',
    onTerrain: (p, pos) => { arrive(p, pos); return false; },
    onWeapon: (p, _o, pos) => arrive(p, pos),
    onUpdate: (p) => { if (p.pos.y < ctx.engine.arena.deathY) { teleport(user, p.pos); p.expire('water'); } },
  });
}

// Staff Expansion: the staff grows smoothly to full length, holds, then shrinks back.
function staffExpand(ctx) {
  const { user } = ctx;
  const FULL = 2.3, GROW = 0.22, HOLD = 1.2, SHRINK = 0.22;
  if (ctx.dir.y < -0.5) user.addVelocity(v2(0, 9));
  let last = 1;
  watch(ctx, GROW + HOLD + SHRINK, (w) => {
    const t = w.age;
    const k = t < GROW ? t / GROW : t < GROW + HOLD ? 1 : Math.max(0, 1 - (t - GROW - HOLD) / SHRINK);
    const l = 1 + (FULL - 1) * (k * k * (3 - 2 * k));
    if (Math.abs(l - last) > 0.04) { user.setWeaponScale(l, 1); last = l; }
    return false;
  }, () => user.setWeaponScale(1));
}

// Sword: Rocket Impulse. Momentum dropped, body lined up behind the blade; weapons are slipped
// through for a moment on impact.
function rocketImpulse(ctx) {
  const { user } = ctx;
  const dir = unit(ctx.dir);
  user.setVelocity(v2(0, 0));
  dash(ctx, 16 * 1.3, 1, { gravity: false, dir });
  user.addStatus('align', 1, { dir });
  user.startAct('hold', 1, { reach: 1.3 });
  user.statusData.slipWeapons = 0.25; // engine: a weapon clash during the dash turns the blade ghost briefly
  watch(ctx, 1, () => false, () => { user.statusData.slipWeapons = 0; });
}

// Yoyo: Yoyo Kick. A big yoyo on a string; where it lands, the string reels the fighter in feet
// first for a flying kick.
function yoyoKick(ctx) {
  const { user, engine } = ctx;
  const pull = (pos) => {
    const dir = unit(Vec2.sub(pos, user.center));
    user.setVelocity(Vec2.mul(dir, 22));
    user.addStatus('dash', 0.6);
    user.addStatus('align', 0.6, { dir, feet: true });
    user.startAct('kick', 0.6, { hold: true });
    watch(ctx, 0.6, () => ctx.foe?.alive && Vec2.distance(ctx.foe.center, user.center) < 1.6, () => {
      user.clearStatus('align');
      if (ctx.foe?.alive && Vec2.distance(ctx.foe.center, user.center) < 2) engine.damage(ctx.foe, hp(10), { attacker: user, dir: unit(Vec2.sub(ctx.foe.center, user.center)), push: 150, exact: true });
    });
  };
  user.startAct('throw', 0.22);
  shoot(ctx, {
    speed: 28, r: 0.25 * 1.3, life: 0.7, damage: hp(2), exact: true, push: 5, style: 'weapon', artKey: 'yoyo', string: true, terrain: 'die', blockable: false, reflectable: false,
    onHit: (p) => pull(p.pos), onTerrain: (p, pos) => { pull(pos); p.expire('hit'); return false; },
  });
}


// Basketball: Dribble Quake. The ball is slammed into the floor; where it lands, three quake waves
// roll out both ways one after another (Battle Cats style): 15, 10, then 5 damage.
function dribbleQuake(ctx) {
  const { user, engine } = ctx;
  user.addStatus('hidden', 3);
  user.startAct('punch', 0.2, { reach: 1.3 });
  const WAVES = [15, 10, 5];
  const waves = (pos) => {
    WAVES.forEach((n, i) => engine.timer(0.17 * i, () => {
      const hit = new Set();
      for (const s of [-1, 1]) {
        const at = v2(pos.x + s * (1.3 + i * 1.9), pos.y);
        engine.addEffect({ kind: 'quake', x: at.x, y: at.y, r: 1.2 - i * 0.15, dir: s, color: '#ff8a3c', life: 0.32, max: 0.32 });
        for (const t of engine.foesOf(user)) {
          if (hit.has(t) || !t.partBodies.some((b) => Vec2.distance(b.getPosition(), v2(at.x, at.y + 0.6)) < 1.4)) continue;
          hit.add(t);
          engine.damage(t, hp(n), { attacker: user, dir: v2(s, 0.7), push: 60 - i * 15, exact: true, src: 'blast' });
        }
      }
      engine.sound('boom', v2(pos.x, pos.y), { v: 1.2 - i * 0.3 });
      if (i === WAVES.length - 1) user.clearStatus('hidden');
    }));
  };
  shoot({ ...ctx, dir: v2(ctx.dir.x * 0.15, -1), tip: user.endPoint('handL') }, {
    speed: 24, gravity: 1, r: 0.3, life: 2, damage: 0, push: 0, style: 'weapon', artKey: 'basketball', spin: 10, terrain: 'die', blockable: false, reflectable: false,
    onTerrain: (p, pos) => { waves(pos); p.expire('landed'); return false; },
    onExpire: (p, reason) => { if (reason !== 'landed') user.clearStatus('hidden'); },
  });
}

// Basketball: Slam Dunk. Homes in fast on the enemy nearest the aim, then dunks in a big blast.
function slamDunk(ctx) {
  const { user, engine } = ctx;
  const aim = unit(ctx.dir);
  let target = null, best = Infinity;
  for (const t of engine.foesOf(user)) {
    const d = Vec2.sub(t.center, user.center);
    const along = Vec2.dot(d, aim), off = Math.abs(d.x * aim.y - d.y * aim.x);
    const score = along > 0 ? off + along * 0.15 : 100 + d.length();
    if (score < best) { best = score; target = t; }
  }
  const from = Vec2.clone(user.center);
  const DUR = 0.8;
  user.addStatus('glide', DUR);
  user.startAct('slash', DUR, { side: (target ? Math.sign(target.center.x - from.x) : user.facing) || 1 });
  watch(ctx, DUR, (w) => {
    const goal = target?.alive ? Vec2.add(target.headPos, v2(0, 0.6)) : Vec2.add(from, Vec2.mul(aim, 8));
    const d = Vec2.sub(goal, user.center);
    if (d.length() < 1.3) return true;
    user.setVelocity(Vec2.mul(unit(d), 24));
    return false;
  }, () => {
    user.clearStatus('glide');
    if (!user.alive) return;
    user.setVelocity(v2(0, -6));
    explode(ctx, user.endPoint('handL'), { r: 3.4, damage: hp(20), push: 120, color: '#ff8a3c', exact: true });
  });
}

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
    // 1.5× the old tick (v10.1): 7 damage every 0.3 s
    zone(ctx, { follow: () => w.body.getWorldPoint(v2(0, 0.8 * K)), r: 1.2 * K, life, every: 0.3, damage: hp(6.7), exact: true, push: 25, projectiles: 'destroy', style: 'none' });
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
      sm.data.hop = (sm.data.hop ?? 1.1) - dt;
      sm.data.edge = Math.max(0, (sm.data.edge ?? 0) - dt);
      sm.v = v2(sm.v.x * 0.97, sm.v.y - 14 * dt);
      const ground = user.rayGround(sm.pos, 0.95 * size);
      if (ground && sm.v.y < 0) sm.v = v2(sm.v.x * 0.8, 0);
      const foe = engine.foeOf(user, sm.pos);
      // Is there floor `dx` to the side (where a hop would come down)?
      const floorAt = (dx) => !!user.rayGround(v2(sm.pos.x + dx, sm.pos.y + 0.5), 0.95 * size + 2.5);
      if (ground && sm.data.edge <= 0) {
        // Teetering on a ledge: hop back the other way at once.
        const r = 0.6 * size;
        const side = !floorAt(r) ? 1 : !floorAt(-r) ? -1 : 0;
        if (side) { sm.data.edge = 0.6; sm.data.hop = 1.1; sm.v = v2(-side * 3.5, 6); }
      }
      if (ground && sm.data.hop <= 0) {
        // Hop to keep a good lobbing distance (4–9 units) from the nearest enemy, never off a ledge.
        sm.data.hop = 1.1 + Math.random() * 0.5;
        const dx = foe?.alive ? foe.center.x - sm.pos.x : 0;
        let dir = !foe?.alive ? (Math.random() < 0.5 ? -1 : 1) : Math.abs(dx) > 9 ? Math.sign(dx) : Math.abs(dx) < 4 ? -Math.sign(dx) : Math.random() < 0.5 ? -1 : 1;
        const HOP = 2.4;
        if (!floorAt(dir * HOP)) dir = -dir;
        if (!floorAt(dir * HOP)) dir = 0;
        sm.v = v2(dir * 3.2, 6);
      }
      if (sm.pos.y < engine.arena.deathY) sm.expire();
      sm.data.cd = (sm.data.cd ?? 0) - dt;
      sm.data.throw = (sm.data.throw ?? 1) - dt;
      if (!foe?.alive) return;
      if (sm.data.cd <= 0 && foe.partBodies.some((b) => Vec2.distance(b.getPosition(), sm.pos) < 0.9 * size)) {
        sm.data.cd = 0.8;
        engine.damage(foe, hp(6), { attacker: user, dir: unit(Vec2.sub(foe.center, sm.pos)), push: 70, exact: true });
      }
      const d = Vec2.sub(foe.headPos, sm.pos);
      if (sm.data.throw <= 0 && d.length() < 14) {
        sm.data.throw = 1.5;
        sm.data.arm = 0.3;
        const lift = Math.min(0.7, d.length() * 0.05);
        const dir = unit(v2(d.x, d.y + Math.abs(d.x) * lift));
        shoot({ ...ctx, tip: Vec2.add(sm.pos, v2(Math.sign(d.x) * 0.6 * size, 0.4 * size)), dir }, { speed: 17, gravity: 1, r: 0.3, life: 2, damage: hp(7), exact: true, push: 45, style: 'snowball', onHit: (p, t) => t.addStatus('slow', 0.6) });
      }
      sm.data.arm = Math.max(0, (sm.data.arm ?? 0) - dt);
    },
  });
  s.data.size = size;
  user.statusData.snowman = s;
  engine.spark(pos, '#ffffff', 24, { speed: 6, shape: 'star' });
  return s;
}

// Shuriken: Fireball (the old Dagger Energy Ball). For 3 s the fighter is a steerable ball of fire:
// no gravity, steered by the move stick (fly), passing through other fighters, scorching anyone
// it touches every 0.1 s. Drawn as a fireball (status 'ball').
function energyBall(ctx, style = 'fire') {
  const { user } = ctx;
  const dur = 3;
  user.statusData.shurikens = 0;
  user.addStatus('ball', dur, { style });
  user.addStatus('fly', dur, { speed: 15 });
  user.addStatus('hidden', dur);
  user.setBodyPhase(true);
  user.addVelocity(Vec2.mul(ctx.dir, 10));
  zone(ctx, {
    follow: () => user.center, r: 1.7, life: dur, every: 0.1, damage: hp(2), exact: true, push: 22, status: { stun: 0.15 }, style: 'none',
    onTouch: (z, t) => ctx.engine.spark(t.center, '#ffb02e', 4, { speed: 6, shape: 'streak', life: 0.25 }),
  });
  watch(ctx, dur, (w, dt) => {
    // embers streaming off the fireball
    w.data.t = (w.data.t ?? 0) - dt;
    if (w.data.t <= 0) { w.data.t = 0.05; ctx.engine.spark(user.center, Math.random() < 0.5 ? '#ffb02e' : '#ff5a1f', 2, { speed: 3, life: 0.45, shape: 'dot', gravity: -0.5 }); }
    return !user.alive;
  }, () => user.setBodyPhase(false));
  ctx.engine.sound('special', user.center, { color: '#ff6a2a' });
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
  boomerang: 1.45, flashlight: 1.2, snowball: 1.2, harp: 1.15,
  flail: 1.4, bomb: 1.5, portalGun: 1.4, trident: 1, soap: 1.15, guitar: 1.1,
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
