import { Vec2 } from 'planck';

// Platform navigation for the bots (v17). Platforms are solid boxes (nothing is one-way), so a bot
// can't jump up through one: it climbs by taking off beside the platform above and drifting onto
// it, and goes down by walking off an edge. The arena is a small graph (one node per platform,
// using the platforms' current positions, crumbled ones left out); links are
//   drop  walk (or hop) off an edge of A onto a lower or level platform B
//   jump  take off from A outside B's span and land on a higher (or gapped) B
// Dijkstra finds the cheapest route; steer() turns its first link into stick + jump input.
//
// Reach comes from the arcade jump (constants.js ARCADE.jumpSpeed / airJumpSpeed): a jump plus an air
// jump at the top rises about 12.5-13.5 units at normal gravity (measured), and a running jump
// carries ~12-15 across; a climb near the limit costs more, so easier routes win when there are any.

const RISE = 13.2; // highest climb a link allows, at gravity 1
const ACROSS = 12; // widest gap a drop / steep jump allows
const ACROSS_LOW = 15; // ...and a jump that climbs at most half the limit
export const HIP = 0.6; // body centre above the platform top when standing (measured)
const CLEAR = 2.4; // keep this far out from a platform's edge while climbing past it (arms, weapon)

// Current platforms: { i, l, r, top, bottom, x }.
export function navPlatforms(engine) {
  const items = engine.runtime?.items ?? [];
  const out = [];
  for (const [i, it] of items.entries()) {
    if (it.p.crumble && it.state === 2) continue;
    const pos = it.p.move ? it.body.getPosition() : { x: it.p.x, y: it.p.y };
    out.push({ i, x: pos.x, l: pos.x - it.p.hw, r: pos.x + it.p.hw, top: pos.y + it.p.hh, bottom: pos.y - it.p.hh, crumble: !!it.p.crumble });
  }
  return out;
}

// The platform a fighter stands on (or, airborne, the one it would land on), or null over a gap.
export function platformUnder(plats, c, depth = 40) {
  let best = null;
  for (const pl of plats) {
    if (c.x < pl.l - 0.4 || c.x > pl.r + 0.4) continue;
    const below = c.y - pl.top;
    if (below < -0.6 || below > depth) continue;
    if (!best || pl.top > best.top) best = pl;
  }
  return best;
}

const spanDist = (x, pl) => (x < pl.l ? pl.l - x : x > pl.r ? x - pl.r : 0);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Every way to go from platform a to b in one link, cheapest first.
function links(a, b, rise) {
  const out = [];
  const dy = b.top - a.top;
  for (const s of [-1, 1]) {
    if (dy <= 0.6) {
      // Drop (or hop) off a's edge on side s.
      const edge = s < 0 ? a.l : a.r;
      const exit = edge + s * 0.8;
      const gap = spanDist(exit, b);
      // Landing under a is fine; landing has to be reachable while falling (a hop adds range).
      if (gap > ACROSS) continue;
      const land = clamp(exit + s * Math.min(gap + 1.2, ACROSS), b.l + 0.8, b.r - 0.8);
      // Hop over real gaps; step straight across cracks between neighbouring tiles.
      const tiny = Math.abs(b.top - a.top) < 0.6 && spanDist(edge, b) < 1.2;
      out.push({ kind: 'drop', to: b, side: s, edge, exit, land, hop: !tiny && (gap > 2.5 || dy > -0.6), cost: Math.abs(gap) + Math.max(0, -dy) * 0.3 + 1 });
    } else {
      if (dy > rise) continue;
      // Climb onto b from side s: take off beside b (not under it) and drift in.
      const beside = s < 0 ? b.l - CLEAR - 0.4 : b.r + CLEAR + 0.4;
      const takeoff = clamp(beside, a.l + 1.5, a.r - 1.5);
      if (takeoff > b.l - CLEAR + 0.6 && takeoff < b.r + CLEAR - 0.6) continue; // only room for it under b: blocked
      const gap = spanDist(takeoff, b);
      if (gap > (dy < rise / 2 ? ACROSS_LOW : ACROSS)) continue;
      const land = s < 0 ? Math.min(b.l + 1.6, b.x) : Math.max(b.r - 1.6, b.x);
      const strain = Math.max(0, dy / rise - 0.65) * 60 + (spanDist(takeoff, a) > 0 || gap > 8 ? 6 : 0); // near-limit climbs and long leaps only when nothing easier
      out.push({ kind: 'jump', to: b, side: s, takeoff, land, cost: dy * 1.5 + gap + 2 + strain });
    }
  }
  return out.sort((p, q) => p.cost - q.cost);
}

