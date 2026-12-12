// The three lantern tools that change the route: Ember burns through a thin wall (and counts the
// steps the shortcut saves), Flare bursts overhead and maps a wide disc, Wisp flies the true path
// toward the exit for a stretch and leaves it traced on the floor and the map.
import { FLOOR, TOOLS } from './config.js';
import { isBurnable, refreshFrost } from './maze-gen.js';
import { DIRS, distanceField, routeDown } from './pathfind.js';
import { revealDisc } from './visibility.js';

/** Try the named tool; returns true when it was used (and spent), false with a toast when it fizzled. */
export function useTool(run, name) {
  if (run.phase !== 'play' || run.tools[name] <= 0) {
    if (run.phase === 'play') say(run, `No ${TOOLS[name].label.toLowerCase()} left`, 'dim');
    return false;
  }
  const used = name === 'ember' ? burnWall(run) : name === 'flare' ? lightFlare(run) : releaseWisp(run);
  if (used) {
    run.tools[name] -= 1;
    run.used[name] += 1;
  }
  return used;
}

/** Burn the wall the lantern faces, or the first burnable one beside it. */
function burnWall(run) {
  const { level, player } = run;
  const order = [player.facing, ...DIRS.filter((d) => d !== player.facing)];
  const d = order.find((dir) => isBurnable(level, player.x + dir.dx, player.y + dir.dy, dir.dx, dir.dy));
  if (!d) {
    say(run, 'No cracked wall here: look for glowing seams', 'dim');
    run.events.push({ type: 'fizzle' });
    return false;
  }
  return burnAt(run, player.x + d.dx, player.y + d.dy, d);
}

/** Burn the wall tile (x, y), reached facing `d`: the floor opens, the exit field and frost are redone. */
export function burnAt(run, x, y, d) {
  const { level, player } = run;
  if (!isBurnable(level, x, y, d.dx, d.dy)) return false;
  const before = run.fromExit[player.y * level.w + player.x];
  level.tiles[y * level.w + x] = FLOOR;
  level.version += 1;
  run.fromExit = distanceField(level, level.exit.x, level.exit.y);
  refreshFrost(level);
  const after = run.fromExit[player.y * level.w + player.x];
  const saved = Math.max(0, before - after);
  run.saved += saved;
  player.facing = d;
  run.burns.push({ x, y, t: 0 });
  run.seen[y * level.w + x] = 1;
  run.events.push({ type: 'ember', x, y, saved });
  say(run, saved > 0 ? `Ember: shortcut, ${saved} steps saved` : 'Ember: wall burned, no shortcut', saved > 0 ? 'ember' : 'dim');
  run.relight = true;
  return true;
}

function lightFlare(run) {
  const { level, player } = run;
  const fresh = revealDisc(level, player.x, player.y, TOOLS.flare.radius, run.seen);
  run.flare = { x: player.x, y: player.y, t: 0 };
  let scattered = 0;
  for (const g of run.gloams) {
    if (g.rest <= 0 && Math.hypot(g.x - player.x, g.y - player.y) <= TOOLS.flare.radius) {
      g.rest = 3;
      scattered += 1;
    }
  }
  run.events.push({ type: 'flare', x: player.x, y: player.y });
  say(run, `Flare: ${fresh} tiles mapped${scattered ? `, ${scattered} gloam${scattered > 1 ? 's' : ''} scattered` : ''}`, 'gold');
  return true;
}

function releaseWisp(run) {
  const { level, player } = run;
  const route = routeDown(level, run.fromExit, player.x, player.y, TOOLS.wisp.length);
  if (route.length === 0) return false;
  run.wisps.push({ route, t: 0, from: { x: player.x, y: player.y } });
  for (const p of route) {
    const i = p.y * level.w + p.x;
    run.traced[i] = 1;
    run.seen[i] = 1;
  }
  run.events.push({ type: 'wisp', x: player.x, y: player.y });
  say(run, `Wisp: ${route.length} steps of the true path traced`, 'wisp');
  return true;
}

/** Ages the tools' effects: the flare burns down, wisps fly their route, burnt walls smoulder. */
export function updateToolEffects(run, dt) {
  if (run.flare) {
    run.flare.t += dt;
    if (run.flare.t > TOOLS.flare.seconds) run.flare = null;
  }
  for (const wisp of run.wisps) wisp.t += dt;
  run.wisps = run.wisps.filter((wisp) => wisp.t * TOOLS.wisp.speed < wisp.route.length + 6);
  for (const burn of run.burns) burn.t += dt;
}

/** A short line on the maze view saying what just happened, coloured by its kind. */
export function say(run, text, tone = 'text') {
  run.toast = { text, tone, t: 0 };
}
