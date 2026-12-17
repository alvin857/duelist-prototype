import { Vec2, World } from 'planck';
import { initAbilities } from '../game/abilities.js';
import { ARENAS } from '../game/arenas.js';
import { ArenaRuntime } from '../game/hazards.js';
import { DEFAULT_SETTINGS, GRAVITY_Y, POSITION_ITERATIONS, VELOCITY_ITERATIONS } from '../game/constants.js';
import { STATUS, Stickman } from '../game/stickman.js';
import { WEAPONS } from '../game/weapons/index.js';
import { PART_NAMES, TICK } from './protocol.js';

// Client-side prediction for your own fighter online. A private physics world holds just your
// stickman and the arena; your inputs drive it immediately (movement, jumps, aim, weapon swings
// and melee primaries), so it responds with no network delay. Everything that touches other
// players (damage, knockback, abilities, projectiles) stays on the server.
//
// Reconciliation: every input message carries the predictor step it was first applied on (sq);
// each snapshot says, per player, the last sq the server had applied and how many ticks ago
// (ak = [sq, n]). The server state then matches our recorded state after step sq + n. The torso
// position / velocity error between the two is blended in (and the history shifted along with
// it, so it is not corrected twice); large errors (teleports, respawns, big launches) snap the
// whole pose to the server's.

// Statuses the server owns (abilities, crowd control); the local sim mirrors them from the
// snapshot. swing / strike / bash come from the primary attacks, which we predict ourselves.
const LOCAL = new Set(['swing', 'strike', 'bash']);
const SNAP_DIST = 2.5; // snap instead of blending beyond this torso error (world units)
const BLEND = 0.25; // fraction of the position / velocity error corrected per snapshot
const HISTORY = 256;

export class Predictor {
  // start: the 'start' message; info: your player's entry; snap: the first snapshot entry for you.
  constructor({ arena, controlMode, settings, info, readyTime = 1.6 }) {
    this.arcade = controlMode !== 'classic';
    this.mode = this.arcade ? 'arcade' : 'classic';
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    this.arenaDef = ARENAS[arena] ?? ARENAS.dojo;
    this.world = new World({ gravity: new Vec2(0, this.settings.Gravity ? GRAVITY_Y * (this.arenaDef.gravity ?? 1) : 0) });
    // Same arena mechanics as the server (moving platforms, belts, ice, wind); crumbling is
    // mirrored from snapshots.
    this.runtime = new ArenaRuntime(this.world, this.arenaDef);
    this.rt = 0; // round time, kept in step with the server's
    const spawn = this.arenaDef.spawnPoints[info.id % this.arenaDef.spawnPoints.length];
    this.me = new Stickman(this.world, { id: info.id, x: spawn.x, groundY: spawn.y, color: info.color, weaponKey: info.weaponKey, isBot: false, facing: spawn.x <= 0 ? 1 : -1 });
    this.me.statusCap = { stun: 1.2, bind: 1.5, freeze: 1.2, trip: 1, slow: 3 };
    this.entities = [];
    // Just enough of the Engine for primaries to run against (no damage, effects or sounds).
    const noop = () => {};
    this.engine = {
      world: this.world, party: this.arcade, settings: this.settings, arena: this.arenaDef, players: [this.me], time: 0,
      entities: this.entities, addEntity: (e) => this.entities.push(e), foeOf: () => null, foesOf: () => [],
      damage: noop, spark: noop, sound: noop, addEffect: noop, blast: noop, slash: noop, flash: noop, hitStop: noop,
    };
    initAbilities(this.me, this.arcade);
    this.seq = 0;
    this.history = new Map(); // seq -> { x, y, vx, vy }
    this.readyTime = readyTime;
    this.synced = false;
    this.alive = true;
    this.lastMask = 0;
  }

  // One fixed step with your current input. Returns the step number (sq for messages).
  step(input) {
    const me = this.me;
    this.seq++;
    let inp = input;
    if (this.readyTime > 0) {
      this.readyTime -= TICK;
      inp = { ...input, x: 0, y: 0, jump: false, primary: false, special: false, ability: false };
    }
    // As on the server: the arena holds still until "GO!" (Engine.stepArena).
    const ready = this.readyTime > 0;
    if (!ready) this.rt += TICK;
    if (this.synced && this.alive) {
      if (ready) this.runtime.hold(TICK);
      else {
        this.runtime.step(this.rt - TICK, TICK, false);
        this.runtime.applyTo(me, this.rt - TICK, TICK);
      }
      const res = me.control(inp, this.settings, TICK, me.weapon.passive, this.mode);
      const p = this.arcade ? me.weapon.kit?.primary : null;
      me.ab.pcd = Math.max(0, me.ab.pcd - TICK);
      if (p?.melee && res.primary && me.ab.pcd <= 0 && !(p.needsWeapon && me.weaponIsHidden)) {
        const ctx = { engine: this.engine, user: me, foe: null, dir: Vec2.clone(me.aim), tip: me.weaponTip, color: me.color, grounded: res.grounded };
        try { p.fire(ctx); } catch { /* a primary that needs the full engine: the server shows it */ }
        me.ab.pcd = p.cooldown;
      }
      me.fx.length = 0;
      this.world.step(TICK, VELOCITY_ITERATIONS, POSITION_ITERATIONS);
      this.runtime.contain(me);
      // Pokes and other helper entities only exist for the moment of the attack locally.
      for (const e of this.entities.splice(0)) e.destroy?.();
    }
    const t = me.parts.torsoLower.body;
    const pos = t.getPosition(), vel = t.getLinearVelocity();
    this.history.set(this.seq, { x: pos.x, y: pos.y, vx: vel.x, vy: vel.y });
    this.history.delete(this.seq - HISTORY);
    return this.seq;
  }

