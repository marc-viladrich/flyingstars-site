// Großes Motiv: Springender 3D-Hirsch / Rentiersprung über Schneehügel & Polarlichtbänder (CAP = 560).
// Luftig-skulpturale 3D-Anatomie ohne gedrängte Ellipsoid-Gitter: fließende Rücken-, Brust- und Bauchkontur
// mit je einer zarten 3D-Schulter- und Hüftrippe, stolz aufgerichteter Hals und Profilkopf, klar getrennte
// 4-Enden-Goldgeweihe in 3/4-Staffelung, dynamisch angezogene Vorder- und gestreckte Hinterläufe sowie zwei
// seidenweich wogende Polarlicht-Bänder hoch über den verschneiten Hügeln.
//
//   reindeerLeap3d:    Der Hirsch schwebt im Gipfelpunkt seines Sprungs über dem Schneekamm; sanfter 3D-Schwenk.
//   reindeerLeapStory: Geschmeidiger Parabelsprung von links nach rechts mit aufleuchtender Sternenstaub-Spur.
import { TAU, GOLD, CYAN, VIOLET, DIAMOND, ORANGE, mix, smooth, yaw, pitch, part, act, share } from '../../show-motion.js';
import { curves, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 560;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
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

/** Catmull-Rom-Spline in 3D für geschmeidige organische Anatomie- und Nordlichtlinien. */
function spline(ctrl, per = 8) {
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
  y: -0.22 + 0.62 * Math.sin(Math.PI * u),
  a: 0.25 * (1 - 2 * u),
});

/**
 * Offener, skulpturaler 3D-Hirsch im Sprung (Körperrahmen: Blick nach +x, Brustmitte im Ursprung).
 * Keine überlappenden Ellipsoid- oder Röhrenkäfige: klare anatomische Silhouette + je 1 zarte 3D-Rippe
 * an Schulter und Hüfte + weit geöffnete 4-Enden-Geweihe.
 */
