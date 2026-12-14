// Geriggter Sprung der PUMA-Katze nach der echten Show über dem Borussia-Park (public/media/video/puma-v1.mp4).
// Runde 8 (Marc, 14.12.2026: „Der Puma von der PUMA-Show macht so einen Sprung … lass uns diesen Sprung genauer
// analysieren und dann auch direkt im Konfigurator-Teaser und im Logo-Konfigurator einbauen.“):
// - Videoanalyse (f131–f168, 5,20–6,68 s, statische Kamera, 1,48 s im Zeitraffer): drei Phasen ohne Landung:
//     1. Stand / Sammeln (f131–f137, 0,24 s ≈ 16 %): geduckte Ausgangshaltung, Rücken flacher, Vorderbeine senkrecht,
//        Hinterbeine unter der Hüfte angewinkelt, Schwanz tief fast waagerecht.
//     2. Absprung / Abstoß (f138–f149, 0,44 s ≈ 30 %): Figur steigt diagonal nach vorn-oben (~45°), Brust hebt sich,
//        Vorderbeine ziehen unter der Brust an, Hinterbeine drücken sich lang ab, Schwanz peitscht hoch.
//     3. Streckung / Flug (f150–f168, 0,72 s ≈ 54 %): diagonaler Gleitflug nach vorn-oben in die klassische PUMA-Logo-Pose
//        (Vorderbeine und Kopf weit nach vorn, Rücken geschwungen, Hinterbeine lang zurück, Schwanz steil auf ~55°–60°).
// - Umsetzung als hierarchisches 2D-Rig (effects/rig2d.js, 10 Knochen, Linear Blend Skinning) direkt auf den exakten
//   Kundenlogo-Punkten: Ruhepose = PUMA-Logo (alle Winkel 0, Versatz 0). Vor und nach dem Sprung steht exakt das
//   unveränderte Logo; unter prefers-reduced-motion bewegt sich nichts. Gemeinsam für Teaser und Logo-Modus.
import { pose, skin, clamp01, sstep } from './effects/rig2d.js';

/** Gesamte Haltezeit des PUMA-Beats in Show-Uhr-Sekunden (Teaser 3,4× ≈ 2,5 s, Logo-Modus 2× ≈ 4,2 s). */
export const PUMA_JUMP_HOLD = 8.4;

// Zeitfenster in Show-Uhr-Sekunden:
// 0,00–0,45 s: Vorstand (exaktes Logo, nahtlose Übergabe nach Umbau/Anflug)
// 0,45–2,15 s: sanftes Zurücksammeln nach unten-hinten in den geduckten Stand
// 2,15–7,15 s: eigentlicher 3-Phasen-Sprung (5,00 s Show-Uhr ≈ 1,47 s im Teaser bei 3,4×, wie 1,48 s im Showreel)
// 7,15–8,40 s: Nachstand (exaktes Logo)
const T_PRE = 0.45;
const T_STAND = 2.15;
const T_LAUNCH = 2.95; // +0,80 s = 16 % von 5,00 s (Stand / Sammeln)
const T_STRETCH = 4.45; // +1,50 s = 30 % von 5,00 s (Absprung / Abstoß)
const T_MID = 5.65; // Streckung 1 → 2
const T_PEAK = 7.15; // +2,70 s = 54 % von 5,00 s (Streckung / Flug in die exakte Logo-Pose)

/** Die drei gemessenen Sprungphasen aus puma-v1.mp4 (f131–f168) mit ihren Show-Uhr-Grenzen. */
export const PUMA_JUMP_PHASES = [
  { id: 'stand', label: 'Stand / Sammeln', from: T_STAND, to: T_LAUNCH, share: 0.16, video: 'f131–f137 (0,24 s)' },
  { id: 'absprung', label: 'Absprung / Abstoß', from: T_LAUNCH, to: T_STRETCH, share: 0.30, video: 'f138–f149 (0,44 s)' },
  { id: 'streckung', label: 'Streckung / Flug', from: T_STRETCH, to: T_PEAK, share: 0.54, video: 'f150–f168 (0,72 s)' },
];

