// Values tagged [PROVEN] were read from the shipped APK (v4.0.5):
//   data.unity3d          -> Physics2DSettings, TimeManager, Player prefab (Rigidbody2D / HingeJoint2D / colliders)
//   weapongroup bundle    -> CollisionWeapon, S_CollisionWeapon, WeaponData MonoBehaviours
//   global-metadata.dat   -> class / field names
// Values tagged [TUNED] are prototype design choices: the original numbers live in
// IL2CPP code or in typetree-less MonoBehaviours and were not recovered.

// ---- World -------------------------------------------------------------------
export const FIXED_DT = 0.02; // [PROVEN] TimeManager "Fixed Timestep"
export const GRAVITY_Y = -9.81; // [PROVEN] Physics2DSettings.m_Gravity
export const VELOCITY_ITERATIONS = 7; // [PROVEN]
export const POSITION_ITERATIONS = 3; // [PROVEN]
export const BODY_GRAVITY_SCALE = 1.5; // [PROVEN] every stickman Rigidbody2D
export const ANGULAR_DAMPING = 0.05; // [PROVEN] Rigidbody2D.m_AngularDrag

// ---- Ragdoll rig ---------------------------------------------------------------
// Positions are the Player prefab's world-space Transform positions, rebased so the
// lowest foot is at y=0. Length = BoxCollider2D 1.8 * Transform.localScale.y.
// CHAR_SCALE stays 1 so the decompiled controller runs at the game's own scale (tested: shrinking
// the rig destabilised it). Fighters look half size because arenas use ARENA_SCALE instead.
export const CHAR_SCALE = 1;
export const ARENA_SCALE = 2; // [TUNED] arenas and camera twice as large as originally drawn
// [TUNED] Held weapons (and thrown weapon copies) are drawn and collide 1.5× larger than the
// prefab sizes, so they read clearly at the zoomed-out party camera.
export const WEAPON_SCALE = 1.5;
// Collision category of the arena's ceiling (hazards.js). Weapons and shots mask it out.
export const CEILING_CATEGORY = 4;
export const NO_CEILING = 0xffff & ~CEILING_CATEGORY;
const THICK = 1.8 * 0.139; // [PROVEN] 0.25 limb thickness
const RIG_UNSCALED = {
  thickness: THICK,
  // name: [centerY, length, mass, kind]       kind -> hit zone used by CollisionWeapon
  parts: {
    head: { y: 4.8, radius: 1.28 * 0.392, mass: 1, zone: 'head' }, // Tete, CircleCollider2D
    torsoUpper: { y: 3.96, len: 1.8 * 0.39, mass: 1, zone: 'member' }, // Corps (FixedJoint2D -> Tete)
    torsoLower: { y: 3.26, len: 1.8 * 0.39, mass: 1, zone: 'member' }, // Corps 2 ("Human")
    thighL: { y: 2.38, len: 1.8 * 0.594, mass: 1, zone: 'member' }, // cuisse 1/2
    thighR: { y: 2.38, len: 1.8 * 0.594, mass: 1, zone: 'member' },
    shinL: { y: 1.32, len: 1.8 * 0.594, mass: 1, zone: 'member' }, // pied 1/2
    shinR: { y: 1.32, len: 1.8 * 0.594, mass: 1, zone: 'member' },
    armL: { y: 3.87, len: 1.8 * 0.495, mass: 0.2, zone: 'small' }, // bras 1/2
    armR: { y: 3.87, len: 1.8 * 0.495, mass: 0.2, zone: 'small' },
    handL: { y: 2.98, len: 1.8 * 0.495, mass: 0.2, zone: 'small' }, // main 1/2
    handR: { y: 2.98, len: 1.8 * 0.495, mass: 0.2, zone: 'small' },
  },
  // [parent, child, lowerDeg, upperDeg | null(no limit)] — anchor is the child's top end.
  joints: [
    ['torsoUpper', 'torsoLower', -25, 25], // [PROVEN] Corps 2 -> Corps
    ['torsoLower', 'thighL', -50, 50], // [PROVEN] cuisse -> Corps 2
    ['torsoLower', 'thighR', -50, 50],
    ['thighL', 'shinL', -90, 90], // [PROVEN] pied -> cuisse
    ['thighR', 'shinR', -90, 90],
    ['head', 'armL', null, null], // [PROVEN] bras -> Tete, limits disabled
    ['head', 'armR', null, null],
    ['armL', 'handL', null, null], // [PROVEN] main 1 -> bras 1, limits disabled (weapon hand)
    ['armR', 'handR', -90, 90], // [PROVEN] main 2 -> bras 2, +-90
  ],
  // [PROVEN] Corps is welded to Tete (FixedJoint2D, frequency 0).
  weld: ['head', 'torsoUpper'],
};
const S = CHAR_SCALE;
export const RIG = {
  ...RIG_UNSCALED,
  thickness: THICK * S,
  parts: Object.fromEntries(Object.entries(RIG_UNSCALED.parts).map(([k, p]) => [k, {
    ...p, y: p.y * S, ...(p.len ? { len: p.len * S } : {}), ...(p.radius ? { radius: p.radius * S } : {}),
  }])),
};
export const RIG_MIN_Y = RIG.parts.shinL.y - RIG.parts.shinL.len / 2;

