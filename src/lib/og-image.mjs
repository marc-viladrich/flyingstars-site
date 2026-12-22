// Vorschaubilder für Social Sharing (og:image): jede Seite bekommt ein 1200 × 630-JPEG unter /og/<name>.jpg.
// Quelle ist das Seitenbild (Anlass-Seite: Kopfbild, Fallstudie und Blogartikel: Titelbild), sonst das Bild der Startseite.
// JPEG statt WebP, weil LinkedIn für URL-Vorschauen nur JPG, PNG und GIF nennt und WhatsApp WebP nicht verlässlich zeigt.
// Erzeugt werden die Dateien beim Build von src/pages/og/[name].jpg.ts; Zuordnung und Zuschnitt stehen hier.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { cachedImage } from './image-cache.mjs';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const OG_QUALITY = 80;

// Markenbild für Seiten ohne eigenes Bild (Startseite, Blog-Übersicht, Preise, FAQ, Kontakt, Presse, Referenzen):
// Wal, Delfin und Quallen aus Drohnen an einem See, darüber das FlyingStars-Logo (Marc, 22.12.2026, Fassung „Stark“).
// Fertige Datei in public/og/, Herkunft und doppelte Auflösung in tools/og-brand/.
export const OG_BRAND = { src: '/og/flyingstars.jpg', alt: 'FlyingStars-Logo am Abendhimmel über einem See, darunter Wal, Delfin und Quallen aus leuchtenden Drohnen' };

const SHA_FILE = /\/([a-f0-9]{64})\.(?:jpe?g|png|webp)$/;

/** Stabiler Dateiname je Quellbild: dasselbe Bild auf DE/EN/NL ergibt dieselbe OG-Datei. */
export function ogImageName(src) {
  const sha = src.match(SHA_FILE)?.[1];
  return sha ? sha.slice(0, 20) : createHash('sha1').update(src).digest('hex').slice(0, 20);
}

/** Öffentlicher Pfad des OG-Bildes zu einem Quellbild. */
export const ogImagePath = (src) => `/og/${ogImageName(src)}.jpg`;

/** Datei im Repo, aus der das OG-Bild entsteht (nur mitgelieferte Bilder, keine Remote-Hosts). */
export function ogSourceFile(src, root = process.cwd()) {
  if (src.startsWith('/media/wordpress/')) return path.join(root, 'src/assets/wordpress', path.basename(src));
  if (src.startsWith('/assets/') || src.startsWith('/media/')) return path.join(root, 'public', src);
  throw new Error(`OG-Bild: Quelle ${src} liegt nicht im Repo (erlaubt: /assets/, /media/)`);
}

// Einzelne Motive, bei denen der mittige Zuschnitt die Formation anschneidet: 'contain' passt das ganze Bild auf einen
// abgedunkelten, unscharfen Grund aus demselben Foto ein; position verschiebt den Ausschnitt (sharp-Gravity).
export const OG_OVERRIDES = {
  // Stadtartikel (3:2) mit Schriftzug „Drohnenshow <Stadt>“ am oberen Rand: oben anlegen, unten kürzen
  '42dc93f429cac3c76427': { mode: 'cover', position: 'north' }, // Berlin
  'c5cc897388eff5af7352': { mode: 'cover', position: 'north' }, // Oberhausen
  '57e2124ec5d26c4ddc6e': { mode: 'cover', position: 'north' }, // Leipzig
};

/**
 * Zuschnitt für ein Quellbild: Bilder zwischen 3:2 und 2,4:1 werden auf 1200 × 630 beschnitten (höchstens ~21 % gehen
 * verloren), höhere oder sehr breite Bilder werden vollständig auf dunklen Grund eingepasst, damit keine Formation fehlt.
 */
export function ogFit(src, width, height) {
  const override = OG_OVERRIDES[ogImageName(src)];
  if (override) return { position: 'centre', ...override };
  const ratio = width / height;
  return { mode: ratio >= 1.45 && ratio <= 2.4 ? 'cover' : 'contain', position: 'centre' };
}

/** @param {string} src */
export async function renderOgImage(src) {
  const source = readFileSync(ogSourceFile(src));
  const input = sharp(source).rotate();
  const { width = OG_WIDTH, height = OG_HEIGHT } = await input.metadata();
  const fit = ogFit(src, width, height);
  const size = { width: OG_WIDTH, height: OG_HEIGHT };
  const background = '#05070d';
  const jpeg = { quality: OG_QUALITY, mozjpeg: true, progressive: true };
  const backdrop = { blur: 28, brightness: 0.35 };
  return cachedImage(source, 'jpg', { og: 1, size, fit, backdrop, background, jpeg }, async () => {
    let image;
    if (fit.mode === 'cover') {
      image = input.resize({ ...size, fit: 'cover', position: fit.position });
    } else {
      // Ganzes Motiv auf abgedunkeltem, unscharfem Grund aus demselben Foto
      const ground = await input.clone().resize({ ...size, fit: 'cover' }).blur(backdrop.blur).modulate({ brightness: backdrop.brightness }).toBuffer();
      const front = await input.clone().resize({ ...size, fit: 'inside' }).toBuffer();
      image = sharp(ground).composite([{ input: front, gravity: 'centre' }]);
    }
    return image.flatten({ background }).jpeg(jpeg).toBuffer();
  });
}

// Übersetzungen sind an den Bildtext gebunden, damit sie beim Wechsel des Markenbildes nicht das alte Motiv beschreiben.
const brandTranslations = new Map([
  ['FlyingStars-Logo aus Lichtpunkten am Nachthimmel', {
    en: 'The FlyingStars logo in points of light against the night sky',
    nl: 'Het FlyingStars-logo van lichtpunten aan de nachtelijke hemel',
  }],
  ['FlyingStars-Logo am Abendhimmel über einem See, darunter Wal, Delfin und Quallen aus leuchtenden Drohnen', {
    en: 'The FlyingStars logo above a lake at dusk, with a whale, a dolphin and jellyfish formed by illuminated drones',
    nl: 'Het FlyingStars-logo boven een meer in de avondschemering, met een walvis, een dolfijn en kwallen van lichtgevende drones',
  }],
]);

/** @param {'de'|'en'|'nl'} locale */
export function ogBrandAlt(locale) {
  return locale === 'de' ? OG_BRAND.alt : brandTranslations.get(OG_BRAND.alt)?.[locale] ?? OG_BRAND.alt;
}
