import { nextSpecial } from '../../game/abilities.js';
import { MAX_HP } from '../../game/constants.js';
import { withFlatFootball } from '../../game/pixiFootball.js';
import { paintWeapon } from '../Previews.jsx';
import { INK, clamp01, heat, label, para, toNum } from './kit.js';

// In-game HUD on the PixiJS stage, fed live from the engine (or the online world) every frame.
//   Plates (bottom right, one per fighter): weapon portrait in a team-coloured disc, the fighter's
//   HP counting down to 0 (it cools from white to crimson as it drops and shakes on every hit),
//   round-win pips and the special's recharge strip.
//   Ability panels (bottom left, one per fighter played on this screen): a recharge gauge, the
//   next special (or READY! in its colour), and the primary attack.
// Touch layout (source.top): plates top right and panels top left, clear of the sticks. On narrow
// screens the panels stack above the plates (below them in the touch layout).
//
// source: { world: () => engine-like ({ players, score }), goal: () => number, local: [indices],
//           top: bool }

const PW = 230, PH = 76, SL = 16; // plate size and slant
const AW = 300, AH = 78; // ability panel size
const GAP = 18, EDGE = 16;
// HP is normalised in the engine (MAX_HP = 1 for a normal fighter); shown as points out of 100, so
// a fighter with more health (p.maxHp > 1) shows more than 100.
const HP_POINTS = 100 / MAX_HP;

export class Hud {
  constructor(PIXI, tex) {
    this.PIXI = PIXI;
    this.tex = tex;
    this.container = new PIXI.Container();
    this.plates = [];
    this.panels = [];
    this.src = null;
    this.icons = new Map();
  }

  setSource(src) {
    this.src = src;
    if (!src) this.clear();
  }

  clear() {
    for (const p of this.plates) p.c.destroy({ children: true });
    for (const p of this.panels) p.c.destroy({ children: true });
    this.plates = [];
    this.panels = [];
  }

  icon(key, color) {
    const id = `${key}|${color}`;
    let t = this.icons.get(id);
    if (!t) {
      const cv = document.createElement('canvas');
      cv.width = 128; cv.height = 128;
      // (flat football art: a portrait must not start the separate football renderer mid-match)
      try { withFlatFootball(() => paintWeapon(cv.getContext('2d'), 128, 128, 1, key, color, null, -1, { backdrop: false })); } catch { /* unknown weapon */ }
      t = this.PIXI.Texture.from(cv);
      this.icons.set(id, t);
    }
    return t;
  }

  // ---- Layout ----------------------------------------------------------------------------------

  update(dt, w, h, time) {
    const src = this.src;
    const world = src?.world?.();
    const players = world?.players ?? [];
    if (!src || !players.length) { if (this.plates.length || this.panels.length) this.clear(); return; }
    while (this.plates.length < players.length) this.plates.push(this.plate());
    while (this.plates.length > players.length) this.plates.pop().c.destroy({ children: true });
    const local = (src.local ?? []).filter((i) => players[i]);
    while (this.panels.length < local.length) this.panels.push(this.panel());
    while (this.panels.length > local.length) this.panels.pop().c.destroy({ children: true });

    const n = players.length, m = local.length;
    const top = !!src.top;
    const platesW = n * (PW + GAP) - GAP;
    const panelsW = m ? m * (AW + GAP) - GAP : 0;
    const hScale = Math.min(1, h / 520);
    // Side by side when both fit at a readable size; otherwise panels get their own row.
    const sideBySide = (w - 2 * EDGE - (m ? GAP * 2 : 0)) / (platesW + panelsW);
    const stacked = sideBySide < 0.62;
    const s = Math.min(hScale, stacked ? (w - 2 * EDGE) / platesW : sideBySide, 1);
    const sa = stacked ? Math.min(hScale, (w - 2 * EDGE) / Math.max(1, panelsW), 1) : s;
    const plateY = top ? 66 : h - (PH + 14) * s;
    const panelY = !stacked ? (top ? 66 : h - (AH + 12) * sa)
      : top ? plateY + (PH + 30) * s : plateY - (AH + 34) * sa;

    const goal = src.goal?.() ?? 0;
    const score = world.score ?? [];
    const x0 = w - EDGE - platesW * s;
    players.forEach((p, i) => {
      const pl = this.plates[i];
      pl.c.scale.set(s);
      pl.c.position.set(x0 + i * (PW + GAP) * s, plateY);
      this.drawPlate(pl, p, i, score[i] ?? 0, goal, local, dt, time);
    });
    local.forEach((pi, k) => {
      const pa = this.panels[k];
      pa.c.scale.set(sa);
      pa.c.position.set(EDGE + k * (AW + GAP) * sa, panelY);
      this.drawPanel(pa, players[pi], m > 1 ? `P${k + 1}` : '', dt, time);
    });
  }

