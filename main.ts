// Lanternwick: the make.fun "best maze game" entry program (Node 22, standard library only).
//
// The game: a lamplighter descends six seeded maze floors against one run clock. The lantern's oil is
// both its light radius and its step budget, so a wrong turn costs light; frost marks a dead end
// before you reach its wall, flasks refill, gloams drink, and three tools change the route (Ember
// burns a cracked wall and counts the steps saved, Flare maps a disc, Wisp traces the true path).
// A parchment map fills as you go; the run is timed and every step counted against par.
//
// This program hands the entry in: it copies game/ (static files, no build, no network) and
// screenshots/ to the output directory and writes dossier.json with the kit's buildDossier.
// Output goes to /output in the grader, or to $MAKEFUN_OUTPUT_DIR when that is set:
//   MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The gate's caps, so a refusal shows up here first rather than at the grader. */
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntry(): void {
  mkdirSync(out, { recursive: true });
  cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(root, 'screenshots'))) cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

/** One line per screenshot that the gate would refuse: too many, too big, or not a PNG or JPEG. */
function screenshotProblems(): string[] {
  const dir = join(out, 'screenshots');
  const names = readdirSync(dir).filter((n) => !n.startsWith('.')).sort();
  const problems: string[] = [];
  if (names.length < 3 || names.length > caps.screenshots!.max!) problems.push(`screenshots/ holds ${names.length} images (3 to 4 wanted)`);
  for (const name of names) {
    const bytes = statSync(join(dir, name)).size;
    if (bytes > caps.screenshots!.max_bytes!) problems.push(`screenshots/${name} is ${bytes} bytes (max ${caps.screenshots!.max_bytes})`);
    if (!/\.(png|jpe?g)$/i.test(name)) problems.push(`screenshots/${name} is not a .png or .jpg`);
  }
  return problems;
}

/** The game's own source files under game/src, the subsystems the judge's outline lists. */
function subsystems(): string[] {
  return readdirSync(join(root, 'game', 'src'))
    .filter((n) => n.endsWith('.js'))
    .map((n) => n.replace(/\.js$/, ''))
    .sort();
}

/** One line for whoever runs this: what went in, and how much of the judge's text cap the sources use. */
function summarise(dossier: Uint8Array): string {
  const parsed = JSON.parse(Buffer.from(dossier).toString('utf8')) as { text?: string; images?: unknown[] };
  const textBytes = Buffer.byteLength(parsed.text ?? '');
  return [
    `Lanternwick dossier: ${(dossier.byteLength / 1024).toFixed(0)} KiB`,
    `${parsed.images?.length ?? 0} screenshots`,
    `source text ${(textBytes / 1024).toFixed(0)} of ${caps.text_max_bytes! / 1024} KiB`,
    `modules: ${subsystems().join(', ')}`,
  ].join(' · ');
}

if (!existsSync(join(root, 'game', 'index.html'))) {
  console.error('main.ts: game/index.html is missing: the game is the static folder game/ with its page at the root');
  process.exit(1);
}
copyEntry();
try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(summarise(dossier));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(['main.ts: no dossier.json written:', ...screenshotProblems().map((p) => `  ${p}`), `  ${err.message}`].join('\n'));
  process.exitCode = 1;
}
