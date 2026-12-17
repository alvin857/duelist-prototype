// Sound effects, mostly synthesized with the Web Audio API; the menu press, Play and win sounds are
// files (SAMPLES), as is the music (music.js). The context starts on the first user gesture (browser autoplay rules). Volumes are 0..1.
import { Music, TRACKS, fetchAudio, loadAudio } from './music.js';

let ctx = null;
let sfxBus = null;
let musicBus = null;
let noiseBuf = null;
let music = null;
const vol = { music: 0.55, sfx: 0.8 };
let pendingTrack = null;
const lastPlayed = new Map();

// file, volume (evens them out: win.mp3 is mastered far louder than play.mp3).
const SAMPLES = { press: ['ui_press.mp3', 0.4], play: ['play.mp3', 1], win: ['win.mp3', 0.5] };
const sampleBuffers = {};

export function initAudio() {
  if (typeof window === 'undefined') return null;
  if (ctx) {
    if (ctx.state !== 'running') ctx.resume(); // also iOS's 'interrupted', after a call
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 6;
  // Everything leaves through `outBus`, which a platform mute (setMuted) silences whatever the
  // in-game volumes are.
  outBus = ctx.createGain();
  outBus.gain.value = muted ? 0 : 1;
  outBus.connect(ctx.destination);
  comp.connect(outBus);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = vol.sfx;
  sfxBus.connect(comp);
  musicBus = ctx.createGain();
  musicBus.gain.value = vol.music;
  musicBus.connect(comp);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  for (const [name, [file]] of Object.entries(SAMPLES)) {
    loadAudio(ctx, file).then((buffer) => { sampleBuffers[name] = buffer; }, () => {});
  }
  music = new Music(ctx, musicBus);
  if (pendingTrack) music.play(pendingTrack);
  for (const name of ready) loadTrack(name);
  return ctx;
}

// Load a track ahead of time, so it starts on cue: the menu's with the page, the battle's once a
// match is being set up.
const ready = new Set();
const loadTrack = (name) => (ctx ? loadAudio(ctx, TRACKS[name].file) : fetchAudio(TRACKS[name].file, { priority: 'low' })).catch(() => {});
export function prepareMusic(name) {
  if (ready.has(name)) return;
  ready.add(name);
  loadTrack(name);
}

// Unlock on the first interaction anywhere; UI buttons also get a click sound.
if (typeof window !== 'undefined') {
  for (const [file] of Object.values(SAMPLES)) fetchAudio(file).catch(() => {});
  // The menu music can't start before the first tap, so it waits for the game itself to load.
  if (document.readyState === 'complete') prepareMusic('menu');
  else window.addEventListener('load', () => prepareMusic('menu'), { once: true });
  const unlock = () => initAudio();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('touchend', unlock); // what iOS Safari counts as a tap for starting audio
  // Leaving for another app: the music stops with the game, and picks up again on return.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.visibilityState === 'hidden') ctx.suspend();
    else ctx.resume();
  });
  window.addEventListener('keydown', unlock);
  window.addEventListener('click', (e) => {
    const b = e.target.closest?.('button');
    if (b && !b.closest('.game-canvas')) ui(b.closest('.io-play') ? 'play' : 'click');
  }, true);
  window.addEventListener('pointerover', (e) => {
    const b = e.target.closest?.('button.tile, button.catalog-card, button.go-btn');
    if (b && e.relatedTarget && !b.contains(e.relatedTarget)) ui('hover');
  }, true);
}

// Muted by the platform (the CrazyGames SDK's muteAudio setting): takes priority over the volume
// settings, which can't turn the sound back on.
let outBus = null;
let muted = false;
export function setMuted(m) {
  muted = !!m;
  if (outBus) outBus.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
}

export function setVolumes({ music: m, sfx: s }) {
  if (m !== undefined) vol.music = m;
  if (s !== undefined) vol.sfx = s;
  if (ctx) {
    musicBus.gain.setTargetAtTime(vol.music, ctx.currentTime, 0.05);
    sfxBus.gain.setTargetAtTime(vol.sfx, ctx.currentTime, 0.05);
  }
}

export function playMusic(track) {
  pendingTrack = track;
  if (music) music.play(track);
}

// ---- Synth helpers ------------------------------------------------------------------------------