  // ---- Fighter plate -------------------------------------------------------------------------------

  plate() {
    const { PIXI, tex } = this;
    const c = new PIXI.Container();
    const shadow = new PIXI.Graphics();
    const base = new PIXI.Graphics();
    const band = new PIXI.Sprite({ texture: tex.fadeRight });
    const bandMask = new PIXI.Graphics();
    band.mask = bandMask;
    const strip = new PIXI.Graphics();
    const pips = new PIXI.Graphics();
    const disc = new PIXI.Graphics();
    const glow = new PIXI.Sprite({ texture: tex.glow, anchor: 0.5, blendMode: 'add', alpha: 0 });
    const art = new PIXI.Sprite({ anchor: 0.5 });
    const hp = label(PIXI, '100', 50, { anchor: [1, 0.62] });
    const unit = label(PIXI, 'HP', 17, { anchor: [0, 0.1], stroke: 4 });
    const name = label(PIXI, '', 16, { anchor: [0, 0.5], stroke: 4 });
    const tag = label(PIXI, '', 13, { anchor: [0.5, 0.5], stroke: 3.5 });
    const ko = label(PIXI, 'KO', 30, { fill: '#ff4a5a' });
    const pipText = label(PIXI, '', 15, { anchor: [1, 0.5], stroke: 4 });
    c.addChild(shadow, base, band, bandMask, strip, glow, disc, art, ko, hp, unit, name, tag, pips, pipText);
    this.container.addChild(c);
    return { c, shadow, base, band, bandMask, strip, pips, disc, glow, art, hp, unit, name, tag, ko, pipText, shown: null, shake: 0, pop: 0, key: '', drawnFor: '', pipKey: '' };
  }

