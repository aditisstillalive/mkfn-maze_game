// Gloams: violet moths of the dark that drift the corridors and drink oil from a lantern they touch.
// They wander without turning back; on hunting floors they steer toward the light when they sense it.
// A drink or a flare sends one to rest, after which it wakes far from the lantern.
import { FLOOR, GLOAM } from './config.js';
import { DIRS } from './pathfind.js';

/** Place `count` gloams on the floor's spawn tiles, away from the lantern. */
export function spawnGloams(level, count, random) {
  const gloams = [];
  for (let k = 0; k < count; k += 1) {
    const g = { x: 0, y: 0, fromX: 0, fromY: 0, moveT: 1, timer: random.range(0, GLOAM.stepTime), rest: 0, prev: -1, phase: random.range(0, 6.28) };
    placeFar(level, g, level.start, random);
    gloams.push(g);
  }
  return gloams;
}

function placeFar(level, g, from, random) {
  const spots = level.gloamSpawns;
  for (let tries = 0; tries < 40 && spots.length > 0; tries += 1) {
    const i = random.pick(spots);
    const x = i % level.w;
    const y = Math.floor(i / level.w);
    if (Math.abs(x - from.x) + Math.abs(y - from.y) > 12 || tries === 39) {
      g.x = g.fromX = x;
      g.y = g.fromY = y;
      g.prev = -1;
      return;
    }
  }
}

/** Move, rest and wake every gloam; returns the gloam that reached the lantern this step, if any. */
export function updateGloams(run, dt, random) {
  const { level, player, gloams } = run;
  const spec = level.spec;
  let biter = null;
  for (const g of gloams) {
    g.phase += dt * 3;
    if (g.rest > 0) {
      g.rest -= dt;
      if (g.rest <= 0) placeFar(level, g, player, random);
      continue;
    }
    if (g.moveT < 1) g.moveT = Math.min(1, g.moveT + dt / (GLOAM.stepTime * 0.9));
    g.timer -= dt;
    if (g.timer <= 0) {
      g.timer = GLOAM.stepTime * (spec.hunt ? 0.85 : 1);
      stepGloam(level, g, player, spec.hunt, random);
    }
    if (g.x === player.x && g.y === player.y && biter === null) biter = g;
  }
  return biter;
}

function stepGloam(level, g, player, hunt, random) {
  const { w, tiles } = level;
  const here = g.y * w + g.x;
  let options = DIRS.map((d) => ({ x: g.x + d.dx, y: g.y + d.dy })).filter((p) => tiles[p.y * w + p.x] === FLOOR);
  const forward = options.filter((p) => p.y * w + p.x !== g.prev);
  if (forward.length > 0) options = forward;
  if (options.length === 0) return;
  let next = random.pick(options);
  const near = Math.abs(player.x - g.x) + Math.abs(player.y - g.y) <= GLOAM.senseRange;
  if (hunt && near && random.next() < 0.7) {
    next = options.reduce((best, p) => (Math.abs(p.x - player.x) + Math.abs(p.y - player.y) < Math.abs(best.x - player.x) + Math.abs(best.y - player.y) ? p : best));
  }
  g.prev = here;
  g.fromX = g.x;
  g.fromY = g.y;
  g.x = next.x;
  g.y = next.y;
  g.moveT = 0;
}

/** Send a gloam that drank to rest; it wakes later somewhere far off. */
export function restGloam(g) {
  g.rest = GLOAM.restTime;
}
