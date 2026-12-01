// render.js — everything the eye gets: the wood, its creatures and camp, the
// dark that falls on it, and the HUD a survivor reads at a glance. Plain
// Canvas 2D, drawn fresh each frame from game state; the ground is painted
// once to an offscreen canvas because it never changes.

import { darknessAt, glowAt, clockLabel } from './survival.js';
import { RECIPES, HOTBAR, costLabel, canAfford, footprint } from './crafting.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

let lightCanvas = null;
let animNow = 0;   // the frame's animation clock, shared with the HUD blink

/** Screen-space camera: keep the survivor centred, clamp to the world. */
export function cameraFor(game, view) {
  const maxX = Math.max(0, game.world.w - view.w);
  const maxY = Math.max(0, game.world.h - view.h);
  return {
    x: Math.max(0, Math.min(maxX, game.player.x - view.w / 2)),
    y: Math.max(0, Math.min(maxY, game.player.y - view.h / 2)),
  };
}

/** Paint the unchanging ground — grass tones, dirt, tufts, the pond — once. */
function prerenderGround(world) {
  const canvas = document.createElement('canvas');
  canvas.width = world.w;
  canvas.height = world.h;
  const g = canvas.getContext('2d');
  g.fillStyle = '#5d7d35';
  g.fillRect(0, 0, world.w, world.h);
  for (const patch of world.patches) {
    g.fillStyle = patch.tone > 0.5 ? 'rgba(112, 143, 62, 0.35)' : 'rgba(74, 102, 40, 0.35)';
    g.beginPath();
    g.ellipse(patch.x, patch.y, patch.r, patch.r * 0.62, patch.tone * 3, 0, Math.PI * 2);
    g.fill();
  }
  for (const patch of world.dirt) {
    g.fillStyle = 'rgba(133, 106, 66, 0.30)';
    g.beginPath();
    g.ellipse(patch.x, patch.y, patch.r, patch.r * 0.6, patch.tone * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(38, 56, 22, 0.5)';
  g.lineWidth = 1.4;
  for (const tuft of world.tufts) {
    g.beginPath();
    g.moveTo(tuft.x, tuft.y);
    g.lineTo(tuft.x + tuft.lean * 3, tuft.y - tuft.tall);
    g.moveTo(tuft.x + 2, tuft.y);
    g.lineTo(tuft.x + 2 + tuft.lean * 2, tuft.y - tuft.tall * 0.7);
    g.stroke();
  }
  // Wildflowers: small bright knots of colour dotted through the grass.
  for (const flower of world.flowers) {
    g.fillStyle = flower.hue > 0.66 ? '#e8e4f2' : flower.hue > 0.33 ? '#f2d06b' : '#e88bb0';
    g.beginPath(); g.arc(flower.x, flower.y, 2.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(flower.x + 4, flower.y + 2, 1.7, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(flower.x - 3, flower.y + 3, 1.7, 0, Math.PI * 2); g.fill();
  }
  // The pond: sand rim, deep water, a lighter heart, fixed sparkles.
  const pond = world.pond;
  g.fillStyle = '#a98f5f';
  g.beginPath(); g.ellipse(pond.x, pond.y, pond.rx + 14, pond.ry + 12, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2d688c';
  g.beginPath(); g.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#3d86ad';
  g.beginPath(); g.ellipse(pond.x - 18, pond.y - 8, pond.rx * 0.68, pond.ry * 0.62, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 14; i += 1) {
    const a = i * 2.39996; // golden angle: even, deterministic scatter
    const r = 0.25 + ((i * 37) % 60) / 100;
    g.fillRect(pond.x + Math.cos(a) * pond.rx * r, pond.y + Math.sin(a) * pond.ry * r, 3, 2);
  }
  return canvas;
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** A soft shadow blob under anything that stands on the ground. */
function shadow(ctx, x, y, rx) {
  ctx.fillStyle = 'rgba(20, 26, 10, 0.28)';
  ellipse(ctx, x, y, rx, rx * 0.36);
}

function drawTree(ctx, node, time) {
  const shakeX = node.shake > 0 ? Math.sin(time * 42 + node.x) * node.shake * 2.4 : 0;
  shadow(ctx, node.x, node.y + 16, 26);
  if (node.stock <= 0) {  // a stump is all a felled tree leaves
    ctx.fillStyle = '#7a5a38';
    ctx.fillRect(node.x - 7, node.y + 2, 14, 13);
    ctx.fillStyle = '#c9a06b';
    ellipse(ctx, node.x, node.y + 3, 7, 3);
    return;
  }
  ctx.fillStyle = '#6e4f2c';
  ctx.fillRect(node.x - 5 + shakeX * 0.3, node.y - 12, 10, 28);
  const greens = ['#3f6123', '#4c7329', '#36551f'];
  const blobs = [[0, -34, 30], [-20, -20, 22], [20, -20, 22], [0, -52, 20]];
  blobs.forEach(([bx, by, r], i) => {
    ctx.fillStyle = greens[(i + Math.floor(node.variant * 3)) % 3];
    ellipse(ctx, node.x + bx + shakeX, node.y + by, r, r * 0.88);
  });
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ellipse(ctx, node.x - 9 + shakeX, node.y - 44, 12, 8);
}

function drawRock(ctx, node) {
  shadow(ctx, node.x, node.y + 10, 24);
  ctx.fillStyle = node.stock <= 0 ? '#6d6d66' : '#8b8d84';
  const s = node.stock <= 0 ? 0.55 : 1;
  ctx.beginPath();
  ctx.moveTo(node.x - 24 * s, node.y + 10);
  ctx.lineTo(node.x - 14 * s, node.y - 12 * s);
  ctx.lineTo(node.x + 4 * s, node.y - 20 * s);
  ctx.lineTo(node.x + 22 * s, node.y - 4 * s);
  ctx.lineTo(node.x + 24 * s, node.y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(node.x - 14 * s, node.y - 12 * s);
  ctx.lineTo(node.x + 4 * s, node.y - 20 * s);
  ctx.lineTo(node.x + 10 * s, node.y - 2 * s);
  ctx.lineTo(node.x - 4 * s, node.y + 2 * s);
  ctx.closePath();
  ctx.fill();
}

function drawBush(ctx, node) {
  shadow(ctx, node.x, node.y + 10, 20);
  if (node.stock <= 0) {  // bare twigs while the berries grow back
    ctx.strokeStyle = '#6b4e2e';
    ctx.lineWidth = 2.4;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(node.x, node.y + 8);
      ctx.lineTo(node.x + i * 11, node.y - 10 - Math.abs(i) * -3);
      ctx.stroke();
    }
    return;
  }
  ctx.fillStyle = '#466e26';
  ellipse(ctx, node.x, node.y - 4, 24, 17);
  ellipse(ctx, node.x - 13, node.y + 2, 15, 11);
  ellipse(ctx, node.x + 13, node.y + 2, 15, 11);
  ctx.fillStyle = '#d63b47';
  const spots = [[-12, -8], [2, -14], [13, -4], [-4, 2], [9, 6], [-15, 3]];
  for (const [sx, sy] of spots) ellipse(ctx, node.x + sx, node.y + sy, 3.2, 3.2);
}

function drawCampfire(ctx, s, time) {
  shadow(ctx, s.x, s.y + 10, 26);
  ctx.fillStyle = '#7d7f78';
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    ellipse(ctx, s.x + Math.cos(a) * 21, s.y + Math.sin(a) * 13, 5.4, 4.4);
  }
  ctx.strokeStyle = '#6e4f2c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(s.x - 13, s.y + 6); ctx.lineTo(s.x + 13, s.y - 4);
  ctx.moveTo(s.x - 13, s.y - 4); ctx.lineTo(s.x + 13, s.y + 6);
  ctx.stroke();
  const flick = 1 + Math.sin(time * 11 + s.x) * 0.13 + Math.sin(time * 23 + s.y) * 0.06;
  ctx.fillStyle = '#e86a17';
  ellipse(ctx, s.x, s.y - 8 * flick, 10.5, 15 * flick);
  ctx.fillStyle = '#f7b733';
  ellipse(ctx, s.x, s.y - 5 * flick, 6.4, 9.5 * flick);
  ctx.fillStyle = '#fff3b0';
  ellipse(ctx, s.x, s.y - 2, 3, 4.6 * flick);
  // Embers: three sparks riding the heat, each on its own slow loop.
  ctx.fillStyle = 'rgba(255, 170, 60, 0.85)';
  for (let i = 0; i < 3; i += 1) {
    const loop = (time * 0.45 + i * 0.37 + s.x * 0.01) % 1;
    const ex = s.x + Math.sin(loop * 9 + i * 2.4) * 7;
    const ey = s.y - 12 - loop * 30;
    ctx.globalAlpha = 1 - loop;
    ellipse(ctx, ex, ey, 1.7, 1.7);
  }
  ctx.globalAlpha = 1;
}

function drawWall(ctx, s) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.rot ? Math.PI / 2 : 0);
  shadow(ctx, 0, 8, 44);
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(-46, -14, 92, 11);
  ctx.fillRect(-46, -1, 92, 11);
  ctx.fillStyle = '#75512c';
  ctx.fillRect(-40, -20, 9, 34);
  ctx.fillRect(31, -20, 9, 34);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(-46, -4, 92, 2);
  ctx.restore();
}

function drawHut(ctx, s, dark) {
  shadow(ctx, s.x, s.y + 34, 66);
  ctx.fillStyle = '#7d5a33';
  ctx.fillRect(s.x - 56, s.y - 26, 112, 58);
  ctx.fillStyle = '#8f683c';
  for (let i = 0; i < 4; i += 1) ctx.fillRect(s.x - 56, s.y - 26 + i * 15, 112, 2.4);
  ctx.fillStyle = '#5d4023';
  ctx.beginPath();
  ctx.moveTo(s.x - 68, s.y - 24);
  ctx.lineTo(s.x, s.y - 66);
  ctx.lineTo(s.x + 68, s.y - 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4a341d';
  ctx.fillRect(s.x - 13, s.y - 4, 26, 36);           // door
  ctx.fillStyle = dark > 0.2 ? '#ffca6a' : '#bcd6e8'; // the lamp within
  ctx.fillRect(s.x + 26, s.y - 14, 18, 16);
  ctx.strokeStyle = '#5d4023';
  ctx.lineWidth = 2;
  ctx.strokeRect(s.x + 26, s.y - 14, 18, 16);
}

function drawWolf(ctx, wolf, dark, time) {
  if (wolf.state === 'dead') {
    ctx.save();
    ctx.translate(wolf.x, wolf.y);
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#33363d';
    ellipse(ctx, 0, 4, 26, 9);
    ctx.restore();
    return;
  }
  shadow(ctx, wolf.x, wolf.y + 12, 26);
  const bob = Math.sin(time * 7 + wolf.phase) * 1.6;
  const fx = wolf.dirX >= 0 ? 1 : -1;
  ctx.save();
  ctx.translate(wolf.x, wolf.y + bob * 0.3);
  ctx.scale(fx, 1);
  ctx.fillStyle = dark > 0.4 ? '#23262e' : '#3c414d';
  ellipse(ctx, 0, 0, 27, 13);                        // body
  ellipse(ctx, 24, -8, 12, 9.5);                     // head
  ctx.beginPath();                                   // ears
  ctx.moveTo(17, -15); ctx.lineTo(20, -23); ctx.lineTo(24, -15);
  ctx.moveTo(25, -16); ctx.lineTo(29, -23); ctx.lineTo(32, -15);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = ctx.fillStyle;                   // tail
  ctx.lineWidth = 4.4;
  ctx.beginPath(); ctx.moveTo(-25, -3); ctx.lineTo(-37, 3 + bob); ctx.stroke();
  ctx.lineWidth = 4;                                 // legs
  for (const lx of [-16, -7, 12, 20]) {
    ctx.beginPath(); ctx.moveTo(lx, 9); ctx.lineTo(lx, 17); ctx.stroke();
  }
  ctx.restore();
  // The eyes: pale by day, burning coals by night — the first thing you see.
  const eyeSpread = 4.6;
  const ex = wolf.x + wolf.dirX * 26;
  const ey = wolf.y - 9 + bob * 0.3;
  const px = -wolf.dirY, py = wolf.dirX;
  if (dark > 0.25) {
    const deep = dark > 0.5;
    ctx.fillStyle = deep ? 'rgba(255, 190, 60, 0.38)' : 'rgba(255, 190, 60, 0.28)';
    ellipse(ctx, ex, ey, deep ? 12 : 9.5, deep ? 8 : 6.5);
    ctx.fillStyle = '#ffd34d';
    ellipse(ctx, ex + px * eyeSpread, ey + py * eyeSpread, deep ? 2.6 : 2.1, deep ? 2.6 : 2.1);
    ellipse(ctx, ex - px * eyeSpread, ey - py * eyeSpread, deep ? 2.6 : 2.1, deep ? 2.6 : 2.1);
    return;
  }
  ctx.fillStyle = '#e8e4d8';
  ellipse(ctx, ex + px * eyeSpread, ey + py * eyeSpread, 2.1, 2.1);
  ellipse(ctx, ex - px * eyeSpread, ey - py * eyeSpread, 2.1, 2.1);
}

function drawPlayer(ctx, game) {
  const p = game.player;
  const time = game.animT;
  shadow(ctx, p.x, p.y + 15, 17);
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
  const faceX = Math.abs(p.dirX) > Math.abs(p.dirY) ? Math.sign(p.dirX) : 0;
  const faceY = Math.abs(p.dirY) >= Math.abs(p.dirX) ? Math.sign(p.dirY) : 0;

  ctx.fillStyle = '#4c3a28';                          // legs
  const step = p.moving ? Math.sin(p.walkPhase) * 5 : 0;
  ctx.fillRect(p.x - 8 + step * 0.5, p.y + 6, 6, 11);
  ctx.fillRect(p.x + 2 - step * 0.5, p.y + 6, 6, 11);
  ctx.fillStyle = '#b5542c';                          // tunic
  roundRect(ctx, p.x - 11, p.y - 10 + bob * 0.4, 22, 19, 5);
  ctx.fill();
  ctx.fillStyle = '#7d3c1c';
  ctx.fillRect(p.x - 11, p.y + 2 + bob * 0.4, 22, 3.4);
  ctx.fillStyle = '#eec39a';                          // head
  ellipse(ctx, p.x + faceX * 2, p.y - 19 + bob * 0.4, 8.6, 9.4);
  ctx.fillStyle = '#5d4023';                          // hair
  ctx.beginPath();
  ctx.ellipse(p.x + faceX * 2, p.y - 23 + bob * 0.4, 8.8, 5.6, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c2016';                          // eyes
  ellipse(ctx, p.x + faceX * 4 - 3 + faceY * 0, p.y - 18 + bob * 0.4, 1.3, 1.6);
  ellipse(ctx, p.x + faceX * 4 + 3, p.y - 18 + bob * 0.4, 1.3, 1.6);

  if (p.tool === 'axe' && p.hasAxe) drawHeldAxe(ctx, game);
  if (p.hurtT > 0) {
    ctx.fillStyle = `rgba(214, 48, 49, ${0.30 * p.hurtT})`;
    ellipse(ctx, p.x, p.y - 6, 20, 26);
  }
  // Gather ring: the work filling up over the survivor's head.
  if (p.gatherNode) {
    const node = p.gatherNode;
    ctx.strokeStyle = 'rgba(20,20,16,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y - 40, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffd34d';
    ctx.beginPath(); ctx.arc(p.x, p.y - 40, 9, -Math.PI / 2, -Math.PI / 2 + node.work * Math.PI * 2); ctx.stroke();
  }
}

function drawHeldAxe(ctx, game) {
  const p = game.player;
  const swing = p.swingT > 0 ? 1 - p.swingT / 0.28 : 0;
  const arc = p.swingT > 0 ? -1.9 + swing * 2.6 : 0.5;
  const base = Math.atan2(p.dirY, p.dirX);
  const hx = p.x + Math.cos(base) * 13;
  const hy = p.y - 2 + Math.sin(base) * 13;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(base + arc);
  ctx.strokeStyle = '#8a6238';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(17, 0); ctx.stroke();
  ctx.fillStyle = '#9aa0a8';
  ctx.beginPath();
  ctx.moveTo(13, -6); ctx.lineTo(21, -3); ctx.lineTo(21, 4); ctx.lineTo(13, 5);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  if (p.swingT > 0) {  // the pale sweep of the swing itself
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 40, base + arc - 0.7, base + arc + 0.4);
    ctx.stroke();
  }
}

/** Firelight and moonlight: a darkness sheet with the fires punched out. */
function drawLighting(ctx, game, view) {
  const dark = darknessAt(game.clock.hour);
  const warm = glowAt(game.clock.hour);
  if (warm > 0) {
    ctx.fillStyle = `rgba(255, 116, 44, ${(warm * 0.10).toFixed(3)})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }
  if (dark <= 0.01) return;
  if (!lightCanvas) lightCanvas = document.createElement('canvas');
  if (lightCanvas.width !== view.w || lightCanvas.height !== view.h) {
    lightCanvas.width = view.w;
    lightCanvas.height = view.h;
  }
  const l = lightCanvas.getContext('2d');
  l.clearRect(0, 0, view.w, view.h);
  l.fillStyle = `rgba(8, 10, 34, ${dark.toFixed(3)})`;
  l.fillRect(0, 0, view.w, view.h);
  l.globalCompositeOperation = 'destination-out';
  const cam = game.cam;
  const hole = (wx, wy, radius, strength) => {
    const x = wx - cam.x;
    const y = wy - cam.y;
    if (x < -radius || y < -radius || x > view.w + radius || y > view.h + radius) return;
    const grad = l.createRadialGradient(x, y, radius * 0.12, x, y, radius);
    grad.addColorStop(0, `rgba(0,0,0,${strength})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    l.fillStyle = grad;
    l.beginPath(); l.arc(x, y, radius, 0, Math.PI * 2); l.fill();
  };
  for (const s of game.world.structures) {
    if (s.kind === 'campfire') hole(s.x, s.y, 195 + Math.sin(game.animT * 9 + s.x) * 9, 0.96);
    if (s.kind === 'hut') hole(s.x, s.y, 62, 0.4);
  }
  hole(game.player.x, game.player.y, 92, 0.45);
  l.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
  // Warm bloom over each fire, laid on top of the dark.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of game.world.structures) {
    if (s.kind !== 'campfire') continue;
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, 120);
    grad.addColorStop(0, 'rgba(255, 140, 40, 0.20)');
    grad.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, 120, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** The little drawn glyphs the HUD uses in place of image files. */
export function drawItemIcon(ctx, kind, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'wood') {
    ctx.fillStyle = '#8a6238';
    roundRect(ctx, -s * 0.5, -s * 0.22, s, s * 0.44, s * 0.2); ctx.fill();
    ctx.fillStyle = '#c9a06b';
    ellipse(ctx, s * 0.32, 0, s * 0.17, s * 0.2);
    ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(s * 0.32, 0, s * 0.09, 0, Math.PI * 2); ctx.stroke();
  } else if (kind === 'stone') {
    ctx.fillStyle = '#9a9c94';
    ctx.beginPath();
    ctx.moveTo(-s * 0.46, s * 0.3); ctx.lineTo(-s * 0.2, -s * 0.3); ctx.lineTo(s * 0.26, -s * 0.36);
    ctx.lineTo(s * 0.48, s * 0.08); ctx.lineTo(s * 0.3, s * 0.34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, -s * 0.3); ctx.lineTo(s * 0.26, -s * 0.36); ctx.lineTo(s * 0.1, s * 0.02);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'berries') {
    ctx.fillStyle = '#d63b47';
    ellipse(ctx, -s * 0.16, s * 0.08, s * 0.24, s * 0.24);
    ellipse(ctx, s * 0.18, s * 0.12, s * 0.22, s * 0.22);
    ellipse(ctx, s * 0.02, -s * 0.14, s * 0.22, s * 0.22);
    ctx.fillStyle = '#4c7329';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.3); ctx.lineTo(s * 0.2, -s * 0.46); ctx.lineTo(s * 0.3, -s * 0.24);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'planks') {
    ctx.fillStyle = '#c9a06b';
    ctx.fillRect(-s * 0.48, -s * 0.3, s * 0.96, s * 0.26);
    ctx.fillStyle = '#bb9057';
    ctx.fillRect(-s * 0.42, 0.02, s * 0.96, s * 0.26);
    ctx.strokeStyle = 'rgba(90,60,25,0.6)'; ctx.lineWidth = 1.2;
    ctx.strokeRect(-s * 0.48, -s * 0.3, s * 0.96, s * 0.26);
  } else if (kind === 'axe') {
    ctx.strokeStyle = '#8a6238'; ctx.lineWidth = s * 0.13;
    ctx.beginPath(); ctx.moveTo(-s * 0.3, s * 0.42); ctx.lineTo(s * 0.24, -s * 0.2); ctx.stroke();
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(s * 0.05, -s * 0.42); ctx.lineTo(s * 0.46, -s * 0.3); ctx.lineTo(s * 0.4, s * 0.08); ctx.lineTo(s * 0.08, -s * 0.05);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'campfire') {
    ctx.fillStyle = '#e86a17';
    ellipse(ctx, 0, -s * 0.05, s * 0.2, s * 0.34);
    ctx.fillStyle = '#f7b733';
    ellipse(ctx, 0, s * 0.04, s * 0.12, s * 0.2);
    ctx.strokeStyle = '#6e4f2c'; ctx.lineWidth = s * 0.11;
    ctx.beginPath(); ctx.moveTo(-s * 0.34, s * 0.36); ctx.lineTo(s * 0.34, s * 0.2); ctx.stroke();
  } else if (kind === 'wall') {
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(-s * 0.46, -s * 0.24, s * 0.92, s * 0.2);
    ctx.fillRect(-s * 0.46, s * 0.04, s * 0.92, s * 0.2);
    ctx.fillStyle = '#75512c';
    ctx.fillRect(-s * 0.34, -s * 0.36, s * 0.14, s * 0.68);
    ctx.fillRect(s * 0.22, -s * 0.36, s * 0.14, s * 0.68);
  } else if (kind === 'hut') {
    ctx.fillStyle = '#7d5a33';
    ctx.fillRect(-s * 0.36, -s * 0.02, s * 0.72, s * 0.4);
    ctx.fillStyle = '#5d4023';
    ctx.beginPath();
    ctx.moveTo(-s * 0.46, -s * 0.02); ctx.lineTo(0, -s * 0.42); ctx.lineTo(s * 0.46, -s * 0.02);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffca6a';
    ctx.fillRect(-s * 0.09, s * 0.1, s * 0.18, s * 0.2);
  } else if (kind === 'hands') {
    ctx.fillStyle = '#eec39a';
    ellipse(ctx, 0, s * 0.08, s * 0.3, s * 0.34);
    ctx.fillRect(-s * 0.3, -s * 0.34, s * 0.12, s * 0.34);
    ctx.fillRect(-s * 0.1, -s * 0.42, s * 0.12, s * 0.4);
    ctx.fillRect(s * 0.1, -s * 0.36, s * 0.12, s * 0.36);
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12, 14, 8, 0.62)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 233, 168, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawBar(ctx, x, y, w, label, value, color, icon) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `600 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(label.toUpperCase(), x, y - 3);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, x, y, w, 13, 6);
  ctx.fill();
  ctx.fillStyle = color;
  if (value > 0.5) {
    roundRect(ctx, x, y, (w * Math.min(100, value)) / 100, 13, 6);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = `700 10px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.ceil(value)}`, x + w - 4, y + 10.5);
  if (icon === 'hunger' && value < 25) {
    ctx.fillStyle = `rgba(255, 90, 60, ${0.6 + Math.sin(animNow * 5) * 0.4})`;
    ctx.textAlign = 'left';
    ctx.fillText('!', x + w + 6, y + 11);
  }
}

/** The sun/moon dial, top-right: a small sky with the hour riding around it. */
function drawDial(ctx, game, cx, cy) {
  const hour = game.clock.hour;
  const dark = darknessAt(hour);
  const grad = ctx.createLinearGradient(cx, cy - 40, cx, cy + 40);
  grad.addColorStop(0, dark > 0.5 ? '#141a3d' : '#7ec3e8');
  grad.addColorStop(1, dark > 0.5 ? '#232a52' : '#cfe8b8');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, 38, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,168,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const isDay = hour >= 6 && hour < 18;
  const frac = isDay ? (hour - 6) / 12 : ((hour + 24 - 18) % 24) / 12;
  const angle = Math.PI + frac * Math.PI;
  const bx = cx + Math.cos(angle) * 26;
  const by = cy + Math.sin(angle) * 26;
  if (isDay) {
    ctx.fillStyle = '#ffd34d';
    ellipse(ctx, bx, by, 8, 8);
    ctx.strokeStyle = 'rgba(255, 211, 77, 0.7)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(a) * 10.5, by + Math.sin(a) * 10.5);
      ctx.lineTo(bx + Math.cos(a) * 13.5, by + Math.sin(a) * 13.5);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#e8ecf4';
    ellipse(ctx, bx, by, 7.4, 7.4);
    ctx.fillStyle = dark > 0.5 ? '#232a52' : '#cfe8b8';
    ellipse(ctx, bx + 3, by - 2, 6, 6);
  }
  ctx.fillStyle = '#2c2416';
  ctx.fillRect(cx - 38, cy + 24, 76, 3);
  ctx.fillStyle = '#fff';
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(clockLabel(game.clock), cx, cy + 58);
}

/** Bottom-centre strip: what you carry, and what your hands are doing. */
function drawInventory(ctx, game, view) {
  const items = ['wood', 'stone', 'berries', 'planks'];
  const slot = 56;
  const gap = 6;
  const toolsWidth = HOTBAR.length * slot + (HOTBAR.length - 1) * gap;
  const invWidth = items.length * slot + (items.length - 1) * gap;
  const total = invWidth + 18 + toolsWidth;
  const x0 = (view.w - total) / 2;
  const y = view.h - slot - 14;
  panel(ctx, x0 - 10, y - 8, total + 20, slot + 16);
  items.forEach((item, i) => {
    const x = x0 + i * (slot + gap);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, y, slot, slot, 8); ctx.fill();
    drawItemIcon(ctx, item, x + slot / 2, y + slot / 2 - 4, 30);
    ctx.fillStyle = '#fff';
    ctx.font = `700 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${game.inv[item]}`, x + slot / 2, y + slot - 5);
  });
  const tx = x0 + invWidth + 18;
  HOTBAR.forEach((kind, i) => {
    const x = tx + i * (slot + gap);
    const selected = game.selected === i;
    ctx.fillStyle = selected ? 'rgba(255, 211, 77, 0.30)' : 'rgba(255,255,255,0.06)';
    roundRect(ctx, x, y, slot, slot, 8); ctx.fill();
    if (selected) {
      ctx.strokeStyle = '#ffd34d';
      ctx.lineWidth = 2;
      roundRect(ctx, x, y, slot, slot, 8); ctx.stroke();
    }
    const locked = kind === 'axe' && !game.player.hasAxe;
    ctx.globalAlpha = locked ? 0.35 : 1;
    drawItemIcon(ctx, kind, x + slot / 2, y + slot / 2 - 4, 30);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `700 10px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}`, x + 4, y + 12);
    if (kind !== 'hands' && kind !== 'axe') {
      const afford = canAfford(game.inv, RECIPES[kind].cost);
      ctx.fillStyle = afford ? 'rgba(255,255,255,0.85)' : '#ff9d9d';
      ctx.textAlign = 'right';
      ctx.fillText(costShort(RECIPES[kind].cost), x + slot - 4, y + slot - 5);
    } else if (kind === 'axe') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.textAlign = 'center';
      ctx.fillText(game.player.hasAxe ? 'AXE' : 'craft', x + slot / 2, y + slot - 5);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.textAlign = 'center';
      ctx.fillText('GATHER', x + slot / 2, y + slot - 5);
    }
  });
}

function costShort(cost) {
  const marks = { wood: 'W', stone: 'S', berries: 'B', planks: 'P' };
  return Object.entries(cost).map(([k, n]) => `${n}${marks[k]}`).join(' ');
}

/** The build menu's row geometry, shared by the painter and the clicker. */
export function buildMenuRows(view) {
  const kinds = ['axe', 'planks', 'campfire', 'wall', 'hut'];
  const w = 292;
  const x = view.w - w - 14;
  const y = 132;   // below the day dial, so the two never fight over the corner
  return kinds.map((kind, i) => ({ kind, x, y: y + 40 + i * 64, w, h: 58 }));
}

function drawBuildMenu(ctx, game, view) {
  const rows = buildMenuRows(view);
  const x = rows[0].x;
  const top = rows[0].y - 66;
  panel(ctx, x - 8, top, 308, 40 + rows.length * 64 + 30);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = `700 15px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('BUILD & CRAFT', x + 6, top + 26);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `11px ${FONT}`;
  ctx.fillText('Click a row — pieces enter placement mode', x + 6, top + 42);
  for (const row of rows) {
    const recipe = RECIPES[row.kind];
    const afford = canAfford(game.inv, recipe.cost);
    const owned = row.kind === 'axe' && game.player.hasAxe;
    ctx.fillStyle = owned ? 'rgba(120, 200, 120, 0.14)' : afford ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.04)';
    roundRect(ctx, row.x, row.y, row.w, row.h, 8);
    ctx.fill();
    drawItemIcon(ctx, row.kind, row.x + 28, row.y + 29, 34);
    ctx.fillStyle = '#fff';
    ctx.font = `700 13.5px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(owned ? `${recipe.label} — yours` : recipe.label, row.x + 52, row.y + 21);
    ctx.fillStyle = afford || owned ? '#b7e39a' : '#ff9d9d';
    ctx.font = `600 11.5px ${FONT}`;
    ctx.fillText(owned ? 'In your hands' : costLabel(recipe.cost), row.x + 52, row.y + 38);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `10.5px ${FONT}`;
    ctx.fillText(recipe.hint, row.x + 52, row.y + 52, row.w - 62);
  }
}

function drawToasts(ctx, game) {
  ctx.textAlign = 'center';
  for (const toast of game.toasts) {
    const rise = toast.t * 34;
    const alpha = toast.t > toast.life - 0.5 ? (toast.life - toast.t) / 0.5 : 1;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    const label = toast.text;
    const w = ctx.measureText(label).width + 16;
    roundRect(ctx, toast.x - game.cam.x - w / 2, toast.y - game.cam.y - rise - 11, w, 21, 10);
    ctx.fill();
    ctx.fillStyle = toast.color;
    ctx.fillText(label, toast.x - game.cam.x, toast.y - game.cam.y - rise + 4);
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, game) {
  const kind = game.placing;
  const x = game.input.mouse.wx;
  const y = game.input.mouse.wy;
  const ok = canAfford(game.inv, RECIPES[kind].cost) && game.placementOk;
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.translate(-game.cam.x, -game.cam.y);
  const fake = { kind, x, y, rot: game.wallRot, born: 0 };
  if (kind === 'campfire') drawCampfire(ctx, fake, game.animT);
  if (kind === 'wall') drawWall(ctx, fake);
  if (kind === 'hut') drawHut(ctx, fake, 0);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = ok ? '#7ee787' : '#ff6b6b';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.arc(x, y, footprint(kind) + 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  ctx.font = `700 12.5px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = ok ? '#7ee787' : '#ff9d9d';
  const label = ok ? `${RECIPES[kind].label} — click to build` : `${RECIPES[kind].label} — ${canAfford(game.inv, RECIPES[kind].cost) ? 'no room here' : 'not enough materials'}`;
  ctx.fillText(label, game.input.mouse.x, game.input.mouse.y - footprint(kind) - 18);
}

