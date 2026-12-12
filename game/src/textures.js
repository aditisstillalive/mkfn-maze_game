// Bakes a floor into one offscreen canvas, drawn once and again only when a wall burns: flagstones
// with grout and cracks, raised walls with a brick top and a shadowed front face, bedrock at the
// rim, frost creeping up a dead end's last tiles, glowing seams on the cracked walls an Ember can
// burn, and scorch where one was opened.
import { BEDROCK, FLOOR, TILE as VIEW_TILE, WALL } from './config.js';

// The stone is drawn on a 32-pixel design grid and scaled to the view's tile size when baked.
const TILE = 32;
const WALL_LIP = 10;
const BAKE_SCALE = VIEW_TILE / TILE;

/** The floor's palette tint, one per floor, so each depth reads as a new place. */
const FLOOR_TINTS = [
  [62, 52, 58],
  [66, 54, 46],
  [50, 50, 60],
  [40, 54, 62],
  [60, 46, 44],
  [48, 40, 60],
];

function shade([r, g, b], k) {
  return `rgb(${Math.round(Math.min(255, r * k))},${Math.round(Math.min(255, g * k))},${Math.round(Math.min(255, b * k))})`;
}

/** Paint the whole level at TILE pixels per tile, with WALL_LIP of headroom above the top row. */
export function bakeLevel(level, burns = []) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(level.w * TILE * BAKE_SCALE);
  canvas.height = Math.ceil((level.h * TILE + WALL_LIP) * BAKE_SCALE);
  const ctx = canvas.getContext('2d');
  ctx.scale(BAKE_SCALE, BAKE_SCALE);
  ctx.translate(0, WALL_LIP);
  const tint = FLOOR_TINTS[level.index % FLOOR_TINTS.length];
  // Walls lean toward warm sandstone so they stand bright over the darker, cooler floor.
  const stoneTint = tint.map((c, k) => (c + [64, 54, 46][k]) / 2);
  ctx.fillStyle = '#07060b';
  ctx.fillRect(0, -WALL_LIP, canvas.width, canvas.height);
  for (let y = 0; y < level.h; y += 1) for (let x = 0; x < level.w; x += 1) if (level.tiles[y * level.w + x] === FLOOR) paintFlagstone(ctx, level, x, y, tint);
  for (const b of burns) paintScorch(ctx, b.x, b.y);
  for (let y = 0; y < level.h; y += 1) {
    for (let x = 0; x < level.w; x += 1) {
      const kind = level.tiles[y * level.w + x];
      if (kind === WALL || kind === BEDROCK) paintWall(ctx, level, x, y, stoneTint, kind === BEDROCK);
    }
  }
  return canvas;
}

function paintFlagstone(ctx, level, x, y, tint) {
  const d = level.decor[y * level.w + x];
  const px = x * TILE;
  const py = y * TILE;
  const k = 0.62 + (d % 7) * 0.03;
  ctx.fillStyle = shade(tint, 0.4);
  ctx.fillRect(px, py, TILE, TILE);
  // Two or four flags per tile, by decor.
  const split = d & 1 ? 2 : 1;
  const s = TILE / split;
  for (let j = 0; j < split; j += 1) {
    for (let i = 0; i < split; i += 1) {
      const kk = k + (((d >> (i + j * 2)) & 3) - 1.5) * 0.04;
      ctx.fillStyle = shade(tint, kk);
      ctx.fillRect(px + i * s + 1, py + j * s + 1, s - 2, s - 2);
      ctx.fillStyle = shade(tint, kk * 1.12);
      ctx.fillRect(px + i * s + 1, py + j * s + 1, s - 2, 1);
    }
  }
  if (d % 5 === 0) {
    ctx.strokeStyle = shade(tint, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 6 + (d % 9), py + 4);
    ctx.lineTo(px + 14, py + 15);
    ctx.lineTo(px + 11 + (d % 6), py + 26);
    ctx.stroke();
  }
  if (d % 11 === 3) {
    ctx.fillStyle = shade(tint, 1.25);
    ctx.fillRect(px + 20, py + 9, 2, 2);
    ctx.fillRect(px + 9, py + 22, 3, 2);
  }
  const frost = level.frost[y * level.w + x];
  if (frost) paintFrost(ctx, px, py, frost, d);
}