function out(pan = 0) {
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(sfxBus);
  return p;
}

function env(g, t, a, peak, dur) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

function sample(dest, name) {
  const buffer = sampleBuffers[name];
  if (!buffer) return; // still loading, or failed to
  const s = ctx.createBufferSource();
  const g = ctx.createGain();
  s.buffer = buffer;
  g.gain.value = SAMPLES[name][1];
  s.connect(g).connect(dest);
  s.start();
}

function tone(dest, { type = 'square', f0, f1 = f0, dur = 0.15, v = 0.2, a = 0.004, t = ctx.currentTime }) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  env(g, t, a, v, dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dest, { dur = 0.2, v = 0.2, type = 'bandpass', f0 = 1000, f1 = f0, q = 1, a = 0.003, t = ctx.currentTime }) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  env(g, t, a, v, dur);
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.02);
}

const hue = (color) => {
  const n = parseInt((color ?? '#888888').slice(1), 16) || 0;
  return ((n >> 16) * 3 + ((n >> 8) & 255) * 5 + (n & 255) * 7) % 12;
};
const semis = (base, k) => base * 2 ** (k / 12);

// ---- Sound effects ------------------------------------------------------------------------------

const MIN_GAP = { cheer: 1.2, hit: 0.03, shot: 0.045, whoosh: 0.06, boom: 0.06, clash: 0.05, step: 0.08, shieldHit: 0.06, attack: 0.03 };

// ---- Weapon voices ---------------------------------------------------------------------------
// Every weapon has its own sound: a material (what its swing, hit and specials sound like) and a
// pitch, so even weapons of one material differ. ev.w (weapon key) comes with 'attack' (primary
// fired), 'whoosh' (fast swing), 'hit' (the weapon itself landed) and 'special' events.
const VOICE = {
  sword: ['blade', 1], katana: ['blade', 1.18], dagger: ['blade', 1.4], rapier: ['blade', 1.55], scythe: ['blade', 0.72],
  axe: ['heavy', 1.05], hammer: ['heavy', 0.8], pickaxe: ['heavy', 1.25], anchor: ['heavy', 0.65],
  shovel: ['heavy', 1.15], wrench: ['heavy', 1.35], flail: ['chain', 0.8], nunchucks: ['chain', 1.25],
  laserSword: ['saber', 0.9], dualSaber: ['saber', 1.15], boxingGloves: ['glove', 1], gauntlet: ['glove', 0.8], ironHand: ['glove', 1.25],
  circularSaw: ['saw', 1], spear: ['pole', 0.95], lance: ['pole', 0.8], trident: ['pole', 1.1], staff: ['wood', 1],
  football: ['ball', 1], basketball: ['ball', 0.85], snowball: ['snow', 1], lollipop: ['candy', 1], iceCream: ['icy', 1],
  shield: ['shield', 1], boots: ['boots', 1], lightWheels: ['boots', 1.3], yoyo: ['string', 1], harp: ['string', 1.5],
  guitar: ['string', 0.7], hoverboard: ['wood', 0.8], umbrella: ['wood', 1.3], paintBrush: ['wood', 1.5], magnet: ['heavy', 1.6],
rose: ['wood', 1.6], claws: ['blade', 1.3], cross: ['wood', 0.85], bloodMagic: ['magic', 0.6], crimsonStaff: ['magic', 0.7],
  // v36 Olympus
  javelin: ['magic', 1.5], medusaShield: ['shield', 0.9], sunDisc: ['spin', 0.9], moonblades: ['blade', 1.45],
  forgeHammer: ['heavy', 0.7], peacockFan: ['throw', 1.2], mirror: ['glass', 1.3], goldenSickle: ['blade', 1.2], goblet: ['glass', 0.8],
  // v37 Garden
  seed: ['wood', 1.8], pitchfork: ['pole', 1.2], rake: ['pole', 0.85], carrot: ['wood', 1.4], tomato: ['throw', 0.85], vines: ['string', 0.8],
    portalGun: ['gun', 1.2], shuriken: ['spin', 1.2], boomerang: ['spin', 0.75], cards: ['spin', 1.6],
  kunai: ['throw', 1.3], bomb: ['throw', 0.7], shell: ['throw', 1], potion: ['glass', 1], spring: ['boing', 1],
  gun: ['gun', 1], sniper: ['gun', 0.7], armCannon: ['gun', 0.85], bazooka: ['gun', 0.6], plasmaGuns: ['magic', 0.8],
  bow: ['bow', 1], crossbow: ['bow', 0.8], slingshot: ['bow', 1.3], fan: ['throw', 1.1], flashlight: ['magic', 1.4],
  laptop: ['magic', 1.2], thunderbolt: ['magic', 1.6], atom: ['magic', 1], scepter: ['magic', 0.9], lantern: ['magic', 0.75],
  snowflake: ['icy', 1.3], soap: ['boing', 1.4], grapple: ['gun', 1.1],
};
const voiceOf = (w) => VOICE[w] ?? ['blade', 1];

