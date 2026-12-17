// Trains the arcade bot's per-weapon policy (src/game/ai.js POLICY_SPACE) by self-play and writes
// src/game/botPolicy.js.
//
//   node tools/train-bots.mjs [--gens 14] [--pop 6] [--fights 24] [--check 80] [--jobs 8] [--weapons a,b]
//
// For each weapon, a simple evolution strategy: every generation the current best policy and
// `pop` mutants each fight the same `fights` seeded matches (random opponent weapon, random arena,
// both sides; level 3), so they are compared on identical luck. Two matches in three are against
// the human-style sparring partner (tools/humanBot.mjs, v37), the rest against an untrained bot. A mutant
// that scores better replaces the incumbent. At the end the result plays `check` fresh matches
// against the untrained default and is kept only if it does better. Fitness per match: +1 win /
// -1 loss / 0 draw, plus half the health difference at the end. Weapons are split across `jobs`
// worker processes.
import { fork } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]?.startsWith('--') ? true : all[i + 1] ?? true]] : acc), []));
const num = (k, d) => Number(args[k] ?? d);
const GENS = num('gens', 14), POP = num('pop', 6), FIGHTS = num('fights', 24), CHECK = num('check', 80), JOBS = num('jobs', 8);
const SELF = fileURLToPath(import.meta.url);
const ROOT = join(SELF, '..', '..');

