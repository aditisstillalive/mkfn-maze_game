// Carves one floor from its FLOORS entry and a seed: a depth-first maze on a cell grid, braided into
// loops as the floor asks, the exit put at the tile farthest from the start (worth finding), flasks
// laid mostly in dead ends (so a wrong turn can pay), and the frost that marks a dead end's last tiles.
import { BEDROCK, FLOOR, WALL } from './config.js';
import { DIRS, distanceField, openSides } from './pathfind.js';

/** Tiles of frost from a dead end back toward the junction: the chill you feel before the wall. */
const FROST_DEPTH = 3;

/** Build the level object every other module reads: grid, start, exit, flasks, frost and decor. */
export function generateFloor(spec, floorIndex, random) {
  const w = spec.cols * 2 + 1;
  const h = spec.rows * 2 + 1;
  const tiles = new Uint8Array(w * h).fill(WALL);
  for (let x = 0; x < w; x += 1) {
    tiles[x] = BEDROCK;
    tiles[(h - 1) * w + x] = BEDROCK;
  }
  for (let y = 0; y < h; y += 1) {
    tiles[y * w] = BEDROCK;
    tiles[y * w + w - 1] = BEDROCK;
  }
  const level = { index: floorIndex, spec, w, h, tiles, start: { x: 1, y: h - 2 }, exit: null, flasks: [], frost: new Uint8Array(w * h), cracks: new Uint8Array(w * h), decor: new Uint8Array(w * h), deadEnds: 0, version: 0 };
  carveBacktracker(level, random);
  braid(level, spec.braid, random);
  const fromStart = distanceField(level, level.start.x, level.start.y);
  level.exit = farthestTile(level, fromStart);
  level.deadEnds = markFrost(level);
  crackWalls(level, spec.ember * 2 + 2, random);
  placeFlasks(level, spec.flasks, fromStart, random);
  for (let i = 0; i < w * h; i += 1) level.decor[i] = random.int(256);
  level.gloamSpawns = gloamSpawns(level, fromStart);
  return level;
}

function carveBacktracker(level, random) {
  const { w, tiles } = level;
  const cols = (level.w - 1) / 2;
  const rows = (level.h - 1) / 2;
  const visited = new Uint8Array(cols * rows);
  const stack = [{ cx: 0, cy: rows - 1 }];
  visited[(rows - 1) * cols] = 1;
  tiles[(rows * 2 - 1) * w + 1] = FLOOR;
  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = top.cx + d.dx;
      const ny = top.cy + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny * cols + nx];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    // A slight bias to keep going straight makes long corridors a lantern can light down.
    const last = top.dir;
    const d = last && options.includes(last) && random.next() < 0.35 ? last : random.pick(options);
    const nx = top.cx + d.dx;
    const ny = top.cy + d.dy;
    visited[ny * cols + nx] = 1;
    tiles[(top.cy * 2 + 1 + d.dy) * w + (top.cx * 2 + 1 + d.dx)] = FLOOR;
    tiles[(ny * 2 + 1) * w + (nx * 2 + 1)] = FLOOR;
    stack.push({ cx: nx, cy: ny, dir: d });
  }
}

/** Knock `share` of the dead ends through into a neighbour, so later floors have loops that mislead. */
function braid(level, share, random) {
  const { w, h, tiles } = level;
  const ends = [];
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) if (openSides(level, x, y) === 1) ends.push({ x, y });
  random.shuffle(ends);
  const count = Math.round(ends.length * share);
  for (let k = 0; k < count; k += 1) {
    const { x, y } = ends[k];
    if (openSides(level, x, y) !== 1) continue;
    const walls = DIRS.filter((d) => tiles[(y + d.dy) * w + (x + d.dx)] === WALL && tiles[(y + 2 * d.dy) * w + (x + 2 * d.dx)] === FLOOR);
    if (walls.length > 0) {
      const d = random.pick(walls);
      tiles[(y + d.dy) * w + (x + d.dx)] = FLOOR;
    }
  }
}

function farthestTile(level, field) {
  let best = 0;
  for (let i = 0; i < field.length; i += 1) if (field[i] > field[best]) best = i;
  return { x: best % level.w, y: Math.floor(best / level.w) };
}