// A primary attack leaving the hand / the weapon cutting the air.
function swingVoice(o, w, v = 1) {
  const [m, k] = voiceOf(w);
  const now = ctx.currentTime;
  switch (m) {
    case 'blade':
      noise(o, { dur: 0.14, v: 0.16 * v, type: 'bandpass', f0: 800 * k, f1: 3800 * k, q: 2.4 });
      tone(o, { type: 'sine', f0: 3400 * k, f1: 3000 * k, dur: 0.12, v: 0.025 * v });
      break;
    case 'heavy':
      noise(o, { dur: 0.24, v: 0.2 * v, type: 'lowpass', f0: 350 * k, f1: 1300 * k, q: 1 });
      tone(o, { type: 'sine', f0: 95 * k, f1: 60 * k, dur: 0.22, v: 0.12 * v });
      break;
    case 'saber':
      tone(o, { type: 'sawtooth', f0: 140 * k, f1: 260 * k, dur: 0.24, v: 0.06 * v });
      tone(o, { type: 'sawtooth', f0: 147 * k, f1: 250 * k, dur: 0.24, v: 0.05 * v });
      noise(o, { dur: 0.2, v: 0.08 * v, type: 'bandpass', f0: 600 * k, f1: 2000 * k, q: 3 });
      break;
    case 'glove':
      noise(o, { dur: 0.08, v: 0.2 * v, type: 'bandpass', f0: 600 * k, f1: 1500 * k, q: 1.5 });
      break;
    case 'saw':
      for (let i = 0; i < 3; i++) tone(o, { type: 'sawtooth', f0: 230 * k, f1: 200 * k, dur: 0.05, v: 0.06 * v, t: now + i * 0.045 });
      noise(o, { dur: 0.15, v: 0.1 * v, type: 'highpass', f0: 2500 * k, q: 0.7 });
      break;
    case 'pole':
      noise(o, { dur: 0.1, v: 0.16 * v, type: 'highpass', f0: 1200 * k, f1: 4200 * k, q: 0.8 });
      break;
    case 'wood':
      noise(o, { dur: 0.16, v: 0.15 * v, type: 'bandpass', f0: 500 * k, f1: 1800 * k, q: 1.8 });
      tone(o, { type: 'triangle', f0: 320 * k, f1: 280 * k, dur: 0.05, v: 0.04 * v });
      break;
    case 'chain':
      for (let i = 0; i < 4; i++) noise(o, { dur: 0.025, v: 0.12 * v, type: 'highpass', f0: 3500 * k, q: 1, t: now + i * 0.03 });
      noise(o, { dur: 0.18, v: 0.12 * v, type: 'bandpass', f0: 500 * k, f1: 1600 * k, q: 1.5 });
      break;
    case 'ball':
      tone(o, { type: 'sine', f0: 150 * k, f1: 60 * k, dur: 0.1, v: 0.3 * v });
      noise(o, { dur: 0.06, v: 0.15 * v, type: 'lowpass', f0: 900 * k, q: 0.8 });
      break;
    case 'snow':
      noise(o, { dur: 0.12, v: 0.2 * v, type: 'bandpass', f0: 2600 * k, q: 0.8 });
      break;
    case 'candy':
      tone(o, { type: 'triangle', f0: 420 * k, f1: 760 * k, dur: 0.1, v: 0.06 * v });
      noise(o, { dur: 0.12, v: 0.1 * v, type: 'bandpass', f0: 900 * k, f1: 2400 * k, q: 2 });
      break;
    case 'icy':
      tone(o, { type: 'triangle', f0: 1800 * k, f1: 2400 * k, dur: 0.12, v: 0.04 * v });
      noise(o, { dur: 0.14, v: 0.12 * v, type: 'highpass', f0: 3000 * k, q: 0.7 });
      break;
    case 'shield':
      noise(o, { dur: 0.16, v: 0.16 * v, type: 'lowpass', f0: 500 * k, f1: 1400 * k });
      tone(o, { type: 'triangle', f0: 320 * k, f1: 300 * k, dur: 0.12, v: 0.04 * v });
      break;
    case 'boots':
      tone(o, { type: 'square', f0: 900 * k, f1: 1400 * k, dur: 0.05, v: 0.04 * v });
      noise(o, { dur: 0.12, v: 0.14 * v, type: 'bandpass', f0: 700 * k, f1: 2000 * k, q: 1.5 });
      break;
    case 'string':
      tone(o, { type: 'sawtooth', f0: 600 * k, f1: 1800 * k, dur: 0.12, v: 0.04 * v });
      break;
    case 'spin':
      noise(o, { dur: 0.16, v: 0.12 * v, type: 'bandpass', f0: 1800 * k, f1: 3200 * k, q: 4 });
      break;
    case 'gun':
      tone(o, { type: 'square', f0: 2200 * k, dur: 0.02, v: 0.05 * v });
      noise(o, { dur: 0.03, v: 0.1 * v, type: 'highpass', f0: 4000 });
      break;
    case 'bow':
      tone(o, { type: 'triangle', f0: 220 * k, f1: 110 * k, dur: 0.12, v: 0.08 * v });
      break;
    case 'glass':
      tone(o, { type: 'sine', f0: 1600 * k, f1: 1500 * k, dur: 0.1, v: 0.05 * v });
      break;
    case 'boing':
      tone(o, { type: 'sine', f0: 200 * k, f1: 600 * k, dur: 0.14, v: 0.1 * v });
      break;
    case 'magic':
      tone(o, { type: 'sine', f0: 660 * k, f1: 990 * k, dur: 0.08, v: 0.05 * v });
      tone(o, { type: 'sine', f0: 990 * k, f1: 1320 * k, dur: 0.08, v: 0.04 * v, t: now + 0.04 });
      break;
    default:
      noise(o, { dur: 0.12, v: 0.14 * v, type: 'bandpass', f0: 600 * k, f1: 2400 * k, q: 1.6 });
  }
}

