// The maze view: a camera that follows the lantern (and pulls back to the whole floor when it is
// cleared), the baked floor, the chalk trail and wisp marks, flasks, the lightmap that makes the
// dark (lit, remembered in blue, unknown black, the exit glowing teal through it), the figures,
// sparks and the toast line. Everything is drawn in level pixels (TILE per tile) under one transform.
import { PALETTE, TILE, TOOLS, VIEW, WALL_LIP } from './config.js';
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
          r = 3;
          g = 3;
          b = 8;
          a = 0.975;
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
        warm[o + 3] = lit > 0 && reveal < 0 ? Math.min(1, lit) * 125 : 0;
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
   * (seconds of the exit's flood of light, or -1), showRoutes (trail and the shortest way), hover.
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

    drawTrail(ctx, run, overview);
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
    if (run.seen[level.exit.y * level.w + level.exit.x] || overview) drawExit(ctx, level.exit.x * TILE + TILE / 2, level.exit.y * TILE + TILE / 2, TILE, time);
    if (opts.showRoutes) drawRoutes(ctx, run, time);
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
    drawToast(ctx, run);
  }

  function drawTrail(ctx, run, bold) {
    const { trail } = run;
    if (trail.length < 2) return;
    ctx.save();
    ctx.strokeStyle = bold ? 'rgba(255,190,90,0.95)' : 'rgba(235,220,200,0.22)';
    ctx.lineWidth = bold ? 5 : 3;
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
  function drawRoutes(ctx, run, time) {
    const { level } = run;
    const best = [level.start, ...routeDown(level, run.fromExit, level.start.x, level.start.y)];
    ctx.save();
    ctx.strokeStyle = 'rgba(95,242,208,0.95)';
    ctx.lineWidth = 3;
    ctx.setLineDash([2, 7]);
    ctx.lineDashOffset = -time * 20;
    ctx.lineCap = 'round';
    ctx.beginPath();
    best.forEach((t, k) => (k === 0 ? ctx.moveTo(t.x * TILE + TILE / 2, t.y * TILE + TILE / 2) : ctx.lineTo(t.x * TILE + TILE / 2, t.y * TILE + TILE / 2)));
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('▲', level.start.x * TILE + TILE / 2, level.start.y * TILE + TILE / 2 + 8);
    ctx.restore();
  }

  function drawToast(ctx, run) {
    const toast = run.toast;
    if (!toast || toast.t > 3) return;
    const alpha = Math.min(1, toast.t * 8, (3 - toast.t) * 2);
    const colors = { gold: PALETTE.gold, ember: PALETTE.ember, wisp: PALETTE.wisp, gloam: PALETTE.gloam, dim: PALETTE.dim, text: PALETTE.text };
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

  return { draw, tileAt, kick: (amount) => (cam.shake = Math.max(cam.shake, amount)), lanternAt };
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
