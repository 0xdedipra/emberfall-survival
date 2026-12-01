# emberfall-survival

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/0xdedipra/emberfall-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/0xdedipra/emberfall-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

EMBERFALL — Survive the Wildwood is a complete 2D survival game for the browser: one survivor, one seeded forest of trees, rocks and berry bushes around a pond, and a pack of wolves that hunts when the light goes. By day you gather wood, stone and berries; hunger drains all the while, and berries are what stands between you and starvation. Before dusk you saw planks, raise wooden walls and a hut, and light a campfire — its glow heals you and is the one thing the wolves will not cross. Craft a stone axe to fell trees faster and drive the pack off when it presses in. Every day survived is counted; the wood keeps score.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That hands the game in (it copies `game/` and `screenshots/` to the output folder and writes its dossier). To play it, serve the `game/` folder with any static file server and open `index.html` in a desktop browser — no build step, no network, no libraries; the whole game is plain Canvas 2D and ES modules under `game/src/`.

## How to play

**Goal:** survive as many days as you can. Hunger never stops draining; at night the wolves come hunting, and only firelight, walls and an axe keep you alive.

- **Move** — WASD or the arrow keys. The camera follows you through the wood.
- **Gather** — walk up to a tree, rock or berry bush and hold **E** (or hold the mouse on it, or hold Space). Trees give wood, rocks give stone, bushes give berries that fruit again after a while.
- **Eat** — **F** eats a berry (+30 hunger). Starving drains your health; eating beside a campfire while fed slowly restores it.
- **Tools & building** — number keys **1–5** select: hands, stone axe (3 wood + 2 stone, crafted on first selection if you can afford it), campfire (5 wood + 3 stone), wooden wall (2 planks), hut (6 planks + 4 wood). Placeable pieces follow the mouse as a ghost — green builds, red refuses — and a click sets them down. **R** rotates a wall while placing; right-click cancels, or tears down one of your own pieces for half its materials back.
- **Craft** — **B** opens the build & craft menu with every recipe and price; **X** saws 1 wood into 2 planks anywhere.
- **Fight** — with the axe selected, left-click (or Space) swings it. Three hits kill a wolf; one hit sends it running. Wolves wander by day and hunt by night, but they will not step into campfire light.

The HUD never sleeps: health and hunger bars top-left, a sun/moon dial with the day and hour top-right, and your inventory and hotbar along the bottom.

---

<sub>Entered on [make.fun](https://make.fun/?ref=7h35kkm4&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