// The weapon itself landing a hit (layered over the body thump).
function hitVoice(o, w, k0) {
  const [m, k] = voiceOf(w);
  const now = ctx.currentTime;
  const v = 0.6 + 0.6 * k0;
  switch (m) {
    case 'blade':
      tone(o, { type: 'triangle', f0: 2700 * k, f1: 2450 * k, dur: 0.2, v: 0.06 * v });
      tone(o, { type: 'sine', f0: 4100 * k, dur: 0.25, v: 0.025 * v });
      break;
    case 'heavy':
      tone(o, { type: 'square', f0: 140 * k, f1: 70 * k, dur: 0.2, v: 0.1 * v });
      noise(o, { dur: 0.2, v: 0.2 * v, type: 'lowpass', f0: 700 * k, f1: 150 });
      break;
    case 'saber':
      tone(o, { type: 'sawtooth', f0: 900 * k, f1: 300 * k, dur: 0.1, v: 0.07 * v });
      noise(o, { dur: 0.08, v: 0.14 * v, type: 'highpass', f0: 3500 });
      break;
    case 'glove':
      noise(o, { dur: 0.05, v: 0.35 * v, type: 'bandpass', f0: 1200 * k, q: 3 });
      break;
    case 'saw':
      for (let i = 0; i < 3; i++) tone(o, { type: 'sawtooth', f0: 320 * k + i * 40, dur: 0.04, v: 0.06 * v, t: now + i * 0.035 });
      break;
    case 'pole':
      noise(o, { dur: 0.07, v: 0.25 * v, type: 'bandpass', f0: 2300 * k, f1: 800 * k, q: 2.5 });
      break;
    case 'wood':
      tone(o, { type: 'triangle', f0: 520 * k, f1: 420 * k, dur: 0.06, v: 0.12 * v });
      noise(o, { dur: 0.05, v: 0.2 * v, type: 'bandpass', f0: 1400 * k, q: 3 });
      break;
    case 'chain':
      for (let i = 0; i < 3; i++) noise(o, { dur: 0.03, v: 0.14 * v, type: 'highpass', f0: 3000 * k, t: now + i * 0.04 });
      break;
    case 'ball':
      tone(o, { type: 'sine', f0: 320 * k, f1: 180 * k, dur: 0.12, v: 0.12 * v });
      break;
    case 'snow':
      noise(o, { dur: 0.16, v: 0.3 * v, type: 'bandpass', f0: 2000 * k, q: 0.6 });
      break;
    case 'candy':
      noise(o, { dur: 0.04, v: 0.25 * v, type: 'bandpass', f0: 3200 * k, q: 3 });
      tone(o, { type: 'triangle', f0: 880 * k, f1: 1320 * k, dur: 0.08, v: 0.05 * v });
      break;
    case 'icy':
      tone(o, { type: 'triangle', f0: 2400 * k, f1: 3000 * k, dur: 0.1, v: 0.05 * v });
      noise(o, { dur: 0.06, v: 0.2 * v, type: 'highpass', f0: 5000 });
      break;
    case 'shield':
      tone(o, { type: 'triangle', f0: 220 * k, dur: 0.4, v: 0.1 * v });
      tone(o, { type: 'sine', f0: 440 * k * 1.01, dur: 0.3, v: 0.05 * v });
      break;
    case 'boots':
      tone(o, { type: 'sine', f0: 120 * k, f1: 55, dur: 0.12, v: 0.2 * v });
      break;
    case 'string':
      tone(o, { type: 'triangle', f0: 1500 * k, dur: 0.05, v: 0.06 * v });
      break;
    default:
  }
}

