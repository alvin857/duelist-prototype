# Duelist Prototype

A React + Canvas + planck.js (Box2D) prototype rebuilt from a static analysis of the
Supreme Duelist Stickman 4.0.5 APK (`com.Neurononfire.SupremeDuelist`), with online multiplayer
for up to 4 fighters.

```
npm install
npm run dev          # local play at http://localhost:5173
```

## Controls (arcade, the default)
| | Player 1 | Player 2 (same keyboard) |
|---|---|---|
| Move | A / D | ← / → |
| Jump (double jump) | W or Space | ↑ |
| Drop | S | ↓ |
| Aim | mouse | auto-aims at the nearest foe (↑ / ↓ tilt) |
| Primary attack | left click, F or J | `/` |
| Special | right click, E, G or K | `.` |

- Your weapon points where you aim, so flicking the mouse swings it, and faster swings hit harder.
- Hold an attack button to keep attacking; a tap during a cooldown is remembered for a moment.
- On touch screens, the left stick moves (push up to jump) and the right stick aims and attacks.
  Tapping the right stick attacks the nearest foe, and ★ is the special.
- Settings → **Arcade controls** off switches to the classic decompiled controller. In that mode,
  the stick drags the weapon hand, holding up charges a jump, and one button fires the ability.

## Online multiplayer
One person runs the server and everyone else plays in their browser; nobody else installs
anything.

```
npm run host         # builds the game, then serves it + the game server on port 8787
PORT=3000 npm run host
```

Open the address, go to **online**, enter a name and press **create room**. Then share the
4-letter code, or use **copy link**, which opens straight into the room. The host picks the arena,
rounds, controls and CPU fighters, then presses **START**. Everyone picks their own weapon, and
changing it mid-match applies from the next round. If someone disconnects, a CPU takes over their
fighter.

How your friends reach the server:
- **Same Wi-Fi / LAN:** give them `http://<your-computer's-LAN-IP>:8787`. On macOS, find the IP in
  System Settings → Wi-Fi → Details, or run `ipconfig getifaddr en0`.
- **Over the internet, quickest:** run a tunnel next to `npm run host`. For example
  `cloudflared tunnel --url http://localhost:8787` (free, no account needed) or
  `ngrok http 8787`. Share the `https://…` address it prints; WebSockets work through both.
- **Port forwarding:** forward TCP 8787 on your router to your computer and share
  `http://<your-public-IP>:8787`.
- **Always-on free host:** deploy the repo to Render or Fly.io as a Node web service. Use
  build command `npm install && npm run build`, start command `npm run server`, and set the
  `PORT` that service provides.

During development, run `npm run server` in one terminal and `npm run dev` in another; Vite
proxies `/ws` to port 8787.

The server (`server/server.js`):
- It runs each room's match authoritatively at 50 Hz and sends snapshots at 25 Hz, about 1.3 KB
  each before compression.
- Browsers draw about 100 ms behind the newest snapshot and interpolate between snapshots
  (`src/net/client.js`); `src/net/protocol.js` defines the snapshot format.
- Names are sanitised, weapon, arena and setting values are validated, and clients that flood
  messages are disconnected.

## Weapons
All 67 weapons from the wiki's Weapons page (23 melee, 21 ranged, 23 special) are playable. Each
has two setups:
- **Arcade kit** (`src/game/weapons/arcade.js`), used by default:
  - A quick primary attack: a slash, thrust, jab, kick, lunge or the weapon's own normal shot.
  - The weapon's own wiki abilities on the special button. They fire in a fixed rotation, with the
    next one shown in the bottom-left panel, instead of at random.
  - A few weapons with no ability got a special built from their own mechanics: Bomb (Mega Bomb),
    Kunai (Kunai Fan), Sniper (Recoil Blast) and Snowball (Snowman).
  - Some kits add traits: Laser Sword and Dual Saber deflect projectiles, Hammer and Shield take
    less knockback, and Sniper has a laser sight.
- **Classic** (`src/game/weapons/{melee,ranged,special}.js`), used with arcade controls off: the
  original one-button abilities from each weapon's wiki page, chosen at random, in a cycle, on a
  timer, by aim or by a condition (`src/game/abilities.js`).

Other weapon files:
- `src/game/fx.js`: the ability toolkit (projectiles, zones, barriers, tethers, summons, statuses)
- `src/game/weaponArt.js` / `src/game/fxArt.js`: procedural art for weapons and their effects
- `src/ui/Catalog.jsx`: the weapon catalog (menu → weapons), with arcade and classic moves on
  separate tabs
