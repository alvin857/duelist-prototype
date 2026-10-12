// Hit data and weapon geometry helpers.
// hit(damage, weapon, head, member, small) mirrors CollisionWeapon: DAMAGE and chocpower*.
export const hit = (damage, weapon, head, member, small) => ({ damage, push: { weapon, head, member, small } });

// [PROVEN] CollisionWeapon values read from the weapongroup bundle (GameObject name in comments).
export const P = {
  sword: hit(0.06, 10, 31, 26, 31), // epe
  hammerHead: hit(0.069, 10, 55, 70, 75), // Marteau
  hammerHandle: hit(0.01, 10, 30, 50, 20), // Marteau manche
  katana: hit(0.07, 10, 31, 26, 31),
  spear: hit(0.07, 6.5, 53, 40, 40),
  axe: hit(0.062, 8, 50, 50, 50),
  dagger: hit(0.085, 11.5, 80, 80, 80),
  scythe: hit(0.055, 4, 15, 15, 15),
  gloves: hit(0.09, 5, 90, 90, 90),
  boot: hit(0.088, 8, 90, 90, 90),
  battleAxe: hit(0.04, 8, 30, 40, 25),
  battleAxeHandle: hit(0.007, 10, 30, 50, 20), // Electric Axe manche
  saw: hit(0.035, 13, 60, 60, 60),
  sawHandle: hit(0, 10, 20, 15, 15),
  saber: hit(0.045, 8, 60, 50, 40), // DualSaber / Saber
  flail: hit(0.065, 11.4, 60, 50, 55),
  iceCream: hit(0.06, 5, 50, 50, 50),
  ironHand: hit(0.05, 10, 30, 60, 30),
  lance: hit(0.069, 4.8, 20, 20, 20),
  lanceHandle: hit(0.05, 10, 20, 15, 15),
  laserSword: hit(0.06, 10, 30, 30, 30),
  lollipop: hit(0.067, 10, 80, 80, 60),
  pickaxe: hit(0.04, 5, 25, 35, 35),
  pickaxeHandle: hit(0, 10, 30, 50, 20),
  shield: hit(0.08, 10, 100, 100, 100),
  staff: hit(0.069, 4.8, 20, 20, 20),
  bow: hit(0.1, 10, 10, 50, 10),
  cards: hit(0.04, 10, 20, 20, 25),
  crossbow: hit(0.03, 4, 10, 50, 10),
  flashlight: hit(0.06, 10, 31, 26, 31),
  gun: hit(0.01, 10, 10, 50, 10),
  shuriken: hit(0.04, 10, 20, 20, 25),
  sniper: hit(0.01, 1, 3, 3, 3),
  armCannon: hit(0.007, 2, 10, 10, 10),
  bazooka: hit(0.001, 0, 0, 0, 0),
  grapple: hit(0.11, 4, 60, 60, 60), // Grappin
  gauntlet: hit(0.075, 10, 30, 60, 30),
  guitar: hit(0.055, 5, 45, 45, 45), // Guitarre
  harp: hit(0.067, 6, 50, 30, 30),
  scepter: hit(0.067, 6, 50, 30, 30),
  hoverboard: hit(0.06, 5, 20, 20, 20), // draob
  magnet: hit(0.052, 2.5, 42, 30, 37),
  paintbrush: hit(0.05, 6.5, 30, 30, 30),
  paintbrushHandle: hit(0.03, 10, 20, 15, 15),
  portalGun: hit(0.065, 10, 120, 90, 80),
  potion: hit(0.075, 10, 10, 50, 10),
  snowflake: hit(0.075, 7, 70, 70, 70),
  wheel: hit(0.07, 8, 80, 80, 80),
  shell: hit(0.07, 10, 50, 60, 10), // Carapace
  bomb: hit(0.065, 10, 10, 50, 10),
  boomerang: hit(0.07, 11.5, 40, 40, 40),
  blades: hit(0.07, 9, 50, 50, 50), // Blade_1 / Blade_2
  lantern: hit(0.05, 5, 10, 10, 10), // Lamp
};

// [PROVEN] projectile / effect hitboxes from the same bundle.
export const PP = {
  arrow: 0.137, // Fleche (push 100/90/80)
  shuriken: 0.095, // Shuriken lance
  card: 0.085, // Carte lance
  grappleShot: 0.09, // Grappin Tir
  laserRay: 0.17, // Rayon Laser
  ironLaser: 0.15, // Rayon Laser Iron
  redPlasma: 0.15, // Red Plasma 1
  plasma: 0.06, // Jaune Plasma B
  meteor: 0.1, // Meteore
  dragon: 0.05, // Dragon (push 60)
  ink: 0.12, // Encre
  shockwave: 0.08, // ShockWave (push 80)
  megaBall: 0.165, // MEGA BALL
  aggressiveNote: 0.35, // AggresiveNote
  followingNote: 0.25, // FollowingNote
  iceGround: 0.17, // IceGround
  icePick: 0.048, // IcePics
  iceMountain: 0.06, // Pyramide Glace
  cage: 0.03, // Cage
  piston: 0.03, // PistonStable
  flame: 0.09, // Flamme Effect (push 39/59/48)
  banana: 0.07, // Banana
  punch: 0.1, // PUNCH 1
  yoyoBlast: 0.04, // Explosion YOYO Collider
  tnt: 0.055, // Tnt
  powerRed: 0.35, // Power Red
  potionThrow: 0.04, // Potion Lance
  greenGrenade: 0.027, // GreenPlasmaGrenade
};

// [TUNED] defaults for weapons absent from the 4.0.5 APK (added to the game later) or unnamed.
export const D = {
  melee: hit(0.06, 10, 40, 35, 35),
  ranged: hit(0.03, 6, 15, 25, 15),
  special: hit(0.045, 8, 30, 35, 30),
};

// Geometry: grip at the origin, weapon extending toward -y (cy = distance of piece centre).
export const grip = (len = 0.3) => ({ hx: 0.06, hy: len / 2, cy: len / 2, hit: null });
export const blade = (len, halfW, h, g = 0.3) => [grip(g), { hx: halfW, hy: (len - g) / 2, cy: g + (len - g) / 2, hit: h }];
export const pole = (len, headHx, headHy, headHit, shaftHit = null, shaftW = 0.05) => [
  { hx: shaftW, hy: len / 2, cy: len / 2, hit: shaftHit },
  { hx: headHx, hy: headHy, cy: len - headHy * 0.6, hit: headHit },
];
export const held = (hx, hy, h, cy = hy) => [{ hx, hy, cy, hit: h }];
export const orb = (r, h, cy = r) => [{ r, cy, hit: h }];
export const main = (pieces, extra = {}) => [{ hand: 'handL', pieces, ...extra }];
