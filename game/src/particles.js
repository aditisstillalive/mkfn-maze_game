// Juice: short-lived sparks in maze space (tile units). The lantern sheds embers, a bump kicks up
// dust, an ember burst blows a wall apart, a flask sparkles, a gloam's sip trails violet, frost
// glints underfoot, and an exit throws teal light. Seeded, so staged screenshots are repeatable.
import { createRandom } from './random.js';

const MAX = 900;

export function createParticles(seed = 7) {
  const random = createRandom(seed);
  const list = [];

  function add(x, y, opts) {
    if (list.length >= MAX) list.shift();
    const angle = opts.angle ?? random.range(0, Math.PI * 2);
    const speed = random.range(opts.speed?.[0] ?? 0.5, opts.speed?.[1] ?? 2);
    list.push({
      x: x + random.range(-(opts.spread ?? 0), opts.spread ?? 0),
      y: y + random.range(-(opts.spread ?? 0), opts.spread ?? 0),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      gravity: opts.gravity ?? 0,
      drag: opts.drag ?? 2,
      life: 0,
      max: random.range(opts.life?.[0] ?? 0.3, opts.life?.[1] ?? 0.8),
      size: random.range(opts.size?.[0] ?? 0.04, opts.size?.[1] ?? 0.1),
      color: opts.color,
      glow: opts.glow ?? false,
    });
  }

  function burst(x, y, count, opts) {
    for (let k = 0; k < count; k += 1) add(x, y, opts);
  }

  /** Spawn the sparks an event from the run calls for. */
  function fromEvent(event, run) {
    const p = run.player;
    switch (event.type) {
      case 'bump':
        burst(p.x + 0.5 + event.dir.dx * 0.45, p.y + 0.5 + event.dir.dy * 0.45, 10, { color: '#b9a99a', speed: [0.5, 2.5], life: [0.2, 0.45], size: [0.03, 0.07] });
        break;
      case 'step':
        if (event.frost) burst(event.x + 0.5, event.y + 0.6, 2 + event.frost, { color: '#bfe6ff', speed: [0.2, 1], life: [0.3, 0.7], size: [0.02, 0.05], glow: true });
        else burst(event.x + 0.5, event.y + 0.7, 2, { color: '#6c6070', speed: [0.1, 0.6], life: [0.2, 0.4], size: [0.03, 0.06] });
        break;
      case 'ember':
        burst(event.x + 0.5, event.y + 0.5, 70, { color: '#ff7a2f', speed: [1, 6], life: [0.4, 1.3], size: [0.04, 0.12], glow: true, gravity: 2 });
        burst(event.x + 0.5, event.y + 0.5, 30, { color: '#4a3b38', speed: [0.5, 3], life: [0.5, 1.1], size: [0.08, 0.18] });
        break;
      case 'flare':
        burst(event.x + 0.5, event.y + 0.5, 90, { color: '#ffe08a', speed: [2, 9], life: [0.5, 1.4], size: [0.03, 0.09], glow: true, drag: 1.5 });
        break;
      case 'wisp':
        burst(event.x + 0.5, event.y + 0.5, 24, { color: '#9fe8ff', speed: [0.5, 2.5], life: [0.4, 0.9], size: [0.03, 0.07], glow: true });
        break;
      case 'flask':
        burst(event.x + 0.5, event.y + 0.5, 34, { color: '#ffc861', speed: [1, 4], life: [0.4, 0.9], size: [0.03, 0.08], glow: true, gravity: -1 });
        break;
      case 'drain':
        burst(event.x + 0.5, event.y + 0.5, 46, { color: '#b58cff', speed: [1, 4.5], life: [0.4, 1.1], size: [0.04, 0.1], glow: true });
        break;
      case 'snuff':
        burst(p.x + 0.5, p.y + 0.4, 40, { color: '#8a8290', speed: [0.2, 1.4], life: [0.8, 1.6], size: [0.06, 0.16], gravity: -0.8, drag: 1 });
        break;
      case 'exit':
        burst(p.x + 0.5, p.y + 0.5, 140, { color: '#5ff2d0', speed: [2, 10], life: [0.6, 1.8], size: [0.04, 0.12], glow: true, drag: 1.2 });
        burst(p.x + 0.5, p.y + 0.5, 60, { color: '#ffd166', speed: [1, 6], life: [0.6, 1.5], size: [0.04, 0.1], glow: true, drag: 1.2 });
        break;
      default:
        break;
    }
  }

  /** The lantern sheds a few embers each frame, blown by the draft. */
  function lanternEmbers(x, y, lean, dt) {
    if (random.next() < dt * 22) add(x, y, { color: '#ffb347', angle: -Math.PI / 2 + lean * 0.8 + random.range(-0.5, 0.5), speed: [0.4, 1.3], life: [0.4, 0.9], size: [0.02, 0.05], glow: true, drag: 0.6, gravity: -0.4 });
  }

  function update(dt) {
    for (const q of list) {
      q.life += dt;
      q.vy += q.gravity * dt;
      const k = Math.exp(-q.drag * dt);
      q.vx *= k;
      q.vy *= k;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
    }
    for (let i = list.length - 1; i >= 0; i -= 1) if (list[i].life >= list[i].max) list.splice(i, 1);
  }

  /** Draw every particle; `tx`, `ty` map tile units to pixels, `scale` is pixels per tile. */
  function draw(ctx, tx, ty, scale) {
    ctx.save();
    for (const q of list) {
      const fade = 1 - q.life / q.max;
      ctx.globalAlpha = Math.max(0, fade);
      ctx.globalCompositeOperation = q.glow ? 'lighter' : 'source-over';
      ctx.fillStyle = q.color;
      const s = Math.max(1.2, q.size * scale * (0.6 + fade * 0.4));
      ctx.fillRect(tx(q.x) - s / 2, ty(q.y) - s / 2, s, s);
    }
    ctx.restore();
  }

  return { add, burst, fromEvent, lanternEmbers, update, draw, clear: () => (list.length = 0) };
}
