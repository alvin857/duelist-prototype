// Impact flashes (Settings → Visual effects, medium and up): a brief additive burst of light
// where something lands hard: big hits and K.O.s (the engine's 'cam' punch effects), explosions
// ('blast') and ordinary hits (the white hit 'ring'). Worked out from each effect's own age, so
// nothing is tracked and it looks the same online. World units, inside the camera container.

const TEX = 128;
let texture = null; // shared by every renderer, never destroyed (see vector.js's gradients)

// [duration (s), radius (world units), strength, colour] per effect, or null for no flash.
function flashOf(fx) {
  if (fx.kind === 'cam') return [0.16, 1.6 + 3 * fx.k, 0.55 + 0.45 * fx.k, '#ffffff'];
  if (fx.kind === 'blast') return [0.14, fx.r * 1.5, 0.85, fx.color];
  if (fx.kind === 'ring' && !fx.flat && fx.color === '#ffffff') return [0.09, fx.r * 0.75, 0.4, '#ffffff'];
  return null;
}

// A soft white disc of light.
function makeTexture(PIXI) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = TEX;
  const g = cv.getContext('2d');
  const r = g.createRadialGradient(TEX / 2, TEX / 2, 0, TEX / 2, TEX / 2, TEX / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,255,255,0.85)');
  r.addColorStop(0.45, 'rgba(255,255,255,0.3)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, TEX, TEX);
  return new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: cv }) });
}

export class FlashLayer {
  constructor(PIXI) {
    this.PIXI = PIXI;
    this.texture = texture ??= makeTexture(PIXI);
    this.container = new PIXI.Container({ label: 'impact-flashes' });
    this.pool = [];
  }

  sync(world, enabled) {
    let used = 0;
    if (enabled) {
      for (const fx of world.effects) {
        const f = flashOf(fx);
        if (!f) continue;
        const [dur, radius, strength, color] = f;
        const age = fx.max - fx.life;
        if (age < 0 || age >= dur) continue;
        const t = age / dur;
        let s = this.pool[used];
        if (!s) {
          s = new this.PIXI.Sprite({ texture: this.texture, anchor: 0.5, blendMode: 'add' });
          this.container.addChild(s);
          this.pool.push(s);
        }
        used++;
        s.visible = true;
        s.position.set(fx.x, fx.y);
        s.scale.set((2 * radius * (0.75 + 0.5 * t)) / TEX);
        s.tint = color;
        s.alpha = strength * (1 - t) * (1 - t);
      }
    }
    for (let i = used; i < this.pool.length; i++) this.pool[i].visible = false;
  }

  destroy() {
    if (!this.container.destroyed) this.container.destroy({ children: true });
  }
}
