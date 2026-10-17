import { parseColor } from './artKit.js';
import { loadPixi } from './pixiParticles.js';

// PixiJS test: the football drawn by a WebGL shader instead of flat 2D shapes. Pixi renders one
// shaded ball (a real truncated-icosahedron panel layout lit from the top left, rolling in 3D)
// into a small offscreen canvas, and the game's 2D canvas blits it in place, so draw order and the
// rest of the 2D renderer stay as they are. Pixi loads lazily; until it is ready (or if WebGL is
// unavailable) drawFootball returns false and the caller draws the old 2D art.

const EXT = 1.45; // quad half-size in ball radii: room for the outline and the ready halo
const TILT = 0.5; // spin axis tipped toward the viewer, so panels roll over the visible face

// Panel centres: 12 pentagons on the icosahedron's vertices, 20 hexagons on its face centres.
// A point belongs to the panel whose centre is nearest after subtracting the panel's angular
// inradius (pentagons are smaller than hexagons), which gives the true ball seams.
const PHI = (1 + Math.sqrt(5)) / 2;
const PENT_IN = 0.28749; // angular inradius of a pentagon on the truncated icosahedron
const HEX_IN = 0.36486;
function dirs() {
  const perms = (a, b, c) => [[a, b, c], [b, c, a], [c, a, b]];
  const signs = (v) => {
    const out = [[]];
    for (const x of v) {
      const next = [];
      for (const o of out) for (const s of x === 0 ? [1] : [1, -1]) next.push([...o, x * s]);
      out.splice(0, out.length, ...next);
    }
    return out;
  };
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const pent = perms(0, 1, PHI).flatMap(signs).map(norm);
  const hex = [...signs([1, 1, 1]), ...perms(1 / PHI, 0, PHI).flatMap(signs)].map(norm);
  return { pent, hex };
}
const vec = (v) => `vec3(${v.map((x) => x.toFixed(6)).join(',')})`;

function fragment() {
  const { pent, hex } = dirs();
  return `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 finalColor;
uniform mat3 uRot;
uniform vec3 uTeam;
uniform vec4 uGlow;
uniform float uPx;
uniform float uOutline;

const vec3 PENT[12] = vec3[12](${pent.map(vec).join(',')});
const vec3 HEX[20] = vec3[20](${hex.map(vec).join(',')});

void main() {
  vec2 p = (vUV * 2.0 - 1.0) * ${EXT.toFixed(3)};
  p.y = -p.y;
  float d = length(p);
  vec4 outc = vec4(0.0);

  // Ready halo behind everything.
  if (uGlow.a > 0.0 && d > 0.9) {
    float k = 1.0 - clamp((d - 1.0) / ${(EXT - 1).toFixed(3)}, 0.0, 1.0);
    float a = uGlow.a * k * k;
    outc = vec4(uGlow.rgb * a, a);
  }

  float rOut = 1.0 + uOutline;
  float cover = 1.0 - smoothstep(rOut - uPx, rOut + uPx, d);
  if (cover > 0.0) {
    vec3 col = vec3(0.078, 0.094, 0.149); // outline, the game's O
    if (d < 1.0 + uPx) {
      vec3 n = vec3(p, sqrt(max(0.0, 1.0 - d * d)));
      vec3 q = uRot * n;
      float b1 = 9.0, b2 = 9.0; bool isPent = false;
      for (int i = 0; i < 12; i++) {
        float s = acos(clamp(dot(q, PENT[i]), -1.0, 1.0)) - ${PENT_IN};
        if (s < b1) { b2 = b1; b1 = s; isPent = true; } else if (s < b2) b2 = s;
      }
      for (int i = 0; i < 20; i++) {
        float s = acos(clamp(dot(q, HEX[i]), -1.0, 1.0)) - ${HEX_IN};
        if (s < b1) { b2 = b1; b1 = s; isPent = false; } else if (s < b2) b2 = s;
      }
      float gap = b2 - b1; // ~2x angular distance to the nearest seam
      float aa = max(fwidth(gap), 1e-4);
      float seam = smoothstep(0.045 - aa, 0.045 + aa, gap);
      float puff = mix(0.8, 1.0, smoothstep(0.0, 0.32, gap)); // panels bulge between seams

      vec3 white = vec3(0.965, 0.968, 0.975);
      vec3 dark = mix(vec3(0.07, 0.08, 0.11), uTeam, 0.18);
      vec3 base = isPent ? dark : white;
      base = mix(vec3(0.16, 0.17, 0.21), base, seam);

      vec3 L = normalize(vec3(-0.45, 0.65, 0.62));
      float diff = dot(n, L);
      float wrap = clamp((diff + 0.3) / 1.3, 0.0, 1.0);
      vec3 shaded = base * (0.28 + 0.78 * wrap) * puff;
      shaded *= mix(vec3(0.82, 0.86, 1.0), vec3(1.0), wrap); // cool shadow side

      vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
      float spec = pow(max(dot(n, H), 0.0), isPent ? 70.0 : 36.0) * (isPent ? 0.85 : 0.45) * seam;
      shaded += spec;

      // Team-coloured rim light from the lower right.
      float fres = pow(1.0 - n.z, 2.5);
      float side = smoothstep(-0.3, 0.7, dot(normalize(p + 1e-5), normalize(vec2(0.7, -0.7))));
      shaded += uTeam * fres * side * 0.75;

      float inBall = 1.0 - smoothstep(1.0 - uPx, 1.0 + uPx, d);
      col = mix(col, shaded, inBall);
    }
    outc = vec4(col * cover, cover) + outc * (1.0 - cover);
  }
  finalColor = outc;
}`;
}

