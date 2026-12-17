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
| Energy shield (hold) | S | ↓ |
| Aim | mouse | auto-aims at the nearest foe (↑ / ↓ tilt) |
| Primary attack | left click, F or J | `/` |
| Special | right click, E, G or K | `.` |

- Your weapon points where you aim. Left click makes one clear attack there; just touching someone
  with an idle weapon does nothing.
- Hold an attack button to keep attacking; a tap during a cooldown is remembered for a moment.
- Hold down for 0.9 s while on (or just off) the ground to raise an energy shield, as in the
  original's EnergyShield setting. The bubble moves with you and blocks enemy bodies, weapons and
  shots (your own attacks pass through). It shrinks with every hit, pops after about five, and
  breaks on its own after 3 s; the next one can be charged 3 s later.
  Settings → **Shield (hold down)** off brings back the original drop-to-crouch instead.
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

Open the address, go to **online** and enter a name. Then either:
- **Quick match:** puts you in an open public room (or opens one). It starts by itself 5 s after a
  second player arrives, and whoever got there first can also add CPUs and start early.
- **Create room:** share the 4-letter code, or use **copy link**, which opens straight into the
  room. The host picks the mode, arena, rounds, controls and CPU fighters, then presses **START**.

Everyone picks their own weapon, and changing it mid-match applies from the next round. If someone
disconnects, a CPU takes over their fighter. When a match is won, everyone gets a **rematch** vote:
once every player has voted the next match starts; after 30 s without that the room goes back to
the lobby (the host can also go straight there). Each player's ping shows in the lobby, and yours
in the top-right corner during a match.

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
- Browsers draw other fighters about 100 ms behind the newest snapshot and interpolate between
  snapshots (`src/net/client.js`); `src/net/protocol.js` defines the snapshot format.
- **Client-side prediction** (`src/net/predict.js`): your own fighter runs in a private physics
  world in the browser, so moving, jumping, aiming and melee swings respond instantly. Each input
  carries the prediction step it started on, each snapshot says which step the server has reached
  for you, and the difference is blended out (or snapped, after a teleport or a big launch). Hits,
  knockback and specials still come from the server. Add `?nopredict` to the address to compare.
- Names are sanitised, weapon, arena and setting values are validated, and clients that flood
  messages are disconnected.

## Weapons
All 67 weapons from the wiki's Weapons page (22 melee, 22 ranged, 23 special; Iron Hand is listed with the ranged weapons) are playable. Held weapons are drawn and collide 1.5× their prefab size (`WEAPON_SCALE`). Each
has two setups:
- **Arcade kit** (`src/game/weapons/arcade.js`), used by default:
  - A quick primary attack: a slash, thrust, jab, kick, lunge or the weapon's own normal shot.
  - The weapon's own wiki abilities on the special button. The next one is picked at random
    and shown in the bottom-left panel. Weapons the original fires in order (Portal Gun, Shovel,
    Dagger) keep their order, and Basketball still picks its move from the situation.
  - A few weapons with no ability got a special built from their own mechanics: Bomb (Mega Bomb),
    Kunai (Kunai Fan), Sniper (Recoil Blast) and Snowball (Snowman).
  - Some specials can be pressed again for a follow-up, and some weapons have combos (Weapon tricks, below).
  - Some kits add traits: Laser Sword deflects projectiles, Hammer and Shield take
    less knockback, and Sniper has a laser sight.
- **Classic** (`src/game/weapons/{melee,ranged,special}.js`), used with arcade controls off: the
  original one-button abilities from each weapon's wiki page, chosen at random, in a cycle, on a
  timer, by aim or by a condition (`src/game/abilities.js`).

Other weapon files:
- `src/game/fx.js`: the ability toolkit (projectiles, zones, barriers, tethers, summons, statuses)
- `src/game/weaponArt.js` / `src/game/fxArt.js`: procedural art for weapons and their effects
- `src/ui/LockerRoom.jsx`: the Weapons screen (menu → weapons), see below. `src/ui/Catalog.jsx`: the
  weapon detail popup used by the pickers and the shop
- `src/ui/AbilityBanner.jsx`: Pokémon-style move banners and the "X used Y!" dialog

Melee hit values are the APK's `CollisionWeapon` numbers wherever the hitbox name matches. Weapons
added after 4.0.5 (Nunchucks, Kunai, Snowball, Laptop, Football, Basketball, Thunderbolt, Anchor)
use tuned defaults. Ability timings come from the wiki where it states them. Iron Hand and Battle
Axe use the APK's `WeaponData` frame counts instead.

