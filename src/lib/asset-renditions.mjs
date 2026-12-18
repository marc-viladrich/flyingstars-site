// Verkleinerte Fassungen statischer Rasterbilder unter public/ (/assets/<sha256>.webp, YouTube-Vorschaubilder im Blog,
// Galerie-Kacheln, Showfolge-Vorschauen). Astro rechnet nur Bilder aus src/assets/ selbst um; diese hier entstehen beim Build
// über die statischen Endpoints /assets/r/<name>.(webp|avif) (src/pages/assets/r/[name].*.ts) und werden in .astro/cache zwischengespeichert.
// Die Stufen sind fest, damit der statische Endpoint sie aufzählen kann; media.ts und die Komponenten runden darauf auf.
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, existsSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const LADDER = [320, 480, 720, 960, 1440, 1920];
// WebP-Qualität der Stufen. Die Quellen sind schärfer als früher (Drive, Lanczos), daher trägt eine stärkere Kompression
// (Marc, 16.12.2026: „können ein ganzes Stück stärker komprimiert sein“). Geprüft am Kontaktbogen gegen q82.
export const QUALITY = 68;
export const AVIF_QUALITY = 58;
export const YOUTUBE_POSTER_MAX_WIDTH = 960;
export const YOUTUBE_POSTER_SIZES = '(max-width: 46rem) 92vw, 42rem';
export const GALLERY_SMALL_WIDTH = 400;
export const SHOWFOLGE_SMALL_WIDTH = 144;

const ASSET = /^\/assets\/([a-f0-9]{64})\.(webp|jpg|png)$/;
const YOUTUBE_POSTER = /^\/media\/blog\/youtube\/([a-zA-Z0-9_-]{11})\.webp$/;
const SHOWFOLGE = /^\/media\/projekte\/([a-z0-9-]+)\/showfolge\/([a-z0-9-]+)\.webp$/;

/** @param {string} src */
export const isAsset = (src) => ASSET.test(src);

/** @param {string} src */
export const isYoutubePoster = (src) => YOUTUBE_POSTER.test(src);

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
  const asset = ASSET.exec(src);
  if (asset) return `/assets/r/${asset[1]}-${width}.webp`;
  const yt = YOUTUBE_POSTER.exec(src);
  if (yt) return `/assets/r/yt-${yt[1]}-${width}.webp`;
  throw new Error(`Kein unterstütztes Rendition-Bild: ${src}`);
}

/**
 * Responsive Stufen für ein YouTube-Vorschaubild im Blog (Spaltenbreite 42rem = 672 px, auf dem Handy 92vw).
 * @param {string} src @param {number} width @param {number} height
 */
export function youtubePosterRendition(src, width, height) {
  if (!isYoutubePoster(src)) throw new Error(`Kein YouTube-Vorschaubild: ${src}`);
  const steps = LADDER.filter((w) => w < width && w <= YOUTUBE_POSTER_MAX_WIDTH);
  const entries = steps.map((w) => `${renditionSrc(src, w)} ${w}w`);
  if (width <= YOUTUBE_POSTER_MAX_WIDTH) entries.push(`${src} ${width}w`);
  const fallbackStep = stepFor(width, 720);
  const fallbackSrc = fallbackStep && fallbackStep <= YOUTUBE_POSTER_MAX_WIDTH ? renditionSrc(src, fallbackStep) : src;
  /** @type {Record<string, string>} */
  const attributes = entries.length > 1 ? { srcset: entries.join(', '), sizes: YOUTUBE_POSTER_SIZES } : {};
  return { src: fallbackSrc, width, height, attributes };
}

/** @param {string} set @param {string} slug @param {'avif' | 'webp'} format */
export function gallerySmallSrc(set, slug, format) {
  return `/assets/r/gal-${set}-${slug}-${GALLERY_SMALL_WIDTH}.${format}`;
}

/**
 * 1×-Stufe für Showfolge-Vorschaukarten (240 px Original für Retina/Mobil, 144 px für 1× Desktop bei ~122 CSS-px).
 * @param {string} src
 */
export function showfolgeRendition(src) {
  const m = SHOWFOLGE.exec(src);
  if (!m) return {};
  const small = `/assets/r/seq-${m[1]}-${m[2]}-${SHOWFOLGE_SMALL_WIDTH}.webp`;
  return {
    srcset: `${small} ${SHOWFOLGE_SMALL_WIDTH}w, ${src} 240w`,
    sizes: '(max-width: 48em) 6.5rem, (min-width: 100em) 8.5rem, 8.5vw',
  };
}

/** @type {Map<string, number>} */
const widthCache = new Map();
/** @type {{ key: string, promise: Promise<Array<{name: string, file: string, width: number, format: 'webp' | 'avif'}>> } | null} */
let cachedRenditions = null;

/** @param {string} fullPath @param {import('node:fs').Stats} st */
async function imageWidth(fullPath, st) {
  const key = `${fullPath}\0${st.mtimeMs}\0${st.size}`;
  const hit = widthCache.get(key);
  if (hit !== undefined) return hit;
  const { width = 0 } = await sharp(fullPath).metadata();
  widthCache.set(key, width);
  return width;
}

/** @param {string} dir @param {(name: string) => boolean} match */
function scanDir(dir, match) {
  if (!existsSync(dir)) return { sig: '-', files: [] };
  const dirStat = statSync(dir);
  const names = readdirSync(dir).filter(match).sort();
  const files = [];
  const parts = [String(dirStat.mtimeMs)];
  for (const name of names) {
    const full = path.join(dir, name);
    const st = statSync(full);
    files.push({ name, full, st });
    parts.push(`${name}:${st.mtimeMs}:${st.size}`);
  }
  return { sig: parts.join('|'), files };
}