function drawTitle(ctx, game, view) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.h);
  grad.addColorStop(0, 'rgba(10, 12, 5, 0.42)');
  grad.addColorStop(1, 'rgba(10, 12, 5, 0.78)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34d';
  ctx.font = `700 74px ${SERIF}`;
  ctx.fillText('EMBERFALL', view.w / 2, view.h * 0.34);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = `italic 24px ${SERIF}`;
  ctx.fillText('— Survive the Wildwood —', view.w / 2, view.h * 0.34 + 42);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = `15.5px ${FONT}`;
  ctx.fillText('Gather wood, stone and berries by day. Raise a camp before dark.', view.w / 2, view.h * 0.34 + 84);
  ctx.fillText('Eat to keep your strength — and keep a fire between you and the wolves.', view.w / 2, view.h * 0.34 + 108);
  const pulse = 0.65 + Math.sin(game.animT * 3.2) * 0.35;
  ctx.fillStyle = `rgba(255, 211, 77, ${pulse.toFixed(2)})`;
  ctx.font = `700 19px ${FONT}`;
  ctx.fillText('Click or press Enter to play', view.w / 2, view.h * 0.34 + 158);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `12.5px ${FONT}`;
  ctx.fillText('WASD / arrows move · E or mouse gather · 1–5 tools & building · B build menu · F eat a berry · X saw planks', view.w / 2, view.h - 34);
}

