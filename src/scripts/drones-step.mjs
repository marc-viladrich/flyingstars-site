// Drohnenzahl im Anfrageformular schrittweise ändern (Runde 6, Marc 15.12.2026: „das Feld zeigt 200, Pfeil hoch landet bei
// 100“). Ursache: Das Feld ist leer, 200 steht nur als Platzhalter. Ein leeres type=number zählt der Browser beim Spinbutton
// (und beim Mausrad) von 0 aus und klemmt auf `min`, hoch wie runter landet es bei 100 (Indoor: bei 20).
// Regel: Ist das Feld leer, gilt der Platzhalter als Ausgangswert.
// Runde 7 (Marc, 15.12.2026): Pfeiltasten UND Pfeilknöpfe (Spinbutton, Mausrad) zählen einheitlich in Zehnerschritten auf
// dem Zehnerraster des Konfigurator-Reglers (DRONES_STEP): 200 → 210/190, 205 → 210/200, Indoor 20 → 30. Bild-Tasten ±100.
// Das Feld behält step="1", damit getippte Zahlen wie 205 gültig bleiben (auch ohne JavaScript absendbar); den Einerschritt
// des Browsers ersetzt contact.ts durch spinStep. Die Grenzen (ab 100, Indoor 20–50) setzt danach fitDrones (inquiry.mjs).

/** Ausgangswert eines Schritts: die Zahl im Feld oder, bei leerem Feld, der Platzhalter.
 * @param {string} value @param {number} placeholder */
export function stepBase(value, placeholder) {
  const n = Number(value);
  return value.trim() !== '' && Number.isFinite(n) && n > 0 ? Math.round(n) : placeholder;
}

/** Nächster Wert bei einem Schritt um `delta` (±10 Pfeiltaste und Spinbutton, ±100 Bild-Taste). Mit `grid` > 1 rastet der
 * Schritt auf dieses Raster ein, wie die Pfeiltasten seit Runde 3 (205 ↑ 210, 205 ↓ 200).
 * @param {string} value @param {number} placeholder @param {number} delta @param {number} [grid] */
export function stepDrones(value, placeholder, delta, grid = 1) {
  const base = stepBase(value, placeholder);
  if (grid <= 1) return base + delta;
  return delta > 0 ? Math.floor(base / grid) * grid + delta : Math.ceil(base / grid) * grid + delta;
}

/** Spinbutton oder Mausrad (Runde 7): ein Klick in Richtung `dir` zählt wie eine Pfeiltaste, also `step` auf dem Raster
 * `step`. `before` = Feldinhalt vor dem Klick (nicht der Wert, den der Browser schon um 1 verschoben hat).
 * @param {string} before @param {number} placeholder @param {1 | -1} dir @param {number} step */
export const spinStep = (before, placeholder, dir, step) => stepDrones(before, placeholder, dir * step, step);

/** Richtung eines Spinbutton-Klicks: obere Hälfte des Felds = hoch, untere = runter (Chromium und WebKit teilen den
 * Spinbutton so). @param {number} offsetY @param {number} height @returns {1 | -1} */
export const spinDirection = (offsetY, height) => (offsetY < height / 2 ? 1 : -1);