// Hierarchisches 2D-Skelett im Rahmen des PUMA-Logos (y nach oben, Katze springt nach links).
// Vorzeichenkonvention (mathematisch positiv = gegen den Uhrzeigersinn):
//   Rumpf/Brust/Kopf/Vorderbeine (nach links gerichtet): +a neigt nach unten, −a richtet nach oben auf.
//   Hinterbeine (nach rechts-unten): −a schwingt vor unter die Hüfte, +a streckt weiter zurück.
//   Schwanz (nach rechts-oben): −a senkt Richtung Waagerechte, +a peitscht steiler hoch.
const BONES = [
  { name: 'root', parent: null, at: [0.30, 0.08] },
  { name: 'spine', parent: 'root', at: [0.08, 0.14] },
  { name: 'chest', parent: 'spine', at: [-0.36, 0.36] },
  { name: 'head', parent: 'chest', at: [-0.70, 0.56] },
  { name: 'frontUpper', parent: 'chest', at: [-0.61, 0.36] },
  { name: 'frontLower', parent: 'frontUpper', at: [-0.80, 0.31] },
  { name: 'hindUpper', parent: 'root', at: [0.35, 0.05] },
  { name: 'hindLower', parent: 'hindUpper', at: [0.47, -0.34] },
  { name: 'tailBase', parent: 'root', at: [0.49, 0.17] },
  { name: 'tailTip', parent: 'tailBase', at: [0.71, 0.47] },
];

const ZERO_POSE = {
  tx: 0, ty: 0, root: 0, spine: 0, chest: 0, head: 0,
  frontUpper: 0, frontLower: 0, frontSx: 1, frontTx: 0, frontTy: 0,
  hindUpper: 0, hindLower: 0, tailBase: 0, tailTip: 0,
};

// Schlüsselposen direkt aus der Einzelbild-Analyse von puma-v1.mp4 (f137, f145, f153, f165 = ZERO_POSE)
const P_STAND = {
  tx: 0.22, ty: -0.15,
  root: 0.06,
  spine: 0.22,
  chest: -0.04,
  head: -0.22,
  frontUpper: 1.06,
  frontLower: -0.16,
  frontSx: 1.12,
  frontTx: -0.02, frontTy: -0.03,
  hindUpper: -0.36,
  hindLower: 0.16,
  tailBase: -0.84,
  tailTip: 0.28,
};

// Leichte Spannung am Ende der Sammelphase kurz vor dem Abstoß
const P_GATHER = {
  ...P_STAND,
  tx: P_STAND.tx + 0.015,
  ty: P_STAND.ty - 0.02,
  spine: P_STAND.spine + 0.03,
  hindUpper: P_STAND.hindUpper - 0.05,
  hindLower: P_STAND.hindLower + 0.06,
};

// Absprung / Abstoß (f141–f149): Brust hebt ab, Vorderpfoten ziehen kurz an, Hinterbeine strecken, Schwanz peitscht hoch
const P_PUSH = {
  tx: 0.13, ty: -0.06,
  root: 0.01,
  spine: 0.10,
  chest: -0.05,
  head: -0.12,
  frontUpper: 0.86,
  frontLower: 0.16,
  frontSx: 1.05,
  frontTx: -0.01, frontTy: -0.02,
  hindUpper: -0.08,
  hindLower: 0.03,
  tailBase: -0.44,
  tailTip: -0.12,
};

