import { warmOrbit } from './galaxy-motion.js';
import { TAU, mix, frac, hash, yaw, roll, pitch, sway, breathe, glint, sparkle, chase, trace, wander, lightRank, part, act } from '../show-motion.js';
import { ease } from './catalog-3d/kit.js';

import { analyse, resample, placeDerived, derive, prepareLines, stageSample, sparkSample, attach } from './catalog-resample.js';
import { reserve, say } from './catalog-beat.js';
import { load } from './catalog-assets.js';

/** Neue Drohnen einer räumlichen Variante für n Drohnen, einmal je Variante und Zahl berechnet (scenes/catalog-resample.js). */
const analysed = new Map(), prepared = new Map();

/** Abtastung und Zuordnung der Katalogpunkte. Das Ergebnis enthält nur Daten für die Bewegung. */
export async function pointGeometry({ id, n, flat, motion, spark, sparkLimit }) {
  const [f, lines] = await Promise.all([load(id), flat ? load(id, 'linien/') : null]);
  const round = flat && WHOLE_TURN.has(motion) ? roundingMap(f.points) : null;
  const source = prepare(f, flat).map((p) => (round ? mapPt(round, p) : p));
  const needle = f.groups?.needle;
  const hub = motion === 'needle' && needle?.idx?.length ? needleHub(source, needle.idx, [needle.cx, needle.cy]) : null;
  if (!flat) {
    if (!analysed.has(id)) analysed.set(id, analyse(source, { flat: false }));
    return { f, source, derived: resample(source, n, { flat: false, analysis: analysed.get(id) }), hub };
  }
  if (!prepared.has(id)) {
    // Im Katalog sind die Augen der Fledermäuse die einzigen roten Punkte.
    const featureDots = f.key === 'fledermaeuse'
      ? source.flatMap(([x, y, , r, g, b], i) => r > 170 && g < 60 && b < 60 ? [[x, y, i]] : [])
      : [];
    prepared.set(id, prepareLines(round ? mapLines(lines, round) : lines, { featureDots }));
  }
  const L = prepared.get(id), sample = spark ? sparkSample(L, n, sparkLimit ?? source.length) : stageSample(L, n);
  return { f, source, round, hub, ...attach(sample.pts, source, L.drop), anchors: sample.anchors ?? 0, dots: sample.dots, lineParts: sample.pts.map((p) => p[3]) };
}
/** Aktionen auf den abgetasteten Drohnen. Beim Anstoßen kennzeichnet der Elternpunkt die Zugehörigkeit zum Glas. */
const BY_PLACE = new Set(['anstossen', 'strandliege', 'palme', 'hubschrauber', 'elefant', 'taube', 'fledermaeuse', 'smiley', 'handschlag', 'zahnraeder', 'batterie']);
/** Aktionen, die eine eigene Form bauen (starre Hände, Räder im Eingriff): die Drohnen haben keinen Katalog-Elternpunkt. */
const OWN_FORM = new Set(['strandliege', 'palme', 'hubschrauber', 'elefant', 'handschlag', 'zahnraeder', 'batterie']);
/** Profile, die das ganze Bild in der Bildebene drehen: das Bild muss rund sein, sonst eiert es (Wächter im Test). */
export const WHOLE_TURN = new Set(['swirl', 'spin']);
/** Profile, deren Motive in SPARK nur Licht bewegen, auch wenn sie räumlich sind (siehe glow, shimmer). */
const LIGHT_ONLY = new Set(['glow', 'shimmer', 'twinkle', 'breathe', 'run', 'confetti', 'rainbow', 'charge']);
/** Dunkle Katalogfarben (Braun, Dunkelgrün) hell genug für den Bildschirm; Farbton bleibt. */
function bright([x, y, z, r, g, b]) {
  const m = Math.max(r, g, b);
  if (m >= 170 || m === 0) return [x, y, z, r, g, b];
  const k = 200 / m;
  return [x, y, z, Math.round(r * k), Math.round(g * k), Math.round(b * k)];
}
/** Reserve: k dunkle Drohnen, die hinter der Form warten (auf ihren Linien, eine Ebene tiefer). Eine Reihe unter dem Bild
 * blitzte beim Start der lebendigen Wolke als Fremdkörper auf; hinter der Form steigen sie aus dem Motiv auf. */
