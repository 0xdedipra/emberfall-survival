// survival.js — the pressures that make it a survival game: a day/night clock
// and the health and hunger it drives. Fed and warm by a fire you mend;
// starving or bitten, you fade.

export const DAY_LENGTH = 240;          // real seconds per full 24-hour cycle
export const START_HOUR = 8;            // day one begins mid-morning
export const HUNGER_DRAIN = 100 / 190;  // a full belly lasts about three minutes
export const STARVE_DAMAGE = 2.2;       // health per second at zero hunger
export const FIRE_REGEN = 1.6;          // health per second, fed and by a fire
export const FIRE_COMFORT = 165;        // distance at which a campfire warms you

/** A fresh clock: day one, morning, running. */
export function createClock() {
  return { hour: START_HOUR, day: 1, frozen: false, dawnToast: false };
}

/** Advance the clock; crossing 06:00 starts a new day (and says so, once). */
export function advanceClock(game, dt) {
  const clock = game.clock;
  if (clock.frozen) return;
  const before = clock.hour;
  clock.hour += (dt * 24) / DAY_LENGTH;
  if (clock.hour >= 24) clock.hour -= 24;
  if (before < 6 && clock.hour >= 6) {
    clock.day += 1;
    clock.dawnToast = true;
  }
}

/**
 * How dark the world is at `hour`, 0 (bright day) to 0.86 (deep night):
 * dawn ramps 5:30–7:00, dusk ramps 17:30–19:30, night between.
 */
export function darknessAt(hour) {
  if (hour >= 7 && hour < 17.5) return 0;
  if (hour >= 5.5 && hour < 7) return 0.86 * (1 - (hour - 5.5) / 1.5);
  if (hour >= 17.5 && hour < 19.5) return 0.86 * ((hour - 17.5) / 2);
  return 0.86;
}

/** The warm dusk/dawn tint strength at `hour`, 0..1 (peaks as the sun sits low). */
export function glowAt(hour) {
  if (hour >= 17 && hour < 20) return Math.sin(((hour - 17) / 3) * Math.PI);
  if (hour >= 5 && hour < 7.5) return Math.sin(((hour - 5) / 2.5) * Math.PI) * 0.7;
  return 0;
}

export function isNight(hour) {
  return darknessAt(hour) > 0.45;
}

/** The name of the light: Dawn, Day, Dusk or Night, for labels and status. */
export function phaseLabel(hour) {
  if (hour >= 5.5 && hour < 7.5) return 'Dawn';
  if (hour >= 7.5 && hour < 17) return 'Day';
  if (hour >= 17 && hour < 19.5) return 'Dusk';
  return 'Night';
}

/** Distance to the nearest placed campfire, or Infinity when there is none. */
export function nearestFireDistance(game, x, y) {
  let best = Infinity;
  for (const s of game.world.structures) {
    if (s.kind !== 'campfire') continue;
    best = Math.min(best, Math.hypot(s.x - x, s.y - y));
  }
  return best;
}

export function nearFire(game) {
  return nearestFireDistance(game, game.player.x, game.player.y) <= FIRE_COMFORT;
}

/**
 * One tick of the body's economy. Hunger always drains; an empty belly eats
 * health; a fed survivor beside a campfire slowly mends. Death is flagged on
 * game.over for main.js to present.
 */
export function updateVitals(game, dt) {
  const vitals = game.vitals;
  if (vitals.health <= 0) return;
  vitals.hunger = Math.max(0, vitals.hunger - HUNGER_DRAIN * dt);
  if (vitals.hunger <= 0) {
    vitals.health = Math.max(0, vitals.health - STARVE_DAMAGE * dt);
    vitals.starving = true;
  } else {
    vitals.starving = false;
    if (vitals.hunger > 40 && nearFire(game)) {
      vitals.health = Math.min(100, vitals.health + FIRE_REGEN * dt);
    }
  }
  if (vitals.health <= 0) game.over = true;
}

/** Eat one berry: +30 hunger, a whisper of health. Returns false with none. */
export function eatBerry(game) {
  if (game.inv.berries <= 0) return false;
  game.inv.berries -= 1;
  game.vitals.hunger = Math.min(100, game.vitals.hunger + 30);
  game.vitals.health = Math.min(100, game.vitals.health + 2);
  return true;
}

/** "Day 2 · 14:20" for the HUD and the status line. */
export function clockLabel(clock) {
  const hh = Math.floor(clock.hour);
  const mm = Math.floor((clock.hour - hh) * 60);
  return `Day ${clock.day} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
