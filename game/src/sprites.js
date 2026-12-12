// The figures, drawn in code at any scale: the lamplighter and her lantern (its flame leaning with
// the draft), oil flasks, the Wick Gate exit, gloams, and the wisp. Each takes a pixel centre and
// `s`, the pixels per tile.
import { PALETTE } from './config.js';

/** The lamplighter, hood up, lantern held toward where she faces. `lean` tilts the flame, -1..1. */
export function drawLamplighter(ctx, cx, cy, s, facing, lean, time, bob) {
  const k = s / 32;
  ctx.save();
  ctx.translate(cx, cy + bob);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 10 * k, 11 * k, 5 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = '#7a2f3a';
  ctx.beginPath();
  ctx.moveTo(-10 * k, 9 * k);
  ctx.quadraticCurveTo(-11 * k, -4 * k, 0, -9 * k);
  ctx.quadraticCurveTo(11 * k, -4 * k, 10 * k, 9 * k);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5a1f2a';
  ctx.fillRect(-2 * k, -2 * k, 4 * k, 11 * k);
  // Hood and face.
  ctx.fillStyle = '#922f3f';
  ctx.beginPath();
  ctx.arc(0, -9 * k, 7 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath();
  ctx.arc(facing.dx * 2 * k, -8 * k + facing.dy * 1.5 * k, 3.6 * k, 0, Math.PI * 2);
  ctx.fill();
  // Lantern on its pole, out toward the facing side.
  const lx = (facing.dx !== 0 ? facing.dx : 1) * 12 * k;
  const ly = facing.dy * 6 * k - 2 * k;
  ctx.strokeStyle = '#3d2a1c';
  ctx.lineWidth = 2 * k;
  ctx.beginPath();
  ctx.moveTo(lx * 0.3, 0);
  ctx.lineTo(lx, ly - 6 * k);
  ctx.stroke();
  drawLantern(ctx, lx, ly, k, lean, time);
  ctx.restore();
}

function drawLantern(ctx, x, y, k, lean, time) {
  ctx.fillStyle = '#2b1d12';
  ctx.fillRect(x - 4.5 * k, y - 6 * k, 9 * k, 11 * k);
  ctx.fillStyle = '#ffcf6a';
  ctx.fillRect(x - 3 * k, y - 4.5 * k, 6 * k, 8 * k);
  const flick = Math.sin(time * 23) * 0.5 + Math.sin(time * 37) * 0.3;
  ctx.fillStyle = PALETTE.flameCore;
  ctx.beginPath();
  ctx.moveTo(x - 2 * k, y + 2 * k);
  ctx.quadraticCurveTo(x + (lean * 5 + flick) * k, y - 4 * k, x + (lean * 5 + flick) * k, y - (8 + flick) * k);
  ctx.quadraticCurveTo(x + 2.5 * k, y - 1 * k, x + 2 * k, y + 2 * k);
  ctx.fill();
  ctx.fillStyle = '#2b1d12';
  ctx.fillRect(x - 5.5 * k, y - 7 * k, 11 * k, 2 * k);
  ctx.fillRect(x - 0.8 * k, y - 4.5 * k, 1.6 * k, 8 * k);
}

export function drawFlask(ctx, cx, cy, s, time) {
  const k = s / 32;
  const bob = Math.sin(time * 3 + cx) * 1.5 * k;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 9 * k - bob, 7 * k, 3 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9d6e0';
  ctx.beginPath();
  ctx.arc(0, 2 * k, 7 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-2.5 * k, -9 * k, 5 * k, 6 * k);
  ctx.fillStyle = '#e3902a';
  ctx.beginPath();
  ctx.arc(0, 3 * k, 5.6 * k, 0, Math.PI);
  ctx.fill();
  ctx.fillRect(-5.6 * k, 1 * k, 11.2 * k, 2.5 * k);
  ctx.fillStyle = '#7b4a24';
  ctx.fillRect(-3 * k, -11 * k, 6 * k, 3 * k);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillRect(-4 * k, -1 * k, 2 * k, 3 * k);
  ctx.restore();
}

/** The Wick Gate: a stair down ringed in teal fire, with a beam that shows through the dark. */
export function drawExit(ctx, cx, cy, s, time) {
  const k = s / 32;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#0b1f22';
  ctx.fillRect(-13 * k, -13 * k, 26 * k, 26 * k);
  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = `rgb(${30 - i * 6},${80 - i * 16},${80 - i * 16})`;
    ctx.fillRect(-11 * k + i * 2 * k, -10 * k + i * 5.5 * k, 22 * k - i * 4 * k, 4.5 * k);
  }
  ctx.globalCompositeOperation = 'lighter';
  const pulse = 0.6 + Math.sin(time * 3) * 0.25;
  ctx.strokeStyle = `rgba(95,242,208,${pulse})`;
  ctx.lineWidth = 2.5 * k;
  ctx.strokeRect(-13 * k, -13 * k, 26 * k, 26 * k);
  for (let i = 0; i < 4; i += 1) {
    const a = time * 1.6 + (i * Math.PI) / 2;
    ctx.fillStyle = PALETTE.exit;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 15 * k, Math.sin(a) * 15 * k, 2.2 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A gloam: a violet moth with beating wings and its own pale glow, so it can be seen coming. */
export function drawGloam(ctx, cx, cy, s, phase, faded = 1) {
  const k = s / 32;
  ctx.save();
  ctx.translate(cx, cy + Math.sin(phase * 1.7) * 3 * k);
  ctx.globalAlpha = faded;
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 26 * k);
  glow.addColorStop(0, 'rgba(181,140,255,0.55)');
  glow.addColorStop(1, 'rgba(181,140,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-26 * k, -26 * k, 52 * k, 52 * k);
  ctx.globalCompositeOperation = 'source-over';
  const flap = 0.45 + Math.abs(Math.sin(phase * 4)) * 0.55;
  ctx.fillStyle = 'rgba(200,170,255,0.85)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 7 * k, -2 * k, 8 * k * flap, 6 * k, side * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#efe4ff';
  ctx.beginPath();
  ctx.ellipse(0, 0, 2.5 * k, 6 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a1840';
  ctx.fillRect(-1.6 * k, -4 * k, 1.2 * k, 1.2 * k);
  ctx.fillRect(0.4 * k, -4 * k, 1.2 * k, 1.2 * k);
  ctx.restore();
}

export function drawWisp(ctx, cx, cy, s, time) {
  const k = s / 32;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 18 * k);
  g.addColorStop(0, 'rgba(220,250,255,0.95)');
  g.addColorStop(0.3, 'rgba(159,232,255,0.5)');
  g.addColorStop(1, 'rgba(159,232,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy + Math.sin(time * 9) * 2 * k, 18 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