/** Frost thickens toward a dead end's last tile: a chill you can see before you reach the wall. */
function paintFrost(ctx, px, py, depth, d) {
  ctx.fillStyle = `rgba(150, 205, 255, ${0.08 + depth * 0.1})`;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = `rgba(225, 245, 255, ${0.25 + depth * 0.18})`;
  ctx.lineWidth = 1.4;
  for (let k = 0; k < depth * 2; k += 1) {
    const cx = px + 4 + ((d * (k + 3) * 7) % (TILE - 8));
    const cy = py + 4 + ((d * (k + 5) * 13) % (TILE - 8));
    const r = 2 + (k % 3);
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.moveTo(cx - r * 0.7, cy - r * 0.7);
    ctx.lineTo(cx + r * 0.7, cy + r * 0.7);
    ctx.stroke();
  }
}

function paintScorch(ctx, x, y) {
  const cx = x * TILE + TILE / 2;
  const cy = y * TILE + TILE / 2;
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, TILE * 0.75);
  g.addColorStop(0, 'rgba(10,6,4,0.85)');
  g.addColorStop(1, 'rgba(10,6,4,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - TILE, cy - TILE, TILE * 2, TILE * 2);
  ctx.fillStyle = '#2a1a12';
  for (let k = 0; k < 5; k += 1) ctx.fillRect(cx - 10 + k * 5, cy - 4 + ((k * 7) % 9), 3, 3);
}

function paintWall(ctx, level, x, y, tint, bedrock) {
  const d = level.decor[y * level.w + x];
  const px = x * TILE;
  const top = y * TILE - WALL_LIP;
  const below = y + 1 < level.h ? level.tiles[(y + 1) * level.w + x] : BEDROCK;
  const base = bedrock ? 1.1 : 2.7;
  // Front face, only where the wall stands over floor.
  if (below === FLOOR) {
    ctx.fillStyle = shade(tint, base * 0.42);
    ctx.fillRect(px, top + TILE, TILE, WALL_LIP);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(px, top + TILE + WALL_LIP, TILE, 5);
  }
  ctx.fillStyle = shade(tint, base * 0.92);
  ctx.fillRect(px, top, TILE, TILE);
  if (bedrock) {
    ctx.fillStyle = shade(tint, base * 0.75);
    for (let k = 0; k < 4; k += 1) ctx.fillRect(px + ((d * (k + 1) * 5) % 26), top + ((d * (k + 2) * 3) % 26), 5, 4);
    return;
  }
  // Brick courses on the top face, offset by row.
  ctx.fillStyle = shade(tint, base * 0.7);
  const off = (y % 2) * 8;
  for (let row = 0; row < 3; row += 1) {
    const ry = top + row * 11;
    ctx.fillRect(px, ry + 10, TILE, 1);
    for (let bx = (off + row * 8) % 16; bx < TILE; bx += 16) ctx.fillRect(px + bx, ry, 1, 10);
  }
  ctx.fillStyle = shade(tint, base * 1.12);
  ctx.fillRect(px, top, TILE, 2);
  if (d % 6 === 0) {
    ctx.fillStyle = 'rgba(90,130,70,0.45)';
    ctx.fillRect(px + (d % 20), top + 22, 9, 3);
  }
  if (level.cracks[y * level.w + x]) paintCrack(ctx, px, top);
}

/** A cracked wall: dark fissures with ember light glowing in the seams. Only these an Ember burns. */
function paintCrack(ctx, px, top) {
  ctx.fillStyle = 'rgba(30,12,6,0.55)';
  ctx.fillRect(px + 2, top + 2, TILE - 4, TILE - 4);
  ctx.lineCap = 'round';
  for (const [color, width] of [['#3a160a', 5], ['#ff7a2f', 2.2], ['#ffd08a', 0.9]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(px + 6, top + 3);
    ctx.lineTo(px + 14, top + 12);
    ctx.lineTo(px + 11, top + 19);
    ctx.lineTo(px + 20, top + 28);
    ctx.moveTo(px + 14, top + 12);
    ctx.lineTo(px + 26, top + 9);
    ctx.stroke();
  }
}
