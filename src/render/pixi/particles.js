import { emitGameParticles } from '../../game/particleArt.js';
import { SpriteLayer, makeAtlas } from '../../game/pixiParticles.js';
import { visibleParticles } from '../prefs.js';

// Native particles in the game scene (world units, inside the camera container): the same sprite
// look as particleArt.js, on two ParticleContainers from one atlas: normal blending (cores,
// smoke) and additive (halos, streak trails, twinkles). Replaces the separate WebGL renderer that
// the Canvas 2D path uses to draw particles and copy them into its canvas.

export class ParticleLayer {
  constructor(PIXI) {
    this.atlas = makeAtlas(PIXI);
    this.soft = new SpriteLayer(PIXI, this.atlas, 'normal');
    this.glow = new SpriteLayer(PIXI, this.atlas, 'add');
    this.container = new PIXI.Container({ label: 'particles' });
    this.container.addChild(this.soft.pc, this.glow.pc);
  }

  // sparkles: fighters whose special is ready (twinkles orbiting the weapon tip).
  sync(world, sparkles) {
    this.soft.begin();
    this.glow.begin();
    emitGameParticles(this.soft, this.glow, visibleParticles(world.particles), sparkles, world.time);
    this.soft.end();
    this.glow.end();
  }

  destroy() {
    if (!this.container.destroyed) this.container.destroy({ children: true });
    for (const f of Object.values(this.atlas.frames)) f.tex.destroy(false);
    this.atlas.base.destroy(true);
  }
}
