// Großes Motiv: Deutschland in Schwarz-Rot-Gold & Europafahne (3D und 3D+).
//
// Runde 7 (Marc, 13.12.2026: „sieht richtig scheiße aus … Flagge plus viel zu enge, dichte Silhouette“): keine Kontur,
// keine Bundesländer, keine separate Fahne mehr. Die Form entsteht nur durch die Füllung:
//
//   germanyFlag3d / germanyFlagStory: ein lockeres Sechseckraster füllt die Fläche Deutschlands (Lichtpunkte mit viel
//     dunklem Himmel dazwischen). Drei waagerechte Bänder wie die Flagge: oben Schwarz (sehr schwach leuchtende Drohnen,
//     die nachts als Schwarz lesen), Mitte Rot, unten Gold. Der Rasterabstand ist so gewählt, dass die Umrissform auf der
//     Bühne noch erkennbar bleibt (Schleswig-Holstein, Ostseeküste, Oder-Neiße, Bayern, Saarland/Rhein): DE_LIT Drohnen,
//     unabhängig davon, wie viele die Show hat (der Rest bleibt dunkel). Bewegung wie eine Fahne: eine Welle läuft in der
//     Tiefe von West nach Ost über die Fläche, ihre Kämme fangen etwas mehr Licht (langsame Farbwelle, Periode WAVE_T,
//     weit unter 3 Wechseln je Sekunde). Story: die Punkte stehen erst warmweiß, Schwarz, Rot und Gold fließen von Nord
//     nach Süd ein, dann setzt das Wehen ein.
//   euFlag3d / euFlagStory: Europafahne im Verhältnis 3:2 ohne Mast und ohne Gitter: ein schwach blau leuchtendes Feld aus
//     demselben lockeren Raster, darauf der Kreis aus zwölf kleinen goldenen Punkt-Sternen (Mitte, fünf Spitzen, fünf
//     Kerben). Gleiche Fahnenwelle. Story: die zwölf Sterne leuchten reihum auf, dann das blaue Feld vom Liek aus.
//
// Bei reduzierter Bewegung zeichnet die Engine nicht weiter (Standbild = Pose bei t = 0, Wellen bereits ausgebildet).
import { TAU, yaw, pitch, part, act, smooth } from '../../show-motion.js';
import { reserve } from '../catalog-beat.js';

/** Beleuchtete Drohnen Deutschland (vorher 680). Kontaktbögen mit 120/150/190/230/280/340 (Runde 7): unter 190 zerfällt
 * die Form (Rügen, Sachsen, Passauer Ecke fehlen), ab 280 wird die Fläche zum Teppich; bei 230 lesen Schleswig-Holstein,
 * Lübecker Bucht, Ostseeküste, Oder-Neiße, Bayern und die Saarland-Kerbe, mit etwa vier Lichtdurchmessern Himmel
 * zwischen den Punkten. Mehr Drohnen in der Show machen das Bild nicht dichter, sie bleiben dunkel. */
export const DE_LIT = 230;
/** Beleuchtete Drohnen Europafahne (Feld + 12 × 11 Sternpunkte). */
export const EU_LIT = 300;
const WAVE_T = 4.6; // Sekunden je Wellenperiode
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

// =====================================================================================================================
// Geometrie
// =====================================================================================================================
const DE_LON0 = 10.45;
const DE_LAT0 = 51.16;
const DE_SY = 1.82 / 7.79; // 47.27°N .. 55.06°N -> 1.82 Einheiten hoch
const DE_SX = DE_SY * Math.cos((DE_LAT0 * Math.PI) / 180); // unverzerrte Geografie
const geo = ([lon, lat]) => [(lon - DE_LON0) * DE_SX, (lat - DE_LAT0) * DE_SY];

