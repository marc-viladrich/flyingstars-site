// Geriggter Sprung der PUMA-Katze nach der echten Show über dem Borussia-Park (public/media/video/puma-v1.mp4).
// Runde 8 (Marc, 14.12.2026: „Der Puma von der PUMA-Show macht so einen Sprung … lass uns diesen Sprung genauer
// analysieren und dann auch direkt im Konfigurator-Teaser und im Logo-Konfigurator einbauen.“):
// - Videoanalyse (f131–f168, 5,20–6,68 s, statische Kamera, 1,48 s im Zeitraffer): drei Phasen ohne Landung:
//     1. Stand / Sammeln (f131–f137, 0,24 s ≈ 16 %): aufrecht stehende Katze auf gemeinsamer Bodenlinie (alle vier
//        Pfoten auf einer Höhe), Hals aufgerichtet, Kopf oben mit Schnauze nach vorn, Rücken leicht nach hinten
//        abfallend, gerade senkrechte Vorder- und Hinterbeine, Schwanz tief fast waagerecht nach hinten.
//     2. Absprung / Abstoß (f138–f149, 0,44 s ≈ 30 %): Figur steigt diagonal nach vorn-oben (~45°), Brust hebt sich,
//        Vorderbeine heben ab und ziehen kurz an, Hinterbeine drücken sich lang ab, Schwanz peitscht hoch.
//     3. Streckung / Flug (f150–f168, 0,72 s ≈ 54 %): diagonaler Gleitflug nach vorn-oben in die klassische PUMA-Logo-Pose
//        (Vorderbeine und Kopf weit nach vorn, Rücken geschwungen, Hinterbeine lang zurück, Schwanz steil auf ~55°–60°).
// - Umsetzung als hierarchisches 11-Knochen-2D-Rig (effects/rig2d.js, Linear Blend Skinning) direkt auf den exakten
//   96 Kundenlogo-Punkten, kombiniert mit ankergeführter Kontur-Nachverteilung für gleichmäßigen Drohnenabstand an
//   stark gebeugten/gestreckten Gelenken (nur während der Bewegung aktiv; Farben bleiben an ihren Körperregionen).
//   Vor und nach dem Sprung sowie unter prefers-reduced-motion steht bitgenau das unveränderte PUMA-Logo.
//   Gemeinsame Funktion für Teaser (show-teaser.js) und Logo-Modus (show-configurator.js).
import { pose, skin, clamp01, sstep } from './effects/rig2d.js';

/** Gesamte Haltezeit des PUMA-Beats in Show-Uhr-Sekunden (Teaser 3,4× ≈ 3,2 s, Logo-Modus 2× ≈ 5,4 s). */
export const PUMA_JUMP_HOLD = 10.8;

// Zeitfenster in Show-Uhr-Sekunden:
// 0,00–2,70 s: Vorstand (exaktes Logo, nahtlose Übergabe nach Umbau/Anflug). Lead-Abnahme Runde 8: Ein angehaltenes Bild
//              zeigt seine Eigenbewegung bei 2,5 s (show-field.js, settle: „ruhiger, fertig geformter Moment“), etwa nach
//              einem Klick auf „PUMA“ im Logo-Schaufenster. Darum steht bis dahin das Kundenlogo, nicht eine Zwischenpose,
//              und Weiterspielen läuft ohne Sprung in den Sprung hinein.
// 2,70–4,40 s: sanftes Zurücksammeln in die aufrechte Standpose auf gemeinsamer Bodenlinie
// 4,40–9,40 s: eigentlicher 3-Phasen-Sprung (5,00 s Show-Uhr ≈ 1,47 s im Teaser bei 3,4×, wie 1,48 s im Showreel)
// 9,40–10,80 s: Nachstand (exaktes Logo)
const T_PRE = 2.70;
const T_STAND = 4.40;
const T_LAUNCH = 5.20; // +0,80 s = 16 % von 5,00 s (Stand / Sammeln)
const T_STRETCH = 6.70; // +1,50 s = 30 % von 5,00 s (Absprung / Abstoß)
const T_MID = 7.95; // Streckung 1 → 2
const T_PEAK = 9.40; // +2,70 s = 54 % von 5,00 s (Streckung / Flug in die exakte Logo-Pose)