## Arenas
Nine arenas. Dojo follows the original game; the other eight have hazards
(`src/game/hazards.js`, art in `src/game/mapArt.js`). Every map is 40% wider than its base layout
(`WIDEN` in `arenas.js`; only sideways, since upper platforms sit near the top of a double jump),
so four fighters have room. Spawn spots are dealt out at random each round, so nobody keeps the
best spot for a whole match.

Every arena has an unseen **ceiling** (v37) above the highest view the camera can show (`ceilingY` in
`hazards.js`). Only fighters' bodies hit it; weapons and shots pass through. `ArenaRuntime.contain`
also puts back anyone who ends a step above it (teleports, portals, huge launches), on the server and
in online prediction.

| Arena | Hazards |
|---|---|
| Space Station | very low gravity (30%), satellites drifting up and down, a sliding solar panel, open space below |
| Desert Ruins | sandstorm gusts that push everyone sideways, crumbling sandstone, quicksand |
| Moving Train | fight on the carriage roofs; a headwind catches you mid-air and a low bridge sweeps over the train every 14 s (a warning sign flashes first) |
| Volcano | burning rocks rain down, crumbling ledges, lava |
| Sky Islands | floating islands bobbing up and down, a drifting cloud, a long fall |
| Frozen Peak | slippery ice everywhere, cracked ledges, freezing water |
| Factory | conveyor belts carrying you toward the middle, a piston lift, a crane hook, an acid vat |
| Graveyard | a rickety plank bridge over an open grave, lightning, fog |

Crumbling platforms shake once someone stands on them, drop away, and come back 6 s later.
**Sudden death** (Classic mode, every arena): from 60 s into a round the water / lava / void
rises, flooding the stage by 90 s, so long rounds always end.

## Game modes
Pick the mode on the match setup screen (or in the online lobby). **Classic** is the default.
- **Classic:** last one standing wins the round; first to the round target wins the match.
- **Gun Game:** everyone starts with the Gun and climbs a 10-weapon ladder (Gun, Bazooka,
  Crossbow, Bow, Plasma Guns, Kunai, Boomerang, Spear, Katana, Dagger). Every K.O. you score swaps
  you to the next weapon on the spot; knocking someone into the water within 5 s of hitting them
  counts. K.O.'d fighters respawn after 2 s, briefly invulnerable. A K.O. with the Dagger wins.

## Bots
The arcade bot (`src/game/ai.js`, rebuilt in v37) is made to beat people:
- It sees its foe a moment late (`react`) and carries their movement forward, so sudden turns fool it.
- It aims each shot with that shot's own speed and drop, ahead of a moving foe.
- It swings only when the blade will reach, then steps out or keeps pressing.
- It strafes while shooting, stays off ledges and jumps past you when cornered.
- It dodges shots, swings, bombs and dangerous ground, and finds routes between platforms (`nav.js`).

| Level | Reaction | Aim error |
|---|---|---|
| Easy | 0.32 s | up to 14° |
| Normal | 0.16 s | up to 5° |
| Hard | 0.06 s | up to 1.5° |

How it fights with each weapon is a 13-number policy, trained by `tools/train-bots.mjs`:

```
node tools/train-bots.mjs                      # all weapons, over an hour on 8 cores
node tools/train-bots.mjs --gens 9 --pop 5 --check 60   # a shorter run, about 45 min
node tools/train-bots.mjs --weapons sword,bow   # just some
```

For each weapon it plays the current best policy and a handful of mutations on identical seeded
matches, keeps whichever does better, and repeats. Two matches in three are against
`tools/humanBot.mjs`, a sparring partner that plays roughly like a person (late reactions, an unsteady
mouse, strafing, mashing). The result has to beat the untrained policy over fresh matches to be kept.
Results go to `src/game/botPolicy.js` (with a report in `tools/train-bots.last.json`).

Weapon damage multipliers (`POWER` in `weapons/arcade.js`) even out bot-vs-bot win rates.

## Party rules (arcade)
- **2–4 fighters**, free-for-all. In 1-player mode you choose 1–3 CPU opponents; online, rooms
  mix friends and CPUs.
- **Knockback grows as health drops** (launch × 1 + 3.5 × missing health), so early hits nudge
  and late hits send fighters flying; about half of all K.O.s are ring-outs.
- **Hitstun:** a launched fighter can't run, steer or jump for a moment (longer the harder the
  hit, up to 0.85 s), so launches carry instead of being braked away.
- Like Smash, projectiles launch less than melee hits (explosions 75%, other shots 42%) and cause
  half the hitstun, so ranged weapons can't simply keep melee fighters away.
