// Flat pictures standing in the world (game/render.js drawCutouts): one sprite each. A picture is
// uploaded once, however many frames it has, so a whole crowd costs a handful of moving sprites.
export class CutoutLayer {
  constructor(PIXI) {
    this.PIXI = PIXI;
    this.container = new PIXI.Container({ label: 'cutouts' });
    this.frames = new Map(); // img -> a texture per frame
  }

  sync(list = []) {
    const kids = this.container.children;
    while (kids.length < list.length) this.container.addChild(new this.PIXI.Sprite({ anchor: { x: 0.5, y: 1 } }));
    for (let i = 0; i < kids.length; i++) {
      const s = kids[i], c = list[i];
      s.visible = !!c;
      if (!c) continue;
      s.texture = this.textures(c)[c.frame];
      s.position.set(c.x, c.y);
      s.alpha = c.a ?? 1;
      s.blendMode = c.add ? 'add' : 'normal';
      s.scale.set((c.flip ? -c.w : c.w) / s.texture.width, -c.h / s.texture.height);
    }
  }

  textures({ img, n }) {
    let t = this.frames.get(img);
    if (!t) {
      const { Texture, CanvasSource, Rectangle } = this.PIXI;
      const source = new CanvasSource({ resource: img, resolution: 1 });
      const w = img.width / n;
      t = Array.from({ length: n }, (_, i) => new Texture({ source, frame: new Rectangle(i * w, 0, w, img.height) }));
      this.frames.set(img, t);
    }
    return t;
  }

  destroy() {
    for (const t of this.frames.values()) t.forEach((x, i) => x.destroy(i === t.length - 1)); // (the last one with their shared source)
    this.frames.clear();
  }
}
