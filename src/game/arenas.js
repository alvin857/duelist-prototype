// Arena layouts. Dojo is styled after community-wiki reference images (geometry by eye; the real
// Map_N prefabs were not ported); the rest are original maps with hazards (moving / crumbling
// platforms, conveyors, ice, wind, a low bridge, lava rocks).
// platform: center x/y + half extents. deathY: hazard surface (water / lava); falling below it KOs.
// gravity: × world gravity. See hazards.js for the mechanics.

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

  // ---- Hazard arenas (layouts by eye, mechanics in hazards.js) -------------------------------
  space: {
    name: 'Space Station',
    theme: 'space',
    gravity: 0.3, // very low gravity: floaty jumps and long launches
    deathY: -12,
    spawns: [-5, 5],
    spawnY: 0,
    spawns4: [[-5, 0], [5, 0], [-12, 3.3], [12, 3.3]],
    minSpan: 32,
    platforms: [
      { x: 0, y: -0.5, hw: 8, hh: 0.5 },
      { x: -12, y: 3, hw: 2.6, hh: 0.3, move: { dx: 0, dy: 2.2, period: 6 } },
      { x: 12, y: 3, hw: 2.6, hh: 0.3, move: { dx: 0, dy: 2.2, period: 6, phase: Math.PI } },
      { x: 0, y: 7, hw: 3, hh: 0.25, move: { dx: 5, dy: 0, period: 9 } },
    ],
  },
  desert: {
    name: 'Desert Ruins',
    theme: 'desert',
    deathY: -3,
    spawns: [-9, 9],
    spawnY: 0,
    spawns4: [[-9, 0], [9, 0], [-12, 4.4], [12, 4.4]],
    minSpan: 32,
    wind: { strength: 9, period: 11, gust: 3 }, // sandstorm gusts, alternating direction
    platforms: [
      { x: -9, y: -0.5, hw: 5, hh: 0.5 },
      { x: 9, y: -0.5, hw: 5, hh: 0.5 },
      { x: 0, y: 0.9, hw: 2.6, hh: 0.35, crumble: true },
      { x: -12, y: 3.8, hw: 1.6, hh: 0.4, crumble: true },
      { x: 12, y: 3.8, hw: 1.6, hh: 0.4, crumble: true },
      { x: 0, y: 6, hw: 3.4, hh: 0.4 },
    ],
  },
  train: {
    name: 'Moving Train',
    theme: 'train',
    deathY: -4,
    spawns: [-6, 6],
    spawnY: 0.6,
    spawns4: [[-6, 0.6], [6, 0.6], [-14, 0], [14, 0]],
    minSpan: 34,
    wind: { strength: -6, airOnly: true }, // headwind from the train's speed catches you mid-air
    bridge: { y: 5.2, span: 26, speed: 26, period: 14, warn: 2, length: 6 }, // low girder sweeping overhead
    platforms: [
      { x: -14.5, y: 0, hw: 5.2, hh: 0.4 },
      { x: 0, y: 0.6, hw: 6.4, hh: 0.4 },
      { x: 14.5, y: 0, hw: 5.2, hh: 0.4 },
    ],
  },
  volcano: {
    name: 'Volcano',
    theme: 'volcano',
    deathY: -2.6,
    spawns: [-4.5, 4.5],
    spawnY: 0,
    spawns4: [[-4.5, 0], [4.5, 0], [-11, 2.4], [11, 2.4]],
    minSpan: 30,
    rocks: { every: 3.2 }, // lava rocks rain down
    platforms: [
      { x: 0, y: -0.5, hw: 6.5, hh: 0.6 },
      { x: -11, y: 2, hw: 2.6, hh: 0.4, crumble: true },
      { x: 11, y: 2, hw: 2.6, hh: 0.4, crumble: true },
      { x: 0, y: 6, hw: 2.6, hh: 0.4 },
    ],
  },
  sky: {
    name: 'Sky Islands',
    theme: 'sky',
    deathY: -12,
    spawns: [-4.5, 4.5],
    spawnY: 0.1,
    spawns4: [[-4.5, 0.1], [4.5, 0.1], [-12, 2.5], [12, 2.5]],
    minSpan: 32,
    platforms: [
      { x: 0, y: -0.5, hw: 6.5, hh: 0.6 },
      { x: -12, y: 2, hw: 3, hh: 0.5, move: { dx: 0, dy: 1.6, period: 7 } },
      { x: 12, y: 2, hw: 3, hh: 0.5, move: { dx: 0, dy: 1.6, period: 7, phase: Math.PI } },
      { x: 0, y: 6.5, hw: 2.4, hh: 0.3, move: { dx: 6, dy: 0, period: 10 } },
    ],
  },
  frozen: {
    name: 'Frozen Peak',
    theme: 'frozen',
    deathY: -3,
    spawns: [-5, 5],
    spawnY: 0,
    spawns4: [[-5, 0], [5, 0], [-12, 3.4], [12, 3.4]],
    minSpan: 30,
    platforms: [
      { x: 0, y: -0.5, hw: 8, hh: 0.5, ice: true },
      { x: -12, y: 3, hw: 2.6, hh: 0.4, ice: true, crumble: true },
      { x: 12, y: 3, hw: 2.6, hh: 0.4, ice: true, crumble: true },
      { x: 0, y: 6, hw: 3, hh: 0.4, ice: true },
    ],
  },
  factory: {
    name: 'Factory',
    theme: 'factory',
    deathY: -3,
    spawns: [-8, 8],
    spawnY: 0,
    spawns4: [[-8, 0], [8, 0], [-3, 0], [3, 0]],
    minSpan: 32,
    platforms: [
      { x: -8, y: -0.5, hw: 5, hh: 0.5, conveyor: 5 }, // both belts carry you toward the middle
      { x: 8, y: -0.5, hw: 5, hh: 0.5, conveyor: -5 },
      { x: 0, y: 3, hw: 2.4, hh: 0.35, move: { dx: 0, dy: 2.6, period: 5 } }, // piston lift
      { x: 0, y: 8.5, hw: 2.4, hh: 0.3, move: { dx: 8, dy: 0, period: 9 } }, // crane hook
    ],
  },
  graveyard: {
    name: 'Graveyard',
    theme: 'graveyard',
    deathY: -8,
    spawns: [-11, 11],
    spawnY: 0,
    spawns4: [[-11, 0], [11, 0], [-7.5, 0], [7.5, 0]],
    minSpan: 34,
    platforms: [
      { x: -11, y: -0.5, hw: 5, hh: 0.5 },
      { x: 11, y: -0.5, hw: 5, hh: 0.5 },
      // rickety bridge planks over the open grave
      ...[-4.8, -2.4, 0, 2.4, 4.8].map((x) => ({ x, y: -0.3, hw: 1.1, hh: 0.2, crumble: true, plank: true })),
      { x: 0, y: 5.5, hw: 3, hh: 0.4 },
    ],
  },
};

