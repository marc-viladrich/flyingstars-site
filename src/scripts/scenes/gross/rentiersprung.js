// Großes Motiv: Springender 3D-Hirsch / Rentiersprung über Schneehügel & Polarlichtbänder (CAP = 620).
// Voller, plastischer 3D-Hirsch (gewölbter Brustkorb, muskulöse Hinterhand, stolz aufgerichteter 3D-Hals
// und Profilkopf, majestätisches 5-Enden-Goldgeweih) mit echtem hierarchischem Skelett-Rigging:
// Schulter → Knie → Fessel/Huf vorn, Hüfte → Sprunggelenk → Fessel/Huf hinten, Wirbelsäulen-Flex,
// Hals/Kopf-Balance und lebhafter Schwanz — eingebettet über verschneiten Hügeln, Tannen, Sternenstaub-Spur
// und zwei seidenweich wogenden Polarlicht-Bändern.
//
//   reindeerLeap3d:    Lebendiger 3D-Sprunglauf über dem Schneekamm mit vollem Gelenk-Zyklus & 3/4-Schwenk.
//   reindeerLeapStory: Geschmeidiger Parabelsprung von Kuppe zu Kuppe mit artikulierter Sprung-Kinematik,
//                      aufleuchtender Sternenstaub-Spur und wogendem Polarlicht.
import { TAU, GOLD, CYAN, VIOLET, DIAMOND, ORANGE, mix, smooth, yaw, roll, pitch, part, act, share } from '../../show-motion.js';
import { ellipsoid, tube, curves, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 620;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const clamp01 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u);
const clampRGB = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))));

const COAT = clampRGB([242, 192, 118]);
const CHEST_IVORY = clampRGB([248, 224, 180]);
const ANTLER_GOLD = clampRGB([255, 206, 76]);
const HOOF_COL = clampRGB(mix(GOLD, ORANGE, 0.55));
const SNOW_FRONT = clampRGB(DIAMOND);
const SNOW_BACK = clampRGB(mix(DIAMOND, CYAN, 0.36));
const SPRUCE_COL = clampRGB([96, 198, 166]);
const AUR_GREEN = clampRGB([84, 238, 152]);
const AUR_CYAN = clampRGB(CYAN);
const AUR_VIOLET = clampRGB(mix(VIOLET, [126, 118, 255], 0.38));
const DUST_GOLD = clampRGB([255, 218, 118]);
const DUST_ICE = clampRGB(DIAMOND);

const STAG_MODEL_SCALE = 1.10;

/** Catmull-Rom-Spline in 3D für geschmeidige organische Anatomie- und Geweihlinien. */
function spline(ctrl, per = 7) {
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const u = k / per, u2 = u * u, u3 = u2 * u;
      out.push([0, 1, 2].map((q) => 0.5 * (
        2 * p1[q]
        + (p2[q] - p0[q]) * u
        + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * u2
        + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * u3
      )));
    }
  }
  out.push(ctrl[ctrl.length - 1].slice());
  return out;
}

function partsLength(parts) {
  let total = 0;
  for (const p of parts) {
    if (!p.lines) continue;
    const w = p.w ?? 1;
    for (const l of p.lines) {
      const pts = l.pts ?? l;
      for (let i = 1; i < pts.length; i++) {
        total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], (pts[i][2] || 0) - (pts[i - 1][2] || 0)) * w;
      }
      if (l.closed && pts.length > 1) {
        total += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1], (pts[0][2] || 0) - (pts[pts.length - 1][2] || 0)) * w;
      }
    }
  }
  return total;
}

/** Schneehügel-Höhenprofil (zwei Kuppen links/rechts, dazwischen das Tal für den Sprung). */
const hillY = (x) => -0.84 + 0.24 * Math.exp(-(((x + 1.06) / 0.62) ** 2)) + 0.23 * Math.exp(-(((x - 1.06) / 0.62) ** 2));
const backHillY = (x) => -0.58 + 0.30 * Math.exp(-(((x + 0.38) / 0.58) ** 2)) + 0.25 * Math.exp(-(((x - 0.74) / 0.54) ** 2));

