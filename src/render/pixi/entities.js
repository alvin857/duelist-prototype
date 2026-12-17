import { CHAR_SCALE as S } from '../../game/constants.js';
import { chainLinks, projectileBody, summonBody } from '../../game/fxArt.js';
import { CHAIN } from '../../game/fx.js';

// Front entities (projectiles, summons, ropes) and the aim guides, in world units inside the camera
// container, drawn over the fighters like render.js drawFrontEntities:
//   projectiles  a sprite per projectile on its (interpolated) body: position and rotation from
//                the body, art from fxArt's projectile drawer redrawn into the sprite's own small
//                canvas every frame (so every one of the ~70 styles keeps its exact look and
//                animation); trails as native strokes; yoyo strings back to the hand
//   summons      the same, without rotation
//   ropes        native strokes between their two ends
//   aim guides   lob arc dots and laser sights
// Each entity reports its kind by calling the art table it is given in draw() (the engine's and the
// online world's entity classes all draw that way). Entities that draw themselves directly (lava
// rocks), and the dragon (drawn in world space), are returned to be drawn on the Canvas 2D layer.

const K = 12; // graphics built ×K and shown at 1/K (smooth at world scale)
const PROBE = 16; // px per local unit for the extent probe
const PR = 7; // probed half-size (local units)
const MAX_PX = 512; // largest side of an entity canvas

let probeCtx = null;
let dummyCtx = null;

export class EntityLayer {
  constructor(PIXI, retire = (fn) => fn()) {
    this.PIXI = PIXI;
    this.retire = retire;
    this.container = new PIXI.Container({ label: 'entities' });
    this.trails = new PIXI.Graphics();
    this.trails.scale.set(1 / K);
    this.items = new PIXI.Container();
    this.ropes = new PIXI.Graphics();
    this.ropes.scale.set(1 / K);
    this.aim = new PIXI.Graphics();
    this.aim.scale.set(1 / K);
    this.container.addChild(this.trails, this.items, this.ropes, this.aim);
    this.live = new Map(); // entity -> { kind, sprite, canvas, source, bounds, sig }
  }

  // Returns the entities to draw with Canvas 2D instead (in the front bridge layer).
  sync(world, pxPerUnit) {
    dummyCtx ??= document.createElement('canvas').getContext('2d');
    const fallback = [];
    const seen = new Set();
    const trails = this.trails.clear();
    const ropes = this.ropes.clear();
    let kind = null, rec = null;
    const art = {
      projectile: (c, e) => { kind = 'proj'; rec = e; },
      summon: (c, s) => { kind = 'summon'; rec = s; },
      tether: (c, t) => { kind = 'tether'; rec = t; },
      zone: (c, z) => { kind = 'zone'; rec = z; },
      barrier: (c, b) => { kind = 'barrier'; rec = b; },
    };
    let order = 0;
    for (const e of world.entities) {
      if (e.layer === 'back' || e.layer === 'none') continue;
      kind = null; rec = null;
      dummyCtx.save();
      try { e.draw(dummyCtx, art); } finally { dummyCtx.restore(); }
      if (kind === 'tether') {
        const a = rec.a(), b = rec.b();
        if (rec.color === CHAIN) { // (fxArt.js tether)
          ropes.moveTo(a.x * K, a.y * K).lineTo(b.x * K, b.y * K).stroke({ color: 0x141826, width: 0.2 * S * K, cap: 'round' });
          for (const [p, q] of chainLinks(a, b)) ropes.moveTo(p.x * K, p.y * K).lineTo(q.x * K, q.y * K);
          ropes.stroke({ color: CHAIN, width: 0.1 * S * K, cap: 'round' });
          continue;
        }
        ropes.moveTo(a.x * K, a.y * K).lineTo(b.x * K, b.y * K).stroke({ color: rec.color, width: 0.06 * S * K, cap: 'round' });
        continue;
      }
      if ((kind !== 'proj' && kind !== 'summon') || (kind === 'proj' && rec.style === 'dragon')) { fallback.push(e); continue; }
      seen.add(e);
      if (kind === 'proj' && rec.trail?.length) this.trail(trails, rec);
      const from = kind === 'proj' ? rec.stringFrom : null;
      if (from) ropes.moveTo(from.x * K, from.y * K).lineTo(rec.pos.x * K, rec.pos.y * K).stroke({ color: '#f4f4f4', alpha: 0.9, width: 0.04 * S * K, cap: 'round' });
      const item = this.item(e, kind, rec);
      item.node.zIndex = order++;
      this.paint(item, kind, rec, pxPerUnit);
    }
    this.items.sortChildren();
    for (const [e, it] of this.live) {
      if (seen.has(e)) continue;
      it.node.parent?.removeChild(it.node);
      this.retire(() => it.node.destroy({ texture: true, textureSource: true }));
      this.live.delete(e);
    }
    this.aimGuides(world.players);
    return fallback;
  }

  item(e, kind, rec) {
    let it = this.live.get(e);
    if (it) return it;
    const PIXI = this.PIXI;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const source = new PIXI.CanvasSource({ resource: canvas, scaleMode: 'linear' });
    const sprite = new PIXI.Sprite(new PIXI.Texture({ source }));
    it = { kind, canvas, source, sprite, node: sprite, bounds: null, sig: '' };
    this.items.addChild(it.node);
    this.live.set(e, it);
    return it;
  }

