import { tavern } from './arenas.js';
import { Bazaar } from './bazaar.js';
import { ARENA_SCALE as A } from './constants.js';
import { BOARD, CANDLES, CAT, CHEST, HEARTH, POSTERS, RAIL, WINDOW } from './tavernArt.js';

// The tavern (the Quests screen, ui/Quests.jsx): the market street's room with other furniture. Its
// spots, left to right: 'daily' and 'weekly' (the notice boards), 'tale' (the bar) and 'wanted' (the posters).
//   show(pictures)   what hangs about right now (ui/tavernBits.js): { daily: [n], weekly: [n] notes,
//                    lanterns: [7], posters: [3], hook, chest, fire, flame, cat: { img, n }, light, moon, mote }.
//                    Left-out ones aren't drawn (lower Visual effects have no light, moon or mote).

const NOTE = { w: 1.12, h: 1.35 };

export class Tavern extends Bazaar {
  layout(spots) { return tavern(spots); }

  decor(out, x0, x1) {
    const p = this.pictures;
    if (!p) return;
    const t = this.calm ? 0 : this.time, place = this.placer(out, x0, x1);
    const put = (key, art, dx, ...at) => place(this.x(key) / A + dx, art, ...at); // (from a spot's middle)
    for (const key of ['daily', 'weekly']) p[key]?.forEach((art, i) => put(key, art, BOARD.x + (i - 1.5) * 1.24, BOARD.y + (i % 2 ? 1.25 : 1.4) - NOTE.h / 2 + 0.1, NOTE.w, NOTE.h));
    p.lanterns?.forEach((art, i) => put('daily', art, (i - 3) * RAIL.gap, RAIL.y - 0.55, 0.72, 1.08));
    p.posters?.forEach((art, i) => put('wanted', art, POSTERS[i], 2.9, 1.9, 2.6));
    put('tale', p.hook, 0.03, 4.92, 0.95, 1.43); // (the one that was stolen)
    put('daily', p.chest, CHEST.x, CHEST.y, 1.7, 1.55);
    if (p.fire) put('weekly', p.fire, HEARTH.x, HEARTH.y, 1.3, 1.5, Math.floor(t * 9) % p.fire.n);
    if (p.cat) put('weekly', p.cat, CAT.x, CAT.y, 1.2, 1, [0, 0, 0, 1, 2, 1, 0, 0, 0, 0, 3, 0][Math.floor(t * 2.5) % 12]);
    CANDLES.forEach(([key, x, y], i) => put(key, p.flame, x, y - 0.03, 0.22, 0.36, Math.floor(t * 8 + i * 1.7) % p.flame.n));
    if (p.light) this.shine(put, p, t);
  }

  // Light, over everything on the walls (added to it, so it all goes to the GPU in one go).
  shine(put, p, t) {
    const glow = (key, dx, y, size, a, i) => this.glow((x, ...at) => put(key, at.shift(), dx, ...at), p.light, 0, y, size, a, i, t);
    glow('weekly', HEARTH.x, 1.1, 8.5, 0.34, 0);
    CANDLES.forEach(([key, x, y], i) => glow(key, x, y + 0.15, 2.3, 0.24, i + 1));
    for (let i = 0; i < (p.lit ?? 0); i++) glow('daily', (i - 3) * RAIL.gap, RAIL.y - 0.2, 2.4, 0.18, i + 20);
    if (p.hook) glow('tale', 0.03, 5.35, 4.6, 0.34, 30);
    put('weekly', p.moon, WINDOW.x + 0.9, 0.05, 3.4, 5.2, 0, { add: true, a: 0.24 });
    // dust, drifting through the moonlight and up from the fire
    for (let i = 0; i < 9; i++) {
      const k = (t * (0.05 + (i % 4) * 0.012) + i * 0.137) % 1, a = Math.sin(k * Math.PI);
      put('weekly', p.mote, WINDOW.x + 0.2 + (i % 5) * 0.42 + Math.sin(t * 0.5 + i) * 0.25, 0.6 + k * 3.6, 0.1, 0.1, 0, { add: true, a: 0.55 * a });
      if (i < 6) { const e = (t * (0.28 + (i % 3) * 0.05) + i * 0.19) % 1; put('weekly', p.mote, HEARTH.x + Math.sin(i * 2.4 + t * 1.3) * 0.45, 0.8 + e * 1.15, 0.08, 0.08, 0, { add: true, a: 0.9 * (1 - e) }); }
    }
  }
}
