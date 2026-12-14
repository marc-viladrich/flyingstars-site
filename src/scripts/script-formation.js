// The visitor's text in a script font, as drone formation (round 11, Marc: "Druckschrift und Schreibschrift, wie in
// den Hochzeits- und Weihnachtsvideos"). Single-stroke script EMS Allure (SIL OFL 1.1, derived from Allura; see
// src/data/script-allure.LICENSE.txt), softened with Catmull-Rom splines and evenly arc-length sampled in true
// pen-writing order. Couple names (> 9 chars) stack gracefully across balanced lines for tall, majestic letters like
// the Recklinghausen and Hugenpoet wedding references. Print lettering uses FlyingStars' own planner (text-formation.js).
import font from "../data/script-allure.json" with { type: "json" };
import { sampleOutline } from "./show-geometry.js";
import { chars } from "./text-formation.js";

const UMLAUT = { "ä": "a", "ö": "o", "ü": "u", "Ä": "A", "Ö": "O", "Ü": "U" };
const LINE_GAP = 185; // optical breathing gap between lines in font units
const MAX_SCRIPT_LIT = 420;

/** Catmull-Rom through the glyph's corner points: the font stores polylines, drones should draw curves. */
function soften(flat, steps = 4) {
  const p = []; for (let i = 0; i < flat.length; i += 2) p.push([flat[i], flat[i + 1]]);
  if (p.length < 3) return p;
  const out = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    for (let s = 1; s <= steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (-a[k] + c[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t3)));
    }
  }
  return out;
}

/** Balanced multi-line display wrapping for script: stacks couple names ("Anna & Ben" → 3 centered lines like
 * Recklinghausen, "Happy Birthday" → 2 lines) so letters stand tall and majestic, while keeping initials ("A & T")
 * and short words (≤ 9 chars) on one line. */
function wrapScript(value) {
  const s = value.trim().replace(/\s+/g, " ");
  if (!s) return [" "];
  const words = s.split(" ");
  if (s.length <= 9 || words.length < 2) return [s];
  // Paarnamen ("Anna & Ben", "Veronika + Felix", "Laura und Max"): symmetrisch über 3 Zeilen gestapelt
  const couple = s.match(/^(.+?)\s*(&|\+|und|and)\s*(.+)$/i);
  if (couple) {
    const [, a, sep, b] = couple;
    if (a.length >= 2 && b.length >= 2 && a.split(" ").length <= 2 && b.split(" ").length <= 2) {
      return [a, sep, b];
    }
  }
  const nLines = s.length <= 24 || words.length < 3 ? 2 : 3;
  let best = null;
  const len = (a, b) => words.slice(a, b).join(" ").length;
  for (let i = 1; i < words.length; i++) {
    if (nLines === 2) {
      const m = Math.max(len(0, i), len(i, words.length));
      if (!best || m < best.m) best = { m, l: [words.slice(0, i).join(" "), words.slice(i).join(" ")] };
      continue;
    }
    for (let j = i + 1; j < words.length; j++) {
      const m = Math.max(len(0, i), len(i, j), len(j, words.length));
      if (!best || m < best.m) best = { m, l: [words.slice(0, i).join(" "), words.slice(i, j).join(" "), words.slice(j).join(" ")] };
    }
  }
  return best ? best.l : [s];
}

/** Writes one line at y = 0; returns strokes in font units (y up), advance width, and vertical ink bounds. */
function setLine(text) {
  const strokes = [];
  let x = 0, minY = Infinity, maxY = -Infinity;
  const addStroke = (pts) => {
    strokes.push(pts);
    for (const [, py] of pts) { if (py < minY) minY = py; if (py > maxY) maxY = py; }
  };
  for (const raw of text.replace(/ß/g, "ss").replace(/[’‘]/g, "'")) {
    const ch = UMLAUT[raw] ?? raw, g = font.glyphs[ch] ?? (ch === " " ? null : font.glyphs["-"]);
    if (!g) { x += 260; continue; }
    const [adv, list] = g;
    for (const flat of list) addStroke(soften(flat).map(([px, py]) => [x + px, py]));
    if (UMLAUT[raw]) { // two dots above the letter, drawn as tiny strokes so they are part of the writing order
      const top = raw === raw.toUpperCase() ? 760 : 470, mid = x + adv * 0.55;
      for (const dx of [-55, 55]) addStroke([[mid + dx - 12, top], [mid + dx + 12, top + 8]]);
    }
    x += adv;
  }
  if (!Number.isFinite(minY)) { minY = 0; maxY = 400; }
  return { strokes, width: x, minY, maxY };
}