const NEEDLE_PEAK = (12 * Math.PI) / 180;
const settle = (amp, w) => (t) => amp * (1 - Math.cos(t * w)) / 2; // 0 → amp → 0, Hin- und Rückweg gleich lang

// ------------------------------------------------------------------ Geometrie der bewegten Teile (Runde 10b) ----------
// Marc (20.11.2026): „bei den 2D-Animationen … wirken Sachen, die sich drehen oder bewegen, einfach nicht so nice. Es wirkt
// falsch oder kaputt.“ Gemeinsame Ursache: Drehpunkte und Teile kamen aus groben Schätzungen beim Katalogimport
// (Schwerpunkt eines angeschnittenen Rads, das Nadelende statt der Nabe, alle Punkte, deren nächster Katalogpunkt zur
// Gruppe gehört). Ein Teil, das um den falschen Punkt dreht, eiert und reißt Nachbarpunkte mit. Jetzt wird der Drehpunkt
// aus der Form gemessen (Kreis durch die Punkte des Rings), und zum Teil gehört nur, was auf diesem Ring liegt.
/** Kreis durch Punkte (algebraischer Ausgleich): { cx, cy, r }. */
export function fitCircle(P) {
  let sxx = 0, sxy = 0, syy = 0, sx = 0, sy = 0, sxz = 0, syz = 0, sz = 0;
  for (const [x, y] of P) { const z = x * x + y * y; sxx += x * x; sxy += x * y; syy += y * y; sx += x; sy += y; sxz += x * z; syz += y * z; sz += z; }
  const A = [[sxx, sxy, sx, -sxz], [sxy, syy, sy, -syz], [sx, sy, P.length, -sz]];
  for (let i = 0; i < 3; i++) { let p = i; for (let k = i + 1; k < 3; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; for (let k = 0; k < 3; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let c = i; c < 4; c++) A[k][c] -= f * A[i][c]; } }
  const D = A[0][3] / A[0][0], E = A[1][3] / A[1][1], F = A[2][3] / A[2][2], cx = -D / 2, cy = -E / 2;
  return { cx, cy, r: Math.sqrt(Math.max(0, cx * cx + cy * cy - F)) };
}
/**
 * Rad: Kreis durch die Gruppenpunkte, ohne Ausreißer (Kotflügel, Streupunkte) neu angepasst. Der Import nahm nur Punkte
 * aus dem unteren Bildteil (Traktor: das große Hinterrad ohne seinen oberen Bogen); zum Ring gehört jetzt jeder
 * Katalogpunkt auf dem Kreis, zur Nabe nur, was schon in der Gruppe war.
 */