// A special's flourish over the ready jingle: the material, plus a few signature sounds.
function specialVoice(o, w, id) {
  const [m, k] = voiceOf(w);
  const now = ctx.currentTime;
  const sig = `${w}.${id}`;
  if (sig === 'boots.kick' || sig === 'sword.rocket') {
    noise(o, { dur: 0.6, v: 0.25, type: 'bandpass', f0: 300, f1: 2600, q: 0.8, a: 0.05 }); // jet roar
  } else if (sig === 'boxingGloves.barrage') {
    for (let i = 0; i < 14; i++) noise(o, { dur: 0.03, v: 0.22, type: 'bandpass', f0: 1100 + (i % 2) * 200, q: 3, t: now + i * 0.08 });
  } else if (sig === 'hammer.gyra' || sig === 'lollipop.sticky') {
    for (let i = 0; i < 3; i++) noise(o, { dur: 0.3, v: 0.16, type: 'bandpass', f0: 300 * k, f1: 1400 * k, q: 2, t: now + i * 0.33 });
  } else if (sig === 'laserSword.throw' || sig === 'spear.throw' || sig === 'circularSaw.toss') {
    tone(o, { type: 'sawtooth', f0: 300 * k, f1: 900 * k, dur: 0.35, v: 0.06, t: now + 0.12 });
    noise(o, { dur: 0.35, v: 0.15, type: 'bandpass', f0: 1200 * k, f1: 400 * k, q: 2, t: now + 0.12 });
  } else if (sig === 'basketball.purple') {
    noise(o, { dur: 0.7, v: 0.16, type: 'bandpass', f0: 700, f1: 1300, q: 0.6, a: 0.2 }); // the crowd's "whoa"
  } else if (sig === 'staff.clone') {
    [0, 7, 12, 19].forEach((sm, i) => tone(o, { type: 'sine', f0: semis(523 * k, sm), dur: 0.2, v: 0.06, t: now + i * 0.07 }));
  } else if (sig === 'shuriken.fireball') {
    noise(o, { dur: 0.8, v: 0.22, type: 'lowpass', f0: 600, f1: 2400, q: 0.7, a: 0.08 }); // whoomph of flame
  } else {
    swingVoice(o, w, 1.2);
  }
}


