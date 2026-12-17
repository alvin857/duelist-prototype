// Automatic resolution: draws the game at a lower resolution while frames run slow and goes back up
// once there is room again. Only the drawing changes: physics runs at a fixed rate, and the HUD and
// menus keep their full resolution. Shared by every game view, so what the menu learned about the
// device carries into the match. Settings → Video → Automatic resolution.

export const STEPS = [1, 0.85, 0.7, 0.55]; // share of the chosen resolution
const SLOW = 21;      // ms between frames: under about 48 fps
const WINDOW = 60;    // frames judged at a time
const BAD = 0.2;      // share of slow frames in a window that means trouble
const GOOD = 0.04;
const WARMUP = 1500;  // ms ignored when a view starts (loading, shaders compiling)
const HOLD = 120000, HOLD_MAX = 600000; // ms to stay sharp after finding that resolution doesn't help (a slow
// processor, or a browser saving battery at 30 fps)
const RETRY = 10000, RETRY_MAX = 120000; // ms without trouble before trying a higher step

export class AutoRes {
  constructor() { this.level = 0; this.retry = RETRY; this.pause = HOLD; this.hold = 0; this.reset(0); }

  // A new view, or a gap in drawing: start measuring again.
  reset(now) { this.last = now; this.from = now + WARMUP; this.count(); this.trial = null; this.calm = now; }
  count() { this.n = this.slow = this.sum = 0; }

  // Call once per drawn frame with the time in ms. Returns the share of the resolution to draw at.
  frame(now) {
    const dt = now - this.last;
    if (dt > 250 || dt < 0) { this.reset(now); return STEPS[this.level]; } // hidden tab, long load
    this.last = now;
    if (now < this.from || dt === 0) return STEPS[this.level];
    this.n++; this.sum += dt;
    if (dt > SLOW) this.slow++;
    if (this.n >= WINDOW) { this.judge(this.slow / this.n, this.sum / this.n, now); this.count(); }
    return STEPS[this.level];
  }

  // bad: share of slow frames, avg: ms per frame, over the last window.
  judge(bad, avg, now) {
    if (bad > GOOD) this.calm = now;
    const t = this.trial;
    if (bad > BAD) {
      if (t?.dir === 'up') { // too soon: back down, and wait longer next time
        this.level++; this.trial = null; this.retry = Math.min(RETRY_MAX, this.retry * 2);
      } else if (this.level < STEPS.length - 1) {
        // Keep going down until it is smooth (with vsync, one step may not show yet).
        if (now < this.hold) return;
        if (!t) this.trial = { dir: 'down', level: this.level, avg };
        this.level++;
      } else if (t && avg > t.avg * 0.9) {
        // As low as it goes and no faster: the processor is the limit, so put the sharpness back.
        this.level = t.level; this.trial = null;
        this.hold = now + this.pause; this.pause = Math.min(HOLD_MAX, this.pause * 3);
      } else this.trial = null;
      return;
    }
    if (t?.dir === 'down') { if (bad <= GOOD) this.trial = null; return; }
    if (t?.dir === 'up') { if (now - t.at > 4000) { this.trial = null; this.retry = RETRY; } return; }
    if (this.level && now - this.calm > this.retry) {
      this.level--;
      this.trial = { dir: 'up', at: now };
      this.calm = now;
    }
  }
}

export const autoRes = new AutoRes();
