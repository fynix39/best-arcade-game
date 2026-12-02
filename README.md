# GLOWTIDE — Salvage Diver of the Neon Reef

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/fynix39/best-arcade-game/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/fynix39/best-arcade-game/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

An original arcade game for the [make.fun best arcade game bounty](https://make.fun/bounty/best-arcade-game-20261201-2000). Pilot a salvage diver through a neon reef: collect glowing salvage, dodge mines and eels, and mind your oxygen — the deeper you go, the richer the salvage and the faster your air runs out.

## The game

- **One rule in ten seconds:** swim to the glow, grab it, don't touch the teeth. Master it over a hundred dives: combos, deep bonuses, harpoon defusals, and air management.
- **8 salvage contracts**, from FIRST LIGHT (a gentle 800-salvage warm-up) to LEVIATHAN'S LAIR (night water, a 3,500 quota, and something big nesting in the deep). Each has its own twist: minefields, eel nests, night dives, storm currents, the trench.
- **3 diver suits with progression:** SNORKEL SCOUT (fast, small tank), SCUBA PRO (balanced), ABYSSAL TITAN (huge tank, long harpoon) — earned with banked pearls, plus tank, lamp and fin upgrades that unlock as you earn.
- **Systems that are the gameplay:** oxygen that drains faster with depth, a light radius that shrinks as the tank empties, currents that push you, air pockets to find, a combo multiplier that rewards hot streaks, and a harpoon that reels in salvage, defuses mines (+50), and stuns eels.
- **Captain Marla** radios you down on every dive — briefings, low-air warnings, and cheers when you make quota.
- **Complete arcade HUD:** score at the top, lives as hearts in the corner, contract number, quota progress, oxygen gauge, depth meter, combo readout — and a game-over screen with your final score and dive stats.
- **Synthesised sound:** every effect is WebAudio (pickup chimes that climb with your combo, harpoon thunks, explosions, a low underwater drone). No audio files, `M` to mute.

## Controls

| Input | Action |
|---|---|
| WASD / Arrow keys | Swim |
| Mouse | Aim the harpoon |
| Click / Space | Fire the harpoon |
| Shift | Boost (burns air twice as fast) |
| 1–8 / Enter | Pick a contract and dive |
| Q / E | Change rig |
| P | Pause |
| M | Mute |
| R | Dive again after game over |

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: `game/index.html` plus its ES modules, all offline.

## How it is built

- `game/src/config.js` — every tuning number, the 8 contracts, the 3 suits, the upgrades
- `game/src/random.js` — seeded RNG (every reef is deterministic per contract + seed)
- `game/src/input.js` — keyboard + mouse, one plain action object per step
- `game/src/audio.js` — WebAudio synth effects and the underwater drone
- `game/src/world.js` — reef generation: salvage, mines, eels, currents, air pockets
- `game/src/diver.js` — movement, oxygen, light, harpoon physics
- `game/src/enemies.js` — eel patrol/chase AI, the leviathan, mine triggers
- `game/src/game.js` — screens, contracts, scoring, combos, progression
- `game/src/render.js` — all drawing: reef, diver, HUD, title / complete / game-over screens
- `game/src/shots.js` — deterministic screenshot scenes and the autopilot
- `game/src/main.js` — boot, fixed-timestep loop, `?shot=` staging
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes `dossier.json`)

## Screenshots

The four images in `screenshots/` are real renders of the game's own code, taken in a browser from deterministic scenes (`shots.json`): an eel-hollow mid-dive (the cover), the title screen with contract cards, a night dive in the Titan rig, and a real game over on the Leviathan contract. Each scene plays the real rules forward from a seeded world with the autopilot driving.

## Entry

- Competition: `best-arcade-game-20261201-2000` — Make the best arcade game
- Repository: `fynix39/best-arcade-game` (public, MIT)
- `main.ts` copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library in `vendor/makefun-game.ts`.
