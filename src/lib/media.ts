import {mediaHosts} from '../site-policy.mjs';
import sharp from 'sharp';
import path from 'node:path';
import { getImage } from 'astro:assets';
import { resolveImage } from './bundled-image';
import { isAsset, LADDER, renditionSrc, stepFor } from './asset-renditions.mjs';

const hosts = new Set(mediaHosts(process.env.MEDIA_HOST));
const dimensions = new Map<string, Promise<{width:number;height:number}>>();
async function sourceSize(src: string) {
  if (/^\/assets\/[a-f0-9]{64}\.(?:png|jpg|webp)$/.test(src)) { const size=await sharp(path.join(process.cwd(),'public',src)).metadata();return {width:size.width!,height:size.height!}; }
  const local = resolveImage(src);
  if (typeof local !== 'string') return {width:local.width,height:local.height};
  const url = new URL(src);
  if (url.protocol !== 'https:' || !hosts.has(url.hostname)) throw new Error(`Nicht freigegebene FlyingStars-Medienquelle: ${url.hostname}`);
  if (!dimensions.has(src)) dimensions.set(src, getImage({src,inferSize:true}).then(image => ({width:Number(image.attributes.width),height:Number(image.attributes.height)})));
  return dimensions.get(src)!;
}
/** /assets/-Bild in der kleinsten Stufe, die `width` abdeckt (sonst das Original, nie hochgerechnet). */
function assetAt(src: string, sourceWidth: number, width: number) {
  const step = stepFor(sourceWidth, width);
  return step ? renditionSrc(src, step) : src;
}
/** srcset der /assets/-Stufen von der kleinsten bis zur doppelten Zielbreite (Retina), höchstens bis zum Original. */
function assetSrcset(src: string, sourceWidth: number, maxWidth: number) {
  const steps = LADDER.filter((w) => w < sourceWidth && w <= Math.max(maxWidth, LADDER[0]));
  const entries = steps.map((w) => `${renditionSrc(src, w)} ${w}w`);
  if (sourceWidth <= maxWidth) entries.push(`${src} ${sourceWidth}w`);
  return entries.length > 1 ? entries.join(', ') : undefined;
}

/** /assets/-Bild mit srcset bis `maxWidth` (für Picture.astro, das sonst Astros <Image> nutzt, das public/-Dateien unverändert durchreicht). */
export async function assetPicture(src: string, maxWidth: number) {
  const size = await sourceSize(src);
  return { src: assetAt(src, size.width, Math.min(maxWidth, 960)), srcset: assetSrcset(src, size.width, maxWidth) };
}

/** Infer source dimensions first: inferSize plus width alone retains the source height in Astro 7. */
export async function optimizedImage(src: string, width = 960, height?: number, format: 'webp' | 'jpg' = 'webp') {
  const size = await sourceSize(src);
  const targetWidth = Math.min(width, 960, size.width);
  const targetHeight = height ?? Math.round(targetWidth * size.height / size.width);
  if (isAsset(src)) {
    // Wie bei den übrigen Bildern die Zielbreite als src; dazu Stufen bis zur doppelten Breite, damit Retina scharf bleibt.
    // sizes: höchstens so breit wie die Zielbreite, auf schmalen Bildschirmen die volle Breite.
    const srcset = assetSrcset(src, size.width, targetWidth * 2);
    const attributes: Record<string, string> = srcset ? { srcset, sizes: `(max-width: ${targetWidth}px) 100vw, ${targetWidth}px` } : {};
    return { src: assetAt(src, size.width, targetWidth), width: targetWidth, height: targetHeight, attributes };
  }
  const image = await getImage({src:resolveImage(src),width:targetWidth,height:targetHeight,fit:'cover',format,quality:format === 'jpg' ? 78 : 65});
  return {src:image.src,width:Number(image.attributes.width),height:Number(image.attributes.height),attributes:{}};
}

/** Generate responsive WebP renditions with srcset for hero and card images so mobile never downloads desktop sizes. */
export async function optimizedResponsiveImage(src: string, widths: number[] = [480, 720, 960], maxWidth = 960) {
  const size = await sourceSize(src);
  const targetWidth = Math.min(maxWidth, 960, size.width);
  const targetHeight = Math.round(targetWidth * size.height / size.width);
  if (isAsset(src)) {
    const steps = [...new Set([...widths.filter((w) => w < targetWidth), targetWidth].map((w) => stepFor(size.width, w) ?? size.width))].sort((a, b) => a - b);
    const at = (w: number) => (w === size.width ? src : renditionSrc(src, w));
    return {
      src: at(steps.at(-1)!), width: targetWidth, height: targetHeight,
      srcset: steps.length > 1 ? steps.map((w) => `${at(w)} ${w}w`).join(', ') : undefined as string | undefined,
    };
  }
  const resolved = resolveImage(src);
  const list = [...new Set([...widths.filter((w) => w < targetWidth), targetWidth])].sort((a, b) => a - b);
  const renditions = await Promise.all(list.map(async (w) => {
    const h = Math.round(w * size.height / size.width);
    const img = await getImage({ src: resolved, width: w, height: h, fit: 'cover', format: 'webp', quality: 65 });
    return { src: img.src, width: Number(img.attributes.width) || w, height: Number(img.attributes.height) || h };
  }));
  const largest = renditions[renditions.length - 1];
  return {
    src: largest.src,
    width: largest.width,
    height: largest.height,
    srcset: renditions.length > 1 ? renditions.map((r) => `${r.src} ${r.width}w`).join(', ') : undefined,
  };
}
optimizedResponsiveImage.afeBindings = ([source]: unknown[]) => ({ src: source });
/** Case heroes can crop a viewport-high image. Keep the full local cover or a larger Astro rendition. */
export async function optimizedHeroImage(src: string) {
  const size = await sourceSize(src);
  // Kopfbild über die volle Breite: eine Datei bis 1920 px. Bewusst ohne srcset, damit dieselbe Datei auch das Vorschaubild
  // des Videos darunter ist und nur einmal lädt (Marc, 16.12.2026, Ford: „warum verwenden wir nicht exakt das gleiche Bild?“).
  if (isAsset(src)) {
    const step = stepFor(size.width, 1920);
    return step ? { src: renditionSrc(src, step), width: step, height: Math.round(step * size.height / size.width) } : { src, ...size };
  }
  const width = Math.min(1600, size.width);
  const height = Math.round(width * size.height / size.width);
  const image = await getImage({ src: resolveImage(src), width, height, fit: 'cover', format: 'webp', quality: 78 });
  return { src: image.src, width, height };
}
optimizedHeroImage.afeBindings = ([source]: unknown[]) => ({src:source});

/** Keep the full logo and size it by its rendered height, including portrait marks. */
export async function optimizedLogo(src: string, height: number) {
  const size = await sourceSize(src);
  return optimizedImage(src, Math.round(size.width / size.height * height));
}

// Render provenance belongs to this transform, alongside its actual output shape.
// No URL matching is used: src retains the address of the input content field.
optimizedImage.afeBindings = ([source]: unknown[]) => ({src:source});
optimizedLogo.afeBindings = optimizedImage.afeBindings;