/**
 * The text as script: n points in pure single-stroke writing order, centred and scaled to halfWidth.
 * Caps lit drones sensibly (~38/char, max 420) and attaches `pts.lit` so callers park surplus drones dark in reserve.
 */
export function scriptFormation(value, n, halfWidth = 1, { maxPerChar = 38, maxLit = MAX_SCRIPT_LIT, singleLine = false } = {}) {
  const rawLines = singleLine ? [value.trim() || " "] : wrapScript(value);
  const built = rawLines.map((l) => setLine(l));
  // Optischer Zeilenabstand: jede Zeile sitzt mit sauberem Abstand unter dem echten Unterrand der vorigen
  let yCursor = 0;
  const placed = built.map((line, i) => {
    if (i > 0) {
      const prev = built[i - 1];
      const gap = (rawLines[i].length <= 3 || rawLines[i - 1].length <= 3) ? LINE_GAP * 0.85 : LINE_GAP;
      yCursor -= (line.maxY - prev.minY) + gap;
    }
    return { ...line, y0: yCursor };
  });

  const nChars = Math.max(1, chars(value));
  const lit = Math.min(n, Math.min(maxLit, Math.max(84, Math.round(nChars * maxPerChar))));

  // Reiner, fließender Einstrich in exakter Schreibreihenfolge (ohne ruckelige Doppellinie)
  const paths = [];
  for (const l of placed) {
    for (const s of l.strokes) {
      paths.push({ pts: s.map(([x, y]) => [x - l.width / 2, y + l.y0]), closed: false });
    }
  }
  if (!paths.length) return [];

  const sampled = sampleOutline(paths, lit);
  const xs = sampled.map((p) => p[0]), ys = sampled.map((p) => p[1]);
  const xMin = Math.min(...xs), xMax = Math.max(...xs), yMin = Math.min(...ys), yMax = Math.max(...ys);
  const wFont = Math.max(1, xMax - xMin), hFont = Math.max(1, yMax - yMin);
  const mx = (xMin + xMax) / 2, my = (yMin + yMax) / 2;
  // Einzeiler nutzen die volle Breite; Mehrzeiler bleiben im harmonischen Bühnenverhältnis (nicht überhoch)
  const k = placed.length === 1
    ? (halfWidth * 2) / Math.max(wFont, placed[0].width || 1)
    : Math.min((halfWidth * 2) / wFont, (halfWidth * 1.48) / hFont);
  const out = sampled.map(([x, y]) => [(x - mx) * k, (y - my) * k, 0]);

  // Überzählige Drohnen ruhig als Reserve hinter dem Schriftzug ablegen (Szenen schalten j >= out.lit dunkel)
  const extra = n - out.length;
  for (let i = 0; i < extra; i++) {
    const p = out[(i * 7) % out.length];
    out.push([p[0], p[1], -0.55 - 0.04 * (i % 3)]);
  }
  out.lit = lit;
  return out;
}

/** Initials of a text, joined with "&" (Marc: "egal ob es Namen sind oder nicht"): "Anna und Ben" → "A & B". */
export function initials(value) {
  const words = value.trim().split(/\s+|[&+,/]/).filter((w) => w && !/^(und|and|et|y|e)$/i.test(w));
  const first = words.map((w) => Array.from(w)[0].toUpperCase()).filter((c) => /\p{L}|\d/u.test(c));
  if (!first.length) return "";
  return first.length === 1 ? first[0] : `${first[0]} & ${first[1]}`;
}
