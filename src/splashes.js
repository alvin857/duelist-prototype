// Minecraft-style splash text: one of these is picked at random each time the main menu opens and
// shown under the "Stickmen Party" logo. Add a line to add a splash.
export const SPLASHES = [
  'Connect your account to get a time-limited cape!',
  'Our bots are super smart!',
  'Inspired by "Supreme Duelist Stickman"',
  'Have a inspired dad!',
  'Go outside...',
  'Jefferey was here',
  'Hello world!',
  'Plz host my game',
];

export const randomSplash = () => SPLASHES[Math.floor(Math.random() * SPLASHES.length)];