/** Die drei gemessenen Sprungphasen aus puma-v1.mp4 (f131–f168) mit ihren Show-Uhr-Grenzen. */
export const PUMA_JUMP_PHASES = [
  { id: 'stand', label: 'Stand / Sammeln', from: T_STAND, to: T_LAUNCH, share: 0.16, video: 'f131–f137 (0,24 s)' },
  { id: 'absprung', label: 'Absprung / Abstoß', from: T_LAUNCH, to: T_STRETCH, share: 0.30, video: 'f138–f149 (0,44 s)' },
  { id: 'streckung', label: 'Streckung / Flug', from: T_STRETCH, to: T_PEAK, share: 0.54, video: 'f150–f168 (0,72 s)' },
];

// Hierarchisches 2D-Skelett im Rahmen des PUMA-Logos (y nach oben, Katze blickt/springt nach links).
// Vorzeichenkonvention (mathematisch positiv = gegen den Uhrzeigersinn):
//   Rumpf/Brust/Hals/Kopf/Vorderbeine (nach links): +a neigt nach unten, −a richtet nach oben auf.
//   Hinterbeine (nach rechts-unten): −a schwingt vor unter die Hüfte (senkrecht), +a streckt zurück.
//   Schwanz (nach rechts-oben): −a senkt Richtung Waagerechte, +a peitscht steiler hoch.
const BONES = [
  { name: 'root', parent: null, at: [0.30, 0.08] },
  { name: 'spine', parent: 'root', at: [0.06, 0.14] },
  { name: 'chest', parent: 'spine', at: [-0.36, 0.36] },
  { name: 'neck', parent: 'chest', at: [-0.58, 0.48] },
  { name: 'head', parent: 'neck', at: [-0.72, 0.56] },
  { name: 'frontUpper', parent: 'chest', at: [-0.56, 0.32] },
  { name: 'frontLower', parent: 'frontUpper', at: [-0.76, 0.30] },
  { name: 'hindUpper', parent: 'root', at: [0.35, 0.05] },
  { name: 'hindLower', parent: 'hindUpper', at: [0.47, -0.34] },
  { name: 'tailBase', parent: 'root', at: [0.49, 0.17] },
  { name: 'tailTip', parent: 'tailBase', at: [0.71, 0.47] },
];

// Geschlossener Konturzug der 96 PUMA-Logo-Punkte im Uhrzeigersinn (Ohren → Rücken → Schwanz → Hinterbein → Bauch →
// Vorderbeine → Kehle → Kopf). Für gleichmäßigen Punktabstand an stark gedehnten/gestauchten Gelenken.
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => a + k);
const PUMA_LOOP = [
  9, 10, 11, 12,
  ...range(59, 95),
  0, ...range(13, 23), 1, 24, 25, 26, 2, ...range(27, 43),
  3, ...range(44, 48), 4, 5, ...range(49, 53),
  6, 7, 54, 55, 56, 8, 57, 58,
];
// Anatomische Ankerpunkte entlang des Konturzugs: halten die Farben exakt auf ihren Körperregionen
// (Ohren 9/11, Nacken 12, Schwanzansatz 74/95, Schwanzspitze 85, Hinterpfote 1, Leiste 35, Achsel 3, Vorderpfote 50, Kehle 7, Nase 8).
const ANCHORS = new Set([9, 11, 12, 74, 85, 95, 1, 35, 3, 50, 7, 8]);
const ANCHOR_CHAINS = (() => {
  const pos = PUMA_LOOP.map((id, k) => (ANCHORS.has(id) ? k : -1)).filter((k) => k >= 0);
  return pos.map((a, s) => {
    const b = pos[(s + 1) % pos.length], chain = [];
    for (let k = a; ; k = (k + 1) % PUMA_LOOP.length) { chain.push(PUMA_LOOP[k]); if (k === b) break; }
    return chain;
  }).filter((c) => c.length > 2);
})();

const ZERO_POSE = {
  tx: 0, ty: 0, root: 0,
  spine: 0, spineSx: 1,
  chest: 0,
  neck: 0, neckTx: 0, neckTy: 0,
  head: 0,
  frontUpper: 0, frontLower: 0, frontSx: 1, frontSy: 1, frontTx: 0, frontTy: 0,
  hindUpper: 0, hindLower: 0, hindSy: 1,
  tailBase: 0, tailTip: 0, tailS: 1,
  eq: 0,
};

