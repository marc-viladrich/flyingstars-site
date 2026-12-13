// Phönix — aufsteigender 3D-Feuervogel aus gezeichneten Konturlinien für 800 Drohnen (CAP = 800).
// 13.12.2026, zweite Fassung (Marc: „keine durchgehende Punktwolke, sondern mehrere strukturierte Linien, die zusammen die
// volumetrische Kontur erzeugen … zu voll und zu indistinguishable feathers. Der Kopf ist deutlich besser, aber der Rest
// ist zu lifeless“): Nur der Kopf ist noch eine besetzte Fläche. Alles andere sind bewusst gesetzte Linien mit dunklem
// Himmel dazwischen; der Linienabstand liegt bei mindestens dem Doppelten des Drohnenabstands auf der Linie, so liest man
// jede Linie als Strich und nicht als Fläche:
// - Kopf als plastischer Greifvogelschädel (Blick nach rechts) mit Hakenschnabel, goldener Augen-/Wangenmaske und drei
//   Flammen-Kronenfedern als schmale Klingen (zwei Kanten, die sich an der Spitze treffen).
// - Hals und Rumpf als Längslinien auf der Vorderseite eines gewölbten Körpers: Silhouette links und rechts, eine
//   Kehllinie, die sich unter dem Hals in zwei Brustlinien teilt (wie Meridiane auf einem Ei), Glutkern in der Brust.
// - Schwingen in Federlagen: gewölbte Vorderkante mit paralleler Armlinie; sechs lange Handschwingen, die von der Hand
//   gestaffelt auffächern und parallel zur Vorderkante in weit getrennte, goldene Spitzen auslaufen; eine goldene
//   Deckfederreihe mit einer Rundung je Feder; darunter sechs einzelne, nach hinten gezogene Armschwingen, die aus den
//   Kerben der Deckfederreihe hängen und den Fächer der Handschwingen bruchlos fortsetzen.
// - Schweif aus sechs getrennten, S-förmigen Flammenfedern (am Ansatz gebündelt, nach unten öffnet sich der Fächer, die
//   Spitzen rollen sich ein), die längste mit zweitem Flammenstrang, goldene Spitzen.
//
//   phoenix3d:    weiter, fließender Schwingenflug (Welle Schulter → Hand → Spitze mit deutlicher Peitsche), die Hand-
//                 schwingen fächern im Schlag auf und federn einzeln nach, laufende S-Welle durch jede Schweiffeder,
//                 Glutwelle vom Brustkern über Schwingen und Schweif, königlicher Schwenk ±17°.
//   phoenixStory: drei nahtlose Akte — Aufstieg mit angelegten Schwingen → Entfalten → voller Schwingenflug
//                 (Beat 3 ist zugleich der Teaser).
import { TAU, mix, smooth, yaw, pitch, part, act, hash } from '../../show-motion.js';
import { reserve } from '../catalog-beat.js';

const CAP = 800;
const lerp = (a, b, u) => a + (b - a) * u;
const clamp01 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u);
const ease = (u) => {
  const c = clamp01(u);
  return c * c * c * (c * (c * 6 - 15) + 10);
};
const gauss = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));

// Feuerpalette ohne nearWhite()-Konflikt (min. Kanal ≤ 150 → die Pakettönung überschreibt kein Gold/Rot)
const EYE_GOLD = [255, 210, 96];
const GOLD = [255, 170, 34];
const AMBER = [255, 118, 16];
const FLAME = [250, 66, 18];
const RED = [240, 10, 34]; // leuchtendes Phönixrot (leicht pink wie im Original)
const CRIMSON = [204, 4, 28];

// ---------------------------------------------------------------------------------------------------------------------
// Kurven-Werkzeuge
// ---------------------------------------------------------------------------------------------------------------------
/** Catmull-Rom durch Stützpunkte (2D oder 3D), per Punkte je Segment. */
function spline(ctrl, per = 16) {
  const dim = ctrl[0].length, out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const u = k / per, u2 = u * u, u3 = u2 * u, q = [];
      for (let d = 0; d < dim; d++) {
        q.push(0.5 * (2 * p1[d] + (p2[d] - p0[d]) * u + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * u2
          + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * u3));
      }
      out.push(q);
    }
  }
  out.push(ctrl[ctrl.length - 1].slice());
  return out;
}

/** Bogenlängen-Parametrisierung einer Polylinie: f(t) für t ∈ [0, 1], plus Tangente und Länge. */
function arc(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    let s = 0;
    for (let d = 0; d < pts[i].length; d++) s += (pts[i][d] - pts[i - 1][d]) ** 2;
    cum.push(cum[i - 1] + Math.sqrt(s));
  }
  const L = cum[cum.length - 1] || 1;
  const at = (t) => {
    const s = clamp01(t) * L;
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const u = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
    return pts[lo].map((v, d) => v + (pts[hi][d] - v) * u);
  };
  const tan = (t) => {
    const a = at(Math.max(0, t - 0.004)), b = at(Math.min(1, t + 0.004));
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  };
  return { at, tan, L };
}

/** Dichte Polylinie aus einer Kurvenfunktion f(t), t ∈ [0, 1]. */
const poly = (f, n = 240) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

