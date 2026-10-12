import { nextSpecial } from './abilities.js';
import { ARENA_SCALE as A, CHAR_SCALE as S, RIG } from './constants.js';
import { fxArt } from './fxArt.js';
import { drawWeapon } from './weaponArt.js';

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
  lava: {
    sky: ['#4f9a55', '#93cba2'],
    hazard: { top: '#ffb21a', body: '#ff5a1f', deep: '#e0261a', foam: '#ffd35a' },
    slab: { fill: '#7b2b31', shade: '#541b20', top: '#f4f1ea' },
  },
  neon: {
    sky: ['#04101c', '#0b2a3d'],
    hazard: null,
    slab: { fill: '#10151f', shade: '#06080d', top: '#38f2ff', stripe: '#ff9a1f' },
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

// opts.local: indices of players controlled on this screen (ability panels), opts.names: show name tags.
export function render(ctx, engine, w, h, dpr, opts = {}) {
  const cam = engine.camera;
  const theme = THEMES[engine.arena.theme] ?? THEMES.plain;
  // Portrait screens zoom in on the fighters instead of shrinking the whole arena to the width.
  const scale = Math.max(w, h * 0.75) / (cam.span ?? 20);
  const shake = engine.shake * scale * 0.4;
  engine.screen = { scale, w, h, cx: cam.x, cy: cam.y };

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSky(ctx, engine, theme, w, h);

  ctx.translate(w / 2 + (Math.random() - 0.5) * shake, h * 0.58 + (Math.random() - 0.5) * shake);
  ctx.scale(scale, -scale);
  ctx.translate(-cam.x, -cam.y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Static map art is authored at the unscaled layout and drawn under ARENA_SCALE.
  const map = { arena: engine.arena.raw, time: engine.time };
  const view = { x0: (cam.x - cam.span) / A, x1: (cam.x + cam.span) / A };
  ctx.save();
  ctx.scale(A, A);
  drawDecorBack(ctx, map, theme, view);
  for (const p of map.arena.platforms) drawPlatform(ctx, p, theme, map);
  ctx.restore();
  // Zones and barriers behind the fighters, projectiles / summons / ropes in front.
  for (const e of engine.entities) if (e.layer === 'back') e.draw(ctx, fxArt);
  for (const p of engine.players) drawStickman(ctx, p, engine.time);
  for (const e of engine.entities) if (e.layer !== 'back') e.draw(ctx, fxArt);
  for (const p of engine.players) if (p.alive && p.weapon.aimArc && p.readyColor) drawAimArc(ctx, p);
  for (const p of engine.players) if (p.alive && p.arcade && p.weapon.kit?.laserSight) drawLaserSight(ctx, p);
  drawEffects(ctx, engine);
  if (theme.hazard) {
    ctx.save();
    ctx.scale(A, A);
    drawHazard(ctx, map, theme.hazard, view);
    ctx.restore();
  }

  for (const pt of engine.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life * 2.5));
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const names = opts.names ?? engine.players.length > 2;
  for (const p of engine.players) drawHpBar(ctx, p, names);
  drawNumbers(ctx, engine);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const i of opts.local ?? []) if (engine.players[i]) drawAbilityPanel(ctx, engine.players[i], i, w, h, opts.local.length, opts.panelTop);
  for (const fx of engine.effects) {
    if (fx.kind !== 'flash') continue;
    ctx.globalAlpha = (fx.life / fx.max) * 0.35;
    ctx.fillStyle = fx.color;
    ctx.fillRect(0, 0, w, h);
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
  } else if (engine.arena.theme === 'neon') {
    ctx.lineWidth = 10;
    ctx.globalAlpha = 0.55;
    const beams = [['#ff7a1f', -0.2], ['#2f8bff', 0.35], ['#38f2ff', 0.7]];
    for (const [c, o] of beams) {
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(w * o - px * 0.2, h * 0.15);
      ctx.lineTo(w * (o + 0.45) - px * 0.2, h);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = '#38f2ff';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const x = ((i * w) / 5 - px * 0.1) % w;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (engine.arena.theme === 'lava') {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 5; i++) {
      const x = ((i * 330 - px * 0.15) % (w + 400) + w + 400) % (w + 400) - 200;
      ctx.beginPath();
      ctx.ellipse(x, h * (0.18 + (i % 2) * 0.1), 120, 30, 0, 0, Math.PI * 2);
      ctx.fill();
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
  } else if (arena.theme === 'lava') {
    // cable between the side platforms with pulley wheels
    const xs = arena.platforms.filter((p) => p.y < 1).map((p) => p.x);
    const x0 = Math.min(...xs) - 6, x1 = Math.max(...xs) + 6;
    ctx.strokeStyle = '#5d6b60';
    ctx.lineWidth = 0.15;
    ctx.beginPath(); ctx.moveTo(x0, -0.3); ctx.lineTo(x1, -0.3); ctx.stroke();
    for (const x of [x0, x1]) {
      ctx.fillStyle = 'rgba(220,235,225,0.5)';
      ctx.strokeStyle = '#5d6b60';
      ctx.lineWidth = 0.1;
      ctx.beginPath(); ctx.arc(x, -0.3, 1.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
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
  } else if (engine.arena.theme === 'lava') {
    ctx.fillStyle = s.top;
    ctx.fillRect(x0 - 0.05, y0 + hgt - 0.16, wdt + 0.1, 0.16);
    if (p.holes) {
      ctx.fillStyle = '#e8dcd2';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(p.x - p.hw * 0.6 + (i * p.hw * 1.2) / 3, p.y - 0.05, 0.4, 0.13, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (engine.arena.theme === 'neon') {
    ctx.fillStyle = s.stripe;
    for (let x = x0 + 0.4; x < x0 + wdt - 0.8; x += 1.6) ctx.fillRect(x, p.y - 0.06, 1.0, 0.12);
    ctx.shadowColor = s.top;
    ctx.shadowBlur = 12;
    ctx.fillStyle = s.top;
    ctx.fillRect(x0, y0 + hgt - 0.08, wdt, 0.08);
    ctx.shadowBlur = 0;
  }
}

function drawHazard(ctx, engine, hz, view) {
  const top = engine.arena.deathY + 0.4;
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
  for (let x = view.x0 + ((t * 2) % 3); x < view.x1; x += 3) {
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

function drawStickman(ctx, p, time) {
  const color = p.alive ? p.color : '#8c8f99';
  const t = RIG.thickness * 1.15;
  const head = p.parts.head;
  const hp = head.body.getPosition();
  const c = p.center;
  const k = p.drawScale;

  ctx.save();
  if (k !== 1) { ctx.translate(c.x, c.y); ctx.scale(k, k); ctx.translate(-c.x, -c.y); }
  if (p.has('invuln') || p.has('fly')) { ctx.shadowColor = p.has('fly') ? '#ff9a2a' : '#ffffff'; ctx.shadowBlur = 22; }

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

  if (!p.weaponIsHidden) {
    for (const wb of p.weaponBodies) {
      if (p.has('dash') || p.has('spin')) { ctx.shadowColor = '#fff3a0'; ctx.shadowBlur = 18; }
      drawWeapon(ctx, wb.art ?? p.weaponKey, wb.body, p.alive ? p.color : '#8c8f99', {
        ready: p.alive ? p.readyColor : null, scale: wb.loose ? { l: S, w: S } : p.artScale, t: time,
      });
      ctx.shadowBlur = 0;
    }
  }
  ctx.restore();
  drawStatus(ctx, p, time);
}

// Small overlays for crowd-control states.
function drawStatus(ctx, p, time) {
  if (!p.alive) return;
  const h = p.headPos;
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
    } else if (fx.kind === 'slash') {
      ctx.strokeStyle = fx.color;
      ctx.globalAlpha = k;
      ctx.lineWidth = 0.35 * k;
      ctx.beginPath();
      ctx.moveTo(fx.a.x, fx.a.y);
      ctx.lineTo(fx.b.x, fx.b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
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
    if (fx.kind !== 'num') continue;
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
    ctx.fillStyle = fx.big ? '#ffe23c' : '#ffffff';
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
  return p.weapon.kit.specials.find((s) => s.color === p.readyColor)?.name ?? '';
}

function drawHpBar(ctx, p, names) {
  if (!p.alive) return;
  const hp = p.headPos;
  // HP bar shrinks less than the fighter so it stays readable.
  const k = Math.sqrt(S);
  const x = hp.x - 0.9 * k, y = hp.y + 0.9 * S + 0.2, w = 1.8 * k, h = 0.22 * k;
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(x - 0.06 * k, y - 0.06 * k, w + 0.12 * k, h + 0.12 * k);
  // In-game bars in wiki screenshots: green fill over dark red.
  ctx.fillStyle = '#8a1414';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#35d84a';
  ctx.fillRect(x, y, w * p.hp, h);
  // Ability bar: fills while recharging, then shows the ready ability's colour (wiki: weapons light up).
  const charge = p.readyColor ? 1 : p.charge ?? 0;
  ctx.fillStyle = p.readyColor ?? '#a8893a';
  ctx.fillRect(x, y + h + 0.1 * k, w * charge, 0.09 * k);
  // Jump charge (PlayerAbility skillBar): fills while the stick is held up.
  if (p.jumpCharge > 0) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y - 0.16 * k, w * p.jumpChargeRatio, 0.08 * k);
  }
  if (names && p.name) {
    ctx.save();
    ctx.translate(hp.x, y + h + 0.55 * k);
    ctx.scale(1, -1);
    ctx.font = `${0.42 * k}px 'Lilita One', 'Arial Rounded MT Bold', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 0.1;
    ctx.strokeStyle = OUTLINE;
    ctx.strokeText(p.name, 0, 0);
    ctx.fillStyle = p.color;
    ctx.fillText(p.name, 0, 0);
    ctx.restore();
  }
}
