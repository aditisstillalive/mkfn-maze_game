# Lanternwick — a lantern maze

[![bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/aditisstillalive/mkfn-maze_game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/aditisstillalive/mkfn-maze_game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

An original maze game for the make.fun bounty "Make the best maze game".

![cover](screenshots/1-cover.jpg)

**Your light is your clock.** A lamplighter descends six seeded maze floors against one run clock.
Every step burns a drop of lantern oil, and the oil is also the radius of your light, so a wrong turn
costs you sight. Find the teal Wick Gate on each floor.

- **A map that fills as you go**: lit tiles are remembered in cool blue and inked onto the parchment
  map with your trail in red; the ledger counts what share of the floor you have charted.
- **A dead end you can feel coming**: frost creeps over the last tiles of every dead end, and on the
  early floors the lantern's flame leans with the draft toward the way out. Reach the bottom and a
  cold chime tells you how many steps it is back to the fork.
- **Tools that change the route**: *Ember* burns a cracked wall (glowing seams) and tells you how many
  steps the shortcut saved; *Flare* bursts overhead and maps a wide disc; *Wisp* flies the true path
  for 14 steps and leaves it traced.
- **Harder for a reason**: each floor is bigger, with less oil, more loops, and a new twist: oil runs
  thin, gloams (violet moths) drink your oil, loops mislead, gloams hunt your light, still air.
- **Timed and counted**: run clock, steps against par, snuffs, and three stars a floor (cleared,
  steps within par, time within par). Clearing a floor floods it with light and draws your path
  against the shortest way while the stars pop in one note at a time; the sixth shows the run's splits.

## Controls

| | |
|---|---|
| Arrows / WASD | move (hold to keep walking) |
| Click a mapped tile | walk there by the shortest mapped way |
| Right-click a cracked wall beside you, or Q | Ember |
| F / E | Flare / Wisp |
| Space / Enter / click | start, descend, resume |
| Esc or P | pause (R in pause: new run) · M mute |

## Running it

`game/` is static files with no build step and no network request: serve it with any static server
and open `game/index.html` in desktop Chrome. `?seed=N` fixes the mazes; `?shot=cover|tools|descent|finale`
stages the screenshot scenes from the real rules.

`MAKEFUN_OUTPUT_DIR=out node main.ts` copies the game and screenshots and writes `out/dossier.json`.

## Source layout

| file | job |
|---|---|
| `game/src/config.js` | every tunable number and the six-floor table |
| `game/src/maze-gen.js` | carves a floor: maze, loops, exit, flasks, frost, cracked walls |
| `game/src/pathfind.js` | distance fields and shortest paths |
| `game/src/visibility.js` | line of sight, the lantern's light, the seen map |
| `game/src/run.js` | the rules: movement, oil, flasks, exit, snuffs, splits and stars |
| `game/src/tools.js` | Ember, Flare and Wisp |
| `game/src/gloams.js` | the oil-drinking moths |
| `game/src/render-maze.js` | camera, lightmap and the maze view |
| `game/src/render-hud.js` | top bar and ledger: map, oil, tools, counts |
| `game/src/screens.js` | title, pause and results |
| `game/src/textures.js`, `sprites.js`, `particles.js`, `audio.js` | baked stone, figures, sparks, synthesized sound |
| `game/src/input.js`, `storage.js`, `shots.js`, `main.js` | input, best run, screenshot scenes, boot loop |

MIT licensed.