/** Sprungparabel des Hirsches im Szenenrahmen (u ∈ [0, 1] von links nach rechts). */
const leapAt = (u) => ({
  x: lerp(-0.92, 0.92, u),
  y: -0.10 + 0.48 * Math.sin(Math.PI * u),
  a: 0.28 * (1 - 2 * u), // +16° beim Absprung, waagerecht am Scheitel, sanfte Landung
});

// ---------------------------------------------------------------------------------------------------------------------
// Anatomische Gelenk-Drehpunkte im unskalierten Körperrahmen (Blick nach +x, Brustmitte nahe Ursprung)
// ---------------------------------------------------------------------------------------------------------------------
const J = {
  spine: [-0.05, 0.02, 0],
  tail: [-0.44, 0.03, 0],
  neck: [0.25, 0.11, 0],
  head: [0.46, 0.49, 0],
  // Rechte (vordere, +z) und linke (hintere, -z) Läufe in neutraler Bindepose (elegante, lange Hirschläufe)
  shR: [0.24, -0.05, 0.105],
  knR: [0.24, -0.30, 0.108],
  fAnkR: [0.24, -0.58, 0.104],
  shL: [0.21, -0.055, -0.105],
  knL: [0.21, -0.305, -0.108],
  fAnkL: [0.21, -0.585, -0.104],
  hipR: [-0.28, -0.04, 0.105],
  hkR: [-0.28, -0.34, 0.108],
  hAnkR: [-0.28, -0.66, 0.100],
  hipL: [-0.30, -0.04, -0.105],
  hkL: [-0.30, -0.34, -0.108],
  hAnkL: [-0.30, -0.66, -0.100],
};

/**
 * Voller, plastischer 3D-Hirsch in neutraler Skelett-Bindepose:
 * - Gewölbter Brustkorb + muskulöse Hinterhand (saubere 3D-Ellipsoide ohne Gitterballung)
 * - Stolz aufgerichteter 3D-Hals + modellierter Kopf mit Schnauze & Ohren
 * - Luftig gestaffeltes 5-Enden-Goldgeweih in echter 3D-Tiefe
 * - Vier anatomisch gegliederte Läufe (Oberarm/Schenkel → Knie/Sprunggelenk → Röhrbein → Huf)
 */