export function wheelRing(pts, idx) {
  let c = fitCircle(idx.map((j) => pts[j]));
  const band = (p, k) => Math.abs(Math.hypot(p[0] - c.cx, p[1] - c.cy) - c.r) < k * c.r;
  for (let k = 0; k < 3; k++) { const keep = idx.filter((j) => band(pts[j], 0.25)); if (keep.length >= 5) c = fitCircle(keep.map((j) => pts[j])); }
  const ring = pts.flatMap((p, j) => (band(p, 0.15) ? [j] : []));
  if (ring.length >= 5) c = fitCircle(ring.map((j) => pts[j]));
  return { ...c, group: new Set(idx) };
}
/** Liegt eine Drohne auf dem Rad? Auf dem Ring (nach Lage) oder an der Nabe (Elternpunkt in der Radgruppe). */
export const onWheel = (w, b, j) => { const d = Math.hypot(b[0] - w.cx, b[1] - w.cy); return Math.abs(d - w.r) < 0.15 * w.r || (d < 0.35 * w.r && w.group.has(j)); };
/** Nabe einer Nadel: der Ring, auf dem die meisten Nadelpunkte liegen (kleiner Kreis um den Drehpunkt). */
export function needleHub(pts, idx, guess) {
  const P = idx.map((j) => pts[j]); let best = { n: -1 };
  for (let x = guess[0] - 0.25; x <= guess[0] + 0.25; x += 0.01) for (let y = guess[1] - 0.25; y <= guess[1] + 0.25; y += 0.01) {
    const d = P.map((p) => Math.hypot(p[0] - x, p[1] - y));
    for (let r = 0.06; r <= 0.2; r += 0.005) { let n = 0, e = 0; for (const v of d) if (Math.abs(v - r) < 0.02) { n++; e += Math.abs(v - r); } if (n > best.n || (n === best.n && e < best.e)) best = { n, e, cx: x, cy: y, r }; }
  }
  // fein: Kreis durch die Ringpunkte
  const ring = P.filter((p) => Math.abs(Math.hypot(p[0] - best.cx, p[1] - best.cy) - best.r) < 0.025);
  return ring.length >= 5 ? fitCircle(ring) : { cx: best.cx, cy: best.cy, r: best.r };
}
/**
 * Galaxie (Marc: „sieht squashed aus“): FlyingStars' Galaxie ist schon im Katalog eine gestauchte Spirale (in ihrer eigenen
 * Ebene 2 : 1,3, dazu 25° gekippt). Dreht sich ein Oval in der Bildebene, eiert es. Ein Motiv, das sich als Ganzes dreht,
 * wird deshalb rund gezogen: die kurze Hauptachse auf die Länge der langen (Seitenverhältnis der Punktverteilung).
 * null, wenn das Bild schon rund genug ist (Mandala, Sonne, Basketball).
 */
export function roundingMap(P, min = 0.85) {
  const n = P.length, mx = P.reduce((s, p) => s + p[0], 0) / n, my = P.reduce((s, p) => s + p[1], 0) / n;
  let a = 0, b = 0, c = 0; for (const p of P) { a += (p[0] - mx) ** 2; b += (p[0] - mx) * (p[1] - my); c += (p[1] - my) ** 2; }
  const tr = (a + c) / n, det = (a * c - b * b) / n / n, l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det)), l2 = tr / 2 - Math.sqrt(Math.max(0, tr * tr / 4 - det));
  if (Math.sqrt(l2 / l1) >= min) return null;
  const th = 0.5 * Math.atan2(2 * b, a - c) + Math.PI / 2, ex = Math.cos(th), ey = Math.sin(th), k = Math.sqrt(l1 / l2) - 1; // Nebenachse
  return { c: [mx, my], M: [[1 + k * ex * ex, k * ex * ey], [k * ex * ey, 1 + k * ey * ey]] };
}
const mapPt = ({ c, M }, p) => { const x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + M[0][0] * x + M[0][1] * y, c[1] + M[1][0] * x + M[1][1] * y, ...p.slice(2)]; };
/** Linien einer Variante (public/media/katalog/linien/) durch dieselbe Abbildung. */
function mapLines(L, T) {
  const f = (p) => mapPt(T, p), s = Math.sqrt(Math.abs(T.M[0][0] * T.M[1][1] - T.M[0][1] * T.M[1][0]));
  const loopOf = (l) => (l.circle ? { ...l, circle: undefined, p: Array.from({ length: 48 }, (_, i) => f([l.circle[0] + Math.cos((i / 48) * TAU) * l.circle[2], l.circle[1] + Math.sin((i / 48) * TAU) * l.circle[2]])) } : { ...l, p: l.p.map(f) });
  return { ...L, s0: L.s0 * s, nodes: L.nodes.map(f), dots: L.dots.map(f), curves: L.curves.map((c) => ({ ...c, p: c.p.map(f) })), loops: L.loops.map(loopOf), ...(L.grid ? { grid: { ...L.grid, p: L.grid.p.map(f) } } : {}) };
}

/**
 * Bewegung eines Profils für die Punkte einer Formation (Einheitskoordinaten). Gibt live(b, j, t, o) für die ersten
 * pts.length Drohnen zurück. depthShow: ganze Form drehen (HORIZON/ODYSSEY und echte 3D-Formationen).
 */
