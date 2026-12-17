import { nextSpecial, recastName } from './abilities.js';
import { ARENA_SCALE as A, CHAR_SCALE as S, CONTROL, RIG, WEAPON_SCALE } from './constants.js';
import { fxArt } from './fxArt.js';
import { drawGameParticles } from './particleArt.js';
import { particlesReady } from './pixiParticles.js';
import { MAP_ART } from './mapArt.js';
import { drawWeapon } from './weaponArt.js';
import { drawCape, drawCharm, drawGloves, drawHat, drawLooksTrail, hatTop } from './cosmetics/draw.js';
import { displayPrefs, visibleParticles } from '../render/prefs.js';
import { hpBarParts } from '../render/hpBar.js';
import { EMOTE_TIME } from './engine.js';

// Visual style follows community-wiki screenshots: flat-colour stickmen with a dark outline
// (S_PlayerController.OutlineSprites), round heads, chunky limbs, and themed arenas.
const LIMBS = ['armR', 'handR', 'thighR', 'shinR', 'torsoUpper', 'torsoLower', 'thighL', 'shinL', 'armL', 'handL'];
const OUTLINE = '#141826';

const THEMES = {
  dojo: {
    sky: ['#3cb7b5', '#145f68'],
    hazard: { top: '#7fe3da', body: '#1f8f92', deep: '#0f5c63', foam: '#d9fffb' },
    slab: { fill: '#8f9ba6', shade: '#5f6b76', top: '#a5cf3b' },
  },
  plain: {
    sky: ['#8a8a8a', '#7a7a7a'],
    hazard: null,
    slab: { fill: '#111111', shade: '#000000', top: '#222222' },
  },
};

// World → CSS-pixel screen position using the transform of the last render (mouse aiming).
export function worldToScreen(engine, p) {
  const v = engine.screen;
  if (!v) return null;
  return { x: v.w / 2 + (p.x - v.cx) * v.scale, y: v.h * 0.58 - (p.y - v.cy) * v.scale };
}

// opts.local: indices of players controlled on this screen (ability panels, YOU / P1 markers),
// opts.plates: the stage HUD is up (skip the 2D ability panel),
// opts.names: name tags (default on), opts.tags: overhead tags at all (off for map previews;
// 'emotes': just the emote bubbles).
export function render(ctx, engine, w, h, dpr, opts = {}) {
  const f = beginFrame(engine, w, h);
  drawBack(ctx, f, dpr);
  drawPlatforms(ctx, f, dpr);
  drawFront(ctx, f, dpr, opts);
}

// One frame in three phases, so the PixiJS renderer (src/render/pixi) can put native layers
// between them: drawBack (sky, background decor, back ambient), drawPlatforms, drawFront
// (everything over the platforms, then the screen-space overlay). Each phase sets its own
// transform from the frame f.

// Camera / map state for a frame (also sets engine.screen, which input uses for mouse aiming).
export function beginFrame(engine, w, h) {
  const cam = engine.camera;
  const art = MAP_ART[engine.arena.theme];
  const theme = art ?? THEMES[engine.arena.theme] ?? THEMES.plain;
  // Portrait screens zoom in on the fighters instead of shrinking the whole arena to the width.
  // camera.js: cam.view includes the impact punch. The camera has no span until the first step
  // frames the fighters; use the arena's width until then.
  const cv = cam.view ?? cam;
  const span = cv.span ?? engine.arena.minSpan ?? 20;
  // Tall screens zoom in past the width, but not so far that the sides of the stage (and whoever's on
  // them) drop out of view on a phone held upright.
  const scale = Math.max(w, Math.min(h * 0.75, w * 1.1)) / span;
  // Screen shake is a display preference (Settings, off by default).
  const prefs = displayPrefs();
  const shake = prefs.shake ? engine.shake * scale * 0.4 : 0;
  engine.screen = { scale, w, h, cx: cv.x, cy: cv.y };
  // Static map art is authored at the unscaled layout and drawn under ARENA_SCALE. Moving and
  // crumbling platforms come from the engine (or the server snapshots) each frame.
  const raw = engine.arena.raw;
  const live = engine.platformView;
  const platformView = raw.platforms.map((p, i) => {
    const v = live?.[i];
    return v ? { ...p, x: v.x / A, y: (v.y - v.fall) / A, state: v.state, shake: v.shake, fall: v.fall / A } : p;
  });
  const map = {
    arena: raw, time: engine.time, roundTime: engine.roundTime ?? 0, platformView,
    hazardY: (engine.hazardY ?? engine.arena.deathY) / A,
    // share of the ambient map particles drawn (Settings → Visual effects)
    detail: prefs.tier.ambient,
  };
  const view = { x0: (cv.x - span) / A, x1: (cv.x + span) / A };
  // what's actually on screen, for art drawn right across it (view is wider: ambient art is spread over it)
  const half = w / 2 / scale + 1;
  const screenView = { x0: Math.floor(((cv.x - half) / A) * 2) / 2, x1: Math.ceil(((cv.x + half) / A) * 2) / 2 };
  return {
    engine, art, theme, w, h, cv, span, scale, map, view, screenView,
    // One shake offset per frame, shared by every phase.
    sx: shake ? (Math.random() - 0.5) * shake : 0, sy: shake ? (Math.random() - 0.5) * shake : 0,
  };
}

