// creatures.js — the wolves of the Wildwood. By day they skulk and wander;
// by night they hunt, eyes first — but no wolf willingly steps into the
// light of a campfire, and an axe teaches the bold ones manners.

import { isNight, nearestFireDistance } from './survival.js';
import { addToast } from './player.js';
import { blip } from './audio.js';

export const WOLF_COUNT = 6;
export const FIRE_SAFE = 175;     // wolves will not close inside this of a fire
export const BITE_RANGE = 32;
export const BITE_DAMAGE = 9;
export const HUNT_RANGE = 470;    // how far a night wolf smells the survivor

function makeWolf(x, y, rng) {
  return {
    x, y, hp: 3,
    dirX: 1, dirY: 0,
    state: 'wander',       // wander | hunt | stalk | flee | dead
    wanderT: 0, tx: x, ty: y,
    biteT: 0, fleeT: 0, deadT: 0,
    phase: rng() * Math.PI * 2,
    speedJitter: 0.85 + rng() * 0.3,
  };
}

/** A pack scattered around the world's rim, away from the spawn clearing. */
export function createWolves(world, rng) {
  const wolves = [];
  for (let i = 0; i < WOLF_COUNT; i += 1) {
    const angle = (i / WOLF_COUNT) * Math.PI * 2 + rng() * 0.7;
    const dist = 620 + rng() * 380;
    const x = Math.max(60, Math.min(world.w - 60, world.cx + Math.cos(angle) * dist));
    const y = Math.max(60, Math.min(world.h - 60, world.cy + Math.sin(angle) * dist));
    wolves.push(makeWolf(x, y, rng));
  }
  return wolves;
}

function pickWanderTarget(game, wolf) {
  const rng = game.rng;
  wolf.tx = Math.max(50, Math.min(game.world.w - 50, wolf.x + (rng() - 0.5) * 520));
  wolf.ty = Math.max(50, Math.min(game.world.h - 50, wolf.y + (rng() - 0.5) * 520));
  wolf.wanderT = 2.5 + rng() * 3.5;
}

function moveToward(wolf, x, y, speed, dt) {
  const dx = x - wolf.x;
  const dy = y - wolf.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) return d;
  wolf.dirX = dx / d;
  wolf.dirY = dy / d;
  wolf.x += (dx / d) * speed * dt;
  wolf.y += (dy / d) * speed * dt;
  return d;
}

/** One tick of the pack: wander, hunt, bite, flee, and keep out of the firelight. */
export function updateWolves(game, dt) {
  const p = game.player;
  const night = isNight(game.clock.hour);
  // The pack announces the dark, once a night, from somewhere out in the trees.
  if (night && !game.howledTonight) {
    game.howledTonight = true;
    blip('howl');
  }
  if (!night) game.howledTonight = false;
  for (const wolf of game.wolves) {
    if (wolf.state === 'dead') {
      wolf.deadT -= dt;
      if (wolf.deadT <= 0) {  // the wood provides: a fresh wolf pads in from the rim
        const angle = game.rng() * Math.PI * 2;
        wolf.x = game.world.cx + Math.cos(angle) * 900;
        wolf.y = game.world.cy + Math.sin(angle) * 900;
        wolf.hp = 3;
        wolf.state = 'wander';
      }
      continue;
    }
    if (wolf.biteT > 0) wolf.biteT -= dt;

    const distPlayer = Math.hypot(p.x - wolf.x, p.y - wolf.y);
    const fireDist = nearestFireDistance(game, wolf.x, wolf.y);
    const playerByFire = nearestFireDistance(game, p.x, p.y) < FIRE_SAFE;

    if (wolf.state === 'flee') {
      wolf.fleeT -= dt;
      // Run directly away from the survivor, fast, until the nerve returns.
      moveToward(wolf, wolf.x + (wolf.x - p.x), wolf.y + (wolf.y - p.y), 215, dt);
      if (wolf.fleeT <= 0) wolf.state = 'wander';
      continue;
    }

    if (night && distPlayer < HUNT_RANGE) {
      // Hunt — but the firelight is a wall no hunger talks them through.
      if (fireDist < FIRE_SAFE && playerByFire) {
        wolf.state = 'stalk';
        const fx = game.world.structures.find((s) => s.kind === 'campfire');
        if (fx) {
          const away = Math.atan2(wolf.y - fx.y, wolf.x - fx.x);
          moveToward(wolf, fx.x + Math.cos(away) * (FIRE_SAFE + 26), fx.y + Math.sin(away) * (FIRE_SAFE + 26), 90, dt);
        }
      } else {
        wolf.state = 'hunt';
        moveToward(wolf, p.x, p.y, 128 * wolf.speedJitter, dt);
        if (distPlayer < BITE_RANGE && wolf.biteT <= 0) {
          wolf.biteT = 1.2;
          game.vitals.health = Math.max(0, game.vitals.health - BITE_DAMAGE);
          p.hurtT = 1;
          blip('hurt');
          addToast(game, p.x, p.y - 52, `-${BITE_DAMAGE} Health`, '#ff8080');
          if (game.vitals.health <= 0) game.over = true;
        }
      }
    } else {
      wolf.state = 'wander';
      wolf.wanderT -= dt;
      if (wolf.wanderT <= 0 || Math.hypot(wolf.tx - wolf.x, wolf.ty - wolf.y) < 12) pickWanderTarget(game, wolf);
      moveToward(wolf, wolf.tx, wolf.ty, 42 * wolf.speedJitter, dt);
      if (distPlayer < 110) moveToward(wolf, wolf.x + (wolf.x - p.x), wolf.y + (wolf.y - p.y), 120, dt); // skittish by day
    }
  }
}

/** The axe connects: every wolf in the swing arc ahead takes a hit. */
export function swingAtWolves(game) {
  const p = game.player;
  for (const wolf of game.wolves) {
    if (wolf.state === 'dead') continue;
    const dx = wolf.x - p.x;
    const dy = wolf.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 74) continue;
    const dot = (dx / (d || 1)) * p.dirX + (dy / (d || 1)) * p.dirY;
    if (dot < 0.25) continue;
    wolf.hp -= 1;
    wolf.x += (dx / (d || 1)) * 22;
    wolf.y += (dy / (d || 1)) * 22;
    blip('hit');
    if (wolf.hp <= 0) {
      wolf.state = 'dead';
      wolf.deadT = 20;
      addToast(game, wolf.x, wolf.y - 30, 'Wolf down!', '#ffe9a8');
    } else {
      wolf.state = 'flee';
      wolf.fleeT = 2.6;
      addToast(game, wolf.x, wolf.y - 30, 'Wolf driven off!', '#ffe9a8');
    }
  }
}