// ---------------------------------------------------------------------------------------------------------------------
// Kandidaten → gleichmäßige Drohnenverteilung
// Jeder Kandidat: { p: [x, y, z], part, m (Abstandsfaktor), meta }. Reihenfolge = Vorrang (wo Linien zusammenlaufen,
// behält die frühere ihre Punkte).
// ---------------------------------------------------------------------------------------------------------------------
function poissonRun(cands, d) {
  let mMax = 1;
  for (const c of cands) if (c.m > mMax) mMax = c.m;
  const cell = d * mMax, grid = new Map(), kept = [];
  const key = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i], x = c.p[0], y = c.p[1], z = c.p[2];
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell), gz = Math.floor(z / cell);
    let ok = true;
    for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1 && ok; b++) for (let e = -1; e <= 1 && ok; e++) {
      const list = grid.get(key(gx + a, gy + b, gz + e));
      if (!list) continue;
      for (let li = 0; li < list.length; li++) {
        const q = cands[list[li]], r = d * (c.m > q.m ? c.m : q.m);
        const dx = q.p[0] - x, dy = q.p[1] - y, dz = q.p[2] - z;
        if (dx * dx + dy * dy + dz * dz < r * r) { ok = false; break; }
      }
    }
    if (!ok) continue;
    kept.push(i);
    const k = key(gx, gy, gz), list = grid.get(k);
    if (list) list.push(i); else grid.set(k, [i]);
  }
  return kept;
}

/** Genau k Kandidaten mit möglichst großem, einheitlichem Mindestabstand (Bisektion über den Abstand). */
function distribute(cands, k) {
  let lo = 0.01, hi = 0.5;
  if (poissonRun(cands, lo).length < k) hi = lo;
  for (let it = 0; it < 18 && hi - lo > 1e-4; it++) {
    const mid = (lo + hi) / 2;
    if (poissonRun(cands, mid).length >= k) lo = mid; else hi = mid;
  }
  let kept = poissonRun(cands, lo);
  if (kept.length > k) {
    // Überzählige gleichmäßig aus den inneren Linien (nicht aus Umriss und Vorderkanten) nehmen
    const soft = kept.filter((i) => !cands[i].edge);
    const pool = soft.length >= kept.length - k ? soft : kept;
    const drop = new Set(), e = kept.length - k;
    for (let q = 0; q < e; q++) drop.add(pool[Math.floor(((q + 0.5) * pool.length) / e)]);
    kept = kept.filter((i) => !drop.has(i));
  }
  while (kept.length < k) kept.push(kept[kept.length % Math.max(1, kept.length)] ?? 0);
  return { kept: kept.slice(0, k), d: lo };
}

// ---------------------------------------------------------------------------------------------------------------------
// Bauplan (Szeneneinheiten, y oben, z zum Publikum). Spannweite ±1,67, Höhe von −1,8 (Schweifspitze) bis +1,53.
// ---------------------------------------------------------------------------------------------------------------------
const SH = 0.008; // Kandidatenabstand auf den Linien (fein gegenüber dem Drohnenabstand ≈ 0,05)
const SHOULDER = [0.2, 0.32, 0.06];
const HEART = [0.0, 0.14, 0.2];
const TAIL_BASE = [0.0, -0.38, 0.06];
const byR = (a, b) => a.r - b.r;

/** Linie: dichte Kandidaten entlang einer Polylinie, t = Bogenlänge 0 … 1. */
function strand(C, pts, mk) {
  const ax = arc(pts), n = Math.max(1, Math.ceil(ax.L / SH));
  for (let i = 0; i <= n; i++) { const t = i / n; C.push(mk(ax.at(t), t)); }
  return ax;
}

/** Schmale Klinge entlang einer Mittellinie: zwei Kanten im Abstand ±w(t), die sich an Ansatz und Spitze treffen. */
function blade(C, ctrl, wAt, mk, bulge = 0.02) {
  const ax = arc(spline(ctrl, 16));
  for (const sd of [-1, 1]) {
    strand(C, poly((t) => {
      const a = ax.at(t), [tx, ty] = ax.tan(t), w = wAt(t);
      return [a[0] - ty * w * sd, a[1] + tx * w * sd, a[2] + bulge];
    }, 160), (p, t) => mk(p, t, sd));
  }
}