// Außengrenze Deutschlands (Festland + Fehmarn/Rügen grob), im Uhrzeigersinn ab der dänischen Grenze bei Sylt.
const DE_BORDER_LL = [
  [8.66, 54.91], [9.42, 54.83], [9.85, 54.76], [10.03, 54.55], [10.17, 54.43], [10.6, 54.37], [11.05, 54.5], [11.2, 54.45],
  [10.88, 54.1], [10.9, 53.96], [11.45, 54.0], [11.6, 54.15], [12.1, 54.18], [12.45, 54.42], [13.0, 54.42], [13.12, 54.6],
  [13.4, 54.68], [13.68, 54.55], [13.65, 54.3], [13.8, 54.15], [14.2, 53.93], [14.27, 53.75], [14.4, 53.33], [14.13, 52.85],
  [14.63, 52.57], [14.53, 52.3], [14.72, 52.07], [14.6, 51.8], [14.97, 51.45], [15.04, 51.27], [14.82, 50.87], [14.58, 50.92],
  [14.3, 51.05], [14.0, 50.82], [13.5, 50.63], [12.95, 50.4], [12.5, 50.35], [12.2, 50.31], [12.1, 50.25], [12.48, 49.95],
  [12.5, 49.7], [12.85, 49.35], [13.2, 49.12], [13.65, 48.9], [13.84, 48.77], [13.45, 48.56], [13.03, 48.27], [12.75, 48.12],
  [12.95, 47.95], [12.87, 47.82], [13.08, 47.65], [13.0, 47.47], [12.8, 47.55], [12.5, 47.67], [12.2, 47.6], [11.6, 47.58],
  [11.1, 47.4], [10.45, 47.55], [10.22, 47.27], [9.97, 47.55], [9.55, 47.53], [9.2, 47.66], [8.85, 47.7], [8.6, 47.78],
  [8.5, 47.62], [8.2, 47.6], [7.6, 47.58], [7.55, 47.9], [7.6, 48.3], [7.8, 48.6], [8.23, 48.97], [7.6, 49.05],
  [7.0, 49.15], [6.85, 49.2], [6.55, 49.43], [6.36, 49.47], [6.4, 49.8], [6.13, 50.13], [6.4, 50.32], [6.1, 50.5],
  [6.02, 50.75], [5.9, 50.8], [6.08, 51.0], [5.87, 51.05], [6.17, 51.15], [6.07, 51.45], [6.2, 51.5], [5.95, 51.8],
  [6.4, 51.83], [6.8, 51.98], [6.7, 52.12], [7.05, 52.23], [7.0, 52.45], [6.7, 52.5], [7.05, 52.65], [7.2, 53.0],
  [7.2, 53.25], [7.2, 53.35], [7.0, 53.6], [7.7, 53.7], [8.1, 53.65], [8.15, 53.45], [8.5, 53.55], [8.7, 53.87],
  [9.0, 53.88], [8.85, 54.0], [8.6, 54.3], [8.9, 54.45], [8.6, 54.6], [8.55, 54.9],
];
const DE_POLY = DE_BORDER_LL.map(geo);

const DE_FLAT = Float64Array.from(DE_POLY.flat());
/** Punkt im Polygon (gerade/ungerade), auf flachen Koordinaten [x0, y0, x1, y1, …]. */
function inside(flat, x, y) {
  let hit = false;
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const xi = flat[i], yi = flat[i + 1], xj = flat[j], yj = flat[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
const bbox = (poly) => poly.reduce((b, [x, y]) => [Math.min(b[0], x), Math.max(b[1], x), Math.min(b[2], y), Math.max(b[3], y)], [Infinity, -Infinity, Infinity, -Infinity]);

/** Sechseckraster mit Abstand d über die Fläche (Mittelpunkte der Reihen ab der Oberkante, Versatz je zweiter Reihe). */
function hexFill(test, box, d) {
  const [x0, x1, y0, y1] = box, h = d * Math.sqrt(3) / 2, out = [];
  const rows = Math.floor((y1 - y0) / h);
  const top = y1 - ((y1 - y0) - rows * h) / 2;
  for (let r = 0; r <= rows; r++) {
    const y = top - r * h, off = (r % 2) * d / 2;
    const cols = Math.floor((x1 - x0) / d);
    const left = x0 + ((x1 - x0) - cols * d) / 2 - d / 4 + off;
    for (let c = -1; c <= cols + 1; c++) {
      const x = left + c * d;
      if (test(x, y)) out.push([x, y]);
    }
  }
  return out;
}
/** Rasterabstand, der möglichst genau `target` Punkte ergibt (Bisektion um den Schätzwert aus der Fläche; die Zahl
 * fällt mit d). Gibt die Punkte und den Abstand zurück. */
function fillTo(test, box, target, fill = 0.6) {
  const d0 = Math.sqrt(((box[1] - box[0]) * (box[3] - box[2]) * fill) / (target * 0.866));
  let lo = d0 * 0.6, hi = d0 * 1.6, best = null, bestD = d0;
  for (let i = 0; i < 14; i++) {
    const d = (lo + hi) / 2, pts = hexFill(test, box, d);
    if (!best || Math.abs(pts.length - target) < Math.abs(best.length - target)) { best = pts; bestD = d; }
    if (pts.length > target) lo = d; else hi = d;
  }
  best.d = bestD;
  return best;
}

/** Nächster Punkt auf dem Polygonrand. */
function nearestOnPoly(poly, x, y) {
  let best = [x, y], bd = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i], dx = bx - ax, dy = by - ay;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const px = ax + u * dx, py = ay + u * dy, d = Math.hypot(x - px, y - py);
    if (d < bd) { bd = d; best = [px, py]; }
  }
  return { p: best, d: bd };
}
/** Die Form entsteht aus der Füllung, nicht aus einer Linie: Rasterpunkte nahe am Rand rücken nur ein Stück an die
 * Grenze heran (auf etwa ein Drittel Rasterabstand), damit die Silhouette ruhig statt ausgefranst liest. Punkte, die
 * allein vorstehen (höchstens ein Nachbar), fallen weg. */
