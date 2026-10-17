import { sfx } from './sound.js';

// Plays the sound events an Engine / RemoteWorld queued this frame, panned by screen position.
export function drainSounds(world) {
  const cam = world.camera;
  for (const ev of world.sounds.splice(0)) {
    const pan = cam?.span ? ((ev.x ?? cam.x) - cam.x) / (cam.span * 0.5) : 0;
    sfx(ev, pan * 0.8);
  }
}