// Phase 1 (f133): Aufrechte Standpose auf vier Pfoten (gemeinsame Bodenlinie y ≈ −0,78 innerhalb der Logo-Hüllbox)
const P_STAND = {
  tx: 0.05, ty: -0.15,
  root: 0.0,
  spine: 0.14,        // Rücken leicht nach hinten abfallend
  spineSx: 0.88,      // kompakter Stand-Rumpf (Hüllbox bleibt klein, klarer Vorwärtssprung beim Strecken)
  chest: -0.06,
  neck: -0.40,        // Hals steil aufgerichtet
  neckTx: 0.06, neckTy: 0.01,
  head: 0.25,         // Kopf waagerecht auf dem Hals, Schnauze nach vorn
  frontUpper: 1.50,   // gerade senkrechte Vorderbeine bis zur Bodenlinie
  frontLower: -0.02,
  frontSx: 1.96,
  frontSy: 1.12,
  frontTx: -0.04, frontTy: -0.02,
  hindUpper: -0.44,   // Hinterbeine senkrecht unter der Hüfte auf derselben Bodenlinie
  hindLower: -0.02,
  hindSy: 0.73,
  tailBase: -1.00,    // Schwanz tief, fast waagerecht nach hinten
  tailTip: 0.16,      // sanfte Spitzenwelle statt steilem Winkel
  tailS: 0.76,
  eq: 0.85,
};

// Kurzes Sammeln / Anspannen am Ende von Phase 1 (f137)
const P_GATHER = {
  ...P_STAND,
  tx: P_STAND.tx + 0.01, ty: P_STAND.ty - 0.015,
  spine: P_STAND.spine + 0.02,
  frontUpper: P_STAND.frontUpper - 0.05,
  frontSx: 1.88,
  hindUpper: P_STAND.hindUpper - 0.03,
  hindLower: 0.03,
  tailBase: P_STAND.tailBase + 0.10,
  eq: 0.85,
};

// Phase 2 (f141–f149): Absprung / Abstoß — Brust steigt, Vorderbeine heben an, Hinterbeine stoßen ab, Schwanz peitscht hoch
const P_PUSH = {
  tx: 0.02, ty: -0.06,
  root: 0.0,
  spine: 0.05,
  spineSx: 0.94,
  chest: -0.04,
  neck: -0.16,
  neckTx: 0.02, neckTy: 0.01,
  head: 0.10,
  frontUpper: 1.04,
  frontLower: 0.18,
  frontSx: 1.32,
  frontSy: 1.04,
  frontTx: -0.02, frontTy: 0.0,
  hindUpper: -0.12,
  hindLower: 0.02,
  hindSy: 0.92,
  tailBase: -0.48,
  tailTip: -0.10,
  tailS: 0.90,
  eq: 0.55,
};

// Phase 3a (f153–f157): Streckung 1 — Vorderbeine schwingen weit nach vorn, Flugbahn diagonal nach oben-links
const P_MID = {
  tx: 0.005, ty: -0.01,
  root: 0.0,
  spine: 0.01,
  spineSx: 0.98,
  chest: -0.01,
  neck: -0.04,
  neckTx: 0, neckTy: 0,
  head: 0.02,
  frontUpper: 0.40,
  frontLower: 0.05,
  frontSx: 1.06,
  frontSy: 1.01,
  frontTx: 0, frontTy: 0,
  hindUpper: 0.02,
  hindLower: -0.01,
  hindSy: 0.99,
  tailBase: -0.15,
  tailTip: -0.04,
  tailS: 0.98,
  eq: 0.25,
};

const POSE_KEYS = Object.keys(ZERO_POSE);
/** Smootherstep: Geschwindigkeit und Beschleunigung an den Phasengrenzen sind null (kein Ruck, physikalisch glatt). */
const smoother = (u) => { const x = clamp01(u); return x * x * x * (x * (x * 6 - 15) + 10); };

function mixPose(a, b, u) {
  const e = smoother(u), out = {};
  for (const k of POSE_KEYS) out[k] = a[k] + (b[k] - a[k]) * e;
  return out;
}

