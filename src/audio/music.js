// Procedural chiptune music: a 16th-note step sequencer (kick / snare / hats, bass, arpeggio,
// lead) scheduled ahead on the Web Audio clock. Each track is a chord progression, drum patterns
// and a lead melody generated from a fixed seed, so every song sounds the same each time it plays.

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  pentatonic: [0, 2, 4, 7, 9], // major pentatonic
  phrygian: [0, 1, 4, 5, 7, 8, 10], // phrygian dominant, for the desert
  lydian: [0, 2, 4, 6, 7, 9, 11],
  harmonic: [0, 2, 3, 5, 7, 8, 11], // harmonic minor
  japanese: [0, 1, 5, 7, 8], // in scale, for the dojo
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
};

// chords: scale-degree roots (0-based) for each bar; drums: 16-step strings per bar
// (k kick, s snare, h hat, o open hat, c clap). lead: density 0..1, range in scale steps.
export const TRACKS = {
  menu: {
    bpm: 124, root: 60, scale: 'major', chords: [0, 4, 5, 3], lead: { seed: 7, density: 0.55, wave: 'pulse25' },
    drums: ['k...s.h.k.k.s.h.', 'k...s.h.k...s.hh'], bass: 'octave', arp: 'up', swing: 0.08,
  },
  select: {
    bpm: 112, root: 62, scale: 'mixolydian', chords: [0, 6, 3, 4], lead: { seed: 21, density: 0.4, wave: 'triangle' },
    drums: ['k..hs..hk.k.s..h', 'k..hs..hk...s.ho'], bass: 'walk', arp: 'updown', swing: 0.12,
  },
  dojo: {
    bpm: 148, root: 57, scale: 'japanese', chords: [0, 0, 3, 2], lead: { seed: 3, density: 0.6, wave: 'pulse25' },
    drums: ['k.h.s.h.k.hks.h.', 'k.h.s.h.k.k.s.ss'], bass: 'gallop', arp: 'up', swing: 0,
  },
  space: {
    bpm: 118, root: 57, scale: 'lydian', chords: [0, 1, 5, 4], lead: { seed: 77, density: 0.45, wave: 'triangle' },
    drums: ['k...o...k.k.o...', 'k...o...k...o.oo'], bass: 'octave', arp: 'updown', swing: 0.06,
  },
  desert: {
    bpm: 132, root: 57, scale: 'phrygian', chords: [0, 1, 0, 6], lead: { seed: 31, density: 0.6, wave: 'pulse25' },
    drums: ['k..s..k.s.k.s...', 'k..s..k.s.k.sscc'], bass: 'gallop', arp: 'up', swing: 0.1,
  },
  train: {
    bpm: 172, root: 59, scale: 'mixolydian', chords: [0, 3, 6, 4], lead: { seed: 58, density: 0.62, wave: 'square' },
    drums: ['k.hsk.hsk.hsk.hs', 'k.hsk.hsk.hskkss'], bass: 'driving', arp: 'up', swing: 0,
  },
  volcano: {
    bpm: 150, root: 52, scale: 'harmonic', chords: [0, 5, 4, 0], lead: { seed: 13, density: 0.65, wave: 'saw' },
    drums: ['k.k.s..hk.k.s.hh', 'k.k.s..hkkk.s.ss'], bass: 'driving', arp: 'down', swing: 0,
  },
  sky: {
    bpm: 128, root: 65, scale: 'pentatonic', chords: [0, 3, 1, 4], lead: { seed: 64, density: 0.5, wave: 'triangle' },
    drums: ['k...s.h.k.h.s.h.', 'k...s.h.k.k.s.ho'], bass: 'walk', arp: 'updown', swing: 0.12,
  },
  frozen: {
    bpm: 120, root: 61, scale: 'minor', chords: [0, 5, 3, 4], lead: { seed: 88, density: 0.5, wave: 'pulse25' },
    drums: ['k.h.s.h.k.h.s.h.', 'k.h.s.h.k.k.s.hh'], bass: 'octave', arp: 'down', swing: 0.04,
  },
  factory: {
    bpm: 140, root: 54, scale: 'dorian', chords: [0, 0, 6, 5], lead: { seed: 45, density: 0.55, wave: 'square' },
    drums: ['kckckckcs.kcs.kc', 'kckckckcs.kcsscc'], bass: 'driving', arp: 'up', swing: 0,
  },
  graveyard: {
    bpm: 104, root: 50, scale: 'harmonic', chords: [0, 3, 4, 0], lead: { seed: 66, density: 0.45, wave: 'triangle' },
    drums: ['k..hs..hk..hs.hh', 'k..hs..hk.k.s.oo'], bass: 'walk', arp: 'down', swing: 0.18,
  },
  victory: {
    bpm: 132, root: 60, scale: 'major', chords: [0, 3, 4, 0], lead: { seed: 5, density: 0.8, wave: 'square' },
    drums: ['k.h.s.h.k.h.s.h.', 'k.h.s.h.k.s.s.s.'], bass: 'octave', arp: 'up', swing: 0, once: true,
  },
};

