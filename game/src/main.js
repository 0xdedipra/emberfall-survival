// main.js — EMBERFALL's boot and heartbeat: build the world, wire the input
// to the rules, run the frame loop, and (behind ?shot=) freeze a staged
// scene for the screenshots. Everything else lives in its own module.

import { createWorld, updateWorld, mulberry32, SPAWN } from './world.js';
import { createPlayer, updatePlayer, startSwing, addToast } from './player.js';
import { createClock, advanceClock, updateVitals, phaseLabel } from './survival.js';
import { createWolves, updateWolves } from './creatures.js';
import { HOTBAR, RECIPES, craftInstant, buildAt, placementValid, canAfford, demolishAt } from './crafting.js';
import { createInput } from './input.js';
import { initAudio, blip } from './audio.js';
import { drawGame, cameraFor, buildMenuRows } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed')) || 20261130;

function newGame() {
  const world = createWorld(SEED);   // carries its own w/h and centre (world.js)
  const game = {
    world,
    player: createPlayer(SPAWN.x, SPAWN.y),
    wolves: [],
    clock: createClock(),
    vitals: { health: 100, hunger: 100, starving: false },
    inv: { wood: 0, stone: 0, berries: 2, planks: 0 },
    toasts: [],
    announce: null,
    cam: { x: SPAWN.x - 640, y: SPAWN.y - 400 },
    selected: 0,
    placing: null,
    wallRot: 0,
    placementOk: false,
    menuOpen: false,
    started: false,
    over: false,
    frozen: false,
    howledTonight: false,
    stageMouse: null,
    time: 0,
    animT: 0,
    groundCanvas: null,
    rng: mulberry32(SEED ^ 0x9e3779b9),
    input: null,
  };
  game.wolves = createWolves(world, mulberry32(SEED ^ 0x51ab));
  return game;
}

let game = newGame();
game.input = createInput(canvas);
if (params.get('shot')) stageShot(game, params.get('shot'));