function profile(motion, f, pts, { body = false, needleHub = null } = {}) {
  const rank = lightRank(pts), g = f.groups ?? {};
  const lift = (j, t) => wander(rank[j], t, 5, 0.35, 0.09);
  const turnAll = (o, t) => { yaw(o, t * 0.32); pitch(o, 0.12 * Math.sin(t * 0.35)); };
  const swayAll = (o, t) => sway(o, t, body ? 0.55 : 0.22, 9);
  switch (motion) {
    case 'drive': {
      // Räder drehen sich um ihre Mitte, die Fahrtlinien hinter dem Wagen leuchten nach hinten ab; der Wagen steht.
      // Runde 10b: Mitte = Kreis durch die Radpunkte (der Schwerpunkt eines oben angeschnittenen Rads liegt zu tief, das Rad
      // eierte und warf Punkte ab), zum Rad gehört nur, was auf dem Ring oder an der Nabe liegt
      const wheels = (g.wheels ?? []).map((q) => wheelRing(pts, q.idx));
      const xs = pts.map((p) => p[0]), right = Math.max(...xs);
      return (b, j, t, o) => {
        const w = wheels.find((q) => onWheel(q, b, j));
        if (w) roll(o, -t * 2.4, w.cx, w.cy);
        else if (b[0] > right - 0.32 && b[1] > 0.1) o[3] = chase(-b[0], t, 0.9, 0.35, 0.55, 1.45); // Fahrtwind
        else o[3] = glint(b[0], t, 4.2, 0.3);
        if (body) swayAll(o, t);
      };
    }
    case 'needle': {
      // Die Nadel dreht hoch über die Skala und zurück, die Skala leuchtet unter der Nadel auf.
      // Runde 10b (Marc: „bei 3D mega nice und smooth, bei 2D sehr awkward“): Drehpunkt war das Nadelende neben der Nabe,
      // die Nadel eierte um 0,1 Bildbreiten; jetzt die Mitte des Nabenrings (needleHub). Bewegung wie in 3D
      // (catalog-3d/technik.js drehzahl: ease über 6,5 s, von der Ruhelage im Uhrzeigersinn bis rechts oben), nur die Nadel.
      const list = g.needle?.idx ?? [], idx = new Set(list), hub = needleHub ?? { cx: 0, cy: 0 };
      const tip = list.reduce((m, j) => (Math.hypot(pts[j][0] - hub.cx, pts[j][1] - hub.cy) > Math.hypot(pts[m][0] - hub.cx, pts[m][1] - hub.cy) ? j : m), list[0] ?? 0);
      const rest = Math.atan2(pts[tip][1] - hub.cy, pts[tip][0] - hub.cx), sweep = (((rest - NEEDLE_PEAK) % TAU) + TAU) % TAU;
      const angle = (t) => sweep * ease(t, 6.5), dir = pts.map((p) => Math.atan2(p[1] - hub.cy, p[0] - hub.cx));
      return (b, j, t, o) => {
        const a = angle(t);
        if (idx.has(j)) { roll(o, -a, hub.cx, hub.cy); o[3] = 1.2; }
        else o[3] = lift(j, t) * (0.85 + 0.45 * Math.max(0, Math.cos(rest - a - dir[j])) ** 12); // Licht folgt der Nadel
        if (body) swayAll(o, t);
      };
    }
    case 'bob': {
      // Jeder Ballon schwebt in eigenem Takt ein wenig auf und ab und pendelt um seine Schnur.
      const of = new Map(); (g.balloons ?? []).forEach((q, k) => q.idx.forEach((j) => of.set(j, [q, k])));
      return (b, j, t, o) => {
        const hit = of.get(j);
        if (hit) { const [q, k] = hit, p = hash(k + 3) * TAU, w = 0.9 + 0.25 * hash(k + 11); o[1] += 0.045 * (Math.sin(t * w + p) - Math.sin(p)); roll(o, 0.05 * (Math.sin(t * w * 0.8 + p) - Math.sin(p)), q.cx, q.base); }
        o[3] = lift(j, t);
        if (body) swayAll(o, t);
      };
    }
    case 'wave': {
      // Fahnen wehen: eine Welle läuft vom Mast nach außen, je weiter vom Mast, desto mehr.
      const x0 = Math.min(...pts.map((p) => p[0]));
      return (b, j, t, o) => { const k = (b[0] - x0) / 2; o[1] += 0.05 * k * (Math.sin(t * 2.2 - b[0] * 5) - Math.sin(-b[0] * 5)); if (body) o[2] += 0.08 * k * Math.sin(t * 1.6 - b[0] * 4); if (body) swayAll(o, t); };
    }
    case 'blossoms': {
      // die Blüten drehen ihre Blätter langsam um die eigene Mitte, gegenläufig (Katalogclip „Zwei Blüten“)
      const of = new Map(); (g.blossoms ?? []).forEach((q, k) => q.idx.forEach((j) => of.set(j, [q, k])));
      return (b, j, t, o) => { const hit = of.get(j); if (hit) roll(o, (hit[1] ? -1 : 1) * t * 0.22, hit[0].cx, hit[0].cy); o[3] = lift(j, t); if (body) pitch(o, 0.4); };
    }
    case 'palm': {
      // die Wedel wiegen sich leicht um die Krone (Katalogclip „Palmeninsel“), dazu läuft Licht über die Wellen
      const idx = new Set(g.fronds?.idx ?? []), cx = g.fronds?.cx ?? 0, cy = g.fronds?.cy ?? 0, a = settle(0.08, 1.1);
      return (b, j, t, o) => { if (idx.has(j)) roll(o, a(t), cx, cy); o[3] = lift(j, t); if (body) swayAll(o, t); };
    }
    case 'sail': {
      // das ganze Schiff wiegt sich auf und ab und ein wenig vor und zurück (Katalogclip „Das Schiff“)
      const a = settle(0.05, 0.9), c = settle(0.025, 0.6);
      return (b, j, t, o) => { o[1] += a(t); o[0] -= c(t); roll(o, 0.02 * Math.sin((t * TAU) / 7)); o[3] = lift(j, t); if (body) swayAll(o, t); };
    }
    // räumliche Muster, die in FlyingStars' Clips vom Licht leben (Atom, Möbius-Schleife, Pyramide): Licht läuft über die
    // Bahnen; erst als Körper (HORIZON, ODYSSEY) dreht sich die Form
    case 'glow': return (b, j, t, o) => { o[3] = wander(rank[j], t, 4.4, 0.45, 0.09) * glint(b[1], t, 5, 0.2, -1.2, 1.2); if (body) turnAll(o, t * 0.8); };
    // Runde 24b, Showformationen: die Batterie lädt (Licht füllt sie von links nach rechts), die Glocke schwingt um ihre Aufhängung
    case 'charge': { const xs = pts.map((p) => p[0]), x0 = Math.min(...xs), w = Math.max(...xs) - x0 || 1; return (b, j, t, o) => { const u = (b[0] - x0) / w, level = (t / 3.2) % 1.25; o[3] = u <= level ? 1.2 : 0.85; if (body) swayAll(o, t); }; }
    case 'bell': { const top = Math.max(...pts.map((p) => p[1])), a = settle(0.12, 1.6); return (b, j, t, o) => { roll(o, a(t) - 0.06 * (1 - Math.cos(t * 0.8)), 0, top); o[3] = lift(j, t); if (body) swayAll(o, t); }; }
    case 'gate': {
      // die Flügel schwingen um ihre Angel nach hinten auf und wieder zu (Katalogclip „Tor“)
      const of = new Map(), a = settle(1.15, 0.55); (g.wings ?? []).forEach((w, k) => w.idx.forEach((j) => of.set(j, [w, k])));
      return (b, j, t, o) => { const hit = of.get(j); if (hit) yaw(o, (hit[1] ? 1 : -1) * a(t), hit[0].hinge, 0); o[3] = lift(j, t); if (body) swayAll(o, t); };
    }
    case 'swirl': {
      const centre = [0,1].map(d => pts.reduce((sum,p) => sum + p[d], 0) / pts.length);
      const size = Math.max(...pts.map(p => Math.hypot(p[0]-centre[0],p[1]-centre[1])));
      return (b,j,t,o) => warmOrbit(o,t,centre[0],centre[1],size);
    }
    // Runde 10b: eine Blume am Stiel dreht sich nicht als Bild um ihre Mitte (der Stiel kreiste mit), sie wiegt sich um den Fuß des Stiels
    case 'stem': { const low = pts.reduce((m, p) => (p[1] < m[1] ? p : m), pts[0]), a = settle(0.07, 0.8); return (b, j, t, o) => { roll(o, a(t) - 0.035 * (1 - Math.cos(t * 0.5)), low[0], low[1]); o[3] = lift(j, t); if (body) swayAll(o, t); }; }
    // als Körper nur gekippt (feste Neigung zeigt die zweite Ebene), Drehen und Schwenken zugleich ergäben ungleiche Wege
    case 'spin': return (b, j, t, o) => { roll(o, t * 0.12); o[3] = lift(j, t); if (body) pitch(o, 0.45); };
    // kein Dauerfunkeln (Wächter show-clouds: ein funkelnder Stern liest sich als ruhende Wolke): Licht läuft die Zacken entlang
    case 'twinkle': return (b, j, t, o) => { o[3] = wander(rank[j], t, 3.6, 0.5, 0.08); if (body) swayAll(o, t); else roll(o, 0.05 * Math.sin((t * TAU) / 8)); };
    case 'breathe': return (b, j, t, o) => { o[3] = breathe(t, 2.8) * lift(j, t); roll(o, 0.03 * Math.sin((t * TAU) / 7)); if (body) swayAll(o, t); };
    case 'confetti': {
      // Die Kanone steht, das Konfetti glitzert und das Licht schießt aus der Mündung nach oben.
      return (b, j, t, o) => { if (b[1] > 0.1) o[3] = sparkle(j, t, 0.75, 1.45) * chase(-b[1], t, 0.7, 0.6, 0.85, 1.3); else o[3] = lift(j, t); if (body) swayAll(o, t); };
    }
    case 'rainbow': return (b, j, t, o) => { o[3] = chase(b[0], t, 0.45, 0.8, 0.85, 1.35); if (body) swayAll(o, t); };
    case 'glide': return (b, j, t, o) => { o[1] += 0.04 * Math.sin((t * TAU) / 6); roll(o, 0.04 * Math.sin((t * TAU) / 6)); o[3] = lift(j, t); if (body) swayAll(o, t); };
    case 'surf': return (b, j, t, o) => { o[1] += 0.06 * (Math.sin(t * 1.4 - b[0] * 3) - Math.sin(-b[0] * 3)); o[3] = glint(b[0], t, 4, 0.35); if (body) swayAll(o, t); };
    case 'run': return (b, j, t, o) => { o[3] = wander(rank[j], t, 4, 0.5, 0.08); if (body) turnAll(o, t * 0.6); };
    case 'turn': return (b, j, t, o) => { turnAll(o, t); o[3] = glint(b[1], t, 4.4, 0.3, -1.2, 1.2); };
    default: return (b, j, t, o) => { o[3] = lift(j, t); roll(o, 0.025 * Math.sin((t * TAU) / 8)); if (body) swayAll(o, t); };
  }
}