- Melee damage scales with how fast the weapon is moving (× 0.5 to × 1.7).
- **Hit-stop:** big hits and knockouts freeze the action for a few frames.
- **Damage numbers** float up from each hit.
- **Crowd control is capped:** stuns last at most 1.2 s and binds 1.5 s.

## Sound, music and effects
- **Sounds:** most sounds are synthesized live with the Web Audio API (`src/audio/sound.js`), and
  panned by where they happen on screen. Menu presses, the Play button and winning a match use the
  files in `public/audio`.
  - Fights: whooshes from fast weapon swings, weapon clashes, a sound for each type of shot,
    explosions, jumps and double jumps, landings, special-move chimes pitched to the ability's
    colour, K.O.s, ring-out splashes and a crowd cheer on every ring-out.
  - Hits scale with damage and sound different by what landed them: blades ring, blunt weapons
    thud, energy weapons buzz, bullets crack, arrows / kunai / cards thwack, magic zaps.
  - Menus: a hover blip, plus READY / GO / round stings.
- **Music:** two looping tracks in `public/audio` (`src/audio/music.js`): one for every menu, one
  for battles. Settings has Music and Sound effects switches plus a volume for each.
- **Effects:**
  - Weapon swing trails, and sparkles on a weapon whose special is ready.
  - Streak, star and smoke particles, plus shockwave rings on big hits, specials and explosions.
  - Pop-up K.O.! and RING OUT! callouts, and a red pulse on low-health fighters.
  - Overhead HP bars (`src/render/hpBar.js`): the fill shifts from green through yellow to red,
    a hit flashes and shakes the bar and knocks chips off it, the lost chunk lingers pale and then
    drags down to the new HP, heals grow in smoothly, and the bar's frame pulses red below 25%.
  - Ambient particles in each arena: petals, stardust, blowing sand, train smoke, embers, clouds,
    snow, welding sparks and graveyard wisps.
  - Online, the server sends the same sound and particle events, so everyone sees and hears them.
- **Camera** (`src/game/camera.js`, in the spirit of Super Smash Bros.):
  - Frames every fighter plus where they're heading, zooming out fast when they spread apart and
    easing back in slowly; it stays inside the stage and snaps to the new spawns each round.
  - Big hits and K.O.s punch the zoom in toward the impact for a moment.
  - A ring-out into lava fires a burst of the fighter's colour in from the nearest screen edge;
    a fall into water is just the splash.
  - Fighters knocked out of view appear in a bubble at the screen edge, pointing toward them.
  - When one fighter is left, the camera eases in on the winner.
  - Fighters launched by a hard hit trail smoke.
- **Screens:** screen fade-ins, drifting menu stripes, sparring menu silhouettes, staggered tile
  and card entrances, a pulsing GO / START button, score pops and GG confetti. Motion is turned
  off when the system asks for reduced motion.

## Coins from bot matches
1-player matches pay coins only when the bot's weapon is set to Random (v37, `botIsRandom` in
`src/game/economy.js`); the match setup screen warns when it isn't. Gun Game deals its own weapons, so
it always pays. XP and quests don't depend on it.
The first such match also opens a popup (v37, `src/ui/NoCoins.jsx`; seen flag `seenNoCoins` in
localStorage) offering to make the bot random.

## Locker room (v37, the Weapons screen)
Three panels, edge to edge: a testing range, the bench (the weapon's moves) and the lockers.
- `src/game/range.js`: `Range`, an Engine with one endless round. A K.O. is timed and refilled, there
  is no sudden death, and it keeps the damage readout. `tryMove(i)` makes your fighter walk up, aim and
  use one move; `ab.force` picks which special fires. Its room is `RANGE` in `arenas.js`, kept out of
  `ARENAS` so it's never dealt in a match or accepted by the server (art: `range` in `mapArt.js`).
- `src/ui/LockerRoom.jsx`: runs it. The range only listens to the keys while it has the focus, which
  pointing at it gives. Locked weapons can be tested too. Equip sets your weapon for the next match
  and online (`netWeapon`).
- `src/ui/WeaponBrowser.jsx` / `lockers.css`: the locker wall, shared with the weapon picker and the
  shop. Its filters start shut in a drawer that slides open.

## Performance (v38)
Most of a frame is GPU time on high-resolution screens, and building geometry on slow processors.
- Map glows (`shadowBlur` in the vector layer, `src/render/pixi/vector.js`) are geometry, not blur
  filters: a gradient square for circles, a few fainter outlines for other shapes.
- The vector layers reuse scenery: shapes are collected each frame, and runs that haven't changed keep
  their Graphics (see Reuse in `vector.js`). The world layers are drawn without the camera, which their
  container has instead. Art that only scrolls should `ctx.translate` (like `ridge` in `mapArt.js`) so
  its points stay the same; changing shapes off the sides of the screen are skipped.
- Pixi picks joint and circle detail from a Graphics' own units: the `K` / `UNIT` scales (12–16) are
  smooth at any zoom, and higher ones only add triangles.
- The UI stage canvas (`src/ui/stage/stage.js`) covers only the plates' strip, the whole screen during a
  match call, and is hidden when empty: even a clear full-screen canvas costs GPU time.
- `src/render/autoRes.js`: automatic resolution, shared by every game view. It lowers the drawing
  resolution while frames run slow, and goes back if that doesn't help (slow processor, or a browser
  saving battery at 30 fps). Glows keep their size (`full` in `PixiGameRenderer.render`).
