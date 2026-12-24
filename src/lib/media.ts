import {mediaHosts} from '../site-policy.mjs';
import sharp from 'sharp';
import path from 'node:path';
import { getImage } from 'astro:assets';
import { resolveImage } from './bundled-image';
import { phoneSizes } from './phone-sizes';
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
    // Zielbreite als src und Obergrenze des srcset (wie bei den übrigen optimierten Bildern bis 960 px),
    // damit Mobilgeräte (3× DPR) für Karten- und Galeriebilder keine 1440-px- oder Originaldateien ziehen.
    const srcset = assetSrcset(src, size.width, targetWidth);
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
export async function optimizedHeroImage(src: string, { single = false } = {}) {
  const size = await sourceSize(src);
  // Kopfbild der Fallstudie (Desktop 64 % ≈ 922 CSS-px bei 1440 px = ~1850 Gerätepixel auf Retina): eine Datei bis 1920 px,
  // damit es auf Retina scharf bleibt (Marc lobte die scharfen Ford-Bilder). Handys bekommen dieselbe Aufnahme mit rund
  // doppelter Pixeldichte (720/960 px); größere Ansichten immer die große Datei. Kopfbild und Wiederholungen in Geschichte,
  // Galerie und Film teilen srcset und sizes und laden so weiter nur eine Datei. single: ohne srcset, weil ein <video poster>
  // auf der Seite dieselbe Datei nennt und selbst kein srcset kennt.
  const phones = (at: (width: number) => string, full: { src: string; width: number }): Record<string, string> => single || full.width <= 960 ? {} : {
    srcset: [...[720, 960].map((w) => `${at(w)} ${w}w`), `${full.src} ${full.width}w`].join(', '),
    sizes: `${phoneSizes('100vw')}, ${full.width}px`,
  };
  if (isAsset(src)) {
    const step = stepFor(size.width, 1920);
    const full = step ? { src: renditionSrc(src, step), width: step, height: Math.round(step * size.height / size.width) } : { src, ...size };
    return { ...full, attributes: phones((w) => renditionSrc(src, w), full) };
  }
  const width = Math.min(1920, size.width);
  const height = Math.round(width * size.height / size.width);
  const at = async (w: number) => (await getImage({ src: resolveImage(src), width: w, height: Math.round(w * size.height / size.width), fit: 'cover', format: 'webp', quality: 78 })).src;
  const full = { src: await at(width), width, height };
  const small = single || width <= 960 ? new Map<number, string>() : new Map(await Promise.all([720, 960].map(async (w) => [w, await at(w)] as const)));
  return { ...full, attributes: phones((w) => small.get(w)!, full) };
}
optimizedHeroImage.afeBindings = ([source]: unknown[]) => ({src:source});

/** Keep the full logo and size it by its rendered height, including portrait marks. Emits 1x/2x srcset so 1x desktop stays crisp without loading 2x pixels. */
export async function optimizedLogo(src: string, height: number) {
  const size = await sourceSize(src);
  const width2x = Math.round(size.width / size.height * height);
  const width1x = Math.max(1, Math.round(width2x / 2));
  const [img1x, img2x] = await Promise.all([optimizedImage(src, width1x), optimizedImage(src, width2x)]);
  if (img1x.src === img2x.src) return img2x;
  return { ...img2x, src: img1x.src, attributes: { srcset: `${img1x.src} 1x, ${img2x.src} 2x` } };
}

// Render provenance belongs to this transform, alongside its actual output shape.
// No URL matching is used: src retains the address of the input content field.
optimizedImage.afeBindings = ([source]: unknown[]) => ({src:source});
optimizedLogo.afeBindings = optimizedImage.afeBindings;