function relaxEdge(pts, poly) {
  const d = pts.d;
  const near = (p) => pts.filter((q) => q !== p && Math.hypot(p[0] - q[0], p[1] - q[1]) < d * 1.2).length;
  const kept = pts.filter((p) => near(p) >= 2);
  return kept.map(([x, y]) => {
    const { p, d: e } = nearestOnPoly(poly, x, y);
    if (e > 0.8 * d || e < 1e-9) return [x, y, y];
    const goal = 0.3 * d, k = ((e - goal) / e) * 0.6;
    return [x + (p[0] - x) * k, y + (p[1] - y) * k, y]; // dritte Stelle: Rasterreihe (für die Bänder)
  });
}

// =====================================================================================================================
// Farben (kein nearWhite: die Pakettönung überschreibt sie nicht). Schwach heißt hier immer: kleine Helligkeit (Alpha),
// nicht dunkle Farbe. Der Renderer hellt den Kern jeder Farbe um +70 je Kanal auf (show-field-renderer.js, lighten);
// eine dunkle RGB-Farbe würde darum grau oder braun statt schwach. Alpha bis 0,2 bleibt laut lift() unangetastet.
// =====================================================================================================================
const DE_BLACK = [150, 158, 186]; // „Schwarz“: kühles Licht bei Alpha BLACK_A, liest nachts als dunkles Band
const BLACK_A = 0.14; // + bis 0,06 auf dem Wellenkamm (bleibt ≤ 0,2)
const DE_RED = [228, 4, 26]; // satt: der Renderer legt +70 auf den Kern, sonst wird es rosa
const DE_GOLD = [255, 168, 0]; // ergibt im Kern Flaggengold statt Zitronengelb
const DE_WARM = [255, 228, 178]; // Story: warmweißer Auftakt
const EU_FIELD = [40, 86, 255]; // Blau des Felds, schwach über FIELD_A
const FIELD_A = 0.34; // lift() hebt 0,34–0,44 weich auf etwa 0,4–0,6: deutlich unter den Sternen
const EU_STAR = [255, 206, 48];

// =====================================================================================================================
// Fahnenwelle (gemeinsam): Tiefe z und ein Hauch Höhe, Licht auf den Kämmen. u: 0 am Liek (West) … 1 am Ende (Ost).
// =====================================================================================================================
const KX = TAU / 1.35, KY = TAU / 4.2, OM = TAU / WAVE_T;
const phaseOf = (x, y, t) => KX * x + KY * y - OM * t;
function wave(o, x, y, u, t, amp) {
  const ph = phaseOf(x, y, t), a = amp * (0.4 + 0.6 * u);
  o[0] = x;
  o[1] = y + 0.38 * a * Math.sin(ph - 0.9); // Höhenanteil: auch frontal sichtbares Wehen
  o[2] = a * Math.sin(ph);
  return 0.5 + 0.5 * Math.cos(ph - 0.35); // 1 = Kamm im Licht
}

// =====================================================================================================================
// Deutschland
// =====================================================================================================================
const deCache = new Map();
function germanyModel(target) {
  if (deCache.has(target)) return deCache.get(target);
  const box = bbox(DE_POLY);
  const raw = relaxEdge(fillTo((x, y) => inside(DE_FLAT, x, y), box, target), DE_POLY);
  const [x0, x1, y0, y1] = box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const third = (y1 - y0) / 3;
  const pts = raw.map(([x, y, row]) => {
    const v = (y1 - y) / (y1 - y0); // 0 Nord … 1 Süd
    const band = row > y1 - third ? 0 : row > y0 + third ? 1 : 2;
    return { x: x - cx, y: y - cy, u: (x - x0) / (x1 - x0), v, band };
  });
  // Reihenfolge: Bänder von oben nach unten (Teile für die Zuordnung), innerhalb von West nach Ost
  pts.sort((a, b) => a.band - b.band || b.y - a.y || a.x - b.x);
  const m = { pts, half: (x1 - x0) / 2 };
  deCache.set(target, m);
  return m;
}
const BAND_COL = [DE_BLACK, DE_RED, DE_GOLD];
/** Farbe eines Bandpunkts mit Licht auf dem Wellenkamm; gibt die Helligkeit zurück (Schwarz: schwach, Kamm über Alpha). */
function bandColor(band, shade, out) {
  const c = BAND_COL[band];
  const f = band === 0 ? 1 : 0.68 + 0.42 * shade;
  out[4] = Math.min(255, c[0] * f); out[5] = Math.min(255, c[1] * f); out[6] = Math.min(255, c[2] * f);
  return band === 0 ? BLACK_A + 0.06 * shade : 1;
}