// ---- Locomotion [DECOMPILED] ----------------------------------------------------
// Ported from libil2cpp.so (4.0.5): PlayerDirection.FixedUpdate / cie, Equilibre.FixedUpdate,
// Jambe.FixedUpdate, Pied.FixedUpdate / OnCollisionEnter2D / Exit2D, PlayerAbility.FixedUpdate,
// humCont.Update. Serialized values from the AI stickman prefab (mapgroup bundle) and the
// GameManager PlayerPrefs defaults. Unity MovePosition / MoveRotation are emulated by setting the
// body velocity for the step.
const VS = S;
export const CONTROL = {
  handSpeed: 20 * VS, // PlayerDirection.speed: bout.MovePosition(pos + dir * speed * dt)
  balanceGain: -5000, // Equilibre: revSpeed = -5000 * rotation.z (deg/s), MoveRotation each step
  stunDecay: 1.1, // Equilibre: stun = (stun - 1) / 1.1 while >= 1
  armStunDecay: 1.4, // PlayerDirection: stunBras /= 1.4
  legSpeed: 700, // Jambe.revSpeed (deg/s), MoveRotation(rotation + revSpeed * direction * dt)
  gaitStick: 0.4, // Jambe: gait swaps only while |stick.x| > 0.4
  kneeStick: 0.1, // Jambe: knee limits follow stick.x beyond +-0.1
  gaitSplay: 45, // Jambe: swap when one thigh > 45 deg and the other < -45 deg
  footPush: 10.5 * VS, // Pied: jump.y = puissanceJump (5) + 5.5, foot MovePosition while grounded
  footPushSteps: 100, // Pied: TimeControll cap
  colTime: 100, // Pied -> PlayerDirection.ColTime on foot contact
  crouchColTime: 81, // PlayerDirection: crouch allowed while ColTime >= 81
  crouchStick: -0.75 / 4, // directionJoy.y (= stick * 4) < -0.75
  crouchHeadImpulse: 30 * VS, // cie(false): tete.AddForce(dir * 30, Impulse)
  crouchBodyImpulse: 15 * VS, // cie(false): corpsR.AddForce(dir * 15, Impulse)
  crouchCooldown: 2, // Invoke(TimeRetriveGoDown, 2)
  jumpStick: 0.7, // PlayerAbility: charge while direction.y > 0.7
  shieldStick: -0.8, // PlayerAbility: energy shield charges while direction.y < -0.8
  shieldSteps: 45, // PlayerAbility: shieldTime reaches 45 -> Shield.SetActive(true)
  shieldColTime: 46, // PlayerAbility: charging needs PlayerDirection.ColTime >= 46 (recent ground contact)
  shieldRadius: 2.2, // BouclierAbility.sizeMax 4.4 (newShield) as a diameter
  shieldLife: 3, // [TUNED] seconds before the shield breaks on its own (original: 400 steps, standing still)
  shieldCooldown: 3, // [TUNED] seconds after a shield breaks before the next can charge
  jumpSteps: 30, // GameManager.jumpTime default (PlayerPrefs) -> JUMP_TIME steps
  jumpImpulse: 175 * VS, // GameManager.jumpForce default -> Corps.AddForce(dir * F, Impulse)
  airGravityStart: 9.81, // GravityForce while ColTime >= 0
  airGravityStep: 0.3, // GravityForce += 0.3 per step once ColTime < 0, applied downward to Corps 2
  weaponMass: 0.1, // weapongroup Rigidbody2D masses: most melee 0.05-0.2, guns 0.3
  boutMass: 0.1, // bout2 Rigidbody2D
};

