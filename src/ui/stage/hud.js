import { safeInsets } from '../mobile.js';
import { nextSpecial, recastName } from '../../game/abilities.js';
import { MAX_HP } from '../../game/constants.js';
import { displayPrefs } from '../../render/prefs.js';
import { BOT_AVATAR, avatarKey, paintAvatar } from '../../game/avatars.js';
import { DIM, PANEL, clamp01, clipped, heat, sleekText, toNum } from './kit.js';

// In-game HUD on the PixiJS stage, fed live from the engine (or the online world) every frame.
//   Plates (v17: spread across the bottom, one column per fighter like Smash Ultimate): profile
//   picture (v27; was the weapon portrait) in a team-ringed disc, the name with the weapon's name
//   under it, the fighter's
//   HP counting down to 0 (it cools from white to crimson as it drops and shakes on every hit),
//   round-win pips and (v19, replacing the separate ability panel) the special bar: the next
//   special's name on a bar that fills in its colour as it recharges, then Ready! in that colour.
// Touch layout (source.top): plates along the top, clear of the sticks.
//
// source: { world: () => engine-like ({ players, score }), goal: () => number, local: [indices],
//           top: bool }

const PW = 290, PH = 88, CUT = 14; // plate size and corner radius
const BX = 80, BH = 20, BY = PH - BH - 9; // special bar (left edge, height, top)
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
    this.src = null;
    this.strip = { y: 0, h: 1 }; // the rows of the screen the plates and their glows take up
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

  // Profile picture texture (v27), one per avatar.
  icon(key) {
    let t = this.icons.get(key);
    if (!t) {
      const cv = document.createElement('canvas');
      cv.width = 128; cv.height = 128;
      paintAvatar(cv.getContext('2d'), 128, key);
      t = this.PIXI.Texture.from(cv);
      this.icons.set(key, t);
    }
    return t;
  }

  // ---- Layout ----------------------------------------------------------------------------------

  update(dt, w, h, time) {
    const src = this.src;
    const world = src?.world?.();
    const players = world?.players ?? [];
    if (!src || !players.length) { if (this.plates.length) this.clear(); return; }
    while (this.plates.length < players.length) this.plates.push(this.plate());
    while (this.plates.length > players.length) this.plates.pop().c.destroy({ children: true });
    const local = (src.local ?? []).filter((i) => players[i]);

    const n = players.length;
    const top = !!src.top;
    const u = displayPrefs().uiScale; // Settings → Interface size
    // One column per fighter across the screen; the plates scale down to fit their columns.
    const safe = safeInsets();
    const colW = (w - 2 * EDGE - safe.left - safe.right) / n;
    // A phone on its side has little height to spare: smaller plates, level with the buttons.
    const shortScreen = top && h < 500 && w > h;
    const s = Math.min(Math.min(1, shortScreen ? h / 800 : h / 520) * u, (colW - GAP) / PW, u);
    const plateY = safe.top + (top ? (shortScreen && n <= 2 ? 8 : shortScreen ? 54 : 66) : h - (PH + 14) * s);
    const y0 = Math.max(0, Math.floor(plateY - 40 * s)), y1 = Math.min(h, Math.ceil(plateY + (PH + 40) * s));
    this.strip = { y: y0, h: Math.max(1, y1 - y0) };
    const plateX = (i) => safe.left + EDGE + colW * (i + 0.5) - (PW * s) / 2;

    const goal = src.goal?.() ?? 0;
    const score = world.score ?? [];
    players.forEach((p, i) => {
      const pl = this.plates[i];
      pl.c.scale.set(s);
      pl.c.position.set(plateX(i), plateY);
      this.drawPlate(pl, p, i, score[i] ?? 0, goal, local, dt, time);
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
    const hp = sleekText(PIXI, '100', 48, { anchor: [1, 0.62] });
    const barGlow = new PIXI.Sprite({ texture: tex.glow, anchor: 0.5, blendMode: 'add', alpha: 0 });
    const barLabel = sleekText(PIXI, '', 13, { anchor: [0, 0.5], weight: '700', spacing: 0.5 });
    const barStar = sleekText(PIXI, '★', 13, { anchor: [0.5, 0.5], shadow: false });
    const unit = sleekText(PIXI, 'HP', 15, { anchor: [0, 0.1], weight: '700', spacing: 0.5, fill: DIM });
    const name = sleekText(PIXI, '', 15, { anchor: [0, 0.5], weight: '700', spacing: 0.5, fill: '#e6f1ff' });
    const wname = sleekText(PIXI, '', 11, { anchor: [0, 0.5], weight: '600', spacing: 0.3, fill: DIM });
    const tag = sleekText(PIXI, '', 12, { anchor: [0.5, 0.5], weight: '800', spacing: 0.5, fill: '#10131c', shadow: false });
    const tagBg = new PIXI.Graphics();
    const ko = sleekText(PIXI, 'KO', 30, { fill: '#ff2e88', spacing: 0.5 });
    const pipText = sleekText(PIXI, '', 14, { anchor: [1, 0.5], weight: '700', spacing: 1 });
    c.addChild(base, band, bandMask, accent, barGlow, strip, barStar, barLabel, glow, disc, art, ko, hp, unit, name, wname, tagBg, tag, pips, pipText);
    this.container.addChild(c);
    return {
      c, base, band, bandMask, accent, strip, barGlow, barLabel, barStar, pips, disc, glow, art, hp, unit, name, wname, tag, tagBg, ko, pipText,
      shown: null, shake: 0, pop: 0, key: '', drawnFor: '', pipKey: '', barKey: '', readyT: 0,
    };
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
        .circle(40, 40, 29).fill(0x0d3a8a)
        .circle(40, 40, 29).stroke({ color: team, width: 2 });
      pl.glow.tint = 0xff3a3a; pl.glow.position.set(40, 40); pl.glow.scale.set(1.1);
    }
    // Profile picture (CPUs: the robot)
    const key = p.isBot && !p.looks?.avatar ? BOT_AVATAR : avatarKey(p.looks?.avatar);
    if (pl.key !== key) {
      pl.key = key;
      pl.art.texture = this.icon(key);
      pl.art.position.set(40, 40);
      pl.art.width = pl.art.height = 54;
      pl.artMask ??= pl.c.addChild(new this.PIXI.Graphics().circle(40, 40, 27).fill(0xffffff));
      pl.art.mask = pl.artMask;
    }
    // Name (15 characters at most), the weapon's name under it, and the YOU / P1 tag
    const nm = (p.name ?? `Player ${i + 1}`).slice(0, 15);
    if (pl.name.text !== nm) {
      pl.name.text = nm;
      pl.name.scale.set(Math.min(1, 104 / Math.max(1, pl.name.width / pl.name.scale.x)));
    }
    pl.name.position.set(BX, 18);
    const wn = p.weapon?.name ?? '';
    if (pl.wname.text !== wn) {
      pl.wname.text = wn;
      pl.wname.scale.set(Math.min(1, 104 / Math.max(1, pl.wname.width / pl.wname.scale.x)));
    }
    pl.wname.position.set(BX, 36);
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
    pl.hp.position.set(PW - 38 + jx, 33 + jy);
    pl.hp.scale.set(1 + pl.pop);
    pl.unit.position.set(PW - 35 + jx, 13 + jy);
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

    this.drawBar(pl, p, dt, time);

    // KO'd: dim the plate, stamp the portrait.
    pl.c.alpha += ((out ? 0.55 : 1) - pl.c.alpha) * Math.min(1, dt * 8);
    pl.ko.visible = out;
    pl.ko.position.set(40, 40);
    pl.art.alpha = out ? 0.3 : 1;
  }

  // ---- Special bar (v19) ----------------------------------------------------------------------
  // The next special's name on a bar filling in its colour as it recharges; once ready the bar is
  // full, pulses, and reads Ready! (punching in as it turns ready).
  drawBar(pl, p, dt, time) {
    const kit = p.weapon?.kit;
    const ready = p.readyColor;
    const special = kit && (ready ? kit.specials.find((a) => a.color === ready) : nextSpecial(p) ?? kit.specials[0]);
    const color = ready ?? special?.color ?? '#ffd23f';
    const charge = ready ? 1 : clamp01(p.charge ?? 0);
    const sc = toNum(color);
    const W = PW - BX - 14;
    const again = recastName(p); // (v40) a special's second press
    const label = again ?? special?.name;
    const key = `${label}|${ready}`;
    if (pl.barKey !== key) {
      if (ready && (again || !pl.barKey.endsWith(`|${ready}`))) pl.readyT = 0;
      pl.barKey = key;
      pl.barLabel.text = special ? (again ? `Again! ${again}` : ready ? `Ready! ${label}` : label) : '';
      pl.barLabel.style.fill = ready ? '#ffffff' : '#e6f1ff';
      pl.barLabel.scale.set(Math.min(1, (W - 34) / Math.max(1, pl.barLabel.width / pl.barLabel.scale.x)));
      pl.barStar.style.fill = ready ? '#ffffff' : color;
    }
    pl.readyT += dt;
    const g = pl.strip.clear();
    g.roundRect(BX, BY, W, BH, BH / 2).fill({ color: 0x06204f, alpha: 0.9 });
    if (charge > 0) g.roundRect(BX, BY, Math.max(BH, W * charge), BH, BH / 2).fill({ color: sc, alpha: ready ? 0.8 + 0.2 * Math.sin(time * 10) : 0.55 });
    g.roundRect(BX, BY, W, BH, BH / 2).stroke({ color: ready ? 0xffffff : sc, width: 1.5, alpha: ready ? 0.5 + 0.4 * Math.sin(time * 10) : 0.5 });
    pl.barStar.position.set(BX + 12, BY + BH / 2 + 0.5);
    pl.barLabel.position.set(BX + 24, BY + BH / 2);
    const pop = ready ? 1 + 0.25 * Math.max(0, 1 - pl.readyT / 0.25) : 1;
    pl.barStar.scale.set(pop * (ready ? 1 + 0.1 * Math.sin(time * 8) : 1));
    pl.barGlow.tint = sc;
    pl.barGlow.position.set(BX + W / 2, BY + BH / 2);
    pl.barGlow.scale.set(W / 120, 0.5);
    pl.barGlow.alpha = ready ? 0.35 + 0.15 * Math.sin(time * 8) : 0;
    pl.strip.visible = pl.barLabel.visible = pl.barStar.visible = !!kit;
  }
}
