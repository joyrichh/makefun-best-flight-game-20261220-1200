# Night Canyon Rescue

[![make.fun competition](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![make.fun rank](https://make.fun/badge/best-flight-game-20261220-1200/joyrichh/makefun-best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![make.fun reward](https://make.fun/badge/best-flight-game-20261220-1200/joyrichh/makefun-best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

Entered in the make.fun bounty **Make the best flight game**:
<https://make.fun/bounty/best-flight-game-20261220-1200>

**Search. Winch. Deliver.** Three hikers are stranded in a moonlit
canyon, each burning a coloured flare. You fly the rescue helicopter:
sweep the walls with a mouse-aimed searchlight until the beam finds
someone, hold a gusty hover while the winch cable pays out, reel them
up through the rotor wash, then set them down gently inside the lit
pad ring at the canyon's north end — before the fuel gauge ends the
sortie for you.

## The flight model is the game

- **Collective, cyclic, pedals** — a real helicopter control split
  (R/F or wheel, WASD, Q/E), with rotor spool-up: yank the collective
  before the rotor bites and nothing much happens.
- **Ground effect** cushions the last metres of every landing.
- **Vortex ring state** — sink too fast with too little forward speed
  and lift collapses until you fly out of your own downwash.
- **Canyon wind** breathes along the walls and gust fronts roll down
  the gorge, shoving the airframe and swinging a passenger on the
  cable into the rock if you let them.
- **Fuel** burns faster at high collective and with a body on the
  winch; the pad crew refuels you, but only while you are down.
- **Touchdown quality** is scored: feather sink rate inside the green
  ring pays the most, a hard arrival bends the airframe, and three
  bent arrivals end the night.

## Controls

| Input | Action |
|---|---|
| W / S, A / D | cyclic — pitch and slide |
| Q / E | pedals — yaw |
| R / F or mouse wheel | collective up / down |
| Mouse | aim the searchlight (it sweeps on its own if you leave it) |
| Space (hold) or WINCH button | lower the winch; release to reel in |
| L | searchlight on / off |
| C | chase / cockpit camera |
| P | pause |
| M | mute |

Every HUD button (WINCH, LIGHT, CAMERA, PAUSE) is clickable, and the
instrument panel is live: rotor %, fuel, collective, vertical speed,
canyon wind arrow, cable length and load state, plus altitude and
speed tapes, a compass tape, and a canyon minimap with pad and flare
positions.

## Running it

The game is static files with no network requests and no build step.
Serve `game/` with any static server and open it in a desktop browser:

```sh
npx serve game        # or: python3 -m http.server -d game
```

`main.ts` (Node 22, standard library only) hands the entry in: it
copies `game/` and `screenshots/` to `/output` (or
`$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via the unchanged
kit library in `vendor/makefun-game.ts`.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Source outline

- `game/index.html` — page shell, canvas, data-URI icon
- `game/src/config.js` — tuning constants, hiker roster, scoring table
- `game/src/world.js` — canyon centreline, strata terrain, river, pad, wind field
- `game/src/physics.js` — helicopter flight model: collective/cyclic/pedals,
  rotor spool, ground effect, vortex ring, fuel, winch cable
- `game/src/render.js` — perspective painter: sky, moon, terrain mesh,
  river glint, pad rings and lights, hikers with flares, searchlight
  cone, the lit rescue helicopter
- `game/src/hud.js` — compass/altitude/speed tapes, lit gauges, wind and
  winch readouts, warnings, minimap, clickable buttons
- `game/src/input.js` — keyboard chords, mouse searchlight aim, wheel collective
- `game/src/audio.js` — procedural rotor, winch and radio sounds (WebAudio, no files)
- `game/src/main.js` — game loop, mission logic, scoring, title/pause/end states

Screenshots in `screenshots/` are real renders of this code in Chrome
(staged sortie moments via `?shot=1..4`), never edited or composited.

## License

MIT — see [LICENSE](LICENSE).