function stagParts() {
  const parts = [];

  // 1. Fließende obere Anatomie-Kontur: Stirn → Nacken → Widerrist → Rücken → Kruppe → hochgestellter Schwanz
  const dorsal = spline([
    [0.54, 0.58, 0],   // Stirn
    [0.44, 0.52, 0],   // Hinterhaupt
    [0.34, 0.34, 0],   // schlanker stolzer Nacken
    [0.20, 0.17, 0],   // Widerrist / Schulterkamm
    [-0.04, 0.09, 0],  // geschwungener Rücken
    [-0.28, 0.09, 0],  // muskulöse Kruppe
    [-0.45, 0.03, 0],  // Schwanzwurzel
    [-0.56, 0.13, 0],  // hochgestellter Sprungschwanz
  ], 7);

  // Fließende untere Kontur: Schnauze → Kinn → Kehle → gewölbte Brust → schlanke Bauchlinie → Schenkelansatz
  const ventral = spline([
    [0.74, 0.45, 0],   // Nasenspitze
    [0.64, 0.41, 0],   // Unterkiefer
    [0.50, 0.44, 0],   // Kehle
    [0.43, 0.22, 0],   // vorderer Hals
    [0.37, 0.02, 0],   // stolze vorgewölbte Brust
    [0.18, -0.14, 0],  // Brustbein
    [-0.06, -0.12, 0], // eingezogene Taille
    [-0.28, -0.13, 0], // Unterschenkelansatz
    [-0.44, -0.05, 0], // hinterer Oberschenkel
  ], 7);

  // Nasenrücken: Stirn → Nasenspitze (schließt das edle Hirschprofil sauber ab)
  const nose = spline([[0.54, 0.58, 0], [0.64, 0.53, 0], [0.74, 0.45, 0]], 6);

  // Genau 1 zarte 3D-Schulterrippe (vorn/hinten) + 1 zarte 3D-Hüftrippe (vorn/hinten) für räumliche Tiefe
  const shoulderRib = (s) => spline([
    [0.19, 0.16, 0],
    [0.24, 0.04, s * 0.135],
    [0.18, -0.13, 0],
  ], 7);
  const haunchRib = (s) => spline([
    [-0.26, 0.09, 0],
    [-0.31, -0.02, s * 0.115],
    [-0.28, -0.12, 0],
  ], 6);

  parts.push(curves('body', [dorsal, nose], { w: 1.0 }));
  parts.push(curves('chest', [ventral], { w: 1.0 }));
  parts.push(curves('rib', [shoulderRib(1), shoulderRib(-1), haunchRib(1), haunchRib(-1)], { w: 0.78 }));

  // Zwei klare, sauber abgesetzte Ohren
  const earLines = [
    [[0.46, 0.55, 0.05], [0.38, 0.66, 0.11], [0.47, 0.61, 0.07]],
    [[0.45, 0.55, -0.05], [0.37, 0.65, -0.11], [0.46, 0.60, -0.07]],
  ];
  parts.push(curves('ears', earLines, { w: 0.85 }));

  // 2. Königliches, luftig getrenntes 4-Enden-Goldgeweih je Seite (klare 3/4-Staffelung, null Klumpen!)
  const antlerLines = [];
  for (const [s, dx] of [[1, 0.0], [-1, -0.08]]) {
    // Geschwungene Hauptstange weit nach oben-hinten-außen
    antlerLines.push(spline([
      [0.50 + dx * 0.3, 0.59, s * 0.045],
      [0.44 + dx * 0.5, 0.75, s * 0.155],
      [0.30 + dx * 0.8, 0.92, s * 0.255],
      [0.14 + dx, 1.06, s * 0.31],
    ], 7));
    // 4 klar getrennte, geschwungene Sprossen pro Stange (Augspross, Mittelspross, vordere & hintere Krone)
    antlerLines.push(spline([
      [0.47 + dx * 0.4, 0.68, s * 0.105],
      [0.58 + dx * 0.4, 0.72, s * 0.145],
      [0.67 + dx * 0.4, 0.79, s * 0.175],
    ], 5)); // 1. Augspross
    antlerLines.push(spline([
      [0.37 + dx * 0.65, 0.83, s * 0.205],
      [0.46 + dx * 0.65, 0.93, s * 0.245],
      [0.51 + dx * 0.65, 1.05, s * 0.275],
    ], 5)); // 2. Mittelspross
    antlerLines.push(spline([
      [0.24 + dx * 0.85, 0.97, s * 0.28],
      [0.29 + dx * 0.85, 1.09, s * 0.315],
      [0.31 + dx * 0.85, 1.19, s * 0.335],
    ], 5)); // 3. vordere Krone
    antlerLines.push(spline([
      [0.16 + dx, 1.04, s * 0.30],
      [0.06 + dx, 1.12, s * 0.335],
      [-0.03 + dx, 1.16, s * 0.355],
    ], 5)); // 4. hintere Krone
  }
  parts.push(curves('antlers', antlerLines, { w: 1.05 }));

  // 3. Dynamisch angezogene Vorderläufe & kraftvoll gestreckte Hinterläufe (klar voneinander abgesetzt)
  const foreLines = [
    [[0.29, -0.06, 0.11], [0.22, -0.22, 0.12], [0.46, -0.24, 0.12], [0.34, -0.39, 0.11]],
    [[0.22, -0.09, -0.11], [0.11, -0.25, -0.12], [0.33, -0.32, -0.12], [0.18, -0.44, -0.11]],
  ];
  const hindLines = [
    [[-0.31, -0.06, 0.11], [-0.50, -0.21, 0.12], [-0.70, -0.27, 0.11], [-0.94, -0.41, 0.10]],
    [[-0.35, -0.03, -0.11], [-0.55, -0.14, -0.12], [-0.76, -0.18, -0.11], [-0.98, -0.28, -0.10]],
  ];
  parts.push(curves('forelegs', foreLines, { w: 1.05 }));
  parts.push(curves('hindlegs', hindLines, { w: 1.05 }));

  return parts;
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

  // Bogenlängenproportionale Aufteilung zwischen Hirsch, Hügeln, 2 Seiden-Nordlichtbändern und Sternenstaub
  const stagLen = partsLength(spParts) * 1.12;
  const hillLen = partsLength(hillParts) * 0.76;
  const aurLen = 7.4 * 0.78;   // 2 weit geschwungene Seiden-Bänder hoch über dem Hirsch
  const trailLen = 3.2 * 0.65; // luftige Sternenstaub-Spur
  const [nStag, nHill, nAurora, nTrail] = share(k, [stagLen, hillLen, aurLen, trailLen]);

  const stagAsm = assemble(spParts, nStag);
  const stag = stagAsm.pts.map((p, j) => {
    const tg = stagAsm.tags[j];
    const col = tg === 'antlers'
      ? ANTLER_GOLD
      : (tg === 'forelegs' || tg === 'hindlegs') && p[1] < -0.33
        ? HOOF_COL
        : tg === 'chest' && p[1] < 0.14
          ? CHEST_IVORY
          : COAT;
    return { p: [p[0] * 1.12, p[1] * 1.12, p[2] * 1.12], tg, col };
  });

  const hillAsm = assemble(hillParts, nHill);
  const hill = hillAsm.pts.map((p, j) => ({
    p,
    tg: hillAsm.tags[j],
    col: hillAsm.tags[j] === 'spruce' ? SPRUCE_COL : hillAsm.tags[j] === 'snowBack' ? SNOW_BACK : SNOW_FRONT,
  }));

  // Zwei seidenweich geschwungene Nordlicht-Vorhangbänder hoch über dem Geweih (keine Kamm-Striche!)
  const nLow = Math.round(nAurora * 0.52);
  const nHigh = nAurora - nLow;
  const aurora = [];
  for (let i = 0; i < nLow; i++) {
    const s = (i + 0.5) / nLow;
    const x = lerp(-1.66, 1.66, s);
    const y = 0.92 + 0.20 * Math.sin(Math.PI * s) + 0.13 * Math.sin(TAU * 1.15 * s - 0.3);
    const z = -0.58 + 0.22 * Math.sin(TAU * 1.1 * s);
    const col = clampRGB(s < 0.55 ? mix(AUR_GREEN, AUR_CYAN, s / 0.55) : mix(AUR_CYAN, AUR_GREEN, ((s - 0.55) / 0.45) * 0.5));
    aurora.push({ p: [x, y, z], s, band: 0, col });
  }
  for (let i = 0; i < nHigh; i++) {
    const s = (i + 0.5) / nHigh;
    const x = lerp(-1.58, 1.58, s);
    const y = 1.14 + 0.18 * Math.sin(Math.PI * s) - 0.14 * Math.sin(TAU * 1.1 * s + 0.4);
    const z = -0.82 + 0.24 * Math.cos(TAU * 1.05 * s + 0.5);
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
      p: [lp.x - 0.18, lp.y - 0.28 + band * 0.085, band * 0.14],
      u: u * 0.92,
      col: i % 3 === 0 ? DUST_ICE : DUST_GOLD,
    });
  }

  return { stag, hill, aurora, trail, k };
}

