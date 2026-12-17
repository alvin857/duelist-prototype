import { Vec2 } from 'planck';
import { DMG, barrier, bullet, dash, drive, explode, rot, shoot, summon, teleport, tether, throwWeapon, unit, v2, watch, zone } from '../fx.js';
import { PP } from './shapes.js';
import { CHAR_SCALE, WEAPON_SCALE as WS } from '../constants.js';
import { CUT_LIVE } from '../stickman.js';
import { arrow, plasma } from './ranged.js';
import {
  CRESCENT, arrowRain, axeCrash, blowTornado, chainShield, daggerDash, delayedCut, dropAnchor, flash, floatBeat, gyraSmash, kunaiFan,
  looseChuck, magnetThrow, meditate, megaBomb, nextStone, openUmbrella, orbitNote, ray, shockMerang, snap, soulOrb, tornado, windUp,
} from './tricks.js';
import { bloodBolt, bloodclot, bloodpact, crimsonBolt, furiousSlashes, hemograsp, judgement, mark, plantRose, pounce, siphon, spikyBall } from './bloodlust.js';
import {
  anvilDrop, crescentSnare, discThrow, enchant, entanglingGrain, featherDarts, gorgonGaze, grapeLob, heartBolt, hundredEyes, hymn,
  inFrenzy, maenadFrenzy, moltenForge, moonlitHunt, owlSentinel, peacocksPride, reap, reflection, skyfall, sparkBolt,
  sunbeam, thunderclap, wineFlood,
} from './olympus.js';
import {
  cherryBombs, crunch, hayBale, ketchupSlick, rakeTrap, seedShot, skewer, snapdragon, strangleroot, sunflower, till, tomatoTint,
  tomatoToss, uproot, vineGrapple, vineWhip,
} from './garden.js';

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
// orderDesc (how the specials come up, when the kit has its own rule), parry { cooldown, cone } (Lance: hits from where the weapon points are parried, see engine.js).
// Primary `anim` picks the menu hover animation: slash, thrust, shoot, throw (the weapon itself is
// the projectile) or return (thrown and comes back).

const G = 9.81 * 1.5; // projectile gravity (BODY_GRAVITY_SCALE), for bot lob aiming

// ---- Primary builders ---------------------------------------------------------------------------

// The step that goes with an attack: up to `speed` the way you aim, never on top of a run that's
// already faster, so holding the button doesn't slide you off (v37). In the air it carries you forward
// or down but hardly up (v37).
function stepIn(user, dir, speed) {
  const v = user.parts.torsoLower.body.getLinearVelocity();
  const add = (want, have) => (want * have < 0 ? want : Math.sign(want) * Math.max(0, Math.abs(want) - Math.abs(have)));
  const up = dir.y > 0 && !user.footing ? 0.2 : 1;
  user.addVelocity(v2(add(dir.x * speed, v.x), dir.y > 0 && user.footing ? 0 : add(dir.y * speed * up, v.y)));
}

// Every melee primary is one clear motion (v37): wind up, strike where you aimed, return to guard. It
// hits each enemy once, only during the strike, for a fixed amount (stickman.js beginAttack,
// engine.js stepAttacks).

// Slash: raise the weapon and cut down through the aim. Every swing is the same cut.
// both: the off hand's weapon follows a beat behind (Dual Saber).
function slash({ name = 'Slash', cooldown = 0.4, lunge = 5, both = false, desc } = {}) {
  return {
    name, cooldown, melee: true, both,
    desc: desc ?? 'Raise the weapon and cut down through your aim, stepping in as you do. Hits each enemy once per swing.',
    fire(ctx) {
      const { user } = ctx;
      const side = ctx.dir.x >= 0 ? 1 : -1;
      const dur = Math.max(0.24, Math.min(0.5, cooldown * 0.92));
      user.spinDir = side;
      user.addStatus('swing', dur);
      user.startAct('cut', dur, { side, both, events: [[CUT_LIVE[0], () => { if (lunge) stepIn(user, ctx.dir, lunge); }]] });
      user.beginAttack({ dur, from: CUT_LIVE[0], to: both ? 0.85 : CUT_LIVE[1] + 0.04, hands: both ? ['handL', 'handR'] : ['handL'] });
    },
  };
}
const BOARD_SWING = slash({ name: 'Board Swing' });
const LIGHT = { cooldown: 0.34, lunge: 4 };
const HEAVY = { cooldown: 0.75, lunge: 3 };

// Damage in HP, the number a description quotes; used with `exact: true` (dealt as written).
const hp = (n) => n / 100;

// No primary attack (Boots): the left button does nothing.
const NONE = { name: 'None', none: true, cooldown: 0.3, desc: 'No primary attack: left click does nothing.', fire: () => null };

// Poke: draw the elbow back, then drive the weapon out past arm's length (startAct 'stab'). It hits
// along the whole weapon and `reach` past the tip (spears, lances, rapier, trident).
function poke({ name = 'Thrust', cooldown = 0.5, reach = 1.4, damage = 0.06, push = 45, lunge = 3, color = '#9fd0ff', desc } = {}) {
  return {
    name, cooldown, melee: true, poke: true, damage,
    desc: desc ?? 'Draw the elbow back and thrust straight at your aim, reaching past the tip. Hits each enemy once.',
    fire(ctx) {
      const { user } = ctx;
      user.addStatus('strike', 0.3);
      user.beginAttack({ dur: 0.3, from: 0.36, to: 0.95, reach, damage, push });
      user.startAct('stab', 0.3, {
        events: [[0.4, () => {
          stepIn(user, user.aim, lunge);
          // the streak is only drawn; the sweep along the weapon does the hitting
          shoot({ ...ctx, dir: user.act.aimAt, tip: user.weaponTip }, { speed: 18, w: reach, h: 0.25, life: 0.1, harmless: true, pierce: true, blockable: false, reflectable: false, style: 'thrust', color });
        }]], aimAt: Vec2.clone(ctx.dir),
      });
    },
  };
}

// Jab: alternating punches for weapons worn on both hands: each fist is pulled back to the
// shoulder and thrown out past arm's length (startAct 'punch').
function jab({ name = 'Jab', cooldown = 0.2, desc } = {}) {
  return {
    name, cooldown, melee: true, anim: 'thrust',
    desc: desc ?? 'Left, right, left, right: each punch goes straight at your aim and lands once.',
    fire(ctx) {
      const { user } = ctx;
      user.statusData.jabSide = !user.statusData.jabSide;
      const hand = user.statusData.jabSide ? 'handL' : 'handR';
      const dur = Math.max(0.18, cooldown * 0.95);
      user.startAct('punch', dur, { hand, reach: 1.35 });
      user.addStatus('strike', dur);
      user.beginAttack({ dur, from: 0.3, to: 1, hands: [hand], reach: 0.5 });
      stepIn(user, ctx.dir, 1.5);
    },
  };
}

// Kick: snap both feet toward the aim (Light Wheels).
function kick({ name = 'Kick', cooldown = 0.45, desc } = {}) {
  return {
    name, cooldown, melee: true, anim: 'thrust',
    desc: desc ?? 'Snap both feet toward your aim. Hits each enemy once per kick.',
    fire(ctx) {
      const { user } = ctx;
      user.startAct('kick', 0.32);
      user.addStatus('strike', 0.3);
      user.beginAttack({ dur: 0.32, from: 0.15, to: 0.8, hands: ['shinL'] });
      stepIn(user, ctx.dir, 4.5);
    },
  };
}

// Lunge: elbow drawn back, then a burst forward with the weapon leading (dagger stab, gauntlet
// punch): like a stab, with the whole body behind it.
function lunge({ name = 'Lunge', cooldown = 0.45, speed = 9, desc } = {}) {
  return {
    name, cooldown, melee: true, anim: 'thrust',
    desc: desc ?? 'Draw back, then burst forward with the weapon leading. Hits each enemy once.',
    fire(ctx) {
      const { user } = ctx;
      user.addStatus('strike', 0.32);
      user.startAct('stab', 0.32, { reach: 1.5, events: [[0.35, () => stepIn(user, user.aim, speed)]] });
      user.beginAttack({ dur: 0.32, from: 0.35, to: 1, reach: 0.2 });
    },
  };
}