function resize() {
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

/** Select hotbar slot i: hands, the axe (crafting it on first ask), or a piece. */
function selectHotbar(i) {
  const kind = HOTBAR[i];
  game.selected = i;
  const p = game.player;
  if (kind === 'hands') {
    p.tool = 'hands';
    game.placing = null;
  } else if (kind === 'axe') {
    game.placing = null;
    if (p.hasAxe) {
      p.tool = 'axe';
    } else {
      const made = craftInstant(game, 'axe');
      if (made) {
        p.tool = 'axe';
        addToast(game, p.x, p.y - 46, made, '#b7e39a');
        blip('craft');
      } else {
        addToast(game, p.x, p.y - 46, 'Axe needs 3 Wood · 2 Stone', '#ff9d9d');
      }
    }
  } else {
    p.tool = 'hands';
    game.placing = kind;
    if (!canAfford(game.inv, RECIPES[kind].cost)) {
      addToast(game, p.x, p.y - 46, `${RECIPES[kind].label} needs more materials`, '#ff9d9d');
    }
  }
}

/** Click a build-menu row: craft the instant recipes, stage the pieces. */
function clickMenuRow(kind) {
  if (kind === 'axe' || kind === 'planks') {
    const made = craftInstant(game, kind);
    if (made) {
      addToast(game, game.player.x, game.player.y - 46, made, '#b7e39a');
      blip('craft');
      if (kind === 'axe') selectHotbar(1);
    } else {
      addToast(game, game.player.x, game.player.y - 46, 'Not enough materials', '#ff9d9d');
    }
    return;
  }
  selectHotbar(HOTBAR.indexOf(kind));
  game.menuOpen = false;
}

function handleClick() {
  const input = game.input;
  const view = { w: canvas.width, h: canvas.height };
  initAudio();
  if (!game.started) {
    game.started = true;
    return;
  }
  if (game.over) {
    restart();
    return;
  }
  if (game.menuOpen) {
    for (const row of buildMenuRows(view)) {
      if (input.mouse.x >= row.x && input.mouse.x <= row.x + row.w && input.mouse.y >= row.y && input.mouse.y <= row.y + row.h) {
        clickMenuRow(row.kind);
        return;
      }
    }
    game.menuOpen = false;
    return;
  }
  if (game.placing) {
    const kind = game.placing;
    if (buildAt(game, kind, input.mouse.wx, input.mouse.wy, game.wallRot)) {
      blip('place');
      addToast(game, input.mouse.wx, input.mouse.wy - 30, `${RECIPES[kind].label} built`, '#b7e39a');
      if (!canAfford(game.inv, RECIPES[kind].cost)) game.placing = null;
    } else {
      addToast(game, input.mouse.wx, input.mouse.wy - 30, 'Cannot build there', '#ff9d9d');
    }
    return;
  }
  if (game.player.tool === 'axe') startSwing(game);
}

function restart() {
  const input = game.input;
  game = newGame();
  game.input = input;
  game.started = true;
}

function handleKeys() {
  const pressed = game.input.pressed;
  if (!game.started) {
    if (pressed.has('Enter') || pressed.has('Space')) {
      initAudio();
      game.started = true;
    }
    return;
  }
  if (game.over) {
    if (pressed.has('KeyR')) restart();
    return;
  }
  for (let i = 0; i < HOTBAR.length; i += 1) {
    if (pressed.has(`Digit${i + 1}`)) selectHotbar(i);
  }
  if (pressed.has('KeyB') || pressed.has('Tab')) {
    game.menuOpen = !game.menuOpen;
    if (game.menuOpen) game.placing = null;
  }
  if (pressed.has('KeyX')) {
    const made = craftInstant(game, 'planks');
    if (made) {
      addToast(game, game.player.x, game.player.y - 46, made, '#b7e39a');
      blip('craft');
    } else {
      addToast(game, game.player.x, game.player.y - 46, 'Planks need 1 Wood', '#ff9d9d');
    }
  }
  if (pressed.has('KeyR') && game.placing === 'wall') game.wallRot = game.wallRot ? 0 : 1;
  if (pressed.has('Escape')) {
    game.placing = null;
    game.menuOpen = false;
  }
  if (game.input.wheel !== 0 && !game.placing) {
    const next = (game.selected + Math.sign(game.input.wheel) + HOTBAR.length) % HOTBAR.length;
    selectHotbar(next);
  }
}

/** One frame of the living game (never run for a frozen screenshot scene). */
function update(dt) {
  game.time += dt;
  advanceClock(game, dt);
  if (game.clock.dawnToast) {
    game.clock.dawnToast = false;
    game.announce = { text: `Day ${game.clock.day} — you survived the night`, t: 3.4 };
    blip('pop');
  }
  handleKeys();
  const input = game.input;
  if (input.mouse.clicked) handleClick();
  if (input.mouse.rightClicked) {
    if (game.placing || game.menuOpen) {
      game.placing = null;
      game.menuOpen = false;
    } else {
      // A right-click on one of your own pieces tears it down for salvage.
      const kind = demolishAt(game, input.mouse.wx, input.mouse.wy);
      if (kind) {
        blip('demolish');
        addToast(game, input.mouse.wx, input.mouse.wy - 30, `${RECIPES[kind].label} salvaged`, '#ffe9a8');
      }
    }
  }
  updatePlayer(game, dt);
  updateWolves(game, dt);
  updateWorld(game.world, dt);
  updateVitals(game, dt);
  if (game.placing) {
    game.placementOk = placementValid(game, game.placing, input.mouse.wx, input.mouse.wy);
  }
  for (const toast of game.toasts) toast.t += dt;
  game.toasts = game.toasts.filter((t) => t.t < t.life);
  if (game.announce) {
    game.announce.t -= dt;
    if (game.announce.t <= 0) game.announce = null;
  }
}

let last = performance.now();
let statusT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const view = { w: canvas.width, h: canvas.height };
  game.animT = game.frozen ? 2.0 : now / 1000;

  // Keep the mouse's world position honest before anything reads it.
  game.cam = cameraFor(game, view);
  if (game.stageMouse) {
    game.input.mouse.wx = game.stageMouse.wx;
    game.input.mouse.wy = game.stageMouse.wy;
    game.input.mouse.x = game.stageMouse.wx - game.cam.x;
    game.input.mouse.y = game.stageMouse.wy - game.cam.y;
    if (game.placing) game.placementOk = placementValid(game, game.placing, game.stageMouse.wx, game.stageMouse.wy);
  } else {
    game.input.mouse.wx = game.input.mouse.x + game.cam.x;
    game.input.mouse.wy = game.input.mouse.y + game.cam.y;
  }

  if (!game.frozen) {
    if (game.started && !game.over) update(dt);
    else {
      // The title and game-over screens still hear the Enter key and clicks.
      handleKeys();
      if (game.input.mouse.clicked) handleClick();
    }
  }
  drawGame(ctx, game, view);
  game.input.endFrame();

  statusT += dt;
  if (statusT > 0.5) {
    statusT = 0;
    statusLine.textContent = `Day ${game.clock.day}, ${phaseLabel(game.clock.hour).toLowerCase()}. Health ${Math.ceil(game.vitals.health)}, hunger ${Math.ceil(game.vitals.hunger)}. Wood ${game.inv.wood}, stone ${game.inv.stone}, berries ${game.inv.berries}, planks ${game.inv.planks}.`;
  }
}
requestAnimationFrame(frame);
