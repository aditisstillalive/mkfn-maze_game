// The run: six floors played in order against one clock. It owns the lantern (position, oil, light),
// the step counter and timer, flasks, the exit, guttering out and the per-floor splits and stars.
// Everything the screen shows is read from this state; nothing here draws.
import { FLOOR, FLOORS, LANTERN, MOVE_TIME, BUMP_TIME, PAR } from './config.js';
import { createRandom, floorSeed } from './random.js';
import { generateFloor } from './maze-gen.js';
import { DIRS, distanceField, findPath, openSides } from './pathfind.js';
import { castLight, mappedShare, rememberLit } from './visibility.js';
import { restGloam, spawnGloams, updateGloams } from './gloams.js';
import { say, updateToolEffects } from './tools.js';

/** A fresh run at floor `startIndex` (0 unless a scene starts deeper). */
export function createRun(seed, startIndex = 0) {
  const run = { seed, splits: [], totalTime: 0, totalSteps: 0, events: [] };
  enterFloor(run, startIndex);
  return run;
}

/** Carve and enter floor `index`: full reservoir, the floor's tools, a fresh map. */
export function enterFloor(run, index) {
  const spec = FLOORS[index];
  const random = createRandom(floorSeed(run.seed, index));
  const level = generateFloor(spec, index, random);
  const fromStart = distanceField(level, level.start.x, level.start.y);
  const shortest = fromStart[level.exit.y * level.w + level.exit.x];
  const maxOil = Math.round(shortest * spec.oil);
  const parSteps = Math.round(shortest * PAR.stepFactor);
  Object.assign(run, {
    floorIndex: index,
    level,
    random,
    phase: 'play',
    phaseT: 0,
    player: { x: level.start.x, y: level.start.y, fromX: level.start.x, fromY: level.start.y, moveT: 1, facing: DIRS[1], bumpT: 0, bumpDir: DIRS[1] },
    oil: maxOil,
    maxOil,
    shortest,
    parSteps,
    parTime: parSteps * PAR.secondsPerStep + PAR.slack,
    tools: { ember: spec.ember, flare: spec.flare, wisp: spec.wisp },
    used: { ember: 0, flare: 0, wisp: 0 },
    steps: 0,
    time: 0,
    snuffs: 0,
    drained: 0,
    flasksTaken: 0,
    endsMet: new Set(),
    saved: 0,
    seen: new Uint8Array(level.w * level.h),
    traced: new Uint8Array(level.w * level.h),
    light: new Float32Array(level.w * level.h),
    trail: [{ x: level.start.x, y: level.start.y }],
    fromExit: distanceField(level, level.exit.x, level.exit.y),
    autoPath: [],
    queued: null,
    flare: null,
    wisps: [],
    burns: [],
    gloams: spawnGloams(level, spec.gloams, random),
    toast: { text: `Floor ${index + 1}: ${spec.name} · ${spec.twist}`, tone: 'gold', t: 0 },
    relight: true,
  });
  relight(run);
  run.events.push({ type: 'floor', index });
}

/** The lantern's light radius in tiles, from how full the reservoir is. */
export function lightRadius(run) {
  const share = Math.max(0, run.oil) / run.maxOil;
  return LANTERN.minRadius + (LANTERN.maxRadius - LANTERN.minRadius) * Math.sqrt(share);
}

function relight(run) {
  castLight(run.level, run.player.x, run.player.y, lightRadius(run), run.light);
  rememberLit(run.light, run.seen);
  run.relight = false;
}

/** A key tapped (even released before the next step, or mid-slide) is kept as the next step: no tap is lost. */
export function bufferTap(run, dir) {
  if (run.phase === 'play') run.queued = dir;
}

/** Queue a walk to (x, y) over mapped floor; returns false when no mapped way reaches it. */
export function walkTo(run, x, y) {
  if (run.phase !== 'play') return false;
  const { level } = run;
  if (x < 0 || y < 0 || x >= level.w || y >= level.h) return false;
  const from = { x: run.player.x, y: run.player.y };
  const path = findPath(level, from, { x, y }, (i) => run.seen[i] === 1);
  run.autoPath = path ?? [];
  return path !== null;
}

/**
 * Advance the run by dt seconds. `dir` is the direction held this step (or null); a held direction
 * cancels any walk queued by a click.
 */
export function stepRun(run, dt, dir) {
  run.phaseT += dt;
  if (run.toast) run.toast.t += dt;
  updateToolEffects(run, dt);
  const p = run.player;
  if (p.bumpT > 0) p.bumpT = Math.max(0, p.bumpT - dt);
  if (run.phase === 'snuffed') {
    if (run.phaseT >= LANTERN.snuffHold) wakeAtStart(run);
    return;
  }
  if (run.phase !== 'play') return;
  run.time += dt;
  if (p.moveT < 1) {
    p.moveT = Math.min(1, p.moveT + dt / MOVE_TIME);
    if (p.moveT >= 1) arrive(run);
  }
  if (run.phase === 'play' && p.moveT >= 1) {
    if (dir) run.autoPath = [];
    const next = dir ?? run.queued ?? nextQueued(run);
    run.queued = null;
    if (next) tryMove(run, next);
  }
  const biter = updateGloams(run, dt, run.random);
  if (biter && run.phase === 'play') drink(run, biter);
  if (run.relight) relight(run);
}

function nextQueued(run) {
  const target = run.autoPath.shift();
  if (!target) return null;
  return DIRS.find((d) => d.dx === target.x - run.player.x && d.dy === target.y - run.player.y) ?? null;
}