// World transform (y up, world units) for frame f.
export function worldTransform(ctx, f, dpr) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate(f.w / 2 + f.sx, f.h * 0.58 + f.sy);
  ctx.scale(f.scale, -f.scale);
  ctx.translate(-f.cv.x, -f.cv.y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

export function drawBack(ctx, f, dpr) {
  drawSkyLayer(ctx, f, dpr);
  drawBackDecor(ctx, f, dpr);
}

// The sky (screen space) and the background decor + back ambient (world space): drawBack's two
// parts, separate for renderers that give the sky its own depth.
export function drawSkyLayer(ctx, f, dpr) {
  const { engine, art, theme, w, h } = f;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (art) art.sky(ctx, engine, w, h);
  else drawSky(ctx, engine, theme, w, h);
}

export function drawBackDecor(ctx, f, dpr) {
  const { art, theme, map, view } = f;
  worldTransform(ctx, f, dpr);
  ctx.save();
  ctx.scale(A, A);
  if (art) art.back(ctx, map, view); else drawDecorBack(ctx, map, theme, view);
  if (art) art.ambient(ctx, map, view, 'back'); else drawAmbient(ctx, map, view, 'back');
  ctx.restore();
}

export function drawPlatforms(ctx, f, dpr) {
  worldTransform(ctx, f, dpr);
  ctx.save();
  ctx.scale(A, A);
  for (const p of f.map.platformView) {
    if (p.state === 2 && p.fall > 4) continue; // dropped out of sight
    ctx.save();
    if (p.state === 2) ctx.globalAlpha = Math.max(0, 1 - p.fall / 4);
    if (p.state === 1) ctx.translate((Math.random() - 0.5) * 0.12 * (0.3 + p.shake), (Math.random() - 0.5) * 0.05);
    drawPlatformArt(ctx, p, f);
    ctx.restore();
  }
  ctx.restore();
}

// One platform's art in map units (also used to bake platform textures for PixiJS).
export function drawPlatformArt(ctx, p, f) {
  if (f.art) f.art.platform(ctx, p, f.map); else drawPlatform(ctx, p, f.theme, f.map);
}

// Everything over the platforms: drawUnder (zones and barriers behind the fighters), drawFighters
// (swing trails and stickmen with their weapons), drawOver (projectiles, summons, ropes, effects,
// hazard, particles, numbers, then the screen-space overlay).
export function drawFront(ctx, f, dpr, opts = {}) {
  drawUnder(ctx, f, dpr);
  drawCutouts(ctx, f, dpr);
  drawFighters(ctx, f, dpr);
  drawOver(ctx, f, dpr, opts);
}

export const hasUnder = (engine) => engine.entities.some((e) => e.layer === 'back');

export function drawUnder(ctx, f, dpr) {
  worldTransform(ctx, f, dpr);
  for (const e of f.engine.entities) if (e.layer === 'back') e.draw(ctx, fxArt);
}

// Flat pictures standing in the world (the market street's crowd and goods, game/bazaar.js), behind the
// fighters: world.cutouts = [{ img, n, frame, x, y, w, h, flip, a (opacity), add (light) }]. img: a canvas of n frames side by
// side; x, y: the middle of the bottom edge and w, h the size, in world units.
export function drawCutouts(ctx, f, dpr) {
  if (!f.engine.cutouts?.length) return;
  worldTransform(ctx, f, dpr);
  for (const c of f.engine.cutouts) {
    const fw = c.img.width / c.n;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.flip ? -1 : 1, -1);
    ctx.globalAlpha = c.a ?? 1;
    if (c.add) ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(c.img, c.frame * fw, 0, fw, c.img.height, -c.w / 2, -c.h, c.w, c.h);
    ctx.restore();
  }
}

export function drawFighters(ctx, f, dpr) {
  const { engine } = f;
  worldTransform(ctx, f, dpr);
  const fighters = engine.fighters ?? engine.players; // players and their clones
  for (const p of fighters) drawTrail(ctx, p);
  for (const p of fighters) drawLooksTrail(ctx, p, engine.time);
  for (const p of fighters) drawStickman(ctx, p, engine.time);
}

export function drawOver(ctx, f, dpr, opts = {}) {
  const { engine } = f;
  worldTransform(ctx, f, dpr);
  // PixiJS particles (particleArt.js) also draw the ready twinkles; the 2D versions are the
  // fallback until Pixi has loaded.
  const sparkles = readySparkles(engine);
  const particles = visibleParticles(engine.particles);
  // opts.pixiParticles === false: plain 2D particles, without starting the PixiJS particle renderer
  // (GameView, while its PixiJS game renderer is starting).
  const pixiFx = particlesReady(opts.pixiParticles !== false);
  if (!pixiFx) for (const p of sparkles) drawReadySparkle(ctx, p, engine.time);
  drawFrontEntities(ctx, f);
  drawEffects(ctx, engine);
  drawMapFront(ctx, f);
  if (!pixiFx || !drawGameParticles(ctx, particles, sparkles, engine.time)) drawParticles(ctx, particles);
  drawAmbientFront(ctx, f);
  for (const p of engine.players) drawShieldRing(ctx, p);
  drawNumbers(ctx, engine);
  drawScreenOverlay(ctx, f, dpr, opts);
}

// Pieces of drawOver, for renderers that draw some of them natively (src/render/pixi). The world
// pieces expect the world transform (worldTransform) to be set.
export const readySparkles = (engine) => engine.players.filter((p) => p.alive && p.readyColor && !p.weaponIsHidden);

// Projectiles, summons and ropes, plus the aim guides.
export function drawFrontEntities(ctx, f) {
  const { engine } = f;
  for (const e of engine.entities) if (e.layer !== 'back' && e.layer !== 'none') e.draw(ctx, fxArt);
  for (const p of engine.players) if (p.alive && p.weapon.aimArc && p.readyColor) drawAimArc(ctx, p);
  for (const p of engine.players) if (p.alive && p.arcade && p.weapon.kit?.laserSight) drawLaserSight(ctx, p);
}

// Map foreground and the hazard (water / lava band, or the sudden-death field).
export function drawMapFront(ctx, f) {
  const { art, theme, map, view, screenView } = f;
  ctx.save();
  ctx.scale(A, A);
  if (art?.front) art.front(ctx, map, view);
  if (art?.drawHazard) art.drawHazard(ctx, map, view);
  else if (theme.hazard) drawHazard(ctx, map, theme.hazard, screenView);
  else if (map.hazardY > map.arena.deathY + 0.05) drawRisingField(ctx, map, screenView, art?.rise ?? '#ff3c5a');
  if (art?.afterHazard) art.afterHazard(ctx, map, view);
  ctx.restore();
}

export function drawAmbientFront(ctx, f) {
  const { art, map, view } = f;
  ctx.save();
  ctx.scale(A, A);
  if (art) art.ambient(ctx, map, view, 'front'); else drawAmbient(ctx, map, view, 'front');
  ctx.restore();
}

// Screen-space overlay (CSS pixels): overhead tags, K.O. blasts, off-screen bubbles, the 2D
// ability panel (when the stage HUD is off) and screen flashes.
export function drawScreenOverlay(ctx, f, dpr, opts = {}) {
  const { engine, w, h } = f;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Overhead tags (names on by default; the menu backdrop turns them off) and your marker.
  if (opts.tags === 'emotes') engine.players.forEach((p) => drawTag(ctx, engine, p, null, false, true));
  else if (opts.tags !== false) {
    const names = opts.names ?? true;
    engine.players.forEach((p, i) => drawTag(ctx, engine, p, tagLabel(i, opts.local, opts.allies), names));
  }
  for (const fx of engine.effects) if (fx.kind === 'koblast') drawKoBlast(ctx, engine, fx, w, h);
  drawOffscreen(ctx, engine, w, h, dpr);
  drawAbilityPanels(ctx, f, opts);
  drawFlashes(ctx, f);
}

export function tagLabel(i, local = [], allies = []) {
  const n = local.indexOf(i);
  if (n < 0) return allies?.includes(i) ? 'ALLY' : null; // v31: teammates
  return local.length === 1 ? 'YOU' : `P${n + 1}`;
}

