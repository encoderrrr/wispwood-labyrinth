# wispwood-labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/encoderrrr/wispwood-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/encoderrrr/wispwood-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entry for the [make.fun "Make the best maze game" bounty](https://make.fun/bounty/best-maze-game-20261212-1200).

## The game

**Wispwood Labyrinth.** You are the lantern keeper's apprentice, sent
down into a hedge that grows five depths deep — the Moss Gate, Ember
Hollow, the Frost Vaults, Violet Deep and the Gilded Heart. Every depth
is a fresh procedurally grown maze (recursive backtracker, braided so
wrong turns become detours), and every run is **timed and counted**:
the ledger panel shows your clock against par, your steps as you walk
them, your score, hearts, lantern oil and breath.

The **map fills as you go** — the panel's chart only inks in corridors
your lantern has actually lit, with the keeper ringed in white, locked
gates and brass keys marked once seen, and a gold star where the way
out waits once you have glimpsed it. The **way out** itself is a gilded
portal under a beacon of light, signed WAY OUT, with a compass needle
riding your lantern's rim pointing home.

Depth, not just size: locked portcullis gates stand on the true route
and their brass keys hide in dead ends you must reach first; gems reward
the wrong turns; hooded wardens patrol the depths, catch your scent and
chase — a cold touch costs a heart and ten seconds. Lantern oil drains
as you walk, flasks refill it, and a Space-bar flare burns oil to flood
the map with light. Sprint on Shift while your breath lasts.

Three delves (Lantern Stroll, The Delve, Wispmare) scale maze size,
warden speed, hearts and score. Clear a depth for a full reckoning —
time vs par, steps, gems, map explored, hearts kept — then descend.

## Playing

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). No network requests, no build step, no external assets:
all art is canvas-drawn and all sound is synthesized WebAudio (wind in
the hedge tops, footsteps, gem chimes, creaking gates, fanfares).

- **WASD / arrows** walk · **click** a corridor to stroll there
- **Shift** sprint · **Space / F** lantern flare · **P / Esc** pause
- **R** regrow the depth · **M** mute · **1 / 2 / 3** pick a delve

## Layout

- `game/index.html`, `game/style.css` — the page shell
- `game/src/config.js` — depths, difficulties, palettes, scoring
- `game/src/maze.js` — procedural generation, BFS paths, layout of
  exit, gates, keys, gems, oil and warden anchors
- `game/src/main.js` — run state, movement and collision, wardens,
  pickups, gates, scoring, screens
- `game/src/render.js` — the maze, keeper and wardens, the filling
  map and ledger panel, menu / clear / victory / defeat screens
- `game/src/audio.js` — synthesized WebAudio soundscape and effects
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — frozen `?shot=` scenes for the screenshots
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output and writes `dossier.json` via `vendor/makefun-game.ts`
- `shot.mjs` — headless-Chromium screenshot and playtest driver
  (`node shot.mjs shots` / `node shot.mjs play`)

MIT licensed; see `LICENSE`.
