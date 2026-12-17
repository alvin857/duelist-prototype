import { Box, Vec2, World } from 'planck';
import { abilityRatio, initAbilities, readyAbility, updateAbilities } from './abilities.js';
import { ArcadeBot, BotAi } from './ai.js';
import { ARENAS, ARENA_KEYS } from './arenas.js';
import {
  DEFAULT_SETTINGS, FIXED_DT, GRAVITY_Y, KNOCKBACK_SCALE, MIN_HIT_SPEED, PARTY,
  POSITION_ITERATIONS, RECOLLISION_STEPS, VELOCITY_ITERATIONS,
} from './constants.js';
import { energyShield } from './fx.js';
import { updateCamera } from './camera.js';
import { ArenaRuntime, LavaRock, SUDDEN, bridgeAt, hazardAt } from './hazards.js';
import { CREDIT_WINDOW, GUN_LADDER, RESPAWN_TIME } from './modes.js';

const ASSIST_WINDOW = 10; // s: hurting a fighter this recently counts as an assist on their K.O. (v35)
import { Stickman } from './stickman.js';
import { WEAPONS, WEAPON_KEYS } from './weapons/index.js';
import { COSMETIC } from './cosmetics/catalog.js';

const randomOf = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Blue / red mirror CollisionWeapon.BlueContact / RedContact; green and yellow extend it to 4 players.
export const COLORS = ['#2fb4ff', '#ff3d5a', '#3ddc6a', '#ffc23c'];
export const TEAM_NAMES = ['Blue', 'Red', 'Green', 'Yellow'];
export const MAX_PLAYERS = 4;
// Teams (v31): two sides of up to two. Each side shares a hue; a teammate gets the second shade.
export const TEAM_COLORS = [['#2fb4ff', '#7a6bff'], ['#ff3d5a', '#ff9a3d']];
export const SIDE_NAMES = ['Blue team', 'Red team'];
// Fighter colours for a roster: by slot, or with teams by side (first / second member).
export function rosterColors(roster, teams = false) {
  if (!teams) return roster.map((_, i) => COLORS[i]);
  const seen = [0, 0];
  return roster.map((r) => { const t = r.team === 1 ? 1 : 0; return TEAM_COLORS[t][Math.min(1, seen[t]++)]; });
}
// How long an emote bubble shows (s), and the wait before the next one.
export const EMOTE_TIME = 2.2;
const EMOTE_GAP = 2.6;

// Local modes as rosters: 'bot' (you vs CPU, plus optional extra CPUs), 'pvp' (two players on one
// keyboard), 'cpu' (CPU vs CPU).
// pool: the weapons a human player may be dealt at random (the ones they own; default all).
// looks: cosmetics worn by the human players ([player 1's, player 2's]; v19).
export function rosterFor({ mode = 'bot', weapons = [], botLevel = 2, randomWeapons = [], extraBots = [], pool, looks = [] }) {
  const human = (i, name) => ({ name, weapon: weapons[i], random: !!randomWeapons[i], pool, looks: looks[i] });
  const bot = (i, name) => ({ name, weapon: weapons[i], random: !!randomWeapons[i], bot: true, level: botLevel });
  const base = mode === 'pvp' ? [human(0, 'P1'), human(1, 'P2')]
    : mode === 'cpu' ? [bot(0, 'CPU 1'), bot(1, 'CPU 2')]
      : [human(0, 'You'), bot(1, 'CPU')];
  return [...base, ...extraBots.map((b, i) => ({ name: `CPU ${i + 2}`, bot: true, level: botLevel, ...b }))].slice(0, MAX_PLAYERS);
}

export class Engine {
  // roster: [{ name, weapon, random, pool, bot, level, looks }]; controlMode 'arcade' (party rules) | 'classic'.
  // gameMode: 'classic' | 'gunGame' (modes.js). endHold: when a match is won, stay on the final
  // K.O. instead of starting the next match (online rematch vote).
  // teams (v31, classic rules only): roster entries carry team 0 / 1; teammates can't hurt each
  // other, a round ends when one side is left and every member of that side scores.
  constructor({
    settings, roster, mode, botLevel, weapons, randomWeapons, extraBots, pool, looks, arena, randomArena = false,
    controlMode = 'arcade', gameMode = 'classic', endHold = false, onEvent, record = false, teams = false,
  }) {
    this.roster = (roster ?? rosterFor({ mode, weapons, botLevel, randomWeapons, extraBots, pool, looks }))
      .map((r, i) => ({ ...r, name: r.name || TEAM_NAMES[i] }));
    this.arena = ARENAS[arena] ?? ARENAS.dojo;
    this.randomArena = randomArena;
    this.controlMode = controlMode;
    this.party = controlMode === 'arcade';
    this.gameMode = gameMode === 'gunGame' ? 'gunGame' : 'classic';
    this.gun = this.gameMode === 'gunGame';
    this.teams = !!teams && !this.gun && this.roster.some((r) => r.team === 0) && this.roster.some((r) => r.team === 1);
    if (this.teams) for (const r of this.roster) r.team = r.team === 1 ? 1 : 0;
    this.colors = rosterColors(this.roster, this.teams);
    this.endHold = endHold;
    this.finished = false;
    this.gunWinner = null;
    this.time = 0;
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    this.onEvent = onEvent ?? (() => {});
    this.record = record; // server: keep a log of visual effects to replicate on clients
    this.fxLog = [];
    this.sounds = []; // sound events for the client to play (drained each frame)
    this.score = this.roster.map(() => 0);
    // Coin stats for the whole match: seconds alive while a round is live, and K.O.s credited.
    // feats: what each fighter did that a quest could ask for (feat).
    this.stats = { survived: this.roster.map(() => 0), kills: this.roster.map(() => 0), feats: this.roster.map(() => ({})) };
    this.particles = [];
    this.effects = [];
    this.shake = 0;
    this.stepCount = 0;
    this.stopSteps = 0;
    this.nextId = 1;
    this.camera = { x: 0, y: 4, zoom: 38 };
    this.newRound();
  }

  newRound() {
    if (this.randomArena && this.players) this.arena = ARENAS[randomOf(ARENA_KEYS)];
    if (this.gun) this.roster.forEach((r, i) => { r.weapon = GUN_LADDER[Math.min(this.score[i], GUN_LADDER.length - 1)]; r.random = false; });
    for (const r of this.roster) {
      if (r.random || !WEAPONS[r.weapon]) r.weapon = randomOf(r.pool?.filter((k) => WEAPONS[k]).length ? r.pool.filter((k) => WEAPONS[k]) : WEAPON_KEYS);
    }
    this.world = new World({ gravity: new Vec2(0, this.settings.Gravity ? GRAVITY_Y * (this.arena.gravity ?? 1) : 0) });
    this.entities = [];
    this.runtime = new ArenaRuntime(this.world, this.arena);
    this.camera.span = undefined; // new round: the camera snaps to the new spawns
    this.roundTime = 0;
    this.hazardY = this.arena.deathY;
    this.rockT = 2;
    // Spawn spots are dealt out at random every round (1v1: the two main spots, sides swapped
    // at random), so nobody keeps the best spot for a whole match.
    const n = this.roster.length;
    const pool = this.arena.spawnPoints.slice(0, n <= 2 ? 2 : this.arena.spawnPoints.length);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    // Teams: each side starts together, left or right (sides swap at random each round).
    const spot = this.teams ? this.teamSpots(pool) : (id) => pool[id % pool.length];
    this.players = this.roster.map((r, id) => {
      const s = spot(id);
      return new Stickman(this.world, {
        id, name: r.name, x: s.x, groundY: s.y, color: this.colors[id], weaponKey: r.weapon, isBot: !!r.bot,
        facing: s.x <= 0 ? 1 : -1, looks: r.looks,
      });
    });
    for (const p of this.players) {
      initAbilities(p, this.party);
      p.charge = 0;
      // Party rules: no crowd control lasts long enough to be miserable.
      if (this.party) p.statusCap = { stun: 1.2, bind: 1.5, freeze: 1.2, trip: 1, slow: 3 };
    }
    this.bots = this.players.map((p, i) => (this.roster[i].bot ? this.makeBot(p, this.roster[i].level, this.roster[i].policy) : null));
    this.minions = []; // clones fighting for a player (Staff), outside the round / score logic
    this.hitCooldowns = new Map();
    this.pendingHits = [];
    this.deferred = []; // ability hooks raised inside contact callbacks (world is locked there)
    this.roundOver = 0;
    this.respawns = []; // Gun Game: { id, at }
    this.stopSteps = 0;
    this.readyTime = 1.6; // GameBegin.ready / go: players hold still until "GO!"
    this.world.on('begin-contact', (c) => this.onContact(c, true));
    this.world.on('pre-solve', (c) => this.onContact(c, false));
    this.world.on('end-contact', (c) => this.onContactEnd(c));
    this.onEvent({ type: 'round', score: [...this.score], arena: this.arena.key, arenaName: this.arena.name, players: this.playerInfo(), gameMode: this.gameMode, goal: this.goal, teams: this.teams });
  }

