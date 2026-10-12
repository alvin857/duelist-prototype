// Arena layouts styled after community-wiki reference images (Dojo, Seaport, neon VS arena).
// Geometry is approximated by eye; the real Map_N prefabs (mapgroup bundle) were not ported.
// platform: center x/y + half extents. deathY: hazard surface (water / lava); falling below it KOs.

import { ARENA_SCALE as A } from './constants.js';

const RAW = {
  dojo: {
    name: 'Dojo',
    theme: 'dojo',
    deathY: -3,
    spawns: [-5, 5],
    spawnY: 0,
    spawns4: [[-5, 0], [5, 0], [-12, 3], [12, 3]],
    minSpan: 30,
    platforms: [
      { x: 0, y: -0.4, hw: 7.5, hh: 0.4 },
      { x: 0, y: 6.0, hw: 4.2, hh: 0.4, roof: true },
      { x: -12, y: 2.6, hw: 2.8, hh: 0.4, roof: true },
      { x: 12, y: 2.6, hw: 2.8, hh: 0.4, roof: true },
    ],
  },
  seaport: {
    name: 'Seaport',
    theme: 'lava',
    deathY: -2.2,
    spawns: [-8.5, 8.5],
    spawnY: 0,
    spawns4: [[-8.5, 0], [8.5, 0], [-2.5, 5], [2.5, 5]],
    minSpan: 28,
    platforms: [
      { x: -8.5, y: -0.4, hw: 2.8, hh: 0.4 },
      { x: 8.5, y: -0.4, hw: 2.8, hh: 0.4 },
      { x: 0, y: 4.6, hw: 5, hh: 0.4, holes: true },
    ],
  },
  neon: {
    name: 'Neon',
    theme: 'neon',
    deathY: -9,
    spawns: [-5, 5],
    spawnY: 5.05,
    spawns4: [[-5, 5.05], [5, 5.05], [-11, -0.75], [11, -0.75]],
    minSpan: 32,
    platforms: [
      { x: 0, y: -1.2, hw: 16, hh: 0.45 },
      { x: 0, y: 4.6, hw: 9.5, hh: 0.45 },
    ],
  },
  training: {
    name: 'Training',
    theme: 'plain',
    deathY: -14,
    spawns: [-5, 5],
    spawnY: 0,
    spawns4: [[-5, 0], [5, 0], [-7, 4.75], [7, 4.75]],
    minSpan: 22,
    platforms: [
      { x: 0, y: -0.5, hw: 11, hh: 0.5 },
      { x: -7, y: 4.5, hw: 2.4, hh: 0.25 },
      { x: 7, y: 4.5, hw: 2.4, hh: 0.25 },
      { x: 0, y: 8.5, hw: 2, hh: 0.25 },
    ],
  },
};

// Everything spatial is multiplied by ARENA_SCALE so fighters (kept at the game's own physics
// scale) appear half as big relative to the maps.
// spawns4: [x, groundY] for up to four fighters (the first two match the 1v1 spawns).
export const ARENAS = Object.fromEntries(Object.entries(RAW).map(([k, a]) => [k, {
  ...a,
  key: k,
  raw: a, // unscaled layout, drawn under a ctx.scale(ARENA_SCALE) transform
  spawnPoints: a.spawns4.map(([x, y]) => ({ x: x * A, y: y * A })),
  deathY: a.deathY * A,
  spawns: a.spawns.map((x) => x * A),
  spawnY: a.spawnY * A,
  minSpan: a.minSpan * A,
  platforms: a.platforms.map((p) => ({ ...p, x: p.x * A, y: p.y * A, hw: p.hw * A, hh: p.hh * A })),
}]));

export const ARENA_KEYS = Object.keys(ARENAS);
