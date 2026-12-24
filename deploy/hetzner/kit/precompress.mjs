// Vorab komprimierte Textdateien für einen Release (activate-release.mjs): neben jede größere HTML-, CSS-, JS-, SVG-, JSON-,
// XML- und TXT-Datei kommt eine .br-Fassung mit Brotli-Stufe 11. Apache komprimiert sonst je Antwort mit einer schnelleren
// Stufe; Stufe 11 ist 7–16 % kleiner und kostet den Host beim Ausliefern nichts. public/.htaccess liefert die Fassung aus,
// wenn sie da ist, sonst komprimiert Apache wie bisher. Ohne Abhängigkeiten, wie activate-release.mjs.
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {promisify} from 'node:util';
import {brotliCompress, constants} from 'node:zlib';

const compress = promisify(brotliCompress);
const TYPES = /\.(?:html|css|js|svg|json|xml|txt)$/;
const MIN_BYTES = 1024;
const WORKERS = 2; // der Host liefert nebenbei die Site aus
const stat = file => fs.lstat(file).catch(() => null);

/** @returns {Promise<{compressed: number, reused: number}>} Unveränderte Dateien (Hardlink auf prev) übernehmen die alte Fassung. */
export async function precompress(release, prev = null) {
  const files = (await fs.readdir(release, {recursive: true, withFileTypes: true}))
    // Fehlerseiten laufen in Apache über ErrorDocument; dort bliebe der Status beim Umschreiben nicht sicher erhalten.
    .filter(entry => entry.isFile() && TYPES.test(entry.name) && entry.name !== '404.html')
    .map(entry => path.relative(release, path.join(entry.parentPath, entry.name)));
  let compressed = 0, reused = 0;
  async function one(rel) {
    const file = path.join(release, rel), info = await stat(file);
    if (info.size < MIN_BYTES || await stat(`${file}.br`)) return;
    if (prev) {
      const [before, beforeBr] = await Promise.all([stat(path.join(prev, rel)), stat(path.join(prev, `${rel}.br`))]);
      if (beforeBr?.isFile() && before?.ino === info.ino && before.dev === info.dev) {
        try { await fs.link(path.join(prev, `${rel}.br`), `${file}.br`); reused++; return; } catch {}
      }
    }
    const source = await fs.readFile(file);
    const packed = await compress(source, {params: {
      [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT, [constants.BROTLI_PARAM_SIZE_HINT]: source.length,
    }});
    await fs.writeFile(`${file}.br.tmp`, packed);
    await fs.utimes(`${file}.br.tmp`, info.atime, info.mtime);
    await fs.rename(`${file}.br.tmp`, `${file}.br`); // nie eine halbe Datei unter dem ausgelieferten Namen
    compressed++;
  }
  await Promise.all(Array.from({length: WORKERS}, async () => { while (files.length) await one(files.pop()); }));
  return {compressed, reused};
}
