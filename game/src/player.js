// player.js — the survivor: walking the wood, working a node down to its yield
// (hold E, or hold the mouse on it), swinging the axe, and eating berries
// before the hunger gets loud.

import { nearestNode } from './world.js';
import { eatBerry } from './survival.js';
import { swingAtWolves } from './creatures.js';
import { blip } from './audio.js';

export const PLAYER_SPEED = 175;
export const GATHER_RANGE = 86;

export function createPlayer(x, y) {
  return {
    x, y,
    dirX: 0, dirY: 1,          // facing, as a unit-ish vector
    moving: false,
    walkPhase: 0,
    hasAxe: false,
    swingT: 0,                 // seconds left in the current axe swing
    swingHitDone: true,
    hurtT: 0,                  // red flash timer after a bite
    gatherNode: null,
    tool: 'hands',             // 'hands' | 'axe' — what the hotbar has armed
  };
}

/** A floating "+2 Wood" over the world; render.js draws and retires them. */
export function addToast(game, x, y, text, color = '#ffe9a8') {
  game.toasts.push({ x, y, text, color, t: 0, life: 1.6 });
}

/** Movement keys → a direction; diagonals are normalised by the caller. */
function wantedDirection(input) {
  let dx = 0;
  let dy = 0;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) dx -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) dx += 1;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) dy -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) dy += 1;
  return { dx, dy };
}

/** Begin an axe swing: the hit lands mid-swing, once, in a short arc ahead. */
export function startSwing(game) {
  const p = game.player;
  if (p.swingT > 0) return;
  p.swingT = 0.28;
  p.swingHitDone = false;
  blip('swing');
}

/** The swing connects: wolves in the arc are hit; a tree in reach takes work. */
function landSwing(game) {
  const p = game.player;
  swingAtWolves(game);
  const node = nearestNode(game.world, p.x + p.dirX * 46, p.y + p.dirY * 46, 62, ['tree']);
  if (node && node.stock > 0) workNode(game, node, 0.55);
}

/** Apply `amount` of gather progress to a node; harvest a unit when it fills. */
export function workNode(game, node, amount) {
  const p = game.player;
  node.work += amount * (p.tool === 'axe' ? 1.6 : 1);
  node.shake = 1;
  if (node.work < 1) return;
  node.work = 0;
  node.stock -= 1;
  game.inv[node.yields] += 1;
  addToast(game, node.x, node.y - 44, `+1 ${node.yields === 'wood' ? 'Wood' : node.yields === 'stone' ? 'Stone' : 'Berries'}`,
    node.yields === 'berries' ? '#ff9d9d' : '#ffe9a8');
  blip(node.kind === 'rock' ? 'pick' : 'chop');
  if (node.kind === 'bush' && node.stock <= 0) node.regrow = 45;
  if (node.stock <= 0) p.gatherNode = null;
}

/** Is the player holding a gather action on a node right now? */
function gatheringInput(game) {
  const input = game.input;
  if (input.keys.has('KeyE') || input.keys.has('Space')) return true;
  if (input.mouse.down && !game.placing && !game.menuOpen) {
    const node = nearestNode(game.world, input.mouse.wx, input.mouse.wy, 44);
    if (node) return true;
  }
  return false;
}

/** One tick of the survivor: move, face, gather, swing, eat. */
export function updatePlayer(game, dt) {
  const p = game.player;
  const input = game.input;

  const { dx, dy } = wantedDirection(input);
  p.moving = dx !== 0 || dy !== 0;
  if (p.moving) {
    const len = Math.hypot(dx, dy);
    p.dirX = dx / len;
    p.dirY = dy / len;
    p.x += (dx / len) * PLAYER_SPEED * dt;
    p.y += (dy / len) * PLAYER_SPEED * dt;
    p.x = Math.max(24, Math.min(game.world.w - 24, p.x));
    p.y = Math.max(24, Math.min(game.world.h - 24, p.y));
    p.walkPhase += dt * 9;
  }

  // Face the mouse when it is the hand at work (placing or swinging).
  if (game.placing || p.tool === 'axe') {
    const mx = input.mouse.wx - p.x;
    const my = input.mouse.wy - p.y;
    if (Math.hypot(mx, my) > 8) {
      const len = Math.hypot(mx, my);
      p.dirX = mx / len;
      p.dirY = my / len;
    }
  }

  // Gathering: channel on the nearest workable node in range.
  const target = nearestNode(game.world, p.x, p.y, GATHER_RANGE);
  p.gatherNode = gatheringInput(game) ? target : null;
  if (p.gatherNode) {
    // Face the node squarely, as a unit vector, whatever the angle.
    const dx = p.gatherNode.x - p.x;
    const dy = p.gatherNode.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    p.dirX = dx / len;
    p.dirY = dy / len;
    workNode(game, p.gatherNode, dt / p.gatherNode.workTime);
  }

  // Space swings the axe too, for players who never find the mouse.
  if (input.pressed.has('Space') && p.tool === 'axe') startSwing(game);

  // The axe swing lands halfway through its arc.
  if (p.swingT > 0) {
    p.swingT -= dt;
    if (!p.swingHitDone && p.swingT < 0.14) {
      p.swingHitDone = true;
      landSwing(game);
    }
  }
  if (p.hurtT > 0) p.hurtT = Math.max(0, p.hurtT - dt * 2);

  if (input.pressed.has('KeyF')) {
    if (eatBerry(game)) {
      addToast(game, p.x, p.y - 40, '+30 Hunger', '#ffb26b');
      blip('eat');
    } else {
      addToast(game, p.x, p.y - 40, 'No berries!', '#ff9d9d');
    }
  }
}
