// Local display preferences (Settings → Screen shake, Visual effects, Reduce flashing, Damage
// numbers, Interface size). Purely visual: the simulation
// (engine, physics, online prediction) never reads them, so they can differ between players.
//
// Effects levels:
//   low      fewer particles (35%) and map ambient particles (40%), no decorative map glows, drawn
//            at 1× resolution, none of the extras
//   medium   70% particles / ambient, map glows, up to 1.5× resolution; extras: fighter shadows,
//            impact flashes, sky depth
//   high     everything (up to 2× resolution), plus soft platform shadows

export const EFFECT_LEVELS = ['low', 'medium', 'high'];

const TIERS = {
  low: { particles: 0.35, ambient: 0.4, mapGlow: false, maxDpr: 1, fighterShadows: false, platformShadows: false, impactFlash: false, skyDepth: false },
  medium: { particles: 0.7, ambient: 0.7, mapGlow: true, maxDpr: 1.5, fighterShadows: true, platformShadows: false, impactFlash: true, skyDepth: true },
  high: { particles: 1, ambient: 1, mapGlow: true, maxDpr: 2, fighterShadows: true, platformShadows: true, impactFlash: true, skyDepth: true },
};

let prefs = make(read());

function read() {
  try { return JSON.parse(localStorage.getItem('settings')) ?? {}; } catch { return {}; }
}

// calm: no full-screen or impact flashes. numbers: show damage numbers. uiScale: interface size
// (the stage HUD scales with it).
function make(settings) {
  const effects = EFFECT_LEVELS.includes(settings.Effects) ? settings.Effects : 'high';
  const uiScale = Number.isFinite(settings.UiScale) ? Math.min(1.5, Math.max(0.75, settings.UiScale)) : 1;
  return {
    autoRes: settings.AutoResolution !== false,
    shake: settings.ScreenShake === true, effects, tier: TIERS[effects],
    calm: settings.ReduceFlashing === true, numbers: settings.DamageNumbers !== false, uiScale,
  };
}

// Called by the app whenever the settings change.
export function setDisplayPrefs(settings) { prefs = make(settings ?? {}); }

export const displayPrefs = () => prefs;

// The particles to draw at the current level: a stable subset (each particle keeps its own
// random draw, so particles don't flicker in and out), chosen with a private generator so
// drawing never touches Math.random.
const keep = new WeakMap();
let seed = 0x2545f491;
const rand = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
export function visibleParticles(list) {
  const f = prefs.tier.particles;
  if (f >= 1) return list;
  return list.filter((p) => {
    let r = keep.get(p);
    if (r === undefined) { r = rand(); keep.set(p, r); }
    return r < f;
  });
}
