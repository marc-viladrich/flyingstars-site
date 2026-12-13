// Anlass Unternehmen (Runde 7, Marc 13.12.2026: „nicht das Auto als Motiv, sondern das FlyingStars-Logo mit Schriftzug“, im
// Formular und auf der Anlasskarte der Startseite). Keine neue Zeichnung: dieselbe Formation wie im Startseiten-Teaser bei
// 200 Drohnen (show-teaser.js → logoBeat, Fassung „brand“): Bildmarke aus scenes/fs-logo.js (Raster aus 88 Lichtpunkten)
// über dem vorgeplanten Schriftzug FLYINGSTΛRS (data/teaser-lettering.json, 112 Punkte), Schriftzug im Logoverlauf.
// Gleiche Maße wie dort (Bildmarke × 0,62 und 0,34 über der Mitte, Schriftzug 2 × 1,38 breit, 0,34 darunter).
import { logoPoints } from '../scenes/fs-logo.js';
import lettering from '../../data/teaser-lettering.json';

const MARK = 88;
const WORD = 112;
const HALF_WIDTH = 1.38;
const GRAD = [[255, 158, 41], [219, 100, 232], [51, 237, 242]];
const gradAt = (u) => { const t = Math.max(0, Math.min(1, u)) * 2, i = Math.min(1, Math.floor(t)), f = t - i; return GRAD[i].map((v, c) => Math.round(v + (GRAD[i + 1][c] - v) * f)); };

/** Bildmarke mit Schriftzug als [x, y, z, r, g, b], y nach oben (wie die Katalogmotive). */
export function brandPoints() {
  const mark = logoPoints(MARK).map(([x, y, z, ...c]) => [x * 0.62, y * 0.62 + 0.34, z * 0.62, ...c]);
  const raw = lettering.formations[String(WORD)].pts.slice(0, WORD);
  const xs = raw.map((p) => p[0]), ys = raw.map((p) => p[1]);
  const mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys)) / 2;
  const s = (HALF_WIDTH * 2) / Math.max(1e-6, Math.max(...xs) - Math.min(...xs));
  const text = raw.map(([x, y]) => [(x - mx) * s, (y - my) * s]);
  const top = Math.max(...text.map((p) => p[1])), x0 = Math.min(...text.map((p) => p[0])), x1 = Math.max(...text.map((p) => p[0]));
  const word = text.map(([x, y]) => [x, y - top - 0.34, 0, ...gradAt((x - x0) / (x1 - x0 || 1))]);
  return [...mark, ...word];
}