function placeStag(p, pose, sc, o) {
  const ca = Math.cos(pose.a), sa = Math.sin(pose.a);
  const x = p[0] * sc, y = p[1] * sc, z = p[2] * sc;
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

  const SC = 0.88;
  const yawAt = (t) => 0.26 + 0.18 * Math.sin((t * TAU) / 14);

  const poseLit = (j, t, o) => {
    if (j < iHill) {
      const floatY = 0.035 * Math.sin((t * TAU) / 6.0);
      const pitchWobble = 0.045 * Math.sin((t * TAU) / 6.0 - 0.5);
      placeStag(m.stag[j].p, { x: 0.04, y: 0.10 + floatY, a: 0.14 + pitchWobble }, SC, o);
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
      const tg = m.stag[j].tg;
      if (tg === 'antlers') return 0.96 + 0.14 * (0.5 + 0.5 * Math.sin(t * 1.9 - m.stag[j].p[1] * 2.5));
      if (tg === 'rib') return 0.72;
      return 0.92;
    }
    if (j < iAur) return m.hill[j - iHill].tg === 'spruce' ? 0.76 : 0.82;
    if (j < iTrail) {
      const a = m.aurora[j - iAur];
      return 0.74 + 0.28 * (0.5 + 0.5 * Math.sin(1.4 * t - 5.4 * a.s + a.band * 1.8));
    }
    const tr = m.trail[j - iTrail];
    const wave = 0.5 + 0.5 * Math.sin(2.4 * t - tr.u * 9.0);
    return tr.u < 0.62 ? 0.62 + 0.42 * wave : 0.30 + 0.14 * wave;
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
  const fitPts = [0, 3.5, 7, 10.5, 14].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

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

  const SC = 0.82;
  const leapU = (t) => ease((t - 0.8) / 10.8);
  const yawAt = (t) => 0.28 - 0.38 * ease((t - 0.8) / 13.5);

  const poseLit = (j, t, o) => {
    const u = leapU(t);
    if (j < iHill) {
      placeStag(m.stag[j].p, leapAt(u), SC, o);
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
    const u = leapU(t);
    if (j < iHill) {
      const apex = 0.18 * Math.sin(Math.PI * u);
      const tg = m.stag[j].tg;
      if (tg === 'rib') return 0.72 + apex * 0.5;
      return (tg === 'antlers' ? 0.98 : 0.90) + apex;
    }
    if (j < iAur) return m.hill[j - iHill].tg === 'spruce' ? 0.76 : 0.82;
    if (j < iTrail) {
      const a = m.aurora[j - iAur];
      const boost = 0.22 * smooth((t - 3.2) / 3.0);
      return 0.62 + boost + 0.24 * (0.5 + 0.5 * Math.sin(1.4 * t - 5.4 * a.s + a.band * 1.8));
    }
    const tr = m.trail[j - iTrail];
    const wake = smooth((u - tr.u + 0.04) / 0.08);
    const tailGlow = Math.exp(-Math.max(0, u - tr.u) / 0.45);
    const pulse = 0.85 + 0.18 * Math.sin(2.4 * t - tr.u * 9.0);
    return 0.22 + wake * (0.52 + 0.46 * tailGlow) * pulse;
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
  const fitPts = [0, 3.2, 6.2, 9.2, 12, 15.5].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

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