// Deterministic Math.random per match so policies are compared on the same luck.
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function worker(weapons, out) {
  const { Engine } = await import(join(ROOT, 'src/game/engine.js'));
  const { WEAPON_KEYS } = await import(join(ROOT, 'src/game/weapons/index.js'));
  const { POLICY_SPACE, DEFAULT_POLICY } = await import(join(ROOT, 'src/game/ai.js'));
  const { ARENA_KEYS: ARENAS } = await import(join(ROOT, 'src/game/arenas.js'));
  const { HumanBot } = await import(join(ROOT, 'tools/humanBot.mjs'));
  const realRandom = Math.random;
  const keys = Object.keys(POLICY_SPACE);

  const match = (weapon, policy, seed) => {
    Math.random = mulberry32(seed);
    let opp = WEAPON_KEYS[Math.floor(Math.random() * WEAPON_KEYS.length)];
    if (opp === weapon) opp = WEAPON_KEYS[(WEAPON_KEYS.indexOf(opp) + 1) % WEAPON_KEYS.length];
    const side = seed % 2;
    const me = { weapon, bot: true, level: 3, policy };
    const them = { weapon: opp, bot: true, level: 3, policy: DEFAULT_POLICY };
    let winner = null;
    const e = new Engine({ roster: side ? [them, me] : [me, them], arena: ARENAS[seed % ARENAS.length], onEvent: (x) => { if (x.type === 'ko' && winner === null) winner = x.winner ?? -1; } });
    if (seed % 3) e.bots[1 - side] = new HumanBot(e.players[1 - side], 'good');
    for (let s = 0; s < 2000 && winner === null; s++) e.step([]);
    const hp = e.players.map((p) => (p.alive ? p.hp : 0));
    Math.random = realRandom;
    const res = winner === side ? 1 : winner === null || winner === -1 ? 0 : -1;
    return res + 0.5 * (hp[side] - hp[1 - side]);
  };
  const score = (weapon, policy, seeds) => seeds.reduce((t, sd) => t + match(weapon, policy, sd), 0) / seeds.length;
  const mutate = (pol, sigma) => {
    const c = { ...pol };
    let changed = false;
    for (const k of keys) {
      if (realRandom() > 0.35) continue;
      const [, lo, hi] = POLICY_SPACE[k];
      const g = Math.sqrt(-2 * Math.log(realRandom() || 1e-9)) * Math.cos(2 * Math.PI * realRandom());
      c[k] = Math.max(lo, Math.min(hi, c[k] + g * sigma * (hi - lo)));
      changed = true;
    }
    if (!changed) { const k = keys[Math.floor(realRandom() * keys.length)]; const [, lo, hi] = POLICY_SPACE[k]; c[k] = lo + realRandom() * (hi - lo); }
    return c;
  };

  const results = {};
  let seedBase = 1000 + Math.floor(realRandom() * 1e6);
  for (const weapon of weapons) {
    const t0 = Date.now();
    let best = { ...DEFAULT_POLICY };
    for (let g = 0; g < GENS; g++) {
      const seeds = Array.from({ length: FIGHTS }, () => seedBase++);
      const sigma = 0.3 * (1 - g / GENS) + 0.06;
      const inc = score(weapon, best, seeds);
      let top = null, topScore = inc + 0.03;
      for (let i = 0; i < POP; i++) {
        const c = mutate(best, sigma);
        const sc = score(weapon, c, seeds);
        if (sc > topScore) { top = c; topScore = sc; }
      }
      if (top) best = top;
    }
    const check = Array.from({ length: CHECK }, () => seedBase++);
    const trained = score(weapon, best, check);
    const base = score(weapon, DEFAULT_POLICY, check);
    const round = (v) => Math.round(v * 1000) / 1000;
    results[weapon] = { keep: trained > base, trained: round(trained), base: round(base), policy: Object.fromEntries(keys.map((k) => [k, round(best[k])])) };
    process.stdout.write(`${weapon.padEnd(13)} default ${base.toFixed(2)}  trained ${trained.toFixed(2)}  ${trained > base ? 'kept' : 'discarded'}  (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
    writeFileSync(out, JSON.stringify(results));
  }
}

async function main() {
  const { WEAPON_KEYS } = await import(join(ROOT, 'src/game/weapons/index.js'));
  const weapons = args.weapons ? String(args.weapons).split(',') : WEAPON_KEYS;
  const dir = mkdtempSync(join(tmpdir(), 'train-bots-'));
  const jobs = Array.from({ length: Math.min(JOBS, weapons.length) }, (_, j) => weapons.filter((_, i) => i % JOBS === j));
  console.log(`training ${weapons.length} weapons: ${GENS} generations × ${POP + 1} policies × ${FIGHTS} matches, ${jobs.length} jobs`);
  await Promise.all(jobs.map((list, j) => new Promise((done) => {
    const child = fork(SELF, ['--worker', '1', '--list', list.join(','), '--out', join(dir, `${j}.json`), ...process.argv.slice(2)]);
    child.on('exit', done);
  })));
  const all = {};
  for (let j = 0; j < jobs.length; j++) { try { Object.assign(all, JSON.parse(readFileSync(join(dir, `${j}.json`), 'utf8'))); } catch { /* job produced nothing */ } }
  // Merge into the existing file so a partial run (--weapons) keeps the other weapons.
  const file = join(ROOT, 'src/game/botPolicy.js');
  const { TRAINED } = await import(`${file}?t=${Date.now()}`);
  const merged = { ...TRAINED };
  for (const [k, r] of Object.entries(all)) { if (r.keep) merged[k] = r.policy; else delete merged[k]; }
  const body = Object.keys(merged).sort().map((k) => `  ${k}: ${JSON.stringify(merged[k]).replace(/"(\w+)":/g, '$1: ').replace(/,/g, ', ')},`).join('\n');
  writeFileSync(file, `// Per-weapon arcade bot policies found by tools/train-bots.mjs (self-play search). Generated
// file: re-run the trainer instead of editing by hand. Missing weapons use DEFAULT_POLICY.
export const TRAINED = {
${body}
};
`);
  const kept = Object.values(all).filter((r) => r.keep);
  const gain = kept.reduce((t, r) => t + r.trained - r.base, 0) / Math.max(1, kept.length);
  writeFileSync(join(ROOT, 'tools/train-bots.last.json'), JSON.stringify(all, null, 1));
  console.log(`kept ${kept.length}/${Object.keys(all).length} trained policies; mean fitness gain ${gain.toFixed(3)} (report: tools/train-bots.last.json)`);
}

if (args.worker) worker(String(args.list).split(','), String(args.out));
else main();