// Frühe Streckung (f153–f157): Vorderbeine öffnen sich auf ~45° nach vorn, Flugbahn weiter schräg nach oben-links
const P_MID = {
  tx: 0.04, ty: -0.01,
  root: -0.01,
  spine: 0.02,
  chest: -0.01,
  head: -0.03,
  frontUpper: 0.38,
  frontLower: 0.05,
  frontSx: 1.01,
  frontTx: 0, frontTy: 0,
  hindUpper: 0.03,
  hindLower: -0.02,
  tailBase: -0.15,
  tailTip: -0.05,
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

function matricesAt(t) {
  const P = poseParamsAt(t);
  return pose(BONES, (name) => {
    if (name === 'root') return { a: P.root, tx: P.tx, ty: P.ty };
    if (name === 'frontUpper') return { a: P.frontUpper, sx: P.frontSx, tx: P.frontTx, ty: P.frontTy };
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
    if (s < 0.25) { const w = sstep(s / 0.25); return { b: ['root', 'tailBase'], w: [1 - w, w], tag: 'tail' }; }
    const w = sstep((s - 0.28) / 0.48);
    return { b: ['tailBase', 'tailTip'], w: [1 - w, w], tag: 'tail' };
  }
  if (y <= 0.095 && x >= 0.14) {
    const d = clamp01((0.06 - y) / 0.84);
    if (d < 0.26) { const w = sstep(d / 0.26); return { b: ['root', 'hindUpper'], w: [1 - w, w], tag: 'hind' }; }
    const w = sstep((d - 0.38) / 0.32);
    return { b: ['hindUpper', 'hindLower'], w: [1 - w, w], tag: 'hind' };
  }
  if (x <= -0.63 && y >= 0.425) {
    if (y < 0.465 && x > -0.78) return { b: ['chest', 'head', 'frontUpper'], w: [0.42, 0.30, 0.28], tag: 'head' };
    const w = sstep(clamp01((-0.63 - x) / 0.16));
    return { b: ['chest', 'head'], w: [1 - w, w], tag: 'head' };
  }
  if (x <= -0.46 && y <= 0.425) {
    const u = clamp01((-0.47 - x) / 0.53);
    if (u < 0.34) { const w = sstep(u / 0.34); return { b: ['chest', 'frontUpper'], w: [1 - w, w], tag: 'front' }; }
    const w = sstep((u - 0.48) / 0.34);
    return { b: ['frontUpper', 'frontLower'], w: [1 - w, w], tag: 'front' };
  }
  const t = clamp01((0.40 - x) / 0.88);
  if (t < 0.5) { const w = sstep(t / 0.5); return { b: ['root', 'spine'], w: [1 - w, w], tag: 'torso' }; }
  const w = sstep((t - 0.5) / 0.5);
  return { b: ['spine', 'chest'], w: [1 - w, w], tag: 'torso' };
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
  const tmp = [0, 0];
  let cachedT = NaN, cachedM = null;

  const live = (_b, j, t, o) => {
    if (j < 0 || j >= n || t <= T_PRE || t >= T_PEAK || reducedMotion()) return;
    if (t !== cachedT) { cachedT = t; cachedM = matricesAt(t); }
    skin(cachedM, rigged[j], tmp);
    o[0] = tmp[0];
    o[1] = tmp[1];
  };

  // Einpassung über die gesamte Sprungbahn (Stand + Absprung + Streckung + Logo), damit kein Punkt die Bühne verlässt
  const fitPts = pts.map((p) => [p[0], p[1], p[2] || 0]);
  for (const sampleT of [T_STAND, T_LAUNCH, T_STRETCH, T_MID]) {
    const M = matricesAt(sampleT);
    for (let j = 0; j < n; j++) {
      const q = skin(M, rigged[j]);
      fitPts.push([q[0], q[1], pts[j][2] || 0]);
    }
  }

  const poseAt = (t) => {
    const still = t <= T_PRE || t >= T_PEAK || reducedMotion();
    const M = still ? null : matricesAt(t);
    return pts.map((p, j) => {
      if (!M) return p.slice();
      const q = skin(M, rigged[j]);
      return [q[0], q[1], p[2] || 0, p[3], p[4], p[5]];
    });
  };

  return { hold: PUMA_JUMP_HOLD, phases: PUMA_JUMP_PHASES, fitPts, live, poseAt, bones: BONES };
}

/** Bewegung für ein Showcase-Logo (nur PUMA springt; alle übrigen Logos bleiben statisch). */
export function showcaseLogoMotion(logoId, pts, options) {
  return logoId === 'puma' ? pumaJump(pts, options) : null;
}
