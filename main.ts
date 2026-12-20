// Night Canyon Rescue — hand-in program (Node 22, standard library only).
//
// The game is the static site in game/ (canvas 2D, ES modules, no
// network requests, no build step). This program copies game/ and
// screenshots/ beside it into /output — or MAKEFUN_OUTPUT_DIR outside
// the grader — and writes dossier.json with the kit's vendored
// buildDossier, byte for byte as the scorer rebuilds it.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: text budget shapes the dossier bytes; the rest
// refuse an entry the gate would refuse (screenshot count/size, game
// tree size), so a local run fails loudly instead of at submission.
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
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`Night Canyon Rescue handed in: game/, screenshots/ and dossier.json written to ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: dossier refused (${err.limit ?? 'dossier'}): ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
