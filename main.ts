// GLOWTIDE — the entry program (Node 22, standard library only).
// It hands the game in: copies game/ and screenshots/ from beside this
// file to /output and writes /output/dossier.json, the summary the judge
// reads, with the vendored make.fun library.
//
// Serve the game locally with `node serve.ts`, then open
// http://localhost:8080. Outside the grader's container,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program is deliberately boring: copy, count, write. The game is
// where the work is. It runs in well under a second; the grader's wall
// is 10 seconds, and this stays under 5% of it.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  GAME_PATH_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier text;
// the others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or
// 48 MiB of game files, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one so a local
  // run (above) shows all of them before the grader ever sees the entry.
  console.error(refusalReport(out, caps));
  process.exitCode = 1;
}

/**
 * Every refusal buildDossier would make of the copied tree, one line
 * each: a cap with the path over it and what was measured, or another
 * rule a file breaks. Reads only directory listings and each
 * screenshot's first 8 bytes.
 */
function refusalReport(dir: string, caps: DossierCaps): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  const isDir = (p: string): boolean => {
    try { return lstatSync(p).isDirectory(); } catch { return false; }
  };
  const list = (p: string, shown: string) => {
    try { return readdirSync(p, { withFileTypes: true }); }
    catch { found.push(`dossier: ${shown} cannot be read`); return []; }
  };

  if (!isDir(gameDir)) {
    found.push('dossier: game/ is missing or not a directory');
  } else {
    let entries = 0;
    let bytes = 0;
    const stack: string[] = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of list(rel === '' ? gameDir : join(gameDir, rel), `game/${rel}`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
          found.push(`dossier cap: game/${path} is a path of ${n(Buffer.byteLength(path))} bytes (max ${n(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
        }
        entries++;
        const st = lstatSync(join(gameDir, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) bytes += st.size;
        else found.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
    if (entries > caps.game_max_files) {
      found.push(`dossier cap: game/ has ${n(entries)} files and directories (max ${n(caps.game_max_files)})`);
    }
    if (bytes > caps.game_max_bytes) {
      found.push(`dossier cap: game/ is ${n(bytes)} bytes (max ${n(caps.game_max_bytes)})`);
    }
  }

  if (!isDir(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = list(shotsDir, 'screenshots/');
    const files = shots.filter((e) => {
      try { return lstatSync(join(shotsDir, e.name)).isFile(); } catch { return false; }
    });
    if (files.length > caps.screenshots.max) {
      found.push(`dossier cap: screenshots/ has ${n(files.length)} files (max ${n(caps.screenshots.max)})`);
    }
    for (const f of files) {
      const st = lstatSync(join(shotsDir, f.name));
      if (st.size > caps.screenshots.max_bytes) {
        found.push(`dossier cap: screenshots/${f.name} is ${n(st.size)} bytes (max ${n(caps.screenshots.max_bytes)})`);
      }
      if (!/^[A-Za-z0-9._-]{1,128}$/.test(f.name) || f.name.startsWith('.') || f.name.startsWith('-')) {
        found.push(`dossier: screenshots/${f.name} has a name the gate refuses`);
      }
    }
  }

  return found.length > 0 ? found.join('\n') : 'dossier: no refusals found (buildDossier disagreed — please report this)';
}
