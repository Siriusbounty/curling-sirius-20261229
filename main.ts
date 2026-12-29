// Hammer & Harbor — hand-in program for the make.fun curling bounty.
// Copies game/ and screenshots/ from this repository to the output
// directory (/output in the grader, $MAKEFUN_OUTPUT_DIR elsewhere) and
// writes dossier.json with the kit's buildDossier, byte for byte what the
// scorer rebuilds. Node 22 standard library only; runs twice identically.

import { cpSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

for (const part of ['game', 'screenshots']) {
  const src = join(repoRoot, part);
  if (!existsSync(src)) {
    throw new Error(`missing ${part}/ in repository`);
  }
  mkdirSync(join(outDir, part), { recursive: true });
  cpSync(src, join(outDir, part), { recursive: true });
}

// Caps exactly as the bounty's scorer passes them: only text_max_bytes
// shapes the dossier bytes; the rest refuse input the gate would refuse.
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`hammer-and-harbor: wrote game/, screenshots/ and dossier.json (${dossier.length} bytes) to ${outDir}`);
