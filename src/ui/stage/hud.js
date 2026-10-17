import { nextSpecial } from '../../game/abilities.js';
import { paintWeapon } from '../Previews.jsx';
import { INK, NAVY, clamp01, heat, label, para, toNum } from './kit.js';

// In-game damage plates along the bottom of the screen, one per fighter: weapon portrait in a
// team-coloured disc, the damage as a percentage (100 % = health gone) that heats from white to
// crimson and shakes on every hit, round-win pips, the special's recharge strip, and for fighters
// played on this screen the next special's name. Fed live from the engine (or the online world)
// every frame, so it never lags behind the game.
//
// source: { world: () => engine-like ({ players, score }), goal: () => number, local: [indices],
//           top: bool (touch layout: plates under the top bar) }

const PW = 230, PH = 76, SL = 16; // plate size and slant

export class Hud {
  constructor(PIXI, tex) {
    this.PIXI = PIXI;
    this.tex = tex;
    this.container = new PIXI.Container();
    this.plates = [];
    this.src = null;
    this.icons = new Map();
  }

  setSource(src) {
    this.src = src;
    if (!src) this.clear();
  }

  clear() {
    for (const p of this.plates) p.c.destroy({ children: true });
    this.plates = [];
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

  plate(i) {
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
    const pct = label(PIXI, '0', 50, { anchor: [1, 0.62] });
    const sign = label(PIXI, '%', 24, { anchor: [0, 0.3] });
    const name = label(PIXI, '', 16, { anchor: [0, 0.5], stroke: 4 });
    const tag = label(PIXI, '', 13, { anchor: [0.5, 0.5], stroke: 3.5 });
    const ko = label(PIXI, 'KO', 30, { fill: '#ff4a5a' });
    const pipText = label(PIXI, '', 15, { anchor: [1, 0.5], stroke: 4 });
    const tab = new PIXI.Graphics();
    const special = label(PIXI, '', 14, { anchor: [0, 0.5], stroke: 3.5 });
    c.addChild(shadow, tab, special, base, band, bandMask, strip, glow, disc, art, ko, pct, sign, name, tag, pips, pipText);
    this.container.addChild(c);
    return { i, c, shadow, base, band, bandMask, strip, pips, disc, glow, art, pct, sign, name, tag, ko, pipText, tab, special, shown: -1, shake: 0, pop: 0, key: '', drawnFor: '', pipKey: '', specKey: '' };
  }

  update(dt, w, h, time) {
    const src = this.src;
    const world = src?.world?.();
    const players = world?.players ?? [];
    if (!src || !players.length) { if (this.plates.length) this.clear(); return; }
    while (this.plates.length < players.length) this.plates.push(this.plate(this.plates.length));
    while (this.plates.length > players.length) this.plates.pop().c.destroy({ children: true });

    const n = players.length;
    const gap = 18;
    const s = Math.min(1, (w - 24) / (n * (PW + gap)), h / 520);
    const total = n * (PW + gap) * s - gap * s;
    const top = !!src.top;
    const y = top ? 70 : h - (PH + 14) * s;
    const goal = src.goal?.() ?? 0;
    const score = world.score ?? [];
    players.forEach((p, i) => {
      const pl = this.plates[i];
      pl.c.scale.set(s);
      pl.c.position.set((w - total) / 2 + i * (PW + gap) * s, y);
      this.draw(pl, p, i, score[i] ?? 0, goal, src.local ?? [], dt, time);
    });
  }

  draw(pl, p, i, won, goal, local, dt, time) {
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
      pl.glow.tint = team; pl.glow.position.set(40, 30); pl.glow.scale.set(1.1);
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
    // Name and P1 / CPU tag
    const nm = (p.name ?? `Player ${i + 1}`).slice(0, 13);
    if (pl.name.text !== nm) pl.name.text = nm;
    pl.name.position.set(88, PH - 15);
    const li = local.indexOf(i);
    const tg = li < 0 ? '' : local.length === 1 ? 'YOU' : `P${li + 1}`;
    if (pl.tag.text !== tg) pl.tag.text = tg;
    pl.tag.position.set(40, 72);

    // Damage percentage: heats up, pops and shakes when it rises.
    const dmg = p.alive === false ? 100 : Math.round(clamp01(1 - (p.hp ?? 1)) * 100);
    if (dmg !== pl.shown) {
      const d = dmg - pl.shown;
      if (pl.shown >= 0 && d > 0) { pl.shake = Math.min(14, 3 + d * 0.9); pl.pop = Math.min(0.45, 0.08 + d * 0.025); }
      pl.shown = dmg;
      pl.pct.text = String(dmg);
      const col = heat(dmg);
      pl.pct.style.fill = col;
      pl.sign.style.fill = col;
    }
    pl.shake *= Math.exp(-11 * dt);
    pl.pop *= Math.exp(-9 * dt);
    const jx = (Math.random() - 0.5) * pl.shake, jy = (Math.random() - 0.5) * pl.shake;
    pl.pct.position.set(PW - 40 + jx, 36 + jy);
    pl.pct.scale.set(1 + pl.pop);
    pl.sign.position.set(PW - 39 + jx, 36 + jy);
    // A hot glow behind the portrait once the damage gets dangerous.
    pl.glow.alpha = dmg >= 70 && p.alive !== false ? 0.35 + 0.25 * Math.sin(time * 9) : 0;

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

    // Next special for fighters played on this screen (replaces the 2D corner panel).
    const kit = p.weapon?.kit;
    const showSpec = li >= 0 && p.arcade !== false && kit && p.alive !== false;
    let spec = '';
    let specCol = '#c8ced8';
    if (showSpec) {
      if (ready) { spec = `★ ${kit.specials.find((a) => a.color === ready)?.name ?? 'Special'}`; specCol = '#ffffff'; }
      else { const nx = nextSpecial(p); spec = nx?.name ?? kit.specials[0]?.name ?? ''; }
    }
    const specKey = `${spec}|${ready}`;
    if (pl.specKey !== specKey) {
      pl.specKey = specKey;
      pl.special.text = spec;
      pl.special.style.fill = specCol;
      pl.tab.clear();
      if (spec) {
        const tw = pl.special.width + 24;
        para(pl.tab, 78, -22, tw, 22, 6).fill({ color: ready ? toNum(ready) : NAVY, alpha: 0.95 }).stroke({ color: INK, width: 3 });
      }
    }
    pl.special.position.set(90, -11);
    pl.special.alpha = pl.tab.alpha = ready ? 1 : 0.85;

    // KO'd: dim the plate, stamp the portrait.
    const out = p.alive === false;
    pl.c.alpha += ((out ? 0.55 : 1) - pl.c.alpha) * Math.min(1, dt * 8);
    pl.ko.visible = out;
    pl.ko.position.set(40, 30);
    pl.art.alpha = out ? 0.35 : 1;
  }
}