// ev: { name, x, v (intensity), style, color } as emitted by the engine. pan: -1..1.
export function sfx(ev, pan = 0) {
  if (!ctx || ctx.state !== 'running' || vol.sfx <= 0) return;
  const now = ctx.currentTime;
  const gap = MIN_GAP[ev.name] ?? 0.02;
  if (now - (lastPlayed.get(ev.name) ?? -1) < gap) return;
  lastPlayed.set(ev.name, now);
  const o = out(pan);
  const v = ev.v ?? 1;
  switch (ev.name) {
    case 'whoosh': {
      const k = Math.min(1.4, v);
      if (ev.w) { swingVoice(o, ev.w, k); break; }
      noise(o, { dur: 0.16, v: 0.16 * k, type: 'bandpass', f0: 500 + 600 * k, f1: 2600 + 1500 * k, q: 1.6 });
      break;
    }
    case 'attack':
      swingVoice(o, ev.w, 1);
      break;
    case 'hit': {
      const k = Math.min(1, v / 0.12); // damage dealt
      // A body thump under every hit, then a layer by what hit: blade, blunt, energy, bullet,
      // piercing (arrows, kunai, cards), magic zap, explosion.
      tone(o, { type: 'sine', f0: 170 + 50 * k, f1: 50, dur: 0.12 + 0.08 * k, v: 0.3 + 0.3 * k });
      switch (ev.kind) {
        case 'blade':
          noise(o, { dur: 0.09 + 0.04 * k, v: 0.3 + 0.15 * k, type: 'highpass', f0: 3500, f1: 6000, q: 0.8 });
          tone(o, { type: 'triangle', f0: 2400 + 400 * k, f1: 1700, dur: 0.16, v: 0.07 });
          tone(o, { type: 'sine', f0: 3600, f1: 3300, dur: 0.22, v: 0.04 });
          break;
        case 'blunt':
          tone(o, { type: 'square', f0: 110 + 30 * k, f1: 45, dur: 0.18 + 0.06 * k, v: 0.16 + 0.1 * k });
          noise(o, { dur: 0.14, v: 0.3 + 0.15 * k, type: 'lowpass', f0: 900, f1: 200, q: 0.9 });
          break;
        case 'energy':
          tone(o, { type: 'sawtooth', f0: 880, f1: 220, dur: 0.14, v: 0.09 });
          tone(o, { type: 'sawtooth', f0: 900, f1: 230, dur: 0.14, v: 0.07 });
          noise(o, { dur: 0.1, v: 0.18, type: 'bandpass', f0: 2500, q: 2 });
          break;
        case 'bullet':
          noise(o, { dur: 0.05, v: 0.35, type: 'highpass', f0: 2500, q: 0.6 });
          tone(o, { type: 'square', f0: 600, f1: 140, dur: 0.06, v: 0.1 });
          break;
        case 'pierce':
          noise(o, { dur: 0.07, v: 0.28, type: 'bandpass', f0: 1800, f1: 900, q: 2.5 });
          tone(o, { type: 'triangle', f0: 400, f1: 150, dur: 0.1, v: 0.12 });
          break;
        case 'zap':
          tone(o, { type: 'square', f0: 1320, f1: 2640, dur: 0.08, v: 0.06 });
          tone(o, { type: 'triangle', f0: 660, f1: 1320, dur: 0.12, v: 0.08 });
          noise(o, { dur: 0.08, v: 0.15, type: 'highpass', f0: 4000, q: 0.5 });
          break;
        case 'boom':
          noise(o, { dur: 0.25, v: 0.3, type: 'lowpass', f0: 1500, f1: 120, q: 0.7 });
          break;
        default:
          noise(o, { dur: 0.06 + 0.05 * k, v: 0.25 + 0.2 * k, type: 'highpass', f0: 1800, q: 0.7 });
      }
      if (ev.w) hitVoice(o, ev.w, k);
      if (k > 0.6) {
        tone(o, { type: 'square', f0: 120, f1: 40, dur: 0.22, v: 0.16 });
        noise(o, { dur: 0.25, v: 0.22, type: 'lowpass', f0: 1200, f1: 150, q: 0.8 });
      }
      break;
    }
    // Crowd roar for a ring-out: a swell of filtered noise (many voices) with whistles and
    // whoops on top.
    case 'cheer': {
      noise(o, { dur: 1.8, v: 0.22, type: 'bandpass', f0: 700, f1: 1100, q: 0.6, a: 0.25 });
      noise(o, { dur: 1.6, v: 0.14, type: 'bandpass', f0: 1800, f1: 2400, q: 1.2, a: 0.2 });
      noise(o, { dur: 1.2, v: 0.12, type: 'lowpass', f0: 500, q: 0.5, a: 0.15 });
      for (let i = 0; i < 6; i++) {
        const t0 = now + 0.1 + Math.random() * 0.8;
        const f = 500 + Math.random() * 500;
        tone(o, { type: 'triangle', f0: f, f1: f * (1.4 + Math.random() * 0.6), dur: 0.25 + Math.random() * 0.25, v: 0.03, a: 0.05, t: t0 });
      }
      tone(o, { type: 'sine', f0: 2200, f1: 2800, dur: 0.35, v: 0.035, t: now + 0.3 });
      tone(o, { type: 'sine', f0: 2800, f1: 2100, dur: 0.3, v: 0.035, t: now + 0.68 });
      break;
    }
    case 'clash':
      tone(o, { type: 'square', f0: 1320, f1: 1180, dur: 0.18, v: 0.1 });
      tone(o, { type: 'triangle', f0: 1980, f1: 1760, dur: 0.25, v: 0.1 });
      noise(o, { dur: 0.05, v: 0.25, type: 'highpass', f0: 4000 });
      break;
    case 'shot': {
      const st = ev.style;
      if (st === 'bullet') {
        noise(o, { dur: 0.08, v: 0.35, type: 'bandpass', f0: 2500, f1: 600, q: 0.8 });
        tone(o, { type: 'square', f0: 820, f1: 160, dur: 0.07, v: 0.12 });
      } else if (st === 'arrow' || st === 'kunai' || st === 'card' || st === 'thrust') {
        noise(o, { dur: 0.12, v: 0.18, type: 'bandpass', f0: 1400, f1: 3800, q: 2 });
      } else if (st === 'rocket' || st === 'megabomb' || st === 'bomb' || st === 'boulder') {
        noise(o, { dur: 0.3, v: 0.25, type: 'lowpass', f0: 900, f1: 300, q: 1 });
        tone(o, { type: 'sawtooth', f0: 180, f1: 90, dur: 0.25, v: 0.08 });
      } else if (st === 'flame' || st === 'water') {
        noise(o, { dur: 0.1, v: 0.08, type: 'bandpass', f0: 700, q: 0.6 });
      } else if (st === 'lightning' || st === 'lightningball') {
        noise(o, { dur: 0.18, v: 0.22, type: 'highpass', f0: 3000, q: 0.5 });
        tone(o, { type: 'sawtooth', f0: 1400, f1: 300, dur: 0.12, v: 0.08 });
      } else if (st === 'note') {
        tone(o, { type: 'triangle', f0: semis(523, hue(ev.color)), dur: 0.18, v: 0.16 });
      } else if (st === 'weapon' || st === 'chakram' || st === 'shuriken' || st === 'football' || st === 'shell') {
        noise(o, { dur: 0.2, v: 0.14, type: 'bandpass', f0: 900, f1: 2400, q: 3 });
      } else {
        // magic orbs, bubbles, ice, paint...
        tone(o, { type: 'sine', f0: semis(440, hue(ev.color)), f1: semis(990, hue(ev.color)), dur: 0.12, v: 0.13 });
        tone(o, { type: 'square', f0: semis(880, hue(ev.color)), f1: semis(1760, hue(ev.color)), dur: 0.06, v: 0.04 });
      }
      break;
    }
    case 'boom': {
      const k = Math.min(1.6, (v || 2) / 2.4);
      noise(o, { dur: 0.45 + 0.3 * k, v: 0.45 * k, type: 'lowpass', f0: 2400, f1: 80, q: 0.7 });
      tone(o, { type: 'sine', f0: 110, f1: 28, dur: 0.5 + 0.2 * k, v: 0.5 * k });
      break;
    }
    case 'jump':
      tone(o, { type: 'square', f0: 280, f1: 560, dur: 0.1, v: 0.07 });
      noise(o, { dur: 0.08, v: 0.08, type: 'lowpass', f0: 600 });
      break;
    case 'jump2':
      tone(o, { type: 'square', f0: 420, f1: 980, dur: 0.12, v: 0.07 });
      tone(o, { type: 'triangle', f0: 840, f1: 1960, dur: 0.12, v: 0.05 });
      break;
    case 'land':
      noise(o, { dur: 0.1, v: 0.12 * Math.min(1, v), type: 'lowpass', f0: 500, f1: 120 });
      break;
    case 'special': {
      const base = semis(392, hue(ev.color));
      [0, 4, 7, 12].forEach((s, i) => tone(o, { type: i % 2 ? 'triangle' : 'square', f0: semis(base, s), dur: 0.16, v: 0.09, t: now + i * 0.045 }));
      noise(o, { dur: 0.35, v: 0.12, type: 'bandpass', f0: 600, f1: 5000, q: 1.5 });
      if (ev.w) specialVoice(o, ev.w, ev.id);
      break;
    }
    case 'ko':
      tone(o, { type: 'sawtooth', f0: 900, f1: 70, dur: 0.6, v: 0.18 });
      tone(o, { type: 'sine', f0: 90, f1: 25, dur: 0.7, v: 0.6 });
      noise(o, { dur: 0.6, v: 0.4, type: 'lowpass', f0: 3000, f1: 100 });
      break;
    case 'splash':
      noise(o, { dur: 0.7, v: 0.4, type: 'lowpass', f0: 3500, f1: 200, q: 0.5 });
      tone(o, { type: 'sine', f0: 600, f1: 120, dur: 0.3, v: 0.15 });
      break;
    case 'heal':
      tone(o, { type: 'sine', f0: 660, f1: 990, dur: 0.15, v: 0.08 });
      break;
    // Energy shield (PlayerAbility PowerBlock): a rising shimmer as it forms, a ping when it
    // blocks, a glassy pop when it breaks.
    case 'shieldUp':
      tone(o, { type: 'sine', f0: 220, f1: 880, dur: 0.3, v: 0.14 });
      tone(o, { type: 'triangle', f0: 440, f1: 1760, dur: 0.3, v: 0.06 });
      noise(o, { dur: 0.3, v: 0.08, type: 'bandpass', f0: 800, f1: 4000, q: 2 });
      break;
    case 'shieldHit':
      tone(o, { type: 'sine', f0: 1500, f1: 1100, dur: 0.16, v: 0.12 });
      tone(o, { type: 'triangle', f0: 750, f1: 600, dur: 0.12, v: 0.08 });
      break;
    case 'shieldPop':
      noise(o, { dur: 0.3, v: 0.25, type: 'highpass', f0: 2500, f1: 6000, q: 0.7 });
      tone(o, { type: 'triangle', f0: 1800, f1: 400, dur: 0.25, v: 0.1 });
      break;
    case 'gust':
      noise(o, { dur: 0.35, v: 0.2, type: 'bandpass', f0: 400, f1: 1600, q: 1.2 });
      break;
    default:
  }
}