function stagParts() {
  const parts = [];

  // 1. Plastischer Brustkorb & muskulöse Hinterhand (klare 3D-Reifen ohne Überstrahlungs-Hotspot)
  parts.push(ellipsoid('chest', [0.14, 0.04, 0], [0.27, 0.155, 0.135], {
    roll: 0.18, lat: [-0.46, 0.46], mer: [], w: 0.88,
  }));
  parts.push(ellipsoid('hind', [-0.25, -0.02, 0], [0.215, 0.132, 0.118], {
    roll: -0.08, lat: [-0.42, 0.42], mer: [], w: 0.86,
  }));

  // Verbindende Rücken- und schlanke Bauchlinie über die Taille
  parts.push(curves('spine', [
    spline([[-0.40, 0.05, 0], [-0.15, 0.085, 0], [0.16, 0.175, 0]], 6),
    spline([[-0.30, -0.135, 0], [-0.05, -0.11, 0], [0.21, -0.095, 0]], 6),
  ], { w: 0.96 }));

  // Hochgestellter Sprungschwanz (eigenes Gelenk an J.tail)
  parts.push(curves('tail', [
    spline([J.tail, [-0.52, 0.11, 0], [-0.58, 0.15, 0]], 5),
  ], { w: 0.92 }));

  // 2. Stolz aufgerichteter 3D-Hals & modellierter Profilkopf (eigenes Hals- und Kopfgelenk)
  parts.push(tube('neck', [J.neck, [0.37, 0.30, 0], [0.46, 0.48, 0]], (s) => lerp(0.098, 0.064, s), {
    depth: 0.85, hoops: 2, crest: true, caps: [false, false], w: 0.86,
  }));
  parts.push(tube('head', [[0.45, 0.50, 0], [0.58, 0.48, 0], [0.71, 0.43, 0]], (s) => lerp(0.070, 0.032, s), {
    depth: 0.85, hoops: 1, crest: true, caps: [true, true], w: 0.96,
  }));
  const earLines = [
    [[0.44, 0.55, 0.05], [0.38, 0.66, 0.105], [0.46, 0.61, 0.07]],
    [[0.44, 0.55, -0.05], [0.38, 0.65, -0.105], [0.46, 0.60, -0.07]],
  ];
  parts.push(curves('ears', earLines, { w: 0.90 }));

  // 3. Königliches, luftig getrenntes 5-Enden-Goldgeweih je Seite (klare 3/4-Staffelung)
  const antlerLines = [];
  for (const [s, dx] of [[1, 0.0], [-1, -0.06]]) {
    antlerLines.push(spline([
      [0.48 + dx * 0.3, 0.57, s * 0.045],
      [0.41 + dx * 0.5, 0.73, s * 0.145],
      [0.27 + dx * 0.8, 0.88, s * 0.235],
      [0.12 + dx, 1.01, s * 0.29],
    ], 6));
    antlerLines.push(spline([
      [0.45 + dx * 0.4, 0.66, s * 0.10],
      [0.57 + dx * 0.4, 0.70, s * 0.14],
      [0.65 + dx * 0.4, 0.76, s * 0.17],
    ], 4)); // 1. Augspross
    antlerLines.push(spline([
      [0.39 + dx * 0.55, 0.75, s * 0.165],
      [0.50 + dx * 0.55, 0.84, s * 0.21],
      [0.56 + dx * 0.55, 0.93, s * 0.235],
    ], 4)); // 2. Eisspross
    antlerLines.push(spline([
      [0.31 + dx * 0.7, 0.84, s * 0.215],
      [0.39 + dx * 0.7, 0.95, s * 0.255],
      [0.42 + dx * 0.7, 1.05, s * 0.275],
    ], 4)); // 3. Mittelspross
    antlerLines.push(spline([
      [0.20 + dx * 0.9, 0.95, s * 0.265],
      [0.23 + dx * 0.9, 1.07, s * 0.30],
      [0.23 + dx * 0.9, 1.15, s * 0.32],
    ], 4)); // 4. vordere Krone
    antlerLines.push(spline([
      [0.14 + dx, 0.99, s * 0.28],
      [0.04 + dx, 1.07, s * 0.31],
      [-0.04 + dx, 1.11, s * 0.325],
    ], 4)); // 5. hintere Krone
  }
  parts.push(curves('antlers', antlerLines, { w: 1.05 }));

  // 4. Vier voll artikulierte, schlank-muskulöse Hirschläufe in sauberer Bindepose
  for (const side of ['R', 'L']) {
    const sh = J[`sh${side}`], kn = J[`kn${side}`], fAnk = J[`fAnk${side}`];
    // Vorderlauf: geschwungener muskulöser Oberarm, schlankes Röhrbein, klarer Huf (null Doppellinien-Überstrahlung)
    parts.push(curves(`fUp${side}`, [
      spline([
        [sh[0] + 0.014, sh[1], sh[2]],
        [kn[0] + 0.018, lerp(sh[1], kn[1], 0.48), kn[2]],
        [kn[0], kn[1] + 0.012, kn[2]],
      ], 4),
    ], { w: 1.15 }));
    parts.push(curves(`fLo${side}`, [
      [[kn[0], kn[1] - 0.010, kn[2]], [fAnk[0], fAnk[1] + 0.014, fAnk[2]]],
    ], { w: 1.15 }));
    parts.push(curves(`fHf${side}`, [
      [[fAnk[0], fAnk[1] - 0.006, fAnk[2]], [fAnk[0] + 0.038, fAnk[1] - 0.072, fAnk[2]]],
    ], { w: 1.25 }));

    const hip = J[`hip${side}`], hk = J[`hk${side}`], hAnk = J[`hAnk${side}`];
    // Hinterlauf: markante Oberschenkel-Keule mit Knie-Bogen bis Sprunggelenk, langes schlankes Röhrbein, Huf
    parts.push(curves(`hUp${side}`, [
      spline([
        [hip[0] + 0.052, hip[1] - 0.01, hip[2]],
        [hk[0] + 0.048, lerp(hip[1], hk[1], 0.46), hk[2]],
        [hk[0] + 0.008, hk[1] + 0.018, hk[2]],
      ], 4),
      spline([
        [hip[0] - 0.042, hip[1], hip[2]],
        [hk[0] - 0.022, lerp(hip[1], hk[1], 0.56), hk[2]],
        [hk[0] - 0.006, hk[1] + 0.018, hk[2]],
      ], 4),
    ], { w: 1.05 }));
    parts.push(curves(`hLo${side}`, [
      [[hk[0], hk[1] - 0.010, hk[2]], [hAnk[0], hAnk[1] + 0.014, hAnk[2]]],
    ], { w: 1.15 }));
    parts.push(curves(`hHf${side}`, [
      [[hAnk[0], hAnk[1] - 0.006, hAnk[2]], [hAnk[0] + 0.034, hAnk[1] - 0.076, hAnk[2]]],
    ], { w: 1.25 }));
  }

  return parts;
}

