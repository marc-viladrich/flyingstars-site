// Drohnenzahl im Anfrageformular schrittweise ändern (Runde 6, Marc 15.12.2026: „das Feld zeigt 200, Pfeil hoch landet bei
// 100“). Ursache: Das Feld ist leer, 200 steht nur als Platzhalter. Ein leeres type=number zählt der Browser beim Spinbutton
// (und beim Mausrad) von 0 aus und klemmt auf `min`, hoch wie runter landet es bei 100 (Indoor: bei 20).
// Regel: Ist das Feld leer, gilt der Platzhalter als Ausgangswert. Die Schrittweite bleibt die des Bedienelements:
// Spinbutton und Mausrad 1 (step="1" am Feld, 200 → 201/199), Pfeil- und Bild-Tasten wie bisher in Zehner- bzw.
// Hunderterschritten auf dem Zehnerraster des Konfigurator-Reglers (200 → 210, 205 → 210, 205 ↓ 200).
// Die Grenzen (ab 100, Indoor 20–50) setzt danach fitDrones (inquiry.mjs). Verdrahtet in contact.ts.

/** Ausgangswert eines Schritts: die Zahl im Feld oder, bei leerem Feld, der Platzhalter.
 * @param {string} value @param {number} placeholder */
export function stepBase(value, placeholder) {
  const n = Number(value);
  return value.trim() !== '' && Number.isFinite(n) && n > 0 ? Math.round(n) : placeholder;
}

/** Nächster Wert bei einem Schritt um `delta` (±1 Spinbutton, ±10 Pfeiltaste, ±100 Bild-Taste). Mit `grid` > 1 rastet der
 * Schritt auf dieses Raster ein, wie die Pfeiltasten seit Runde 3 (205 ↑ 210, 205 ↓ 200).
 * @param {string} value @param {number} placeholder @param {number} delta @param {number} [grid] */
export function stepDrones(value, placeholder, delta, grid = 1) {
  const base = stepBase(value, placeholder);
  if (grid <= 1) return base + delta;
  return delta > 0 ? Math.floor(base / grid) * grid + delta : Math.ceil(base / grid) * grid + delta;
}

/** Richtung eines Spinbutton-Klicks: obere Hälfte des Felds = hoch, untere = runter (Chromium und WebKit teilen den
 * Spinbutton so). @param {number} offsetY @param {number} height @returns {1 | -1} */
export const spinDirection = (offsetY, height) => (offsetY < height / 2 ? 1 : -1);
