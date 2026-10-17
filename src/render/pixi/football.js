import { FOOTBALL_EXT as EXT, createFootballShader, setFootballUniforms } from '../../game/pixiFootball.js';

// The shader football as a mesh in the world (units: meters, y up), for both the held ball and the
// kicked one. Same shader and look as pixiFootball.js (which the Canvas 2D path draws through a
// separate renderer); here it is simply part of the scene.

let geometry = null;

export class FootballMesh {
  constructor(PIXI) {
    geometry ??= new PIXI.MeshGeometry({
      // top-left corner (−1, +1) gets uv (0, 0): the shader's uv space is y-down like a canvas
      positions: new Float32Array([-1, 1, 1, 1, 1, -1, -1, -1]),
      uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    const { shader, group } = createFootballShader(PIXI);
    this.group = group;
    this.mesh = new PIXI.Mesh({ geometry, shader });
  }

  // Ball of radius r (world units) at (x, y), spun by the world angle `angle`; pxPerUnit: device
  // pixels per world unit on screen (edge antialiasing and outline width). glow: [r, g, b] or null.
  set(x, y, r, angle, team, glow, pxPerUnit) {
    const m = this.mesh;
    m.visible = true;
    m.position.set(x, y);
    m.scale.set(r * EXT);
    const rp = r * pxPerUnit;
    const u = this.group.uniforms;
    // The canvas path reads its spin from a y-down screen transform: the world angle negated.
    setFootballUniforms(u, -angle, team, glow, rp);
    u.uPx = 1 / Math.max(1e-3, rp);
    this.group.update();
  }

  destroy() {
    if (!this.mesh.destroyed) this.mesh.destroy();
  }
}