// ---------------------------------------------------------------------------------------------------------------------
// Hierarchische Vorwärts-Kinematik (FK) für den lebendigen Sprung- und Galopp-Zyklus
// ---------------------------------------------------------------------------------------------------------------------
/**
 * Liefert alle Gelenkwinkel für die Sprungphase ph (rad, periodisch):
 *   ph = 0       Absprung / Antrieb (Hinterläufe kraftvoll gestreckt, Vorderläufe eng unter Brust angezogen)
 *   ph = π / 2   Gipfelpunkt / Schwebephase (Vorderläufe schwingen elegant vor & öffnen sich, Hinterläufe fliegen nach)
 *   ph = π       Landung (Vorderläufe greifen nach unten, Hinterläufe holen unter den Bauch aus)
 *   ph = 3π / 2  Sammeln (Hinterläufe federnd unter dem Bauch, Vorderläufe klappen zum nächsten Sprung an)
 * Rechts/Links leicht phasenversetzt für natürlichen asymmetrischen Galopp (nie robotische Zwillingsbeine).
 */
function gaitAngles(ph) {
  const fore = (p) => ({
    sh: 0.56 + 0.56 * Math.cos(p) + 0.42 * Math.sin(p),   // [-0.14 .. +1.26] rad — kraftvolles Vorwärts-Ausgreifen!
    kn: -1.05 - 0.76 * Math.cos(p) + 0.68 * Math.sin(p),  // [-2.07 .. -0.03] rad (Knie beugt stets nach hinten!)
    hf: -0.15 + 0.28 * Math.sin(p - 0.35),
  });
  const hind = (p) => ({
    hip: -0.225 - 0.65 * Math.cos(p) - 0.60 * Math.sin(p), // [-1.11 .. +0.66] rad
    hk: -0.52 + 0.40 * Math.cos(p - 0.45),                 // [-0.92 .. -0.12] rad
    hf: -0.12 + 0.20 * Math.cos(p - 0.8),
  });
  return {
    chestFlex: 0.052 * Math.cos(ph - 0.25),
    hindFlex: -0.048 * Math.cos(ph - 0.25),
    neck: 0.095 * Math.sin(ph - 0.2),
    head: -0.065 * Math.sin(ph - 0.55), // Kopf stabilisiert das Geweih natürlich gegen die Halsbewegung
    tail: 0.18 * Math.sin(ph - 0.75),
    fR: fore(ph),
    fL: fore(ph - 0.48), // natürlicher Galopp-Versatz zwischen vorderem & hinterem Vorderlauf
    hR: hind(ph),
    hL: hind(ph + 0.45), // natürlicher Galopp-Versatz zwischen vorderem & hinterem Hinterlauf
  };
}

