// Bridge layer: a screen-sized Canvas 2D surface shown as a PixiJS sprite. Parts of the scene
// that are not native PixiJS yet keep drawing with their existing Canvas 2D code into it, in the
// right place in the layer stack. Uploaded once per frame (only when something was drawn).

export class CanvasLayer {
  // maxDpr: resolution cap (soft backgrounds don't need full retina resolution).
  constructor(PIXI, { maxDpr = 2, label = 'canvas' } = {}) {
    this.source = new PIXI.CanvasSource({ width: 1, height: 1, resolution: 1 });
    this.texture = new PIXI.Texture({ source: this.source });
    this.sprite = new PIXI.Sprite({ texture: this.texture, label });
    this.maxDpr = maxDpr;
    this.drawn = false;
  }

  // Clear and return a context with the CSS-pixel transform applied, plus its device pixel ratio.
  begin(w, h, dpr) {
    const res = Math.min(dpr, this.maxDpr);
    const src = this.source;
    if (src.width !== w || src.height !== h || src.resolution !== res) src.resize(w, h, res);
    const ctx = src.context2D;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, src.pixelWidth, src.pixelHeight);
    this.drawn = true;
    return { ctx, dpr: res };
  }

  end(w, h) {
    this.sprite.width = w;
    this.sprite.height = h;
    this.sprite.visible = this.drawn;
    if (this.drawn) this.source.update();
    this.drawn = false;
  }

  destroy() {
    if (!this.sprite.destroyed) this.sprite.destroy();
    this.texture.destroy(true);
  }
}