- Music: `prepareMusic` loads the battle track from the setup and online screens on. Both tracks are
  128 kbps MP3s; the 256 kbps ones are in git history before v38.

## Weapon tricks (v40)
35 of the original weapons had specials that were press-and-forget. `src/game/weapons/tricks.js` gives
each something to play for (arcade mode only; Classic controls keep the original abilities):
- **Second presses** (`openRecast` in `abilities.js`): a special's `fire()` returns `{ recast: { name, life,
  fire, … } }`, and pressing special again in that window does the follow-up. The HUD shows "Again! <name>"
  (`rn` in a snapshot). The cooldown counts from the first press. `bot()` says when a bot presses it.
  Flail (Wind-Up), Anchor (Drop Anchor, Chain Shield), Dagger, Sword, Bomb, Boomerang, Kunai, Harp,
  Guitar, Light Wheels, Magnet, Umbrella.
- **Combos** (`TRICKS`): passives built on the `step` / `onHurt` / `onDealt` / `damageMul` weapon hooks.
  Hit your own Pickaxe blocks, Ice Mountain or turret; blow your own Tornado; Fission; Wet Paint; Deep
  Freeze; Riposte; Reaper; Conductor; Flow; Joust; One-Two.
- Others scale with how well they're used (Axe Crash, Gyra-Smash, Flying Kick, Katana Dash, Arrow Rain,
  Flash) or change how specials come up (Gauntlet: five stones, then The Snap).
- A heavy weapon whirled by the ragdoll's arm (status `spin`) catches on the floor and thrashes. Move a
  projectile round the fighter instead, as `windUp` does.
- A tether coloured `CHAIN` (`fx.js`) is drawn as chain links.

## Tavern and quests (v40, the Quests screen)
The market street's room, indoors: The Crooked Lantern.
- `src/game/quests.js`: the pool. Each board is dealt one note from each of its four lists (`POOL`), and every
  note in a list pays the same, so the totals stay 500 a day and 2,500 a week. Notes with `needs` only go to
  those who own the weapon. Add a quest by adding a line to a list.
- **Feats:** quests that ask for something done in a match use `engine.feat(fighter, ...kinds)`: `cat:melee`,
  `with:<weapon>`, `ringOuts`, `airKos`, `lowKos`, `flawless`, and `trick` / `trick:<which>` (every second press counts
  by itself in `abilities.js`; combos call it in `weapons/tricks.js`). Online the server moves them to the account
  as they happen (`takeFeats`); a 1-player match sends them with `match/end`, capped by `cleanFeats`.
- **Server** (`u.quests[kind]`: `deal`, `claimed`, counts per kind; `u.tale`): `/api/quests/swap` (one a day, either board),
  `/api/quests/chest` (all four dailies claimed: a classic weapon, or `CHEST_COINS` if they own every one),
  `/api/quests/tale` (next chapter; the last gives `lanternCharm`). Counts run from the start of the period, so a
  swapped-in note starts with what you've already done.
- **Room:** `src/game/tavern.js` (`Tavern`, a `Bazaar`), art in `tavernArt.js`. The notes, lanterns, chest, posters and
  fire show how your quests stand: `src/ui/tavernBits.js` paints them as cutouts. `Crowd` takes `keepers`.
- **Light:** the scenery is drawn once with no light in it. Glows, moonlight, dust and sparks are additive cutouts
  (`add`, `a`) placed last by `Tavern.shine`, so they flicker for next to nothing and batch together. Low Visual
  effects leaves them out; reduced motion holds them still. `CANDLES` lists every flame.
- `src/ui/Quests.jsx` / `tavern.css`: the screen.

## Market street (v39, the Shop screen)
The locker room's layout for the shop: a street with a stall for each part of it. The player Market is
one of them (there's no separate Market screen; the main menu's icon opens the Shop there).
- `src/game/bazaar.js`: `Bazaar`, a `Fitting` whose room is a street (`street()` in `arenas.js`, art in
  `streetArt.js`). `goTo(key)` runs to a stall; `onArrive` says you walked to one. Without the coin stall
  on CrazyGames.
- `src/ui/crowd.js`: shoppers and stallkeepers. Each is drawn once as a strip of walking frames, then
  shown as a `cutout` (a flat picture: `drawCutouts` in `render.js`, `pixi/cutouts.js`), with no physics.
- Cheap on purpose: `still` art is drawn once (`PixiGameRenderer.vector`); while `resting` nothing is
  simulated and the picture updates at 30 fps; `RoomView` stops off the screen or when `paused`.
- What moves (v40): `Bazaar.decor` places smoke, pigeons, falling leaves and the lamps' light over the still
  street, where `hangings()` in `streetArt.js` says. `src/ui/streetBits.js` paints them (`bits.js` has the
  helpers it shares with the tavern). Low Visual effects has no light; reduced motion holds it all still.
- Winter (v40): `winter()` in `src/game/season.js` (December to February, by the player's clock) puts snow, fairy
  lights, a snowman and a fir tree on the street, snowflakes for leaves, and scarves on the crowd. The rest of
  the year it goes back to the usual street by itself.
- Crates and wheels: `src/ui/prizeArt.js` paints them in parts (lid, front, inside; disc, rim, pointer),
  for the cards' still pictures and for the openings. `prizeScene.js` plays those in PixiJS
  (`crateScene`, `wheelScene`), with one small renderer shared by all, running only while one is open.
  `prizes.jsx` is the stage; with reduced motion, or if the scene fails, it just shows the prize.
- `src/ui/Shop.jsx` / `bazaar.css`: the screen. `Market.jsx` has the Market stall's panels.

## Fitting room (v37, the Skins screen)
The locker room's layout for cosmetics: a fitting room, the outfit's slots, the wardrobe.
- `src/game/fitting.js`: `Fitting`, an Engine with one fighter and no rounds (`endless`). `showOff(slot)`
  demonstrates a piece. Its room is
  `FITTING` in `arenas.js` (art: `fitting` in `mapArt.js`, a plain grey grid), not in `ARENAS`.
  Standing still, the fighter is drawn posed on one spot by `dress(view)` (the physics body twitches
  and creeps), and `cameraFocus()` points the camera there.
- Camera (`src/game/camera.js`, every match too): smoothed look-ahead speed, a small dead zone and
  critically damped springs, because a balancing body changes direction several times a second.
- `src/ui/Wardrobe.jsx` / `wardrobe.css`: the screen. `tried` holds what's being tried on, over the
  account's outfit; nothing is saved until Equip. `Skins.jsx` keeps the cosmetic card and details popup
  the shop and market use.
- Shared with the locker room: `RoomView.jsx` (runs a live room in a menu) and `FilterBar.jsx` (search
  and the sliding filter drawer).

## Live preview setup screens (v37, experimental)
Match setup, the online menu and the lobby with a live match preview across the whole top of the
screen, the title, arena and fighters written over it and the options in a panel below. Settings →
Video → "Live preview setup screens" (`LiveSetup`, on by default); off brings back the plain screens.
- `src/ui/live/LiveScreen.jsx`: the layout, arena picker, weapon buttons and Demo, styled by
  `live.css` (`.lv-*`) on top of the usual `.sl-*` buttons. Demo runs a CPU match with the picked
  weapons and arena; touch devices, reduced motion and the static menu background get a still arena.
- `LiveSetup.jsx`, `LiveOnline.jsx`: faces only. `Setup.jsx` and `Online.jsx` still own the state,
  rules and popups for both looks, so a new option has to be added to both.

## Levels and profiles
- **Levels** (`src/game/levels.js`): K.O.s (20 XP), wins (60 XP) and matches of 20 s or more
  (10 XP) earn XP, in 1-player games (scaled by CPU difficulty) and online. Instant KO games give
  none. Each level needs 12% more XP than the one before (100 XP for level 2), up to level 100.
  Accounts from before levels start with 20 XP per K.O. they already had. No level rewards yet:
  the Profile tab's rewards track shows the milestones (every 5 levels) where they'll be claimed.
- **Profile pictures** (`src/game/avatars.js`): twelve drawn faces every account owns, worn as
  `looks.avatar`. Shown on the in-game fighter plate (the weapon's name sits under the player's
  name), in online lobbies, on the main menu's account button and on profiles. CPUs get the robot.
- **Account page** (the account button on the main menu): nearly full screen, with a Profile tab
  (level and XP, rewards track, profile picture, lifetime stats, favourite weapon, event K.O.s such
  as Halloween 2026) and an Account tab (coins, sign-in methods, password and account management).
- **Leaderboard:** a Level board joins K.O.s, weapons and coins; tap any player for their profile
  (`GET /api/profile?name=`).
- Player names are 3–15 characters (online names too).
- **Name filter** (`src/game/profanity.js`): new account names (password or Google sign-up) and
  online room names are checked for profanity and slurs, including spaced-out, repeated-letter and
  look-alike spellings ("f_u_c_k", "sh1t", "shiiit"). Short words that hide inside ordinary ones
  ("ass" in "Assassin") are only blocked as a separate part of the name. A blocked account name is
  refused; a blocked online name becomes "Player".

## Friends (v30)
- **Friends** (`src/ui/Friends.jsx`, `src/account/friends.js`): add a player by name (Friends tile
  on the main menu) or with the Add friend button on anyone's leaderboard profile. Requests go
  both ways (Requests tab, with a red count on the Friends tile); adding someone who already asked
  you accepts at once. Up to 100 friends and 50 waiting requests. Using an invite code makes the
  two players friends.
- **Status:** each friend shows as in an online lobby (with a **Join** button straight into their
  room), in an online match, online (signed in with the game open in the last 2 minutes; the
  client polls `GET /api/friends` every 45 s) or offline. The game server reports rooms to the
  account server (`setRoomLookup`).
- **Room invites:** the online lobby lists your friends with an **Invite** button (and **Invite
  all online**). The friend gets a "Join me!" card (bottom left, on every screen but matches and
  online play) with a Join button straight into the room. Invites live in the account server's
  memory for 3 minutes and disappear when the room starts or closes; the client polls every 20 s.
- **Lobby visibility:** Public (Open lobbies, for everyone), Friends (listed for the friends of
  anyone in the room, and joinable from their friends list) or Private (code only). The lobby
  browser shows **Friends' lobbies** first (`GET /api/lobbies` with a sign-in token adds `friends`).
- **Profiles** show a player's friends (count, and the top 24 by level); tap one to open their
  profile.
- **Leaderboard:** an Everyone / Friends switch ranks you among your friends on every board
  (`friendBoards` from `GET /api/leaderboard`).
- API: `GET /api/friends`, `POST /api/friends/{add,accept,decline,cancel,remove,invite,dismiss}`
  `{ name }` (invite also takes `{ all: true }`).

## Party & Seasons (v31)
- **Teams 2v2** (online mode `teams`; `Engine({ teams: true })`, roster `team` 0 / 1): two sides of
  up to two, coloured by side (`TEAM_COLORS`). Teammates can't damage each other (`allied()` covers
  teammates; `damage` / `execute` / melee contacts skip allies), bots target only foes, each side
  spawns together. A round ends when one side is left and every member of it scores; the `ko` event
  carries `team` / `matchTeam`. Teammates show an **ALLY** chip over their heads.
- **Parties:** in a Teams room the host's **Find opponents** (`{ t: 'queue' }`) puts the party (up
  to 2) on one side and either moves it into a waiting 2v2 room with a free side or opens the room
  to **2v2 Quick match** (`{ t: 'quick', teams: true }`). 2v2 quick rooms start once full, or 25 s
  after two players are in, with CPUs filling the gaps. Wins pay every member of the winning side.
- **Ranked seasons** (`src/game/seasons.js`): 8-week seasons from 1 Nov 2026. Online matches with
  at least two human players (one per side in Teams), not Instant KO, change RP: +20 a win (+5 per
  extra human beaten), −5 / −12 / −18 a loss by tier. Tiers Bronze 0, Silver 300, Gold 700,
  Platinum 1200, Diamond 1800, Champion 2600. Reaching Silver / Gold gives that season's Medal charm
  / Cape (only during the season). RP resets each season; past peaks are kept on the profile. The
  leaderboard has a Ranked board; players get `{ t: 'ranked' }` after a rated match.
- **Spectating:** friends in a match get a **Watch** button (`{ t: 'watch', code }`); watchers get
  the snapshots without a slot (`you: -1`) and take free places when the room returns to its lobby.
- **Quick-chat** (`src/game/quickchat.js`): 12 preset phrases (`{ t: 'chat', i }`, one per 1.2 s) in
  lobbies (with bubbles by the sender), in matches (💬 button, feed on the left) and on the results.
- **Block / report:** profile buttons. Blocked players can't friend, invite, join, watch or
  quick-chat you (`blocks()`); reports go to `REPORTS_FILE` (default `reports.jsonl` next to the
  accounts file), one per player per day, 10 a day. Friends → Blocked lists and unblocks.
- **Gifts:** a shop cosmetic's details have **Gift to a friend** (`/api/gift/check`, `/api/gift`);
  the friend gets a gift card on the menus (`friendsView().gifts`, cleared by `/api/gift/seen`).
- **New cosmetic slots:** `emote` (T in a match, or the 💬 touch button; a bubble over your head,
  sent online as the `ec` press counter), `pose` (the winners strike it on the results screen;
  `LookPreview` poses), `finisher` (a burst where your K.O.s land, from engine effects so it shows
  online too). Plus charms: Lucky Star, Skull, Lucky Dice, Tiny Sword, Bell, Four-Leaf Clover and
  the Streak Flame. The GG emote is free for every account.
- **Achievements** (`src/game/achievements.js`): 19 badges on the profile, worked out from the
  account (new tracking: flawless rounds, Teams wins, gifts, weapons won with).
- **Login streak:** Quests → Daily: claim once a day (`/api/streak/claim`) for 50 → 500 coins over a
  week; the first 7-day streak gives the Streak Flame charm.
- **Friend quests** (in the pool since v40): daily "Invite a friend into your online room", weekly "Win 3 online Teams
  matches with a friend on your team".

## Polls (v32)
- **Polls** (`src/game/polls.js`, `src/ui/Polls.jsx`, `src/account/polls.js`): limited-time community
  polls. While one is open, a purple **Poll** tile sits under the Season tile in the main menu's
  phone (with a ! until you've voted, and the time left); it disappears when no poll is open, and
  comes back with the next one (add it to the top of `POLLS`).
- The Polls screen: **Current** polls (time left, a vote on each option; results show once you've
  voted, and you can change your vote until the poll ends) and **Past polls** (final results and the
  winner), plus a Discord card ("Join the discord community to impact the game!").
- Votes live in the accounts file (`db.polls[pollId][accountKey]`). API: `GET /api/polls`,
  `POST /api/polls/vote { id, option }` (signed in, while the poll is open).
- First poll: "What do you want to see next?" (17–24 November 2026).

## Phone menu (v30, experimental)
- On screens at least 901 × 600, the main menu's Menus panel is a phone: bezel, side buttons,
  status bar (live clock, signal, wifi, battery, a camera island) and a home bar. A stickman holds
  it from below: one thick arm runs straight down from behind the phone, so only the arm shows under
  it. The arm is drawn in a fixed layer behind the menu, measured to the phone's column, and shares
  its animations: it rises in, sways slowly and slightly from side to side, and dips while a button
  is pressed.
  Settings → Video → **Phone menu** turns it off.

## Community (v29)
- **Discord:** the main menu links the server (`DISCORD_URL` in `src/site.js`) under stickmen.party
  and itch.io.
- **Invite a Friend** (`src/game/invites.js`): every account gets a 6-character invite code, shown
  on the Account tab with a copy / share link (`stickmen.party/?invite=CODE`, which opens the
  account page and uses the code once the player signs in). A player below level 10 can enter one
  friend's code (`POST /api/invite/redeem`). When both reach level 10 they each get 1,000 coins and
  the Friendship Charm, paid by the server the next time either account is looked at.
- **Charms:** a new cosmetic slot. A charm hangs from the front of the hip on a short, barely damped
  rope (`ROPES.charm` in `src/game/cosmetics/draw.js`), so it swings as the fighter moves.
- **Server Booster Cape:** account names listed in `server/boosters.json` (re-read every 30 s,
  or `BOOSTERS_FILE`) own the cape; it's taken back when a name leaves the list.

## UI
Screens are redrawn after reference images on the Supreme Duelist community wiki
(supreme-duelist-community-wiki.fandom.com): the main menu, the weapon and map selection cards,
the in-game HUD and the "GG" end screen. Everything is drawn with SVG, CSS and canvas, and no wiki
or game images are bundled. Where a screen matched a class recovered from the APK, it follows that
class's fields: `MenuManager` (weaponGchild/Dchild, dice, toggleCheck, mapRandButton, boutonGo),
`ParamManager` (settings cards) and `GameBegin`/`ReadyGo` (READY → GO!). The main menu plays a
live CPU-vs-CPU match (random weapons and arenas, muted) behind its buttons; Settings →
**Classic menu** brings back the sparring silhouettes instead.

## Physics
Movement is ported from the game's own code (see `docs/physics-decompiled.md`):
- The joystick drags only the hand tip, and the body is towed through the arm.
- The torso is held upright by a rotation-setting balancer.
- Thighs scissor at 700°/s against their hip limits, and grounded feet push up.
- Jumps charge while you hold up (0.6 s by default), then fire a 175 impulse.
- Pulling down drops into a loose crouch (with the shield setting off), or charges the energy
  shield (`PlayerAbility`: 45 steps below −0.8 while `ColTime` ≥ 46, `sizeMax` 4.4; the original
  bubble stays where it was cast for 400 steps, the arcade one follows you for 3 s).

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

## Garden set (v37)
Seed, Pitchfork, Rake, Carrot, Tomato and Vines, plus the reworked Shovel (which is still a Classic
weapon too, so it belongs to both sets). They share **tilled soil**, left by the Shovel's Dirt Heave
and Burrow and the Rake's Till: for 8 s it heals the side that made it 1 HP/s (beds don't stack),
makes plants used on it stronger (Seed's plants, Uproot, Strangleroot) and ripens Tomatoes twice as
fast. The rules are in `src/game/weapons/garden.js`.

## Move building blocks (v37)
- `drive` (`fx.js`): a guided dash. It steers toward the aim, stops on jump, walls, stuns and ledges
  with nothing beyond, and brakes at the end.
- `trackStrike` (`olympus.js`): a mark that follows its target, locks, then strikes (Skyfall, Uproot).
- `steerVelocity` (`stickman.js`): moves a whole fighter without flattening their limbs' own motion;
  use it instead of `setVelocity` for anything that runs every step.
- `drivePogo` (`stickman.js`): the Shovel Drop bounce, run in `control` so it's predicted online.
- `beginAttack` (`stickman.js`) + `stepAttacks` (`engine.js`): every melee left click. The weapon's
  blade is swept between steps during the strike part of the motion and hits each enemy once, for
  `hit.damage × PARTY.swingMul × meleeMul` (thrusts: `damage × projMul`). The Circular Saw bites again
  every 5 steps; chained weapons hit with the head. Swing speed doesn't matter.
- `setRiding` / `stepRide` (`stickman.js`): the Hoverboard under its rider's feet.
- `dmgs` on a move (`damage.js`): its damage line worked out from the balance numbers, so the
  Weapons screen can't go stale when they change. Use it instead of a typed `dmg` when a move scales.
- `harmless: true` on a projectile (`fx.js`): drawn only, never hits.
- `armEase` (`stickman.js`): the hand's drive lets up while the arm's joints are strained.

## Layout
- `src/game/constants.js`: world, rig, arcade-control and party-rule constants
- `src/game/weapons/`: the 67 weapons (`melee.js`, `ranged.js`, `special.js`), their arcade kits
  (`arcade.js`) and hitbox helpers (`shapes.js`)
- `src/game/weapons/{bloodlust,olympus,garden}.js`: the weapon sets added since (held art in
  `weaponArt<Set>.js`, effect art in `fxArt<Set>.js`)
- `src/game/stickman.js`: ragdoll construction, balance, legs, both control modes, statuses
- `src/game/engine.js`: world, contacts and damage, party rules, rounds for 2–4 fighters, camera
- `src/game/ai.js`: classic bot (rebuilt from BotAi field names) and the arcade bot
- `src/game/botPolicy.js`: trained per-weapon arcade bot policies (`tools/train-bots.mjs`)
- `src/game/modes.js`: game modes (Classic, Gun Game) and the Gun Game ladder
- `src/game/input.js`: keyboard, mouse and touch input
- `src/game/render.js`: canvas drawing
- `src/GameCanvas.jsx`: fixed-timestep loop (physics at 50 Hz, rendering at display rate)
- `src/game/arenas.js`: the nine arena layouts, with 4 spawn points each
- `src/game/hazards.js`: arena mechanics (moving / crumbling platforms, belts, ice, wind, the low
  bridge, lava rocks, sudden death), shared by the engine, online clients and prediction
- `src/game/mapArt.js`: art for the eight hazard arenas
- `src/audio/`: sound effects and the music player
- `src/net/`: snapshot protocol, browser client and client-side prediction for online play
- `server/server.js`: static file server, rooms and the authoritative match loop
- `src/ui/`: MainMenu, Setup, Settings, Online (lobby), Hud, Joystick, LockerRoom, Catalog, icons, previews
- `src/App.jsx`: screen flow and saved preferences
