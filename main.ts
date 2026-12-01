// EMBERFALL — Survive the Wildwood: the hand-in program (Node 22, standard
// library only). The game itself is the game/ folder beside this file — plain
// static files a desktop browser loads offline — and screenshots/ holds its
// four pictures. This program copies both into the output directory and
// writes dossier.json there with the vendored make.fun library, so the
// dossier the judge reads is built from exactly what is handed in.
//
// Run it the way the grader does, or locally against a scratch folder:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps, as the kit states them: the dossier text is shaped by
// text_max_bytes alone; the rest only refuse what the scorer would refuse
// (more than 4 screenshots, one over 256 KiB, a game tree past its bounds).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`main.ts: handed in game/ and screenshots/; dossier.json is ${dossier.length} bytes`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; name every cap the output is
  // over, so a local run says what to fix instead of only that it refused.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const hint of refusalHints(out)) console.error(`  ${hint}`);
  process.exitCode = 1;
}

/**
 * The caps this entry could plausibly break, checked by hand: screenshot
 * count and size, game file count, and game/index.html's presence and size.
 * Empty when the output is inside them all (the refusal lies elsewhere).
 */
function refusalHints(dir: string): string[] {
  const hints: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  if (existsSync(shotsDir)) {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.'));
    if (shots.length > (caps.screenshots?.max ?? 4)) hints.push(`screenshots/ holds ${shots.length} files (max ${caps.screenshots?.max})`);
    for (const name of shots) {
      const bytes = lstatSync(join(shotsDir, name)).size;
      if (bytes > (caps.screenshots?.max_bytes ?? 262144)) hints.push(`screenshots/${name} is ${bytes} bytes (max ${caps.screenshots?.max_bytes})`);
    }
  }
  const gameDir = join(dir, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    hints.push('game/index.html is missing (the page a browser opens)');
  } else {
    const bytes = lstatSync(join(gameDir, 'index.html')).size;
    if (bytes > 1024 * 1024) hints.push(`game/index.html is ${bytes} bytes (max ${1024 * 1024})`);
    let entries = 0;
    const walk = (d: string): void => {
      for (const entry of readdirSync(d, { withFileTypes: true })) {
        entries += 1;
        if (entry.isDirectory()) walk(join(d, entry.name));
      }
    };
    walk(gameDir);
    if (entries > (caps.game_max_files ?? 993)) hints.push(`game/ holds ${entries} entries (max ${caps.game_max_files})`);
  }
  return hints;
}
