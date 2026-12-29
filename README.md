# Hammer & Harbor

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/Siriusbounty/curling-sirius-20261229/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/Siriusbounty/curling-sirius-20261229/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

Four ends of curling on a frozen harbor dock at dawn. You skip **COPPER**
against the Harbor AI on a top-down sheet: hack, hog line, house with
teal/white/copper rings, guards, draws, takeouts — and the hammer
(last-stone advantage) passing to whoever did not score.

Entry for the make.fun bounty
[Make the best curling game](https://make.fun/bounty/best-curling-game-20261228-2125).
Static files, no network requests, keyboard + mouse.

![Sweeping a draw into the house](screenshots/1-sweep.jpg)

## How to play

- **Aim** with the mouse (or A/D). The dotted line previews the real curl.
- **← / →** choose the curl direction (bend up / bend down).
- **Hold SPACE or the mouse button** to charge the WEIGHT meter
  (guard → draw → control → takeout → peel), **release** to deliver.
- **Sweep** while your stone slides: hold **S**, **↓**, or the mouse button.
- **P** pause · **M** mute · **R** restart · **H** help.

Six stones per team per end, four ends. Closest stone to the button
scores one point per stone inside the opponent's best. The scoring team
gives up the hammer next end; a blank end keeps it. A stone that stops
short of the hog line untouched is hogged and removed.

## Sweeping is physics, not particles

The brush genuinely changes the sliding stone's motion in
`game/src/physics.js`. While sweeping is active on a stone:

- its **friction drops to ×0.60** — the stone keeps speed longer and
  finishes measurably farther down the sheet;
- its **curl drops to ×0.32** — the bend straightens, so a swept stone
  holds its line instead of curling away.

The scoreboard dock shows the live multipliers while you sweep
(`friction ×0.60 · curl ×0.32`), and the polished sheen trail plus ice
spray mark where the brush has worked. In testing, the same draw thrown
at identical weight travelled **~125 px farther** and bent **~90 px less**
when swept the whole way versus left alone — enough to carry a dying
draw into the house or hold a line past a guard, and enough to ruin a
heavy stone if you sweep when you should not.

## The Harbor AI

The opponent reads the board before every stone (`game/src/ai.js`): if
you are counting, it calls a takeout (or draws behind its guard); if it
is counting, it guards its stone, then draws for a second point; on an
empty house with hammer it opens with a centre guard and builds; with
the last stone and hammer it draws to the button. It aims off-line to
let the curl bring the stone back, throws with human-sized error, and
sweeps its own dying draws.

## Layout

- `game/index.html` — page shell; the whole game is one canvas.
- `game/src/config.js` — sheet geometry, teams, physics tuning, palette.
- `game/src/physics.js` — friction, curl, collisions, sweeping, scoring.
- `game/src/ai.js` — Harbor AI shot selection and sweep calls.
- `game/src/render.js` — dawn-harbor rink, stones, brush trail, scoreboard.
- `game/src/audio.js` — original synthesized sounds (no audio files).
- `game/src/main.js` — match flow, input, ends, hammer, banners.
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game (sweep, aim, house, final).

Run locally with any static server, e.g. `python3 -m http.server -d game`,
then open the page. Hand in with `MAKEFUN_OUTPUT_DIR=out node main.ts`.

Screenshot boards are built into the game itself (`?shot=sweep|aim|house|final`)
so the four renders in `screenshots/` are the game's own code drawing
composed mid-match states: end 3 of 4, hammer marked, per-end score on
the dock scoreboard.

## License

MIT — see `LICENSE`. Original art, names and sounds; no commercial game
was copied.