// v31: an emote bubble's state ({ icon, scale, alpha, rise }) or null when none shows.
export function emoteState(p, time) {
  const e = p.emote;
  if (!e || !p.alive) return null;
  const age = time - e.t;
  if (age < 0 || age > EMOTE_TIME) return null;
  const pop = Math.min(1, age / 0.18);
  const scale = pop < 1 ? 0.4 + 0.75 * pop : 1 + 0.15 * Math.max(0, 1 - (age - 0.18) / 0.15);
  return { icon: e.icon, scale: Math.min(1.15, scale), alpha: Math.min(1, (EMOTE_TIME - age) / 0.35), rise: age * 6 };
}

// opts.plates: the PixiJS HUD plates (src/ui/stage/hud.js) show the next special instead.
export function drawAbilityPanels(ctx, f, opts = {}) {
  const { engine, w, h } = f;
  if (!opts.plates) for (const i of opts.local ?? []) if (engine.players[i]) drawAbilityPanel(ctx, engine.players[i], i, w, h, opts.local.length, opts.panelTop);
}

// Lightning strikes (map art) and 'flash' effects over the whole screen. Settings → Reduce
// flashing drops the flashes and keeps only a faint trace of lightning.
export function screenFlashes(f) {
  const out = [];
  const calm = displayPrefs().calm;
  const strike = (f.art?.flash?.(f.engine.time) ?? 0) * (calm ? 0.15 : 1);
  if (strike > 0) out.push({ color: '#dce6ff', alpha: strike });
  if (!calm) for (const fx of f.engine.effects) if (fx.kind === 'flash') out.push({ color: fx.color, alpha: (fx.life / fx.max) * 0.35 });
  return out;
}

// Settings → Damage numbers off hides the numbers but keeps word callouts (PARRY! etc.).
export const showNumber = (fx) => displayPrefs().numbers || !/\d/.test(fx.text);

function drawFlashes(ctx, f) {
  for (const fl of screenFlashes(f)) {
    ctx.globalAlpha = fl.alpha;
    ctx.fillStyle = fl.color;
    ctx.fillRect(0, 0, f.w, f.h);
  }
  ctx.globalAlpha = 1;
}