/** Wendet die exakte Gelenkkette (innerstes Gelenk zuerst → Eltern-Gelenk → Rumpf) auf eine Hirschdrohne an. */
function rigStagPoint(s, g, o) {
  o[0] = s.p[0]; o[1] = s.p[1]; o[2] = s.p[2];
  const tg = s.tg;

  if (tg === 'chest') {
    roll(o, g.chestFlex, J.spine[0], J.spine[1]);
  } else if (tg === 'hind') {
    roll(o, g.hindFlex, J.spine[0], J.spine[1]);
  } else if (tg === 'spine') {
    const w = clamp01((s.p[0] + 0.26) / 0.42);
    roll(o, lerp(g.hindFlex, g.chestFlex, w), J.spine[0], J.spine[1]);
  } else if (tg === 'tail') {
    roll(o, g.tail, J.tail[0], J.tail[1]);
    roll(o, g.hindFlex, J.spine[0], J.spine[1]);
  } else if (tg === 'neck') {
    roll(o, g.neck, J.neck[0], J.neck[1]);
    roll(o, g.chestFlex, J.spine[0], J.spine[1]);
  } else if (tg === 'head' || tg === 'ears' || tg === 'antlers') {
    roll(o, g.head, J.head[0], J.head[1]);
    roll(o, g.neck, J.neck[0], J.neck[1]);
    roll(o, g.chestFlex, J.spine[0], J.spine[1]);
  } else if (tg === 'fUpR' || tg === 'fLoR' || tg === 'fHfR') {
    if (tg === 'fHfR') roll(o, g.fR.hf, J.fAnkR[0], J.fAnkR[1]);
    if (tg !== 'fUpR') roll(o, g.fR.kn, J.knR[0], J.knR[1]);
    roll(o, g.fR.sh, J.shR[0], J.shR[1]);
    roll(o, g.chestFlex, J.spine[0], J.spine[1]);
  } else if (tg === 'fUpL' || tg === 'fLoL' || tg === 'fHfL') {
    if (tg === 'fHfL') roll(o, g.fL.hf, J.fAnkL[0], J.fAnkL[1]);
    if (tg !== 'fUpL') roll(o, g.fL.kn, J.knL[0], J.knL[1]);
    roll(o, g.fL.sh, J.shL[0], J.shL[1]);
    roll(o, g.chestFlex, J.spine[0], J.spine[1]);
  } else if (tg === 'hUpR' || tg === 'hLoR' || tg === 'hHfR') {
    if (tg === 'hHfR') roll(o, g.hR.hf, J.hAnkR[0], J.hAnkR[1]);
    if (tg !== 'hUpR') roll(o, g.hR.hk, J.hkR[0], J.hkR[1]);
    roll(o, g.hR.hip, J.hipR[0], J.hipR[1]);
    roll(o, g.hindFlex, J.spine[0], J.spine[1]);
  } else if (tg === 'hUpL' || tg === 'hLoL' || tg === 'hHfL') {
    if (tg === 'hHfL') roll(o, g.hL.hf, J.hAnkL[0], J.hAnkL[1]);
    if (tg !== 'hUpL') roll(o, g.hL.hk, J.hkL[0], J.hkL[1]);
    roll(o, g.hL.hip, J.hipL[0], J.hipL[1]);
    roll(o, g.hindFlex, J.spine[0], J.spine[1]);
  }

  o[0] *= STAG_MODEL_SCALE;
  o[1] *= STAG_MODEL_SCALE;
  o[2] *= STAG_MODEL_SCALE;
  return o;
}