// Maps are stretched sideways by WIDEN so four fighters have room and spawn further apart.
// Only horizontally: upper platforms are already near the top of a double jump.
const WIDEN = 1.4;
function widen(a) {
  return {
    ...a,
    spawns: a.spawns.map((x) => x * WIDEN),
    spawns4: a.spawns4.map(([x, y]) => [x * WIDEN, y]),
    platforms: a.platforms.map((p) => ({ ...p, x: p.x * WIDEN, hw: p.hw * WIDEN, move: p.move && { ...p.move, dx: p.move.dx * WIDEN } })),
    bridge: a.bridge && { ...a.bridge, span: a.bridge.span * WIDEN, speed: a.bridge.speed * WIDEN },
    widen: WIDEN,
  };
}

// Everything spatial is multiplied by ARENA_SCALE so fighters (kept at the game's own physics
// scale) appear half as big relative to the maps.
// spawns4: [x, groundY] for up to four fighters (the first two match the 1v1 spawns).
const scaled = (k, a) => ({
  ...a,
  key: k,
  raw: a, // unscaled layout, drawn under a ctx.scale(ARENA_SCALE) transform
  spawnPoints: a.spawns4.map(([x, y]) => ({ x: x * A, y: y * A })),
  deathY: a.deathY * A,
  spawns: a.spawns.map((x) => x * A),
  spawnY: a.spawnY * A,
  minSpan: a.minSpan * A,
  // span that shows the whole map (menu previews)
  fullSpan: (Math.max(...a.platforms.map((p) => Math.abs(p.x) + p.hw + (p.move ? Math.abs(p.move.dx) : 0))) * 2 + 6) * A,
  platforms: a.platforms.map((p) => ({
    ...p, x: p.x * A, y: p.y * A, hw: p.hw * A, hh: p.hh * A,
    move: p.move && { ...p.move, dx: p.move.dx * A, dy: p.move.dy * A },
    conveyor: p.conveyor && p.conveyor * A,
  })),
  bridge: a.bridge && { ...a.bridge, y: a.bridge.y * A, span: a.bridge.span * A, speed: a.bridge.speed * A, length: a.bridge.length * A },
});

