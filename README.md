# Derby Senja

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/aanyansat-bot/derby-senja/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/aanyansat-bot/derby-senja/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Derby Senja** is an original 2D top-down arcade soccer game: Senja FC
(sunset red-orange) against Ombak FC (ocean blue), 5-a-side on a striped
pitch at dusk, two minutes on the clock that read as a full 90-minute derby.

## How to play

Open `game/index.html` from any static server — no build step, no network,
no libraries. For local play:

```sh
node serve.ts
# then open http://localhost:8080
```

| Key | Action |
| --- | --- |
| WASD / arrows | Move your ringed shirt |
| Shift | Sprint (drains stamina; it regrows when you stop) |
| Space | Shoot at goal — click to aim at a height first |
| X | Pass to the best-placed team-mate |
| Tab | Switch to the next-nearest outfield shirt |
| Click a team-mate | Pick them |
| P | Pause |
| M | Mute |

## What is in the game

- A marked pitch: boundary, halfway line, centre circle, penalty boxes,
  goal areas, corner arcs, and two goals with nets.
- Two 5-a-side teams (4 outfield + goalkeeper each), a ball, a scoreboard
  (SEN x – x OMB), a match clock counting down from 02:00 plus a 1'–90'
  match minute, and a match that ends at full time with a result screen
  (score, shots / passes / saves, goal log, play again).
- Ball physics: friction, wall bounces on all four sides except the goal
  mouths, shots that rise off the grass with a shadow that stays on it.
- Possession: slow low balls are trapped, the carrier dribbles ahead,
  pressing defenders steal by staying glued to the carrier, and the
  goalkeeper dives at fast shots, punches them clear, and distributes at
  once when they catch one. No kick-off goals: nobody may shoot for 2.5 s
  after a kick-off.
- A crowd of coloured dots in the stands that bounces gently and roars
  after goals and saves.
- WebAudio-synthesised sound only (kick thump, whistle, goal jingle,
  crowd noise, save sound) — no audio files.
- Deterministic screenshots: `?shot=start|play|goal|end&seed=7` replays the
  same seeded match to the same frame.

## Layout

- `game/index.html`, `game/styles.css` — page and page chrome.
- `game/src/config.js` — pitch, teams and timing constants.
- `game/src/random.js` — seeded RNG (mulberry32).
- `game/src/world.js` — state, physics, AI, goals, clock. No drawing,
  no input devices, so plain Node can run whole matches.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — WebAudio-synthesised sounds.
- `game/src/render.js` — canvas drawing: pitch, goals, crowd, players,
  ball, scoreboard, banners, screens.
- `game/src/shots.js` — deterministic screenshot scenes.
- `game/src/main.js` — boot, fixed-step loop, `?shot=` handling.
- `main.ts` — the make.fun hand-in program (Node 22, stdlib only).

## License

MIT — see [LICENSE](LICENSE).