function buildModel(k) {
  const spParts = stagParts();

  // Schneehügel-Kämme + 4 schlanke Tannen an den äußeren Hängen
  const frontRidge = Array.from({ length: 65 }, (_, i) => {
    const x = lerp(-1.72, 1.72, i / 64);
    return [x, hillY(x), 0.24];
  });
  const backRidge = Array.from({ length: 57 }, (_, i) => {
    const x = lerp(-1.62, 1.62, i / 56);
    return [x, backHillY(x), -0.46];
  });
  const hillParts = [
    curves('snowFront', [frontRidge], { w: 1.0 }),
    curves('snowBack', [backRidge], { w: 0.78 }),
  ];
  for (const [tx, h] of [[-1.46, 0.25], [-1.22, 0.31], [1.24, 0.29], [1.48, 0.24]]) {
    const ty = backHillY(tx);
    hillParts.push(curves('spruce', [
      [[tx - h * 0.35, ty, -0.42], [tx, ty + h, -0.42], [tx + h * 0.35, ty, -0.42]],
    ], { w: 0.85 }));
  }

  // Ausgewogene Aufteilung: voller 3D-Hirsch, Schneehügel, 2 seidenweiche Polarlichtbänder, Sternenstaub
  const stagLen = partsLength(spParts) * 1.18;
  const hillLen = partsLength(hillParts) * 0.62;
  const aurLen = 7.4 * 0.66;
  const trailLen = 3.2 * 0.56;
  const [nStag, nHill, nAurora, nTrail] = share(k, [stagLen, hillLen, aurLen, trailLen]);

  const stagAsm = assemble(spParts, nStag);
  const stag = stagAsm.pts.map((p, j) => {
    const tg = stagAsm.tags[j];
    const isHoof = tg === 'fHfR' || tg === 'fHfL' || tg === 'hHfR' || tg === 'hHfL';
    const col = tg === 'antlers'
      ? ANTLER_GOLD
      : isHoof
        ? HOOF_COL
        : (tg === 'chest' && p[1] < 0.02) || tg === 'tail'
          ? CHEST_IVORY
          : COAT;
    return { p: [p[0], p[1], p[2]], tg, col };
  });

  const hillAsm = assemble(hillParts, nHill);
  const hill = hillAsm.pts.map((p, j) => ({
    p,
    tg: hillAsm.tags[j],
    col: hillAsm.tags[j] === 'spruce' ? SPRUCE_COL : hillAsm.tags[j] === 'snowBack' ? SNOW_BACK : SNOW_FRONT,
  }));

  // Zwei seidenweich geschwungene Polarlicht-Vorhangbänder hoch über dem Geweih (klare Nachthimmel-Trennung!)
  const nLow = Math.round(nAurora * 0.52);
  const nHigh = nAurora - nLow;
  const aurora = [];
  for (let i = 0; i < nLow; i++) {
    const s = (i + 0.5) / nLow;
    const x = lerp(-1.68, 1.68, s);
    const y = 1.22 + 0.19 * Math.sin(Math.PI * s) + 0.12 * Math.sin(TAU * 1.15 * s - 0.3);
    const z = -0.66 + 0.22 * Math.sin(TAU * 1.1 * s);
    const col = clampRGB(s < 0.55 ? mix(AUR_GREEN, AUR_CYAN, s / 0.55) : mix(AUR_CYAN, AUR_GREEN, ((s - 0.55) / 0.45) * 0.5));
    aurora.push({ p: [x, y, z], s, band: 0, col });
  }
  for (let i = 0; i < nHigh; i++) {
    const s = (i + 0.5) / nHigh;
    const x = lerp(-1.60, 1.60, s);
    const y = 1.44 + 0.18 * Math.sin(Math.PI * s) - 0.13 * Math.sin(TAU * 1.1 * s + 0.4);
    const z = -0.90 + 0.24 * Math.cos(TAU * 1.05 * s + 0.5);
    const col = clampRGB(s < 0.5 ? mix(AUR_CYAN, AUR_VIOLET, s / 0.5) : mix(AUR_VIOLET, AUR_CYAN, ((s - 0.5) / 0.5) * 0.45));
    aurora.push({ p: [x, y, z], s, band: 1, col });
  }

  // Luftige Sternenstaub-Spur entlang der Sprungparabel
  const trail = [];
  const halfT = Math.ceil(nTrail / 2);
  for (let i = 0; i < nTrail; i++) {
    const band = i < halfT ? 1 : -1;
    const idx = i < halfT ? i : i - halfT;
    const cnt = i < halfT ? halfT : nTrail - halfT;
    const u = (idx + 0.5) / cnt;
    const lp = leapAt(u * 0.92);
    trail.push({
      p: [lp.x - 0.16, lp.y - 0.24 + band * 0.085, band * 0.14],
      u: u * 0.92,
      col: i % 3 === 0 ? DUST_ICE : DUST_GOLD,
    });
  }

  return { stag, hill, aurora, trail, k };
}