function rng(seed) {
  let s = seed * 9301 + 49297;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// Build the per-bar note data for a track once.
function compose(tr) {
  const scale = SCALES[tr.scale];
  const deg = (d) => {
    const o = Math.floor(d / scale.length);
    return scale[((d % scale.length) + scale.length) % scale.length] + 12 * o;
  };
  const r = rng(tr.lead.seed);
  // Melody: an A phrase (bars 1-4) and a B phrase that varies it; notes favour chord tones.
  const phrase = () => tr.chords.map((c) => {
    const steps = [];
    let cur = c + 7;
    for (let i = 0; i < 16; i++) {
      const strong = i % 4 === 0;
      if (r() > (strong ? 0.9 : tr.lead.density)) { steps.push(null); continue; }
      const move = strong ? [0, 2, 4][Math.floor(r() * 3)] + c + 7 - cur : Math.floor(r() * 5) - 2;
      cur = Math.max(c + 3, Math.min(c + 13, cur + move));
      steps.push({ n: tr.root + deg(cur), len: r() < 0.3 ? 2 : 1 });
    }
    return steps;
  });
  const a = phrase();
  const b = phrase();
  return { scale, deg, melody: [...a, ...a.map((bar, i) => (i % 2 ? b[i] : bar))] };
}

export class Music {
  constructor(ctx, dest, noiseBuf) {
    this.ctx = ctx;
    this.dest = dest;
    this.noiseBuf = noiseBuf;
    this.track = null;
    this.gain = null;
    this.timer = null;
    const real = new Float32Array(32), imag = new Float32Array(32);
    for (let n = 1; n < 32; n++) imag[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * 0.25); // 25% pulse
    this.pulse = ctx.createPeriodicWave(real, imag);
  }

  play(name) {
    if (this.track === name) return;
    const tr = TRACKS[name];
    this.stop();
    this.track = name;
    if (!tr) return;
    const ctx = this.ctx;
    this.gain = ctx.createGain();
    this.gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.gain.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 0.4);
    this.gain.connect(this.dest);
    this.song = { tr, ...compose(tr), step: 0, next: ctx.currentTime + 0.08 };
    this.timer = setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    if (this.gain) {
      const g = this.gain;
      g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
      setTimeout(() => g.disconnect(), 900);
    }
    this.gain = null;
    this.track = null;
  }

  schedule() {
    const s = this.song;
    const ctx = this.ctx;
    const sixteenth = 60 / s.tr.bpm / 4;
    while (s.next < ctx.currentTime + 0.12) {
      const bars = s.melody.length;
      if (s.tr.once && s.step >= bars * 16) { clearInterval(this.timer); return; }
      const swing = s.step % 2 ? s.tr.swing * sixteenth : 0;
      this.playStep(s, s.step, s.next + swing, sixteenth);
      s.step++;
      s.next += sixteenth;
    }
  }

  playStep(s, step, t, len) {
    const { tr } = s;
    const bar = Math.floor(step / 16) % s.melody.length;
    const i = step % 16;
    const chord = tr.chords[bar % tr.chords.length];
    const rootNote = tr.root + s.deg(chord);
    const intro = step < 32; // first two bars: drums + bass only, then everything

    const pattern = tr.drums[bar % tr.drums.length];
    const d = pattern[i];
    if (d === 'k') this.kick(t);
    if (d === 's' || d === 'c') this.snare(t, d === 'c');
    if (d === 'h' || d === 'o') this.hat(t, d === 'o');
    if ((bar % 8 === 7) && i >= 12) this.snare(t, false, 0.5); // fill into the loop

    // Bass
    const b = tr.bass;
    const bassNote = rootNote - 24;
    if (b === 'octave' && i % 2 === 0) this.note(t, bassNote + (i % 4 === 2 ? 12 : 0), len * 1.6, 'triangle', 0.32);
    if (b === 'gallop' && [0, 3, 4, 6, 8, 11, 12, 14].includes(i)) this.note(t, bassNote + (i === 14 ? 7 : 0), len * 1.2, 'square', 0.13);
    if (b === 'driving' && i % 2 === 0) this.note(t, bassNote, len * 1.4, 'sawtooth', 0.12, 900);
    if (b === 'walk' && i % 4 === 0) this.note(t, bassNote + [0, 4, 7, 9][i / 4], len * 3.5, 'triangle', 0.34);

    // Arpeggio of the chord (root, third, fifth, octave)
    if (!intro || step >= 16) {
      const tones = [0, 2, 4, 7].map((k) => tr.root + s.deg(chord + k));
      const order = tr.arp === 'down' ? [3, 2, 1, 0] : tr.arp === 'updown' ? [0, 1, 2, 3, 2, 1] : [0, 1, 2, 3];
      if (i % 2 === 1 || tr.bpm < 130) this.note(t, tones[order[step % order.length]] + 12, len * 0.9, this.pulse, 0.045, 3500);
    }

    // Lead melody
    if (!intro) {
      const n = s.melody[bar][i];
      if (n) {
        const wave = tr.lead.wave === 'pulse25' ? this.pulse : tr.lead.wave === 'saw' ? 'sawtooth' : tr.lead.wave;
        this.note(t, n.n, len * n.len * 0.95, wave, tr.lead.wave === 'saw' ? 0.05 : 0.075, 4200, true);
      }
    }
  }

  note(t, n, dur, wave, v, cutoff = 0, vibrato = false) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    if (typeof wave === 'string') o.type = wave; else o.setPeriodicWave(wave);
    o.frequency.setValueAtTime(midi(n), t);
    if (vibrato && dur > 0.15) {
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 6; lg.gain.value = midi(n) * 0.01;
      lfo.connect(lg).connect(o.frequency);
      lfo.start(t + 0.08); lfo.stop(t + dur);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.005);
    g.gain.setValueAtTime(v, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o.connect(g);
    if (cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = cutoff;
      node = g.connect(f);
    }
    node.connect(this.gain);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  kick(t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.75, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(this.gain);
    o.start(t); o.stop(t + 0.22);
  }

  noiseHit(t, { dur, v, type, f, q = 1 }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const fl = ctx.createBiquadFilter();
    fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl).connect(g).connect(this.gain);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.01);
  }

  snare(t, clap = false, k = 1) {
    this.noiseHit(t, { dur: clap ? 0.16 : 0.13, v: 0.32 * k, type: 'bandpass', f: clap ? 1500 : 2200, q: clap ? 1.5 : 0.7 });
    if (!clap) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
      g.gain.setValueAtTime(0.18 * k, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(g).connect(this.gain); o.start(t); o.stop(t + 0.12);
    }
  }

  hat(t, open) {
    this.noiseHit(t, { dur: open ? 0.14 : 0.035, v: open ? 0.09 : 0.07, type: 'highpass', f: 8000 });
  }
}
