// Party-fighter camera (in the spirit of Super Smash Bros.), shared by the local Engine and the
// online RemoteWorld:
//   framing     every living fighter plus where they are heading (velocity look-ahead), with
//               room around them; zooms out fast when they spread, eases back in slowly
//   bounds      stays inside the stage's camera box, so it never drifts off into empty sky;
//               fighters launched past it get an off-screen bubble instead (render.js)
//   max zoom    never zooms out past the whole stage, so fighters stay readable
//   winner      when a round is decided it eases in on whoever is left standing
//   punch       big hits and K.O.s kick the zoom in toward the impact for a moment ('cam'
//               effects from the engine, which online clients receive like any other effect)
// cam: { x, y, span } is what render.js draws; span is the visible width in world units.

const LOOKAHEAD = 0.28; // s of velocity added to each fighter's framed position
const PAD_X = 13; // world units of room left and right of the outermost fighters
const PAD_Y = 9;
const ASPECT = 1.6; // span per unit of framed height (wide screen)
const MOVE_RATE = 4.5; // 1/s: how quickly the camera centre catches up
const ZOOM_OUT_RATE = 5; // 1/s: zooming out to fit someone is fast...
const ZOOM_IN_RATE = 1.4; // ...zooming back in is gentle
const PUNCH_ZOOM = 0.13; // fraction of the span a full punch zooms in by

// Stage camera box: the platforms' extent plus a margin (world units).
function bounds(arena) {
  if (!arena._camBox) {
    const xs = arena.platforms.flatMap((p) => [p.x - p.hw - (p.move ? Math.abs(p.move.dx) : 0), p.x + p.hw + (p.move ? Math.abs(p.move.dx) : 0)]);
    const top = Math.max(...arena.platforms.map((p) => p.y + p.hh + (p.move ? Math.abs(p.move.dy) : 0)));
    arena._camBox = { x0: Math.min(...xs) - 10, x1: Math.max(...xs) + 10, y0: arena.deathY - 2, y1: top + 26 };
  }
  return arena._camBox;
}

const ease = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

// world: { players, arena, effects, roundOver? }. dt in seconds.
export function updateCamera(cam, world, dt) {
  const { players, arena } = world;
  const live = players.filter((p) => p.alive);
  const focus = live.length ? live : players;
  if (!focus.length) return;
  const box = bounds(arena);
  const maxSpan = Math.min(arena.fullSpan ?? 120, (box.x1 - box.x0) * 1.02);
  const winner = live.length === 1 && players.length > 1;

  // Framed points: centre and head of each fighter, pushed ahead along their velocity.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of focus) {
    const c = p.center, h = p.headPos;
    const v = p.parts?.torsoLower?.body.getLinearVelocity?.() ?? { x: 0, y: 0 };
    const lx = Math.max(-6, Math.min(6, v.x * LOOKAHEAD)), ly = Math.max(-6, Math.min(6, v.y * LOOKAHEAD));
    for (const q of [c, h, { x: c.x + lx, y: c.y + ly }]) {
      // Fighters far outside the stage box are shown in bubbles; don't chase them.
      const x = Math.max(box.x0, Math.min(box.x1, q.x)), y = Math.max(box.y0, Math.min(box.y1, q.y));
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }
  let span = Math.max(maxX - minX + PAD_X * 2, (maxY - minY + PAD_Y * 2) * ASPECT, arena.minSpan * (winner ? 0.75 : 1));
  span = Math.min(span, maxSpan);
  let tx = (minX + maxX) / 2;
  let ty = (minY + maxY) / 2 + 1.5;
  // Keep the view inside the stage box (it may be narrower than the view at full zoom-out).
  const half = span / 2, halfH = span / ASPECT / 2;
  tx = box.x1 - box.x0 > span ? Math.max(box.x0 + half, Math.min(box.x1 - half, tx)) : (box.x0 + box.x1) / 2;
  ty = Math.max(arena.deathY + halfH * 0.55, Math.min(box.y1 - halfH, ty));

  if (cam.span === undefined) { cam.x = tx; cam.y = ty; cam.span = span; }
  const rate = winner ? MOVE_RATE * 0.5 : MOVE_RATE;
  cam.x = ease(cam.x, tx, rate, dt);
  cam.y = ease(cam.y, ty, rate, dt);
  cam.span = ease(cam.span, span, span > cam.span ? ZOOM_OUT_RATE : ZOOM_IN_RATE * (winner ? 0.7 : 1), dt);

  // Impact punch: the strongest live 'cam' effect (fades with the square of its remaining life).
  let punch = 0, px = cam.x, py = cam.y;
  for (const fx of world.effects ?? []) {
    if (fx.kind !== 'cam') continue;
    const k = fx.k * (fx.life / fx.max) ** 2;
    if (k > punch) { punch = k; px = fx.x; py = fx.y; }
  }
  cam.punch = punch;
  cam.view = {
    x: cam.x + (px - cam.x) * 0.18 * punch,
    y: cam.y + (py - cam.y) * 0.18 * punch,
    span: cam.span * (1 - PUNCH_ZOOM * punch),
  };
}