function placeStag(o, pose, sc) {
  const ca = Math.cos(pose.a), sa = Math.sin(pose.a);
  const x = o[0] * sc, y = o[1] * sc, z = o[2] * sc;
  o[0] = pose.x + x * ca - y * sa;
  o[1] = pose.y + x * sa + y * ca;
  o[2] = z;
  return o;
}

function reindeerLeap3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const iHill = m.stag.length;
  const iAur = iHill + m.hill.length;
  const iTrail = iAur + m.aurora.length;

  const SC = 0.84;
  const GAIT_PERIOD = 3.5; // 4 volle, geschmeidige Sprungzyklen in 14 s
  const yawAt = (t) => 0.24 + 0.18 * Math.sin((t * TAU) / 14);

  let memoT = NaN, memoG = null, memoPose = null;
  const ready = (t) => {
    if (t === memoT) return;
    memoT = t;
    const ph = ((t - 0.7) * TAU) / GAIT_PERIOD;
    memoG = gaitAngles(ph);
    // Synchrones Heben & Neigen des Rumpfs mit dem Sprungzyklus (rein periodisch → 0 Finten!)
    memoPose = {
      x: 0.04,
      y: 0.09 + 0.075 * Math.sin(ph - 0.35),
      a: 0.12 + 0.14 * Math.cos(ph - 0.15),
    };
  };

  const poseLit = (j, t, o) => {
    ready(t);
    if (j < iHill) {
      rigStagPoint(m.stag[j], memoG, o);
      placeStag(o, memoPose, SC);
    } else if (j < iAur) {
      const p = m.hill[j - iHill].p;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < iTrail) {
      const a = m.aurora[j - iAur];
      const ph = 1.15 * t - 4.8 * a.s + a.band * 1.7;
      o[0] = a.p[0];
      o[1] = a.p[1] + 0.042 * Math.sin(ph);
      o[2] = a.p[2] + 0.095 * Math.cos(ph * 0.85);
    } else {
      const tr = m.trail[j - iTrail];
      o[0] = tr.p[0];
      o[1] = tr.p[1] + 0.02 * Math.sin(t * 1.4 + tr.u * 8);
      o[2] = tr.p[2];
    }
    yaw(o, yawAt(t));
    pitch(o, 0.10);
    return o;
  };

  const lightLit = (j, t) => {
    if (j < iHill) {
      const s = m.stag[j];
      if (s.tg === 'antlers') return 0.96 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.8 - s.p[1] * 2.5));
      return 0.90;
    }
    if (j < iAur) return m.hill[j - iHill].tg === 'spruce' ? 0.76 : 0.84;
    if (j < iTrail) {
      const a = m.aurora[j - iAur];
      return 0.74 + 0.24 * (0.5 + 0.5 * Math.sin(1.4 * t - 5.4 * a.s + a.band * 1.8));
    }
    const tr = m.trail[j - iTrail];
    const wave = 0.5 + 0.5 * Math.sin(2.4 * t - tr.u * 9.0);
    return tr.u < 0.62 ? 0.62 + 0.36 * wave : 0.30 + 0.14 * wave;
  };

  const allCols = [
    ...m.stag.map((s) => s.col),
    ...m.hill.map((h) => h.col),
    ...m.aurora.map((a) => a.col),
    ...m.trail.map((tr) => tr.col),
  ];
  const litAt = (t) => allCols.map((c, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...c];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 2.3, 4.7, 7.0, 9.3, 11.7, 14].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('hirsch', pts.slice(0, iHill), { rigid: true }),
    part('huegel', pts.slice(iHill, iAur), { rigid: true }),
    part('polarlicht', pts.slice(iAur, iTrail), { rigid: false }),
    part('sternenstaub', pts.slice(iTrail, k), { rigid: false }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(k), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold: 14,
        drones: k,
        shimmer: false,
        fitPts,
        live: (b, j, t, o) => {
          if (j >= k) { const q = pts[j]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0; return; }
          poseLit(j, t, o);
          o[3] = lightLit(j, t);
        },
      }),
    }],
  };
}