const VERTEX = `#version 300 es
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
}`;

let pixi = null; // { renderer, mesh, u, size }
let flat = false;

const KEEP_GLOBALS = { removeView: true, releaseGlobalResources: false };

// Free this renderer (the PixiJS game renderer draws footballs as meshes in its own scene); it
// starts again the next time a Canvas 2D drawing needs it.
export function releaseFootball() {
  gen++;
  starting = false;
  if (!pixi) return;
  const p = pixi;
  pixi = null;
  try { p.renderer.destroy(KEEP_GLOBALS); } catch { /* already gone */ }
}

// Run fn with the plain 2D football art (no shader, and without starting its WebGL renderer):
// for static icons, such as the stage HUD portraits drawn while a match is running.
export function withFlatFootball(fn) {
  flat = true;
  try { return fn(); } finally { flat = false; }
}
let starting = false;

let gen = 0;
function start() {
  if (starting || typeof document === 'undefined') return;
  starting = true;
  const mine = gen;
  loadPixi().then(async (PIXI) => {
    if (!PIXI || mine !== gen) return;
    const { autoDetectRenderer, Mesh, MeshGeometry, Shader, UniformGroup } = PIXI;
    const size = 128;
    const renderer = await autoDetectRenderer({
      preference: 'webgl', width: size, height: size, resolution: 1,
      backgroundAlpha: 0, antialias: false, preserveDrawingBuffer: true,
    });
    const ball = new UniformGroup({
      uRot: { value: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), type: 'mat3x3<f32>' },
      uTeam: { value: new Float32Array([1, 0.24, 0.24]), type: 'vec3<f32>' },
      uGlow: { value: new Float32Array(4), type: 'vec4<f32>' },
      uPx: { value: (2 * EXT) / size, type: 'f32' },
      uOutline: { value: 0.09, type: 'f32' },
    });
    const shader = Shader.from({ gl: { vertex: VERTEX, fragment: fragment() }, resources: { ball } });
    const geometry = new MeshGeometry({
      positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    const mesh = new Mesh({ geometry, shader });
    mesh.scale.set(size);
    if (mine !== gen) { renderer.destroy(KEEP_GLOBALS); return; } // released while starting
    pixi = { renderer, mesh, group: ball, u: ball.uniforms, size };
  }).catch((err) => console.warn('[football] PixiJS unavailable, keeping the 2D art', err));
}

// Ball look for a screen-space spin `ang` (radians, canvas y-down), the team colour, an optional
// ready glow ([r, g, b]) and the on-screen radius in device pixels (outline width).
export function setFootballUniforms(u, ang, team, glow, rp) {
  // Spin about an axis tipped toward the viewer: q = Rz(ang) * Rx(-TILT) * n maps a view normal
  // to ball space. Row-major R, uploaded column-major.
  const ca = Math.cos(ang), sa = Math.sin(ang), ct = Math.cos(TILT), st = Math.sin(TILT);
  const R = [
    [ca, -sa * ct, -sa * st],
    [sa, ca * ct, ca * st],
    [0, -st, ct],
  ];
  const rot = u.uRot;
  for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++) rot[col * 3 + row] = R[row][col];
  u.uTeam.set(teamRGB(team));
  if (glow) { u.uGlow[0] = glow[0]; u.uGlow[1] = glow[1]; u.uGlow[2] = glow[2]; u.uGlow[3] = 0.85; }
  else u.uGlow[3] = 0;
  u.uOutline = Math.max(0.07, 1.6 / Math.max(1e-3, rp));
}