/** Kopf (Fläche wie bisher), Kronenfedern, Hals- und Rumpf-Stromlinien. Gibt die Rumpflinien getrennt zurück. */
function headCands(C) {
  const headFill = [];
  // --- Kopf: Greifvogelprofil (Blick nach rechts). Umriss als Kante: Nacken → Scheitel → Stirn → Schnabelfirst →
  // Hakenspitze → Unterschnabel → Kehle; Fläche als gewölbte Schädelplastik (z nach vorn), locker besetzt ---
  const outline = [
    [-0.12, 0.76], [-0.11, 0.86], [-0.04, 0.93], [0.06, 0.95], [0.15, 0.92], [0.23, 0.87], [0.29, 0.8], [0.3, 0.73],
    [0.27, 0.69], [0.24, 0.73], [0.19, 0.74], [0.12, 0.72], [0.06, 0.68],
  ];
  const headZ = (x, y) => 0.07 + 0.11 * Math.sqrt(Math.max(0, 1 - ((x - 0.03) / 0.2) ** 2 - ((y - 0.82) / 0.13) ** 2));
  const ol = arc(spline(outline, 12));
  for (let t = 0; t <= 1; t += SH / ol.L) { const [x, y] = ol.at(t); C.push({ p: [x, y, headZ(x, y) * 0.75 + 0.02], part: 'body', zone: x > 0.17 && y < 0.88 ? 'beak' : 'head', edge: true, m: 0.92 }); }
  // Auge und goldene Augen-/Wangenmaske, die nach hinten in die Krone ausläuft
  C.push({ p: [0.1, 0.85, 0.17], part: 'body', zone: 'eye', edge: true, m: 0.85 });
  const mask = arc(spline([[0.06, 0.8, 0.16], [-0.01, 0.79, 0.15], [-0.08, 0.8, 0.12]], 8));
  for (let t = 0; t <= 1; t += SH / mask.L) C.push({ p: mask.at(t), part: 'body', zone: 'mask', edge: true, m: 0.92 });
  // Schädelfläche: Punkte innerhalb des Umrisses (Strahltest), z auf der gewölbten Vorderseite
  const pg = spline(outline, 6);
  const insideHead = (x, y) => {
    let c = false;
    for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) {
      const [xi, yi] = pg[i], [xj, yj] = pg[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  for (let y = 0.68; y <= 0.96; y += 0.01) for (let x = -0.13; x <= 0.31; x += 0.01) {
    if (!insideHead(x, y)) continue;
    headFill.push({ p: [x, y, headZ(x, y)], part: 'body', zone: x > 0.18 && y < 0.86 ? 'beak' : 'head', m: 1.05, r: hash(x * 91 + y * 57) });
  }
  // --- Kronenfedern: drei getrennte Flammenklingen vom Hinterkopf: hoher S-Haken, lange Rückenfeder, Nackenfeder ---
  const plumes = [
    { c: [[-0.02, 0.92, 0.07], [-0.1, 1.02, 0.04], [-0.2, 1.12, 0.0], [-0.25, 1.24, -0.04], [-0.2, 1.34, -0.07], [-0.11, 1.38, -0.09]], w: 0.05 },
    { c: [[-0.1, 0.88, 0.05], [-0.23, 0.95, 0.0], [-0.35, 1.02, -0.05], [-0.45, 1.11, -0.09], [-0.49, 1.22, -0.12]], w: 0.05 },
    { c: [[-0.12, 0.79, 0.04], [-0.23, 0.775, 0.0], [-0.34, 0.785, -0.04], [-0.43, 0.83, -0.08], [-0.46, 0.9, -0.1]], w: 0.04 },
  ];
  plumes.forEach((pl, pi) => {
    const wAt = (t) => pl.w * Math.pow(Math.sin(Math.PI * (0.25 + 0.75 * t)), 0.9);
    blade(C, pl.c, wAt, (p, t) => ({ p, part: 'body', zone: 'crest', m: 1, meta: { cu: t, pi } }), 0.015);
  });
  C.push(...headFill.sort(byR));
}

// Rumpf: schlanker Körper mit vorgewölbter Brust; Stromlinien auf der Vorderseite (θ = 0 rechts, π links, π/2 vorn)
const PROF = [[-0.42, 0.07], [-0.3, 0.085], [-0.15, 0.11], [0.02, 0.15], [0.18, 0.172], [0.32, 0.158], [0.44, 0.112], [0.56, 0.09], [0.74, 0.088]];
function bodyW(y) {
  if (y <= PROF[0][0]) return PROF[0][1];
  for (let i = 1; i < PROF.length; i++) if (y <= PROF[i][0]) return lerp(PROF[i - 1][1], PROF[i][1], smooth((y - PROF[i - 1][0]) / (PROF[i][0] - PROF[i - 1][0])));
  return PROF[PROF.length - 1][1];
}
const bodyX = (y) => -0.025 * smooth((y - 0.45) / 0.3) + 0.012 * Math.sin((y + 0.4) * 3.2); // Hals schwingt zum Hinterkopf
const bodyZ = (y) => 0.05 + 0.07 * gauss(0, y, 0, 0.14, 1, 0.24);
/** Punkt auf der Vorderseite des Körpers bei Querlage f (−1 linke Silhouette … 0 Mitte … +1 rechte Silhouette). */
const bodyP = (y, f) => { const w = bodyW(y); return [bodyX(y) + w * f, y, bodyZ(y) + w * 0.85 * Math.sqrt(Math.max(0, 1 - f * f))]; };

function bodyCands(C) {
  const mk = (lane) => (p, t) => ({ p, part: 'body', zone: 'torso', m: 1, meta: { lane, t } });
  // Silhouette links und rechts: vom Hals bis in die Taille
  for (const lane of [2, -2]) strand(C, poly((t) => bodyP(lerp(0.74, -0.4, t), lane / 2)), mk(lane));
  // Kehllinie vorn, die sich unter dem Hals in zwei Längslinien teilt: sie folgen der Wölbung der Brust (wie Meridiane
  // auf einem Ei) und laufen in der schmalen Taille von selbst wieder zusammen
  strand(C, poly((t) => bodyP(lerp(0.64, 0.5, t), 0)), mk(0));
  for (const sd of [-1, 1]) {
    strand(C, poly((t) => { const y = lerp(0.5, -0.3, t); return bodyP(y, sd * 0.4 * smooth(t / 0.16)); }), mk(sd));
  }
}

/**
 * Schwinge (s = +1 rechts, −1 links) in Federlagen, gebaut in rechten Koordinaten und gespiegelt. Die Vorderkante ist ein
 * gewölbter Bogen; alle Federlinien sind relativ zu ihr gebaut (u = Lage entlang der Vorderkante, δ = Abstand dahinter).
 * Chordanteil c (0 Vorderkante … 1 Hinterkante) bestimmt die Wölbung in z; die Spitzen sind nach hinten gezogen.
 */
const LE_CTRL = [[0.2, 0.42], [0.36, 0.68], [0.6, 0.97], [0.9, 1.22], [1.2, 1.43], [1.48, 1.63]];
const ARM_U = 0.42; // Handgelenk auf der Vorderkante
const NS = 6; // Armschwingen
const NP = 6; // Handschwingen (zusätzlich zur Vorderkante)

function wingZ(x, y, c) {
  const u = clamp01(Math.hypot(x - SHOULDER[0], y - SHOULDER[1]) / 1.9);
  return 0.07 - 0.36 * Math.pow(u, 1.45) + 0.07 * Math.sin(Math.PI * Math.min(1, c)) * (1 - 0.55 * u) - 0.04 * c;
}

function wingCands(C, s) {
  const tag = s < 0 ? 'wingL' : 'wingR';
  const mk = (kind, cAt, extra = {}) => (p, t) => {
    const c = cAt(t);
    return { p: [s * p[0], p[1], wingZ(p[0], p[1], c)], part: tag, m: 1, edge: kind === 'le', meta: { kind, t, c, ...extra } };
  };
  const LE = arc(spline(LE_CTRL, 20));
  const leAt = (u, off = 0) => { const a = LE.at(u), [tx, ty] = LE.tan(u); return [a[0] + ty * off, a[1] - tx * off]; };

  // 1. Vorderkante: Schulter → Handgelenk → äußerste Handschwinge bis zur Spitze
  strand(C, poly((u) => leAt(u)), mk('le', () => 0, { root: leAt(ARM_U) }));
  // 2. Handschwingen: sechs lange Federn von der Hand zu weit getrennten Spitzen. Am Ansatz liegen sie gestaffelt
  //    hintereinander, nach außen fächern sie auf (δ wächst zur Spitze hin schneller); die Spitzen bilden eine schräge,
  //    nach innen zurückweichende Außenkante wie beim echten Flügel
  for (let j = 1; j <= NP; j++) {
    const u0 = ARM_U + 0.012 * j, u1 = 0.99 - 0.088 * (j - 1), d0 = 0.1 + 0.068 * (j - 1), d1 = 0.15 + 0.118 * (j - 1);
    // fächert früh auf und läuft dann parallel zur Vorderkante aus; die Spitze hebt sich leicht (Flammenspitze)
    const f = (t) => leAt(lerp(u0, u1, t), lerp(d0, d1, 1 - Math.pow(1 - t, 1.6)) - 0.035 * Math.pow(clamp01((t - 0.8) / 0.2), 2));
    strand(C, poly(f), mk('pri', (t) => lerp(d0, d1, t), { j, root: f(0) }));
  }
  // 3. Armfeld P(sa, h): h = 0 Armlinie hinter der Vorderkante, h = 1 Hinterkante der Armschwingen (unter der innersten
  //    Handschwinge endend, so schließt die Federreihe ohne Lücke an)
  const armAt = (sa) => leAt(0.03 + sa * (ARM_U - 0.03), 0.115);
  const E = leAt(ARM_U + 0.02, 0.7);
  const TE2 = arc(spline([[0.3, -0.06], [0.5, -0.17], [0.72, -0.15], [(0.72 + E[0]) / 2 + 0.05, (E[1] - 0.15) / 2 - 0.06], E], 20));
  const P = (sa, h) => { const a = armAt(sa), b = TE2.at(sa); return [lerp(a[0], b[0], h), lerp(a[1], b[1], h)]; };
  // goldene Deckfederreihe: eine Rundung je Armschwinge, die Kerben liegen genau über den Armschwingen
  const SA = (i) => (i + 0.55) / NS;
  const H0 = 0.34;
  strand(C, poly((sa) => P(sa, H0 + 0.11 * Math.pow(Math.abs(Math.sin(Math.PI * NS * (sa - 0.55 / NS))), 0.85)), 300), mk('mid', () => 0.4));
  // 4. Armschwingen: einzelne, nach hinten gezogene Federn, die aus den Kerben der Deckfederreihe hängen; die Spitzen
  //    stehen frei mit dunklem Himmel dazwischen
  for (let i = 0; i < NS; i++) {
    const a0 = P(SA(i), H0), q = i / (NS - 1);
    // Richtung dreht von fast senkrecht (am Körper) bis knapp unter die innerste Handschwinge: ein durchgehender Fächer
    const ang = lerp(-1.42, -0.98, q), len = lerp(0.36, 0.64, Math.pow(q, 0.9));
    const b = [a0[0] + len * Math.cos(ang), a0[1] + len * Math.sin(ang)];
    const dx = b[0] - a0[0], dy = b[1] - a0[1], bow = 0.08 * len;
    const cx = (a0[0] + b[0]) / 2 + (dy / len) * bow, cy = (a0[1] + b[1]) / 2 - (dx / len) * bow;
    strand(C, poly((t) => {
      const r = 1 - t;
      return [r * r * a0[0] + 2 * r * t * cx + t * t * b[0], r * r * a0[1] + 2 * r * t * cy + t * t * b[1]];
    }), mk('sec', (t) => lerp(H0, 1, t), { i, root: a0 }));
  }
  // 5. Armlinie: zweite Linie hinter der Vorderkante, gibt dem Arm Rundung und Dicke
  strand(C, poly((sa) => armAt(sa), 120), mk('cov', () => 0.12));
}

/** Schweif: sechs getrennte S-förmige Flammenfedern, die längste mit zweitem Flammenstrang, goldene Spitzen. */
const TAIL = [
  { a: -0.5, L: 0.86, z: -0.14, ph: 0.2, gold: 0.35 },
  { a: -0.26, L: 1.14, z: 0.09, ph: 1.4, gold: 0.7 },
  { a: -0.06, L: 1.42, z: -0.05, ph: 2.3, gold: 1 },
  { a: 0.12, L: 1.32, z: 0.12, ph: 0.6, gold: 1 },
  { a: 0.31, L: 1.1, z: -0.09, ph: 1.8, gold: 0.7 },
  { a: 0.52, L: 0.84, z: 0.06, ph: 2.9, gold: 0.35 },
];
function plumeAt(f, t, extra = 0) {
  const a = f.a * (0.42 + 0.75 * t); // am Ansatz eng gebündelt, nach unten öffnet sich der Fächer
  const sa = Math.sin(a), ca = Math.cos(a), s = t * f.L;
  // S-Schwung entlang der Feder, an der Spitze rollt sich die Flamme zur Mitte hin ein
  const off = 0.095 * f.L * t * Math.sin(Math.PI * 1.35 * t + f.ph) - 0.1 * Math.sign(f.a) * Math.pow(clamp01((t - 0.78) / 0.22), 2) + extra;
  return [TAIL_BASE[0] + 0.15 * Math.sin(f.a) + s * sa + ca * off, TAIL_BASE[1] - s * ca + sa * off, TAIL_BASE[2] + f.z * Math.pow(t, 0.8)];
}
function tailCands(C) {
  TAIL.forEach((f, fi) => {
    const mk = (strandNo, t0) => (p, t) => ({ p, part: 'tail', m: 1, meta: { t: lerp(t0, 1, t), fi, gold: f.gold, strand: strandNo } });
    const t0 = 0.03 + 0.48 * Math.abs(f.a); // die äußeren Federn setzen tiefer an, der Ansatz bleibt luftig
    strand(C, poly((t) => plumeAt(f, lerp(t0, 1, t))), mk(0, t0));
    if (f.L > 1.4) {
      // zweiter Strang: löst sich ab 40 % vom Hauptstrang und trifft ihn an der Spitze wieder (Flammenzunge)
      strand(C, poly((t) => plumeAt(f, lerp(0.4, 1, t), 0.11 * Math.pow(Math.sin(Math.PI * t), 0.8))), mk(1, 0.4));
    }
  });
}
// ---------------------------------------------------------------------------------------------------------------------
// Farben und Montage
// ---------------------------------------------------------------------------------------------------------------------
function colorOf(c) {
  const [x, y, z] = c.p, m = c.meta || {};
  if (c.part === 'body') {
    switch (c.zone) {
      case 'eye': return EYE_GOLD;
      case 'beak': return mix(AMBER, GOLD, 0.45);
      case 'mask': return GOLD;
      case 'head': {
        const glow = gauss(x, y, 0.06, 0.81, 0.08, 0.05) * (z > 0.08 ? 1 : 0.3); // Wärme um Auge und Maske
        return mix(mix(RED, FLAME, 0.2), AMBER, Math.min(0.7, glow));
      }
      case 'crest': return mix(RED, m.pi === 0 ? GOLD : AMBER, smooth((m.cu - 0.5) / 0.5) * 0.8);
      default: {
        // Rumpf: tiefes Rot an der Silhouette, goldener Glutkern in der Brust auf den inneren Linien
        const core = gauss(x, y, HEART[0], HEART[1], 0.11, 0.13) * (Math.abs(m.lane) < 2 ? 1 : 0.35);
        const base = mix(CRIMSON, RED, 0.3 + 0.7 * clamp01((y + 0.4) / 0.9));
        return core > 0.6 ? mix(AMBER, GOLD, (core - 0.6) / 0.4) : mix(base, FLAME, core / 0.6);
      }
    }
  }
  if (c.part === 'tail') {
    const t = m.t ?? 0;
    const base = t < 0.3 ? mix(CRIMSON, RED, t / 0.3) : mix(RED, FLAME, smooth((t - 0.45) / 0.4) * 0.5);
    const tip = smooth((t - 0.66) / 0.28) * m.gold;
    return mix(base, tip > 0.55 ? GOLD : AMBER, Math.min(1, tip * 1.15));
  }
  // Schwingen
  const t = m.t ?? 0;
  switch (m.kind) {
    case 'le': return t > 0.86 ? mix(FLAME, GOLD, smooth((t - 0.86) / 0.14)) : mix(RED, FLAME, smooth((t - 0.45) / 0.4) * 0.6);
    case 'cov': return mix(CRIMSON, RED, t);
    case 'mid': return m.tier === 1 ? mix(AMBER, GOLD, 0.35 + 0.5 * t) : mix(FLAME, GOLD, 0.25 + 0.55 * smooth(t));
    case 'sec': return t > 0.72 ? mix(RED, AMBER, smooth((t - 0.72) / 0.28) * (m.i >= 2 && m.i <= 4 ? 0.85 : 0.45)) : mix(CRIMSON, RED, t / 0.72);
    default: { // Handschwingen: Rot, Flammenband in der Mitte, goldene Spitzen außen
      const tipGold = smooth((t - 0.7) / 0.3) * (m.j <= 3 ? 1 : 0.55);
      const band = 0.45 * gauss(t, 0, 0.45, 0, 0.16, 1);
      return mix(mix(RED, FLAME, band), tipGold > 0.5 ? GOLD : AMBER, Math.min(1, tipGold * 1.2));
    }
  }
}

const built = new Map();
function buildPhoenix(k) {
  if (built.has(k)) return built.get(k);
  const C = [];
  headCands(C);
  wingCands(C, 1);
  wingCands(C, -1);
  bodyCands(C);
  tailCands(C);
  const { kept } = distribute(C, k);

  const ORDER = ['body', 'wingL', 'wingR', 'tail'];
  const groups = ORDER.map((name) => kept.map((i) => C[i]).filter((c) => c.part === name));
  const flat = groups.flat();
  const O_WL = groups[0].length, O_WR = O_WL + groups[1].length, O_TA = O_WR + groups[2].length;
  const base = flat.map((c) => c.p);
  const cols = flat.map(colorOf);
  // Bewegungs- und Lichtdaten je Drohne
  const info = flat.map((c) => {
    const m = c.meta || {};
    if (c.part === 'tail') return { t: m.t, fi: m.fi };
    if (c.part === 'body') {
      const glowZone = c.zone === 'eye' || c.zone === 'mask';
      return { cu: c.zone === 'crest' ? m.cu : 0, pi: m.pi ?? 0, zone: c.zone, d: Math.hypot(c.p[0] - HEART[0], c.p[1] - HEART[1]), glowZone };
    }
    return {
      kind: m.kind, t: m.t, c: m.c, j: m.j ?? m.i ?? 0, bx: m.root?.[0] ?? 0, by: m.root?.[1] ?? 0,
      rad: Math.hypot(Math.abs(c.p[0]) - SHOULDER[0], c.p[1] - SHOULDER[1]),
      g: m.kind === 'mid' ? 1.12 : m.kind === 'pri' && m.t > 0.75 ? 1.08 : 1,
    };
  });
  const M = { base, cols, info, O_WL, O_WR, O_TA };
  built.set(k, M);
  return M;
}

// ---------------------------------------------------------------------------------------------------------------------
// Bewegung
// ---------------------------------------------------------------------------------------------------------------------
/**
 * Elastischer Flügelschlag mit Federwellen-Verzögerung: die Schulter führt, der Mittelflügel folgt, die Hand peitscht
 * deutlich nach und wölbt sich in z. spread < 1 legt die Schwinge an, liftBias hebt sie (Aufstieg).
 */
function flapWing(p, s, phase, amp, spread, liftBias, o) {
  const S0 = s * SHOULDER[0];
  const dx = (p[0] - S0) * spread, dy = p[1] - SHOULDER[1], dz = p[2] - SHOULDER[2];
  const u = clamp01(Math.hypot(dx, dy) / 1.9);
  const waveAng = amp * Math.sin(phase - u * 0.85);
  const tipFlex = amp * 0.42 * u * u * Math.sin(phase - u * 1.55);
  const a = s * ((liftBias + waveAng) * (0.32 + 0.68 * u) + tipFlex);
  const c = Math.cos(a), sn = Math.sin(a);
  const zBillow = -0.1 * (amp / 0.19) * u * Math.cos(phase - u * 0.85) - 0.09 * (1 - spread) * u;
  o[0] = S0 + dx * c - dy * sn;
  o[1] = SHOULDER[1] + dx * sn + dy * c;
  o[2] = SHOULDER[2] + dz + zBillow;
  return o;
}

/** Federspiel vor dem Schlag: Handschwingen fächern im Abschlag auf und federn einzeln nach (Peitsche zur Spitze),
 * die Hinterkante der Armschwingen schwingt in der Tiefe nach. Arbeitet in Szenenkoordinaten (s = Seite). */
function featherFlex(p, q, s, ph, amp, o) {
  o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
  if (q.kind === 'pri' || (q.kind === 'le' && q.t > 0.42)) {
    // Vorderkante jenseits des Handgelenks = äußerste Handschwinge (j = 0), Wurzel am Handgelenk
    const t = q.kind === 'le' ? (q.t - 0.42) / 0.58 : q.t, fan = (q.j - 3) / 3;
    const a = s * (amp * (0.15 * fan * Math.sin(ph - 0.7) - 0.3 * t * t * Math.sin(ph - 1.5 - 0.14 * q.j)));
    const bx = s * q.bx, dx = p[0] - bx, dy = p[1] - q.by, c = Math.cos(a), sn = Math.sin(a);
    o[0] = bx + dx * c - dy * sn;
    o[1] = q.by + dx * sn + dy * c;
    o[2] = p[2] - 0.05 * t * Math.cos(ph - 1.3 - 0.12 * q.j);
  } else if (q.kind === 'sec') {
    o[2] = p[2] - 0.06 * q.t * Math.cos(ph - 1.1 - 0.1 * q.j);
  }
  return o;
}

/** Glutwelle, die vom Brustkern nach außen durch Schwingen und Schweif zieht (Basis + weicher Puls, ohne harte Kante). */
function fireWave(dist, t, speed = 0.62, span = 2.8, base = 1, boost = 0.5) {
  const head = ((t * speed) % (span + 0.9)) - 0.45;
  const d = dist - head;
  const w = d < 0 ? 0.42 : 0.16;
  return base + boost * Math.exp(-((d / w) ** 2));
}

const HOLD_3D = 13.2;
const FLAP_PERIOD = 4.4;
const FLAP_AMP = 0.27;
const YAW_PERIOD = 13.2;
const YAW_AMP = 0.3;
const PH0 = 0.56;

/** Schweiffeder in Bewegung: laufende S-Welle entlang der Feder und Fächeratmung im Takt des Flügelschlags. */
function tailFlow(p, q, ph, lift, o) {
  const f = TAIL[q.fi], u = q.t, w = Math.pow(u, 1.25);
  const wave = 0.085 * w * Math.sin(ph - u * 3.4 + f.ph * 0.6);
  const breath = 1 + 0.07 * Math.sin(ph - 0.9) * u;
  const ca = Math.cos(f.a), sa = Math.sin(f.a);
  o[0] = TAIL_BASE[0] + (p[0] - TAIL_BASE[0]) * breath + ca * wave;
  o[1] = p[1] + lift + sa * wave + 0.02 * u * Math.cos(ph - u * 2.2);
  o[2] = p[2] + 0.07 * w * Math.cos(ph - u * 2.9 + f.ph * 0.7);
  return o;
}

/** Eine Pose des fliegenden Phönix (Flügelschlag, Auftrieb, Krone, Schweifwelle). */
function makeFlight(M, liftBase) {
  const { base, info, O_WL, O_WR, O_TA } = M;
  const tmp = [0, 0, 0];
  return (j, t, o) => {
    const ph = PH0 + (t * TAU) / FLAP_PERIOD;
    const lift = liftBase - 0.055 * Math.sin(ph - 0.32);
    const p = base[j], q = info[j];
    if (j < O_WL) {
      const cu = q.cu;
      // Hals und Kopf gehen im Schlag leicht mit (Atem des Vogels), die Krone züngelt
      const nod = 0.012 * smooth((p[1] - 0.3) / 0.5) * Math.sin(ph - 0.9);
      if (cu > 0) {
        const w = cu * cu, dir = q.pi === 0 ? 1 : 0.8;
        o[0] = p[0] + 0.04 * w * dir * Math.sin(ph - cu * 1.3);
        o[1] = p[1] + lift + nod + 0.028 * w * Math.cos(ph - cu * 1.1);
        o[2] = p[2] + 0.03 * w * Math.sin(ph - cu * 1.5);
      } else {
        o[0] = p[0]; o[1] = p[1] + lift + nod; o[2] = p[2];
      }
    } else if (j < O_TA) {
      const s = j < O_WR ? -1 : 1;
      featherFlex(p, q, s, ph, FLAP_AMP, tmp);
      flapWing(tmp, s, ph, FLAP_AMP, 1.0, 0.0, o);
      o[1] += lift;
    } else {
      tailFlow(p, q, ph, lift, o);
    }
    yaw(o, YAW_AMP * Math.sin((t * TAU) / YAW_PERIOD));
    pitch(o, 0.07);
    return o;
  };
}

/** Licht: Grundhelligkeit 1, darüber die Glutwelle (Werte > 1 leuchten im Konfigurator zusätzlich auf). Die Welle startet
 * im Brustkern und läuft über die Schultern in die Schwingen und über die Taille in den Schweif. */
function makeLight(M) {
  const { info, O_WL, O_TA } = M;
  return (j, T, boost = 0.5) => {
    const q = info[j];
    if (j < O_WL) {
      if (q.zone === 'eye') return 1.45;
      if (q.zone === 'mask') return 1.2 + 0.08 * Math.sin(T * 1.6);
      if (q.zone === 'beak' || q.zone === 'head') return 1.0;
      if (q.zone === 'crest') return fireWave(0.75 + q.cu * 0.6, T, 0.62, 2.8, 1.02, boost * 0.9);
      // Brustkern: eigener ruhiger Herzschlag plus die ausgehende Welle
      const heart = 0.22 * Math.exp(-((q.d / 0.2) ** 2)) * (0.6 + 0.4 * Math.sin(T * 1.43 - 0.4));
      return fireWave(q.d, T, 0.62, 2.8, 1 + heart, boost);
    }
    if (j < O_TA) return fireWave(0.27 + q.rad, T, 0.62, 2.8, q.g, boost);
    const f = TAIL[q.fi];
    return fireWave(0.52 + q.t * f.L, T, 0.62, 2.8, 1, boost);
  };
}

const groupsOf = (M, litPts, rest) => [
  part('koerper', litPts.slice(0, M.O_WL), { rigid: true }),
  part('fluegelL', litPts.slice(M.O_WL, M.O_WR), { rigid: true }),
  part('fluegelR', litPts.slice(M.O_WR, M.O_TA), { rigid: true }),
  part('schweif', litPts.slice(M.O_TA), { rigid: true }),
  ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
];

// ---------------------------------------------------------------------------------------------------------------------
// 3D: majestätischer Schwingenflug
// ---------------------------------------------------------------------------------------------------------------------
function phoenix3d(n, caption) {
  const k = Math.min(n, CAP);
  const M = buildPhoenix(k);
  const pose = makeFlight(M, 0);
  const light = makeLight(M);
  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...M.cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 0.55, 1.1, 1.65, 2.2, 2.75, 3.3, 3.85, 6.6, 9.9, HOLD_3D]
    .flatMap((t) => at(t).map((p) => p.slice(0, 3)))
    .filter((_, i) => i % 2 === 0);

  return {
    beats: [{
      ...act(groupsOf(M, litPts, rest), {
        caption: caption || 'Phönix im majestätischen Feuerflug',
        hold: HOLD_3D,
        live: (b, j, t, o) => {
          if (j >= k) {
            const q = rest[j - k];
            o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0;
            return;
          }
          pose(j, t, o);
          o[3] = light(j, t);
        },
      }),
      fitPts,
      drones: k,
      shimmer: false,
    }],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D+ Geschichte: Aufstieg mit angelegten Schwingen → Entfalten → voller Schwingenflug (nahtlos)
// ---------------------------------------------------------------------------------------------------------------------
const H0 = 4.4;
const H1 = 4.8;
const H2 = 8.8; // zwei volle Flügelschläge

function phoenixStory(n, caption) {
  const k = Math.min(n, CAP);
  const M = buildPhoenix(k);
  const { base, O_WL, O_WR, O_TA } = M;
  const pose2 = makeFlight(M, 0.04);
  const light = makeLight(M);
  const p2Start = Array.from({ length: k }, (_, j) => pose2(j, 0, [0, 0, 0]));

  const risePose = (j, liftY, spread, liftBias, yawAng, o) => {
    const p = base[j];
    if (j < O_WL) {
      o[0] = p[0]; o[1] = p[1] + liftY; o[2] = p[2];
    } else if (j < O_TA) {
      flapWing(p, j < O_WR ? -1 : 1, 0, 0, spread, liftBias, o);
      o[1] += liftY;
    } else {
      o[0] = p[0] * (0.86 + 0.14 * spread);
      o[1] = p[1] + liftY;
      o[2] = p[2];
    }
    yaw(o, yawAng);
    pitch(o, 0.07);
    return o;
  };
  const p0Start = Array.from({ length: k }, (_, j) => risePose(j, -0.2, 0.8, 0.18, -0.22, [0, 0, 0]));
  const p1Start = Array.from({ length: k }, (_, j) => risePose(j, -0.04, 0.9, 0.09, -0.11, [0, 0, 0]));
  const blend = (A, B, H) => (j, t, o) => {
    const u = ease(t / H), a = A[j], b = B[j];
    o[0] = lerp(a[0], b[0], u); o[1] = lerp(a[1], b[1], u); o[2] = lerp(a[2], b[2], u);
    return o;
  };
  const poses = [blend(p0Start, p1Start, H0), blend(p1Start, p2Start, H1), pose2];
  const holds = [H0, H1, H2];
  const offsets = [0, H0, H0 + H1];
  const sampleAt = (fn, t) => Array.from({ length: k }, (_, j) => [...fn(j, t, [0, 0, 0]), ...M.cols[j]]);

  const fitPts = [
    ...sampleAt(poses[0], 0), ...sampleAt(poses[0], H0),
    ...sampleAt(poses[1], H1 * 0.5), ...sampleAt(poses[1], H1),
    ...sampleAt(pose2, FLAP_PERIOD * 0.25), ...sampleAt(pose2, FLAP_PERIOD * 0.5), ...sampleAt(pose2, FLAP_PERIOD * 0.75),
    ...sampleAt(pose2, YAW_PERIOD * 0.25),
  ].map((p) => p.slice(0, 3)).filter((_, i) => i % 3 === 0);

  const baseRest = n > k ? reserve(n - k, sampleAt(poses[0], 0)) : [];
  const cap = caption || 'Phönix erhebt sich und entfaltet seine Schwingen';

  const beats = poses.map((poseFn, idx) => {
    const litPts = sampleAt(poseFn, 0);
    const rest = baseRest.map((p) => p.slice());
    return {
      ...act(groupsOf(M, litPts, rest), {
        caption: cap,
        hold: holds[idx],
        live: (b, j, t, o) => {
          if (j >= k) {
            const q = rest[j - k];
            o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0;
            return;
          }
          poseFn(j, t, o);
          o[3] = light(j, offsets[idx] + Math.max(0, t), idx === 1 ? 0.56 : 0.5);
        },
      }),
      ...(idx > 0 ? { seamless: true } : {}),
      fitPts,
      drones: k,
      shimmer: false,
    };
  });
  return { beats };
}

export const builders = { phoenix3d, phoenixStory };
