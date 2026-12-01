[![Emberwood](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/rajupramana370/emberwood-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/rajupramana370/emberwood-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Emberwood — Survive Three Nights

A complete 2D survival game that runs offline in a desktop browser from static files,
with no library and no network at run time. You are a hooded survivor in a forest
clearing. By day you chop pines for wood, mine boulders for stone and pick berry
bushes for food; before dark you build a campfire, because when night falls the
wolves come out — and a wolf will not cross a campfire's light.

Health and hunger are always moving: hunger falls as you work, starving hurts, a
full belly heals, and a fire warms you through the night. Eat berries to stay fed,
swing your axe to drive wolves off, and survive to the dawn of day 4 to win.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no install.

### Controls

- **A D / ← →**: walk
- **W / Space / ↑**: jump
- **Click**: chop a tree, mine a rock, pick a bush, swing the axe at a wolf
- **E**: eat a berry (+hunger, +health)
- **C**: build a campfire (5 wood + 3 stone)
- **P / Esc**: pause

### The loop

- **Day**: gather — trees give wood, rocks give stone, bushes give berries (they regrow).
- **Dusk**: build a campfire near where you plan to stand; its light is the only safe ground.
- **Night**: wolves prowl in from the treeline. They circle a fire's light but bite anything outside it. Three axe swings drive one off.
- **Dawn**: a new day begins, the pack grows by one, and your score grows by 100. Survive three nights.

## How it is built

- `game/src/world.js` — the rules and state: vitals, resources, campfires, wolves, day and night.
- `game/src/render.js` — drawing only: sky, sun and moon, hills, the clearing, fire glow, HUD.
- `game/src/input.js` — keyboard and pointer input, with click positions in field coordinates.
- `game/src/shots.js` — the three screenshot scenes, played forward by an autopilot through the real rules.
- `game/src/config.js` — every tuning number and colour in one place.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.

Screenshots are real renders of the game's own code in a browser (`?shot=start|play|end&seed=1`).

---

Built for [make.fun](https://make.fun/?ref=raju-pramana) — an entry in the [best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200?ref=raju-pramana).
