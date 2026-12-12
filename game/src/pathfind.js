// Grid search over a level: breadth-first distance fields, the step that walks down one, and the
// shortest path between two tiles over the tiles a test allows (all floor, or only mapped floor).
import { FLOOR } from './config.js';

export const DIRS = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
];

/** Distance in steps from (tx, ty) to every floor tile; -1 where it cannot be reached. */
export function distanceField(level, tx, ty) {
  const { w, h, tiles } = level;
  const dist = new Int32Array(w * h).fill(-1);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  dist[ty * w + tx] = 0;
  queue[tail++] = ty * w + tx;
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    const y = (i - x) / w;
    for (const d of DIRS) {
      const j = (y + d.dy) * w + (x + d.dx);
      if (tiles[j] === FLOOR && dist[j] === -1) {
        dist[j] = dist[i] + 1;
        queue[tail++] = j;
      }
    }
  }
  return dist;
}

/** The neighbouring tile one step closer down a distance field, or null at its source. */
export function downhill(level, field, x, y) {
  const here = field[y * level.w + x];
  if (here <= 0) return null;
  for (const d of DIRS) {
    const v = field[(y + d.dy) * level.w + (x + d.dx)];
    if (v >= 0 && v < here) return { x: x + d.dx, y: y + d.dy, dir: d };
  }
  return null;
}

/** The tiles from (x, y) down the field to its source, not counting the start, at most `limit` long. */
export function routeDown(level, field, x, y, limit = Infinity) {
  const route = [];
  let at = { x, y };
  while (route.length < limit) {
    const next = downhill(level, field, at.x, at.y);
    if (next === null) break;
    route.push({ x: next.x, y: next.y });
    at = next;
  }
  return route;
}

/** Shortest path from `from` to `to` over tiles where allow(i) holds; the tiles after `from`, or null. */
export function findPath(level, from, to, allow) {
  const { w } = level;
  const start = from.y * w + from.x;
  const goal = to.y * w + to.x;
  if (start === goal || !allow(goal)) return null;
  const prev = new Int32Array(level.w * level.h).fill(-1);
  const queue = [start];
  prev[start] = start;
  for (let head = 0; head < queue.length; head += 1) {
    const i = queue[head];
    if (i === goal) break;
    const x = i % w;
    const y = (i - x) / w;
    for (const d of DIRS) {
      const j = (y + d.dy) * w + (x + d.dx);
      if (prev[j] === -1 && level.tiles[j] === FLOOR && allow(j)) {
        prev[j] = i;
        queue.push(j);
      }
    }
  }
  if (prev[goal] === -1) return null;
  const path = [];
  for (let i = goal; i !== start; i = prev[i]) path.push({ x: i % w, y: Math.floor(i / w) });
  return path.reverse();
}

/** How many floor neighbours a tile has: 1 is a dead end, 3 or more a junction. */
export function openSides(level, x, y) {
  let n = 0;
  for (const d of DIRS) if (level.tiles[(y + d.dy) * level.w + (x + d.dx)] === FLOOR) n += 1;
  return n;
}
