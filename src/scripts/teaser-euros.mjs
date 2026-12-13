// Preis-Range des Startseiten-Teasers als Euro-Zeichen (Runde 7, Marc 13.12.2026: „nicht den echten Preis, sondern wie
// vorher die Preis-Range mit Euro-Zeichen, mehr oder weniger €“). Wie bis zum 12.12.2026 (Commit d7f771a4) stehen acht
// Euro-Zeichen nebeneinander, die erreichten hell. Neu: Die Stufe kommt nicht mehr aus fest eingetragenen Preisgrenzen,
// sondern aus dem Preismodell 2027 selbst (Ab-Preis, price-model.mjs): logarithmisch zwischen dem Ab-Preis der
// kleinsten und der größten Drohnenzahl des Reglers (DRONES_MIN … DRONES_MAX). Ändert sich eine Zahl in
// price-model.json, wandern die Stufen mit. Logarithmisch, weil der Preis linear mit den Drohnen wächst: so trägt der
// Bereich, den die meisten buchen (100–300), eigene Stufen statt nur der ersten zwei.
// Reines Modul ohne DOM (Astro-Seite, show-teaser.js und Wächter scripts/teaser-range.test.mjs teilen es).
import { DRONES_MIN, DRONES_MAX, fromPrice } from '../content/price-model.mjs';

/** Anzahl der Euro-Zeichen im Teaser. */
export const EURO_LEVELS = 8;

/** Wie viele Euro-Zeichen leuchten bei n Drohnen (1 … EURO_LEVELS). @param {number} n */
export function euroLevel(n) {
  const lo = fromPrice(DRONES_MIN), hi = fromPrice(DRONES_MAX), p = fromPrice(n);
  const u = Math.max(0, Math.min(1, Math.log(p / lo) / Math.log(hi / lo)));
  return Math.min(EURO_LEVELS, 1 + Math.floor(u * EURO_LEVELS));
}
