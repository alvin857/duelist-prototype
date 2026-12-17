// Ability system. Per the wiki, a weapon follows the stick and its ability fires when the stick
// is released (keyboard: the ability key). Weapons pick their next ability by:
//   single  one ability                  random  a random colour each time it recharges
//   cycle   fixed order (Shovel, Dagger)  timed   re-rolls every `cycleTime` s (Lantern, Scepter)
//   aim     chosen at release from aim / airborne state (Basketball)
//   manual  first ability whose `requires(user)` passes (Shuriken, Boomerang, Hoverboard)
// A weapon's `primary` (normal shot / throw) fires whenever no special is ready.

// Arcade mode instead uses the weapon's kit (weapons/arcade.js): `primary` (quick attack, short
// cooldown) and its abilities on a second button. The next special is rolled at random (kit.order
// 'random'), taken in order ('cycle') or picked by situation ('choose').

// Second presses (v40): a special's fire() can return { recast }, which opens a window where pressing
// special again does the follow-up instead of the next special. Only a fresh press counts, not a held
// button. The cooldown counts from the first press, but is never over the moment the window closes.
//   name      shown on the HUD while it can be pressed     fire(ctx)  the follow-up
//   life      how long the window stays open (s)            delay      before it can be pressed (0.2)
//   ready()   optional: not until this is true (the anchor has landed)
//   ended()   optional: closes the window early (the bomb went off)
//   cooldown  afterwards (default: the special's own)
//   bot(user, engine, age)  when a bot presses it (default: whenever it would use a special)
export function openRecast(user, special, o) {
  user.ab.recast = { delay: 0.2, ...o, special, age: 0, open: false, wanted: false };
  user.ab.cd = user.ab.cdMax = user.ab.recast.delay;
}

function closeRecast(user) {
  const { ab } = user, { kit } = user.weapon;
  ab.cd = ab.cdMax = ab.recast.cooldown ?? Math.max(0.8, ab.recast.special.cooldown - ab.recast.age);
  ab.recast = null;
  if (!kit.choose) ab.next = rollNext(kit, ab.next, user);
}

// The follow-up that can be pressed right now, by name (HUD), or null.
export const recastName = (user) => (user.ab?.recast?.open ? user.ab.recast.name : null);

function stepRecast(user, dt, buttons, ctx, announce) {
  const rc = user.ab.recast;
  rc.age += dt;
  if (rc.age >= rc.life || rc.ended?.()) { closeRecast(user); return; }
  rc.open = rc.age >= rc.delay && (!rc.ready || !!rc.ready());
  // (a press just before it opens counts; one long before doesn't)
  if (user.isBot && rc.bot) rc.wanted = !!rc.bot(user, ctx.engine, rc.age);
  else if (buttons.specialPress) rc.wanted = rc.open || rc.delay - rc.age < 0.15;
  if (!rc.open || !rc.wanted) return;
  user.endAttack?.();
  rc.fire(ctx);
  if (!rc.quiet) ctx.engine.feat(user, 'trick', `trick:${user.weaponKey}`);
  user.buf.special = 0;
  announce({ ...rc.special, name: rc.name });
  if (user.ab.recast === rc) closeRecast(user);
}

// arcade: use the weapon's arcade kit (weapons/arcade.js) instead of its classic one-button setup.
export function initAbilities(user, arcade = false) {
  user.arcade = arcade && !!user.weapon.kit;
  user.ab = { ready: null, cd: user.arcade ? 1.5 : 0.8, pcd: 0, cycle: 0, timer: 0, next: 0, recast: null };
  if (user.arcade) user.ab.next = rollNext(user.weapon.kit, -1, user);
}

// Index of the kit special after `prev`: random for most weapons, in order for 'cycle' kits, or
// the kit's own rule (kit.nextSpecial(user), e.g. Dagger's Energy Ball after two Thrusts).
function rollNext(kit, prev, user) {
  if (kit.nextSpecial) return kit.nextSpecial(user);
  const n = kit.specials.length;
  if (kit.order === 'random') return Math.floor(Math.random() * n);
  return (prev + 1) % n;
}

// Arcade special: chosen by situation (choose) or the next in the weapon's fixed rotation.
function kitSpecial(user, ctx) {
  const { kit } = user.weapon;
  // ab.force: the testing range picks the special itself (game/range.js)
  const i = user.ab.force ?? (kit.choose && ctx ? kit.choose(ctx) : user.ab.next % kit.specials.length);
  return kit.specials[i] ?? null;
}

