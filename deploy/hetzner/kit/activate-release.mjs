// Produktionsrelease auf dem Hetzner-Host aktivieren (tick.sh, nach dem Build in der sauberen Arbeitskopie):
//   node activate-release.mjs <dist> <ziel-symlink> <commit>
// Kopiert <dist> neben das Ziel (<ziel>.release-<commit>-<uuid>) und verlinkt bytegleiche Dateien als Hardlink gegen
// den aktiven Stand (spart ~95 % Speicher je Deploy), prüft index.html und .htaccess und ersetzt den Symlink dann mit
// einem einzigen rename (atomar; Apache sieht immer einen vollständigen Stand). Der vorige Stand bleibt als
// <ziel>.previous erreichbar. Nach erfolgreicher Aktivierung räumt das Skript ältere Releases rollierend auf
// (Standard: 7 Tage behalten, Sicherheits-Obergrenze 30; current, current.previous und active.json bleiben immer geschützt).
// Dasselbe Namensschema wie die Aktivierung des Editor-Pakets (public-webroot.mjs). Ohne Abhängigkeiten: läuft vor npm ci.
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {precompress} from './precompress.mjs';

const [dist, targetArg, head] = process.argv.slice(2);
if (!dist || !targetArg || !/^[0-9a-f]{40}$/.test(head ?? '')) {
  console.error('Aufruf: node activate-release.mjs <dist> <ziel-symlink> <commit (40 Hex)>');
  process.exit(2);
}
const target = path.resolve(targetArg);
const release = `${target}.release-${head}-${randomUUID()}`;
const next = `${target}.next-${randomUUID()}`, previous = `${target}.previous`;
const lstat = file => fs.lstat(file).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
const parseNum = (value, fallback) => { const n = Number(value); return Number.isFinite(n) && n >= 0 ? n : fallback; };
const retentionDays = parseNum(process.env.FLYINGSTARS_RELEASE_RETENTION_DAYS, 7);
const maxKeep = Math.floor(parseNum(process.env.FLYINGSTARS_RELEASE_MAX_KEEP, 30));

async function sameFileContent(a, b) {
  const [fa, fb] = await Promise.all([fs.open(a, 'r'), fs.open(b, 'r')]);
  try {
    const bufA = Buffer.allocUnsafe(65536), bufB = Buffer.allocUnsafe(65536);
    for (;;) {
      const [ra, rb] = await Promise.all([fa.read(bufA, 0, bufA.length, null), fb.read(bufB, 0, bufB.length, null)]);
      if (ra.bytesRead !== rb.bytesRead) return false;
      if (ra.bytesRead === 0) return true;
      if (bufA.subarray(0, ra.bytesRead).compare(bufB.subarray(0, rb.bytesRead)) !== 0) return false;
    }
  } finally {
    await Promise.all([fa.close(), fb.close()]);
  }
}

async function copyRelease(srcDir, dstDir, prevDir) {
  let linked = 0, copied = 0;
  async function walk(src, dst, prev) {
    await fs.mkdir(dst, {recursive: true});
    const entries = await fs.readdir(src, {withFileTypes: true});
    for (const entry of entries) {
      const srcPath = path.join(src, entry.name);
      const dstPath = path.join(dst, entry.name);
      const prevPath = prev ? path.join(prev, entry.name) : null;
      if (entry.isDirectory()) {
        const prevSub = prevPath && (await lstat(prevPath))?.isDirectory() ? prevPath : null;
        await walk(srcPath, dstPath, prevSub);
      } else if (entry.isSymbolicLink()) {
        await fs.symlink(await fs.readlink(srcPath), dstPath);
        copied++;
      } else if (entry.isFile()) {
        let didLink = false;
        if (prevPath) {
          const [srcStat, prevStat] = await Promise.all([fs.lstat(srcPath), lstat(prevPath)]);
          if (prevStat?.isFile() && srcStat.size === prevStat.size && ((srcStat.mode & 0o111) === (prevStat.mode & 0o111))) {
            if (await sameFileContent(srcPath, prevPath)) {
              try {
                await fs.link(prevPath, dstPath);
                didLink = true;
                linked++;
              } catch {}
            }
          }
        }
        if (!didLink) {
          await fs.copyFile(srcPath, dstPath);
          copied++;
        }
      }
    }
  }
  await walk(srcDir, dstDir, prevDir);
  return {linked, copied};
}

async function protectedHashes(dir) {
  const hashes = new Set();
  try {
    const active = JSON.parse(await fs.readFile(path.join(dir, 'active.json'), 'utf8'));
    for (const key of ['head', 'previous']) {
      if (typeof active?.[key] === 'string' && /^[0-9a-f]{40}$/.test(active[key])) hashes.add(active[key]);
    }
  } catch {}
  return hashes;
}

await fs.mkdir(path.dirname(target), {recursive: true});
const existingTarget = await lstat(target);
let prevDirForLinks = null;
if (existingTarget?.isSymbolicLink()) {
  const linkTarget = await fs.readlink(target);
  const resolved = path.resolve(path.dirname(target), linkTarget);
  if ((await lstat(resolved))?.isDirectory()) prevDirForLinks = resolved;
} else if (existingTarget?.isDirectory()) {
  prevDirForLinks = target;
}

const {linked, copied} = await copyRelease(path.resolve(dist), release, prevDirForLinks);
let moved = null;
try {
  for (const file of ['index.html', '.htaccess']) await fs.access(path.join(release, file));
  // Nur schneller, nie nötig: scheitert es, komprimiert Apache wie bisher selbst.
  const packed = await precompress(release, prevDirForLinks).catch(error => { console.error(`Vorkomprimierung unvollständig: ${error.message}`); return null; });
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
  // Rollierende Aufbewahrung (Standard 7 Tage, Obergrenze maxKeep): current, current.previous und active.json bleiben immer.
  try {
    const dir = path.dirname(target), prefix = `${path.basename(target)}.release-`;
    const keep = new Set([path.basename(release), ...(oldRelease ? [path.basename(oldRelease)] : [])]);
    const activeHashes = await protectedHashes(dir);
    const isProtected = name => {
      if (keep.has(name)) return true;
      for (const h of activeHashes) { if (name.startsWith(`${prefix}${h}-`)) return true; }
      return false;
    };
    const others = (await fs.readdir(dir, {withFileTypes: true}))
      .filter(entry => entry.isDirectory() && entry.name.startsWith(prefix) && !isProtected(entry.name))
      .map(entry => path.join(dir, entry.name));
    const dated = await Promise.all(others.map(async p => ({p, mtime: (await fs.stat(p).catch(() => ({mtimeMs: 0}))).mtimeMs})));
    dated.sort((a, b) => b.mtime - a.mtime);
    const cutoff = Date.now() - retentionDays * 86_400_000;
    for (let i = 0; i < dated.length; i++) {
      const entry = dated[i];
      if (i >= maxKeep || entry.mtime < cutoff) {
        await fs.rm(entry.p, {recursive: true, force: true}).catch(() => {});
      }
    }
  } catch {}
  console.log(`aktiv: ${path.basename(release)}${oldRelease ? ` (vorher ${path.basename(oldRelease)})` : ''} · ${linked} Hardlinks, ${copied} Kopien${packed ? `, ${packed.compressed} Brotli-Fassungen neu, ${packed.reused} übernommen` : ''}`);
} catch (error) {
  if (moved) await fs.rename(moved, target).catch(() => {});
  await fs.rm(release, {recursive: true, force: true});
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await fs.rm(next, {force: true});
}
