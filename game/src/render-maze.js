// The maze view: a camera that follows the lantern (and pulls back to the whole floor when it is
// cleared), the baked floor, the chalk trail and wisp marks, flasks, the lightmap that makes the
// dark (lit, remembered in blue, unknown black, the exit glowing teal through it), the figures,
// sparks and the toast line. Everything is drawn in level pixels (TILE per tile) under one transform.
import { PALETTE, STAR_GAP, STAR_POP, TILE, TOOLS, VIEW, WALL_LIP } from './config.js';
import { bakeLevel } from './textures.js';
import { drawExit, drawFlask, drawGloam, drawLamplighter, drawWisp } from './sprites.js';
import { downhill, routeDown } from './pathfind.js';
import { lightRadius } from './run.js';

/** The part of the view the maze shows through, under the top bar. */
export const MAZE = { x: VIEW.x, y: 64, width: VIEW.width, height: VIEW.height - 64 };
const EXIT_GLOW = 5;
const REVEAL_SPEED = 26;

const ease = (t) => 1 - (1 - t) * (1 - t);

export function createMazeView() {
  let baked = null;
  let bakedLevel = null;
  let bakedVersion = -1;
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');
  let lightImage = null;
  // The warm layer: lantern and flare light added over the lit tiles, so the light reads as fire.
  const warmCanvas = document.createElement('canvas');
  const warmCtx = warmCanvas.getContext('2d');
  let warmImage = null;
  const cam = { x: 0, y: 0, scale: TILE, shake: 0, ready: false };
  let flashes = [];

  function ensureBaked(run) {
    const { level } = run;
    if (bakedLevel !== level || bakedVersion !== level.version) {
      baked = bakeLevel(level, run.burns);
      if (bakedLevel !== level) {
        lightCanvas.width = warmCanvas.width = level.w;
        lightCanvas.height = warmCanvas.height = level.h;
        lightImage = lightCtx.createImageData(level.w, level.h);
        warmImage = warmCtx.createImageData(level.w, level.h);
        cam.ready = false;
      }
      bakedLevel = level;
      bakedVersion = level.version;
    }
  }

  /** Where the lantern is drawn this frame, in tiles (between tiles while it slides). */
  function lanternAt(run) {
    const p = run.player;
    const t = ease(p.moveT);
    return { x: p.fromX + (p.x - p.fromX) * t, y: p.fromY + (p.y - p.fromY) * t };
  }

  /** The flame's lean toward the next step on the way out, scaled by the floor's draft. */
  function draftLean(run) {
    const step = downhill(run.level, run.fromExit, run.player.x, run.player.y);
    if (!step) return 0;
    return (step.dir.dx !== 0 ? step.dir.dx : step.dir.dy * 0.35) * run.level.spec.draft;
  }

  function aimCamera(run, dt, overview) {
    const { level } = run;
    const fit = Math.min(MAZE.width / (level.w * TILE), (MAZE.height - 20) / (level.h * TILE + WALL_LIP)) * TILE;
    const at = lanternAt(run);
    const target = overview ? { x: level.w / 2, y: level.h / 2, scale: Math.min(TILE, fit) } : { x: at.x + 0.5, y: at.y + 0.5, scale: TILE };
    const halfW = MAZE.width / 2 / target.scale;
    const halfH = MAZE.height / 2 / target.scale;
    target.x = level.w <= halfW * 2 ? level.w / 2 : Math.min(level.w - halfW, Math.max(halfW, target.x));
    target.y = level.h <= halfH * 2 ? level.h / 2 : Math.min(level.h - halfH + 0.3, Math.max(halfH - 0.3, target.y));
    if (!cam.ready || dt === 0) {
      Object.assign(cam, target, { ready: true });
    } else {
      const k = 1 - Math.exp(-dt * (overview ? 4 : 12));
      cam.x += (target.x - cam.x) * k;
      cam.y += (target.y - cam.y) * k;
      cam.scale += (target.scale - cam.scale) * k;
    }
    cam.shake = Math.max(0, cam.shake - dt * 3);
  }

  function fillLightmap(run, time, reveal) {
    const { level } = run;
    const { w, h } = level;
    const data = lightImage.data;
    const warm = warmImage.data;
    const flick = 0.94 + Math.sin(time * 17) * 0.03 + Math.sin(time * 29) * 0.03;
    const flare = run.flare;
    const flareFade = flare ? Math.min(1, flare.t * 6) * (1 - flare.t / TOOLS.flare.seconds) : 0;
    const wispSpots = run.wisps.map((wisp) => wispPosition(wisp));
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = y * w + x;
        let lit = run.light[i] * flick;
        if (flare) {
          const d = Math.hypot(x - flare.x, y - flare.y);
          if (d <= TOOLS.flare.radius) lit = Math.max(lit, (1 - (d / TOOLS.flare.radius) ** 2) * flareFade);
        }
        for (const s of wispSpots) {
          const d = Math.hypot(x - s.x, y - s.y);
          if (d < 2.2) lit = Math.max(lit, 0.75 * (1 - d / 2.2));
        }
        if (reveal >= 0) {
          const d = Math.hypot(x - level.exit.x, y - level.exit.y);
          if (d < reveal * REVEAL_SPEED) lit = Math.max(lit, 0.82);
        }
        let r;
        let g;
        let b;
        let a;
        if (lit > 0) {
          r = 18;
          g = 9;
          b = 3;
          a = (1 - Math.min(1, lit)) * 0.94;
        } else if (run.seen[i]) {
          r = 8;
          g = 14;
          b = 36;
          a = 0.74;
        } else {
          // Unknown dark is not flat: slow fog banks of deep violet drift through it.
          const fog = Math.sin(x * 0.55 + time * 0.35 + Math.sin(y * 0.4 - time * 0.2) * 2) * Math.sin(y * 0.47 - time * 0.27 + x * 0.13);
          r = 6 + fog * 5;
          g = 4 + fog * 2;
          b = 16 + fog * 10;
          a = 0.955 - Math.max(0, fog) * 0.05;
        }
        const de = Math.hypot(x - level.exit.x, y - level.exit.y);
        if (de < EXIT_GLOW) {
          const glow = (1 - de / EXIT_GLOW) * (0.75 + Math.sin(time * 3) * 0.1);
          a *= 1 - glow * 0.5;
          r *= 1 - glow;
          g += (30 - g) * glow;
          b += (34 - b) * glow;
        }
        const o = i * 4;
        data[o] = r;
        data[o + 1] = g;
        data[o + 2] = b;
        data[o + 3] = a * 255;
        const lamp = reveal >= 0 ? 0 : Math.min(1, run.light[i] * flick);
        warm[o] = 255;
        warm[o + 1] = 140 + (lit - lamp > 0.05 ? 80 : 0);
        warm[o + 2] = 50 + (lit - lamp > 0.05 ? 60 : 0);
        warm[o + 3] = lit > 0 && reveal < 0 ? Math.min(1, lit) * (lit - lamp > 0.05 ? 55 : 125) : 0;
      }
    }
    lightCtx.putImageData(lightImage, 0, 0);
    warmCtx.putImageData(warmImage, 0, 0);
  }

  function wispPosition(wisp) {
    const along = wisp.t * TOOLS.wisp.speed;
    const k = Math.min(wisp.route.length - 1, Math.floor(along));
    const a = k <= 0 ? wisp.from : wisp.route[k - 1];
    const b = wisp.route[Math.max(0, k)];
    const f = Math.min(1, along - Math.floor(along));
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }

  /**
   * Draw the view. opts: dt (0 snaps the camera), overview (pull back to the whole floor), reveal
   * (seconds of the exit's flood of light, or -1), showRoutes (trail and the shortest way), hover,
   * labels (false hides world text such as WICK GATE, for the title backdrop).
   */
  function draw(ctx, run, time, particles, opts) {
    ensureBaked(run);
    const overview = opts.overview ?? false;
    aimCamera(run, opts.dt ?? 0, overview);
    const { level } = run;
    const s = cam.scale / TILE;
    const shakeX = cam.shake > 0 ? Math.sin(time * 90) * cam.shake * 6 : 0;
    const ox = MAZE.x + MAZE.width / 2 - cam.x * cam.scale + shakeX;
    const oy = MAZE.y + MAZE.height / 2 - cam.y * cam.scale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(MAZE.x, MAZE.y, MAZE.width, MAZE.height);
    ctx.clip();
    ctx.fillStyle = PALETTE.void;
    ctx.fillRect(MAZE.x, MAZE.y, MAZE.width, MAZE.height);
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    ctx.drawImage(baked, 0, -WALL_LIP);

    if (!opts.showRoutes) drawTrail(ctx, run, false);
    drawTraced(ctx, run, time);
    for (const f of level.flasks) if (!f.taken) drawFlask(ctx, f.x * TILE + TILE / 2, f.y * TILE + TILE / 2, TILE, time);
    if (opts.hoverPath) drawHover(ctx, opts.hoverPath, time);

    fillLightmap(run, time, opts.reveal ?? -1);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lightCanvas, 0, 0, level.w, level.h, 0, -WALL_LIP / 2, level.w * TILE, level.h * TILE);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(warmCanvas, 0, 0, level.w, level.h, 0, -WALL_LIP / 2, level.w * TILE, level.h * TILE);
    ctx.restore();

    const at = lanternAt(run);
    const lx = at.x * TILE + TILE / 2;
    const ly = at.y * TILE + TILE / 2;
    const radius = lightRadius(run) * TILE;
    if (run.phase !== 'snuffed') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, radius);
      g.addColorStop(0, 'rgba(255,170,70,0.32)');
      g.addColorStop(0.5, 'rgba(255,120,40,0.1)');
      g.addColorStop(1, 'rgba(255,100,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(lx - radius, ly - radius, radius * 2, radius * 2);
      ctx.restore();
    }
    drawSmoulder(ctx, run, time);
    drawCrackGlow(ctx, run, time);
    if (run.seen[level.exit.y * level.w + level.exit.x] || overview) drawGate(ctx, level, time, overview, opts.labels ?? true);
    if (opts.showRoutes) {
      // Above the veil: your path as a solid amber line, the shortest way thin and dashed over it.
      drawTrail(ctx, run, true, 1 / s);
      drawRoutes(ctx, run, time, 1 / s);
    }
    for (const g of run.gloams) {
      if (g.rest > 0) continue;
      const t = ease(g.moveT);
      const gx = (g.fromX + (g.x - g.fromX) * t) * TILE + TILE / 2;
      const gy = (g.fromY + (g.y - g.fromY) * t) * TILE + TILE / 2;
      drawGloam(ctx, gx, gy, TILE, g.phase, run.seen[g.y * level.w + g.x] ? 1 : 0.55);
    }
    for (const wisp of run.wisps) {
      const p = wispPosition(wisp);
      drawWisp(ctx, p.x * TILE + TILE / 2, p.y * TILE + TILE / 2, TILE, time);
    }
    const p = run.player;
    const bump = p.bumpT > 0 ? Math.sin((p.bumpT / 0.16) * Math.PI) * 5 : 0;
    const lean = draftLean(run) + Math.sin(time * 2.3) * 0.15;
    if (run.phase !== 'snuffed' || Math.sin(run.phaseT * 30) > 0) {
      drawLamplighter(ctx, lx + p.bumpDir.dx * bump, ly + p.bumpDir.dy * bump, TILE, p.facing, lean, time, p.moveT < 1 ? -Math.sin(p.moveT * Math.PI) * 2 : 0);
    }
    if (run.phase === 'play') particles.lanternEmbers(at.x + 0.5 + (p.facing.dx || 1) * 0.37, at.y + 0.4, lean, opts.dt ?? 0);
    particles.draw(ctx, (x) => x * TILE, (y) => y * TILE, TILE);
    ctx.restore();

    if (run.phase === 'snuffed') {
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.85, run.phaseT)})`;
      ctx.fillRect(MAZE.x, MAZE.y, MAZE.width, MAZE.height);
    }
    drawVignettes(ctx, run, time, opts.dt ?? 0);
    if (!overview) drawGateBeacon(ctx, run, ox, oy, time);
    if (overview && run.phase !== 'play') drawClearedBanner(ctx, run);
    drawToast(ctx, run);
  }

  /** Edge washes: a red pulse when the oil runs low, and a quick flash for a drink, a flask or the exit. */
  function drawVignettes(ctx, run, time, dt) {
    const low = run.phase === 'play' ? 1 - Math.max(0, run.oil) / run.maxOil / 0.2 : 0;
    const washes = [];
    if (low > 0) washes.push([255, 40, 30, low * (0.35 + Math.sin(time * 7) * 0.15)]);
    for (const f of flashes) {
      f.t += dt;
      washes.push([...f.rgb, f.strength * Math.max(0, 1 - f.t / 0.6)]);
    }
    flashes = flashes.filter((f) => f.t < 0.6);
    for (const [r, g, b, a] of washes) {
      if (a <= 0) continue;
      const cx = MAZE.x + MAZE.width / 2;
      const cy = MAZE.y + MAZE.height / 2;
      const v = ctx.createRadialGradient(cx, cy, MAZE.height * 0.3, cx, cy, MAZE.width * 0.62);
      v.addColorStop(0, `rgba(${r},${g},${b},0)`);
      v.addColorStop(1, `rgba(${r},${g},${b},${Math.min(0.8, a)})`);
      ctx.fillStyle = v;
      ctx.fillRect(MAZE.x, MAZE.y, MAZE.width, MAZE.height);
    }
  }

  /** Once the Wick Gate has been seen, a teal marker on the view's edge points to it, with the steps left. */
  function drawGateBeacon(ctx, run, ox, oy, time) {
    const { level } = run;
    if (!run.seen[level.exit.y * level.w + level.exit.x]) return;
    const gx = ox + (level.exit.x + 0.5) * cam.scale;
    const gy = oy + (level.exit.y + 0.5) * cam.scale;
    const pad = 34;
    if (gx > MAZE.x + pad && gx < MAZE.x + MAZE.width - pad && gy > MAZE.y + pad && gy < MAZE.y + MAZE.height - pad) return;
    const cx = MAZE.x + MAZE.width / 2;
    const cy = MAZE.y + MAZE.height / 2;
    const angle = Math.atan2(gy - cy, gx - cx);
    const k = Math.min((MAZE.width / 2 - pad) / Math.abs(Math.cos(angle) || 1e-6), (MAZE.height / 2 - pad) / Math.abs(Math.sin(angle) || 1e-6));
    const bx = cx + Math.cos(angle) * k;
    const by = cy + Math.sin(angle) * k;
    ctx.save();
    ctx.translate(bx, by);
    ctx.fillStyle = `rgba(95,242,208,${0.75 + Math.sin(time * 4) * 0.2})`;
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-8, -11);
    ctx.lineTo(-8, 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = PALETTE.exit;
    ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`GATE ${run.fromExit[run.player.y * level.w + run.player.x]} steps`, bx - Math.cos(angle) * 44, by - Math.sin(angle) * 26 + 5);
    ctx.textAlign = 'left';
  }

  /** Over the flooded floor: the floor's verdict in one line, big. */
  function drawClearedBanner(ctx, run) {
    const split = run.splits[run.splits.length - 1];
    if (!split) return;
    const a = Math.min(1, run.phaseT * 2);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(8,6,12,0.82)';
    ctx.fillRect(MAZE.x, MAZE.y, MAZE.width, 46);
    ctx.fillStyle = PALETTE.exit;
    ctx.font = 'bold 26px Georgia, serif';
    ctx.textAlign = 'center';
    let line;
    if (run.phase === 'complete') {
      // The whole run, not the last floor: the same totals the ledger shows.
      const stars = run.splits.reduce((n, sp) => n + sp.stars, 0);
      line = `RUN COMPLETE  ·  ${run.totalSteps} steps  ·  ★ ${stars}/${run.splits.length * 3}`;
    } else {
      drawStarLine(ctx, run, split);
      ctx.restore();
      return;
    }
    ctx.fillText(line, MAZE.x + MAZE.width / 2, MAZE.y + 33);
    ctx.restore();
  }

  /** A floor's verdict with its stars popping in one by one, in time with the exit's notes. */
  function drawStarLine(ctx, run, split) {
    const text = `FLOOR ${split.index + 1} CLEARED  ·  ${split.steps} steps  ·  `;
    const starW = 30;
    const width = ctx.measureText(text).width + starW * 3;
    let x = MAZE.x + MAZE.width / 2 - width / 2;
    const y = MAZE.y + 33;
    ctx.textAlign = 'left';
    ctx.fillText(text, x, y);
    x += ctx.measureText(text).width + starW / 2;
    ctx.textAlign = 'center';
    for (let k = 0; k < 3; k += 1) {
      const earned = k < split.stars;
      const t = run.phaseT - (STAR_POP + k * STAR_GAP);
      const sx = x + k * starW;
      if (!earned || t < 0) {
        ctx.fillStyle = 'rgba(160,150,170,0.45)';
        ctx.fillText('☆', sx, y);
        continue;
      }
      const pop = 1 + 0.8 * Math.max(0, 1 - t * 6);
      ctx.save();
      ctx.translate(sx, y - 9);
      ctx.scale(pop, pop);
      ctx.shadowColor = PALETTE.gold;
      ctx.shadowBlur = 14 * pop;
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText('★', 0, 9);
      ctx.restore();
    }
  }

  /** px: world units per screen pixel, so the overview lines keep their on-screen weight. */
  function drawTrail(ctx, run, bold, px = 1) {
    const { trail } = run;
    if (trail.length < 2) return;
    ctx.save();
    ctx.strokeStyle = bold ? 'rgb(255,178,72)' : 'rgba(235,220,200,0.22)';
    ctx.lineWidth = bold ? 7 * px : 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash(bold ? [] : [4, 6]);
    ctx.beginPath();
    for (let k = 0; k < trail.length; k += 1) {
      const t = trail[k];
      const x = t.x * TILE + TILE / 2;
      const y = t.y * TILE + TILE / 2;
      if (k === 0 || t.jump) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawTraced(ctx, run, time) {
    const { level, traced } = run;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < traced.length; i += 1) {
      if (!traced[i]) continue;
      const x = (i % level.w) * TILE + TILE / 2;
      const y = Math.floor(i / level.w) * TILE + TILE / 2;
      ctx.fillStyle = `rgba(159,232,255,${0.5 + Math.sin(time * 4 + i) * 0.2})`;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHover(ctx, path, time) {
    ctx.save();
    ctx.fillStyle = `rgba(255,209,102,${0.35 + Math.sin(time * 6) * 0.1})`;
    for (const t of path) ctx.fillRect(t.x * TILE + TILE / 2 - 3, t.y * TILE + TILE / 2 - 3, 6, 6);
    const end = path[path.length - 1];
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.strokeRect(end.x * TILE + 2, end.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.restore();
  }

  function drawSmoulder(ctx, run, time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of run.burns) {
      const heat = Math.max(0.15, 1 - b.t / 3);
      const cx = b.x * TILE + TILE / 2;
      const cy = b.y * TILE + TILE / 2;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, TILE * (0.6 + heat));
      g.addColorStop(0, `rgba(255,110,40,${0.55 * heat + Math.sin(time * 11 + b.x) * 0.05})`);
      g.addColorStop(1, 'rgba(255,80,20,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - TILE * 2, cy - TILE * 2, TILE * 4, TILE * 4);
    }
    ctx.restore();
  }

  /** The Wick Gate: a wide teal halo, the stair, and its name above it, so the way out is never lost. */
  function drawGate(ctx, level, time, overview, labels) {
    const cx = level.exit.x * TILE + TILE / 2;
    const cy = level.exit.y * TILE + TILE / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = TILE * (2.2 + Math.sin(time * 2.5) * 0.2);
    const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    halo.addColorStop(0, 'rgba(95,242,208,0.55)');
    halo.addColorStop(1, 'rgba(95,242,208,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
    drawExit(ctx, cx, cy, TILE, time);
    if (!labels) return;
    ctx.save();
    ctx.font = `bold ${overview ? 22 : 15}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(4,20,20,0.9)';
    ctx.strokeText('WICK GATE', cx, cy - TILE * 0.62);
    ctx.fillStyle = PALETTE.exit;
    ctx.fillText('WICK GATE', cx, cy - TILE * 0.62);
    ctx.restore();
  }

  /** Cracked walls you have seen keep a faint ember glow in their seams, even out of the light. */
  function drawCrackGlow(ctx, run, time) {
    const { level, seen } = run;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < level.cracks.length; i += 1) {
      if (!level.cracks[i] || !seen[i] || level.tiles[i] === 0) continue;
      const cx = (i % level.w) * TILE + TILE / 2;
      const cy = Math.floor(i / level.w) * TILE + TILE / 2 - WALL_LIP;
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, TILE * 0.8);
      g.addColorStop(0, `rgba(255,120,50,${0.45 + Math.sin(time * 4 + i) * 0.12})`);
      g.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - TILE, cy - TILE, TILE * 2, TILE * 2);
    }
    ctx.restore();
  }

  /** On a cleared floor: the way you walked in amber, the shortest way from the stair in teal. */
  function drawRoutes(ctx, run, time, px = 1) {
    const { level } = run;
    const best = [level.start, ...routeDown(level, run.fromExit, level.start.x, level.start.y)];
    ctx.save();
    ctx.strokeStyle = 'rgba(95,242,208,0.95)';
    ctx.lineWidth = 3 * px;
    ctx.setLineDash([6 * px, 7 * px]);
    ctx.lineDashOffset = -time * 20 * px;
    ctx.lineCap = 'round';
    ctx.beginPath();
    best.forEach((t, k) => (k === 0 ? ctx.moveTo(t.x * TILE + TILE / 2, t.y * TILE + TILE / 2) : ctx.lineTo(t.x * TILE + TILE / 2, t.y * TILE + TILE / 2)));
    ctx.stroke();
    ctx.restore();
    // START: a ringed stair mark with a plate, so the two lines have a visible origin.
    const sx = level.start.x * TILE + TILE / 2;
    const sy = level.start.y * TILE + TILE / 2;
    ctx.save();
    ctx.fillStyle = PALETTE.gold;
    ctx.strokeStyle = '#1a1008';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, TILE * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = `bold ${16 * px}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    const w = ctx.measureText('START').width + 14 * px;
    const h = 24 * px;
    const py = level.start.y > 1 ? sy - TILE * 0.42 - h - 4 * px : sy + TILE * 0.42 + 4 * px;
    const cx = Math.max(w / 2 + 2 * px, Math.min(level.w * TILE - w / 2 - 2 * px, sx)); // keep the plate inside the floor
    ctx.fillStyle = 'rgba(12,9,16,0.9)';
    roundRect(ctx, cx - w / 2, py, w, h, 6 * px);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2 * px;
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('START', cx, py + 18 * px);
    ctx.restore();
  }

  function drawToast(ctx, run) {
    const toast = run.toast;
    if (!toast || toast.t > 3) return;
    const alpha = Math.min(1, toast.t * 8, (3 - toast.t) * 2);
    const colors = { frost: '#bfe6ff', gold: PALETTE.gold, ember: PALETTE.ember, wisp: PALETTE.wisp, gloam: PALETTE.gloam, dim: PALETTE.dim, text: PALETTE.text };
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 24px Georgia, serif';
    const width = ctx.measureText(toast.text).width + 48;
    const x = MAZE.x + MAZE.width / 2 - width / 2;
    const y = MAZE.y + MAZE.height - 74 + (1 - Math.min(1, toast.t * 6)) * 12;
    ctx.fillStyle = 'rgba(12,9,16,0.86)';
    roundRect(ctx, x, y, width, 44, 22);
    ctx.fill();
    ctx.strokeStyle = colors[toast.tone] ?? PALETTE.text;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = colors[toast.tone] ?? PALETTE.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(toast.text, x + width / 2, y + 23);
    ctx.restore();
  }

  /** The maze tile under a point of the screen, or null outside the maze view. */
  function tileAt(sx, sy) {
    if (sx < MAZE.x || sy < MAZE.y || sx >= MAZE.x + MAZE.width || sy >= MAZE.y + MAZE.height) return null;
    const x = (sx - (MAZE.x + MAZE.width / 2)) / cam.scale + cam.x;
    const y = (sy - (MAZE.y + MAZE.height / 2)) / cam.scale + cam.y;
    return { x: Math.floor(x), y: Math.floor(y) };
  }

  return {
    draw,
    tileAt,
    lanternAt,
    kick: (amount) => (cam.shake = Math.max(cam.shake, amount)),
    flash: (rgb, strength) => flashes.push({ rgb, strength, t: 0 }),
  };
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
