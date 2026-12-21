import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

// Derselbe Quellstand kann auf Mac und Linux unterschiedliche Bilddateien erzeugen.
const encoder = JSON.stringify([process.platform, process.arch, sharp.versions]);

/**
 * Gemeinsamer Cache für die statischen Bildrouten. Bei Änderungen am Verfahren,
 * die nicht in den Optionen stehen, die Versionsnummer der jeweiligen Variante erhöhen.
 * @param {Buffer} source
 * @param {'webp'|'avif'|'jpg'} format
 * @param {object} options
 * @param {() => Promise<Buffer>} encode
 */
export async function cachedImage(source, format, options, encode) {
  const dir = path.resolve(process.env.FLYINGSTARS_IMAGE_CACHE_DIR || '.astro/cache', 'asset-renditions');
  const key = createHash('sha256').update(encoder).update(JSON.stringify(options)).update(source).digest('hex');
  const file = path.join(dir, `${key}.${format}`);
  try {
    const bytes = readFileSync(file);
    if (bytes.length) return bytes;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const bytes = await encode();
  // Erst vollständig geschriebene Bilder für parallele Builds sichtbar machen.
  mkdirSync(dir, { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temp, bytes, { flag: 'wx' });
    renameSync(temp, file);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
  return bytes;
}