// ---- Arcade controls [TUNED] --------------------------------------------------------
// Responsive mode for online play: aim drives the weapon, a run drive moves the body, jumps are
// instant with one air jump. Legs, balancers and feet still use the decompiled controller.
export const ARCADE = {
  runSpeed: 7.5,
  groundAccel: 14, // 1/s: how hard the body tracks the target speed
  groundBrake: 10,
  airAccel: 4,
  jumpSpeed: 14,
  airJumpSpeed: 12.5,
  airJumps: 1,
  coyoteTime: 0.12,
  footReach: 0.8, // footing: a foot this close above the floor counts as standing
  hipReach: 2.6, // ...or the hips this close (standing hip height is ~2.3)
  aimGain: 24, // 1/s toward the aim point
  aimMaxSpeed: 42,
  swingGain: 22, // 1/s: weapon angle servo toward the aim
  swingMaxSpeed: 17, // rad/s: fastest the servo turns a weapon (flick = swing)
};

// ---- Party rules [TUNED] (arcade mode) ---------------------------------------------
export const PARTY = {
  launch: 0.18, // launch speed per point of a hit's push (whole-fighter velocity)
  knockbackGrowth: 3.5, // launch × (1 + (1 − hp) × growth): low-health fighters fly much further
  launchShot: 0.42, // projectile hits launch at this fraction of a melee hit...
  launchBlast: 0.75, // ...explosions at this
  launchMax: 40, // cap (units / s) so a finishing blow can't tunnel a fighter through a platform
  hitstunMin: 5, // launches faster than this (units / s) put the fighter in hitstun...
  hitstunPerSpeed: 0.03, // ...for this many seconds per unit of launch speed...
  hitstunMax: 0.85, // ...up to this long
  meleeRefSpeed: 14, // melee damage × clamp(relative speed / ref, min, max)
  meleeMinMul: 0.5,
  meleeMaxMul: 1.7,
  swingMul: 1.35, // a left-click swing always lands this hard (v37), however the blade happened to meet them
  hitStopDamage: 0.09, // hits at least this big freeze the action briefly
};

// ---- Match rules: S_Data_GameSettings field names [PROVEN], defaults [TUNED] ----
export const DEFAULT_SETTINGS = {
  Gravity: true,
  InstantKO: false,
  DamageMultiplier: 1,
  JumpCharge: 0.6, // seconds holding up before the jump fires (GameManager.jumpTime 30 steps)
  JumpForce: 175, // GameManager.jumpForce
  EnergyShield: true, // GameManager.EnergyShield: holding down raises a shield instead of dropping
  winScore: 5,
};

export const MAX_HP = 1; // [INFERRED] CollisionWeapon.DAMAGE is 0.01..0.35 => HP normalised to 1
export const RECOLLISION_STEPS = 30; // [PROVEN] TimeReCollision = 30 (units inferred as fixed steps)
export const KNOCKBACK_SCALE = 0.12 * Math.sqrt(S); // [TUNED] converts chocpower* into Box2D impulse
export const MIN_HIT_SPEED = 3.5 * S; // [TUNED] relative speed needed for a hit to count
