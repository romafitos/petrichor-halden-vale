// PETRICHOR — Firebomber of Halden Vale. The hand-in program (Node 22, stdlib only).
//
// It takes this repository's playable game (game/) and its four screenshots
// (screenshots/) and lays them out in the output directory the grader reads,
// then asks the kit's vendored library to write the dossier the judge reads.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// In the grader MAKEFUN_OUTPUT_DIR is /output. Run it twice: both runs must
// write byte-identical files. The run is fast (well under the 10 s limit)
// and uses only the standard library, so it needs no install step.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// The gate's own caps, as the kit states them: the dossier text is capped at
// 160 KiB; at most 4 screenshots of 256 KiB each; game/ holds at most 993
// files and directories and 48 MiB in all, every path at most 1000 bytes.
// Refuse here, first, any entry the gate would refuse.
writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
