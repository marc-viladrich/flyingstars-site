// Verkleinerte Fassungen der Bilder unter public/assets/ (/assets/<sha256>.webp: Editor-Uploads und die scharfen Drive-Bilder).
// Astro rechnet nur Bilder aus src/assets/ selbst um; diese hier lagen bis 16.12.2026 in voller Größe (2400 px) auch in
// 650 px breiten Karten (Marc: „viel zu groß dafür, wie klein sie dargestellt werden“). Jetzt entstehen beim Build feste
// Stufen unter /assets/r/<sha256>-<breite>.webp (src/pages/assets/r/[name].ts), zwischengespeichert in .astro/cache.
// Die Stufen sind fest, damit der statische Endpoint sie aufzählen kann; media.ts rundet jede gewünschte Breite auf.
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const LADDER = [320, 480, 720, 960, 1440, 1920];
// WebP-Qualität der Stufen. Die Quellen sind schärfer als früher (Drive, Lanczos), daher trägt eine stärkere Kompression
// (Marc, 16.12.2026: „können ein ganzes Stück stärker komprimiert sein“). Geprüft am Kontaktbogen gegen q82.
export const QUALITY = 68;
const ASSET = /^\/assets\/([a-f0-9]{64})\.(webp|jpg|png)$/;

/** @param {string} src */
export const isAsset = (src) => ASSET.test(src);

const publicDir = () => path.join(process.cwd(), 'public');
const cacheDir = () => path.join(process.cwd(), process.env.FLYINGSTARS_IMAGE_CACHE_DIR ?? '.astro/cache', 'asset-renditions');

/**
 * Kleinste Stufe, die mindestens `target` Pixel breit ist; undefined, wenn das Original selbst nicht breiter ist
 * (dann wird das Original ausgeliefert, nie hochgerechnet).
 * @param {number} sourceWidth @param {number} target
 */
export function stepFor(sourceWidth, target) {
  const step = LADDER.find((w) => w >= target) ?? LADDER.at(-1);
  return step < sourceWidth ? step : undefined;
}

/** @param {string} src @param {number} width */
export function renditionSrc(src, width) {
  const match = ASSET.exec(src);
  if (!match) throw new Error(`Kein /assets/-Bild: ${src}`);
  return `/assets/r/${match[1]}-${width}.webp`;
}

/** Alle Stufen aller Bilder in public/assets/ (für getStaticPaths). */
export async function allRenditions() {
  const dir = path.join(publicDir(), 'assets');
  const files = readdirSync(dir).filter((name) => ASSET.test(`/assets/${name}`));
  const out = [];
  for (const name of files) {
    const { width = 0 } = await sharp(path.join(dir, name)).metadata();
    for (const step of LADDER) if (step < width) out.push({ name: `${name.slice(0, 64)}-${step}.webp`, file: name, width: step });
  }
  return out;
}

/** @param {string} file Dateiname in public/assets/ @param {number} width */
export async function renderRendition(file, width) {
  const source = readFileSync(path.join(publicDir(), 'assets', file));
  const key = createHash('sha256').update(source).update(`${width}:${QUALITY}`).digest('hex');
  const cached = path.join(cacheDir(), `${key}.webp`);
  if (existsSync(cached)) return readFileSync(cached);
  const buffer = await sharp(source).resize({ width, withoutEnlargement: true, kernel: 'lanczos3' }).webp({ quality: QUALITY, effort: 5 }).toBuffer();
  mkdirSync(cacheDir(), { recursive: true });
  writeFileSync(cached, buffer);
  return buffer;
}