  // Redraw an entity's art into its canvas (local frame) and place the sprite on it.
  paint(it, kind, e, pxPerUnit) {
    const draw = kind === 'proj' ? projectileBody : summonBody;
    const k = kind === 'proj' ? S * (e.ps ?? 1) : S;
    // Re-measure the drawn extent whenever the look's size inputs change.
    const sig = `${e.style}|${e.r}|${e.scale}|${e.ps}|${e.o?.drawScale}|${e.o?.w}|${e.o?.h}|${e.data?.size}`;
    if (sig !== it.sig) { it.sig = sig; it.bounds = probe(draw, e, it.bounds); }
    const b = it.bounds;
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    const res = Math.max(4, Math.min(pxPerUnit * k, MAX_PX / Math.max(bw, bh)));
    const W = Math.max(1, Math.ceil(bw * res)), H = Math.max(1, Math.ceil(bh * res));
    const cv = it.canvas;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; it.source.resize(W, H, 1); }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.setTransform(res, 0, 0, -res, -b.x0 * res, b.y1 * res);
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.save();
    draw(g, e);
    g.restore();
    it.source.update();
    const sp = it.sprite;
    sp.anchor.set((-b.x0 * res) / W, (b.y1 * res) / H);
    const pos = e.pos;
    sp.position.set(pos.x, pos.y);
    sp.rotation = kind === 'proj' ? e.body.getAngle() : 0;
    sp.scale.set(k / res, -k / res);
  }

  // Projectile trail (fxArt trail): a translucent stroke along the recent positions.
  trail(g, e) {
    const pts = e.trail;
    g.moveTo(pts[0].x * K, pts[0].y * K);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x * K, pts[i].y * K);
    g.stroke({ color: e.color, alpha: e.color?.startsWith?.('#') ? 0.45 : 1, width: (e.r ?? 0.2) * 1.2 * S * (e.ps ?? 1) * K, cap: 'round', join: 'round' });
  }

  // Lob arc dots and laser sights (render.js drawAimArc / drawLaserSight).
  aimGuides(players) {
    const g = this.aim.clear();
    for (const p of players) {
      if (!p.alive) continue;
      if (p.weapon.aimArc && p.readyColor) {
        const gr = -9.81 * 1.5 * 0.9;
        const v = { x: p.aim.x * 14, y: p.aim.y * 14 };
        const o = p.weaponTip;
        for (let i = 1; i < 14; i++) {
          const t = i * 0.06;
          g.circle((o.x + v.x * t) * K, (o.y + v.y * t + 0.5 * gr * t * t) * K, 0.05 * K);
        }
        g.fill({ color: 0xffffff, alpha: 0.6 });
      }
      if (p.arcade && p.weapon.kit?.laserSight) {
        const o = p.weaponTip;
        const hit = p.rayGround?.(o, 30, p.aim);
        const len = hit ? hit.dist : 30;
        const ex = o.x + p.aim.x * len, ey = o.y + p.aim.y * len;
        g.moveTo(o.x * K, o.y * K).lineTo(ex * K, ey * K).stroke({ color: 0xff3c3c, alpha: 0.55, width: 0.05 * K });
        g.circle(ex * K, ey * K, 0.1 * K).fill({ color: 0xff3c3c, alpha: 0.9 });
      }
    }
  }

  destroy() {
    for (const it of this.live.values()) if (!it.sprite.destroyed) it.sprite.destroy({ texture: true, textureSource: true });
    this.live.clear();
    if (!this.container.destroyed) this.container.destroy({ children: true });
  }
}

// Drawn extent of an entity's art in its local frame (merged with `prev`), probed at low
// resolution now and as if it were 5 s older (art that grows or opens up with age).
function probe(draw, e, prev) {
  probeCtx ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const cv = probeCtx.canvas;
  const N = Math.ceil(PR * 2 * PROBE);
  if (cv.width !== N) { cv.width = N; cv.height = N; }
  const g = probeCtx;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const older = Object.create(e);
  Object.defineProperty(older, 'age', { value: (e.age ?? 0) + 5 });
  for (const v of [e, older]) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, N, N);
    g.setTransform(PROBE, 0, 0, -PROBE, PR * PROBE, PR * PROBE);
    g.save();
    try { draw(g, v); } catch { /* art that needs live state: keep what was drawn */ }
    g.restore();
    const d = g.getImageData(0, 0, N, N).data;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!d[(y * N + x) * 4 + 3]) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) { x0 = y0 = N / 2 - 1; x1 = y1 = N / 2 + 1; }
  const pad = 3 / PROBE;
  const b = { x0: -PR + x0 / PROBE - pad, x1: -PR + (x1 + 1) / PROBE + pad, y1: PR - y0 / PROBE + pad, y0: PR - (y1 + 1) / PROBE - pad };
  if (prev) { b.x0 = Math.min(b.x0, prev.x0); b.x1 = Math.max(b.x1, prev.x1); b.y0 = Math.min(b.y0, prev.y0); b.y1 = Math.max(b.y1, prev.y1); }
  return b;
}