/** Gelenkparameter zur Show-Uhr-Zeit t. Außerhalb des Sprungfensters exakt die Ruhepose (alle Winkel 0). */
function poseParamsAt(t) {
  if (t <= T_PRE || t >= T_PEAK) return ZERO_POSE;
  if (t < T_STAND) return mixPose(ZERO_POSE, P_STAND, (t - T_PRE) / (T_STAND - T_PRE));
  if (t < T_LAUNCH) return mixPose(P_STAND, P_GATHER, (t - T_STAND) / (T_LAUNCH - T_STAND));
  if (t < T_STRETCH) return mixPose(P_GATHER, P_PUSH, (t - T_LAUNCH) / (T_STRETCH - T_LAUNCH));
  if (t < T_MID) return mixPose(P_PUSH, P_MID, (t - T_STRETCH) / (T_MID - T_STRETCH));
  return mixPose(P_MID, ZERO_POSE, (t - T_MID) / (T_PEAK - T_MID));
}

function matricesFor(P) {
  return pose(BONES, (name) => {
    if (name === 'root') return { a: P.root, tx: P.tx, ty: P.ty };
    if (name === 'spine') return { a: P.spine, sx: P.spineSx };
    if (name === 'neck') return { a: P.neck, tx: P.neckTx, ty: P.neckTy };
    if (name === 'frontUpper') return { a: P.frontUpper, sx: P.frontSx, sy: P.frontSy, tx: P.frontTx, ty: P.frontTy };
    if (name === 'hindUpper') return { a: P.hindUpper, sy: P.hindSy };
    if (name === 'tailBase') return { a: P.tailBase, sx: P.tailS, sy: P.tailS };
    return { a: P[name] ?? 0 };
  });
}

/**
 * Anatomische Skinning-Bindung eines Konturpunkts (x, y) im PUMA-Logo-Rahmen.
 * Trennt sauber über die Luftspalte zwischen Kiefer/Vorderpfote (y = 0,425) und Schwanz/Hinterbein (y = 0,105),
 * damit beim großen Ausschlag der Gliedmaßen kein Nachbarteil mitgezogen wird; entlang echter Gelenke weich gemischt.
 */
function bindPumaPoint(x, y) {
  if (x >= 0.45 && y >= 0.105) {
    const s = clamp01(((x - 0.49) * 0.65 + (y - 0.16) * 0.76) / 0.78);
    if (s < 0.22) { const w = sstep(s / 0.22); return { b: ['root', 'tailBase'], w: [1 - w, w] }; }
    const w = sstep((s - 0.28) / 0.46);
    return { b: ['tailBase', 'tailTip'], w: [1 - w, w] };
  }
  if (y <= 0.095 && x >= 0.14) {
    const d = clamp01((0.06 - y) / 0.84);
    if (d < 0.24) { const w = sstep(d / 0.24); return { b: ['root', 'hindUpper'], w: [1 - w, w] }; }
    const w = sstep((d - 0.38) / 0.32);
    return { b: ['hindUpper', 'hindLower'], w: [1 - w, w] };
  }
  if (x <= -0.58 && y >= 0.425) {
    if (y < 0.465 && x > -0.78) return { b: ['neck', 'head', 'frontUpper'], w: [0.45, 0.35, 0.20] };
    const u = clamp01((-0.58 - x) / 0.18);
    if (u < 0.40) { const w = sstep(u / 0.40); return { b: ['chest', 'neck'], w: [1 - w, w] }; }
    const w = sstep((u - 0.40) / 0.45);
    return { b: ['neck', 'head'], w: [1 - w, w] };
  }
  if (x <= -0.44 && y <= 0.425) {
    const u = clamp01((-0.44 - x) / 0.56);
    if (u < 0.26) { const w = sstep(u / 0.26); return { b: ['chest', 'frontUpper'], w: [1 - w, w] }; }
    const w = sstep((u - 0.46) / 0.34);
    return { b: ['frontUpper', 'frontLower'], w: [1 - w, w] };
  }
  const t = clamp01((0.40 - x) / 0.88);
  if (t < 0.5) { const w = sstep(t / 0.5); return { b: ['root', 'spine'], w: [1 - w, w] }; }
  const w = sstep((t - 0.5) / 0.5);
  return { b: ['spine', 'chest'], w: [1 - w, w] };
}