  // Teams: spawn spots by side. Returns id → spot.
  teamSpots(pool) {
    const all = [...this.arena.spawnPoints].sort((a, b) => a.x - b.x);
    const flip = Math.random() < 0.5;
    const half = Math.ceil(all.length / 2);
    const sides = [all.slice(0, half), all.slice(half).reverse()];
    if (flip) sides.reverse();
    const used = [0, 0];
    return (id) => { const t = this.roster[id].team; const list = sides[t].length ? sides[t] : pool; return list[used[t]++ % list.length]; };
  }

  teamOf(p) { return this.teams ? this.roster[(p.owner ?? p).id]?.team ?? null : null; }

  // policy: arcade bot policy override (bot training); default: the weapon's trained policy.
  makeBot(p, level, policy) {
    return this.controlMode === 'classic' ? new BotAi(p, level) : new ArcadeBot(p, level, policy);
  }

  // Hand a slot to a bot (or back to a human), e.g. when an online player disconnects.
  setBot(i, on, level = 2) {
    this.roster[i].bot = on;
    this.roster[i].level = level;
    const p = this.players[i];
    p.isBot = on;
    this.bots[i] = on ? this.makeBot(p, level) : null;
  }

  // Score needed to win the match: rounds (classic) or the ladder length (Gun Game).
  get goal() { return this.gun ? GUN_LADDER.length : this.settings.winScore; }

  playerInfo() {
    return this.players.map((p, i) => ({
      id: i, name: p.name, color: p.color, weapon: p.weapon.name, weaponKey: p.weaponKey, bot: !!this.roster[i].bot, looks: p.looks,
      ...(this.teams ? { team: this.roster[i].team } : {}),
    }));
  }

  addEntity(e) {
    e.nid = this.nextId++;
    this.entities.push(e);
  }

  // Everyone fighting: the players plus their clones.
  get fighters() { return this.minions.length ? [...this.players, ...this.minions] : this.players; }

  // Same side: a fighter and its clones (v31: and teammates).
  allied(a, b) {
    if (a === b || (a.owner ?? a) === (b.owner ?? b)) return true;
    return this.teams && this.teamOf(a) === this.teamOf(b);
  }