function choose(def, ab) {
  const n = def.abilities.length;
  if (!n) return null;
  switch (def.select) {
    case 'single': return 0;
    case 'cycle': return ab.cycle++ % n;
    case 'random':
    case 'timed': return Math.floor(Math.random() * n);
    default: return null; // aim / manual decide at trigger time
  }
}

// Ability shown as "ready" (weapon glow + HUD colour), or null.
export function readyAbility(user, ctx) {
  const def = user.weapon;
  const ab = user.ab;
  if (user.arcade && ab.recast) return ab.recast.open ? ab.recast.special : null;
  if (user.arcade) {
    const s = ab.cd <= 0 ? kitSpecial(user, ctx) : null;
    return s && (!s.requires || s.requires(user)) ? s : null;
  }
  if (ab.cd > 0 || !def.abilities.length) return null;
  if (def.select === 'aim') return ctx ? def.abilities[def.pick(ctx)] : def.abilities[0];
  if (def.select === 'manual') return def.abilities.find((a) => !a.requires || a.requires(user)) ?? null;
  const a = ab.ready !== null ? def.abilities[ab.ready] : null;
  if (a?.requires && !a.requires(user)) return null;
  return a;
}

// Fraction of the special / ability cooldown that has recharged (HUD bar).
export function abilityRatio(user) {
  const def = user.weapon;
  if (user.ab.recast) return user.ab.recast.open ? 1 : 0;
  const max = user.arcade ? Math.max(0.1, user.ab.cdMax ?? 1) : def.abilities.length ? 3 : 1;
  return user.readyColor ? 1 : Math.max(0, 1 - user.ab.cd / max);
}

// The special the HUD should preview (next in rotation), even while recharging.
export function nextSpecial(user) {
  if (!user.arcade) return null;
  const { kit } = user.weapon;
  return kit.choose ? null : kit.specials[user.ab.next % kit.specials.length];
}

export function updateAbilities(user, dt, buttons, ctx, announce) {
  const def = user.weapon;
  const ab = user.ab;
  ab.cd = Math.max(0, ab.cd - dt);
  ab.pcd = Math.max(0, ab.pcd - dt);
  if (user.arcade) {
    const { primary } = def.kit;
    const blocked = primary.needsWeapon && user.weaponIsHidden;
    if (buttons.primary && ab.pcd <= 0 && !blocked && !primary.none && (!primary.requires || primary.requires(user))) {
      ctx.engine.sound?.('attack', user.weaponTip, { w: user.weaponKey });
      const res = primary.fire(ctx);
      ab.pcd = (res?.cooldown ?? primary.cooldown) * (def.kit.primaryCdMul?.(user) ?? 1); // (v36: Maenad Frenzy)
      user.buf.primary = 0;
    }
    if (ab.recast) { stepRecast(user, dt, buttons, ctx, announce); return; }
    const special = buttons.special ? readyAbility(user, ctx) : null;
    if (special) {
      user.endAttack?.(); // a special cuts the left-click attack short
      const res = special.fire(ctx);
      if (res?.recast) openRecast(user, special, res.recast);
      else ab.cd = ab.cdMax = res?.cooldown ?? special.cooldown;
      if (!res?.recast && !def.kit.choose) ab.next = rollNext(def.kit, ab.next, user);
      user.buf.special = 0;
      if (!special.quiet) announce(special); // quiet: utility toggles (Shell Swap) skip the banner
    }
    return;
  }
  // Classic weapons have one trigger; mouse buttons / pads count as presses of it.
  const trigger = buttons.trigger || buttons.primaryPress || buttons.specialPress;
  if (ab.cd <= 0 && ab.ready === null) ab.ready = choose(def, ab);
  if (def.select === 'timed') {
    ab.timer += dt;
    if (ab.timer >= (def.cycleTime ?? 3)) { ab.timer = 0; ab.ready = choose(def, ab); }
  }
  if (!trigger) return;

  const special = readyAbility(user, ctx);
  if (special) {
    special.fire(ctx);
    ab.cd = special.cooldown ?? 3;
    ab.ready = null;
    announce(special);
    return;
  }
  if (def.primary && ab.pcd <= 0) {
    const res = def.primary.fire(ctx);
    ab.pcd = res?.cooldown ?? def.primary.cooldown ?? 0.6;
    if (res?.announce) announce(res.announce);
  }
}
