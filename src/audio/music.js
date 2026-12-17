// Music: two tracks, MP3s in public/audio, one for the menus and one for battles. Each is decoded
// into memory and looped from there, which unlike an <audio> element loops with no gap.

const AUDIO_DIR = `${import.meta.env.BASE_URL}audio/`;

// gain evens out how loud the files are mastered (ingame.mp3 is about 10 dB louder).
// loopEnd is the last full bar in seconds: ingame.mp3 runs on a little past it.
export const TRACKS = {
  menu: { file: 'menus.mp3', gain: 0.7, loopEnd: 76.8 },
  battle: { file: 'ingame.mp3', gain: 0.22, loopEnd: 99.2 },
};

const bytes = new Map();
const decoded = new Map();

// Downloading needs no user gesture, so it can start with the page: sounds are ready for the first tap.
export function fetchAudio(file, opts) {
  if (!bytes.has(file)) bytes.set(file, fetch(AUDIO_DIR + file, opts).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(file)))));
  return bytes.get(file);
}

// An AudioBuffer for a file. A failed load is forgotten, so the next request tries again.
export function loadAudio(ctx, file) {
  if (!decoded.has(file)) {
    const buffer = fetchAudio(file).then((data) => new Promise((ok, fail) => ctx.decodeAudioData(data, ok, fail)));
    decoded.set(file, buffer);
    buffer.catch(() => decoded.delete(file)).finally(() => bytes.delete(file));
  }
  return decoded.get(file);
}

export class Music {
  constructor(ctx, dest) {
    this.ctx = ctx;
    this.dest = dest;
    this.track = null;
    this.gain = null;
    this.source = null;
  }

  play(name) {
    if (this.track === name) return;
    const tr = TRACKS[name];
    this.stop();
    if (!tr) return;
    this.track = name;
    loadAudio(this.ctx, tr.file).then(
      (buffer) => { if (this.track === name && !this.source) this.start(tr, buffer); },
      () => { if (this.track === name) this.track = null; }, // no music, but play() can retry
    );
  }

  start(tr, buffer) {
    const ctx = this.ctx;
    this.gain = ctx.createGain();
    this.gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.gain.gain.exponentialRampToValueAtTime(tr.gain, ctx.currentTime + 0.4);
    this.gain.connect(this.dest);
    this.source = ctx.createBufferSource();
    this.source.buffer = buffer;
    this.source.loop = true;
    this.source.loopEnd = tr.loopEnd;
    this.source.connect(this.gain);
    this.source.start();
  }

  stop() {
    if (this.source) {
      const g = this.gain;
      g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
      this.source.stop(this.ctx.currentTime + 0.9);
      setTimeout(() => g.disconnect(), 900);
    }
    this.gain = null;
    this.source = null;
    this.track = null;
  }
}
