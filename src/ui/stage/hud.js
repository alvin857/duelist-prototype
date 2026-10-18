import { nextSpecial } from '../../game/abilities.js';
import { MAX_HP } from '../../game/constants.js';
import { displayPrefs } from '../../render/prefs.js';
import { paintWeapon } from '../Previews.jsx';
import { DIM, GOLD, PANEL, clamp01, clipped, heat, sleekText, toNum } from './kit.js';

// In-game HUD on the PixiJS stage, fed live from the engine (or the online world) every frame.
//   Plates (bottom right, one per fighter; the v13 flat look): weapon portrait in a team-ringed disc, the fighter's
//   HP counting down to 0 (it cools from white to crimson as it drops and shakes on every hit),
//   round-win pips and the special's recharge strip.
//   Ability panels (bottom left, one per fighter played on this screen): a recharge gauge, the
//   next special (or READY! in its colour), and the primary attack.
// Touch layout (source.top): plates top right and panels top left, clear of the sticks. On narrow
// screens the panels stack above the plates (below them in the touch layout).
//
// source: { world: () => engine-like ({ players, score }), goal: () => number, local: [indices],
//           top: bool }

const PW = 230, PH = 76, CUT = 14; // plate size and corner radius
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
      try { paintWeapon(cv.getContext('2d'), 128, 128, 1, key, color, null, -1, { backdrop: false }); } catch { /* unknown weapon */ }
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
    const u = displayPrefs().uiScale; // Settings → Interface size
    const hScale = Math.min(1, h / 520) * u;
    // Side by side when both fit at a readable size; otherwise panels get their own row.
    const sideBySide = (w - 2 * EDGE - (m ? GAP * 2 : 0)) / (platesW + panelsW);
    const stacked = sideBySide < 0.62;
    const s = Math.min(hScale, stacked ? (w - 2 * EDGE) / platesW : sideBySide, u);
    const sa = stacked ? Math.min(hScale, (w - 2 * EDGE) / Math.max(1, panelsW), u) : s;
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
    const base = new PIXI.Graphics();
    const band = new PIXI.Sprite({ texture: tex.fadeRight });
    const bandMask = new PIXI.Graphics();
    band.mask = bandMask;
    const accent = new PIXI.Graphics();
    const strip = new PIXI.Graphics();
    const pips = new PIXI.Graphics();
    const disc = new PIXI.Graphics();
    const glow = new PIXI.Sprite({ texture: tex.glow, anchor: 0.5, blendMode: 'add', alpha: 0 });
    const art = new PIXI.Sprite({ anchor: 0.5 });
    const hp = sleekText(PIXI, '100', 52, { anchor: [1, 0.62] });
    const unit = sleekText(PIXI, 'HP', 15, { anchor: [0, 0.1], weight: '700', spacing: 0.5, fill: DIM });
    const name = sleekText(PIXI, '', 15, { anchor: [0, 0.5], weight: '700', spacing: 0.5, fill: '#e6f1ff' });
    const tag = sleekText(PIXI, '', 12, { anchor: [0.5, 0.5], weight: '800', spacing: 0.5, fill: '#10131c', shadow: false });
    const tagBg = new PIXI.Graphics();
    const ko = sleekText(PIXI, 'KO', 30, { fill: '#ff2e88', spacing: 0.5 });
    const pipText = sleekText(PIXI, '', 14, { anchor: [1, 0.5], weight: '700', spacing: 1 });
    c.addChild(base, band, bandMask, accent, strip, glow, disc, art, ko, hp, unit, name, tagBg, tag, pips, pipText);
    this.container.addChild(c);
    return { c, base, band, bandMask, accent, strip, pips, disc, glow, art, hp, unit, name, tag, tagBg, ko, pipText, shown: null, shake: 0, pop: 0, key: '', drawnFor: '', pipKey: '' };
  }

  drawPlate(pl, p, i, won, goal, local, dt, time) {
    const color = p.color ?? '#ffffff';
    const team = toNum(color);
    // Static parts: redrawn only when the fighter's colour changes.
    if (pl.drawnFor !== color) {
      pl.drawnFor = color;
      pl.base.clear();
      clipped(pl.base, 0, 0, PW, PH, CUT).fill({ color: PANEL, alpha: 0.82 }).stroke({ color: 0x8cc8ff, width: 2, alpha: 0.4 });
      pl.bandMask.clear(); clipped(pl.bandMask, 0, 0, PW, PH, CUT).fill(0xffffff);
      pl.band.tint = team; pl.band.alpha = 0.22;
      pl.band.position.set(0, 0); pl.band.width = PW * 0.7; pl.band.height = PH;
      pl.accent.clear().roundRect(10, 0, PW * 0.36, 3, 1.5).fill(team);
      pl.disc.clear()
        .circle(40, 36, 29).fill(0x0d3a8a)
        .circle(40, 36, 29).stroke({ color: team, width: 2 });
      pl.glow.tint = 0xff3a3a; pl.glow.position.set(40, 36); pl.glow.scale.set(1.1);
    }
    // Portrait
    const key = p.weaponKey ?? '';
    if (pl.key !== key) {
      pl.key = key;
      pl.art.texture = this.icon(key, color);
      pl.art.position.set(40, 36);
      pl.art.width = pl.art.height = 50;
    }
    // Name and YOU / P1 tag
    const nm = (p.name ?? `Player ${i + 1}`).slice(0, 13);
    if (pl.name.text !== nm) pl.name.text = nm;
    pl.name.position.set(80, PH - 14);
    const li = local.indexOf(i);
    const tg = li < 0 ? '' : local.length === 1 ? 'YOU' : `P${li + 1}`;
    if (pl.tag.text !== tg) {
      pl.tag.text = tg;
      pl.tagBg.clear();
      if (tg) pl.tagBg.roundRect(-pl.tag.width / 2 - 6, -8, pl.tag.width + 12, 16, 5).fill(team);
    }
    pl.tag.position.set(40, PH - 2);
    pl.tagBg.position.set(40, PH - 2);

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
      pl.hp.style.fill = out ? heat(100) : heat(lost);
    }
    pl.shake *= Math.exp(-11 * dt);
    pl.pop *= Math.exp(-9 * dt);
    const jx = (Math.random() - 0.5) * pl.shake, jy = (Math.random() - 0.5) * pl.shake;
    pl.hp.position.set(PW - 40 + jx, 38 + jy);
    pl.hp.scale.set(1 + pl.pop);
    pl.unit.position.set(PW - 37 + jx, 18 + jy);
    // A red pulse behind the portrait once HP gets low.
    pl.glow.alpha = !out && hpVal <= 30 ? 0.35 + 0.25 * Math.sin(time * 9) : 0;

    // Round-win pips above the plate (diamonds; a counter instead for long goals, e.g. Gun Game).
    const pipKey = `${won}/${goal}`;
    if (pl.pipKey !== pipKey) {
      pl.pipKey = pipKey;
      pl.pips.clear();
      if (goal > 0 && goal <= 8) {
        pl.pipText.text = '';
        for (let k = 0; k < goal; k++) {
          const x = PW - 8 - (goal - 1 - k) * 15, yy = -10, r = 5;
          const d = [x, yy - r, x + r, yy, x, yy + r, x - r, yy];
          if (k < won) pl.pips.poly(d).fill(team);
          else pl.pips.poly(d).fill({ color: PANEL, alpha: 0.8 }).stroke({ color: 0xffffff, width: 1, alpha: 0.35 });
        }
      } else {
        pl.pipText.text = goal ? `${won}/${goal}` : '';
        pl.pipText.position.set(PW - 4, -11);
      }
    }

    // Special recharge strip along the bottom edge; pulses in the ready ability's colour.
    const ready = p.readyColor;
    const charge = ready ? 1 : clamp01(p.charge ?? 0);
    const g = pl.strip.clear();
    g.roundRect(CUT, PH - 6, (PW - 2 * CUT) * charge, 3, 1.5).fill({ color: ready ? toNum(ready) : GOLD, alpha: ready ? 0.75 + 0.25 * Math.sin(time * 10) : 0.85 });

    // KO'd: dim the plate, stamp the portrait.
    pl.c.alpha += ((out ? 0.55 : 1) - pl.c.alpha) * Math.min(1, dt * 8);
    pl.ko.visible = out;
    pl.ko.position.set(40, 36);
    pl.art.alpha = out ? 0.3 : 1;
  }

  // ---- Ability panel -----------------------------------------------------------------------------

  panel() {
    const { PIXI, tex } = this;
    const c = new PIXI.Container();
    const base = new PIXI.Graphics();
    const band = new PIXI.Sprite({ texture: tex.fadeRight, alpha: 0.2 });
    const bandMask = new PIXI.Graphics();
    band.mask = bandMask;
    const accent = new PIXI.Graphics();
    const glow = new PIXI.Sprite({ texture: tex.glow, anchor: 0.5, blendMode: 'add', alpha: 0 });
    const gauge = new PIXI.Graphics();
    const star = sleekText(PIXI, '★', 24, { shadow: false });
    const head = sleekText(PIXI, 'SPECIAL', 12, { anchor: [0, 0.5], weight: '700', spacing: 0.5 });
    const name = sleekText(PIXI, '', 28, { anchor: [0, 0.5], spacing: 1 });
    const prim = sleekText(PIXI, '', 13, { anchor: [0, 0.5], weight: '600', spacing: 0.5, fill: DIM });
    const tag = sleekText(PIXI, '', 13, { anchor: [0.5, 0.5], weight: '800', spacing: 0.5 });
    c.addChild(base, band, bandMask, accent, glow, gauge, star, head, name, prim, tag);
    this.container.addChild(c);
    return { c, base, band, bandMask, accent, glow, gauge, star, head, name, prim, tag, key: '', drawnFor: '', readyT: 0 };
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
      pa.base.clear();
      clipped(pa.base, 0, 0, AW, AH, CUT).fill({ color: PANEL, alpha: 0.82 }).stroke({ color: 0x8cc8ff, width: 2, alpha: 0.4 });
      pa.bandMask.clear(); clipped(pa.bandMask, 0, 0, AW, AH, CUT).fill(0xffffff);
      pa.band.tint = toNum(color); pa.band.width = AW * 0.6; pa.band.height = AH;
      pa.accent.clear().roundRect(10, 0, AW * 0.36, 3, 1.5).fill(toNum(color));
      pa.tag.style.fill = color;
    }
    if (pa.tag.text !== tagText) pa.tag.text = tagText;
    pa.tag.position.set(AW - 22, 16);

    const ready = p.readyColor;
    const special = ready ? kit.specials.find((a) => a.color === ready) : nextSpecial(p) ?? kit.specials[0];
    const sColor = ready ?? special?.color ?? '#ffd23f';
    const charge = ready ? 1 : clamp01(p.charge ?? 0);
    const primReady = !(p.ab?.pcd > 0);
    const key = `${special?.name}|${ready}|${kit.primary?.name}|${primReady}`;
    if (pa.key !== key) {
      if (ready && !pa.key.includes(`|${ready}|`)) pa.readyT = 0; // just became ready: punch in
      pa.key = key;
      pa.head.text = ready ? 'Ready!' : 'Next special';
      pa.head.style.fill = ready ? sColor : '#ffd23f';
      pa.name.text = special?.name ?? '';
      pa.name.style.fill = ready ? '#ffffff' : '#e6f1ff';
      const nameMax = AW - 102;
      pa.name.scale.set(Math.min(1, nameMax / Math.max(1, pa.name.width / pa.name.scale.x)));
      pa.prim.text = kit.primary ? `${kit.primary.name}${primReady ? '  ✓' : ''}` : '';
      pa.star.style.fill = ready ? '#ffffff' : '#5f86c4';
    }
    pa.readyT += dt;

    // Recharge gauge: a thin ring filling in the special's colour, a solid disc once ready.
    const cx = 40, cy = AH / 2, r = 24;
    const sc = toNum(sColor);
    const g = pa.gauge.clear();
    g.circle(cx, cy, r).fill(ready ? sc : 0x0d3a8a);
    g.circle(cx, cy, r + 4).stroke({ color: 0xffffff, width: 3, alpha: 0.08 });
    if (!ready && charge > 0) {
      g.arc(cx, cy, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge).stroke({ color: sc, width: 3 });
    } else if (ready) {
      g.circle(cx, cy, r + 4).stroke({ color: 0xffffff, width: 2, alpha: 0.5 + 0.4 * Math.sin(time * 10) });
    }
    pa.star.position.set(cx, cy + 1);
    const pop = ready ? 1 + 0.45 * Math.max(0, 1 - pa.readyT / 0.25) : 1;
    pa.star.scale.set(pop * (ready ? 1 + 0.06 * Math.sin(time * 8) : 1));
    pa.glow.tint = sc;
    pa.glow.position.set(cx, cy);
    pa.glow.scale.set(1.15);
    pa.glow.alpha = ready ? 0.45 + 0.2 * Math.sin(time * 8) : 0;

    pa.head.position.set(78, 19);
    pa.name.position.set(77, 41);
    pa.prim.position.set(78, 63);
  }
}