  // Arena state from a snapshot: round time (we run ahead of the server by the steps not yet
  // acknowledged) and which crumbling platforms are down.
  syncArena(snap, sp) {
    if (snap.rt !== undefined && sp?.ak) this.rt = snap.rt + (this.seq - (sp.ak[0] + sp.ak[1])) * TICK;
    snap.pf?.forEach((st, j) => this.runtime.setState(j, st[2]));
  }

  // A snapshot entry for you arrived.
  reconcile(sp) {
    const me = this.me;
    this.alive = !!sp.al;
    if (!this.alive) return;
    this.mirror(sp);
    if (!this.synced) { this.snapTo(sp); this.synced = true; return; }
    if (!sp.ak || !sp.v) return;
    const h = this.history.get(sp.ak[0] + sp.ak[1]);
    if (!h) return;
    const i = PART_NAMES.indexOf('torsoLower') * 3;
    const ex = sp.b[i] - h.x, ey = sp.b[i + 1] - h.y;
    if (Math.hypot(ex, ey) > SNAP_DIST) { this.snapTo(sp); return; }
    const dx = ex * BLEND, dy = ey * BLEND;
    const dvx = (sp.v[0] - h.vx) * BLEND, dvy = (sp.v[1] - h.vy) * BLEND;
    me.teleportBy(new Vec2(dx, dy));
    me.addVelocity(new Vec2(dvx, dvy));
    for (const [k, e] of this.history) if (k > sp.ak[0] + sp.ak[1]) { e.x += dx; e.y += dy; e.vx += dvx; e.vy += dvy; }
  }

  // Server-owned state: weapon, crowd control and ability statuses, weapon size / visibility.
  mirror(sp) {
    const me = this.me;
    if (sp.wk && sp.wk !== me.weaponKey && WEAPONS[sp.wk]) {
      me.setWeapon(sp.wk);
      initAbilities(me, this.arcade);
    }
    STATUS.forEach((s, i) => {
      if (LOCAL.has(s)) return;
      const on = (sp.st & (1 << i)) !== 0;
      if (on) me.status[s] = Math.max(me.status[s], 0.1);
      else if (me.status[s] > 0 && (this.lastMask & (1 << i))) me.clearStatus(s);
    });
    this.lastMask = sp.st;
    const ws = sp.ws ?? [1, 1];
    if (Math.abs(ws[0] - me.weaponScale.l) > 0.01 || Math.abs(ws[1] - me.weaponScale.w) > 0.01) me.setWeaponScale(ws[0], ws[1]);
    if (!!sp.hd !== me.weaponIsHidden) me.setWeaponHidden(!!sp.hd);
  }

  // Copy the server's whole pose (bodies, hand tip, weapons when they line up).
  snapTo(sp) {
    const me = this.me;
    const v = sp.v ? new Vec2(sp.v[0], sp.v[1]) : new Vec2(0, 0);
    const put = (b, arr, i) => { b.setTransform(new Vec2(arr[i], arr[i + 1]), arr[i + 2]); b.setLinearVelocity(v); b.setAngularVelocity(0); b.setAwake(true); };
    PART_NAMES.forEach((n, k) => put(me.parts[n].body, sp.b, k * 3));
    put(me.bout, sp.b, PART_NAMES.length * 3);
    if (sp.w.length === me.weaponBodies.length) sp.w.forEach((w, k) => put(me.weaponBodies[k].body, w, 0));
    else me.weaponBodies.forEach((wb) => put(wb.body, sp.b, PART_NAMES.indexOf('handL') * 3));
    const i = PART_NAMES.indexOf('torsoLower') * 3;
    // Re-base the history on the server so the next comparisons start from zero error.
    const last = this.history.get(this.seq);
    if (last) { last.x = sp.b[i]; last.y = sp.b[i + 1]; last.vx = v.x; last.vy = v.y; }
    for (const [k] of this.history) if (k !== this.seq) this.history.delete(k);
  }

  // Paint the predicted pose onto your PlayerView (what render.js draws).
  applyTo(view) {
    if (!this.synced || !this.alive) return;
    const me = this.me;
    const set = (bv, b) => { const p = b.getPosition(); bv.x = p.x; bv.y = p.y; bv.a = b.getAngle(); };
    for (const n of PART_NAMES) set(view.parts[n].body, me.parts[n].body);
    set(view.bout, me.bout);
    if (view.weaponBodies.length === me.weaponBodies.length) me.weaponBodies.forEach((wb, k) => set(view.weaponBodies[k].body, wb.body));
    view.aim = { x: me.aim.x, y: me.aim.y };
  }
}
