// The game's two homes: the official website (the game server serves it) and the itch.io page
// (the static build, see .github/workflows/itch.yml). The main menu links each to the other.
export const SITE_URL = 'https://stickmen.party';
export const ITCH_URL = 'https://alvin857.itch.io/stickman';

// Running inside itch.io's embed (its builds are served from *.itch.zone)?
export const onItch = () => /(^|\.)itch\.(zone|io)$/.test(location.hostname);
