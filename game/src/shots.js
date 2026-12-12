// The screenshot scenes behind ?shot=cover|tools|descent|finale, each played forward from a fresh
// run under the real rules by an autopilot that walks like a person: mostly the right way, now and
// then down a wrong branch to its frost and back. Same seed, same frame. Also the title's backdrop.
import { STEP } from './config.js';
import { createRun, descend, stepRun } from './run.js';
import { DIRS, downhill, findPath, openSides } from './pathfind.js';
import { createRandom } from './random.js';
import { burnAt, useTool } from './tools.js';
import { isBurnable } from './maze-gen.js';
import { readBest } from './storage.js';

let SHOT_SEED = 20261212;

/** A walker's plan: the next tiles to step onto from where the lantern stands. */
function planNext(run, random, skill, decided) {
  const { level, player } = run;
  const here = player.y * level.w + player.x;
  const right = downhill(level, run.fromExit, player.x, player.y);
  if (!right) return [];
  if (openSides(level, player.x, player.y) >= 3 && !decided.has(here) && random.next() > skill) {
    decided.add(here);
    const prev = run.trail.length > 1 ? run.trail[run.trail.length - 2] : null;
    const wrong = DIRS.map((d) => ({ x: player.x + d.dx, y: player.y + d.dy })).filter(
      (t) => level.tiles[t.y * level.w + t.x] === 0 && !(t.x === right.x && t.y === right.y) && !(prev && t.x === prev.x && t.y === prev.y),
    );
    if (wrong.length > 0) {
      const branch = [random.pick(wrong)];
      const seenHere = new Set([here, branch[0].y * level.w + branch[0].x]);
      while (branch.length < 12) {
        const at = branch[branch.length - 1];
        const next = DIRS.map((d) => ({ x: at.x + d.dx, y: at.y + d.dy })).find((t) => level.tiles[t.y * level.w + t.x] === 0 && !seenHere.has(t.y * level.w + t.x));
        if (!next) break;
        seenHere.add(next.y * level.w + next.x);
        branch.push(next);
      }
      return branch.concat(branch.slice(0, -1).reverse(), [{ x: player.x, y: player.y }]);
    }
  }
  decided.add(here);
  return [{ x: right.x, y: right.y }];
}

/**
 * Walk the current floor until `stop(run)` holds or the floor ends, calling `each(run)` after every
 * step. Sparks are fed so the last moments leave their particles in the frame.
 */
function walkFloor(run, particles, { skill = 0.7, seed = 1, stop = () => false, each = () => {} } = {}) {
  const random = createRandom(seed);
  const decided = new Set();
  let plan = [];
  for (let guard = 0; guard < 6000 && run.phase === 'play' && !stop(run); guard += 1) {
    if (plan.length === 0) plan = planNext(run, random, skill, decided);
    const target = plan.shift();
    if (!target) break;
    const d = DIRS.find((dir) => dir.dx === target.x - run.player.x && dir.dy === target.y - run.player.y);
    if (!d) {
      plan = [];
      continue;
    }
    tick(run, particles, d);
    while (run.player.moveT < 1 && run.phase === 'play') tick(run, particles, null);
    if (run.phase === 'snuffed') {
      while (run.phase === 'snuffed') tick(run, particles, null);
      plan = [];
      decided.clear();
    }
    // A person stops to think at a junction; the autopilot does too, so its clock reads true.
    if (plan.length === 0 && openSides(run.level, run.player.x, run.player.y) >= 3) hold(run, particles, 0.35);
    each(run);
  }
}

function tick(run, particles, dir) {
  stepRun(run, STEP, dir);
  for (const event of run.events) particles.fromEvent(event, run);
  run.events.length = 0;
  particles.update(STEP);
}

/** Let effects play on for `seconds` with the lantern standing still. */
/** A scripted burn spends an ember the way useTool would: one fewer in hand, one more used. */
function spendEmber(run) {
  run.tools.ember -= 1;
  run.used.ember += 1;
}

function hold(run, particles, seconds) {
  for (let t = 0; t < seconds; t += STEP) tick(run, particles, null);
}

/** The wall beside the lantern that would save the most steps if burned, with the saving. */
function bestBurn(run) {
  const { level, player } = run;
  let best = null;
  for (const d of DIRS) {
    const wx = player.x + d.dx;
    const wy = player.y + d.dy;
    if (!isBurnable(level, wx, wy, d.dx, d.dy)) continue;
    const beyond = run.fromExit[(wy + d.dy) * level.w + (wx + d.dx)];
    const saved = run.fromExit[player.y * level.w + player.x] - (beyond + 2);
    if (!best || saved > best.saved) best = { x: wx, y: wy, d, saved };
  }
  return best;
}