/**
 * Hexenkessel (Katalog Nr. 130) wie in FlyingStars' Katalogclip: der Kessel steht (statt sich zu drehen), der weiße Löffel
 * rührt vor der Öffnung hin und her, über dem Rand steigen die farbigen Blasen auf, wachsen, flackern und vergehen, eine nach
 * der anderen. Marc, Runde 4: „wie der Kessel blubbert … noch nicht das gesamte Potenzial ausgeschöpft“. Gruppen aus den
 * Katalogpunkten: Blasen = alles über dem Rand (y > 0,5), nach Lage zu vier Blasen gruppiert; Löffel = die weißen Punkte.
 */
function cauldron(pts) {
  const bub = pts.flatMap((p, j) => (p[1] > 0.5 ? [j] : []));
  const spoon = new Set(pts.flatMap((p, j) => (p[1] <= 0.5 && Math.min(p[3], p[4], p[5]) > 200 ? [j] : [])));
  // vier Blasen: k-means über x und z, Start an den vier äußersten Punkten
  let cs = [0, 1, 2, 3].map((k) => { const s = [...bub].sort((a, b) => (pts[a][0] - pts[b][0]) * (k % 2 ? 1 : -1) + (pts[a][2] - pts[b][2]) * (k < 2 ? 1 : -1)); return [pts[s[0]][0], pts[s[0]][1], pts[s[0]][2]]; });
  const of = new Map();
  for (let it = 0; it < 8; it++) {
    for (const j of bub) { let best = 0, d0 = Infinity; cs.forEach((c, k) => { const d = (pts[j][0] - c[0]) ** 2 + (pts[j][2] - c[2]) ** 2 + 0.3 * (pts[j][1] - c[1]) ** 2; if (d < d0) { d0 = d; best = k; } }); of.set(j, best); }
    cs = cs.map((c, k) => { const m = bub.filter((j) => of.get(j) === k); return m.length ? [0, 1, 2].map((d) => m.reduce((s, j) => s + pts[j][d], 0) / m.length) : c; });
  }
  return (b, j, t, o) => {
    const k = of.get(j);
    if (k !== undefined) {
      const c = cs[k], ph = frac(t / 3.6 + k * 0.27), sc = 0.5 + 0.7 * ph;
      o[0] = c[0] + (b[0] - c[0]) * sc + 0.035 * Math.sin(TAU * (2 * ph + k * 0.3));
      o[1] = c[1] + (b[1] - c[1]) * sc + (ph - 0.55) * 0.55;
      o[2] = c[2] + (b[2] - c[2]) * sc;
      o[3] = Math.sin(Math.PI * ph) ** 0.8 * (0.75 + 0.25 * Math.sin(t * 6 + k * 1.7 + j));
    } else if (spoon.has(j)) {
      yaw(o, 0.42 * Math.sin((TAU * t) / 3.2), 0, 0); // rühren: um die Mitte des Kessels vor der Öffnung hin und her
    } else o[3] = glint(b[1], t, 4.4, 0.3, -1.2, 1.2);
    sway(o, t, 0.16, 9);
  };
}

