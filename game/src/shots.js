// shots.js — the staged scenes behind ?shot=cover|day|night|build. Each one
// arranges the real game state (never a fake picture): the clock is pinned,
// the camp is really built, the wolf is a real wolf standing where it stands.
// main.js freezes the world in shot mode, so the frame a screenshot catches
// ~1.5 s after load is the frame that was staged.

import { SPAWN, inPond } from './world.js';
import { placeStructure } from './crafting.js';
import { addToast } from './player.js';

/** Build the camp the cover and night scenes share: hut, fire, two walls. */
function buildCamp(game) {
  placeStructure(game, 'hut', SPAWN.x - 175, SPAWN.y - 115, 0);
  placeStructure(game, 'campfire', SPAWN.x - 30, SPAWN.y + 40, 0);
  placeStructure(game, 'wall', SPAWN.x + 100, SPAWN.y - 78, 0);
  placeStructure(game, 'wall', SPAWN.x - 262, SPAWN.y - 30, 1);
}

/** Park every wolf but the first `keep` far away, where no camera finds them. */
function parkWolves(game, keep) {
  game.wolves.forEach((wolf, i) => {
    if (i < keep) return;
    wolf.x = 140 + i * 60;
    wolf.y = 140;
    wolf.state = 'wander';
  });
}

/** Put a wolf at a fixed offset from spawn, facing the survivor. */
function stageWolf(game, index, dx, dy) {
  const wolf = game.wolves[index];
  wolf.x = SPAWN.x + dx;
  wolf.y = SPAWN.y + dy;
  wolf.state = 'stalk';
  const len = Math.hypot(dx, dy) || 1;
  wolf.dirX = -dx / len;
  wolf.dirY = -dy / len;
}

function stock(game, inv, health, hunger) {
  Object.assign(game.inv, inv);
  game.vitals.health = health;
  game.vitals.hunger = hunger;
}

/**
 * Arrange `game` as the named scene. Returns true when the name was one of
 * ours (cover, day, night, build); anything else leaves a plain new game.
 */
export function stageShot(game, name) {
  const p = game.player;
  game.started = true;
  game.clock.frozen = true;
  game.frozen = true;

  if (name === 'cover') {
    game.clock.hour = 18.7;                       // dusk: low sun, long shadows
    buildCamp(game);
    p.x = SPAWN.x + 34; p.y = SPAWN.y + 58;
    p.dirX = 0.8; p.dirY = 0.35;
    p.hasAxe = true;
    stock(game, { wood: 14, stone: 9, berries: 6, planks: 8 }, 86, 64);
    stageWolf(game, 0, 202, 84);                  // at the edge of the firelight
    parkWolves(game, 1);
    game.announce = { text: 'Day 1 — Dusk', t: 99 };
    return true;
  }
  if (name === 'day') {
    game.clock.hour = 10.4;                       // bright mid-morning
    // The emptiest tree near spawn: no other tree within 150 px, so neither
    // the survivor nor the moment is hidden behind a neighbour's canopy.
    const trees = game.world.nodes
      .filter((n) => n.kind === 'tree')
      .sort((a, b) => Math.hypot(a.x - SPAWN.x, a.y - SPAWN.y) - Math.hypot(b.x - SPAWN.x, b.y - SPAWN.y));
    const tree = trees.find((t) => !inPond(game.world, t.x, t.y, 170)
      && !inPond(game.world, t.x + 58, t.y + 24, 6)
      && !game.world.nodes.some(
        (n) => n !== t && n.kind === 'tree' && Math.hypot(n.x - t.x, n.y - t.y) < 150,
      )) ?? trees[0];
    // Beside the tree, clear of its canopy, caught mid-swing with the axe.
    p.x = tree.x + 58; p.y = tree.y + 24;
    p.dirX = -0.92; p.dirY = -0.3;
    p.hasAxe = true;
    p.tool = 'axe';
    p.swingT = 0.13;                              // frozen halfway through the arc
    p.swingHitDone = true;
    game.selected = 1;
    p.gatherNode = tree;
    tree.work = 0.55;
    tree.shake = 0.7;
    stock(game, { wood: 7, stone: 3, berries: 4, planks: 2 }, 92, 78);
    addToast(game, tree.x, tree.y - 46, '+1 Wood');
    game.toasts[0].life = 99;                     // pinned: the catch of the moment
    parkWolves(game, 0);
    return true;
  }
  if (name === 'night') {
    game.clock.hour = 23.4;                       // deep night
    buildCamp(game);
    p.x = SPAWN.x + 18; p.y = SPAWN.y + 34;
    p.dirX = 0.9; p.dirY = 0.2;
    p.hasAxe = true;
    p.tool = 'axe';
    game.selected = 1;
    stock(game, { wood: 11, stone: 6, berries: 3, planks: 5 }, 78, 52);
    stageWolf(game, 0, 208, 26);
    stageWolf(game, 1, 148, 168);
    parkWolves(game, 2);
    game.announce = { text: 'Night — the wolves are hunting', t: 99 };
    return true;
  }
  if (name === 'build') {
    game.clock.hour = 11;
    buildCamp(game);
    p.x = SPAWN.x; p.y = SPAWN.y;
    p.dirX = 1; p.dirY = 0;
    p.hasAxe = true;
    stock(game, { wood: 12, stone: 6, berries: 3, planks: 10 }, 95, 81);
    game.menuOpen = true;
    game.placing = 'wall';
    game.selected = 3;
    game.stageMouse = { wx: SPAWN.x + 108, wy: SPAWN.y - 4 };
    return true;
  }
  return false;
}