export const ARENAS = Object.fromEntries(Object.entries(RAW).map(([k, a]) => [k, scaled(k, widen(a))]));

// The Weapons screen's testing range (game/range.js): a closed room with a flat floor. Not in ARENAS,
// so it's never offered, dealt at random or accepted by the server.
export const RANGE = scaled('range', {
  name: 'Testing range', theme: 'range', deathY: -8, spawns: [-3.4, 3.4], spawnY: 0, spawns4: [[-3.4, 0], [3.4, 0]], minSpan: 15, pad: { x: 8, y: 5 },
  platforms: [
    { x: 0, y: -3, hw: 16, hh: 3 },
    { x: -16.5, y: 4, hw: 0.5, hh: 10 },
    { x: 16.5, y: 4, hw: 0.5, hh: 10 },
  ],
});

// The Skins screen's fitting room (game/fitting.js): the same idea, small and framed up close.
export const FITTING = scaled('fitting', {
  name: 'Fitting room', theme: 'fitting', deathY: -8, spawns: [0], spawnY: 0, spawns4: [[0, 0]], minSpan: 7.4, pad: { x: 3, y: 1.8, lift: -0.6 },
  platforms: [
    { x: 0, y: -3, hw: 9, hh: 3 },
    { x: -9.5, y: 4, hw: 0.5, hh: 10 },
    { x: 9.5, y: 4, hw: 0.5, hh: 10 },
  ],
});

// The Shop screen's market street (game/bazaar.js): a long cobbled street with a stall every STALL_GAP
// map units, left to right in the order given.
export const STALL_GAP = 8.5;
export function street(stalls) {
  const hw = ((stalls.length - 1) / 2) * STALL_GAP + 8;
  return scaled('street', {
    name: 'Market street', theme: 'street', deathY: -8, spawns: [0], spawnY: 0, spawns4: [[0, 0]], minSpan: 14, pad: { x: 3, y: 1.8, lift: 1.9 },
    stalls: stalls.map((key, i) => ({ key, x: (i - (stalls.length - 1) / 2) * STALL_GAP })),
    platforms: [
      { x: 0, y: -3, hw, hh: 3 },
      { x: -hw - 0.5, y: 4, hw: 0.5, hh: 10 },
      { x: hw + 0.5, y: 4, hw: 0.5, hh: 10 },
    ],
  });
}

// The Quests screen's tavern (game/tavern.js): the street's layout, indoors.
export function tavern(spots) {
  const hw = ((spots.length - 1) / 2) * STALL_GAP + 6.2;
  return scaled('tavern', {
    name: 'Tavern', theme: 'tavern', deathY: -8, spawns: [0], spawnY: 0, spawns4: [[0, 0]], minSpan: 14, pad: { x: 3, y: 1.8, lift: 1.9 },
    stalls: spots.map((key, i) => ({ key, x: (i - (spots.length - 1) / 2) * STALL_GAP })),
    platforms: [
      { x: 0, y: -3, hw, hh: 3 },
      { x: -hw - 0.5, y: 4, hw: 0.5, hh: 10 },
      { x: hw + 0.5, y: 4, hw: 0.5, hh: 10 },
    ],
  });
}

export const ARENA_KEYS = Object.keys(ARENAS);