/** The walk to the far side of the nearest cracked wall worth burning (the side farther from the exit). */
function routeToNearestCrack(run) {
  const { level, player } = run;
  let best = null;
  for (let i = 0; i < level.cracks.length; i += 1) {
    if (!level.cracks[i] || level.tiles[i] === 0) continue;
    const x = i % level.w;
    const y = Math.floor(i / level.w);
    for (const d of DIRS) {
      const near = { x: x - d.dx, y: y - d.dy };
      if (!isBurnable(level, x, y, d.dx, d.dy) || level.tiles[near.y * level.w + near.x] !== 0) continue;
      const far = run.fromExit[(y + d.dy) * level.w + (x + d.dx)];
      if (run.fromExit[near.y * level.w + near.x] - far < 8) continue;
      const path = findPath(level, player, near, () => true) ?? [];
      if (!best || path.length < best.length) best = path;
    }
  }
  return best;
}

/** The fixed backdrop of the title: the third floor, fully lit, with its gloams adrift. */
export function createTitleBackdrop(seed) {
  const run = createRun(seed >>> 0, 2);
  run.seen.fill(1);
  run.toast = null;
  return run;
}

/** Stage scene `name`; returns the state main.js paints and the clock the animations read. */
export function stageShot(name, particles, seed) {
  if (Number.isInteger(seed)) SHOT_SEED = seed;
  if (name === 'descent') {
    return { state: { mode: 'title', backdrop: createTitleBackdrop(SHOT_SEED), best: readBest() }, time: 1.2 };
  }
  if (name === 'tools') {
    const run = createRun(SHOT_SEED, 2);
    walkFloor(run, particles, { skill: 0.75, seed: 3, stop: (r) => r.steps >= 16 });
    const route = routeToNearestCrack(run);
    for (const t of route ?? []) {
      const d = DIRS.find((dir) => dir.dx === t.x - run.player.x && dir.dy === t.y - run.player.y);
      tick(run, particles, d);
      while (run.player.moveT < 1 && run.phase === 'play') tick(run, particles, null);
    }
    // All three tools in one breath: the flare lights the area, the wisp sets off, the ember bursts.
    useTool(run, 'flare');
    hold(run, particles, 0.3);
    useTool(run, 'wisp');
    hold(run, particles, 0.35);
    const burn = bestBurn(run);
    if (burn && burnAt(run, burn.x, burn.y, burn.d)) spendEmber(run);
    hold(run, particles, 0.22);
    return { state: { mode: 'play', run, hover: null }, time: run.time };
  }
  if (name === 'finale') {
    const run = createRun(SHOT_SEED + 5, 0);
    for (let floor = 0; floor < 6; floor += 1) {
      walkFloor(run, particles, {
        skill: 0.5 + floor * 0.04,
        seed: 11 + floor,
        each: (r) => {
          if (r.steps === 30 && r.tools.flare > 0) useTool(r, 'flare');
          const burn = r.tools.ember > 0 ? bestBurn(r) : null;
          if (burn && burn.saved >= 8 && burnAt(r, burn.x, burn.y, burn.d)) spendEmber(r);
        },
      });
      if (run.phase === 'cleared') descend(run);
    }
    hold(run, particles, 2.2);
    return { state: { mode: 'play', run, best: null, hover: null }, time: run.time };
  }
  const run = stageCover(particles, Number.isInteger(seed) ? { ...COVER, runSeed: seed + 1 } : COVER);
  return { state: { mode: 'play', run, hover: null }, time: run.time };
}

/** The cover's staging, chosen so charted corridors surround the lantern and the wisp flies clear of the gloams. */
export const COVER = { runSeed: 89, walkSeed: 11, stopShare: 0.7, flareAt: 40, holdTime: 0.45 };

/** The cover: deep in the fourth floor, half charted, a wisp in flight and a gloam close by. */
export function stageCover(particles, { runSeed, walkSeed, stopShare, flareAt, holdTime }) {
  const run = createRun(runSeed, 3);
  walkFloor(run, particles, {
    skill: 0.55,
    seed: walkSeed,
    stop: (r) => r.steps >= Math.round(r.parSteps * stopShare),
    each: (r) => {
      if (r.steps === flareAt) useTool(r, 'flare');
      const burn = r.tools.ember > 1 ? bestBurn(r) : null;
      if (burn && burn.saved >= 8 && burnAt(r, burn.x, burn.y, burn.d)) spendEmber(r);
    },
  });
  useTool(run, 'wisp');
  hold(run, particles, holdTime);
  return run;
}
