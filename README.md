# petrichor-halden-vale

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/romafitos/petrichor-halden-vale/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/romafitos/petrichor-halden-vale/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**PETRICHOR — Firebomber of Halden Vale: 5 sorties from first light to night watch, 4 fire behaviours (wind spread, ember spot fires, crown runs, re-ignition), water or pink foam retardant, S–D graded landings on a working PAPI, 6 hangar upgrades, 12 medals, 3 named characters on the radio, a six-gauge cockpit.**

Lightning lit Corran Ridge last night, and the valley town of Halden sits downwind. You fly **Kingfisher 7**, the last amphibious airtanker in the vale. **Ines Varga** runs Halden Dispatch and sends you up; **Old Bram** watches the smoke from Corran Lookout and calls the spot fires; **Dita Salo** will not leave the **Vale Observatory** and its ninety years of sky plates. Over one long day you skim **Lake Merrow** to fill the hopper, lay water and retardant on the line, and bring the aircraft home to Corran strip for a graded touchdown — until the rain comes and the valley smells of petrichor.

## The campaign

| # | Sortie | Light | What changes |
|---|--------|-------|--------------|
| 1 | FIRST LIGHT | morning | Light wind, one clean flank. Learn the scoop and the lead on the drop. |
| 2 | WIND SHIFT | noon | Wind swings onto Halden; ember spot fires downwind; a crown run in the Merrow timber. |
| 3 | THE OBSERVATORY | afternoon | Protect the Vale Observatory instead of the town; launches with pink foam retardant. |
| 4 | CROWN RUN | dusk | The whole ridge alight, two crown bands, last light — hold Halden and land before dark. |
| 5 | NIGHT WATCH | night | Mop-up by the glow: wetted ground dries out and re-ignites; put every flare-up back to sleep. |

Each sortie runs brief → fight → **LINE HOLDS** → return and land → debrief. The debrief pays credits for acres saved and the landing grade, awards medals, and opens the hangar.

- **Fire model** (`src/fire.js`): 48 line cells + a pool of 20 spot fires. Cells spread to neighbours faster downwind, creep downwind once fully involved (twice as fast in crown bands), throw embers that light new spot fires 90–210 m ahead, and re-ignite when wetted ground dries over a deep burn. Water knocks cells down; foam retardant knocks harder and leaves a long-lived zone the head cannot cross.
- **Flying** (`src/plane.js`): stall with a real warning, the weight of the water load, ridge thermals over the burn and gusts low on the ridge, low-and-level scooping with bow spray and a foam wake, a ballistic drop you must lead, and touchdowns graded **S/A/B/C/D** from sink rate, centreline offset and speed.
- **Hangar** (6 upgrades, keys 1–6 in the debrief): bigger hopper, fast scoop doors, uprated engine, foam injector, gust damper, ferry tank — each changes the flight model.
- **Medals** (12): First Water, Merrow Regular, Butter, Spot On, Wake Up Call, Starlight, Key to Halden, Fumes, Five Hundred, Clean Wings, Quick Hands, Petrichor.
- **Corran strip**: edge, threshold, end and approach lights with halos, and a 4-light PAPI that reads low / on slope / high from your real glide angle.

## Run it

Serve the game folder with any static server and open `game/index.html` in desktop Chrome. No network is needed at runtime; every script, the Three.js library, and every sound is a file in this repository or generated in the browser.

```sh
python3 -m http.server 8080 --directory game
```

Keyboard: arrows pitch and bank (or drag the mouse), W/S throttle, Q/E rudder, Space drops the load, F toggles water/foam while on the strip, C switches cockpit/chase, P pauses, R retries the sortie, M mutes. In the debrief: 1–6 buy upgrades, N flies the next sortie. The glass HUD always shows altitude, airspeed and heading; the cockpit adds a lit six-pack (airspeed, attitude, altimeter, turn, heading, vertical speed) with water and fuel strips.

## How it is built

- `main.ts` — the Node 22 hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the kit's vendored library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/` — the playable game, plain static files:
  - `index.html` — page, HUD, radio box, debrief/hangar, story briefing, import map for Three.js.
  - `src/main.js` — boot, fixed-step 60 Hz simulation, the sortie flow, cameras, and the four staged `?shot=` screenshot modes.
  - `src/sorties.js` — the campaign data: cast, 5 sorties with their radio scripts, 6 upgrades, 12 medals, the landing grade table.
  - `src/plane.js` — Kingfisher 7 (lathed fuselage and floats, bevelled wings and tail, cockpit cowling and frame) and the flight model.
  - `src/world.js` — the seeded valley: ridge, Lake Merrow (ripple/fresnel/glint shader and scoop wake), three tree species, Halden with its church, the Vale Observatory, the lookout, Corran strip with lights and PAPI, five times of day, charred/foam ground painting.
  - `src/fire.js` — the fire model and its visuals: drawn flame tongues, ground glow, embers, dark smoke columns that lean with the wind, steam, the falling water/foam curtain, scoop spray.
  - `src/hud.js` — glass readouts, sortie panel, wind, radio subtitles, minimap, the cockpit six-pack.
  - `src/audio.js` — procedural WebAudio: engine, wind, scoop, drop, stall warning. No audio files.
  - `src/input.js` — keyboard and mouse input.
  - `src/rng.js` — seeded random and value noise; `?seed=N` reproduces the same world (default seed 1).
  - `vendor/three/` — Three.js, vendored (MIT).
- `screenshots/` — four real renders of the game's own code, four different moments of the day: sortie 2 chase dive on the noon fire line, sortie 1 cockpit scoop on Lake Merrow at first light, sortie 3 pink foam curtain landing on the run below the Observatory, sortie 4 dusk approach on the PAPI after the line holds.

Everything in the game — the idea, the art, the sounds, the people and places (Kingfisher 7, Halden, Corran Ridge, Lake Merrow, Ines Varga, Old Bram, Dita Salo) — is original, drawn and coded for this entry.

---

<sub>Entered on [make.fun](https://make.fun/?ref=romafitos&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