function drawGameOver(ctx, game, view) {
  ctx.fillStyle = 'rgba(24, 4, 4, 0.66)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8080';
  ctx.font = `700 46px ${SERIF}`;
  ctx.fillText('THE WILDWOOD CLAIMS YOU', view.w / 2, view.h * 0.4);
  ctx.fillStyle = '#fff';
  ctx.font = `17px ${FONT}`;
  ctx.fillText(`You survived ${game.clock.day - 1} full day${game.clock.day === 2 ? '' : 's'} of the Wildwood.`, view.w / 2, view.h * 0.4 + 44);
  const pulse = 0.65 + Math.sin(game.animT * 3.2) * 0.35;
  ctx.fillStyle = `rgba(255, 211, 77, ${pulse.toFixed(2)})`;
  ctx.font = `700 17px ${FONT}`;
  ctx.fillText('Press R or click to try again', view.w / 2, view.h * 0.4 + 88);
}

/** The whole frame: world, dark, HUD, and whichever overlay owns the moment. */
export function drawGame(ctx, game, view) {
  animNow = game.animT;
  if (!game.groundCanvas) game.groundCanvas = prerenderGround(game.world);
  const cam = cameraFor(game, view);
  game.cam = cam;
  ctx.drawImage(game.groundCanvas, cam.x, cam.y, view.w, view.h, 0, 0, view.w, view.h);

  const dark = darknessAt(game.clock.hour);
  const drawables = [];
  for (const node of game.world.nodes) drawables.push({ y: node.y + 12, draw: () => (node.kind === 'tree' ? drawTree(ctx, node, game.animT) : node.kind === 'rock' ? drawRock(ctx, node) : drawBush(ctx, node)) });
  for (const s of game.world.structures) {
    drawables.push({ y: s.y + 14, draw: () => (s.kind === 'campfire' ? drawCampfire(ctx, s, game.animT) : s.kind === 'wall' ? drawWall(ctx, s) : drawHut(ctx, s, dark)) });
  }
  for (const wolf of game.wolves) drawables.push({ y: wolf.y + 12, draw: () => drawWolf(ctx, wolf, dark, game.animT) });
  drawables.push({ y: game.player.y + 14, draw: () => drawPlayer(ctx, game) });
  drawables.sort((a, b) => a.y - b.y);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const d of drawables) d.draw();
  ctx.restore();

  drawLighting(ctx, game, view);
  if (game.placing) drawGhost(ctx, game);
  drawToasts(ctx, game);

  // HUD — always on, always readable.
  panel(ctx, 14, 30, 232, 64);
  drawBar(ctx, 26, 48, 196, 'Health', game.vitals.health, '#d64545', 'health');
  drawBar(ctx, 26, 78, 196, 'Hunger', game.vitals.hunger, '#e8912d', 'hunger');
  drawDial(ctx, game, view.w - 56, 52);
  drawInventory(ctx, game, view);
  ctx.fillStyle = 'rgba(255,255,255,0.66)';
  ctx.font = `11.5px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('WASD move · E gather · F eat berry · 1–5 select · B build · X planks · R rotate wall', 16, view.h - 12);

  if (game.announce) {
    ctx.textAlign = 'center';
    ctx.globalAlpha = Math.min(1, game.announce.t);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = `700 21px ${SERIF}`;
    ctx.fillText(game.announce.text, view.w / 2, 64);
    ctx.globalAlpha = 1;
  }
  if (game.menuOpen) drawBuildMenu(ctx, game, view);
  if (!game.started) drawTitle(ctx, game, view);
  else if (game.over) drawGameOver(ctx, game, view);
}