  // Nearest living opponent (to `from`, default the user). Falls back to any opponent.
  foeOf(user, from = user.center) {
    let best = null, bestD = Infinity;
    for (const p of this.fighters) {
      if (this.allied(p, user) || !p.alive) continue;
      const d = Vec2.distance(p.center, from);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best ?? this.players.find((p) => !this.allied(p, user));
  }

  foesOf(user) { return this.fighters.filter((p) => !this.allied(p, user) && p.alive); }

  // Staff Clone: a bot-driven copy of the user with the same weapon, fighting on their side for
  // `life` seconds and dealing `damage` × their damage. Not a player: no score, HUD or K.O.s.
  spawnClone(user, { life = 12, level = 2, damage = 0.25, hp = 0.5 } = {}) {
    const c = user.center;
    const footY = Math.min(user.endPoint('shinL').y, user.endPoint('shinR').y);
    const x = c.x - user.facing * 1.4;
    const clone = new Stickman(this.world, { id: user.id, name: user.name, x, groundY: footY, color: user.color, weaponKey: user.weaponKey, isBot: true, facing: user.facing, looks: user.looks });
    clone.isClone = true;
    clone.owner = user;
    clone.dealtScale = damage;
    clone.hp = hp;
    clone.life = life;
    clone.nid = this.nextId++;
    initAbilities(clone, this.party);
    if (this.party) clone.statusCap = user.statusCap;
    clone.bot = new ArcadeBot(clone, level);
    this.minions.push(clone);
    user.statusData.clone = clone;
    this.spark(clone.center, '#ffd23c', 24, { speed: 7, shape: 'star', life: 0.6 });
    this.addEffect({ kind: 'ring', x: clone.center.x, y: clone.center.y, r: 2.4, color: '#ffd23c', life: 0.4, max: 0.4 });
    return clone;
  }

  // A clone's time is up (or it was beaten / fell): it vanishes in a puff.
  removeClone(m) {
    if (m.gone) return;
    m.gone = true;
    m.alive = false;
    const c = m.center;
    this.spark(c, '#ffd23c', 20, { speed: 6, shape: 'star', life: 0.5 });
    this.spark(c, '#ffffff', 12, { speed: 4, shape: 'smoke', life: 0.6 });
  }

  // Clones think and act like a player each step (after the players).
  stepMinions() {
    for (const m of this.minions) {
      if (!m.alive) continue;
      const input = { x: 0, y: 0, jump: false, down: false, ability: false, primary: false, special: false, ...m.bot.update(this) };
      const res = m.control(input, this.settings, FIXED_DT, m.weapon.passive, this.controlMode);
      if (!m.alive) continue;
      const ctx = { engine: this, user: m, foe: this.foeOf(m), dir: Vec2.clone(m.aim), tip: m.weaponTip, color: m.color, grounded: res.grounded };
      m.readyColor = readyAbility(m, ctx)?.color ?? null;
      updateAbilities(m, FIXED_DT, res, ctx, () => {});
      m.life -= FIXED_DT;
      if (m.life <= 0 || !m.owner.alive || m.center.y < this.hazardY) this.removeClone(m);
    }
  }

  // Bodies of clones that are gone are destroyed between steps (never inside a physics step).
  sweepMinions() {
    if (!this.minions.some((m) => m.gone)) return;
    for (const m of this.minions) if (m.gone) { m.shield?.expire(); m.destroy(); }
    this.minions = this.minions.filter((m) => !m.gone);
  }

  // ---- Contacts ------------------------------------------------------------------------------
  onContact(contact, begin) {
    const fa = contact.getFixtureA();
    const fb = contact.getFixtureB();
    const a = fa.getUserData();
    const b = fb.getUserData();
    if (!a || !b) return;
    // v35.2: shots pass through weapons, so solid ones (bombs, balls) don't bounce off them either.
    if (!begin && ((a.kind === 'proj' && b.kind === 'weapon') || (a.kind === 'weapon' && b.kind === 'proj'))) contact.setEnabled(false);
    const point = () => contact.getWorldManifold(null)?.points?.[0];
    if (begin) {
      if (a.kind === 'proj') a.proj.contactBegin(b, fb, point());
      if (b.kind === 'proj') b.proj.contactBegin(a, fa, point());
    }
    for (const [w, v, fw, fv] of [[a, b, fa, fb], [b, a, fb, fa]]) {
      if (w.kind !== 'weapon' || w.owner === v.owner || w.owner.weaponIsHidden || w.owner.weaponPhased) continue;
      // A ghost weapon (Gyra-Smash, Rocket Impulse) sweeps through weapons without clashing.
      if (v.kind === 'weapon' && (w.owner.weaponGhost || v.owner?.weaponGhost)) continue;
      // Rocket Impulse: the first clash turns the blade ghost for a moment instead of stopping it.
      if (v.kind === 'weapon' && w.owner.statusData.slipWeapons > 0) {
        const u = w.owner, d = u.statusData.slipWeapons;
        u.statusData.slipWeapons = 0;
        this.deferred.push(() => { u.setWeaponGhost(true); this.timer(d, () => u.setWeaponGhost(false)); });
        continue;
      }
      if (v.owner && (w.owner.isClone || this.teams) && this.allied(w.owner, v.owner)) continue; // no friendly fire
      this.meleeContact(w, v, fw, fv, point);
    }
  }

  onContactEnd(contact) {
    const a = contact.getFixtureA().getUserData();
    const b = contact.getFixtureB().getUserData();
    if (a?.kind === 'proj') a.proj.contactEnd(b);
    if (b?.kind === 'proj') b.proj.contactEnd(a);
  }

  meleeContact(w, v, fw, fv, pointFn) {
    const user = w.owner;
    const cdKey = (x) => `${user.id}:${fw.getBody().getUserData()?.part}:${x}`;
    const ready = (key, steps = RECOLLISION_STEPS) => {
      if ((this.hitCooldowns.get(key) ?? -1) > this.stepCount) return false;
      this.hitCooldowns.set(key, this.stepCount + steps);
      return true;
    };
    if (v.kind === 'part' || v.kind === 'weapon') {
      const target = v.owner;
      if (!target || (v.kind === 'weapon' && target.weaponIsHidden)) return;
      // Ability hooks: Lollipop grab / parry, Rapier parry stance.
      if (user.has('sticky')) {
        const hook = user.statusData.sticky;
        this.deferred.push(() => (v.kind === 'part' ? hook?.onGrab?.(target) : hook?.onParry?.()));
      }
      if (v.kind === 'weapon' && target.has('parry')) {
        const hook = target.statusData.parry;
        const at = Vec2.clone(pointFn() ?? fv.getBody().getPosition());
        this.deferred.push(() => hook?.onParry?.(at));
        return;
      }
      if (!w.hit) return;
      if (user.attack && v.kind === 'part') return; // a left-click attack: stepAttacks deals it
      const key = cdKey(`${target.id}:${v.kind}`);
      if ((this.hitCooldowns.get(key) ?? -1) > this.stepCount) return;
      const point = pointFn() ?? fv.getBody().getPosition();
      const wv = fw.getBody().getLinearVelocityFromWorldPoint(point);
      const rel = Vec2.sub(wv, fv.getBody().getLinearVelocityFromWorldPoint(point));
      // The weapon itself must be swinging: walking into a resting blade does not count.
      const boosted = user.has('dash') || user.has('spin') || user.has('car') || user.has('swing') || user.has('strike');
      const grind = this.party && user.weapon.kit?.grind; // Circular Saw: the blade spins on its own
      const minSpeed = boosted ? MIN_HIT_SPEED * 0.5 : MIN_HIT_SPEED;
      if (!grind && (rel.length() < minSpeed || wv.length() < minSpeed)) return;
      this.hitCooldowns.set(key, this.stepCount + (grind ? 8 : RECOLLISION_STEPS));
      this.pendingHits.push({ w, v, wBody: fw.getBody(), vBody: fv.getBody(), point: Vec2.clone(point), rel });
    } else if (v.barrier && v.barrier.owner !== user) {
      if (user.attack && v.barrier.style === 'energyshield') return; // (stepAttacks)
      if (ready(cdKey(`b${v.barrier.age}`), 20)) v.barrier.hurt(1);
    } else if (v.kind === 'summon' && v.summon.owner !== user) {
      if (ready(cdKey(`s${v.summon.age}`), 20)) v.summon.hurt(1);
    }
  }

  // Left-click melee (v37): sweep the weapon from where it was last step to where it is now, and hit
  // each enemy it crosses, once per attack. The damage is fixed and the push goes the way you aimed,
  // so the same swing always does the same thing.
  stepAttacks() {
    for (const user of this.fighters) {
      const a = user.attack;
      if (!a || !user.alive) continue;
      const live = user.attackLive;
      for (const wb of user.weaponBodies) {
        if (user.chainBody ? !wb.loose : !a.hands.includes(wb.hand)) continue; // (a flail hits with its head)
        const now = bladeLine(user, wb, a.reach);
        const was = a.last.get(wb) ?? now;
        a.last.set(wb, now);
        if (live && now.hit) for (const t of this.foesOf(user)) this.sweep(user, a, wb, was, now, t);
      }
    }
  }

  sweep(user, a, wb, was, now, t) {
    const key = `${wb.hand ?? 'head'}:${t.id}:${t.nid ?? ''}`;
    const grind = user.weapon.kit?.grind; // Circular Saw: bites again while it's in there
    if (a.hits.has(key) && !(grind && this.stepCount - a.hits.get(key) >= 5)) return;
    if (t.center && Vec2.distance(t.center, now.b) > 12) return;
    let best = null;
    for (let i = 0; i <= 4 && !best; i++) {
      const k = i / 4;
      const p = Vec2.add(Vec2.mul(was.a, 1 - k), Vec2.mul(now.a, k)), q = Vec2.add(Vec2.mul(was.b, 1 - k), Vec2.mul(now.b, k));
      for (const [name, part] of Object.entries(t.parts)) {
        const c = part.body.getPosition();
        const at = closestOn(p, q, c);
        const d = Vec2.distance(at, c) - now.w - (part.def.radius ?? part.def.len * 0.35);
        if (d < 0 && (!best || d < best.d)) best = { d, at, name, part };
      }
    }
    if (!best || user.rayGround(user.center, Vec2.distance(user.center, t.center), unitOf(Vec2.sub(t.center, user.center)))) return; // (a wall between)
    a.hits.set(key, this.stepCount);
    if (t.shield?.alive) { t.shield.hurt(1); return; } // the energy shield takes it
    if (user.has('sticky')) { user.statusData.sticky?.onGrab?.(t); return; }
    if (t.has('parry') && !t.weaponIsHidden) { t.statusData.parry?.onParry?.(Vec2.clone(best.at)); return; }
    const zone = best.part.def.zone;
    const mul = user.weapon.kit?.meleeMul ?? 1;
    const damage = a.damage ? a.damage * (user.weapon.kit?.projMul ?? 1) : now.hit.damage * PARTY.swingMul * mul;
    const push = a.push ? a.push * PARTY.launchShot : (now.hit.push[zone] ?? now.hit.push.member) * PARTY.swingMul;
    this.damage(t, damage, { attacker: user, point: Vec2.clone(best.at), dir: a.dir, push, body: best.part.body, zone, src: a.damage ? 'jab' : undefined });
    if (user.has('bash') && t.alive) t.addStatus('stun', 0.6);
  }

  resolveHits() {
    for (const h of this.pendingHits) {
      const { hit } = h.w;
      const dir = Vec2.clone(h.rel);
      const speed = dir.length();
      dir.normalize();
      if (h.v.kind === 'weapon') {
        // Weapon clash: chocpowerWeapon pushes both weapons apart, no damage.
        const imp = Vec2.mul(dir, hit.push.weapon * KNOCKBACK_SCALE * 3);
        h.vBody.applyLinearImpulse(imp, h.point, true);
        h.wBody.applyLinearImpulse(Vec2.neg(imp), h.point, true);
        this.spark(h.point, '#ffe680', 10, { speed: 9, shape: 'streak' });
        this.sound('clash', h.point);
        const blocker = h.v.owner, swinger = h.w.owner;
        const kit = this.party ? blocker.weapon.kit : null;
        if (kit?.deflectMelee && swinger.alive && (blocker.deflectReadyAt ?? 0) <= this.time) {
          // Laser Sword: the blocked swing's damage goes back to whoever swung it.
          blocker.deflectReadyAt = this.time + kit.deflectMelee;
          const k = clamp(speed / PARTY.meleeRefSpeed, PARTY.meleeMinMul, PARTY.meleeMaxMul);
          const amount = hit.damage * k * (swinger.weapon.kit?.meleeMul ?? 1) * (swinger.weapon.kit?.power ?? 1);
          this.damage(swinger, amount, { attacker: blocker, point: h.point, dir: Vec2.neg(dir), push: 40, exact: true, label: 'DEFLECTED!' });
        }
        kit?.onBlock?.(blocker, this, h.point); // (Lollipop's passive)
        continue;
      }
      // Party rules: faster swings hit harder.
      const attacker = h.w.owner;
      const target = h.v.owner;
      const grind = attacker.weapon.kit?.grind;
      // v37: a weapon only hurts when it's being used; brushing past someone with it does nothing.
      const a = attacker;
      const meant = grind || ['dash', 'spin', 'car', 'swing', 'strike', 'sticky', 'pogo', 'bash', 'slam'].some((s) => a.has(s)) || a.act || a.weaponScale.l > 1 || a.chainBody === h.wBody;
      if (this.party && !meant) continue;
      const k = !this.party ? 1 : clamp(speed / PARTY.meleeRefSpeed, grind ? 1 : PARTY.meleeMinMul, PARTY.meleeMaxMul);
      const push = (hit.push[h.v.zone] ?? hit.push.member) * k;
      const mul = this.party ? attacker.weapon.kit?.meleeMul ?? 1 : 1;
      this.damage(target, hit.damage * k * mul, { attacker, point: h.point, dir, push, body: h.vBody, zone: h.v.zone });
      if (attacker.has('bash') && target.alive) target.addStatus('stun', 0.6);
    }
    this.pendingHits.length = 0;
  }

  // Central damage: invulnerability, size/dash multipliers, settings, knockback, stun, effects.
  // src: what hit (projectile style, 'blast'...), for the hit sound; melee hits pass `zone`.
  // exact: amount is final (no per-weapon power or attacker boosts; the match damage setting and
  // the target's size still apply). label: text shown instead of the damage number.
  // v36 weapon hooks (the Olympus passives), on the weapon definition:
  //   damageMul(owner, engine, info) → a multiplier, asked of every player's weapon for every hit
  //                                    (the owner's own buffs, auras on allies, marks on enemies)
  //   onHurt(owner, engine, info)    after the owner took damage      onDealt(owner, engine, info) after the owner dealt it
  // info = { target, attacker, melee, proj, src, point, dealt }. Hits with src 'reflect' / 'burn' /
  // 'ambush' don't call onHurt / onDealt again (no ping-pong between two reflectors).
  damage(target, amount, { attacker, point, dir, push = 0, body, zone, src, exact, label, proj } = {}) {
    if (!target?.alive) return;
    if (this.teams && attacker && attacker !== target && this.allied(attacker, target)) return; // v31: no friendly fire
    const p = point ?? target.center;
    if (target.has('invuln')) { this.spark(p, '#ffffff', 4); return; }
    if (this.botsHeld && !this.bots[target.id]) return; // the tutorial's lessons: players can't get hurt
    if (zone && this.parried(target, attacker, p)) return; // melee hits only
    const d = dir ? Vec2.clone(dir) : Vec2.sub(target.center, attacker?.center ?? p);
    if (d.length() > 1e-6) d.normalize();
    if (push) {
      const b = body ?? target.parts.torsoLower.body;
      b.applyLinearImpulse(Vec2.mul(Vec2.add(d, new Vec2(0, 0.35)), push * KNOCKBACK_SCALE), b.getWorldCenter(), true);
      if (this.party) {
        // Smash-style launch: the whole fighter flies, further the lower their health, and is in
        // hitstun (can't steer) for longer the harder it was sent.
        const growth = 1 + (1 - target.hp) * PARTY.knockbackGrowth;
        const launch = Vec2.add(d, new Vec2(0, 0.45));
        launch.normalize();
        // Like Smash, projectiles launch less than melee hits (or zoning would keep melee out).
        const kind = zone ? 1 : src === 'blast' || src === 'boom' ? PARTY.launchBlast : src ? PARTY.launchShot : 1;
        const kb = target.weapon.kit?.kbTaken; // a number, or (v36) a function of the fighter
        const speed = Math.min(PARTY.launchMax, push * PARTY.launch * growth * kind * ((typeof kb === 'function' ? kb(target) : kb) ?? 1));
        target.addVelocity(Vec2.mul(launch, speed));
        // Shots cause half the hitstun, so someone closing in on a ranged fighter can keep coming.
        if (speed > PARTY.hitstunMin) target.addStatus('launched', Math.min(PARTY.hitstunMax, speed * PARTY.hitstunPerSpeed) * (zone ? 1 : 0.5));
      }
    }
    if (attacker && attacker !== target) target.lastHit = { by: attacker, t: this.time };
    if (amount > 0) {
      const power = this.party && !exact ? attacker?.weapon.kit?.power ?? 1 : 1; // per-weapon balance
      const mul = this.settings.DamageMultiplier * target.damageTakenMul * (exact ? 1 : attacker?.damageDealtMul ?? 1) * power;
      const info = { target, attacker, melee: !!zone, proj: !!proj, src, point: p, dealt: 0 };
      let mods = 1;
      for (const f of this.players) if (f.weapon.damageMul) mods *= f.weapon.damageMul(f, this, info) ?? 1;
      let dealt = amount * mul * mods;
      // v35: who hurt this fighter, and when (assists for Life Absorb)
      if (attacker && attacker !== target) (target.hurtBy ??= new Map()).set(attacker.owner ?? attacker, this.time);
      // v35: a temporary blood shield (Crimson Staff's Bloodpact) soaks damage first
      if (target.shieldHp > 0 && this.time < target.shieldUntil && !this.settings.InstantKO) {
        const soak = Math.min(target.shieldHp, dealt);
        target.shieldHp -= soak;
        dealt -= soak;
        this.addEffect({ kind: 'num', x: p.x, y: p.y + 0.9, text: String(Math.max(1, Math.round(soak * 100))), fill: '#ff8fa0', life: 0.7, max: 0.7 });
        this.spark(p, '#ff4f6a', 6, { speed: 4, shape: 'dot', life: 0.4 });
        if (target.shieldHp <= 1e-4) this.breakShield(target);
        if (dealt <= 1e-6) return;
      }
      target.hp = this.settings.InstantKO ? 0 : Math.max(0, target.hp - dealt);
      if (src !== 'reflect' && src !== 'burn' && src !== 'ambush') {
        info.dealt = dealt;
        if (!target.isClone) this.deferred.push(() => target.weapon.onHurt?.(target, this, info));
        if (attacker && attacker !== target && !attacker.isClone) this.deferred.push(() => attacker.weapon.onDealt?.(attacker, this, info));
      }
      if (zone) target.addStatus('stun', zone === 'head' ? 0.36 : 0.12); // S_PlayerStun
      this.spark(p, target.color, 8 + Math.round(push / 10), { shape: 'streak' });
      this.spark(p, '#ffffff', 3 + Math.round(dealt * 40), { speed: 4, shape: 'star', life: 0.5 });
      this.shake = Math.min(0.6, this.shake + (push + amount * 400) / 400);
      // w: the weapon that landed it, when it was the weapon itself (its own hit voice)
      this.sound('hit', p, { v: dealt, kind: hitKind(attacker, zone, src), w: zone || src === 'weapon' ? attacker?.weaponKey : undefined });
      if (dealt >= 0.08) this.addEffect({ kind: 'ring', x: p.x, y: p.y, r: 1.2 + dealt * 8, color: '#ffffff', life: 0.3, max: 0.3 });
      if (this.party) {
        if (label) this.addEffect({ kind: 'num', x: p.x, y: p.y + 0.6, text: `${label} ${Math.max(1, Math.round(dealt * 100))}`, fill: '#8fe8ff', big: true, life: 0.9, max: 0.9 });
        else this.addEffect({ kind: 'num', x: p.x, y: p.y + 0.6, text: String(Math.max(1, Math.round(dealt * 100))), color: attacker?.color ?? '#ffffff', big: dealt >= PARTY.hitStopDamage, life: 0.8, max: 0.8 });
        if (dealt >= PARTY.hitStopDamage) {
          this.hitStop(3);
          // Smash-style impact: the camera punches in toward a big hit.
          this.addEffect({ kind: 'cam', x: p.x, y: p.y, k: Math.min(0.8, 0.3 + dealt * 2.5), life: 0.3, max: 0.3 });
        }
      }
      if (target.hp <= 0 && target.isClone) { this.removeClone(target); return; }
      if (target.hp <= 0) {
        target.kill();
        this.hitStop(6);
        this.knockout(target, p);
        this.eliminated(target, attacker);
      }
      this.onEvent({ type: 'hit', hp: this.players.map((q) => q.hp) });
    }
  }

  // v35: restore health (Blood Magic's bolt, Life Absorb), capped at full, with a green number.
  heal(target, amount) {
    if (!target?.alive || amount <= 0) return 0;
    const gained = Math.min(1 - target.hp, amount);
    if (gained <= 1e-4) return 0;
    target.hp += gained;
    const p = target.headPos;
    this.addEffect({ kind: 'num', x: p.x, y: p.y + 0.8, text: `+${Math.max(1, Math.round(gained * 100))}`, fill: '#7dff8a', life: 0.9, max: 0.9 });
    this.spark(target.center, '#ff4f6a', 8, { speed: 2.5, dir: 'up', life: 0.6, shape: 'dot', gravity: -0.6 });
    this.onEvent({ type: 'hit', hp: this.players.map((q) => q.hp) });
    return gained;
  }

  // v35: a temporary shield of `amount` HP for `seconds` (absorbed before health; a new one
  // replaces the old). The bubble drawn round them is a zone the caller passes in.
  giveShield(target, amount, seconds, bubble = null) {
    if (!target?.alive) return;
    this.breakShield(target);
    target.shieldHp = amount;
    target.shieldMax = amount;
    target.shieldUntil = this.time + seconds;
    target.shieldBubble = bubble;
  }

  breakShield(target) {
    target.shieldHp = 0;
    if (target.shieldBubble?.alive) { target.shieldBubble.life = 0; this.spark(target.center, '#ff4f6a', 12, { speed: 6, shape: 'streak', life: 0.4 }); }
    target.shieldBubble = null;
  }

  // Finish a fighter off outright (v23 executes: Rose's Vinely Execute, Cross's Judgement): no
  // damage maths, straight to the K.O. ragdoll, with a callout instead of a number. Returns
  // whether it happened (not on an invulnerable or already-K.O.'d fighter).
  execute(target, attacker, text, fill = '#ff3b4f') {
    if (!target?.alive || target.has('invuln')) return false;
    if (this.teams && attacker && attacker !== target && this.allied(attacker, target)) return false;
    const p = target.center;
    target.hp = 0;
    if (attacker && attacker !== target) target.lastHit = { by: attacker, t: this.time };
    this.addEffect({ kind: 'text', x: p.x, y: p.y + 3.8, text, color: fill, life: 1.2, max: 1.2 }); // above the K.O. callout
    this.spark(p, fill, 26, { speed: 9, shape: 'streak' });
    this.sound('hit', p, { v: 0.4, kind: 'heavy' });
    if (target.isClone) { this.removeClone(target); return true; }
    target.kill();
    target.addVelocity(new Vec2(0, 6)); // a little lift as they go limp
    this.hitStop(6);
    this.knockout(target, p);
    this.eliminated(target, attacker);
    this.onEvent({ type: 'hit', hp: this.players.map((q) => q.hp) });
    return true;
  }

  // Something a quest can ask for (game/quests.js): counted per fighter for the match. The game server
  // moves these to the player's account as they happen (takeFeats); a 1-player match reports them at its end.
  feat(user, ...kinds) {
    const id = (user.owner ?? user).id, f = (this.stats.feats[id] ??= {});
    for (const k of kinds) if (k) f[k] = (f[k] ?? 0) + 1;
  }
  takeFeats(id) {
    const f = this.stats.feats[id];
    if (!f || !Object.keys(f).length) return null;
    this.stats.feats[id] = {};
    return f;
  }

  // Run fn after `seconds` of match time (between steps).
  timer(seconds, fn) {
    const w = { alive: true, age: 0, life: seconds, update(dt) { this.life -= dt; if (this.life <= 0) { this.alive = false; fn(); } }, destroy() {}, draw() {}, layer: 'none' };
    this.addEntity(w);
  }

  // A short callout over a fighter's action ("REFLECTED!"), at most one every 0.4 s per fighter.
  label(user, p, text, fill = '#ffe23c') {
    if ((user.labelAt ?? -1) > this.time) return;
    user.labelAt = this.time + 0.4;
    this.addEffect({ kind: 'num', x: p.x, y: p.y + 0.6, text, fill, big: true, life: 0.8, max: 0.8 });
  }

  // Parry passive (kit.parry, Lance): a melee hit from an enemy in front of where the weapon points is
  // turned aside: no damage or knockback, "PARRY!" instead of a damage number, and the attacker
  // is bumped back. Then it needs `cooldown` seconds to be ready again.
  parried(target, attacker, p) {
    const pr = this.party && target.weapon.kit?.parry;
    if (!pr || !attacker || attacker === target || target.weaponIsHidden || target.has('stun')) return false;
    if ((target.parryReadyAt ?? 0) > this.time) return false;
    const to = Vec2.sub(attacker.center, target.center);
    if (to.length() < 1e-6) return false;
    to.normalize();
    if (Vec2.dot(to, target.aim) < pr.cone) return false;
    target.parryReadyAt = this.time + pr.cooldown;
    attacker.addVelocity(Vec2.mul(Vec2.add(to, new Vec2(0, 0.3)), 7));
    this.addEffect({ kind: 'num', x: p.x, y: p.y + 0.6, text: 'PARRY!', fill: '#ffe23c', big: true, life: 0.9, max: 0.9 });
    this.spark(p, '#ffe680', 14, { speed: 9, shape: 'streak' });
    this.addEffect({ kind: 'ring', x: p.x, y: p.y, r: 1.4, color: '#ffe23c', life: 0.25, max: 0.25 });
    this.sound('clash', p);
    return true;
  }

  // ---- Visual effects ------------------------------------------------------------------------
  // o: { speed, life, gravity, shape: 'spark' | 'streak' | 'dot' | 'star', dir: 'up' }
  spark(p, color, n, o) {
    if (this.record) this.fxLog.push({ kind: 'spark', x: p.x, y: p.y, color, n, o });
    spawnSparks(this.particles, p.x, p.y, color, n, o);
  }

  // Sound event at a world position (pan follows the camera). Online clients replay it.
  sound(name, p, extra) {
    const ev = { kind: 'sfx', name, x: p?.x ?? this.camera.x, ...extra };
    if (this.record) this.fxLog.push(ev); // server: clients play it
    else if (this.sounds.length < 64) this.sounds.push(ev);
  }

  knockout(target, p) {
    const c = target.center;
    this.spark(c, target.color, 40, { speed: 13, life: 1, shape: 'streak' });
    this.spark(c, '#ffffff', 20, { speed: 8, life: 0.8, shape: 'star' });
    this.addEffect({ kind: 'ring', x: c.x, y: c.y, r: 5, color: target.color, life: 0.5, max: 0.5 });
    this.addEffect({ kind: 'text', x: c.x, y: c.y + 2.5, text: 'K.O.!', color: target.color, life: 1.3, max: 1.3 });
    this.flash('#ffffff');
    this.shake = 0.6;
    this.addEffect({ kind: 'cam', x: c.x, y: c.y, k: 1, life: 0.55, max: 0.55 });
    this.sound('ko', p);
  }

  addEffect(fx) {
    if (this.record) this.fxLog.push(fx.kind === 'slash' ? { ...fx, a: { x: fx.a.x, y: fx.a.y }, b: { x: fx.b.x, y: fx.b.y } } : fx);
    this.effects.push(fx);
  }

  blast(p, r, color) {
    this.addEffect({ kind: 'blast', x: p.x, y: p.y, r, color, life: 0.35, max: 0.35 });
    this.addEffect({ kind: 'ring', x: p.x, y: p.y, r: r * 1.3, color: '#ffffff', life: 0.3, max: 0.3 });
    this.spark(p, color ?? '#ffb02e', Math.round(8 + r * 6), { speed: 6 + r * 3, life: 0.6, shape: 'streak' });
    this.spark(p, '#5a5560', Math.round(4 + r * 3), { speed: 2, life: 1, gravity: -0.3, shape: 'smoke' });
    this.shake = Math.min(0.6, this.shake + r * 0.06);
    this.sound('boom', p, { v: r });
  }

  slash(a, b, color) {
    this.addEffect({ kind: 'slash', a: Vec2.clone(a), b: Vec2.clone(b), color, life: 0.25, max: 0.25 });
  }

  flash(color) {
    this.addEffect({ kind: 'flash', color, life: 0.4, max: 0.4 });
  }

  // Party rules: freeze the simulation for a few steps on big hits so they land with weight.
  hitStop(steps) {
    if (this.party) this.stopSteps = Math.max(this.stopSteps, steps);
  }

  // ---- Step ----------------------------------------------------------------------------------
  // inputs[i]: { x, y, ax, ay, jump, down, primary, special, ability, autoAim } for human slots.
  step(inputs = []) {
    if (this.finished) { this.updateVisuals(); return; }
    this.stepCount++;
    this.time += FIXED_DT;
    const ins = this.players.map((p, i) => this.inputFor(p, i, inputs[i]));
    if (this.stopSteps > 0) {
      this.stopSteps--;
      this.players.forEach((p, i) => p.noteInput(ins[i]));
      this.updateVisuals();
      return;
    }
    if (this.readyTime > 0) {
      this.readyTime -= FIXED_DT;
      for (const i of ins) Object.assign(i, { x: 0, y: 0, jump: false, ability: false, primary: false, special: false });
      if (this.readyTime <= 0) this.onEvent({ type: 'go' });
    }

    for (const r of this.respawns.filter((x) => x.at <= this.time)) this.respawn(r.id);
    this.respawns = this.respawns.filter((x) => x.at > this.time);
    this.stepArena();

    this.players.forEach((p, i) => {
      if (ins[i].emote) this.emote(p);
      const res = p.control(ins[i], this.settings, FIXED_DT, p.weapon.passive, this.controlMode);
      if (!p.alive) return;
      const foe = this.foeOf(p);
      const ctx = { engine: this, user: p, foe, dir: Vec2.clone(p.aim), tip: p.weaponTip, color: p.color, grounded: res.grounded };
      p.readyColor = readyAbility(p, ctx)?.color ?? null;
      updateAbilities(p, FIXED_DT, res, ctx, (ability) => {
        const c = p.center;
        this.addEffect({ kind: 'ring', x: c.x, y: c.y, r: 3, color: ability.color ?? p.color, life: 0.45, max: 0.45 });
        this.spark(c, ability.color ?? p.color, 18, { speed: 7, shape: 'star', life: 0.6 });
        this.sound('special', c, { color: ability.color, w: p.weaponKey, id: ability.id });
        this.onEvent({
          type: 'ability', player: p.id, name: p.name, color: p.color, weapon: p.weapon.name, weaponKey: p.weaponKey, category: p.weapon.category, ability,
        });
      });
      p.charge = abilityRatio(p);
      p.artTint = this.party ? p.weapon.kit?.tint?.(p) ?? null : null;
      p.weapon.step?.(p, this, FIXED_DT, ins[i]); // weapon passives that act on the match (v23)
      this.motionFx(p, res.grounded);
    });
    if (this.readyTime <= 0) this.stepMinions();

    this.world.step(FIXED_DT, VELOCITY_ITERATIONS, POSITION_ITERATIONS);
    if (this.party) this.stepAttacks();
    this.resolveHits();
    for (const fn of this.deferred.splice(0)) fn();

    for (const e of this.entities) if (e.alive) e.update(FIXED_DT);
    for (const p of this.fighters) this.runtime.contain(p); // (after abilities have moved people)
    this.sweepMinions();
    if (this.entities.some((e) => !e.alive)) {
      for (const e of this.entities) if (!e.alive) e.destroy();
      this.entities = this.entities.filter((e) => e.alive);
    }

    for (const p of this.players) {
      if (p.alive && p.center.y < this.hazardY) {
        p.kill(); // Mortelle Zone (water / lava)
        const lava = this.arena.theme === 'volcano';
        const c = p.center;
        this.spark(c, lava ? '#ff8a1a' : '#9ff3ee', 30, { speed: 10, dir: 'up', gravity: 1.4, life: 0.9 });
        this.spark(c, lava ? '#ffe23c' : '#ffffff', 14, { speed: 6, dir: 'up', shape: 'dot', life: 1.1 });
        this.addEffect({ kind: 'ring', x: c.x, y: this.hazardY + 0.4, r: 3, color: lava ? '#ffb21a' : '#d9fffb', flat: true, life: 0.6, max: 0.6 });
        this.addEffect({ kind: 'text', x: c.x, y: Math.max(this.hazardY, c.y) + 3, text: 'RING OUT!', color: p.color, life: 1.2, max: 1.2 });
        this.sound('splash', c);
        this.sound('cheer', c);
        // Lava: K.O. blast from the screen edge nearest the fall, and a camera punch. A fall into
        // water (v27) is just the splash, no K.O. effect.
        if (lava) {
          this.addEffect({ kind: 'koblast', x: c.x, y: c.y, color: p.color, life: 0.8, max: 0.8 });
          this.addEffect({ kind: 'cam', x: c.x, y: Math.max(c.y, this.hazardY + 2), k: 0.8, life: 0.45, max: 0.45 });
          this.shake = 0.5;
        }
        this.eliminated(p, null, true);
        this.onEvent({ type: 'hit', hp: this.players.map((q) => q.hp) });
      }
    }

    this.updateVisuals();

    if (this.readyTime <= 0 && !this.roundOver) for (const p of this.players) if (p.alive) this.stats.survived[p.id] += FIXED_DT;
    const alive = this.players.filter((p) => p.alive);
    const sides = this.teams ? new Set(alive.map((p) => this.teamOf(p))).size : alive.length;
    if ((this.gun ? this.gunWinner !== null : sides < 2) && !this.roundOver && !this.endless) {
      this.roundOver = 75; // ~1.5 s slow ragdoll before reset (StickmanManag POLISH_TIME_*)
      const team = this.teams && alive.length ? this.teamOf(alive[0]) : null;
      if (this.teams) { if (team !== null) this.roster.forEach((r, i) => { if (r.team === team) this.score[i]++; }); }
      else if (alive.length === 1 && !this.gun) this.score[alive[0].id]++;
      const winner = this.gun ? this.gunWinner ?? -1 : this.score.findIndex((s) => s >= this.settings.winScore);
      const roundWinner = this.gun ? this.gunWinner ?? alive[0]?.id ?? null : alive[0]?.id ?? null;
      // flawless (v31): the round's winners took no damage at all
      const flawless = !this.gun && alive.length > 0 && alive.every((p) => p.hp >= 0.999) ? alive.map((p) => p.id) : [];
      for (const p of alive) if (flawless.includes(p.id)) this.feat(p, 'flawless');
      this.onEvent({
        type: 'ko', score: [...this.score], winner: roundWinner, matchWinner: winner >= 0 ? winner : null, flawless,
        ...(this.teams ? { team, matchTeam: winner >= 0 ? this.roster[winner].team : null } : {}),
      });
    }
    if (this.roundOver && --this.roundOver === 0) {
      const matchDone = this.gun ? this.gunWinner !== null : this.score.some((s) => s >= this.settings.winScore);
      if (matchDone && this.endHold) { this.finished = true; return; }
      if (matchDone) { this.score = this.score.map(() => 0); this.gunWinner = null; }
      this.newRound();
    }
  }

  // Arena mechanics for this step: platforms, wind / belts / ice, the low bridge, lava rocks and
  // (classic rounds) the sudden-death rise.
  stepArena() {
    const dt = FIXED_DT;
    // The round clock (moving platforms, belts, wind, the bridge, sudden death) starts at "GO!".
    if (this.readyTime > 0) { this.runtime.hold(dt); return; }
    const t = this.roundTime;
    this.roundTime += dt;
    this.runtime.step(t, dt, true);
    for (const p of this.players) if (p.alive) this.runtime.applyTo(p, t, dt);
    if (!this.gun) {
      const was = this.hazardY > this.arena.deathY;
      this.hazardY = hazardAt(this.arena, t);
      if (!was && this.hazardY > this.arena.deathY) this.onEvent({ type: 'sudden' });
    }
    const br = bridgeAt(this.arena, t);
    if (br && br.warn === 0) {
      const b = this.arena.bridge;
      const pass = Math.floor(t / b.period);
      for (const p of this.players) {
        if (!p.alive || p.bridgePass === pass) continue;
        const hit = p.partBodies.find((q) => { const o = q.getPosition(); return o.y > b.y - 0.3 && o.x > br.x - 0.5 && o.x < br.x + b.length; });
        if (!hit) continue;
        p.bridgePass = pass;
        this.damage(p, 0.07, { point: hit.getPosition(), dir: new Vec2(-1, -0.15), push: 95, body: hit, src: 'blunt' });
        this.flash('#ffffff');
      }
    }
    if (this.arena.rocks && this.readyTime <= 0) {
      this.rockT -= dt;
      if (this.rockT <= 0) {
        this.rockT = this.arena.rocks.every * (0.6 + Math.random() * 0.8);
        const span = this.arena.minSpan * 0.45;
        this.addEntity(new LavaRock(this, this.camera.x + (Math.random() - 0.5) * span * 2, this.camera.y + span, (Math.random() - 0.5) * 6));
      }
    }
  }

  // Platform positions / states for drawing.
  get platformView() { return this.runtime?.view(); }

  // A fighter is out (K.O. or ring-out). A ring-out credits whoever hit them last (shortly before).
  // Gun Game: the credited fighter moves up the ladder at once; a K.O. with the last weapon wins.
  eliminated(target, attacker, ringOut = false) {
    let by = attacker && attacker !== target ? attacker : null;
    if (!by && target.lastHit && this.time - target.lastHit.t < CREDIT_WINDOW && target.lastHit.by !== target) by = target.lastHit.by;
    if (by && !this.roundOver) {
      this.stats.kills[by.id]++;
      const me = by.owner ?? by;
      this.feat(me, `cat:${me.weapon.category}`, `with:${me.weaponKey}`, ringOut && 'ringOuts', me.alive && me.hp < 0.3 && 'lowKos', me.alive && !me.footing && !me.rayGround(me.center, 5) && 'airKos');
    }
    // v35: takedown passives (Life Absorb) for the killer and everyone who hurt them recently
    const credit = new Set(by ? [by.owner ?? by] : []);
    for (const [f, t] of target.hurtBy ?? []) if (this.time - t < ASSIST_WINDOW && f !== target) credit.add(f);
    for (const f of credit) if (f.alive && !this.allied(f, target)) f.weapon.onTakedown?.(f, this, target, f === (by?.owner ?? by));
    if (by && !ringOut) this.finisher(by.owner ?? by, target.center);
    this.onEvent({ type: 'elim', player: target.id, by: by?.id ?? null, ringOut });
    if (!this.gun || this.gunWinner !== null) return;
    this.respawns.push({ id: target.id, at: this.time + RESPAWN_TIME });
    if (!by) return;
    const level = ++this.score[by.id];
    if (level >= GUN_LADDER.length) { this.gunWinner = by.id; return; }
    const key = GUN_LADDER[level];
    this.roster[by.id].weapon = key;
    this.onEvent({ type: 'gun', player: by.id, name: by.name, color: by.color, weaponKey: key, weapon: WEAPONS[key].name, level, of: GUN_LADDER.length, score: [...this.score] });
    // Swapped after the physics step (this can run while bodies are being stepped through).
    this.deferred.push(() => { if (by.alive) this.swapWeapon(by, key); });
  }

  // Gun Game: bring a K.O.'d fighter back at the spawn point furthest from the others,
  // briefly invulnerable.
  respawn(id) {
    const old = this.players[id];
    old.shield?.expire();
    old.destroy();
    const foes = this.players.filter((q) => q !== old && q.alive).map((q) => q.center);
    const far = (sp) => Math.min(...foes.map((c) => Math.hypot(c.x - sp.x, c.y - sp.y)), 99);
    const s = [...this.arena.spawnPoints].sort((a, b) => far(b) - far(a))[0];
    const r = this.roster[id];
    const p = new Stickman(this.world, {
      id, name: r.name, x: s.x, groundY: s.y, color: this.colors[id], weaponKey: r.weapon, isBot: !!r.bot, facing: s.x <= 0 ? 1 : -1, looks: r.looks,
    });
    initAbilities(p, this.party);
    p.charge = 0;
    if (this.party) p.statusCap = { stun: 1.2, bind: 1.5, freeze: 1.2, trip: 1, slow: 3 };
    p.addStatus('invuln', 1.5);
    this.players[id] = p;
    if (this.bots[id]) this.bots[id] = this.makeBot(p, r.level, r.policy);
    const c = p.center;
    this.addEffect({ kind: 'ring', x: c.x, y: c.y, r: 3, color: p.color, life: 0.5, max: 0.5 });
    this.spark(c, '#ffffff', 16, { speed: 6, shape: 'star', life: 0.6 });
    this.onEvent({ type: 'spawn', player: id, info: this.playerInfo()[id] });
  }

  // Emote (v31): the fighter's equipped emote over their head for a moment.
  emote(p) {
    const key = p.looks?.emote;
    if (!p.alive || !COSMETIC[key] || (p.emoteAt ?? -99) + EMOTE_GAP > this.time) return;
    p.emoteAt = this.time;
    p.emote = { icon: COSMETIC[key].look.emote, t: this.time };
    this.onEvent({ type: 'emote', player: p.id, key });
  }

  // Finisher (v31): the K.O.-scorer's burst where the fighter fell.
  finisher(by, c) {
    const look = COSMETIC[by.looks?.finisher]?.look;
    if (!look) return;
    const [a, b, d] = look.colors;
    const p = { x: c.x, y: c.y };
    if (look.finisher === 'confetti') {
      for (const col of look.colors) this.spark(p, col, 10, { speed: 11, life: 1.3, shape: 'star', dir: 'up', gravity: 0.6 });
    } else if (look.finisher === 'hearts') {
      this.spark(p, a, 18, { speed: 8, life: 1.1, shape: 'star', dir: 'up', gravity: -0.2 });
      this.spark(p, b, 12, { speed: 5, life: 1.2, shape: 'dot', gravity: -0.3 });
      this.addEffect({ kind: 'text', x: c.x, y: c.y + 1.4, text: '♥', color: a, life: 1, max: 1 });
      this.addEffect({ kind: 'ring', x: c.x, y: c.y, r: 4, color: a, life: 0.5, max: 0.5 });
    } else if (look.finisher === 'flames') {
      this.spark(p, a, 26, { speed: 9, life: 1, shape: 'dot', dir: 'up', gravity: -0.6 });
      this.spark(p, b, 18, { speed: 12, life: 0.7, shape: 'streak', dir: 'up' });
      this.spark(p, '#3a3238', 10, { speed: 3, life: 1.4, shape: 'smoke', gravity: -0.4 });
    } else if (look.finisher === 'lightning') {
      this.flash(d);
      this.spark(p, a, 30, { speed: 15, life: 0.6, shape: 'streak' });
      this.spark(p, b, 14, { speed: 7, life: 0.8, shape: 'star' });
      this.addEffect({ kind: 'ring', x: c.x, y: c.y, r: 6, color: a, life: 0.4, max: 0.4 });
    } else if (look.finisher === 'void') {
      this.addEffect({ kind: 'ring', x: c.x, y: c.y, r: 5, color: a, life: 0.6, max: 0.6 });
      this.addEffect({ kind: 'blast', x: c.x, y: c.y, r: 2.4, color: b, life: 0.5, max: 0.5 });
      this.spark(p, a, 24, { speed: 4, life: 1.2, shape: 'dot', gravity: -0.5 });
      this.spark(p, d, 10, { speed: 9, life: 0.7, shape: 'star' });
    }
  }

  swapWeapon(p, key) {
    p.setWeapon(key);
    initAbilities(p, this.party);
    p.charge = 0;
    if (this.bots[p.id]) this.bots[p.id] = this.makeBot(p, this.roster[p.id].level, this.roster[p.id].policy);
    const c = p.center;
    this.addEffect({ kind: 'ring', x: c.x, y: c.y, r: 3, color: '#ffe23c', life: 0.45, max: 0.45 });
    this.addEffect({ kind: 'text', x: c.x, y: c.y + 2.6, text: WEAPONS[key].name.toUpperCase(), color: p.color, life: 1.1, max: 1.1 });
    this.spark(c, '#ffe23c', 16, { speed: 6, shape: 'star', life: 0.6 });
    this.sound('special', c, { color: '#ffe23c' });
  }

  // Jump puffs, landing dust and weapon whooshes, from the fighter's motion this step.
  motionFx(p, grounded) {
    for (const f of p.fx.splice(0)) {
      if (f === 'shield') { energyShield(this, p); continue; }
      if (f === 'pogo') { // Shovel Drop: the blade strikes the ground
        const at = p.weaponTip;
        this.spark(at, '#8a5a30', 12, { speed: 6, dir: 'up', life: 0.5 });
        this.addEffect({ kind: 'ring', x: at.x, y: at.y, r: 1.3, color: '#ffd98a', flat: true, life: 0.25, max: 0.25 });
        this.sound('jump2', at);
        continue;
      }
      const foot = p.endPoint('shinL');
      this.spark(foot, f === 'jump2' ? '#ffffff' : '#d8d2c4', f === 'jump2' ? 10 : 8, { speed: 3, life: 0.4, shape: 'smoke', gravity: 0 });
      if (f === 'jump2') this.addEffect({ kind: 'ring', x: foot.x, y: foot.y, r: 1.2, color: '#ffffff', flat: true, life: 0.25, max: 0.25 });
      this.sound(f, foot);
    }
    const v = p.parts.torsoLower.body.getLinearVelocity();
    const vy = v.y;
    // Launch smoke: a fighter sent flying by a recent hit trails puffs of smoke.
    if (p.alive && p.lastHit && this.time - p.lastHit.t < 1.2 && this.stepCount % 2 === 0 && v.length() > 15) {
      this.spark(p.center, '#e8e4ec', 1, { speed: 0.6, life: 0.7, shape: 'smoke', gravity: 0 });
    }
    if (grounded && !p.wasGrounded && p.fallSpeed < -7) {
      const foot = p.endPoint('shinL');
      this.spark(foot, '#d8d2c4', 6 + Math.round(-p.fallSpeed / 2), { speed: 4, life: 0.45, shape: 'smoke', gravity: 0 });
      this.sound('land', foot, { v: -p.fallSpeed / 15 });
    }
    p.wasGrounded = grounded;
    p.fallSpeed = vy;
    const w = p.mainWeaponBody;
    p.whooshCd = Math.max(0, (p.whooshCd ?? 0) - FIXED_DT);
    // (no swing whoosh for chained weapons: the loose head flinging about would keep it going)
    if (w && !p.weaponIsHidden && !p.chainBody && p.whooshCd <= 0) {
      const spin = Math.abs(w.getAngularVelocity());
      if (spin > 13) { this.sound('whoosh', p.weaponTip, { v: spin / 20, w: p.weaponKey }); p.whooshCd = 0.22; }
    }
  }

  inputFor(p, i, raw) {
    const bot = this.bots[i];
    const base = { x: 0, y: 0, jump: false, down: false, ability: false, primary: false, special: false };
    // botsHeld: the CPUs stand still (the first-launch tutorial, ui/Coach.jsx, while it teaches the
    // controls); watchInput sees player 1's input each step.
    const input = { ...base, ...(bot ? (this.botsHeld ? {} : bot instanceof ArcadeBot ? bot.update(this) : bot.update(this.foeOf(p), this)) : raw ?? {}) };
    if (!bot && i === 0) this.watchInput?.(input);
    const foe = this.foeOf(p);
    if (!foe) return input;
    const toFoe = Vec2.sub(foe.headPos, p.center);
    toFoe.normalize();
    if (this.controlMode === 'classic' && !bot) {
      // Classic abilities fire toward the opponent's head.
      input.ax = toFoe.x; input.ay = toFoe.y;
    } else if (input.autoAim) {
      // Keyboard-only players: aim at the nearest foe, tilted up / down by the stick.
      const a = Math.atan2(toFoe.y, toFoe.x) + (toFoe.x >= 0 ? 1 : -1) * (input.y ?? 0) * 1.1;
      input.ax = Math.cos(a); input.ay = Math.sin(a);
    }
    return input;
  }

  updateVisuals() {
    for (const pt of this.particles) stepParticle(pt, FIXED_DT);
    this.particles = this.particles.filter((pt) => pt.life > 0);
    for (const fx of this.effects) fx.life -= FIXED_DT;
    this.effects = this.effects.filter((fx) => fx.life > 0);
    this.shake *= 0.9;
    updateCamera(this.camera, this, FIXED_DT);
  }
}

// Hit sound family: melee by weapon type, projectiles by their style.
const BLADE = new Set(['sword', 'katana', 'axe', 'scythe', 'dagger', 'rapier', 'spear', 'lance', 'trident', 'kunai', 'shuriken', 'pickaxe', 'circularSaw', 'shovel', 'snowflake']);
const ENERGY = new Set(['laserSword', 'dualSaber', 'plasmaGuns', 'ironHand', 'armCannon', 'thunderbolt', 'atom', 'lantern', 'scepter', 'laptop', 'flashlight', 'magnet']);
const PROJ_KIND = { bullet: 'bullet', arrow: 'pierce', kunai: 'pierce', card: 'pierce', shuriken: 'pierce', icespike: 'pierce', weapon: 'pierce', rocket: 'boom', bomb: 'boom', megabomb: 'boom', blast: 'boom', boom: 'boom', orb: 'zap', lightning: 'zap', lightningball: 'zap', soul: 'zap', meteor: 'zap', note: 'zap', flame: 'zap', blunt: 'blunt' };
function hitKind(attacker, zone, src) {
  if (src) return PROJ_KIND[src] ?? 'thud';
  if (zone && attacker) return BLADE.has(attacker.weaponKey) ? 'blade' : ENERGY.has(attacker.weaponKey) ? 'energy' : 'blunt';
  return 'thud';
}

export function spawnSparks(list, x, y, color, n, o = {}) {
  const speed = o.speed ?? 7;
  for (let i = 0; i < n; i++) {
    const a = o.dir === 'up' ? Math.PI / 2 + (Math.random() - 0.5) * 1.4 : Math.random() * Math.PI * 2;
    const s = speed * (0.3 + Math.random() * 0.8);
    const life = (o.life ?? 0.55) * (0.7 + Math.random() * 0.6);
    list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, color, shape: o.shape ?? 'spark', g: o.gravity ?? 1, spin: Math.random() * 6, seed: Math.random() });
  }
  if (list.length > 900) list.splice(0, list.length - 900);
}