/** Formation auf die Bühne: Farben aufgehellt; flach = alle z auf eine dünne Ebene (die Katalogpunkte sind teils gewölbt). */
function prepare(f, flatten) {
  return f.points.map((p) => bright(flatten ? [p[0], p[1], p[2] * 0.25, p[3], p[4], p[5]] : p));
}

export function pointScene({ key, tier, n, caption, m, name, geometry, spark, catalogAction }) {
  const deep = m.dimension === '3D';
  const { f, source, round, hub } = geometry;
  let front, fit, live, drawLive, hold, parents, parts, hidden = 0, own = false, anchorCount = 0, dotCount = n;
  if (deep) {
    // räumliche Formationen: Katalogpunkte behalten Platz und Index, neue Drohnen zeichnen die Linien nach (derive())
    const { derived } = geometry, order = lightRank(source);
    front = derived.length ? [...source, ...placeDerived(source, derived)] : source;
    fit = front;
    live = derive(key === 'hexenkessel' ? cauldron(source) : profile(m.motion, f, source, { body: tier !== 'SPARK' || !LIGHT_ONLY.has(m.motion), needleHub: hub }), source, derived);
    drawLive = derive((b, j, t, o) => { o[3] *= trace(order[j], t, 2.2); }, source, derived);
  } else {
    // Runde 7 (Marc, 19.11.2026): flache Motive gleichmäßig auf sauberen Linien, Liniendichte aus der Drohnenzahl. Jede
    // Drohne bewegt sich wie ihr nächster Katalogpunkt: Profile rechnen mit der eigenen Lage und der Gruppe des Elternpunkts
    // (Räder, Nadel, Flügel drehen exakt), Aktionen mit Katalogindizes verschieben die Drohne wie ihren Elternpunkt.
    const { pts: sampled, parent, anchors, dots, lineParts } = geometry;
    anchorCount = anchors; dotCount = dots;
    const byPlace = BY_PLACE.has(key) ? catalogAction(key, f, sampled, { n, spark, lineParts, parent, anchors }) : null;
    const action = byPlace ?? catalogAction(key, f, source);
    let base;
    if (byPlace) { base = byPlace.pts ?? sampled; live = byPlace.live; }
    else if (action) {
      const start = action.pts ?? source, tmp = [0, 0, 0, 1];
      base = sampled.map((p, j) => { const q = start[parent[j]], r = source[parent[j]]; return [p[0] + q[0] - r[0], p[1] + q[1] - r[1], p[2] + (q[2] || 0) - (r[2] || 0), p[3], p[4], p[5]]; });
      live = (b, j, t, o) => {
        const a = parent[j], q = start[a];
        tmp[0] = q[0]; tmp[1] = q[1]; tmp[2] = q[2] || 0; tmp[3] = 1;
        action.live(q, a, t, tmp);
        o[0] += tmp[0] - q[0]; o[1] += tmp[1] - q[1]; o[2] += tmp[2] - (q[2] || 0); o[3] *= tmp[3];
      };
    } else {
      base = sampled;
      const own = profile(m.motion, f, source, { body: false, needleHub: hub });
      live = (b, j, t, o) => own(b, parent[j], t, o);
    }
    front = base;
    // im Bild bleibt, was die Aktion überstreicht (Hände vom Start bis zum Schütteln, Räder über eine Weile)
    const span = action?.duration ?? (action ? 8 : 0);
    fit = action ? [...base, ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((k) => base.map((p, j) => { const o = [...p.slice(0, 3), 1]; live(p, j, (span * k) / 8, o); return o.slice(0, 3); }))] : base;
    const order = lightRank(base);
    drawLive = (b, j, t, o) => { if (action) live(b, j, 0, o); o[3] *= trace(order[j], t, 2.2); };
    hold = action?.duration;
    hidden = action?.hidden ?? 0;
    parts = action?.parts;
    // eigene Form (starre Hände, Räder): keine Katalog-Elternpunkte; das Artefakt-Audit misst sie nicht am Katalogbild
    if (OWN_FORM.has(key) || round) own = true; else parents = action?.parents ?? parent;
    if (OWN_FORM.has(key)) anchorCount = 0;
  }
  const rest = reserve(n - front.length, front), k = front.length;
  const run = (b, j, t, o) => { if (j >= k) { o[3] = 0; return; } live(b, j, t, o); };
  // anchors: die ersten Drohnen stehen exakt auf FlyingStars' Punkten (Runde 9); drones: Lichtgröße bei dichten Linien
  const extra = { ...(hold ? { hold } : {}), ...(parents ? { parents, anchors: anchorCount } : {}), ...(own ? { ownForm: true } : {}), ...(hidden ? { hidden } : {}), ...(parts ? { parts } : {}), ...(spark || dotCount > front.length ? { drones: dotCount } : {}) };
  if (tier !== 'ODYSSEY') return { beats: [{ pts: [...front, ...rest], fitPts: fit, caption, live: run, shimmer: false, ...extra }] };
  return { beats: [
    act([part('form', front), part('reserve', rest, { offstage: true })], { caption: say('lightDraws', name), hold: 1.6, live: (b, j, t, o) => { if (j >= k) { o[3] = 0; return; } drawLive(b, j, t, o); } }),
    act([part('form', front), part('reserve', rest, { offstage: true })], { caption: say('comesAlive', name), clock: hold ? undefined : 'continue', fitPts: fit, ...extra, live: run }),
  ] };
}