function tryMove(run, d) {
  const p = run.player;
  const { level } = run;
  p.facing = d;
  const nx = p.x + d.dx;
  const ny = p.y + d.dy;
  if (level.tiles[ny * level.w + nx] !== FLOOR) {
    if (p.bumpT <= 0) {
      p.bumpT = BUMP_TIME;
      p.bumpDir = d;
      run.events.push({ type: 'bump', x: nx, y: ny, dir: d });
    }
    run.autoPath = [];
    return;
  }
  p.fromX = p.x;
  p.fromY = p.y;
  p.x = nx;
  p.y = ny;
  p.moveT = 0;
  run.steps += 1;
  run.oil -= LANTERN.stepCost;
  run.trail.push({ x: nx, y: ny });
  run.relight = true;
  const frost = level.frost[ny * level.w + nx];
  run.events.push({ type: 'step', x: nx, y: ny, frost });
  // The bottom of a dead end, met for the first time: say what the wrong turn costs to undo.
  if (frost === 3 && openSides(level, nx, ny) === 1 && !run.endsMet.has(ny * level.w + nx)) {
    run.endsMet.add(ny * level.w + nx);
    const back = stepsToFork(level, nx, ny);
    run.events.push({ type: 'deadend', x: nx, y: ny, back });
    say(run, `Dead end · ${back} steps back to the fork`, 'frost');
  }
}

/** Steps from a dead end's bottom back along its corridor to the first junction. */
function stepsToFork(level, x, y) {
  let prev = -1;
  let cx = x;
  let cy = y;
  for (let n = 0; n < level.w * level.h; n += 1) {
    if (n > 0 && openSides(level, cx, cy) !== 2) return n;
    const here = cy * level.w + cx;
    const d = DIRS.find((dir) => {
      const j = (cy + dir.dy) * level.w + (cx + dir.dx);
      return j !== prev && level.tiles[j] === FLOOR;
    });
    if (!d) return n;
    prev = here;
    cx += d.dx;
    cy += d.dy;
  }
  return 0;
}

function arrive(run) {
  const p = run.player;
  const { level } = run;
  for (const flask of level.flasks) {
    if (!flask.taken && flask.x === p.x && flask.y === p.y) {
      flask.taken = true;
      const before = run.oil;
      run.oil = Math.min(run.maxOil, run.oil + LANTERN.flaskOil);
      run.flasksTaken += 1;
      run.relight = true;
      run.events.push({ type: 'flask', x: p.x, y: p.y });
      say(run, `Oil flask: +${Math.round(run.oil - before)} oil`, 'gold');
    }
  }
  if (p.x === level.exit.x && p.y === level.exit.y) {
    clearFloor(run);
    return;
  }
  if (run.oil <= 0) gutter(run);
}

function drink(run, g) {
  const amount = run.level.spec.drain;
  run.oil -= amount;
  run.drained += amount;
  restGloam(g);
  run.relight = true;
  run.events.push({ type: 'drain', x: run.player.x, y: run.player.y, amount });
  say(run, `A gloam drank ${amount} oil`, 'gloam');
  if (run.oil <= 0) gutter(run);
}

function gutter(run) {
  run.phase = 'snuffed';
  run.phaseT = 0;
  run.oil = 0;
  run.autoPath = [];
  run.events.push({ type: 'snuff' });
  say(run, `Snuffed out: back to the stair, +${LANTERN.snuffPenalty}s`, 'gloam');
}

function wakeAtStart(run) {
  const { level } = run;
  Object.assign(run.player, { x: level.start.x, y: level.start.y, fromX: level.start.x, fromY: level.start.y, moveT: 1 });
  run.oil = Math.round(run.maxOil * LANTERN.snuffRefill);
  run.time += LANTERN.snuffPenalty;
  run.snuffs += 1;
  run.phase = 'play';
  run.phaseT = 0;
  run.trail.push({ x: level.start.x, y: level.start.y, jump: true });
  relight(run);
  run.events.push({ type: 'wake' });
}

/** Stars for a floor: one for clearing it, one for steps within par, one for time within par. */
export function starsFor(split) {
  return 1 + (split.steps <= split.parSteps ? 1 : 0) + (split.time <= split.parTime ? 1 : 0);
}

function clearFloor(run) {
  run.phase = run.floorIndex === FLOORS.length - 1 ? 'complete' : 'cleared';
  run.phaseT = 0;
  run.autoPath = [];
  const split = {
    index: run.floorIndex,
    name: run.level.spec.name,
    time: run.time,
    steps: run.steps,
    parSteps: run.parSteps,
    parTime: run.parTime,
    shortest: run.shortest,
    snuffs: run.snuffs,
    oilLeft: Math.max(0, Math.round(run.oil)),
    mapped: mappedShare(run.level, run.seen),
    saved: run.saved,
  };
  split.stars = starsFor(split);
  run.splits.push(split);
  run.totalTime += run.time;
  run.totalSteps += run.steps;
  run.events.push({ type: 'exit', stars: split.stars });
}

/** From a cleared floor, go down the stair to the next. */
export function descend(run) {
  if (run.phase === 'cleared') enterFloor(run, run.floorIndex + 1);
}

/** Seconds on the clock for the run so far: cleared floors plus the current one. */
export function runClock(run) {
  return run.phase === 'cleared' || run.phase === 'complete' ? run.totalTime : run.totalTime + run.time;
}
