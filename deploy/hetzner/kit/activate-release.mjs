// Produktionsrelease auf dem Hetzner-Host aktivieren (tick.sh, nach dem Build in der sauberen Arbeitskopie):
//   node activate-release.mjs <dist> <ziel-symlink> <commit>
// Kopiert <dist> vollständig neben das Ziel (<ziel>.release-<commit>-<uuid>), prüft index.html und .htaccess und ersetzt
// den Symlink dann mit einem einzigen rename (atomar; Apache sieht immer einen vollständigen Stand). Der vorige Stand
// bleibt als <ziel>.previous erreichbar. Dasselbe Namensschema wie die Aktivierung des Editor-Pakets (public-webroot.mjs),
// damit tick.sh, Editor und Rückfall per Hand dieselben Releases erkennen. Ohne Abhängigkeiten: läuft vor npm ci.
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

const [dist, targetArg, head] = process.argv.slice(2);
if (!dist || !targetArg || !/^[0-9a-f]{40}$/.test(head ?? '')) {
  console.error('Aufruf: node activate-release.mjs <dist> <ziel-symlink> <commit (40 Hex)>');
  process.exit(2);
}
const target = path.resolve(targetArg);
const release = `${target}.release-${head}-${randomUUID()}`;
const next = `${target}.next-${randomUUID()}`, previous = `${target}.previous`;
const lstat = file => fs.lstat(file).catch(error => { if (error.code === 'ENOENT') return null; throw error; });

await fs.mkdir(path.dirname(target), {recursive: true});
await fs.cp(path.resolve(dist), release, {recursive: true, errorOnExist: true, verbatimSymlinks: true});
let moved = null;
try {
  for (const file of ['index.html', '.htaccess']) await fs.access(path.join(release, file));
  await fs.symlink(release, next, 'dir');
  const old = await lstat(target);
  let oldRelease = null;
  if (old?.isSymbolicLink()) oldRelease = await fs.readlink(target);
  else if (old?.isDirectory()) { moved = `${target}.initial-${randomUUID()}`; await fs.rename(target, moved); oldRelease = moved; }
  else if (old) throw Error(`${target} ist weder Symlink noch Ordner.`);
  if (oldRelease) {
    const oldPrevious = await lstat(previous);
    if (oldPrevious?.isDirectory()) await fs.rename(previous, `${previous}.retained-${randomUUID()}`);
    const link = `${previous}-${randomUUID()}`;
    try { await fs.symlink(oldRelease, link); await fs.rename(link, previous); } finally { await fs.rm(link, {force: true}); }
  }
  await fs.rename(next, target);
  console.log(`aktiv: ${path.basename(release)}${oldRelease ? ` (vorher ${path.basename(oldRelease)})` : ''}`);
} catch (error) {
  if (moved) await fs.rename(moved, target).catch(() => {});
  await fs.rm(release, {recursive: true, force: true});
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await fs.rm(next, {force: true});
}
