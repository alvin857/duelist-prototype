// The game's two homes: the official website (the game server serves it) and the itch.io page
// (the static build, see .github/workflows/itch.yml). The main menu links each to the other.
export const SITE_URL = 'https://stickmen.party';
export const ITCH_URL = 'https://alvin857.itch.io/stickman';
// The community Discord server (v29), linked under the other two on the main menu.
export const DISCORD_URL = 'https://discord.gg/w9TQW377CB';

// Running inside itch.io's embed (its builds are served from *.itch.zone)?
export const onItch = () => /(^|\.)itch\.(zone|io)$/.test(location.hostname);
// The CrazyGames build (built with VITE_PORTAL=crazygames, see .github/workflows/itch.yml). Their
// rules: no links to a playable web version (stickmen.party) or to another portal (itch.io), and no
// outside payments; community links such as Discord are fine.
export const onCrazyGames = () => import.meta.env?.VITE_PORTAL === 'crazygames' || /(^|\.)crazygames\.[a-z.]+$/.test(location.hostname);
// Which build this is, for the admins' online counter.
export const siteName = () => (onCrazyGames() ? 'crazygames' : onItch() ? 'itch' : 'web');