function drawSky(ctx, engine, theme, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, theme.sky[0]);
  g.addColorStop(1, theme.sky[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const px = engine.camera.x * 6;

  if (engine.arena.theme === 'dojo') {
    // misty tree trunks
    ctx.fillStyle = 'rgba(15, 80, 90, 0.35)';
    for (let i = -2; i < 8; i++) {
      const x = ((i * 260 - px * 0.3) % (w + 300) + w + 300) % (w + 300) - 150;
      ctx.fillRect(x, 0, 70 + (i % 3) * 25, h);
    }
  }
}

function drawDecorBack(ctx, engine, theme, view) {
  const { arena } = engine;
  if (arena.theme === 'dojo') {
    for (const p of arena.platforms) {
      // stone pillars with rope bands down into the water
      for (const sx of [-0.62, 0.62]) {
        const x = p.x + sx * p.hw;
        ctx.fillStyle = '#56616c';
        ctx.fillRect(x - 0.45, arena.deathY - 2, 0.9, p.y - arena.deathY + 2);
        ctx.fillStyle = '#7b2a22';
        for (const y of [p.y - 1.2, p.y - 1.8, arena.deathY + 0.8]) ctx.fillRect(x - 0.55, y, 1.1, 0.3);
      }
      if (p.roof) drawRoof(ctx, p);
    }
    // hanging rope swings
    ctx.strokeStyle = '#6b2a20';
    ctx.lineWidth = 0.12;
    for (const p of arena.platforms.filter((q) => q.roof)) {
      const y = p.y + 8;
      for (const sx of [-0.55, 0.55]) {
        ctx.beginPath(); ctx.moveTo(p.x + sx * p.hw, y); ctx.lineTo(p.x + sx * p.hw, y + 20); ctx.stroke();
      }
      ctx.fillStyle = '#a3b0bb';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(p.x - p.hw * 0.45 + (i * p.hw * 0.9) / 5, y, 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawRoof(ctx, p) {
  const y = p.y + 4.6;
  const hw = p.hw + 0.9;
  ctx.fillStyle = '#5a2a1f';
  ctx.fillRect(p.x - p.hw * 0.75, p.y + p.hh, 0.35, 4.6);
  ctx.fillRect(p.x + p.hw * 0.75 - 0.35, p.y + p.hh, 0.35, 4.6);
  ctx.fillStyle = '#8a3b2a';
  ctx.fillRect(p.x - hw * 0.95, y - 0.5, hw * 1.9, 0.35);
  // tiled roof
  ctx.beginPath();
  ctx.moveTo(p.x - hw - 0.6, y + 0.2);
  ctx.quadraticCurveTo(p.x - hw * 0.5, y + 0.6, p.x - hw * 0.35, y + 1.9);
  ctx.lineTo(p.x + hw * 0.35, y + 1.9);
  ctx.quadraticCurveTo(p.x + hw * 0.5, y + 0.6, p.x + hw + 0.6, y + 0.2);
  ctx.closePath();
  ctx.fillStyle = '#9b3b2b';
  ctx.fill();
  ctx.strokeStyle = '#5a2019';
  ctx.lineWidth = 0.12;
  ctx.stroke();
  ctx.lineWidth = 0.06;
  for (let i = 1; i < 8; i++) {
    const x = p.x - hw * 0.8 + (i * hw * 1.6) / 8;
    ctx.beginPath(); ctx.moveTo(x, y + 0.4); ctx.lineTo(x * 0.85 + p.x * 0.15, y + 1.85); ctx.stroke();
  }
}

function drawPlatform(ctx, p, theme, engine) {
  const s = theme.slab;
  const x0 = p.x - p.hw, y0 = p.y - p.hh, wdt = p.hw * 2, hgt = p.hh * 2;
  ctx.fillStyle = s.shade;
  ctx.fillRect(x0 + 0.15, y0 - 0.15, wdt - 0.3, hgt);
  ctx.fillStyle = s.fill;
  ctx.fillRect(x0, y0, wdt, hgt);

  if (engine.arena.theme === 'dojo') {
    // moss on the top edge with drips
    ctx.fillStyle = s.top;
    ctx.fillRect(x0, y0 + hgt - 0.14, wdt, 0.14);
    for (let i = 0; i < wdt / 1.3; i++) {
      const dx = x0 + 0.4 + i * 1.3 + ((i * 37) % 5) * 0.1;
      ctx.beginPath();
      ctx.ellipse(dx, y0 + hgt - 0.18, 0.18, 0.12 + ((i * 13) % 4) * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Smash-style K.O. blast: a burst of the fighter's colour shooting in from the screen edge
// nearest to where they went out.
function drawKoBlast(ctx, engine, fx, w, h) {
  const s = worldToScreen(engine, fx);
  if (!s) return;
  let x = Math.max(0, Math.min(w, s.x)), y = Math.max(0, Math.min(h, s.y));
  const edge = Math.min(x, w - x, y, h - y);
  if (edge === x) x = 0; else if (edge === w - x) x = w; else if (edge === y) y = 0; else y = h;
  const t = 1 - fx.life / fx.max;
  const ang = Math.atan2(h / 2 - y, w / 2 - x);
  const len = Math.max(w, h) * (0.35 + 0.75 * Math.min(1, t * 4));
  const wid = Math.min(w, h) * 0.32 * (1 - t) ** 1.5;
  if (wid < 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const g = ctx.createLinearGradient(0, 0, len, 0);
  g.addColorStop(0, fx.color); g.addColorStop(0.6, fx.color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(0, -wid); ctx.lineTo(len, 0); ctx.lineTo(0, wid); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.moveTo(0, -wid * 0.35); ctx.lineTo(len * 0.75, 0); ctx.lineTo(0, wid * 0.35); ctx.closePath(); ctx.fill();
  // spikes fanning out around the beam
  ctx.fillStyle = fx.color;
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * 2.2, l = len * (0.3 + ((i * 37) % 5) * 0.08);
    ctx.save(); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(0, -wid * 0.12); ctx.lineTo(l, 0); ctx.lineTo(0, wid * 0.12); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// Off-screen bubbles: a fighter outside the view shows up in a round magnifier at the screen edge,
// with a pointer toward them; the bubble shrinks the further away they are.
export function drawOffscreen(ctx, engine, w, h, dpr) {
  const m = 48;
  for (const p of engine.players) {
    if (!p.alive) continue;
    const s = worldToScreen(engine, p.center);
    if (!s || (s.x > -10 && s.x < w + 10 && s.y > -10 && s.y < h + 10)) continue;
    const bx = Math.max(m, Math.min(w - m, s.x)), by = Math.max(m, Math.min(h - m, s.y));
    const dist = Math.hypot(s.x - bx, s.y - by);
    const R = 34 * Math.max(0.55, Math.min(1, 1 - dist / 900));
    const ang = Math.atan2(s.y - by, s.x - bx);
    ctx.save();
    // pointer
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(bx + Math.cos(ang) * (R + 14), by + Math.sin(ang) * (R + 14));
    ctx.lineTo(bx + Math.cos(ang + 0.45) * (R + 2), by + Math.sin(ang + 0.45) * (R + 2));
    ctx.lineTo(bx + Math.cos(ang - 0.45) * (R + 2), by + Math.sin(ang - 0.45) * (R + 2));
    ctx.closePath(); ctx.fill();
    // bubble
    ctx.beginPath(); ctx.arc(bx, by, R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,14,28,0.72)'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = p.color; ctx.stroke();
    ctx.clip();
    // the fighter, magnified inside
    const k = R / 2.7;
    ctx.translate(bx, by);
    ctx.scale(k, -k);
    const c = p.center;
    ctx.translate(-c.x, -c.y - 0.5);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    drawStickman(ctx, p, engine.time);
    ctx.restore();
  }
}

// Sudden death on maps with no water / lava: a glowing energy field rising from below.
function drawRisingField(ctx, map, view, color) {
  const top = map.hazardY + 0.4, t = map.time;
  const n = parseInt(color.slice(1), 16);
  const c = (a) => `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  const g = ctx.createLinearGradient(0, top, 0, top - 8);
  g.addColorStop(0, c(0.75)); g.addColorStop(1, c(0.25));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(view.x0 - 2, top - 60);
  for (let x = view.x0 - 2; x <= view.x1 + 2; x += 0.5) ctx.lineTo(x, top + Math.sin(x * 0.8 + t * 3) * 0.2);
  ctx.lineTo(view.x1 + 2, top - 60);
  ctx.closePath(); ctx.fill();
  ctx.shadowColor = color; ctx.shadowBlur = 16;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.1;
  ctx.beginPath();
  for (let x = view.x0 - 2; x <= view.x1 + 2; x += 0.5) ctx.lineTo(x, top + Math.sin(x * 0.8 + t * 3) * 0.2);
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function drawHazard(ctx, engine, hz, view) {
  const top = (engine.hazardY ?? engine.arena.deathY) + 0.4;
  const t = engine.time;
  const wave = (x, amp, k, sp) => top + Math.sin(x * k + t * sp) * amp;
  const band = (offset, fill, amp, k, sp) => {
    ctx.beginPath();
    ctx.moveTo(view.x0, top - 40);
    for (let x = view.x0; x <= view.x1; x += 0.5) ctx.lineTo(x, wave(x, amp, k, sp) - offset);
    ctx.lineTo(view.x1, top - 40);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  band(0, hz.top, 0.25, 0.7, 2.2);
  band(0.25, hz.body, 0.3, 0.55, -1.6);
  band(1.4, hz.deep, 0.2, 0.4, 1.1);
  ctx.strokeStyle = hz.foam;
  ctx.lineWidth = 0.08;
  ctx.globalAlpha = 0.7;
  for (let x = Math.floor(view.x0 / 3) * 3 - 3 + ((t * 2) % 3); x < view.x1; x += 3) {
    const y = wave(x, 0.25, 0.7, 2.2) - 0.7;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 1.2, y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function limb(ctx, part, width) {
  const { body, def } = part;
  const a = body.getWorldPoint({ x: 0, y: def.len / 2 });
  const b = body.getWorldPoint({ x: 0, y: -def.len / 2 });
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

// ---- Particles and motion effects ---------------------------------------------------------------

function drawParticles(ctx, list) {
  ctx.lineCap = 'round';
  for (const pt of list) {
    const k = Math.max(0, Math.min(1, pt.life / (pt.max ?? 0.5)));
    ctx.globalAlpha = Math.min(1, k * 1.6);
    switch (pt.shape) {
      case 'streak': {
        const len = 0.025;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 0.09 * (0.5 + k);
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - pt.vx * len * 2, pt.y - pt.vy * len * 2);
        ctx.stroke();
        break;
      }
      case 'star': {
        const r = 0.16 * (0.4 + k);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.spin * (1 - k) * 3);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const rr = i % 2 ? r * 0.35 : r;
          ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'smoke':
        ctx.globalAlpha = k * 0.45;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 0.15 + (1 - k) * 0.45, 0, Math.PI * 2);
        ctx.fill();
        break;
      default:
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.shape === 'dot' ? 0.12 * k + 0.03 : 0.09, 0, Math.PI * 2);
        ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// Swing trail: a fading ribbon behind the weapon tip while it moves fast (render-side history,
// so it works the same for local and online views).
const trails = new WeakMap();
function drawTrail(ctx, p) {
  let tr = trails.get(p);
  if (!tr) { tr = []; trails.set(p, tr); }
  if (!p.alive || p.weaponIsHidden || !p.weaponBodies?.length) { tr.length = 0; return; }
  const tip = p.weaponTip;
  const mid = p.weaponBodies[0].body.getWorldPoint({ x: 0, y: -0.9 * (p.artScale?.l ?? 1) });
  tr.push({ tip: { x: tip.x, y: tip.y }, mid: { x: mid.x, y: mid.y } });
  if (tr.length > 7) tr.shift();
  if (tr.length < 3) return;
  const a = tr[0].tip, b = tr[tr.length - 1].tip;
  const speed = Math.hypot(b.x - a.x, b.y - a.y) / tr.length;
  if (speed < 0.12) return;
  const color = p.readyColor ?? (p.has?.('dash') || p.has?.('spin') ? '#fff3a0' : p.color);
  ctx.save();
  ctx.globalAlpha = Math.min(0.55, speed * 1.2);
  ctx.fillStyle = color;
  ctx.beginPath();
  tr.forEach((q, i) => (i ? ctx.lineTo(q.tip.x, q.tip.y) : ctx.moveTo(q.tip.x, q.tip.y)));
  for (let i = tr.length - 1; i >= 0; i--) ctx.lineTo(tr[i].mid.x, tr[i].mid.y);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = Math.min(0.9, speed * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  tr.slice(-4).forEach((q, i) => (i ? ctx.lineTo(q.tip.x, q.tip.y) : ctx.moveTo(q.tip.x, q.tip.y)));
  ctx.stroke();
  ctx.restore();
}

// Twinkles orbiting the weapon tip while a special is ready.
function drawReadySparkle(ctx, p, time) {
  const tip = p.weaponTip;
  ctx.save();
  ctx.fillStyle = p.readyColor;
  ctx.shadowColor = p.readyColor;
  ctx.shadowBlur = 12;
  for (let i = 0; i < 3; i++) {
    const a = time * 5 + (i * Math.PI * 2) / 3;
    const r = 0.35 + Math.sin(time * 7 + i) * 0.1;
    const s = 0.07 + 0.04 * Math.sin(time * 11 + i * 2);
    ctx.beginPath();
    ctx.arc(tip.x + Math.cos(a) * r, tip.y + Math.sin(a) * r, Math.max(0.02, s), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Ambient arena particles, a pure function of time (no state): dojo petals and leaves drifting
// down (dust on the plain fallback theme). Drawn in unscaled map units.
function drawAmbient(ctx, map, view, layer) {
  const theme = map.arena.theme;
  const t = map.time;
  const n = Math.round((layer === 'back' ? 26 : 10) * (map.detail ?? 1));
  const x0 = view.x0 - 4, w = view.x1 - view.x0 + 8;
  const top = 18, bottom = map.arena.deathY - 1;
  const hgt = top - bottom;
  for (let i = 0; i < n; i++) {
    const seed = i * 12.9898 + (layer === 'front' ? 78.233 : 0);
    const r1 = fract(Math.sin(seed) * 43758.5);
    const r2 = fract(Math.sin(seed * 1.7) * 23421.6);
    const speed = 0.4 + r2 * 0.8;
    let x = x0 + fract(r1 + t * 0.01 * (r2 - 0.5)) * w;
    let y;
    y = top - fract(r2 + t * speed * 0.05) * hgt;
    x += Math.sin(t * (0.8 + r1) + i) * 0.8;
    const fade = Math.min(1, (y - bottom) / 2, (top - y) / 2);
    if (fade <= 0) continue;
    ctx.globalAlpha = fade * (layer === 'front' ? 0.85 : 0.5);
    if (theme === 'dojo') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * (1 + r1) + i);
      ctx.fillStyle = i % 3 ? '#ffc0d8' : '#a5cf3b';
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.18, 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha *= 0.4;
      ctx.beginPath();
      ctx.arc(x, y, 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
const fract = (v) => v - Math.floor(v);

// Shuriken Fireball: a roaring ball of fire in place of the fighter (flame tongues licking out
// from a white-hot core, ringed in the fighter's colour).
export const fireTongues = (time) => Array.from({ length: 11 }, (_, i) => {
  const a = (i / 11) * Math.PI * 2 + time * 1.6;
  return { a, len: 1.25 + 0.35 * Math.abs(Math.sin(time * 9 + i * 2.3)) + 0.2 * Math.sin(time * 23 + i) };
});
function drawFireball(ctx, p, time) {
  const c = p.center;
  const r = 1.2 * S;
  ctx.save();
  ctx.shadowColor = '#ff7a1f'; ctx.shadowBlur = 30;
  ctx.fillStyle = '#ff5a1f';
  ctx.beginPath();
  for (const { a, len } of fireTongues(time)) {
    ctx.lineTo(c.x + Math.cos(a - 0.22) * r * 0.85, c.y + Math.sin(a - 0.22) * r * 0.85);
    ctx.lineTo(c.x + Math.cos(a) * r * len, c.y + Math.sin(a) * r * len);
    ctx.lineTo(c.x + Math.cos(a + 0.22) * r * 0.85, c.y + Math.sin(a + 0.22) * r * 0.85);
  }
  ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  const g = ctx.createRadialGradient(c.x, c.y, r * 0.05, c.x, c.y, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#fff3a0'); g.addColorStop(0.65, '#ffb02e'); g.addColorStop(1, '#ff5a1f');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = p.color; ctx.lineWidth = 0.1 * S;
  ctx.beginPath(); ctx.arc(c.x, c.y, r * 0.95, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// v36: how visible a fighter under Moonlit Hunt's veil is drawn.
export const VEIL_ALPHA = 0.16;

// v36: Wine Flood's drunk fighters: three wobbling purple bubbles rising over the head.
export function drunkBubbles(p, time) {
  const h = p.headPos;
  return [0, 1, 2].map((i) => {
    const k = (time * 0.9 + i / 3) % 1;
    // beside the head, rising (over it, the HP bar would hide them)
    return { x: h.x + (0.6 + Math.sin(time * 5 + i * 2) * 0.15) * S, y: h.y + (-0.2 + k * 0.9) * S, r: (0.07 + 0.05 * (1 - k)) * S, a: 1 - k };
  });
}

export function drawStickman(ctx, p, time) {
  if (p.alive && p.has('ball')) { drawFireball(ctx, p, time); return; }
  const color = p.alive ? p.color : '#8c8f99';
  const t = RIG.thickness * 1.15;
  const head = p.parts.head;
  const hp = head.body.getPosition();
  const c = p.center;
  const k = p.drawScale;

  ctx.save();
  if (p.alive && p.has('veil')) ctx.globalAlpha *= VEIL_ALPHA; // v36 Moonlit Hunt
  if (k !== 1) { ctx.translate(c.x, c.y); ctx.scale(k, k); ctx.translate(-c.x, -c.y); }
  drawCape(ctx, p, time); // cosmetics (v19): cape behind, hat on the head, gloves over the weapon grip
  if (p.has('invuln') || p.has('fly')) { ctx.shadowColor = p.has('fly') ? '#ff9a2a' : '#ffffff'; ctx.shadowBlur = 22; }
  else if (p.alive && p.hp < 0.3) { ctx.shadowColor = '#ff2a2a'; ctx.shadowBlur = 10 + 10 * Math.sin(time * 10); } // danger pulse

  // outline pass, then colour pass
  ctx.strokeStyle = OUTLINE;
  for (const name of LIMBS) limb(ctx, p.parts[name], t + 0.2 * S);
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(hp.x, hp.y, head.def.radius + 0.1 * S, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  const body = p.has('freeze') ? '#bfe9ff' : color;
  ctx.strokeStyle = body;
  for (const name of LIMBS) limb(ctx, p.parts[name], t);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(hp.x, hp.y, head.def.radius, 0, Math.PI * 2);
  ctx.fill();
  drawHat(ctx, p, time);
  drawCharm(ctx, p, time); // v29: over the hip, under the weapon

  if (!p.weaponIsHidden) {
    const head = p.weaponBodies.find((wb) => wb.art === 'flailHead');
    if (head) drawChain(ctx, flailChain(p, head));
    for (const wb of p.weaponBodies) {
      if (p.has('dash') || p.has('spin')) { ctx.shadowColor = '#fff3a0'; ctx.shadowBlur = 18; }
      const cyc = (time + p.id * 0.83) % 3;
      drawWeapon(ctx, wb.art ?? p.weaponKey, wb.body, p.alive ? p.color : '#8c8f99', {
        ready: p.alive ? p.readyColor : null, tint: p.artTint, scale: wb.loose ? { l: S * WEAPON_SCALE, w: S * WEAPON_SCALE } : p.artScale, t: time,
        glint: p.alive && wb === p.weaponBodies[0] && cyc < 0.35 ? cyc / 0.35 : 0,
      });
      ctx.shadowBlur = 0;
    }
  }
  drawGloves(ctx, p, time);
  ctx.restore();
  drawStatus(ctx, p, time);
}

// Flail: the chain from the handle's ring to the spiked head (links along the segment).
export function flailChain(p, head) {
  const main = p.weaponBodies[0];
  const a = main.body.getWorldPoint({ x: 0, y: -0.86 * p.artScale.l });
  const b = head.body.getPosition();
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(2, Math.round(d / 0.16));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
}
function drawChain(ctx, pts) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.12 * S;
  ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
  ctx.strokeStyle = '#c8ced8'; ctx.lineWidth = 0.06 * S;
  for (let i = 0; i < pts.length - 1; i += 2) { ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[i + 1].x, pts[i + 1].y); ctx.stroke(); }
}

// Small overlays for crowd-control states.
// Primal Instinct (v23, Claws): two eyes blazing orange on the side the fighter faces.
export function instinctEyes(p, time) {
  const h = p.headPos, r = p.parts.head.def.radius, f = p.facing < 0 ? -1 : 1;
  const flick = 0.8 + 0.2 * Math.sin(time * 18);
  return [[0.32, 0.18], [0.72, 0.14]].map(([dx, dy]) => ({ x: h.x + f * r * dx, y: h.y + r * dy, glow: r * 0.42 * flick, core: r * 0.15 }));
}

function drawStatus(ctx, p, time) {
  if (!p.alive) return;
  const h = p.headPos;
  if (p.has('instinct')) {
    for (const e of instinctEyes(p, time)) {
      ctx.fillStyle = 'rgba(255,120,20,0.35)'; ctx.beginPath(); ctx.arc(e.x, e.y, e.glow, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(e.x, e.y, e.core, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.arc(e.x, e.y, e.core * 0.45, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (p.has('stun')) {
    for (let i = 0; i < 3; i++) {
      const a = time * 6 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = '#ffe23c';
      ctx.beginPath();
      ctx.arc(h.x + Math.cos(a) * 0.6 * S, h.y + (0.6 + Math.sin(a) * 0.15) * S, 0.09 * S, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (p.has('bind')) {
    ctx.strokeStyle = '#b06bff';
    ctx.lineWidth = 0.06 * S;
    ctx.setLineDash([0.15 * S, 0.1 * S]);
    ctx.beginPath();
    ctx.ellipse(p.center.x, p.center.y, 0.8 * S, 1.6 * S, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (p.has('drunk')) {
    for (const b of drunkBubbles(p, time)) {
      ctx.globalAlpha = b.a;
      ctx.fillStyle = '#b04fd0'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(b.x - b.r * 0.3, b.y + b.r * 0.3, b.r * 0.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (p.has('slow')) {
    ctx.strokeStyle = 'rgba(60,255,106,0.8)';
    ctx.lineWidth = 0.05 * S;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 0.75 * S, time * 2, time * 2 + 4);
    ctx.stroke();
  }
}

function drawAimArc(ctx, p) {
  const g = -9.81 * 1.5 * 0.9;
  const v = { x: p.aim.x * 14, y: p.aim.y * 14 };
  const o = p.weaponTip;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  for (let i = 1; i < 14; i++) {
    const tt = i * 0.06;
    ctx.beginPath();
    ctx.arc(o.x + v.x * tt, o.y + v.y * tt + 0.5 * g * tt * tt, 0.05, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEffects(ctx, engine) {
  for (const fx of engine.effects) {
    const k = fx.life / fx.max;
    if (fx.kind === 'blast') {
      ctx.strokeStyle = fx.color;
      ctx.globalAlpha = k;
      ctx.lineWidth = 0.15 * k + 0.03;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.r * (1 - k * 0.6), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = fx.color;
      ctx.globalAlpha = k * 0.25;
      ctx.fill();
    } else if (fx.kind === 'ring') {
      // Expanding shockwave ring (flat: an ellipse on the ground / water surface).
      ctx.strokeStyle = fx.color;
      ctx.globalAlpha = k;
      ctx.lineWidth = 0.25 * k + 0.04;
      const r = fx.r * (1 - k * k * 0.85 + 0.15);
      ctx.beginPath();
      if (fx.flat) ctx.ellipse(fx.x, fx.y, r, r * 0.25, 0, 0, Math.PI * 2);
      else ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'text') {
      // Big pop-up callout (K.O.!, RING OUT!): punches in, holds, floats up and fades.
      const t = 1 - k;
      const pop = t < 0.15 ? 0.4 + (t / 0.15) * 0.9 : t < 0.25 ? 1.3 - ((t - 0.15) / 0.1) * 0.3 : 1;
      ctx.save();
      ctx.translate(fx.x, fx.y + t * 1.2);
      ctx.scale(pop, -pop);
      ctx.rotate(Math.sin(t * 20) * 0.04);
      ctx.globalAlpha = Math.min(1, k * 3);
      ctx.font = "1.7px 'Lilita One', 'Arial Rounded MT Bold', sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.42;
      ctx.strokeStyle = OUTLINE;
      ctx.strokeText(fx.text, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(fx.text, 0, 0);
      ctx.lineWidth = 0.08;
      ctx.strokeStyle = fx.color;
      ctx.strokeText(fx.text, 0, 0);
      ctx.restore();
    } else if (fx.kind === 'slash') {
      ctx.strokeStyle = fx.color;
      ctx.globalAlpha = k;
      ctx.lineWidth = 0.35 * k;
      ctx.beginPath();
      ctx.moveTo(fx.a.x, fx.a.y);
      ctx.lineTo(fx.b.x, fx.b.y);
      ctx.stroke();
    } else if (fx.kind === 'fist') {
      // Barrage: a ghostly fist punching out along its angle, with speed lines behind it.
      const s = fistShape(fx, k);
      ctx.globalAlpha = s.alpha;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.05 * S;
      for (const [a, b] of s.lines) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      ctx.fillStyle = fx.color; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.05 * S;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.arc(s.x - s.r * 0.3, s.y + s.r * 0.3, s.r * 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (fx.kind === 'claw') {
      const s = clawShape(fx, k);
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = fx.color; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.04;
      for (const pts of s.polys) { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    } else if (fx.kind === 'quake') {
      // Dribble Quake: a wave of earth bursting up from the floor and rolling outward.
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.fillStyle = fx.color;
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.05 * S;
      ctx.beginPath(); quakePath(fx, k).forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

// Claw imprint (v23, Claws' Furious Slashes / Pounce), shared with the PixiJS renderer: three curved
// rakes slashed in fast, tapering at both ends, then fading. Returns { polys: [[{x, y}…]…], alpha }.
export function clawShape(fx, k) {
  const t = 1 - k;
  const reveal = Math.min(1, t * 5);
  const cos = Math.cos(fx.tilt ?? 0), sin = Math.sin(fx.tilt ?? 0);
  const s = fx.size ?? 1.6;
  const to = (x, y) => ({ x: fx.x + (x * cos - y * sin) * fx.face * s, y: fx.y + (x * sin + y * cos) * s });
  const polys = [-1, 0, 1].map((j) => {
    const left = [], right = [];
    const n = 10;
    for (let i = 0; i <= n * reveal; i++) {
      const u = i / n;
      const x = j * 0.32 - 0.45 + u * 0.9 + Math.sin(u * Math.PI) * 0.18;
      const y = 0.85 - u * 1.7;
      const w = 0.11 * Math.sin(Math.max(0.05, u) * Math.PI) * (j ? 0.85 : 1);
      left.push(to(x - w, y - w * 0.4));
      right.push(to(x + w, y + w * 0.4));
    }
    return [...left, ...right.reverse()];
  });
  return { polys: polys.filter((p) => p.length > 2), alpha: Math.min(1, k * 2.5) };
}

// Barrage fist, shared with the PixiJS renderer: centre, radius, speed lines, opacity.
export function fistShape(fx, k) {
  const t = 1 - k;
  const ux = Math.cos(fx.angle), uy = Math.sin(fx.angle);
  const x = fx.x + ux * t * 0.6, y = fx.y + uy * t * 0.6;
  const r = 0.28 * S * (0.8 + 0.4 * t);
  const nx = -uy, ny = ux;
  const lines = [-1, 0, 1].map((o) => [
    { x: x - ux * r * 1.2 + nx * o * r * 0.5, y: y - uy * r * 1.2 + ny * o * r * 0.5 },
    { x: x - ux * r * (2.4 + Math.abs(o) * 0.4) + nx * o * r * 0.5, y: y - uy * r * (2.4 + Math.abs(o) * 0.4) + ny * o * r * 0.5 },
  ]);
  return { x, y, r, lines, alpha: Math.min(1, k * 2.5) * 0.85 };
}

// Dribble Quake wave outline (world points), rising then sinking as it rolls outward.
export function quakePath(fx, k) {
  const t = 1 - k;
  const hgt = fx.r * 1.4 * Math.sin(Math.min(1, t * 1.6) * Math.PI);
  const w = fx.r * 1.2;
  const x0 = fx.x + fx.dir * t * 0.8;
  const pts = [{ x: x0 - w, y: fx.y }];
  for (let i = 1; i < 8; i++) {
    const u = i / 8;
    pts.push({ x: x0 - w + u * 2 * w, y: fx.y + hgt * Math.sin(u * Math.PI) * (1 + 0.25 * Math.sin(u * 9 + fx.dir)) });
  }
  pts.push({ x: x0 + w, y: fx.y });
  return pts;
}

function drawLaserSight(ctx, p) {
  const o = p.weaponTip;
  const hit = p.rayGround?.(o, 30, p.aim);
  const len = hit ? hit.dist : 30;
  ctx.strokeStyle = 'rgba(255,60,60,0.55)';
  ctx.lineWidth = 0.05;
  ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + p.aim.x * len, o.y + p.aim.y * len); ctx.stroke();
  ctx.fillStyle = 'rgba(255,60,60,0.9)';
  ctx.beginPath(); ctx.arc(o.x + p.aim.x * len, o.y + p.aim.y * len, 0.1, 0, Math.PI * 2); ctx.fill();
}

// Party rules: damage numbers float up from hits in the attacker's colour.
function drawNumbers(ctx, engine) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const fx of engine.effects) {
    if (fx.kind !== 'num' || !showNumber(fx)) continue;
    const k = fx.life / fx.max;
    const size = (fx.big ? 0.95 : 0.7) * (1 + (1 - k) * 0.15);
    ctx.save();
    ctx.translate(fx.x, fx.y + (1 - k) * 1.2);
    ctx.scale(1, -1);
    ctx.globalAlpha = Math.min(1, k * 2);
    ctx.font = `${size}px 'Lilita One', 'Arial Rounded MT Bold', sans-serif`;
    ctx.lineWidth = 0.16;
    ctx.strokeStyle = OUTLINE;
    ctx.strokeText(fx.text, 0, 0);
    ctx.fillStyle = fx.fill ?? (fx.big ? '#ffe23c' : '#ffffff');
    ctx.fillText(fx.text, 0, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// Bottom-corner panel for a local player: next special (name, colour, recharge) and primary.
// panelTop: draw under the top bar instead (touch screens keep the bottom corners for sticks).
function drawAbilityPanel(ctx, p, i, w, h, nLocal, panelTop) {
  if (!p.arcade || !p.alive) return;
  const kit = p.weapon.kit;
  const special = p.readyColor ? null : nextSpecial(p);
  const name = p.readyColor ? readyName(p) : special?.name ?? kit.specials[0].name;
  const color = p.readyColor ?? special?.color ?? '#a8893a';
  const right = nLocal > 1 && i === 1;
  const x = right ? w - 16 : 16, y = panelTop ? 116 : h - 16;
  const r = 22;
  const cx = right ? x - r : x + r, cy = y - r;
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = 'rgba(20,24,38,0.65)';
  ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.charge ?? 0)); ctx.stroke();
  ctx.fillStyle = p.readyColor ? color : '#6c7585';
  ctx.font = "20px 'Lilita One', 'Arial Rounded MT Bold', sans-serif";
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★', cx, cy + 1);
  ctx.textAlign = right ? 'right' : 'left';
  const tx = right ? cx - r - 10 : cx + r + 10;
  ctx.lineWidth = 4; ctx.strokeStyle = OUTLINE; ctx.lineJoin = 'round';
  ctx.font = "17px 'Lilita One', 'Arial Rounded MT Bold', sans-serif";
  ctx.strokeText(name, tx, cy - 8); ctx.fillStyle = p.readyColor ? '#ffffff' : '#c8ced8'; ctx.fillText(name, tx, cy - 8);
  ctx.font = "13px 'Lilita One', 'Arial Rounded MT Bold', sans-serif";
  const prim = `${kit.primary.name}${p.ab?.pcd > 0 ? '' : ' ✓'}`;
  ctx.strokeText(prim, tx, cy + 11); ctx.fillStyle = '#e8ecf2'; ctx.fillText(prim, tx, cy + 11);
  ctx.restore();
}

function readyName(p) {
  return recastName(p) ?? p.weapon.kit.specials.find((s) => s.color === p.readyColor)?.name ?? '';
}

// Energy shield charge (PlayerAbility skillBar while holding down): a ring closing around the
// fighter (world space; the bar is in the overhead tag).
function drawShieldRing(ctx, p) {
  if (!p.alive || !(p.shieldCharge > 0)) return;
  const c = p.center;
  ctx.save();
  ctx.shadowColor = p.color; ctx.shadowBlur = 12;
  ctx.strokeStyle = p.color; ctx.globalAlpha = 0.35 + 0.5 * p.shieldCharge;
  ctx.lineWidth = 0.08 * S;
  ctx.beginPath();
  ctx.arc(c.x, c.y, CONTROL.shieldRadius * S * (1.25 - 0.25 * p.shieldCharge), Math.PI / 2, Math.PI / 2 + Math.PI * 2 * p.shieldCharge);
  ctx.stroke();
  ctx.restore();
}

// Overhead tag in screen pixels (stays readable at any zoom): name in the fighter's colour, the
// HP bar (src/render/hpBar.js: drains with a drag, flashes and shakes on hits), the special recharge bar, and jump /
// shield charge. Fighters played on this screen get a bobbing pointer ("YOU", or P1 / P2).
const TAG_FONT = "'Lilita One', 'Arial Rounded MT Bold', sans-serif";
function drawTag(ctx, engine, p, label, names, emotesOnly = false) {
  if (!p.alive) return;
  const hd = p.headPos;
  const s = worldToScreen(engine, { x: hd.x, y: hd.y + p.parts.head.def.radius * hatTop(p) * (p.drawScale ?? 1) });
  if (!s) return;
  const w = 58, h = 7;
  const x = Math.round(s.x - w / 2), y = Math.round(s.y - 18);
  ctx.save();
  if (!emotesOnly) {
  const bar = hpBarParts(p, w, h); // v27: drag, flash, shake, chips (src/render/hpBar.js)
  const bx = x + bar.dx, by = y + bar.dy;
  if (bar.low) { ctx.globalAlpha = 0.35 + 0.5 * bar.pulse; ctx.fillStyle = '#ff3a3a'; ctx.fillRect(bx - 2, by - 2, w + 4, h + 4); ctx.globalAlpha = 1; ctx.fillStyle = OUTLINE; ctx.fillRect(bx - 1, by - 1, w + 2, h + 2); }
  else { ctx.fillStyle = OUTLINE; ctx.fillRect(bx - 2, by - 2, w + 4, h + 4); }
  for (const r of bar.parts) { ctx.globalAlpha = r.alpha; ctx.fillStyle = r.color; ctx.fillRect(bx + r.x, by + r.y, r.w, r.h); }
  ctx.globalAlpha = 1;
  // special recharge, in the ready ability's colour once ready
  const charge = p.readyColor ? 1 : p.charge ?? 0;
  ctx.fillStyle = OUTLINE; ctx.fillRect(x - 2, y + h + 1, w + 4, 5);
  ctx.fillStyle = p.readyColor ?? '#a8893a'; ctx.fillRect(x, y + h + 2, w * charge, 3);
  if (p.jumpCharge > 0) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y - 6, w * p.jumpChargeRatio, 3); }
  if (p.shieldCharge > 0) { ctx.fillStyle = '#7fe8ff'; ctx.fillRect(x, y - 6, w * p.shieldCharge, 3); }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  let top = y - (p.jumpCharge > 0 || p.shieldCharge > 0 ? 9 : 5);
  // (skip the name when the marker already says it, e.g. "You" / "P1")
  if (names && p.name && p.name.toUpperCase() !== label) {
    ctx.font = `13px ${TAG_FONT}`;
    ctx.lineWidth = 4; ctx.strokeStyle = OUTLINE;
    ctx.strokeText(p.name, s.x, top);
    ctx.fillStyle = p.color; ctx.fillText(p.name, s.x, top);
    top -= 15;
  }
  if (label) {
    // your marker: a label chip with a pointer, bobbing gently
    const bob = Math.sin(engine.time * 5) * 2.5;
    ctx.font = `14px ${TAG_FONT}`;
    const tw = ctx.measureText(label).width + 14;
    const cy = top - 14 + bob;
    ctx.fillStyle = p.color; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(s.x - tw / 2, cy - 11, tw, 18, 6);
    ctx.moveTo(s.x - 6, cy + 7); ctx.lineTo(s.x, cy + 14); ctx.lineTo(s.x + 6, cy + 7);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = p.color; ctx.fillRect(s.x - 5, cy + 5, 10, 3); // hide the seam between chip and pointer
    ctx.lineWidth = 3; ctx.strokeStyle = OUTLINE;
    ctx.strokeText(label, s.x, cy + 3);
    ctx.fillStyle = '#ffffff'; ctx.fillText(label, s.x, cy + 3);
    top -= 30;
  }
  // v31: emote bubble
  const em = emoteState(p, engine.time);
  if (em) {
    ctx.globalAlpha = em.alpha;
    ctx.font = `${em.icon.length > 2 ? 20 : 26}px ${TAG_FONT}`;
    const bw = Math.max(44, ctx.measureText(em.icon).width + 18) * em.scale, bh = 40 * em.scale;
    const cy = top - 24 - em.rise;
    ctx.beginPath();
    ctx.roundRect(s.x - bw / 2, cy - bh / 2, bw, bh, 14 * em.scale);
    ctx.moveTo(s.x - 7, cy + bh / 2 - 1); ctx.lineTo(s.x, cy + bh / 2 + 9); ctx.lineTo(s.x + 7, cy + bh / 2 - 1);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); ctx.translate(s.x, cy); ctx.scale(em.scale, em.scale);
    ctx.textBaseline = 'middle';
    if (em.icon === 'GG') { ctx.lineWidth = 4; ctx.strokeText('GG', 0, 1); ctx.fillStyle = '#38f2ff'; } else ctx.fillStyle = '#000000';
    ctx.fillText(em.icon, 0, 1);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
