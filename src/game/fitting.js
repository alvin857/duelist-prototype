import { Vec2 } from 'planck';
import { FITTING } from './arenas.js';
import { FIXED_DT } from './constants.js';
import { COLORS, Engine } from './engine.js';

// The fitting room (v37, the Skins screen): you, alone and empty-handed in a plain grey room,
// wearing whatever you try on.
//   wear(looks)      change the outfit
//   showOff(slot)    show one piece at its best: a run for a cape or trail, a hop for a hat, a flex for gloves, the emote,
//                    the victory pose, the finisher's burst. Any input of yours takes over.
//   dress(view)      (each frame) poses the fighter while they stand still
// poser({ pose }, t): the limbs of a victory pose, or of standing (ui/LookPreview.jsx mannequin).

const POSE_TIME = 3; // s

export class Fitting extends Engine {
  // (the sword is never seen: it's the weight their balance is steadiest with)
  constructor({ looks = {}, poser }) {
    super({ roster: [{ weapon: 'sword', name: 'You', looks: { ...looks } }], controlMode: 'arcade' });
    this.poser = poser;
    this.endless = true; // alone, so nobody can win the round
  }

  newRound() {
    this.arena = this.room();
    this.colors = [COLORS[0]];
    super.newRound();
    this.readyTime = 0;
    this.act = null;
    this.poseAt = null;
    this.still = 1; // 0: live physics, 1: standing posed (dress)
    this.standX = 0; // where
  }

  room() { return FITTING; }
  home() { return 0; } // where they go back to when left alone (null: they stay put)

  wear(looks) { this.players[0].looks = this.roster[0].looks = { ...looks }; }

  showOff(slot) {
    const me = this.players[0], c = me.center;
    this.act = null;
    this.poseAt = null;
    if (slot === 'emote') { me.emoteAt = undefined; this.emote(me); }
    else if (slot === 'finisher') { this.finisher(me, new Vec2(c.x, c.y + 2.6)); this.sound('ko', c); }
    else if (slot === 'pose') this.poseAt = this.time;
    else this.act = { slot, t: 0 };
    if (slot !== 'finisher') this.spark(me.headPos, '#ffe23c', 10, { speed: 4, shape: 'star', life: 0.5 });
  }

  inputFor(p, i, raw) {
    const a = this.act, theirs = !!raw, base = this.home(), x = base === null ? 0 : p.center.x - base;
    if (raw && (raw.x || raw.jump || raw.down)) { this.act = null; this.poseAt = null; }
    else if (a) {
      a.t += FIXED_DT;
      if (a.t > 2.6) this.act = null;
      else if (a.slot === 'hat') raw = { jump: a.t < 0.3 };
      else if (a.slot === 'gloves') raw = undefined; // flexed (dress)
      // out, back past the middle, and home
      else raw = { x: a.t < 0.6 ? 1 : a.t < 1.7 ? -1 : a.t < 2.3 ? 1 : 0 };
    }
    // Left alone: arm down, and back to the middle.
    if (!theirs) {
      const home = !this.act && Math.abs(x) > 0.6 ? -Math.sign(x) : 0;
      raw = { ax: (raw?.x || home || p.facing) * 0.3, ay: -1, ad: 3, x: home, ...raw };
    }
    this.moving = !!(raw.x || raw.jump || raw.down);
    return super.inputFor(p, i, { ...raw, primary: false, special: false });
  }

  step(inputs) {
    this.players[0].addStatus('hidden', 0.2); // empty-handed
    this.roundTime = Math.min(this.roundTime, 5); // no sudden death
    super.step(inputs);
    if (this.poseAt !== null && this.time - this.poseAt > POSE_TIME) this.poseAt = null;
    // Left standing, the physics body slouches and creeps about: it's drawn posed on one spot instead,
    // and (unseen) kept there.
    const me = this.players[0], { x, y } = me.center;
    const busy = this.moving || (this.act && this.act.slot !== 'gloves') || y > 3.4;
    if (busy || this.still === 0) this.standX = x;
    this.still = Math.max(0, Math.min(1, this.still + (busy ? -FIXED_DT : FIXED_DT) / 0.24));
    if (this.still === 1 && Math.abs(x - this.standX) > 0.4) me.teleportBy(new Vec2(this.standX - x, 0));
  }

  // The camera frames where they stand, not the body behind the pose, and keeps level when they stumble.
  cameraFocus() {
    const c = this.players[0].center;
    const x = this.still > 0 ? this.standX : c.x, y = this.still > 0 ? 2.4 : Math.max(2.4, c.y);
    return [{ id: 0, center: { x, y }, headPos: { x, y: y + 2.4 } }];
  }

  eliminated(target) { target.hp = 1; }

  // Standing still: a posed stance (their victory pose while it's being struck), eased in and out.
  dress(view) {
    const me = view.players[0], x = this.standX;
    if (this.still > 0) {
      const pose = this.poseAt !== null ? me.looks.pose : this.act?.slot === 'gloves' ? 'flexPose' : null;
      const stand = this.poser({ pose }, this.time), side = me.facing < 0 ? -1 : 1, k = this.still ** 2 * (3 - 2 * this.still);
      const parts = {};
      for (const [name, part] of Object.entries(me.parts)) {
        const to = stand[name]?.body;
        if (!to) { parts[name] = part; continue; }
        const a = part.body.getPosition(), b = to.getPosition(), a0 = part.body.getAngle();
        const turn = side * to.getAngle() - a0;
        const c = { x: a.x + (x + side * b.x - a.x) * k, y: a.y + (b.y - 0.62 - a.y) * k };
        const ang = a0 + Math.atan2(Math.sin(turn), Math.cos(turn)) * k, cs = Math.cos(ang), sn = Math.sin(ang);
        parts[name] = { ...part, body: { getPosition: () => c, getAngle: () => ang, getWorldPoint: (l) => ({ x: c.x + cs * l.x - sn * l.y, y: c.y + sn * l.x + cs * l.y }) } };
      }
      me.parts = parts;
    }
  }
}