  drawPlate(pl, p, i, won, goal, local, dt, time) {
    const color = p.color ?? '#ffffff';
    const team = toNum(color);
    // Static parts: redrawn only when the fighter's colour changes.
    if (pl.drawnFor !== color) {
      pl.drawnFor = color;
      pl.shadow.clear(); para(pl.shadow, 0, 6, PW, PH, SL).fill({ color: INK, alpha: 0.55 });
      pl.base.clear(); para(pl.base, 0, 0, PW, PH, SL).fill({ color: 0x0c1734, alpha: 0.9 }).stroke({ color: 0xffffff, width: 3.5, join: 'round' });
      pl.bandMask.clear(); para(pl.bandMask, 2, 2, PW * 0.7, PH - 4, SL).fill(0xffffff);
      pl.band.tint = team; pl.band.alpha = 0.85;
      pl.band.position.set(0, 0); pl.band.width = PW * 0.75; pl.band.height = PH;
      pl.disc.clear()
        .circle(40, 30, 36).fill(INK)
        .circle(40, 30, 32).fill(0xffffff)
        .circle(40, 30, 28).fill(team)
        .circle(40, 30, 28).fill({ color: 0xffffff, alpha: 0.18 });
      pl.glow.tint = 0xff3a3a; pl.glow.position.set(40, 30); pl.glow.scale.set(1.1);
      pl.tag.style.fill = color;
    }
    // Portrait
    const key = p.weaponKey ?? '';
    if (pl.key !== key) {
      pl.key = key;
      pl.art.texture = this.icon(key, color);
      pl.art.position.set(40, 30);
      pl.art.width = pl.art.height = 58;
    }
    // Name and YOU / P1 tag
    const nm = (p.name ?? `Player ${i + 1}`).slice(0, 13);
    if (pl.name.text !== nm) pl.name.text = nm;
    pl.name.position.set(88, PH - 15);
    const li = local.indexOf(i);
    const tg = li < 0 ? '' : local.length === 1 ? 'YOU' : `P${li + 1}`;
    if (pl.tag.text !== tg) pl.tag.text = tg;
    pl.tag.position.set(40, 72);

    // HP counting down: cools toward crimson as it drops, pops and shakes on every hit.
    const out = p.alive === false;
    const hpVal = out ? 0 : Math.max(0, Math.ceil((p.hp ?? MAX_HP) * HP_POINTS - 1e-6));
    if (hpVal !== pl.shown) {
      if (pl.shown !== null && hpVal < pl.shown) {
        const d = pl.shown - hpVal;
        pl.shake = Math.min(14, 3 + d * 0.9);
        pl.pop = Math.min(0.45, 0.08 + d * 0.025);
      }
      pl.shown = hpVal;
      pl.hp.text = String(hpVal);
      const lost = 100 * (1 - clamp01((p.hp ?? MAX_HP) / MAX_HP));
      const col = out ? heat(100) : heat(lost);
      pl.hp.style.fill = col;
      pl.unit.style.fill = col;
    }
    pl.shake *= Math.exp(-11 * dt);
    pl.pop *= Math.exp(-9 * dt);
    const jx = (Math.random() - 0.5) * pl.shake, jy = (Math.random() - 0.5) * pl.shake;
    pl.hp.position.set(PW - 44 + jx, 36 + jy);
    pl.hp.scale.set(1 + pl.pop);
    pl.unit.position.set(PW - 42 + jx, 14 + jy);
    // A red pulse behind the portrait once HP gets low.
    pl.glow.alpha = !out && hpVal <= 30 ? 0.35 + 0.25 * Math.sin(time * 9) : 0;

    // Round-win pips above the plate (a counter instead for long goals, e.g. Gun Game).
    const pipKey = `${won}/${goal}`;
    if (pl.pipKey !== pipKey) {
      pl.pipKey = pipKey;
      pl.pips.clear();
      if (goal > 0 && goal <= 8) {
        pl.pipText.text = '';
        for (let k = 0; k < goal; k++) {
          const x = PW - 6 - (goal - 1 - k) * 17, yy = -9;
          pl.pips.circle(x, yy, 7.5).fill(INK);
          pl.pips.circle(x, yy, 5.5).fill(k < won ? team : 0x2a3350);
          if (k < won) pl.pips.circle(x - 1.5, yy - 1.5, 1.8).fill({ color: 0xffffff, alpha: 0.8 });
        }
      } else {
        pl.pipText.text = goal ? `${won}/${goal}` : '';
        pl.pipText.position.set(PW - 4, -10);
      }
    }

    // Special recharge strip along the bottom edge; pulses in the ready ability's colour.
    const ready = p.readyColor;
    const charge = ready ? 1 : clamp01(p.charge ?? 0);
    const g = pl.strip.clear();
    para(g, 6, PH - 9, (PW - 22) * charge, 5, 2).fill({ color: ready ? toNum(ready) : 0xa8893a, alpha: ready ? 0.75 + 0.25 * Math.sin(time * 10) : 0.9 });

    // KO'd: dim the plate, stamp the portrait.
    pl.c.alpha += ((out ? 0.55 : 1) - pl.c.alpha) * Math.min(1, dt * 8);
    pl.ko.visible = out;
    pl.ko.position.set(40, 30);
    pl.art.alpha = out ? 0.35 : 1;
  }

  // ---- Ability panel -----------------------------------------------------------------------------

  panel() {
    const { PIXI, tex } = this;
    const c = new PIXI.Container();
    const shadow = new PIXI.Graphics();
    const base = new PIXI.Graphics();
    const band = new PIXI.Sprite({ texture: tex.fadeRight, alpha: 0.75 });
    const bandMask = new PIXI.Graphics();
    band.mask = bandMask;
    const glow = new PIXI.Sprite({ texture: tex.glow, anchor: 0.5, blendMode: 'add', alpha: 0 });
    const gauge = new PIXI.Graphics();
    const star = label(PIXI, '★', 30, { stroke: 5, slant: false });
    const head = label(PIXI, 'SPECIAL', 13, { anchor: [0, 0.5], stroke: 3.5 });
    const name = label(PIXI, '', 26, { anchor: [0, 0.5], stroke: 6 });
    const prim = label(PIXI, '', 14, { anchor: [0, 0.5], stroke: 3.5, fill: '#dfe6f2' });
    const tag = label(PIXI, '', 15, { anchor: [0.5, 0.5], stroke: 4 });
    c.addChild(shadow, base, band, bandMask, glow, gauge, star, head, name, prim, tag);
    this.container.addChild(c);
    return { c, shadow, base, band, bandMask, glow, gauge, star, head, name, prim, tag, key: '', drawnFor: '', readyT: 0 };
  }