// A projectile primary.
function shot(name, cooldown, o, desc, dmgs) {
  return { name, cooldown, desc, dmgs, proj: o, fire: (ctx) => { shoot(ctx, o); } };
}

// The weapon's own normal attack (melee/ranged/special.js `primary`) at a new cooldown.
const own = (cooldown, extra = {}) => (def) => ({ ...def.primary, cooldown, ...extra });
// One of the weapon's abilities used as its normal attack.
const ab = (id, cooldown, extra = {}) => (def) => {
  const a = def.abilities.find((x) => x.id === id);
  return { name: a.name, desc: a.desc, dmg: a.dmg, dmgs: a.dmgs, fire: a.fire, requires: a.requires, ...extra, cooldown };
};

// ---- Kits ---------------------------------------------------------------------------------------

const KITS = {
  // Melee
  axe: { primary: slash({ ...HEAVY, cooldown: 0.42 }), specials: [{
    id: 'crash', dmg: '18, up to 30 from a height',
    desc: 'Leap high with the axe overhead, then slam down where you steer. The further you fall, the harder you land: jump off something first.',
    fire: axeCrash,
  }], cd: 3, swingMul: 1, meleeMul: 1.5, botRecover: { use: 'special' } },
  boots: {
    primary: NONE,
    specials: [{
      id: 'kick', name: 'Flying Kick', color: '#ffb02e', tags: ['Burst', 'Mobility', 'Knockback'], dmg: '15',
      desc: 'Fly feet first, steering with your aim. Whatever your feet hit explodes and you spring back off it. Hurt someone and the next kick is ready in 1.8 s, so you can chain them.',
      fire: (ctx) => flyingKick(ctx, { damage: hp(15), chain: 1.8 }),
    }],
    cd: 4.5, botRange: 5, botRecover: { use: 'special' },
  },
  boxingGloves: {
    primary: jab({ desc: 'Left, right, left, right: each punch goes straight at your aim and lands once.' }),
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
    primary: slash({ name: 'Saw Swing', cooldown: 0.3, desc: 'Cut down through your aim. The spinning blade bites again every 0.1 s it stays in someone.' }),
    specials: [{
      id: 'toss', name: 'Sawblade Toss', color: '#ff6a3c', tags: ['Damage', 'Zoning', 'AoE'], dmg: '8 blast, then 5 per grind',
      desc: 'Hurl the spinning saw far. It explodes on its first hit, grinds along floors, then flies back.',
      fire: (ctx) => sawToss(ctx),
    }, {
      id: 'grind', name: 'Grind Rush', color: '#ffb02e', tags: ['Burst', 'Mobility', 'Stun'], dmgs: ({ m }) => m(1.8),
      desc: 'Rocket saw-first, shredding and stunning anyone in the way. Steer with your aim; jump to stop.',
      fire(ctx) {
        const { user, engine } = ctx;
        user.addStatus('bash', 0.95);
        user.startAct('hold', 0.95, { reach: 1.25 });
        drive(ctx, {
          speed: 28, dur: 0.95, turn: 2.2, afterHit: 0.4, onEnd: () => user.clearStatus('bash'),
          step: () => { // sparks where the blade skims the floor
            const g = user.rayGround(user.weaponTip, 1);
            if (g) engine.spark(g.point, '#ffd27a', 2, { speed: 9, dir: 'up', shape: 'streak', life: 0.3 });
            return false;
          },
        });
      },
    }], cd: 2.2, grind: true, meleeMul: 2.05, botRecover: { use: 'special' },
  },
  dagger: {
    primary: lunge({ name: 'Stab', cooldown: 1, speed: 10, desc: 'Draw the dagger back, then lunge forward into one strong stab.' }),
    specials: [{
      id: 'thrust2', name: 'Dagger Dash', cd: 2, tags: ['Burst', 'Mobility'], dmgs: ({ m }) => m(1.8),
      desc: 'Dash forward behind the blade for half a second. If it hits, press again within 2 s for Shadow Step: appear behind that enemy with your next stab ready.',
      fire: daggerDash,
    }],
    meleeMul: 1.6, botRange: 1.6, botRecover: { use: 'special' },
  },
  dualSaber: {
    primary: slash({ ...LIGHT, both: true, desc: 'Cut down through your aim with both sabers, one just after the other.' }),
    specials: [{
      id: 'discharge', name: 'Electric Discharge', color: '#ffe23c', tags: ['Control', 'Stun', 'Spread'], dmg: '4 per bolt',
      desc: 'Fire five bolts of lightning in a tight fan, through walls. Any hit stuns for 1.2 s.',
      fire(ctx) {
        for (const a of [-0.1, -0.05, 0, 0.05, 0.1]) {
          shoot({ ...ctx, dir: rot(ctx.dir, a) }, { speed: 34, w: 2.2, h: 0.14, drawScale: 1.85, life: 0.6, damage: hp(4), exact: true, push: 12, style: 'lightning', color: '#ffe23c', terrain: 'pass', blockable: false, reflectable: false, pierce: true, hitEvery: 1, onHit: (p, t) => t.addStatus('stun', 2.5) });
        }
      },
    }], cd: 3.2, meleeMul: 1.55,
  },
  flail: { primary: { ...slash({ ...HEAVY, cooldown: 0.45 }), needsWeapon: true }, specials: [{
    id: 'windup', name: 'Wind-Up', color: '#b06bff', tags: ['Burst', 'Knockback', 'Skill Shot'], dmg: '5 per pass, 8 to 22 thrown, 5 to 10 slam',
    desc: 'Whirl the ball round you, faster and faster. Press again to let it fly at your aim: the longer the swing, the harder it hits, and it slams into walls and floors. A full swing (1.5 s) pulls you along behind it. Hold on past 2.3 s and you get dizzy.',
    fire: windUp,
  }], cd: 2.6, swingMul: 1, meleeMul: 2.3 },
  hammer: {
    primary: slash({ ...HEAVY, name: 'Crusher', cooldown: 0.5 }),
    specials: [{
      id: 'gyra', dmgs: ({ m }) => `${m(1.5)}, then a 7 to 19 slam`,
      desc: 'Whirl the hammer round three times in 1 s, through walls and weapons, then slam it down where you aim. Every hit of the whirl makes the slam bigger.',
      fire: gyraSmash,
    }], cd: 3, swingMul: 1, kbTaken: 0.65, meleeMul: 1.7,
  },
  iceCream: {
    primary: slash(),
    specials: [{
      id: 'mountain', dmg: '7 every 0.3 s',
      desc: 'Fire a snowflake. An Ice Mountain rises where it lands. It hurts enemies who touch it and stops shots. Hit it yourself to shatter it into shards.',
      fire: (ctx) => iceMountain(ctx, 2.7 - 0.3),
    }], cd: 2.7, meleeMul: 1.2,
  },
  ironHand: {
    primary: shot('Repulsor', 0.42, { speed: 30, r: 0.17, life: 0.6, damage: 0.05, push: 40, style: 'orb', color: '#9ff3ff' }, 'A quick repulsor blast.'),
    specials: ['flame', 'bullet', 'burner'], cd: 2.8, projMul: 0.95, botRange: 5,
  },
  katana: {
    primary: slash({ ...LIGHT, cooldown: 0.3, lunge: 2, desc: 'A quick, clean cut down through your aim.' }),
    specials: [{ id: 'dragon', dmg: '6 per bite' }, {
      id: 'dash', dmgs: ({ m }) => `${m(1.8)}, then 8`,
      desc: 'Dash a long way behind the blade, cutting through enemies. A moment after you stop, everyone you passed is cut again. Jump to stop early.',
      fire: (ctx) => katanaDash(ctx),
    }], cd: 3, meleeMul: 1.45, botRecover: { use: 'special' },
  },
  lance: {
    primary: poke({ cooldown: 0.45, reach: 1.7, damage: 0.068, push: 55 }),
    specials: [{
      id: 'orb', dmg: '15',
      desc: 'Fire a big electric orb through walls. It stuns the enemy it hits for 1.2 s.',
      fire(ctx) { shoot(ctx, { speed: 13, r: 0.5, life: 1.4, damage: hp(15), exact: true, push: 10, style: 'orb', color: '#7fe8ff', terrain: 'pass', blockable: false, reflectable: false, onHit: (p, t) => t.addStatus('stun', 1.6) }); },
    }], cd: 4, swingMul: 0.9, botRange: 3.4, parry: { cooldown: 6, cone: 0.7 },
  },
  laserSword: {
    primary: slash({ ...LIGHT, name: 'Saber Slash', desc: 'A quick cut down through your aim.' }),
    specials: [{
      id: 'throw', name: 'Saber Throw', color: '#ff3c3c', tags: ['Damage', 'Skill Shot'], dmg: '22',
      desc: 'Throw the saber in a straight line, through everyone, until it sticks in a wall. You\'re unarmed for 4 s.',
      fire: (ctx) => saberThrow(ctx, 4),
    }],
    cd: 4, reflects: true, deflectMelee: 5, meleeMul: 1.8,
    passiveDesc: 'Deflector: shots that hit the blade fly back. A melee weapon that hits the blade hurts its owner instead (once every 5 s).',
  },
  lollipop: {
    primary: slash(),
    specials: [{
      id: 'sticky', dmg: '12 + the throw',
      desc: 'Dash with sticky candy. The enemy it touches is glued on, whirled round you three times, then thrown where you aim.',
      fire: (ctx) => stickySpin(ctx),
    }], cd: 5, meleeMul: 0.7, onBlock: lollipopShot,
    passiveDesc: 'Sugar Shot: when the candy stops a weapon or a shot, it fires a big exploding candy ball. Once every 3 s.',
  },
  // 1.3× the damage since v10.1 (Auto Whip removed)
  nunchucks: { primary: slash({ ...LIGHT }), specials: [{
    id: 'red', dmg: 'your swings, 50% more at the far end',
    desc: 'For 4.5 s the chain is nearly five times as long. Hits at the far end of it crack like a whip. You also hop toward your aim.',
    fire: looseChuck,
  }], cd: 3, meleeMul: 1.75 * 1.3, primaryCdMul: (user) => 1 - 0.06 * (user.statusData.flow ?? 0) },
  pickaxe: {
    primary: slash({ name: 'Pick Swing', cooldown: 0.28, desc: 'Raise the pick over your head and chop down through your aim.' }),
    specials: ['tnt', 'piston', 'stone'], cd: 2, swingMul: 1.15, kbTaken: 0.8, meleeMul: 2.2,
  },
  rapier: {
    primary: poke({ name: 'Lunge', cooldown: 0.35, reach: 1, damage: 0.065, push: 35, lunge: 5 }),
    specials: [{
      id: 'red', dmgs: ({ m }) => m(2.7),
      desc: 'Hang still for 0.3 s with the blade drawn back, then dash a long way behind the point.',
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
      desc: 'Guard for 1.8 s. The first weapon or shot to touch the green ring is stopped, a burst knocks enemies away, and your next Lunge is a Riposte for double damage.',
      fire(ctx) {
        const { user } = ctx;
        user.addStatus('parry', 1.8, {
          onParry: (pos) => { explode(ctx, pos, { r: 2.4, damage: hp(5), exact: true, push: 65, color: '#3cff6a' }); user.clearStatus('parry'); user.statusData.riposte = ctx.engine.time + 2.5; },
        });
        zone(ctx, { follow: () => user.weaponTip, r: 1.2, life: 1.8, projectiles: (z, p) => { user.statusData.parry?.onParry(p.pos); p.expire('blocked'); }, style: 'ring', color: '#3cff6a' });
      },
    }, {
      id: 'purple', dmg: '15',
      desc: 'Flash a short way toward your aim. Enemies in the way are stunned for 0.6 s and launched upward.',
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
  scythe: { primary: slash({ name: 'Reap', cooldown: 0.45, lunge: 4, desc: 'A wide reaping cut down through your aim. The blade is at the far end, hooked back toward you.' }), specials: [{
    id: 'soul', dmg: '4 every 0.125 s, up to 6 with 4 souls',
    desc: 'Throw a soul orb, through walls. It hurts enemies it passes, then flies back to you and drags them along. Uses up the souls you\'ve reaped: each makes it bigger and stronger, and heals you 3 if it hits.',
    fire: soulOrb,
  }], cd: 4, meleeMul: 1.95, botRange: 2.8 },
  shield: {
    primary: { name: 'Shield Bash', cooldown: 0.7, melee: true, anim: 'thrust', desc: 'Charge a short way behind the shield. A hit stuns for 0.6 s.', fire(ctx) {
      const { user } = ctx;
      if (user.footing || ctx.dir.y < 0.2) user.setVelocity(Vec2.mul(ctx.dir, 14)); else stepIn(user, ctx.dir, 10);
      user.addStatus('bash', 0.35);
      user.startAct('hold', 0.3, { reach: 1.2 });
      user.beginAttack({ dur: 0.3, from: 0, to: 1, reach: 0.2 });
    } },
    // While Enlargement is up (big shield) it sends projectiles back like a saber.
    specials: [{ id: 'green', dmgs: ({ m }) => m(1) }, {
      id: 'pink', dmg: '15',
      desc: 'Throw the shield. It bounces off walls, stuns the enemy it hits for 0.4 s, and comes back.',
      fire(ctx) { ctx.user.startAct('throw', 0.22); throwWeapon(ctx, { speed: 34.5, spin: 18, r: 0.6, life: 3, hide: 3, returnAfter: 0.47, returnSpeed: 26, damage: hp(15), exact: true, push: 135, solid: true, bounce: 0.8, terrain: 'bounce', onHit: (p, t) => { p.o.returnAfter = 0; t.addStatus('stun', 0.4); } }); },
    }, {
      id: 'red', dmg: '15',
      desc: 'Send out a wide wave that knocks enemies back and destroys every shot it meets.',
      fire(ctx) { shoot(ctx, { speed: 14, r: 1.2, life: 1.2, damage: hp(15), exact: true, push: 70, pierce: true, style: 'wave', color: '#ff6a6a', onProjectile: (p, other) => { other.expire('blocked'); }, blockable: false }); },
    }], cd: 3, kbTaken: 0.8, meleeMul: 1.35, botRange: 1.6, reflects: (user) => user.weaponScale.l > 1.5, reflectLabel: 'REFLECTED!',
  },
  spear: {
    primary: poke({ cooldown: 0.42, reach: 1.4, damage: 0.1, push: 65 }),
    specials: [{
      id: 'throw', name: 'Spear Throw', color: '#3c8cff', tags: ['Damage', 'Skill Shot'], dmg: '16',
      desc: 'Throw the spear through everyone in line, then it flies back. You\'re unarmed until it does.',
      fire: (ctx) => spearThrow(ctx),
    }, {
      id: 'tp', dmg: '4 + 18 blast',
      desc: 'Throw the spear. You teleport to wherever it lands, or to the enemy it hits, with a blast. Don\'t throw it into the void.',
      fire: (ctx) => spearTeleport(ctx),
    }], cd: 3.5, swingMul: 0.95, meleeMul: 1.7, botRange: 3.4, botRecover: { use: 'special' },
  },
  staff: {
    primary: slash({ name: 'Staff Sweep', cooldown: 0.4 }),
    specials: [{
      id: 'expand', dmgs: ({ m }) => m(1),
      desc: 'The staff grows to more than twice its length for 1.6 s; hold it on enemies or swing it. Aim down as you use it to jump up.',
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
      id: 'rocket', dmgs: ({ m }) => `${m(1.8)}, 9 crescent`,
      desc: 'Rocket forward behind the blade for up to 1 s, steering with your aim. Press again on the way to stop short and cut a crescent of light at your aim.',
      fire: (ctx) => rocketImpulse(ctx),
    }], cd: 2.2, meleeMul: 1.15, botRecover: { use: 'special' },
  },
  yoyo: {
    primary: own(0.5, { anim: 'return', needsWeapon: true, dmg: '6', desc: 'Throw the yoyo on its string. It snaps back when it hits, or at the end of the string.' }),
    specials: [{ id: 'blue', dmg: '6 every 0.25 s' }, {
      id: 'red', dmg: '2 shot, 10 kick',
      desc: 'Throw the yoyo. When it catches a wall or an enemy it reels you in, feet first, for a hard kick.',
      fire: (ctx) => yoyoKick(ctx),
    }], cd: 3.2, botRange: 4,
  },

  // Bloodlust set (v23, weapons/bloodlust.js)
  claws: {
    primary: slash({ ...LIGHT, both: true, desc: 'Rake down through your aim with both claws, one just after the other.' }),
    specials: [{ id: 'furious', fire: furiousSlashes }, { id: 'pounce', fire: pounce }],
    meleeMul: 1.1, botRange: 1.8,
  },
  cross: {
    primary: poke({ name: 'Jab', cooldown: 0.36, reach: 1.1, damage: 0.11, push: 50, color: '#ffd23f', desc: 'Jab the cross forward, reaching past its tip.' }),
    specials: [{ id: 'mark', fire: mark }, { id: 'judgement', fire: judgement }],
    meleeMul: 1.2, botRange: 2.6,
  },
  rose: {
    primary: {
      name: 'Spiky Ball', cooldown: 1.5, anim: 'shoot', dmg: '11, then 6 per thorn',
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
      name: 'Crimson Bolt', cooldown: 2, anim: 'shoot', dmg: '8',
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
    kbTaken: 0.85, meleeMul: 1.35, botRange: 1.8,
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
    primary: slash({ ...LIGHT, both: true, desc: 'Cut down through your aim with both crescents, one just after the other.' }),
    specials: [{ id: 'hunt', fire: moonlitHunt }, { id: 'snare', fire: crescentSnare }],
    meleeMul: 1.2, botRange: 1.8,
  },
  forgeHammer: {
    primary: slash({ ...HEAVY, name: 'Slam', cooldown: 1, desc: 'Raise the hammer and bring it down through your aim. Slow, but hard.' }),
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
    primary: slash({ ...LIGHT, cooldown: 0.36, desc: 'A quick cut of the sickle down through your aim.' }),
    specials: [{ id: 'grain', fire: entanglingGrain }, { id: 'reap', fire: reap }],
    meleeMul: 1.5,
  },
  goblet: {
    primary: {
      name: 'Grape Lob', cooldown: 0.8, anim: 'shoot', dmg: '11 splash',
      desc: 'Lob a bunch of grapes that bursts in a splash of wine.',
      fire: (ctx) => { grapeLob(ctx); },
    },
    specials: [{ id: 'wine', fire: wineFlood }, { id: 'frenzy', fire: maenadFrenzy }],
    primaryCdMul: (user) => (inFrenzy(user) ? 0.7 : 1),
    kbTaken: (user) => (inFrenzy(user) ? 0.7 : 1),
    botRange: 6, botLob: { speed: 15, g: G },
  },

  // Garden set (v37, weapons/garden.js; the Shovel's kit is with the originals below)
  seed: {
    primary: {
      name: 'Seed Shot', cooldown: 0.4, anim: 'shoot', dmg: '8',
      desc: 'A quick seed. One that lands on the ground takes root.',
      fire: (ctx) => { seedShot(ctx); },
    },
    specials: [{ id: 'sunflower', fire: sunflower }, { id: 'snapdragon', fire: snapdragon }],
    botRange: 6, botLob: { speed: 27, g: G * 0.45 },
  },
  pitchfork: {
    primary: poke({ name: 'Jab', cooldown: 0.46, reach: 1.5, damage: 0.085, push: 45, color: '#ffd98a', desc: 'Jab the tines forward, reaching past their tips.' }),
    specials: [{ id: 'skewer', fire: skewer }, { id: 'hay', fire: hayBale }],
    swingMul: 0.95, botRange: 3.4,
  },
  rake: {
    primary: slash({ name: 'Rake', cooldown: 0.42, desc: 'Bring the rake down through your aim, pulling enemies toward you.' }),
    specials: [{ id: 'trap', fire: rakeTrap }, { id: 'till', fire: till }],
    meleeMul: 1.75, botRange: 2.8,
  },
  carrot: {
    primary: poke({ name: 'Carrot Stab', cooldown: 0.36, reach: 1.2, damage: 0.085, push: 38, lunge: 4, color: '#ffb06a', desc: 'A quick stab with a step in.' }),
    specials: [{ id: 'crunch', fire: crunch }, { id: 'uproot', fire: uproot }],
    meleeMul: 1.4, botRange: 2.6,
  },
  tomato: {
    primary: {
      name: 'Tomato Toss', cooldown: 0.75, anim: 'throw', dmg: '9 splash (18 ripe)',
      desc: 'Lob a tomato that splats on whatever it hits.',
      fire: (ctx) => { tomatoToss(ctx); },
    },
    specials: [{ id: 'ketchup', fire: ketchupSlick }, { id: 'cherry', fire: cherryBombs }],
    tint: tomatoTint, botRange: 6, botLob: { speed: 18, g: G * 0.9 },
  },
  vines: {
    primary: {
      name: 'Vine Whip', cooldown: 0.5, anim: 'thrust', dmg: '8',
      desc: 'Lash a vine straight out at medium range, through every enemy in line. Walls stop it.',
      fire: (ctx) => { vineWhip(ctx); },
    },
    specials: [{ id: 'grapple', fire: vineGrapple }, { id: 'strangle', fire: strangleroot }],
    botRange: 4,
  },

  // Ranged
  armCannon: { primary: own(0.4, { desc: 'A plain cannon bullet.', dmgs: ({ s }) => s(DMG.med) }), specials: ['red', 'green', 'yellow'], cd: 4.5 },
  bazooka: {
    primary: shot('Rocket', 1.1, {
      speed: 16, r: 0.22, life: 2.5, damage: 0.03, push: 10, style: 'rocket', terrain: 'die', trail: 8, color: '#ff8a3c',
      blast: { r: 2.4, damage: 0.08, push: 110, color: '#ff8a3c', hitsOwner: true, selfPush: 95 },
    }, 'A rocket that explodes on contact. The blast pushes you too without hurting you, so shoot the floor to rocket-jump.', ({ a, s }) => `${s(0.03)} + ${a(0.08)} blast`),
    specials: ['banana'], cd: 3.5, botRange: 8,
  },
  bomb: {
    primary: {
      ...shot('Bomb Throw', 1.5, {
        speed: 13, gravity: 1.3, r: 0.32, life: 2.4, solid: true, bounce: 0.3, damage: DMG.min, push: 5, style: 'bomb', color: '#30343e', terrain: 'bounce', minHitSpeed: 3,
        blast: { r: 2.8, damage: 0.075, push: 125, color: '#ffb02e', hitsOwner: true, selfPush: 50 }, onHit: (p) => p.expire('hit'),
      }, 'A heavy bomb with the biggest knockback in the game. It explodes on a hit or when its 2.4 s fuse runs out.', ({ a, s }) => `${s(DMG.min)} + ${a(0.075)} blast`),
      anim: 'throw',
    },
    specials: [{
      id: 'mega', name: 'Mega Bomb', color: '#3cc8ff', tags: ['Burst', 'Knockback', 'AoE'],
      desc: 'Throw a big blue bomb that goes off after 3 s, with a huge blast. Press again to set it off whenever you like. It pushes you too, without hurting you, so you can ride it.',
        dmgs: ({ a }) => `${a(0.165)}`,
      fire: megaBomb,
    }], cd: 6, botRange: 6, botLob: { speed: 13, g: G * 1.3 },
  },
  boomerang: { primary: own(0.5, { anim: 'return', needsWeapon: true, desc: 'Throw the boomerang; it comes back to you. Head hits deal 3 extra, leg hits pop the enemy up.', dmgs: ({ raw }) => `${raw(0.07)} each way` }), specials: [{
    id: 'shock', cd: 4, requires: null, tags: ['Knockback', 'Poke', 'Skill Shot'],
    desc: 'Throw a giant boomerang that lets off a shockwave every 0.35 s. Press again while it\'s out to bend its flight toward your aim.',
    fire: shockMerang,
  }], projMul: 1.25, botRange: 6 },
  bow: { primary: own(0.7, { desc: 'An arrow that falls with distance and knocks back hard.', dmgs: ({ s }) => s(0.137) }), specials: [{
    id: 'rain', tags: ['Zoning', 'AoE', 'Damage'], dmg: '7 per arrow, ×9',
    desc: 'Fire a volley into the sky. After 0.6 s nine arrows rain down on the spot you aimed at.',
    dmgs: null, fire: arrowRain,
  }], cd: 4, botRange: 8, botLob: { speed: 22, g: G * 0.35 } },
  cards: {
    primary: { anim: 'throw', ...shot('Card Throw', 1, { speed: 20, gravity: 0.3, w: 0.3, h: 0.2, life: 2, damage: 0.068, push: 28, style: 'card', color: '#ffffff' }, 'Throw a plain playing card. It falls a little with distance.') },
    specials: ['red', 'pink', 'green'], cd: 2.5, projMul: 1.15, botRange: 7,
  },
  crossbow: {
    primary: { name: 'Bolt', cooldown: 0.7, desc: 'A fast, flat, heavy bolt.', dmgs: ({ s }) => s(0.11), fire: (ctx) => { arrow(ctx, { speed: 32, gravity: 0.15, damage: 0.11, push: 80 }); } },
    specials: ['red', 'purple'], cd: 3.5, projMul: 1.15, botRange: 8, botLob: { speed: 32, g: G * 0.15 },
  },
  fan: {
    primary: {
      name: 'Gust', cooldown: 1, desc: 'Sweep the fan to send a semicircle of wind that passes through walls and blows away everyone it touches.', dmgs: ({ s }) => s(0.05),
      fire: (ctx) => gust(ctx),
    },
    specials: [{
      id: 'red', dmgs: ({ a }) => `${a(DMG.min)} every 0.3 s, more than double in a gale`,
      desc: 'Summon a tornado for 4 s. It chases the nearest enemy through walls, and lifts and spins whoever it catches. Blow it with a Gust and it becomes a gale that tears off that way.',
      fire: tornado,
    }], cd: 3.5, botRange: 5,
  },
  flashlight: {
    primary: {
      name: 'Beam', cooldown: 0.5, desc: 'A short burst of hot light, through every enemy in line.', dmgs: ({ raw }) => raw(0.055),
      fire(ctx) { shoot(ctx, { speed: 40, w: 1.2, h: 0.12, life: 0.2, damage: 0.055, push: 24, pierce: true, style: 'thrust', color: '#fff7a0' }); },
    },
    specials: [{
      id: 'flash', dmg: '6', dmgs: null,
      desc: 'Shine a flickering cone of light at your aim for 3.2 s, through walls. Keep it on an enemy for three flickers in a row (0.75 s) and they\'re blinded: stunned for 1.2 s.',
      fire: flash,
    }, 'laser'], cd: 4, botRange: 5,
  },
  football: {
    primary: {
      name: 'Football Kick', cooldown: 1.5, anim: 'throw', dmg: '13',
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
              speed: 14 + charge * 3, r: 0.32, gravity: 1.3, solid: true, bounce: 0.7, life: 3.5, damage: hp(13), exact: true, push: 55 + charge * 12, style: 'football', spin: 6, pierce: true, hitEvery: 0.5, terrain: 'bounce', minHitSpeed: 3,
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
      name: 'Shot', cooldown: 0.5, desc: 'Hold to fire: one fast bullet every 0.5 s. Every fifth is a heavy round that goes through everyone in line.', dmgs: ({ s }) => `${s(0.07)}, heavy ${s(0.12)}`,
      fire(ctx) {
        const sd = ctx.user.statusData;
        sd.rounds = ((sd.rounds ?? 0) + 1) % 5;
        if (sd.rounds) { bullet(ctx, { speed: 36, damage: 0.07, push: 32, dir: rot(ctx.dir, (Math.random() - 0.5) * 0.05) }); return; }
        bullet(ctx, { speed: 44, r: 0.15, damage: 0.12, push: 85, pierce: true, hitEvery: 2, color: '#ffb02e', trail: 8 });
        ctx.user.addVelocity(Vec2.mul(ctx.dir, -3));
        ctx.engine.spark(ctx.user.weaponTip, '#ffb02e', 10, { speed: 8, shape: 'streak', life: 0.25 });
      },
    },
    specials: [{
      id: 'shotgun', cd: 3,
      fire(ctx) { spreadShot(ctx); },
    }], projMul: 1.15, botRange: 7,
  },
  kunai: {
    primary: own(0.95, { anim: 'throw', desc: 'Throw one kunai, then two, then three. One in each throw carries burning paper and explodes.', dmgs: ({ a, s }) => `${s(DMG.med)} each, ${a(DMG.low)} blast` }),
    specials: [{
      id: 'fan', name: 'Kunai Fan', color: '#ff3c3c', tags: ['Burst', 'Spread'],
      desc: 'Throw five burning kunai in a fan. Each sticks to what it hits and explodes. Press again before they do to teleport to the one nearest your aim.',
        dmgs: ({ a, s }) => `${s(DMG.med)} + ${a(DMG.low)} blast, each`,
      fire: kunaiFan,
    }], cd: 6, projMul: 0.72, botRange: 7,
  },
  laptop: {
    primary: shot('Data Bolt', 0.45, { speed: 22, r: 0.14, life: 0.8, damage: 0.04, push: 20, style: 'orb', color: '#7fe8ff' }, 'A quick bolt from the screen.'),
    specials: ['red', 'green', 'purple'], cd: 4, botRange: 6,
  },
  plasmaGuns: { primary: own(0.38, { desc: 'Short-range plasma that passes through walls and knocks back hard.', dmgs: ({ s }) => s(0.06) }), specials: [{
    id: 'red', tags: ['Damage', 'Poke', 'Mobility'],
    desc: 'Fire 8 quick, longer-range shots at your aim, on the move. The recoil is strong: in the air, aim down to fly.',
    fire: rapidFire,
  }, 'green'], cd: 4, projMul: 0.9, botRange: 4.5 },
  shell: {
    primary: {
      name: 'Shell Throw', cooldown: 1.5, anim: 'throw',
      desc: 'Throw the equipped shell. Green skids and bounces, red homes, blue follows your aim and explodes. Each colour lasts 2 throws.',
      dmgs: ({ s, a }) => `${s(0.08)} green, ${s(0.075)} red, ${s(0.05)} + ${a(0.08)} blast blue`,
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
      desc: 'Turn into a fireball for 3 s and fly with your movement keys, burning everyone you pass through.',
      fire: (ctx) => energyBall(ctx, 'fire'),
    }], botRange: 7,
  },
  slingshot: {
    primary: shot('Pebble', 0.35, { speed: 22, gravity: 0.4, r: 0.12, life: 2, damage: 0.1, push: 42, style: 'pebble' }, 'A quick pebble that hits hard.'),
    specials: ['purple', 'red', 'green'], cd: 3, botRange: 7, botLob: { speed: 22, g: G * 0.4 },
  },
  sniper: {
    primary: own(1.6, { desc: 'A ricocheting, very fast bullet with the highest per-shot damage. A headshot reloads it at once.', dmgs: ({ a, s }) => `${s(0.33)} (${s(0.33) + a(0.12)} to the head)` }),
    specials: [{
      id: 'recoil', name: 'Recoil Blast', color: '#ffe23c', tags: ['Mobility', 'Knockback'],
      desc: 'A blast from the barrel that shoves enemies in front of you away and launches you backward.',
        dmgs: ({ a }) => `${a(0.04)}`,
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
    primary: shot('Spark', 0.5, { speed: 30, r: 0.15, life: 0.6, damage: 0.045, push: 15, style: 'lightning', color: '#ffe23c', onHit: (p, t) => t.addStatus('stun', 0.15) }, 'A fast, short-range bolt that stuns for an instant.'),
    specials: ['yellow', 'blue'], cd: 4.5, botRange: 7,
  },

  // Special
  anchor: { primary: { ...slash({ ...HEAVY, cooldown: 0.65 }), needsWeapon: true }, specials: ['red', {
    id: 'green', tags: ['Defense', 'Counter', 'AoE'], dmg: '7, plus 3 per shot stopped', dmgs: null,
    desc: 'Chains circle you for 6 s and stop the next 6 enemy shots. Press again to lash them out at everyone near, harder for every shot they\'ve stopped.',
    fire: chainShield,
  }, {
    id: 'drop', name: 'Drop Anchor', color: '#b06bff', tags: ['Control', 'Pull', 'Zoning'], dmg: '6 + 4 chained + 14 haul', dmgs: null,
    desc: 'Throw the anchor. It bites into the ground for 2.8 s and chains up every enemy who comes near, so they can\'t get away. Press again to haul them all in with a crash. If nobody is caught, it hauls you to the anchor.',
    fire: dropAnchor,
  }], cd: 3.5, swingMul: 0.85, meleeMul: 1.25 },
  atom: {
    primary: shot('Electron', 0.4, { speed: 24, r: 0.16, life: 0.8, damage: 0.08, push: 35, style: 'orb', color: '#ff6bd8' }, 'Fire a small electron.'),
    specials: [{
      id: 'green', desc: 'Fire a green orb. The enemy it hits shrinks for 5 s and takes more damage. It also shrinks shots. Hit an enlarged enemy and they split: Fission, a big blast.',
      dmgs: ({ s }) => `${s(DMG.min)}, 24 Fission`, fire: ray('shrink', 'enlarge'),
    }, {
      id: 'red', desc: 'Fire a red orb. The enemy it hits grows for 5 s, which makes them easier to hit. Hit a shrunk enemy and they split: Fission, a big blast.',
      dmgs: ({ s }) => `${s(DMG.low)}, 24 Fission`, fire: ray('enlarge', 'shrink'),
    }, { id: 'pink', dmg: '4 every 0.4 s', dmgs: null, fire: meditate }], cd: 3.5, meleeMul: 1.5, botRange: 6,
  },
  basketball: {
    primary: {
      name: 'Chest Pass', cooldown: 1.5, anim: 'throw', needsWeapon: true, dmg: '13',
      desc: 'Throw a hard bouncing pass. The ball bounces around until your next pass is ready.',
      fire(ctx) {
        const { user } = ctx;
        user.addStatus('hidden', 1.5);
        user.startAct('throw', 0.24, {
          events: [[0.55, () => {
            if (!user.alive) return;
            shoot({ ...ctx, dir: user.aim, tip: user.endPoint('handL') }, { speed: 19, gravity: 1.2, r: 0.3, solid: true, bounce: 0.8, life: 3, damage: hp(13), exact: true, push: 55, pierce: true, hitEvery: 0.5, terrain: 'bounce', minHitSpeed: 3, style: 'weapon', artKey: 'basketball', spin: 8 });
          }]],
        });
      },
    },
    specials: [{
      id: 'green', name: 'Dribble Quake', color: '#3cff6a', tags: ['Burst', 'Knockback', 'AoE'], cd: 2.5, dmg: '15 / 10 / 5',
      desc: 'When you aim down: slam the ball into the floor and send three waves out along the ground.',
      requires: (user) => !user.weaponIsHidden,
      fire: (ctx) => dribbleQuake(ctx),
    }, {
      id: 'purple', name: 'Slam Dunk', color: '#b06bff', tags: ['Burst', 'Mobility', 'AoE'], cd: 5, dmg: '20',
      desc: 'When you aim anywhere else: leap at the nearest enemy and dunk on them in a large blast.',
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
      desc: 'A heavy hook that drags the enemy it hits to you, then slams them and stuns them for 0.8 s.',
        dmgs: ({ a, s }) => `${s(0.03)} + ${a(0.12)} slam`,
      fire: (ctx) => yank(ctx),
    }], cd: 5, meleeMul: 0.6, botRange: 5, botRecover: { use: 'primary' },
  },
  gauntlet: { primary: lunge({ name: 'Gauntlet Punch', cooldown: 0.4, speed: 8, desc: 'Draw the fist back, then lunge forward into a heavy punch.' }), specials: ['red', 'orange', 'green', 'purple', 'blue', {
    id: 'snap', name: 'The Snap', color: '#ffd23f', tags: ['Burst', 'AoE'], dmg: 'half their health (35 at most)',
    desc: 'Your reward for using all five stones. Raise the fist for half a second, then snap: every enemy loses half the health they have left, wherever they are. A stun stops it.',
    fire: snap,
  }], cd: 4, botRange: 1.8, nextSpecial: nextStone, orderDesc: 'The five stones come up in a random order, each once. Then comes The Snap.' },
  guitar: { primary: slash({ name: 'Riff Swing', cooldown: 0.35 }), specials: ['red', {
    id: 'green', dmgs: ({ a }) => `${a(DMG.min)} every 0.4 s, 8 to 18 drop`,
    desc: 'For 2.5 s green notes lift you and every enemy near you into the air. Press again to Drop the Beat: they\'re slammed to the floor, harder the higher they were.',
    fire: floatBeat,
  }, 'pink'], cd: 3.5, meleeMul: 1.9 },
  harp: {
    primary: shot('Note', 0.45, { speed: 18, r: 0.18, life: 1, damage: 0.04, push: 20, style: 'note', color: '#ffd23c' }, 'Pluck a single note.'),
    specials: ['red', {
      id: 'green', tags: ['Defense', 'Damage', 'Skill Shot'], dmgs: ({ s }) => `${s(0.083)} per hit, 8 to 16 thrown`,
      desc: 'A note circles you for 5 s, wider and wider. It hurts enemies and destroys shots it meets. Press again to fling it at your aim: the longer it has circled, the harder it hits.',
      fire: orbitNote,
    }, 'purple'], cd: 3.5, botRange: 6,
  },
  hoverboard: {
    primary: {
      ...BOARD_SWING,
      desc: 'On foot: swing the board down through your aim. While flying: a short burst of speed where you aim, to ram people.',
      fire(ctx) {
        const { user } = ctx;
        if (!user.has('hover')) return BOARD_SWING.fire(ctx);
        user.statusData.ram = 0.25;
        user.statusData.ramDir = Vec2.clone(ctx.dir);
        return { cooldown: 0.7 };
      },
    },
    specials: [{
      id: 'ride', name: 'Flight', color: '#3cd8ff', tags: ['Mobility', 'Damage'], dmgs: ({ raw }) => `10 per ram, ${raw(DMG.high)} board throw`,
      desc: 'Step onto the board and fly: steer with your movement keys in any direction, for up to 3 s. Flying into an enemy rams them. Use it again in the air to kick the board away at your aim.',
      requires: (user) => user.has('hover') || (user.statusData.bar ?? 1) > 0.3,
      fire(ctx) {
        const { user } = ctx;
        const def = user.weapon;
        if (user.has('hover')) { def.abilities.find((a) => a.id === 'throw').fire(ctx); return { cooldown: 3.5 }; }
        def.abilities.find((a) => a.id === 'flight').fire(ctx);
        return { cooldown: 0.6 };
      },
    }], cd: 1, meleeMul: 1.25,
    botSpecial: (me, dist) => (me.has('hover') ? dist < 5.5 : dist > 6.5), // ride over, then kick the board at them
   
  },
  lantern: {
    primary: shot('Wisp', 0.6, { speed: 14, r: 0.22, life: 1, damage: 0.06, push: 25, style: 'flame', color: '#ff9a2a', pierce: true }, 'A slow flickering wisp that passes through enemies.'),
    specials: ['purple', 'green', 'red'], cd: 4, projMul: 1.35, botRange: 6,
  },
  lightWheels: {
    primary: kick({ name: 'Wheel Kick', cooldown: 0.4 }),
    specials: [{
      id: 'turbo', name: 'Wheelie Mode', color: '#3cd8ff', tags: ['Mobility', 'Damage'],
      desc: 'Drop onto your wheels and drive for 4 s: you\'re faster, and everything your wheels hit takes double damage. Press again to launch off them into a flying kick.',
        dmgs: ({ m }) => `${m(2)} per hit, 16 kick`,
      fire(ctx) {
        const { user } = ctx;
        user.addStatus('car', 4);
        dash(ctx, 14, 0.3);
        return { recast: { name: 'Launch', life: 4, delay: 0.4, cooldown: 2.5, ended: () => !user.has('car'), fire: (c) => { user.clearStatus('car'); flyingKick(c, { damage: hp(16) }); } } };
      },
    }], cd: 5, meleeMul: 0.9, botRange: 1.8,
  },
  magnet: {
    primary: slash({ cooldown: 0.35 }),
    specials: ['green', 'purple', {
      // The magnet is back in your hand after 2 s; the field stays for 4.
      id: 'red', dmgs: ({ a, s }) => `${s(DMG.low)}, ${a(DMG.low * 0.8)} every 0.4 s, 10 repel`,
      desc: 'Throw the magnet. Where it lands it drags enemies in for 4 s. Press again to swap its poles and blast them all away.',
      fire: magnetThrow,
    }], cd: 3.5, meleeMul: 1.7,
  },
  paintBrush: {
    primary: slash({ name: 'Brush Stroke', cooldown: 0.35 }),
    specials: [{
      id: 'splash', name: 'Paint Splash', color: '#ff3c8c', tags: ['Spread', 'Slow'],
      desc: 'Flick five blobs of sticky paint in a fan. Each one that hits slows for 1 s.',
        dmgs: ({ s }) => `${s(0.045)} per blob`,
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
  shovel: { primary: slash({ name: 'Dig', cooldown: 0.32 }), specials: [{ id: 'red', cd: 2.2 }, { id: 'purple', cd: 3 }, { id: 'burrow', cd: 3.5 }], meleeMul: 1.5 },
  snowflake: {
    primary: shot('Ice Shard', 0.45, { speed: 22, w: 0.5, h: 0.12, life: 0.9, damage: 0.04, push: 20, style: 'icespike', color: '#bff4ff', onHit: (p, t) => t.addStatus('slow', 0.8) }, 'A shard of ice that briefly slows.'),
    specials: ['spikes'], cd: 3, botRange: 6,
  },
  soap: {
    primary: shot('Bubble', 0.5, { speed: 9, r: 0.3, life: 1.5, damage: 0.03, push: 30, style: 'bubble', color: '#bfe9ff' }, 'A slow, pushy bubble.'),
    specials: ['red', 'green', 'purple'], cd: 4, projMul: 1.6, botRange: 4,
  },
  spring: { primary: ab('red', 0.7, { anim: 'return' }), specials: ['green', 'purple'], cd: 3, botRange: 3.5 },
  trident: { primary: poke({ cooldown: 0.42, reach: 1.5, damage: 0.085, push: 55, color: '#7fc8ff' }), specials: ['red', 'blue', 'purple'], cd: 3, projMul: 1.3, swingMul: 0.95, meleeMul: 1.2, botRange: 3.2 },
  umbrella: { primary: slash({ name: 'Canopy Swing', cooldown: 0.35 }), specials: ['red', 'green', {
    id: 'pink', tags: ['Defense', 'Push', 'Counter'], dmgs: ({ a }) => `${a(DMG.min)} every 0.3 s, then 13 to 28`,
    desc: 'Open the umbrella wide at your aim for 2.5 s. It stops shots and shoves enemies back. Press again to snap it shut in a Cloudburst: a wave that hits harder for every shot you stopped.',
    fire: openUmbrella,
  }], cd: 3.5, meleeMul: 1.6 },
  wrench: { primary: slash({ name: 'Wrench Swing', cooldown: 0.35 }), specials: ['turret'], cd: 2.5, meleeMul: 1.7 },
};


// ---- Melee ability helpers (v10.1) ----------------------------------------------------------------

// Boots: Flying Kick. Feet first at a fixed speed (momentum dropped), steered by the aim; the first
// fighter, weapon or surface the feet reach explodes and the kicker springs back off it.
// chain: hurting someone has the special ready again this soon (Boots, v40).
function flyingKick(ctx, { damage = hp(20), chain = 0 } = {}) {
  const { user, engine } = ctx;
  const DUR = 0.85;
  user.startAct('kick', DUR, { hold: true });
  const near = (a, b, r) => Vec2.distance(a, b) < r;
  let at = null;
  drive(ctx, {
    speed: 26, dur: DUR, turn: 1.6, boost: false, through: true, align: 'feet',
    step: (w, dir) => {
      if (user.act?.kind === 'kick') user.act.a0 = Math.atan2(dir.y, dir.x); // the legs follow the turn
      if (w.age < 0.05) return false;
      const foot = Vec2.mul(Vec2.add(user.endPoint('shinL'), user.endPoint('shinR')), 0.5);
      const hit = !!user.rayGround(foot, 0.55, dir) || engine.foesOf(user).some((t) => t.partBodies.some((b) => near(b.getPosition(), foot, 0.75))
        || (!t.weaponIsHidden && t.weaponBodies.some((wb) => near(wb.body.getPosition(), foot, 0.6)) && near(t.weaponTip, foot, 1.6)));
      if (hit) at = foot;
      return hit;
    },
    onEnd: (why) => {
      if (!user.alive || why === 'stunned') return;
      at ??= why === 'wall' ? Vec2.clone(user.endPoint('shinL')) : null;
      if (!at) return;
      explode(ctx, at, { r: 2.6, damage, push: 170, color: '#ffb02e', exact: true });
      if (chain && user.ab.cd > chain && engine.foesOf(user).some((t) => t.lastHit?.by === user && engine.time - t.lastHit.t < 0.02)) {
        user.ab.cd = user.ab.cdMax = chain;
        engine.label(user, Vec2.add(user.headPos, v2(0, 2)), 'AGAIN!', '#ffb02e');
      }
      const back = Math.sign(user.center.x - at.x) || -user.facing;
      user.steerVelocity(v2(back * 5, 9));
    },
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
  const cut = new Set(); // everyone the dash passes (v40: cut again a moment later)
  user.steerVelocity(Vec2.mul(dir, -3));
  user.startAct('pull', 0.16);
  watch(ctx, 0.16, () => false, () => {
    if (!user.alive || user.has('stun')) return;
    user.startAct('hold', 0.55, { reach: 1.3 });
    user.setBodyPhase(true);
    drive(ctx, { speed: 26, dur: 0.55, dir, turn: 0.8, through: true,
      step: () => { for (const t of ctx.engine.foesOf(user)) if (Vec2.distance(t.center, user.center) < 1.9) cut.add(t); return false; },
      onEnd: () => { user.setBodyPhase(false); if (cut.size) delayedCut(ctx, cut); } });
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

// Lollipop: Sticky Spin. The candy grabs on tight, spins the victim three times (faster and faster),
// then hurls them where you aim. They're carried on the candy itself, not on a spring, so nobody's
// limbs (or the spinner) get yanked away; over ground the swing is kept clear of the floor.
function stickySpin(ctx) {
  const { user, engine } = ctx;
  const DUR = 1.4, TURNS = 3, LONGEST = DUR + 0.3; // (it spins on until the victim lines up with your aim)
  dash(ctx, 9, 0.3);
  user.addStatus('sticky', 1.3, {
    onGrab: (target) => {
      if (!user.has('sticky')) return;
      user.clearStatus('sticky');
      const t = tether(ctx, { a: { body: user.mainWeaponBody, local: v2(0, -1.75 * WEAPON_LEN) }, b: { body: target.parts.torsoLower.body }, len: 99, life: LONGEST, color: '#ff6bd8' });
      user.spinDir = Math.sign(ctx.dir.x || 1);
      const spin = { speed: 0, phase: Math.atan2(target.center.y - user.center.y, target.center.x - user.center.x) };
      user.addStatus('spin', LONGEST, spin);
      user.addStatus('glide', LONGEST);
      target.addStatus('stun', LONGEST);
      user.setWeaponPhase(true);
      const hold = Vec2.clone(user.center);
      const g = user.rayGround(hold, 4);
      const floor = g ? g.point.y : -Infinity;
      if (g) hold.y = floor + 4.8; // up off the ground, so the swing clears it all the way round
      const longest = user.parts.armL.def.len + user.parts.handL.def.len + 1.75 * WEAPON_LEN;
      user.setBodyPhase(true); // (and the victim swings past the spinner, not into them)
      watch(ctx, LONGEST, (w, dt) => {
        if (!target.alive || user.has('stun')) return true;
        // TURNS whole turns over DUR, from slow to fast (the phase is set here: speed 0 above)
        const step = (TURNS * Math.PI * 2 / DUR) * (0.5 + Math.min(1, w.age / DUR)) * dt;
        spin.phase -= user.spinDir * step;
        const off = spin.phase - Math.atan2(user.aim.y, user.aim.x);
        if (w.age >= DUR && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= step * 0.6) return true;
        user.steerVelocity(Vec2.mul(Vec2.sub(hold, user.center), 6));
        const hub = user.endPoint('armL', 1);
        const reach = Math.min(longest, Vec2.distance(hub, user.weaponTip) + 0.3);
        const tip = Vec2.sub(user.weaponTip, hub);
        const at = Math.atan2(tip.y, tip.x) - user.spinDir * step; // the candy's real place, one step on
        const goal = v2(hub.x + Math.cos(at) * reach, Math.max(hub.y + Math.sin(at) * reach, floor + 2.2));
        const along = (user.spinDir * step * reach) / dt; // keep up with the circle, then close what's left
        const v = Vec2.add(Vec2.mul(Vec2.sub(goal, target.center), 0.5 / dt), v2(Math.sin(at) * along, -Math.cos(at) * along));
        target.steerVelocity(v.length() > 110 ? Vec2.mul(unit(v), 110) : v);
        if (w.age % 0.1 < dt) engine.spark(target.center, '#ff6bd8', 2, { speed: 3, shape: 'star', life: 0.4 });
        return false;
      }, () => {
        t.kill();
        user.clearStatus('spin');
        user.clearStatus('glide');
        user.setBodyPhase(false);
        user.setWeaponPhase(false);
        if (!target.alive || !user.alive || user.has('stun')) return;
        target.steerVelocity(Vec2.mul(user.aim, 22));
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

// Spear: Spear Teleport. Lands on a surface, an enemy or a weapon: the fighter teleports to it.
function spearTeleport(ctx) {
  const { user } = ctx;
  const arrive = (p, pos) => {
    teleport(user, Vec2.add(pos, v2(0, 1.6)));
    explode(ctx, pos, { r: 2.4, damage: hp(18), push: 95, color: '#2ad8c8', exact: true });
    p.expire('landed');
  };
  user.startAct('throw', 0.25);
  throwWeapon(ctx, {
    speed: 27, gravity: 0.35, life: 1.6, hide: 1.6, damage: hp(4), exact: true, push: 10, terrain: 'stop', w: 1.4, h: 0.12, style: 'weapon',
    onHit: (p) => arrive(p, Vec2.clone(p.pos)),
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

// Sword: Rocket Impulse. Momentum dropped, body lined up behind the blade, steered by the aim;
// weapons are slipped through for a moment on impact.
function rocketImpulse(ctx) {
  const { user } = ctx;
  let over = false;
  user.startAct('hold', 1, { reach: 1.3 });
  user.statusData.slipWeapons = 0.25; // engine: a weapon clash during the dash turns the blade ghost briefly
  drive(ctx, {
    speed: 16 * 1.3, dur: 1, turn: 2.4, align: 'head', afterHit: 0.3,
    step: (_w, dir) => { if (user.act?.kind === 'hold') user.act.a0 = Math.atan2(dir.y, dir.x); return over; },
    onEnd: () => { user.statusData.slipWeapons = 0; over = true; },
  });
  // Second press (v40): stop short and cut a crescent of light at the aim.
  return { recast: { name: 'Crescent', life: 1, delay: 0.2, ended: () => over, bot: (u, e, age) => age > 0.3 && Vec2.distance(e.foeOf(u)?.center ?? v2(99, 99), u.center) > 2.5,
    fire: (c) => {
      over = true;
      user.startAct('slash', 0.3, { side: user.aim.x < 0 ? -1 : 1 });
      shoot({ ...c, dir: user.aim }, CRESCENT);
    } } };
}

// Yoyo: Yoyo Kick. A big yoyo on a string; where it lands, the string reels the fighter in feet
// first for a flying kick (no further than the yoyo went), and they bounce off whoever they kick.
function yoyoKick(ctx) {
  const { user, engine } = ctx;
  const pull = (pos) => {
    const d = Vec2.sub(pos, user.center);
    const dir = unit(d), dur = Math.min(0.6, d.length() / 22 + 0.08);
    user.startAct('kick', dur, { hold: true, a0: Math.atan2(dir.y, dir.x) });
    const inReach = (r) => engine.foesOf(user).find((t) => Vec2.distance(t.center, user.center) < r);
    user.setWeaponPhase(true); // the feet do the kicking, not the yoyo
    drive(ctx, {
      speed: 22, dur, dir, turn: 0, align: 'feet', through: true, step: () => !!inReach(1.6),
      onEnd: () => {
        user.setWeaponPhase(false);
        const foe = user.alive && inReach(2);
        if (!foe) return;
        const away = unit(Vec2.sub(foe.center, user.center));
        engine.damage(foe, hp(10), { attacker: user, dir: away, push: 150, exact: true });
        user.steerVelocity(v2(-Math.sign(away.x || 1) * 4, 10));
      },
    });
  };
  user.startAct('throw', 0.22);
  shoot(ctx, {
    speed: 28, r: 0.25 * 1.3, life: 0.7, damage: hp(2), exact: true, push: 5, style: 'weapon', artKey: 'yoyo', string: true, terrain: 'die', blockable: false, reflectable: false,
    onHit: (p) => engine.deferred.push(() => pull(p.pos)), onTerrain: (p, pos) => { pull(pos); p.expire('hit'); return false; },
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
    user.steerVelocity(Vec2.mul(unit(d), 24));
    return false;
  }, () => {
    user.clearStatus('glide');
    if (!user.alive) return;
    user.steerVelocity(v2(0, -6));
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
    const wall = barrier(ctx, { pos, angle: a, life, poly: [[-0.9 * K, 0], [0.9 * K, 0], [0, 2.2 * K]], style: 'ice', color: '#bff4ff', bounce: 0.6 });
    // 1.5× the old tick (v10.1): 7 damage every 0.3 s
    const field = zone(ctx, { follow: () => wall.body.getWorldPoint(v2(0, 0.8 * K)), r: 1.2 * K, life, every: 0.3, damage: hp(6.7), exact: true, push: 25, projectiles: 'destroy', style: 'none' });
    (ctx.user.statusData.mountains ??= []).push({ wall, zone: field }); // (the cone can shatter it)
  };
  shoot(ctx, {
    speed: 15, r: 0.2, gravity: 0.3, life: 2, damage: DMG.low, style: 'snowflake', color: '#bff4ff',
    onHit: (p) => raise(p.pos, unit(p.vel)),
    // On terrain it grows straight out of the surface it hit (platforms are axis-aligned boxes).
    onTerrain: (p, pos) => { raise(pos, surfaceUp(Vec2.neg(p.vel))); p.expire('terrain'); return false; },
    onWeapon: (p, _o, pos) => { raise(pos, Vec2.neg(unit(p.vel))); p.expire('blocked'); },
  });
}

// Plasma Guns: Rapid Fire, on the move, with enough kick to fly on.
function rapidFire(ctx) {
  const { user } = ctx;
  let n = 0;
  watch(ctx, 1, (w, dt) => {
    w.data.t = (w.data.t ?? 0) - dt;
    if (w.data.t <= 0 && n < 8) {
      w.data.t = 0.1; n++;
      plasma({ ...ctx, tip: user.weaponTip }, user.aim, 0.7, PP.redPlasma / 3, '#ff3c3c');
      user.addVelocity(Vec2.mul(user.aim, user.footing ? -0.8 : -3));
    }
    return n >= 8;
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
      blowTornado(user, p);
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
  football: 1.75, cards: 1.9, paintBrush: 1.5, laptop: 1.65, anchor: 1.4, gauntlet: 1.9, hoverboard: 1.25,
  lightWheels: 1.5, lantern: 1.12, nunchucks: 1.25, wrench: 1.1, ironHand: 1.08, iceCream: 1.06,
  spear: 0.75, snowflake: 0.64, kunai: 0.62, bazooka: 0.8, lance: 0.82, crossbow: 0.74, bow: 0.7,
  atom: 0.75, shell: 0.85, potion: 0.85, thunderbolt: 0.92, slingshot: 0.78, sniper: 0.58, gun: 0.78,
  grapple: 0.66, shield: 0.92,
  yoyo: 1.4, boots: 1.3, scepter: 0.85, shovel: 0.88, pickaxe: 1.15,
  boomerang: 1.45, flashlight: 1.35, snowball: 1.2, harp: 1.35, fan: 1.3, spring: 2, katana: 1,
  flail: 1.4, bomb: 1.5, portalGun: 1.4, trident: 1, soap: 1.35, guitar: 1.1,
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