function reindeerLeapStory(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const iHill = m.stag.length;
  const iAur = iHill + m.hill.length;
  const iTrail = iAur + m.aurora.length;

  const SC = 0.80;
  // 5 harmonische Sprungzyklen über die 16 s (Periodendauer 3,2 s): lebendig bei 1×, 2× und 6×, 0 Finten!
  const GAIT_PERIOD = 3.2;
  const leapU = (t) => ease((t - 0.5) / 14.2);
  const yawAt = (t) => 0.26 - 0.36 * ease((t - 0.5) / 14.8);

  let memoT = NaN, memoG = null, memoPose = null, memoU = 0;
  const ready = (t) => {
    if (t === memoT) return;
    memoT = t;
    memoU = leapU(t);
    const ph = ((t - 0.8) * TAU) / GAIT_PERIOD;
    memoG = gaitAngles(ph);
    const lp = leapAt(memoU);
    memoPose = {
      x: lp.x,
      y: lp.y,
      a: lp.a + 0.08 * Math.cos(ph - 0.15),
    };
  };

  const poseLit = (j, t, o) => {
    ready(t);
    if (j < iHill) {
      rigStagPoint(m.stag[j], memoG, o);
      placeStag(o, memoPose, SC);
    } else if (j < iAur) {
      const p = m.hill[j - iHill].p;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < iTrail) {
      const a = m.aurora[j - iAur];
      const ph = 1.2 * t - 4.8 * a.s + a.band * 1.7;
      o[0] = a.p[0];
      o[1] = a.p[1] + 0.04 * Math.sin(ph);
      o[2] = a.p[2] + 0.09 * Math.cos(ph * 0.85);
    } else {
      const tr = m.trail[j - iTrail];
      o[0] = tr.p[0];
      o[1] = tr.p[1] + 0.018 * Math.sin(t * 1.4 + tr.u * 8);
      o[2] = tr.p[2];
    }
    yaw(o, yawAt(t));
    pitch(o, 0.10);
    return o;
  };

  const lightLit = (j, t) => {
    ready(t);
    const u = memoU;
    if (j < iHill) {
      const s = m.stag[j];
      const apex = 0.08 * Math.sin(Math.PI * u);
      if (s.tg === 'antlers') return 0.96 + 0.10 * (0.5 + 0.5 * Math.sin(t * 1.9 - s.p[1] * 2.4)) + apex;
      return 0.88 + apex;
    }
    if (j < iAur) return m.hill[j - iHill].tg === 'spruce' ? 0.76 : 0.84;
    if (j < iTrail) {
      const a = m.aurora[j - iAur];
      const boost = 0.16 * smooth((t - 3.2) / 3.0);
      return 0.66 + boost + 0.22 * (0.5 + 0.5 * Math.sin(1.4 * t - 5.4 * a.s + a.band * 1.8));
    }
    const tr = m.trail[j - iTrail];
    const wake = smooth((u - tr.u + 0.04) / 0.08);
    const tailGlow = Math.exp(-Math.max(0, u - tr.u) / 0.45);
    const pulse = 0.86 + 0.16 * Math.sin(2.4 * t - tr.u * 9.0);
    return 0.22 + wake * (0.52 + 0.42 * tailGlow) * pulse;
  };

  const allCols = [
    ...m.stag.map((s) => s.col),
    ...m.hill.map((h) => h.col),
    ...m.aurora.map((a) => a.col),
    ...m.trail.map((tr) => tr.col),
  ];
  const litAt = (t) => allCols.map((c, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...c];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 2.4, 4.8, 7.2, 9.6, 12.0, 14.4, 16].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('hirsch', pts.slice(0, iHill), { rigid: true }),
    part('huegel', pts.slice(iHill, iAur), { rigid: true }),
    part('polarlicht', pts.slice(iAur, iTrail), { rigid: false }),
    part('sternenstaub', pts.slice(iTrail, k), { rigid: false }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(k), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold: 16,
        drones: k,
        shimmer: false,
        fitPts,
        live: (b, j, t, o) => {
          if (j >= k) { const q = pts[j]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0; return; }
          poseLit(j, t, o);
          o[3] = lightLit(j, t);
        },
      }),
    }],
  };
}

export const builders = { reindeerLeap3d, reindeerLeapStory };