- `src/ui/AbilityBanner.jsx`: Pokémon-style move banners and the "X used Y!" dialog

Melee hit values are the APK's `CollisionWeapon` numbers wherever the hitbox name matches. Weapons
added after 4.0.5 (Nunchucks, Kunai, Snowball, Laptop, Football, Basketball, Thunderbolt, Anchor)
use tuned defaults. Ability timings come from the wiki where it states them. Iron Hand and Battle
Axe use the APK's `WeaponData` frame counts instead.

## Party rules (arcade)
- **2–4 fighters**, free-for-all. In 1-player mode you choose 1–3 CPU opponents; online, rooms
  mix friends and CPUs.
- **Knockback grows as health drops** (× 1 + 1.2 × missing health), so most fights end with
  someone knocked into the water or lava.
- Melee damage scales with how fast the weapon is moving (× 0.5 to × 1.7).
- **Hit-stop:** big hits and knockouts freeze the action for a few frames.
- **Damage numbers** float up from each hit.
- **Crowd control is capped:** stuns last at most 1.2 s and binds 1.5 s.

## UI
Screens are redrawn after reference images on the Supreme Duelist community wiki
(supreme-duelist-community-wiki.fandom.com): the main menu, the weapon and map selection cards,
the in-game HUD and the "GG" end screen. Everything is drawn with SVG, CSS and canvas, and no wiki
or game images are bundled. Where a screen matched a class recovered from the APK, it follows that
class's fields: `MenuManager` (weaponGchild/Dchild, dice, toggleCheck, mapRandButton, boutonGo),
`ParamManager` (settings cards), `GameBegin`/`ReadyGo` (READY → GO!) and `StickmanManag`
(win streak).

## Physics
Movement is ported from the game's own code (see `docs/physics-decompiled.md`):
- The joystick drags only the hand tip, and the body is towed through the arm.
- The torso is held upright by a rotation-setting balancer.
- Thighs scissor at 700°/s against their hip limits, and grounded feet push up.
- Jumps charge while you hold up (0.6 s by default), then fire a 175 impulse.
- Pulling down drops into a loose crouch.

Fighters run at the game's own physics scale, and they look half size because arenas and the
camera use `ARENA_SCALE = 2`. The scripts that recovered all this are in `tools/il2cpp`.

## Why planck.js
The original runs on Unity's Physics2D, which is Box2D. Because planck is a Box2D port, the
recovered rig (masses, hinge limits, gravity scale, 50 Hz step, 7/3 solver iterations) carries
over without being converted to another physics model.

## Evidence levels
Every constant in `src/game/constants.js` and the weapon files is tagged:

- **[PROVEN]**: read directly from shipped files: `data.unity3d` (Physics2DSettings,
  TimeManager, the `Player1Network` prefab's Rigidbody2D, HingeJoint2D and colliders), the
  `weapongroup` Addressables bundle (CollisionWeapon / WeaponData values), and
  `global-metadata.dat` (class and field names).
- **[INFERRED]**: suggested by names or units but not confirmed by code, e.g. HP is
  normalised to 1, TimeReCollision is measured in fixed steps, and BotAi uses ground and lava raycasts.
- **[TUNED]**: prototype choices standing in for logic in `libil2cpp.so` that was not
  decompiled, e.g. movement forces, balance torques, knockback scale and AI decisions.

## Layout
- `src/game/constants.js`: world, rig, arcade-control and party-rule constants
- `src/game/weapons/`: the 67 weapons (`melee.js`, `ranged.js`, `special.js`), their arcade kits
  (`arcade.js`) and hitbox helpers (`shapes.js`)
- `src/game/stickman.js`: ragdoll construction, balance, legs, both control modes, statuses
- `src/game/engine.js`: world, contacts and damage, party rules, rounds for 2–4 fighters, camera
- `src/game/ai.js`: classic bot (rebuilt from BotAi field names) and the arcade bot
- `src/game/input.js`: keyboard, mouse and touch input
- `src/game/render.js`: canvas drawing
- `src/GameCanvas.jsx`: fixed-timestep loop (physics at 50 Hz, rendering at display rate)
- `src/game/arenas.js`: Dojo, Seaport, Neon and Training layouts, with 4 spawn points each
- `src/net/`: snapshot protocol and browser client for online play
- `server/server.js`: static file server, rooms and the authoritative match loop
- `src/ui/`: MainMenu, Setup, Settings, Online (lobby), Hud, Joystick, Catalog, icons, previews
- `src/App.jsx`: screen flow and saved preferences