export function stepParticle(pt, dt) {
  pt.x += pt.vx * dt;
  pt.y += pt.vy * dt;
  pt.vy -= 12 * (pt.g ?? 1) * dt;
  if (pt.shape === 'smoke') { pt.vx *= 1 - 2.5 * dt; pt.vy *= 1 - 2.5 * dt; }
  pt.life -= dt;
}


// The line a weapon hits along (grip to tip, plus `reach` past it), its half width, and its hit data.
function bladeLine(user, wb, reach = 0) {
  const pieces = wb.pieces.filter((p) => p.hit);
  const best = pieces.reduce((m, p) => (!m || p.hit.damage > m.hit.damage ? p : m), null);
  const { l, w } = wb.loose ? { l: 1, w: 1 } : user.artScale;
  if (wb.loose) {
    const c = wb.body.getPosition();
    return { a: Vec2.clone(c), b: Vec2.clone(c), w: 0.5, hit: best?.hit };
  }
  const far = Math.max(...wb.pieces.map((p) => (p.cy ?? 0) + (p.hy ?? p.r ?? 0))) * l;
  const wide = best ? Math.max(best.hx ?? best.r ?? 0, 0) * w : 0;
  return {
    a: Vec2.clone(wb.body.getWorldPoint(new Vec2(0, 0))), b: Vec2.clone(wb.body.getWorldPoint(new Vec2(0, -far - reach))),
    w: Math.max(0.12, Math.min(0.5, wide * 0.8)), hit: best?.hit,
  };
}

const unitOf = (v) => { const u = Vec2.clone(v); u.normalize(); return u; };
function closestOn(a, b, p) {
  const ab = Vec2.sub(b, a);
  const t = Math.max(0, Math.min(1, Vec2.dot(Vec2.sub(p, a), ab) / Math.max(1e-6, Vec2.dot(ab, ab))));
  return Vec2.add(a, Vec2.mul(ab, t));
}