/** Redo the frost after a wall burns: a burnt dead end is no longer one. */
export function refreshFrost(level) {
  level.frost.fill(0);
  return markFrost(level);
}

/** Peel dead ends back FROST_DEPTH tiles, writing how deep into the dead branch each tile is. */
function markFrost(level) {
  const { w, h, tiles, frost } = level;
  const keep = (i) => i === level.start.y * w + level.start.x || i === level.exit.y * w + level.exit.x;
  let ends = [];
  for (let i = 0; i < w * h; i += 1) {
    if (tiles[i] === FLOOR && !keep(i) && openSides(level, i % w, Math.floor(i / w)) === 1) ends.push(i);
  }
  const count = ends.length;
  for (let depth = FROST_DEPTH; depth > 0 && ends.length > 0; depth -= 1) {
    const next = [];
    for (const i of ends) {
      frost[i] = depth;
      const x = i % w;
      const y = Math.floor(i / w);
      for (const d of DIRS) {
        const j = (y + d.dy) * w + (x + d.dx);
        if (tiles[j] !== FLOOR || frost[j] || keep(j)) continue;
        let open = 0;
        for (const e of DIRS) {
          const k = j + e.dy * w + e.dx;
          if (tiles[k] === FLOOR && !frost[k]) open += 1;
        }
        if (open === 1) next.push(j);
      }
    }
    ends = next;
  }
  return count;
}

/** Flasks: most at the bottom of dead ends, the rest on the long way, none near the start. */
function placeFlasks(level, count, fromStart, random) {
  const { w, frost } = level;
  const ends = [];
  const others = [];
  for (let i = 0; i < fromStart.length; i += 1) {
    if (fromStart[i] < 8) continue;
    if (frost[i] === FROST_DEPTH) ends.push(i);
    else if (fromStart[i] % 5 === 0) others.push(i);
  }
  random.shuffle(ends);
  random.shuffle(others);
  const fromEnds = Math.min(ends.length, Math.ceil(count * 0.65));
  const chosen = ends.slice(0, fromEnds).concat(others.slice(0, count - fromEnds));
  level.flasks = chosen.map((i) => ({ x: i % w, y: Math.floor(i / w), taken: false }));
}

/**
 * Crack `count` thin walls an Ember can burn. A crack is worth a real shortcut but never the whole
 * floor: the two sides differ by 6 steps to a third of the shortest way out, and cracks at the
 * bottom of a dead end come first, so a wrong turn can turn out to be a door.
 */
function crackWalls(level, count, random) {
  const { w, h, tiles, frost } = level;
  const fromExit = distanceField(level, level.exit.x, level.exit.y);
  const cap = Math.max(10, Math.round(fromExit[level.start.y * w + level.start.x] / 3));
  const candidates = [];
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      if (tiles[i] !== WALL) continue;
      const pair = tiles[i - 1] === FLOOR && tiles[i + 1] === FLOOR ? [i - 1, i + 1] : tiles[i - w] === FLOOR && tiles[i + w] === FLOOR ? [i - w, i + w] : null;
      if (!pair) continue;
      const gain = Math.abs(fromExit[pair[0]] - fromExit[pair[1]]) - 2;
      if (gain < 6 || gain > cap) continue;
      const nearEnd = frost[pair[0]] === FROST_DEPTH || frost[pair[1]] === FROST_DEPTH;
      candidates.push({ i, score: (nearEnd ? 2 : 0) + random.next() });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  for (const c of candidates.slice(0, count)) level.cracks[c.i] = 1;
}

/** Tiles a gloam may appear on: corridor floor well away from the start. */
function gloamSpawns(level, fromStart) {
  const list = [];
  for (let i = 0; i < fromStart.length; i += 1) if (fromStart[i] > 14 && level.frost[i] === 0) list.push(i);
  return list;
}

/** True when the wall at (x, y) can be burned through facing (dx, dy): a cracked wall with floor past it. */
export function isBurnable(level, x, y, dx, dy) {
  const { w, h, tiles } = level;
  const bx = x + dx;
  const by = y + dy;
  if (bx < 1 || by < 1 || bx >= w - 1 || by >= h - 1) return false;
  return tiles[y * w + x] === WALL && level.cracks[y * w + x] === 1 && tiles[by * w + bx] === FLOOR;
}