const DE_AMP = 0.085;

function germanyBeat(n, caption, { story }) {
  const k = Math.min(n, DE_LIT);
  const m = germanyModel(k);
  const lit = m.pts.length;
  const hold = story ? 16 : 14;

  const pose = (j, t, o) => {
    const p = m.pts[j];
    const grow = story ? ease((t - 5.2) / 3.2) : 1;
    const shade = wave(o, p.x, p.y, p.u, t, DE_AMP * grow);
    // Story: ruhiger Schwenk in eine Richtung; 3D: sanftes Pendeln
    yaw(o, story ? 0.2 - 0.36 * ease((t - 0.5) / 15) : 0.16 * Math.sin((t * TAU) / 16));
    pitch(o, 0.08);
    return shade;
  };
  const paint = (j, t, shade, o) => {
    const p = m.pts[j];
    let a = bandColor(p.band, story ? lerp(0.5, shade, ease((t - 5.2) / 3.2)) : shade, o);
    if (story) {
      // Schwarz, Rot und Gold fließen von Nord nach Süd in die warmweißen Punkte (Schwarz: das Licht geht zurück)
      const s = smooth((t - 1.6 - p.v * 2.8) / 1.1);
      o[4] = lerp(DE_WARM[0] * 0.9, o[4], s); o[5] = lerp(DE_WARM[1] * 0.9, o[5], s); o[6] = lerp(DE_WARM[2] * 0.9, o[6], s);
      a = lerp(1, a, s);
    }
    return a;
  };
  const litAt = (t) => m.pts.map((p, j) => {
    const o = [0, 0, 0, 1, 0, 0, 0];
    const shade = pose(j, t, o);
    paint(j, t, shade, o);
    return [o[0], o[1], o[2], ...o.slice(4, 7).map(Math.round)];
  });
  const litPts = litAt(0);
  const rest = n > lit ? reserve(n - lit, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 1.15, 2.3, 3.45, 8, 12, 15].flatMap((t) => litAt(t).map((p) => p.slice(0, 3)));

  const nBand = [0, 1, 2].map((b) => m.pts.filter((p) => p.band === b).length);
  const parts = [
    part('schwarz', pts.slice(0, nBand[0]), { rigid: false }),
    part('rot', pts.slice(nBand[0], nBand[0] + nBand[1]), { rigid: false }),
    part('gold', pts.slice(nBand[0] + nBand[1], lit), { rigid: false }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(lit), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold,
        drones: lit,
        shimmer: false,
        fitPts,
        live: (b, j, t, o) => {
          if (j >= lit) { const q = pts[j]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0; return; }
          const shade = pose(j, t, o);
          o[3] = paint(j, t, shade, o);
        },
      }),
    }],
  };
}

const germanyFlag3d = (n, caption) => germanyBeat(n, caption, { story: false });
const germanyFlagStory = (n, caption) => germanyBeat(n, caption, { story: true });

// =====================================================================================================================
// Europafahne: schwach blaues Feld + Kreis aus 12 kleinen goldenen Punkt-Sternen
// =====================================================================================================================
const EU_W = 2.0;
const EU_H = EU_W / 1.5;
const EU_R = EU_H / 3; // Kreisradius der Sterne (Flaggenvorschrift: 1/3 der Höhe)
const EU_RO = EU_H / 18; // äußerer Sternradius (Vorschrift: 1/18 der Höhe)
const EU_RI = EU_RO * 0.42;