// UI and announcer stings (not positional).
export function ui(name) {
  if (!ctx || ctx.state !== 'running' || vol.sfx <= 0) return;
  const o = out(0);
  const now = ctx.currentTime;
  switch (name) {
    case 'hover': tone(o, { type: 'square', f0: 1320, dur: 0.03, v: 0.025 }); break;
    case 'click': sample(o, 'press'); break;
    case 'play': sample(o, 'play'); break;
    case 'win': sample(o, 'win'); break;
    case 'ready':
      tone(o, { type: 'square', f0: 440, dur: 0.14, v: 0.12 });
      tone(o, { type: 'square', f0: 440, dur: 0.14, v: 0.12, t: now + 0.35 });
      break;
    case 'go':
      [523, 659, 784, 1047].forEach((f) => tone(o, { type: 'square', f0: f, dur: 0.45, v: 0.07 }));
      noise(o, { dur: 0.5, v: 0.15, type: 'highpass', f0: 2000, f1: 8000 });
      break;
    case 'round':
      [784, 659, 523].forEach((f, i) => tone(o, { type: 'triangle', f0: f, dur: 0.18, v: 0.12, t: now + i * 0.1 }));
      break;
    case 'ability': tone(o, { type: 'triangle', f0: 880, f1: 1320, dur: 0.12, v: 0.06 }); break;
    default:
  }
}
