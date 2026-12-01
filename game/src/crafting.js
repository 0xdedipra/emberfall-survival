// crafting.js — what a survivor makes from what the wood gives: an axe, planks,
// and the placed pieces of a camp (campfire, wooden wall, hut). Recipes, the
// hotbar that selects them, and the rules for where a piece may stand.

import { inPond, nodesNear } from './world.js';

export const ITEM_LABEL = {
  wood: 'Wood', stone: 'Stone', berries: 'Berries', planks: 'Planks',
};

export const RECIPES = {
  axe: { label: 'Stone Axe', cost: { wood: 3, stone: 2 }, hint: 'Chop and fight: swings fell trees fast and drive off wolves' },
  planks: { label: 'Planks ×2', cost: { wood: 1 }, hint: 'Saw one wood into two planks, the stuff walls are made of' },
  campfire: { label: 'Campfire', cost: { wood: 5, stone: 3 }, hint: 'Light and warmth: heals you nearby and keeps wolves at bay' },
  wall: { label: 'Wooden Wall', cost: { planks: 2 }, hint: 'A sturdy fence piece; press R while placing to rotate it' },
  hut: { label: 'Hut', cost: { planks: 6, wood: 4 }, hint: 'A small shelter with a roof and a lamplit window' },
};

// The number-key hotbar: 1 hands, 2 axe, then the three placeable pieces.
export const HOTBAR = ['hands', 'axe', 'campfire', 'wall', 'hut'];
export const PLACEABLES = ['campfire', 'wall', 'hut'];

/** "5 Wood · 3 Stone" — a recipe's price in words. */
export function costLabel(cost) {
  return Object.entries(cost).map(([item, n]) => `${n} ${ITEM_LABEL[item]}`).join(' · ');
}

export function canAfford(inv, cost) {
  return Object.entries(cost).every(([item, n]) => (inv[item] ?? 0) >= n);
}

export function payCost(inv, cost) {
  for (const [item, n] of Object.entries(cost)) inv[item] -= n;
}

/**
 * Craft the instant recipes (axe, planks) straight into the inventory.
 * Returns a toast line on success, or null when the wood is not there.
 */
export function craftInstant(game, kind) {
  const recipe = RECIPES[kind];
  if (!recipe || !canAfford(game.inv, recipe.cost)) return null;
  if (kind === 'axe' && game.player.hasAxe) return null;
  payCost(game.inv, recipe.cost);
  if (kind === 'axe') game.player.hasAxe = true;
  if (kind === 'planks') game.inv.planks += 2;
  return `Crafted ${recipe.label}`;
}

/** The footprint a piece needs, as a radius around its anchor point. */
export function footprint(kind) {
  if (kind === 'hut') return 62;
  if (kind === 'wall') return 40;
  return 30; // campfire
}

/**
 * May a `kind` piece stand at (x, y)? Near the survivor, on dry land, clear of
 * trees, rocks, water and the pieces already placed.
 */
export function placementValid(game, kind, x, y) {
  const p = game.player;
  if (Math.hypot(x - p.x, y - p.y) > 280) return false;
  if (x < 50 || y < 50 || x > game.world.w || y > game.world.h) return false;
  if (inPond(game.world, x, y, footprint(kind) * 0.4)) return false;
  if (nodesNear(game.world, x, y, footprint(kind) + 16).length > 0) return false;
  for (const s of game.world.structures) {
    if (Math.hypot(s.x - x, s.y - y) < footprint(kind) + footprint(s.kind) - 14) return false;
  }
  return true;
}

/** Put a piece into the world (no cost check — callers settle the price). */
export function placeStructure(game, kind, x, y, rot = 0) {
  const structure = { kind, x, y, rot, born: game.time };
  game.world.structures.push(structure);
  return structure;
}

/** Pay for and place a piece; false when the spot or the purse refuses. */
export function buildAt(game, kind, x, y, rot = 0) {
  if (!canAfford(game.inv, RECIPES[kind].cost)) return false;
  if (!placementValid(game, kind, x, y)) return false;
  payCost(game.inv, RECIPES[kind].cost);
  placeStructure(game, kind, x, y, rot);
  return true;
}

/**
 * Tear down the piece standing at (x, y): half its materials come back as
 * salvage. Returns the demolished kind, or null when nothing stands there.
 */
export function demolishAt(game, x, y) {
  const structures = game.world.structures;
  for (let i = structures.length - 1; i >= 0; i -= 1) {
    const s = structures[i];
    if (Math.hypot(s.x - x, s.y - y) > footprint(s.kind)) continue;
    structures.splice(i, 1);
    for (const [item, n] of Object.entries(RECIPES[s.kind].cost)) {
      game.inv[item] += Math.floor(n / 2);
    }
    return s.kind;
  }
  return null;
}
