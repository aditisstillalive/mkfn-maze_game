// What the lantern can see: a line-of-sight test from the lantern to every tile within its radius,
// a light level per visible tile that falls off toward the edge, and the seen map that fills in as
// you go (and that the ledger's parchment map draws).
import { FLOOR } from './config.js';

/** Light, 0..1, on every tile the lantern reaches from (px, py); 0 where it is dark or hidden. */
export function castLight(level, px, py, radius, light) {
  light.fill(0);
  const { w, h, tiles } = level;
  const r = Math.ceil(radius);
  for (let y = Math.max(0, py - r); y <= Math.min(h - 1, py + r); y += 1) {
    for (let x = Math.max(0, px - r); x <= Math.min(w - 1, px + r); x += 1) {
      const dx = x - px;
      const dy = y - py;
      const d = Math.hypot(dx, dy);
      if (d > radius || !lineOfSight(tiles, w, px, py, x, y)) continue;
      const f = 1 - d / radius;
      light[y * w + x] = Math.max(0.08, f * (2 - f));
    }
  }
  return light;
}

/** True when nothing but floor lies strictly between the two tile centres. */
export function lineOfSight(tiles, w, x0, y0, x1, y1) {
  const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 3);
  for (let s = 1; s < steps; s += 1) {
    const t = s / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    if ((x !== x1 || y !== y1) && tiles[y * w + x] !== FLOOR) return false;
  }
  return true;
}

/** Copy every lit tile into the seen map; returns how many tiles were seen for the first time. */
export function rememberLit(light, seen) {
  let fresh = 0;
  for (let i = 0; i < light.length; i += 1) {
    if (light[i] > 0 && !seen[i]) {
      seen[i] = 1;
      fresh += 1;
    }
  }
  return fresh;
}

/** A flare bursts overhead: every tile within `radius` of (cx, cy) is seen, walls or not. */
export function revealDisc(level, cx, cy, radius, seen) {
  let fresh = 0;
  for (let y = Math.max(0, cy - radius); y <= Math.min(level.h - 1, cy + radius); y += 1) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(level.w - 1, cx + radius); x += 1) {
      const i = y * level.w + x;
      if (Math.hypot(x - cx, y - cy) <= radius && !seen[i]) {
        seen[i] = 1;
        fresh += 1;
      }
    }
  }
  return fresh;
}

/** Share of the floor's walkable tiles that are on the map, 0..1. */
export function mappedShare(level, seen) {
  let floor = 0;
  let known = 0;
  for (let i = 0; i < seen.length; i += 1) {
    if (level.tiles[i] !== FLOOR) continue;
    floor += 1;
    if (seen[i]) known += 1;
  }
  return floor === 0 ? 0 : known / floor;
}
