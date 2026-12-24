import { OCCASIONS } from '../content/show-configurator.js';
import { SHOW_PACKAGES, packageForDrones } from '../content/show-packages.ts';
import { WEDDING_HERO } from '../content/wedding-reel.mjs';

const REELS = { hochzeitHero: WEDDING_HERO };

/**
 * Löst einen Seitenkopf-Ablauf beim Bauen der Seite auf: je Eintrag und Drohnenzahl der Bauname aus dem Konfigurator und die
 * Paketfarbe. Der Browser bekommt nur diese Liste (LandingHero.astro, data-lh-shots) und braucht weder die Motivlisten noch
 * deren Texte. Quelle bleiben die Konfigurator-Anlässe; ein dort entferntes Motiv bricht den Build.
 */
export function heroShots(show) {
  return REELS[show].flatMap((entry, segment) => {
    const motifs = OCCASIONS.find((o) => o.id === entry.occasion).motifs, motif = motifs.find((m) => m.id === entry.motif);
    return entry.drones.map((n, step) => {
      const pkg = entry.tier ?? packageForDrones(n);
      // dieselbe Regel wie im Teaser: fehlt die 3D+-Fassung, spielt die eigenständige Geschichte zu diesem Motiv
      const own = motifs.find((m) => m.of === entry.motif)?.tiers.ODYSSEY
        ?? (motif?.coveredBy ? motifs.find((m) => m.id === motif.coveredBy)?.tiers.ODYSSEY : undefined);
      const version = entry.build ? { build: entry.build } : motif?.tiers[pkg] ?? own;
      if (!version) throw new Error(`Seitenkopf-Show: ${entry.occasion}/${entry.motif} hat keine ${pkg}-Fassung`);
      const { caption: _caption, minDrones: _minDrones, ...build } = version;
      return { id: entry.motif, occasion: entry.occasion, segment, step, n, pkg, tint: SHOW_PACKAGES[pkg].color, version: build, beats: entry.beats };
    });
  });
}