// Cheapest first link from platform `from` toward platform `goal` (null if unreachable or there).
export function route(plats, from, goal, gravity = 1) {
  if (!from || !goal || from.i === goal.i) return null;
  const rise = RISE / Math.max(0.3, gravity);
  const dist = new Map([[from.i, 0]]);
  const first = new Map();
  const todo = new Set([from]);
  while (todo.size) {
    let cur = null;
    for (const p of todo) if (!cur || dist.get(p.i) < dist.get(cur.i)) cur = p;
    todo.delete(cur);
    if (cur.i === goal.i) return first.get(cur.i) ?? null;
    for (const nb of plats) {
      if (nb.i === cur.i) continue;
      const l = links(cur, nb, rise)[0];
      if (!l) continue;
      // crumbling floors: poor stepping stones, worse to wind up a climb from
      const shaky = (nb.crumble && nb.i !== goal.i ? 4 : 0) + (cur.crumble && l.kind === 'jump' ? 14 : 0);
      const d = dist.get(cur.i) + l.cost + shaky + Math.abs(nb.x - cur.x) * 0.05;
      if (d < (dist.get(nb.i) ?? Infinity)) {
        dist.set(nb.i, d);
        first.set(nb.i, cur.i === from.i ? l : first.get(cur.i));
        todo.add(nb);
      }
    }
  }
  return null;
}

// Input for following link `l`: { x, jump, air } (air: jump only if airborne and rising has
// stopped, i.e. the air jump). c: body centre, vel: its velocity, footing: standing.
// Still on course while rising or above the destination (see onCourse).
export function steer(l, c, vel, footing) {
  const feet = c.y - HIP;
  if (l.kind === 'drop') {
    const off = l.side < 0 ? c.x < l.edge - 0.2 : c.x > l.edge + 0.2;
    if (!off) {
      // Run off the edge; a hop at the lip carries over wide gaps.
      const nearLip = Math.abs(c.x - l.edge) < 1.2;
      return { x: l.side, jump: footing && l.hop && nearLip };
    }
    return { x: Math.sign(l.land - c.x) || 0, air: feet < l.to.top + 1.5 && vel.y < 0 && Math.abs(c.x - l.land) > 3 };
  }
  // Jump link.
  const b = l.to;
  if (footing && feet < b.top - 0.5) {
    const d = l.takeoff - c.x;
    if (Math.abs(d) > 1) return { x: Math.sign(d) };
    return { x: Math.sign(l.land - c.x) * 0.4, jump: true };
  }
  // Airborne: hold beside b (out from under it, or the head hits its underside) until the feet
  // clear its top, air-jumping at the top of the first jump; then drift onto it.
  if (feet < b.top + 0.4) {
    const beside = l.side < 0 ? b.l - CLEAR : b.r + CLEAR;
    const d = beside - c.x;
    return { x: Math.abs(d) > 0.4 ? Math.sign(d) : 0, air: vel.y < 1.5 };
  }
  return { x: Math.sign(l.land - c.x) || 0 };
}

// Is the straight line from a to b blocked by a platform? (Ranged bots move when it is.)
export function blocked(engine, a, b) {
  let hit = false;
  engine.world.rayCast(new Vec2(a.x, a.y), new Vec2(b.x, b.y), (f) => {
    if (f.isSensor() || !(f.getFilterCategoryBits() & 2) || f.getUserData()?.kind !== 'ground') return -1;
    hit = true;
    return 0;
  });
  return hit;
}

// Still on course for link l in the air: rising, or not yet below the destination's top.
export const onCourse = (l, c, vel) => vel.y > 0 || c.y - HIP > l.to.top - 1;