// The ball as a mesh for a PixiJS scene in world units (y up): a quad of ±FOOTBALL_EXT ball radii
// running the same shader. Used by the PixiJS game renderer (src/render/pixi/football.js).
export const FOOTBALL_EXT = EXT;
export function createFootballShader(PIXI) {
  const ball = new PIXI.UniformGroup({
    uRot: { value: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), type: 'mat3x3<f32>' },
    uTeam: { value: new Float32Array([1, 0.24, 0.24]), type: 'vec3<f32>' },
    uGlow: { value: new Float32Array(4), type: 'vec4<f32>' },
    uPx: { value: 0.02, type: 'f32' },
    uOutline: { value: 0.09, type: 'f32' },
  });
  return { shader: PIXI.Shader.from({ gl: { vertex: VERTEX, fragment: fragment() }, resources: { ball } }), group: ball };
}

const teamCache = new Map();
function teamRGB(color) {
  let v = teamCache.get(color);
  if (!v) {
    const rgb = parseColor(color) ?? [255, 60, 60];
    v = [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255];
    teamCache.set(color, v);
  }
  return v;
}

// Rainbow ready glow (the old art's hsl(t*120, 90%, 60%)) as linear 0..1 RGB.
export function rainbowRGB(t) {
  const h = ((t * 120) % 360) / 60, s = 0.9, l = 0.6;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}

// Draws a ball of radius r centred at (x, y) in the context's current (local) frame. The ball's
// spin follows the frame's rotation; lighting stays fixed on screen. glow: [r, g, b] or null.
// Returns false when Pixi is not ready, so the caller can fall back to its 2D art.
export function drawFootball(c, x, y, r, team, glow = null) {
  if (flat) return false;
  if (!pixi) { start(); return false; }
  const m = c.getTransform();
  const sx = m.a * x + m.c * y + m.e;
  const sy = m.b * x + m.d * y + m.f;
  const rp = r * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)); // radius in device pixels
  if (rp < 1) return true;
  const half = rp * EXT;

  // Render at the next power of two above the on-screen size, so the blit only scales down a bit.
  const size = Math.min(256, Math.max(32, 2 ** Math.ceil(Math.log2(half * 2))));
  const { renderer, mesh, u } = pixi;
  if (size !== pixi.size) {
    renderer.resize(size, size, 1);
    mesh.scale.set(size);
    u.uPx = (2 * EXT) / size;
    pixi.size = size;
  }

  // Screen-space spin of the local frame (canvas is y-down).
  setFootballUniforms(u, Math.atan2(m.b, m.a), team, glow, rp);
  pixi.group.update();

  renderer.render(mesh);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.shadowBlur = 0;
  c.shadowColor = 'transparent';
  c.drawImage(renderer.canvas, sx - half, sy - half, half * 2, half * 2);
  c.restore();
  return true;
}
