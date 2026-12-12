// Boot and the one loop. Input is read each frame, the run advances in fixed 1/60 s steps, its
// events become sound, sparks and camera kicks, and the frame is painted: the maze view, the top bar,
// and the ledger (or the title or results in its place). Modes: title, play, paused.
//
// ?seed=N fixes the mazes. ?shot=cover|tools|descent|finale stages a screenshot scene from the real
// rules (see shots.js), paints it and sets window.__shotReady.
import { FLOOR, SCREEN, STEP } from './config.js';
import { bufferTap, createRun, descend, walkTo, stepRun } from './run.js';
import { burnAt, useTool } from './tools.js';
import { isBurnable } from './maze-gen.js';
import { findPath } from './pathfind.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createParticles } from './particles.js';
import { createMazeView } from './render-maze.js';
import { drawLedger, drawTopBar, floorCounts } from './render-hud.js';
import { drawPause, drawResults, drawTitle } from './screens.js';
import { readBest, recordRun } from './storage.js';
import { createTitleBackdrop, stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
let seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let spokenToast = null; // the last toast read out through the aria-live status line
const ctx = canvas.getContext('2d');
const view = createMazeView();
const particles = createParticles(seed);
const audio = createAudio();

/** Fit the 1280 x 800 logical screen into the window, crisp at the display's pixel ratio. */
function fitCanvas() {
  const scale = Math.min(window.innerWidth / SCREEN.width, window.innerHeight / SCREEN.height);
  const cssW = Math.floor(SCREEN.width * scale);
  const cssH = Math.floor(SCREEN.height * scale);
  const ratio = window.devicePixelRatio || 1;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.round(cssW * ratio);
  canvas.height = Math.round(cssH * ratio);
  ctx.setTransform(canvas.width / SCREEN.width, 0, 0, canvas.height / SCREEN.height, 0, 0);
}

/** Paint one frame of `state` ({ mode, run, backdrop, best, hover }) and return the click boxes. */
function paint(state, time, dt) {
  const hits = [];
  ctx.fillStyle = '#05040a';
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  if (state.mode === 'title') {
    view.draw(ctx, state.backdrop, time, particles, { dt, overview: true, reveal: 99, showRoutes: false, labels: false });
    drawTitle(ctx, time, state.best, hits);
    return hits;
  }
  const { run } = state;
  const done = run.phase === 'cleared' || run.phase === 'complete';
  view.draw(ctx, run, time, particles, { dt, overview: done, reveal: done ? run.phaseT : -1, showRoutes: done, hoverPath: state.mode === 'play' && !done ? state.hover : null });
  const counts = floorCounts(run);
  drawTopBar(ctx, run, counts);
  if (done) drawResults(ctx, run, time, hits, state.best);
  else drawLedger(ctx, run, counts, time, hits);
  if (state.mode === 'paused') drawPause(ctx);
  return hits;
}

/** Turn the run's events into sound, sparks, shakes and the screen-reader line. */
function react(run, state) {
  for (const event of run.events) {
    particles.fromEvent(event, run);
    switch (event.type) {
      case 'step':
        audio.play.step(event.frost);
        break;
      case 'bump':
        audio.play.bump();
        view.kick(0.4);
        break;
      case 'ember':
        audio.play.ember();
        view.kick(1);
        break;
      case 'flare':
      case 'wisp':
        audio.play[event.type]();
        break;
      case 'flask':
        audio.play.flask();
        view.flash([255, 200, 100], 0.35);
        break;
      case 'deadend':
        audio.play.deadend();
        view.flash([140, 190, 255], 0.5);
        view.kick(0.2);
        break;
      case 'fizzle':
        audio.play.fizzle();
        break;
      case 'drain':
        audio.play.drain();
        view.kick(0.8);
        view.flash([181, 140, 255], 0.7);
        break;
      case 'snuff':
        audio.play.snuff();
        break;
      case 'exit':
        audio.play.exit(event.stars);
        view.flash([95, 242, 208], 0.9);
        view.kick(0.6);
        if (run.phase === 'complete') state.best = recordRun(run.totalTime, run.splits.reduce((n, s) => n + s.stars, 0));
        break;
      default:
        break;
    }
  }
  if (run.toast && run.toast !== spokenToast) {
    spokenToast = run.toast;
    status.textContent = run.toast.text;
  }
  run.events.length = 0;
}

function runShot(name) {
  const scene = stageShot(name, particles, Number.isInteger(seedParam) ? seedParam : undefined);
  let frames = 0;
  function frame() {
    const time = scene.time + frames * STEP;
    if (scene.state.run) particles.update(STEP);
    paint(scene.state, time, frames === 0 ? 0 : STEP);
    frames += 1;
    if (frames < 3) requestAnimationFrame(frame);
    else window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

function runGame() {
  const input = createInput(canvas);
  const state = { mode: 'title', run: null, backdrop: createTitleBackdrop(seed), best: readBest(), hover: null, hoverKey: '' };
  let hits = [];
  let accumulator = 0;
  let last = performance.now();

  function newRun() {
    seed = (seed + 0x2545f491) >>> 0;
    state.run = createRun(seed);
    state.mode = 'play';
    particles.clear();
    accumulator = 0;
  }

  function confirm() {
    if (state.mode === 'title') newRun();
    else if (state.mode === 'paused') state.mode = 'play';
    else if (state.run.phase === 'cleared') descend(state.run);
    else if (state.run.phase === 'complete') newRun();
  }

  function act(action) {
    audio.wake();
    if (action === 'mute') {
      status.textContent = audio.toggleMute() ? 'Sound off' : 'Sound on';
      return;
    }
    if (action === 'confirm') return confirm();
    if (state.mode === 'title') return;
    if (action === 'pause') state.mode = state.mode === 'paused' ? 'play' : 'paused';
    else if (action === 'restart' && state.mode === 'paused') newRun();
    else if (state.mode === 'play' && (action === 'ember' || action === 'flare' || action === 'wisp')) useTool(state.run, action);
  }

  function clickMaze(click) {
    const run = state.run;
    if (!run || state.mode !== 'play' || run.phase !== 'play') return;
    const tile = view.tileAt(click.x, click.y);
    if (!tile) return;
    const { level, player } = run;
    const dx = tile.x - player.x;
    const dy = tile.y - player.y;
    const adjacent = Math.abs(dx) + Math.abs(dy) === 1;
    if (adjacent && level.tiles[tile.y * level.w + tile.x] !== FLOOR) {
      // Clicking (or right-clicking) a wall beside the lantern burns it, if an ember is left.
      if (run.tools.ember > 0 && isBurnable(level, tile.x, tile.y, dx, dy)) {
        if (burnAt(run, tile.x, tile.y, { dx, dy })) {
          run.tools.ember -= 1;
          run.used.ember += 1;
        }
      } else useTool(run, 'ember');
      return;
    }
    if (click.button === 0 && !walkTo(run, tile.x, tile.y)) audio.play.fizzle();
  }

  function updateHover() {
    const run = state.run;
    const p = input.pointer;
    if (!run || state.mode !== 'play' || run.phase !== 'play' || !p.inside) {
      state.hover = null;
      return;
    }
    const tile = view.tileAt(p.x, p.y);
    const key = tile ? `${tile.x},${tile.y},${run.player.x},${run.player.y}` : '';
    if (key === state.hoverKey) return;
    state.hoverKey = key;
    state.hover = tile && run.seen[tile.y * run.level.w + tile.x] ? findPath(run.level, run.player, tile, (i) => run.seen[i] === 1) : null;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;
    for (const action of input.takeActions()) {
      if (typeof action === 'string') act(action);
      else if (state.mode === 'play') {
        audio.wake();
        bufferTap(state.run, action.tap);
      }
    }
    for (const click of input.takeClicks()) {
      audio.wake();
      const hit = hits.find((h) => click.x >= h.x && click.x <= h.x + h.w && click.y >= h.y && click.y <= h.y + h.h);
      if (hit) act(hit.action);
      else if (state.mode === 'title' || state.mode === 'paused') confirm();
      else clickMaze(click);
    }
    if (state.mode === 'play') {
      while (accumulator >= STEP) {
        stepRun(state.run, STEP, input.direction());
        accumulator -= STEP;
      }
      react(state.run, state);
      updateHover();
    } else accumulator = 0;
    particles.update(dt);
    hits = paint(state, now / 1000, dt);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.mode === 'play' && state.run.phase === 'play') state.mode = 'paused';
  });
  window.addEventListener('resize', fitCanvas);
  status.textContent = 'Lanternwick. Press Space or click to descend.';
  requestAnimationFrame(frame);
}

fitCanvas();
const shot = params.get('shot');
if (shot) runShot(shot);
else runGame();