  drawPanel(pa, p, tagText, dt, time) {
    const kit = p?.weapon?.kit;
    const show = !!(p && kit && p.arcade !== false && p.alive !== false);
    pa.c.alpha += ((show ? 1 : 0) - pa.c.alpha) * Math.min(1, dt * 10);
    pa.c.visible = pa.c.alpha > 0.01;
    if (!p || !kit) return;

    const color = p.color ?? '#ffffff';
    if (pa.drawnFor !== color) {
      pa.drawnFor = color;
      pa.shadow.clear(); para(pa.shadow, 0, 6, AW, AH, SL).fill({ color: INK, alpha: 0.55 });
      pa.base.clear(); para(pa.base, 0, 0, AW, AH, SL).fill({ color: 0x0c1734, alpha: 0.92 }).stroke({ color: 0xffffff, width: 3.5, join: 'round' });
      pa.bandMask.clear(); para(pa.bandMask, 2, 2, AW * 0.5, AH - 4, SL).fill(0xffffff);
      pa.band.tint = toNum(color); pa.band.width = AW * 0.6; pa.band.height = AH;
      pa.tag.style.fill = color;
    }
    if (pa.tag.text !== tagText) pa.tag.text = tagText;
    pa.tag.position.set(AW - 22, 14);

    const ready = p.readyColor;
    const special = ready ? kit.specials.find((a) => a.color === ready) : nextSpecial(p) ?? kit.specials[0];
    const sColor = ready ?? special?.color ?? '#a8893a';
    const charge = ready ? 1 : clamp01(p.charge ?? 0);
    const primReady = !(p.ab?.pcd > 0);
    const key = `${special?.name}|${ready}|${kit.primary?.name}|${primReady}`;
    if (pa.key !== key) {
      if (ready && !pa.key.includes(`|${ready}|`)) pa.readyT = 0; // just became ready: punch in
      pa.key = key;
      pa.head.text = ready ? 'READY!' : 'NEXT SPECIAL';
      pa.head.style.fill = ready ? sColor : '#9fb6d9';
      pa.name.text = special?.name ?? '';
      pa.name.style.fill = ready ? '#ffffff' : '#c8ced8';
      const nameMax = AW - 108;
      pa.name.scale.set(Math.min(1, nameMax / Math.max(1, pa.name.width / pa.name.scale.x)));
      pa.prim.text = kit.primary ? `${kit.primary.name}${primReady ? '  ✓' : ''}` : '';
      pa.star.style.fill = ready ? '#ffffff' : '#6c7585';
    }
    pa.readyT += dt;

    // Recharge gauge: dark ring, arc filling in the special's colour, solid disc once ready.
    const cx = 42, cy = AH / 2, r = 27;
    const sc = toNum(sColor);
    const g = pa.gauge.clear();
    g.circle(cx, cy, r + 7).fill(INK);
    g.circle(cx, cy, r).fill(ready ? sc : 0x1b2440);
    if (!ready) {
      g.moveTo(cx, cy).arc(cx, cy, r + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge).lineTo(cx, cy).fill({ color: sc, alpha: 0.9 });
      g.circle(cx, cy, r - 5).fill(0x1b2440);
    } else {
      g.circle(cx, cy, r + 3).stroke({ color: 0xffffff, width: 3, alpha: 0.6 + 0.4 * Math.sin(time * 10) });
    }
    pa.star.position.set(cx, cy + 1);
    const pop = ready ? 1 + 0.45 * Math.max(0, 1 - pa.readyT / 0.25) : 1;
    pa.star.scale.set(pop * (ready ? 1 + 0.06 * Math.sin(time * 8) : 1));
    pa.glow.tint = sc;
    pa.glow.position.set(cx, cy);
    pa.glow.scale.set(1.25);
    pa.glow.alpha = ready ? 0.55 + 0.2 * Math.sin(time * 8) : 0;

    pa.head.position.set(84, 17);
    pa.name.position.set(82, 40);
    pa.prim.position.set(86, 63);
  }
}