const euCache = new Map();
function euModel(target) {
  if (euCache.has(target)) return euCache.get(target);
  const stars = [];
  for (let s = 0; s < 12; s++) {
    const a = Math.PI / 2 - (s / 12) * TAU, cx = Math.cos(a) * EU_R, cy = Math.sin(a) * EU_R;
    stars.push({ x: cx, y: cy, s, core: true });
    for (let i = 0; i < 10; i++) {
      const b = Math.PI / 2 + (i / 10) * TAU, r = i % 2 === 0 ? EU_RO : EU_RI;
      stars.push({ x: cx + Math.cos(b) * r, y: cy + Math.sin(b) * r, s, core: false });
    }
  }
  const nField = Math.max(60, target - stars.length);
  const box = [-EU_W / 2, EU_W / 2, -EU_H / 2, EU_H / 2];
  // Feld ohne die Umgebung der Sterne (sonst verschwimmen sie im Blau); der Freiraum wächst mit dem Rasterabstand
  let clear = EU_RO * 1.9;
  const freeOf = (x, y) => Math.abs(Math.hypot(x, y) - EU_R) > clear || stars.every((p) => !p.core || Math.hypot(x - p.x, y - p.y) > clear);
  const inField = (x, y) => Math.abs(x) <= EU_W / 2 && Math.abs(y) <= EU_H / 2 && freeOf(x, y);
  clear = EU_RO + 0.62 * fillTo(inField, box, nField, 0.9).d;
  const field = fillTo(inField, box, nField, 0.9);
  const m = {
    field: field.map(([x, y]) => ({ x, y, u: (x + EU_W / 2) / EU_W })),
    stars: stars.map((p) => ({ ...p, u: (p.x + EU_W / 2) / EU_W })),
  };
  euCache.set(target, m);
  return m;
}

const EU_AMP = 0.085;

function euBeat(n, caption, { story }) {
  const k = Math.min(n, EU_LIT);
  const m = euModel(k);
  const nField = m.field.length, lit = nField + m.stars.length;
  const hold = story ? 16 : 14;
  const at = (j) => (j < nField ? m.field[j] : m.stars[j - nField]);

  const pose = (j, t, o) => {
    const p = at(j);
    const grow = story ? ease((t - 5.4) / 3.2) : 1;
    const shade = wave(o, p.x, p.y, p.u, t, EU_AMP * grow);
    if (j >= nField) o[2] += 0.02; // Sterne liegen eine Spur vor dem Tuch
    yaw(o, story ? 0.24 - 0.4 * ease((t - 0.5) / 15) : -0.14 + 0.14 * Math.sin((t * TAU) / 16));
    pitch(o, 0.07);
    return shade;
  };
  const paint = (j, t, shade, o) => {
    if (j < nField) {
      const p = m.field[j];
      const on = story ? smooth((t - 4.4 - p.u * 2.4) / 1.2) : 1;
      const f = 0.82 + 0.3 * shade;
      o[4] = EU_FIELD[0] * f; o[5] = EU_FIELD[1] * f; o[6] = Math.min(255, EU_FIELD[2] * f);
      return lerp(0.08, FIELD_A + 0.1 * shade, on);
    }
    const s = m.stars[j - nField];
    const on = story ? smooth((t - 0.3 - s.s * 0.3) / 0.8) : 1;
    const f = (s.core ? 1.05 : 0.95) + 0.12 * shade;
    o[4] = Math.min(255, EU_STAR[0] * f); o[5] = Math.min(255, EU_STAR[1] * f); o[6] = Math.min(255, EU_STAR[2] * f);
    return lerp(0.12, 1, on);
  };
  const litAt = (t) => Array.from({ length: lit }, (_, j) => {
    const o = [0, 0, 0, 1, 0, 0, 0];
    const shade = pose(j, t, o);
    paint(j, t, shade, o);
    return [o[0], o[1], o[2], ...o.slice(4, 7).map(Math.round)];
  });
  // Anflug in den Farben von t = 0; die Helligkeit kommt über live(), die Engine blendet im Flug dorthin
  const litPts = litAt(0);
  const rest = n > lit ? reserve(n - lit, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 1.15, 2.3, 3.45, 8, 12, 15].flatMap((t) => litAt(t).map((p) => p.slice(0, 3)));

  const parts = [
    part('tuch', pts.slice(0, nField), { rigid: false }),
    part('sterne', pts.slice(nField, lit), { rigid: false }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(lit), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold,
        drones: lit,
        shimmer: false,
        fitPts,
        live: (b, j, t, o) => {
          if (j >= lit) { const q = pts[j]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0; return; }
          const shade = pose(j, t, o);
          o[3] = paint(j, t, shade, o);
        },
      }),
    }],
  };
}

const euFlag3d = (n, caption) => euBeat(n, caption, { story: false });
const euFlagStory = (n, caption) => euBeat(n, caption, { story: true });

export const builders = { germanyFlag3d, germanyFlagStory, euFlag3d, euFlagStory };
/** Für Kontaktbögen und Tests: Modelle mit beliebiger Punktzahl. */
export const _models = { germanyModel, euModel };