/** Alle Stufen aller statischen Rasterbilder (für getStaticPaths). Memoisiert nach Verzeichnis-/Datei-mtimes, damit Dev-Anfragen nicht jedes Mal sharp().metadata() über alle Bilder ausführen. */
export async function allRenditions() {
  const pub = publicDir();

  const assetDir = path.join(pub, 'assets');
  const assets = scanDir(assetDir, (n) => ASSET.test(`/assets/${n}`));

  const ytDir = path.join(pub, 'media/blog/youtube');
  const yt = scanDir(ytDir, (n) => YOUTUBE_POSTER.test(`/media/blog/youtube/${n}`));

  const manifestPath = path.join(pub, 'media/galerie/manifest.json');
  const hasManifest = existsSync(manifestPath);
  const manifestSig = hasManifest ? (() => { const st = statSync(manifestPath); return `${st.mtimeMs}:${st.size}`; })() : '-';

  const projDir = path.join(pub, 'media/projekte');
  const seqDirs = [];
  const projParts = [];
  if (existsSync(projDir)) {
    projParts.push(String(statSync(projDir).mtimeMs));
    for (const slug of readdirSync(projDir).sort()) {
      const seqDir = path.join(projDir, slug, 'showfolge');
      if (!existsSync(seqDir)) continue;
      const scanned = scanDir(seqDir, (n) => SHOWFOLGE.test(`/media/projekte/${slug}/showfolge/${n}`));
      seqDirs.push({ slug, files: scanned.files });
      projParts.push(`${slug}=${scanned.sig}`);
    }
  } else {
    projParts.push('-');
  }

  const cacheKey = [pub, assets.sig, yt.sig, manifestSig, projParts.join(';')].join('\n');
  if (cachedRenditions?.key === cacheKey) return cachedRenditions.promise;

  const promise = (async () => {
    /** @type {Array<{name: string, file: string, width: number, format: 'webp' | 'avif'}>} */
    const out = [];

    // 1. /assets/<sha256>.(webp|jpg|png)
    for (const { name, full, st } of assets.files) {
      const width = await imageWidth(full, st);
      for (const step of LADDER) {
        if (step < width) out.push({ name: `${name.slice(0, 64)}-${step}.webp`, file: `assets/${name}`, width: step, format: 'webp' });
      }
    }

    // 2. /media/blog/youtube/<id>.webp
    for (const { name, full, st } of yt.files) {
      const id = name.slice(0, -5);
      const width = await imageWidth(full, st);
      for (const step of LADDER) {
        if (step < width && step <= YOUTUBE_POSTER_MAX_WIDTH) {
          out.push({ name: `yt-${id}-${step}.webp`, file: `media/blog/youtube/${name}`, width: step, format: 'webp' });
        }
      }
    }

    // 3. /media/galerie/ (400-px-Stufe in AVIF + WebP aus dem größten WebP des Manifests)
    if (hasManifest) {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      for (const entry of manifest.entries) {
        if (entry.kind !== 'image') continue;
        const webps = (entry.files ?? []).filter((f) => f.format === 'webp').sort((a, b) => b.width - a.width);
        const master = webps[0];
        if (!master || master.width <= GALLERY_SMALL_WIDTH) continue;
        for (const format of /** @type {const} */ (['webp', 'avif'])) {
          out.push({
            name: `gal-${entry.set}-${entry.slug}-${GALLERY_SMALL_WIDTH}.${format}`,
            file: `media/galerie/${master.file}`,
            width: GALLERY_SMALL_WIDTH,
            format,
          });
        }
      }
    }

    // 4. /media/projekte/<slug>/showfolge/<id>.webp (144-px-Stufe für 1× Desktop)
    for (const { slug, files } of seqDirs) {
      for (const { name, full, st } of files) {
        const id = name.slice(0, -5);
        const width = await imageWidth(full, st);
        if (SHOWFOLGE_SMALL_WIDTH < width) {
          out.push({
            name: `seq-${slug}-${id}-${SHOWFOLGE_SMALL_WIDTH}.webp`,
            file: `media/projekte/${slug}/showfolge/${name}`,
            width: SHOWFOLGE_SMALL_WIDTH,
            format: 'webp',
          });
        }
      }
    }

    return out;
  })().catch((err) => {
    if (cachedRenditions?.key === cacheKey) cachedRenditions = null;
    throw err;
  });

  cachedRenditions = { key: cacheKey, promise };
  return promise;
}

/**
 * @param {string} file Pfad relativ zu public/ (oder Dateiname in public/assets/)
 * @param {number} width
 * @param {'webp' | 'avif'} [format='webp']
 */
export async function renderRendition(file, width, format = 'webp') {
  const rel = file.includes('/') ? file : `assets/${file}`;
  const source = readFileSync(path.join(publicDir(), rel));
  const quality = format === 'avif' ? AVIF_QUALITY : QUALITY;
  const key = createHash('sha256').update(source).update(`${width}:${format}:${quality}`).digest('hex');
  const cached = path.join(cacheDir(), `${key}.${format}`);
  if (existsSync(cached)) return readFileSync(cached);
  const pipeline = sharp(source).resize({ width, withoutEnlargement: true, kernel: 'lanczos3' });
  const buffer = format === 'avif'
    ? await pipeline.avif({ quality, effort: 4 }).toBuffer()
    : await pipeline.webp({ quality, effort: 5 }).toBuffer();
  mkdirSync(cacheDir(), { recursive: true });
  writeFileSync(cached, buffer);
  return buffer;
}
