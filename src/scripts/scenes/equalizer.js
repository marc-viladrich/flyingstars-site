// Equalizer (Marc 02.12.2026: „diese Lautstärke-Animation mit den unterschiedlichen fahrigen Balken … sehr nice“; Vorlage
// FlyingStars-Katalog Nr. 219 „Musik“, Clip in flyingstars/32-katalog-delta-…/clips/219-1.mp4). Mechanik wie im Clip: ein
// festes Raster, die Balken stehen auf derselben Grundlinie, ihre Höhe springt ungleichzeitig; keine Drohne fliegt, das Bild
// entsteht nur aus Licht (LED-Prinzip). Oben auf jedem Balken hält sich ein heller Spitzenpunkt und sinkt langsam nach.
// Farben von unten nach oben im Logoverlauf (Amber → Orchidee → Cyan). 2D frontal; 3D steht das Raster auf einem flachen
// Bogen zum Publikum und schwenkt leicht; 3D+ zusätzlich ein Lichtpuls, der über die Balken läuft.
import { TAU, GOLD, VIOLET, CYAN, mix, hash, sway } from "../show-motion.js";

export const builders = {};

/** Spalten × Zeilen für n Drohnen, etwa gleich viele; jede Drohne ein Pixel. Senkrecht dichter als waagerecht, damit sich
 * jede Spalte als Balken liest (am Kontaktbogen: bei gleichem Abstand wird das Raster zur Fläche). */
function grid(n) {
  const rows = Math.max(7, Math.round(Math.sqrt(n * 1.1))), cols = Math.max(6, Math.floor(n / rows));
  return { cols, rows };
}
const colorAt = (u) => (u < 0.5 ? mix(GOLD, VIOLET, u / 0.5) : mix(VIOLET, CYAN, (u - 0.5) / 0.5));

/** Pegel einer Spalte c (0 … 1) zur Zeit t: tiefe Frequenzen höher, Schlag alle 0,5 s, jede Spalte mit eigener Unruhe. */
function level(c, cols, t) {
  const f = c / Math.max(1, cols - 1), beat = Math.exp(-3.2 * ((t * 2) % 1));
  const body = 0.6 - 0.3 * f + 0.22 * Math.sin(t * (1.3 + 0.9 * hash(c + 3)) + hash(c) * TAU);
  const jitter = 0.5 + 0.5 * Math.sin(t * (5 + 6 * hash(c + 11)) + hash(c + 5) * TAU);
  return Math.max(0.08, Math.min(1, body * (0.35 + 0.65 * jitter) + 0.32 * beat * (1 - 0.6 * f)));
}

const MAX_GRID_DRONES = 420;
function equalizer(n, caption, mode) {
  const { cols, rows } = grid(Math.min(n, MAX_GRID_DRONES)), used = cols * rows;
  const gx = 2 / (cols - 1), gy = gx * 0.6, h = gy * (rows - 1);
  // Bogen in 3D: die äußeren Spalten stehen weiter hinten, das Raster öffnet sich zum Publikum
  const arc = mode === "2d" ? 0 : 0.55;
  const pts = [];
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const x = -1 + c * gx;
    pts.push([x, r * gy - h / 2, arc * x * x, ...colorAt(r / (rows - 1))]);
  }
  // Spitzenpunkte: steigen mit dem Pegel sofort, sinken langsam (gemerkt je Spalte, über die Zeit des Bildes)
  const peak = new Float64Array(cols), seen = new Float64Array(cols).fill(-1);
  const peakAt = (c, t) => {
    if (t < seen[c] - 0.05) { peak[c] = 0; seen[c] = -1; } // Bild beginnt neu
    const now = level(c, cols, t), dt = seen[c] < 0 ? 0 : Math.max(0, t - seen[c]);
    peak[c] = Math.max(now, peak[c] - 0.35 * dt); seen[c] = Math.max(seen[c], t);
    return peak[c];
  };
  const live = (b, j, t, o) => {
    const c = Math.floor(j / rows), r = j % rows;
    // Aufbau: die Balken wachsen in der ersten Sekunde aus der Grundlinie
    const grow = Math.min(1, t / 1.1), L = level(c, cols, t) * grow, top = L * rows - r;
    let a = top >= 1 ? 1 : top > 0 ? top : 0;
    const pk = Math.round(peakAt(c, t) * grow * rows) - 1;
    if (r === pk && r > 0) { a = Math.max(a, 1.25); o[4] = 246; o[5] = 241; o[6] = 232; }
    if (mode === "story") a *= 1 + 0.45 * Math.exp(-((((c / cols) - ((t / 2.4) % 1)) / 0.08) ** 2)) * (a > 0 ? 1 : 0);
    o[3] = a;
    if (mode !== "2d") sway(o, t, 0.22, 12);
  };
  return { beats: [{ pts, caption, live, hold: mode === "story" ? 9 : 7, fitPts: [[-1, -h / 2, 0], [1, h / 2, arc], [-1, h / 2, arc], [1, -h / 2, 0]], ...(n > used ? { offstageDrones: n - used } : {}) }] };
}

builders.equalizer2d = (n, caption) => equalizer(n, caption, "2d");
builders.equalizer3d = (n, caption) => equalizer(n, caption, "3d");
builders.equalizerStory = (n, caption) => equalizer(n, caption, "story");
