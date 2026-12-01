// world.js — the Wildwood itself: a seeded, deterministic forest of gatherable
// trees, rocks and berry bushes around a pond. The same seed always grows the
// same wood, so a staged scene (and a screenshot) is reproducible.

export const WORLD_W = 3200;
export const WORLD_H = 2400;
export const SPAWN = { x: WORLD_W / 2, y: WORLD_H / 2 };

/** Small fast seeded RNG (mulberry32): one stream per world, no Math.random. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hand-placed "hero" nodes around the spawn clearing, as offsets from SPAWN:
// the ground every screenshot is staged on is guaranteed to be dense.
const HERO_NODES = [
  { kind: 'tree', dx: -285, dy: -165 },
  { kind: 'tree', dx: 205, dy: -245 },
  { kind: 'tree', dx: -455, dy: 95 },
  { kind: 'tree', dx: 335, dy: 205 },
  { kind: 'tree', dx: -120, dy: 265 },
  { kind: 'tree', dx: 520, dy: -80 },
  { kind: 'rock', dx: 255, dy: 130 },
  { kind: 'rock', dx: -350, dy: -60 },
  { kind: 'rock', dx: 90, dy: -300 },
  { kind: 'bush', dx: 150, dy: 95 },
  { kind: 'bush', dx: -215, dy: 175 },
  { kind: 'bush', dx: -60, dy: -215 },
];

const NODE_STATS = {
  tree: { stock: 3, workTime: 0.9, radius: 30, yields: 'wood' },
  rock: { stock: 3, workTime: 1.1, radius: 26, yields: 'stone' },
  bush: { stock: 2, workTime: 0.5, radius: 24, yields: 'berries' },
};

function makeNode(kind, x, y, rng) {
  const stats = NODE_STATS[kind];
  return {
    kind, x, y,
    stock: stats.stock, maxStock: stats.stock,
    workTime: stats.workTime, radius: stats.radius, yields: stats.yields,
    work: 0,            // gather progress toward the next unit, 0..1
    shake: 0,           // visual shake timer while being worked
    regrow: 0,          // seconds until a bare bush fruits again
    variant: rng(),     // per-node look variation
    sway: rng() * Math.PI * 2,
  };
}

/** Grow a fresh world from `seed`: nodes, pond, ground patches and structures. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const nodes = [];
  for (const hero of HERO_NODES) nodes.push(makeNode(hero.kind, SPAWN.x + hero.dx, SPAWN.y + hero.dy, rng));

  const pond = { x: SPAWN.x + 470, y: SPAWN.y + 300, rx: 190, ry: 120 };
  const scatter = [['tree', 110], ['rock', 46], ['bush', 42]];
  for (const [kind, count] of scatter) {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 60) {
      guard += 1;
      const x = 90 + rng() * (WORLD_W - 180);
      const y = 90 + rng() * (WORLD_H - 180);
      if (Math.hypot(x - SPAWN.x, y - SPAWN.y) < 150) continue;      // keep the clearing clear
      if (ellipseHas(pond, x, y, 70)) continue;                       // nothing grows in the water
      if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 74)) continue;
      nodes.push(makeNode(kind, x, y, rng));
      placed += 1;
    }
  }

  // Ground dressing: grass tone patches, worn dirt, tufts — drawn once to an
  // offscreen canvas by render.js, so they only need to exist as data here.
  const patches = [];
  for (let i = 0; i < 260; i += 1) {
    patches.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, r: 40 + rng() * 130, tone: rng() });
  }
  const dirt = [];
  for (let i = 0; i < 46; i += 1) {
    dirt.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, r: 18 + rng() * 46, tone: rng() });
  }
  const tufts = [];
  for (let i = 0; i < 900; i += 1) {
    tufts.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, lean: rng() * 2 - 1, tall: 5 + rng() * 6 });
  }
  const flowers = [];
  for (let i = 0; i < 130; i += 1) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    if (ellipseHas(pond, x, y, 20)) continue;
    flowers.push({ x, y, hue: rng() });
  }

  return {
    seed, nodes, pond, patches, dirt, tufts, flowers, structures: [],
    w: WORLD_W, h: WORLD_H, cx: SPAWN.x, cy: SPAWN.y,
  };
}

/** True when (x, y) is inside the ellipse, grown by `pad` on both radii. */
export function ellipseHas(ellipse, x, y, pad = 0) {
  const dx = (x - ellipse.x) / (ellipse.rx + pad);
  const dy = (y - ellipse.y) / (ellipse.ry + pad);
  return dx * dx + dy * dy <= 1;
}

export function inPond(world, x, y, pad = 0) {
  return ellipseHas(world.pond, x, y, pad);
}

/** The nearest node to (x, y) within maxDist, optionally of the given kinds. */
export function nearestNode(world, x, y, maxDist, kinds = null) {
  let best = null;
  let bestDist = maxDist;
  for (const node of world.nodes) {
    if (kinds !== null && !kinds.includes(node.kind)) continue;
    if (node.stock <= 0) continue;   // stumps and bare bushes have nothing to give
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestDist) { best = node; bestDist = d; }
  }
  return best;
}

/** Every node whose centre is within `dist` of (x, y). */
export function nodesNear(world, x, y, dist) {
  return world.nodes.filter((n) => Math.hypot(n.x - x, n.y - y) <= dist);
}

/** Per-second world upkeep: bushes fruit again, gather shake settles. */
export function updateWorld(world, dt) {
  for (const node of world.nodes) {
    if (node.shake > 0) node.shake = Math.max(0, node.shake - dt * 3);
    if (node.kind === 'bush' && node.stock <= 0) {
      node.regrow -= dt;
      if (node.regrow <= 0) { node.stock = node.maxStock; node.work = 0; }
    }
  }
}