/** Verteilte Nachrelaxation entlang der anatomischen Teilketten (gleichmäßiger Punktabstand an gebeugten Gelenken). */
function equalizeChains(rawX, rawY, outX, outY, w) {
  outX.set(rawX);
  outY.set(rawY);
  if (w <= 1e-6) return;
  for (const chain of ANCHOR_CHAINS) {
    const m = chain.length;
    const cum = new Float64Array(m);
    for (let i = 1; i < m; i++) {
      const a = chain[i - 1], b = chain[i];
      cum[i] = cum[i - 1] + Math.hypot(rawX[b] - rawX[a], rawY[b] - rawY[a]);
    }
    const L = cum[m - 1];
    if (L < 1e-6) continue;
    let seg = 1;
    for (let i = 1; i < m - 1; i++) {
      const target = (L * i) / (m - 1);
      while (seg < m - 1 && cum[seg] < target) seg++;
      const d = cum[seg] - cum[seg - 1] || 1e-9;
      const u = (target - cum[seg - 1]) / d;
      const a = chain[seg - 1], b = chain[seg], id = chain[i];
      outX[id] = rawX[id] + (rawX[a] + (rawX[b] - rawX[a]) * u - rawX[id]) * w;
      outY[id] = rawY[id] + (rawY[a] + (rawY[b] - rawY[a]) * u - rawY[id]) * w;
    }
  }
}

const defaultReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Gemeinsame Sprung-Animation des PUMA-Showcase-Logos für Teaser (show-teaser.js) und Logo-Modus (show-configurator.js).
 * pts: dekodierte Logo-Punkte [x, y, z, r, g, b] (y nach oben).
 * Liefert { hold, phases, fitPts, live, poseAt, bones }.
 */
export function pumaJump(pts, { reducedMotion = defaultReducedMotion } = {}) {
  const rigged = pts.map(([x, y]) => ({ x, y, ...bindPumaPoint(x, y) }));
  const n = rigged.length;
  const hasLoop = n === PUMA_LOOP.length;
  const rawX = new Float64Array(n), rawY = new Float64Array(n);
  const outX = new Float64Array(n), outY = new Float64Array(n);
  const tmp = [0, 0];
  let cachedT = NaN;

  function computeFrame(t) {
    const P = poseParamsAt(t);
    const M = matricesFor(P);
    for (let j = 0; j < n; j++) {
      skin(M, rigged[j], tmp);
      rawX[j] = tmp[0];
      rawY[j] = tmp[1];
    }
    if (hasLoop && P.eq > 1e-6) equalizeChains(rawX, rawY, outX, outY, P.eq);
    else { outX.set(rawX); outY.set(rawY); }
    cachedT = t;
  }

  const live = (_b, j, t, o) => {
    if (j < 0 || j >= n || t <= T_PRE || t >= T_PEAK || reducedMotion()) return;
    if (t !== cachedT) computeFrame(t);
    o[0] = outX[j];
    o[1] = outY[j];
  };

  // Einpassung über die gesamte Sprungbahn (Stand + Sammeln + Absprung + Streckung + Logo), damit kein Punkt die Bühne verlässt
  const fitPts = pts.map((p) => [p[0], p[1], p[2] || 0]);
  for (const sampleT of [T_STAND, T_LAUNCH, T_STRETCH, T_MID]) {
    computeFrame(sampleT);
    for (let j = 0; j < n; j++) fitPts.push([outX[j], outY[j], pts[j][2] || 0]);
  }
  cachedT = NaN;

  const poseAt = (t) => {
    if (t <= T_PRE || t >= T_PEAK || reducedMotion()) return pts.map((p) => p.slice());
    if (t !== cachedT) computeFrame(t);
    return pts.map((p, j) => [outX[j], outY[j], p[2] || 0, p[3], p[4], p[5]]);
  };

  return { hold: PUMA_JUMP_HOLD, phases: PUMA_JUMP_PHASES, fitPts, live, poseAt, bones: BONES };
}

/** Bewegung für ein Showcase-Logo (nur PUMA springt; alle übrigen Logos bleiben statisch). */
export function showcaseLogoMotion(logoId, pts, options) {
  return logoId === 'puma' ? pumaJump(pts, options) : null;
}
