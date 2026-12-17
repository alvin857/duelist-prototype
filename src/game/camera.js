// Party-fighter camera (in the spirit of Super Smash Bros.), shared by the local Engine and the
// online RemoteWorld:
//   framing     every living fighter plus where they are heading (velocity look-ahead), with
//               room around them; zooms out fast when they spread, eases back in slowly
//   bounds      stays inside the stage's camera box, so it never drifts off into empty sky;
//               fighters launched past it get an off-screen bubble instead (render.js)
//   weight      fighters are never still: balancing twitches their bodies (and their speed) many
//               times a second. So the look-ahead uses a smoothed speed, the target only moves once
//               the action leaves a small dead zone, and the camera glides after it on critically
//               damped springs: it starts and stops softly and never overshoots or shakes
//   max zoom    never zooms out past the whole stage, so fighters stay readable
//   winner      when a round is decided it eases in on whoever is left standing
//   punch       big hits and K.O.s kick the zoom in toward the impact for a moment ('cam'
//               effects from the engine, which online clients receive like any other effect)
// cam: { x, y, span } is what render.js draws; span is the visible width in world units.

import { CAMERA_HEADROOM, stageTop } from './hazards.js';

const LOOKAHEAD = 0.28; // s of velocity added to each fighter's framed position
const PAD_X = 13; // world units of room left and right of the outermost fighters
const PAD_Y = 9;
const ASPECT = 1.6; // span per unit of framed height (wide screen)
const PAN = 5.5; // spring stiffness (1/s): how quickly the camera's centre catches up
const ZOOM_OUT = 5; // zooming out to fit someone is quick...
const ZOOM_IN = 1.9; // ...zooming back in is gentle
const LEAD_RATE = 3; // 1/s: smoothing of the speed the look-ahead uses
const DEAD = 0.035; // dead zone, as a fraction of the span: movement smaller than this is ignored
const PUNCH_ATTACK = 10; // 1/s: how quickly an impact punch comes on
const PUNCH_ZOOM = 0.13; // fraction of the span a full punch zooms in by

// Stage camera box: the platforms' extent plus a margin (world units).
function bounds(arena) {
  if (!arena._camBox) {
    const xs = arena.platforms.flatMap((p) => [p.x - p.hw - (p.move ? Math.abs(p.move.dx) : 0), p.x + p.hw + (p.move ? Math.abs(p.move.dx) : 0)]);
    arena._camBox = { x0: Math.min(...xs) - 10, x1: Math.max(...xs) + 10, y0: arena.deathY - 2, y1: stageTop(arena) + CAMERA_HEADROOM };
  }
  return arena._camBox;
}

const ease = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
// One step of a critically damped spring on cam[key] (exact, so any dt is stable).
function glide(cam, key, target, w, dt) {
  const vel = cam.vel, d = cam[key] - target, e = Math.exp(-w * dt);
  const t = (vel[key] + w * d) * dt;
  vel[key] = (vel[key] - w * t) * e;
  cam[key] = target + (d + t) * e;
}
// The target with a dead zone: dragged along only by what sticks out of it.
const drag = (held, want, dead) => (held === undefined ? want : want > held + dead ? want - dead : want < held - dead ? want + dead : held);

// world: { players, arena, effects, roundOver? }. dt in seconds.
export function updateCamera(cam, world, dt) {
  const { players, arena } = world;
  const live = players.filter((p) => p.alive);
  const focus = world.cameraFocus?.() ?? (live.length ? live : players);
  if (!focus.length) return;
  const box = bounds(arena);
  const padX = arena.pad?.x ?? PAD_X, padY = arena.pad?.y ?? PAD_Y; // (a closer view: the testing range)
  const maxSpan = Math.min(arena.fullSpan ?? 120, (box.x1 - box.x0) * 1.02);
  const winner = live.length === 1 && players.length > 1;

  // Framed points: centre and head of each fighter, pushed ahead along their velocity.
  cam.leads ??= new Map();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of focus) {
    const c = p.center, h = p.headPos;
    const v = p.parts?.torsoLower?.body.getLinearVelocity?.() ?? { x: 0, y: 0 };
    const lead = cam.leads.get(p.id) ?? { x: 0, y: 0 };
    lead.x = ease(lead.x, v.x, LEAD_RATE, dt); lead.y = ease(lead.y, v.y, LEAD_RATE, dt);
    cam.leads.set(p.id, lead);
    const lx = Math.max(-6, Math.min(6, lead.x * LOOKAHEAD)), ly = Math.max(-6, Math.min(6, lead.y * LOOKAHEAD));
    for (const q of [c, h, { x: c.x + lx, y: c.y + ly }]) {
      // Fighters far outside the stage box are shown in bubbles; don't chase them.
      const x = Math.max(box.x0, Math.min(box.x1, q.x)), y = Math.max(box.y0, Math.min(box.y1, q.y));
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }
  let span = Math.max(maxX - minX + padX * 2, (maxY - minY + padY * 2) * ASPECT, arena.minSpan * (winner ? 0.75 : 1));
  span = Math.min(span, maxSpan);
  let tx = (minX + maxX) / 2;
  let ty = (minY + maxY) / 2 + (arena.pad?.lift ?? 1.5);
  // Keep the view inside the stage box (it may be narrower than the view at full zoom-out).
  const half = span / 2, halfH = span / ASPECT / 2;
  tx = box.x1 - box.x0 > span ? Math.max(box.x0 + half, Math.min(box.x1 - half, tx)) : (box.x0 + box.x1) / 2;
  ty = Math.max(arena.deathY + halfH * 0.55, Math.min(box.y1 - halfH, ty));

  if (cam.span === undefined) { // a cut (new round): no momentum carried over
    cam.x = tx; cam.y = ty; cam.span = span;
    cam.vel = cam.held = undefined; cam.leads.clear(); cam.punch = 0; cam.px = cam.py = undefined;
  }
  cam.vel ??= { x: 0, y: 0, span: 0 };
  const held = (cam.held ??= {}), dead = DEAD * cam.span;
  held.x = drag(held.x, tx, dead); held.y = drag(held.y, ty, dead); held.span = drag(held.span, span, dead);
  const pan = winner ? PAN * 0.6 : PAN;
  glide(cam, 'x', held.x, pan, dt);
  glide(cam, 'y', held.y, pan, dt);
  glide(cam, 'span', held.span, held.span > cam.span ? ZOOM_OUT : ZOOM_IN * (winner ? 0.7 : 1), dt);

  // Impact punch: the strongest live 'cam' effect (fades with the square of its remaining life).
  let punch = 0, px = cam.x, py = cam.y;
  for (const fx of world.effects ?? []) {
    if (fx.kind !== 'cam') continue;
    const k = fx.k * (fx.life / fx.max) ** 2;
    if (k > punch) { punch = k; px = fx.x; py = fx.y; }
  }
  // (eased in, so the zoom kicks rather than jumps)
  punch = ease(cam.punch ?? 0, punch, PUNCH_ATTACK, dt);
  cam.px = ease(cam.px ?? px, px, PUNCH_ATTACK, dt); cam.py = ease(cam.py ?? py, py, PUNCH_ATTACK, dt);
  cam.punch = punch;
  cam.view = {
    x: cam.x + (cam.px - cam.x) * 0.18 * punch,
    y: cam.y + (cam.py - cam.y) * 0.18 * punch,
    span: cam.span * (1 - PUNCH_ZOOM * punch),
  };
}
