// Großes Motiv: Springender 3D-Hirsch / Rentiersprung über Schneehügel & Polarlichtbogen (3D und 3D+,
// ab 1000/1200 Drohnen, optimal bis 860 beleuchtete Drohnen).
// Plastischer 3D-Hirsch im Sprung (gewölbter Brustkorb mit Rippenreifen, stolzer Hals und Kopf,
// symmetrisches 6-Enden-Goldgeweih, angezogene Vorderläufe und gestreckte Hinterläufe) über einem
// geschwungenen Schneehügel-Kamm mit winterlichen Tannen und einem wogenden Nordlicht-Vorhangbogen.
//
//   reindeerLeap3d: der Hirsch schwebt im Gipfelpunkt seines Sprungs über dem Schneekamm; sanfter
//     3D-Schwenk zeigt Geweih und Tiefe, das Nordlicht wogt im Hintergrund, Sternenstaub zieht nach.
//   reindeerLeapStory: eleganter, geschmeidiger Parabelsprung von der linken auf die rechte Schneekuppe
//     mit aufleuchtender Sternenstaub-Spur im Kielwasser und strahlendem Polarlichtbogen darüber.
import { TAU, GOLD, CYAN, VIOLET, DIAMOND, ORANGE, mix, smooth, yaw, roll, pitch, part, act, sparkle, share } from '../../show-motion.js';
import { ellipsoid, tube, curves, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 860;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const clampRGB = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))));

const COAT = clampRGB([246, 198, 126]);
const CHEST_IVORY = clampRGB([252, 232, 194]);
const ANTLER_GOLD = clampRGB([255, 214, 84]);
const HOOF_COL = clampRGB(mix(GOLD, ORANGE, 0.5));
const SNOW_FRONT = clampRGB(DIAMOND);
const SNOW_BACK = clampRGB(mix(DIAMOND, CYAN, 0.38));
const SPRUCE_COL = clampRGB([102, 206, 174]);
const AUR_GREEN = clampRGB([88, 244, 152]);
const AUR_CYAN = clampRGB(CYAN);
const AUR_VIOLET = clampRGB(mix(VIOLET, [120, 118, 255], 0.35));
const DUST_GOLD = clampRGB([255, 226, 126]);
const DUST_ICE = clampRGB(DIAMOND);

/** Schneehügel-Höhenprofil (zwei Kuppen links/rechts, dazwischen das Tal für den Sprung). */
const hillY = (x) => -0.84 + 0.25 * Math.exp(-(((x + 1.05) / 0.62) ** 2)) + 0.24 * Math.exp(-(((x - 1.05) / 0.62) ** 2));
const backHillY = (x) => -0.58 + 0.32 * Math.exp(-(((x + 0.38) / 0.56) ** 2)) + 0.26 * Math.exp(-(((x - 0.72) / 0.52) ** 2));

/** Sprungparabel des Hirsches im Szenenrahmen (u ∈ [0, 1] von links nach rechts). */
const leapAt = (u) => ({
  x: lerp(-0.92, 0.92, u),
  y: lerp(-0.2, -0.2, u) + 0.64 * Math.sin(Math.PI * u),
  a: 0.26 * (1 - 2 * u), // steigt sanft an, waagerecht im Scheitel, neigt sich weich zur Landung
});

/** Baut den artikulierten 3D-Hirsch im Körperrahmen (Blick nach +x, Brustmitte im Ursprung). */
function stagParts() {
  const parts = [];
  // 1. Gewölbter Brustkorb mit Rippenreifen + muskulöse Hinterhand
  parts.push(ellipsoid('chest', [0.14, 0.04, 0], [0.28, 0.16, 0.135], { roll: 0.18, lat: [-0.52, 0.05, 0.55], mer: [0.35, -0.35], w: 1.0 }));
  parts.push(ellipsoid('hind', [-0.25, -0.02, 0], [0.22, 0.135, 0.118], { roll: -0.08, lat: [-0.45, 0.4], mer: [0.4], w: 0.9 }));
  // Rücken- und Bauchlinie + kurzer hochgestellter Schwanz
  parts.push(curves('spine', [
    [[-0.42, 0.04, 0], [-0.15, 0.08, 0], [0.16, 0.17, 0]],
    [[-0.3, -0.14, 0], [-0.04, -0.11, 0], [0.22, -0.09, 0]],
    [[-0.45, 0.03, 0], [-0.54, 0.12, 0], [-0.58, 0.09, 0]],
  ], { w: 0.95 }));

  // 2. Stolz aufgerichteter Hals & modellierter Kopf mit Schnauze und Ohren
  parts.push(tube('neck', [[0.26, 0.1, 0], [0.38, 0.3, 0], [0.47, 0.49, 0]], (s) => lerp(0.102, 0.068, s), { depth: 0.85, hoops: 2, crest: true, caps: [false, false], w: 0.95 }));
  parts.push(tube('head', [[0.45, 0.5, 0], [0.58, 0.48, 0], [0.7, 0.43, 0]], (s) => lerp(0.072, 0.034, s), { depth: 0.85, hoops: 1, crest: true, caps: [true, true], w: 1.0 }));
  const earLines = [];
  for (const s of [-1, 1]) {
    earLines.push([[0.44, 0.55, s * 0.05], [0.39, 0.65, s * 0.1], [0.46, 0.61, s * 0.07]]);
  }
  parts.push(curves('ears', earLines, { w: 0.9 }));

  // 3. Verästeltes 6-Enden-Goldgeweih (symmetrisch links & rechts, plastisch in z aufgefächert)
  const antlerLines = [];
  for (const s of [-1, 1]) {
    // Hauptstange von der Krone nach oben-hinten-außen
    antlerLines.push([
      [0.47, 0.56, s * 0.045],
      [0.41, 0.72, s * 0.14],
      [0.27, 0.86, s * 0.23],
      [0.14, 0.99, s * 0.28],
    ]);
    // 6 markante Enden je Seite: Augspross, Eisspross, Mittelspross + 3er-Krone
    antlerLines.push([[0.45, 0.64, s * 0.095], [0.6, 0.69, s * 0.135]]); // 1. Augspross
    antlerLines.push([[0.39, 0.73, s * 0.155], [0.53, 0.84, s * 0.205]]); // 2. Eisspross
    antlerLines.push([[0.31, 0.82, s * 0.21], [0.41, 0.98, s * 0.25]]); // 3. Mittelspross
    antlerLines.push([[0.22, 0.9, s * 0.25], [0.27, 1.08, s * 0.295]]); // 4. vorderes Kronenende
    antlerLines.push([[0.15, 0.97, s * 0.275], [0.11, 1.13, s * 0.335]]); // 5. mittleres Kronenende
    antlerLines.push([[0.18, 0.92, s * 0.26], [0.02, 1.04, s * 0.285]]); // 6. hinteres Kronenende
  }
  parts.push(curves('antlers', antlerLines, { w: 1.35 }));

  // 4. Artikuliert angezogene Vorderläufe & kraftvoll gestreckte Hinterläufe (links/rechts gestaffelt)
  const foreLines = [
    // Rechter Vorderlauf (etwas weiter vorn angezogen)
    [[0.26, -0.05, 0.1], [0.18, -0.19, 0.11], [0.41, -0.22, 0.11], [0.28, -0.35, 0.1]],
    // Linker Vorderlauf (eng unter die Brust gezogen)
    [[0.22, -0.06, -0.1], [0.12, -0.21, -0.11], [0.33, -0.28, -0.11], [0.18, -0.38, -0.1]],
  ];
  const hindLines = [
    // Rechter Hinterlauf (voll nach hinten gestreckt)
    [[-0.28, -0.06, 0.1], [-0.46, -0.19, 0.11], [-0.64, -0.25, 0.1], [-0.88, -0.38, 0.095]],
    // Linker Hinterlauf (leicht versetzt für dynamische Sprungtiefe)
    [[-0.31, -0.05, -0.1], [-0.49, -0.16, -0.11], [-0.69, -0.2, -0.1], [-0.92, -0.31, -0.095]],
  ];
  parts.push(curves('forelegs', foreLines, { w: 1.25 }));
  parts.push(curves('hindlegs', hindLines, { w: 1.25 }));

  return parts;
}

function buildModel(k) {
  const [nStag, nHill, nAurora, nTrail] = share(k, [1.55, 0.56, 0.62, 0.34]);

  // 1. Hirsch-Skelett (etwas großzügiger skaliert für klaren Mindestabstand auch bei 860 Drohnen)
  const stagAsm = assemble(stagParts(), nStag);
  const stag = stagAsm.pts.map((p, j) => {
    const tg = stagAsm.tags[j];
    const col = tg === 'antlers'
      ? ANTLER_GOLD
      : (tg === 'forelegs' || tg === 'hindlegs') && p[1] < -0.31
        ? HOOF_COL
        : tg === 'chest' && p[1] < 0
          ? CHEST_IVORY
          : COAT;
    return { p: [p[0] * 1.15, p[1] * 1.15, p[2] * 1.15], tg, col };
  });

  // 2. Schneehügel-Kämme + winterliche Tannen an den äußeren Hängen
  const frontRidge = Array.from({ length: 81 }, (_, i) => {
    const x = lerp(-1.72, 1.72, i / 80);
    return [x, hillY(x), 0.24];
  });
  const backRidge = Array.from({ length: 71 }, (_, i) => {
    const x = lerp(-1.62, 1.62, i / 70);
    return [x, backHillY(x), -0.46];
  });
  const hillParts = [
    curves('snowFront', [frontRidge], { w: 1.1 }),
    curves('snowBack', [backRidge], { w: 0.8 }),
  ];
  const treeSpecs = [[-1.46, 0.25], [-1.24, 0.31], [1.26, 0.29], [1.48, 0.24]];
  for (const [tx, h] of treeSpecs) {
    const ty = backHillY(tx);
    hillParts.push(curves('spruce', [
      [[tx - h * 0.36, ty, -0.42], [tx, ty + h, -0.42], [tx + h * 0.36, ty, -0.42]],
    ], { w: 0.9 }));
  }
  const hillAsm = assemble(hillParts, nHill);
  const hill = hillAsm.pts.map((p, j) => ({
    p,
    tg: hillAsm.tags[j],
    col: hillAsm.tags[j] === 'spruce' ? SPRUCE_COL : hillAsm.tags[j] === 'snowBack' ? SNOW_BACK : SNOW_FRONT,
  }));

  // 3. Schimmernder Polarlicht-Bogen hoch am Himmel dahinter (Unterkante + 14 lockere Strahlen)
  const nEdge = Math.round(nAurora * 0.36);
  const nRays = nAurora - nEdge;
  const aurora = [];
  const aurBase = (s) => [
    lerp(-1.55, 1.55, s),
    0.58 + 0.32 * Math.sin(Math.PI * s) + 0.06 * Math.sin(4.2 * s),
    -0.66 + 0.14 * Math.sin(TAU * s),
  ];
  for (let i = 0; i < nEdge; i++) {
    const s = (i + 0.5) / nEdge;
    aurora.push({ p: aurBase(s), s, f: 0, col: AUR_GREEN });
  }
  const RAYS = 14;
  const perRay = share(nRays, Array(RAYS).fill(1));
  for (let r = 0; r < RAYS; r++) {
    const s = (r + 0.5) / RAYS;
    const b = aurBase(s);
    const h = 0.34 * (0.65 + 0.35 * Math.sin(Math.PI * s));
    const cnt = perRay[r];
    for (let i = 0; i < cnt; i++) {
      const f = (i + 1) / cnt;
      const col = clampRGB(f < 0.45 ? mix(AUR_GREEN, AUR_CYAN, f / 0.45) : mix(AUR_CYAN, AUR_VIOLET, (f - 0.45) / 0.55));
      aurora.push({ p: [b[0], b[1] + 0.045 + f * h, b[2]], s, f, col });
    }
  }

  // 4. Funkelnde Sternenstaub-Spur entlang der Sprungparabel (zwei klar getrennte Lichtbahnen)
  const trail = [];
  const halfT = Math.ceil(nTrail / 2);
  for (let i = 0; i < nTrail; i++) {
    const band = i < halfT ? 1 : -1;
    const idx = i < halfT ? i : i - halfT;
    const cnt = i < halfT ? halfT : nTrail - halfT;
    const u = (idx + 0.5) / cnt;
    const lp = leapAt(u * 0.94);
    const ox = -0.18;
    const oy = -0.28 + band * 0.085;
    const oz = band * 0.14;
    trail.push({
      p: [lp.x + ox, lp.y + oy, oz],
      u: u * 0.94,
      col: i % 3 === 0 ? DUST_ICE : DUST_GOLD,
    });
  }

  return { stag, hill, aurora, trail, k };
}

/** Setzt eine Hirschdrohne (Körperrahmen) in Szenenpose { x, y, a } mit Skalierung sc. */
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
  const yawAt = (t) => 0.24 + 0.2 * Math.sin((t * TAU) / 14);

  const poseLit = (j, t, o) => {
    if (j < iHill) {
      const floatY = 0.036 * Math.sin((t * TAU) / 6.0);
      const pitchWobble = 0.05 * Math.sin((t * TAU) / 6.0 - 0.5);
      placeStag(m.stag[j].p, { x: 0.06, y: 0.34 + floatY, a: 0.14 + pitchWobble }, SC, o);
    } else if (j < iAur) {
      const p = m.hill[j - iHill].p;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < iTrail) {
      const a = m.aurora[j - iAur];
      const wave = Math.sin(1.2 * t - 5.2 * a.s);
      o[0] = a.p[0] + 0.025 * a.f * wave;
      o[1] = a.p[1] + 0.024 * a.f * Math.cos(1.0 * t - 3.8 * a.s);
      o[2] = a.p[2] + 0.075 * wave;
    } else {
      const tr = m.trail[j - iTrail];
      o[0] = tr.p[0];
      o[1] = tr.p[1] + 0.022 * Math.sin(t * 1.4 + tr.u * 8);
      o[2] = tr.p[2];
    }
    yaw(o, yawAt(t));
    pitch(o, 0.1);
    return o;
  };

  const lightLit = (j, t) => {
    if (j < iHill) return m.stag[j].tg === 'antlers' ? 1.15 + 0.18 * Math.sin(t * 2.2 + j * 0.2) : 0.98;
    if (j < iAur) return m.hill[j - iHill].tg === 'spruce' ? 0.86 : 0.9;
    if (j < iTrail) {
      const a = m.aurora[j - iAur];
      return 0.78 + 0.42 * (0.5 + 0.5 * Math.sin(1.5 * t - 6 * a.s - a.f * 2));
    }
    // Sternenstaub zieht besonders hinter dem Hirsch (links) aufleuchtend nach
    const tr = m.trail[j - iTrail];
    return tr.u < 0.62 ? sparkle(j, t, 0.78, 1.48) : 0.34 * sparkle(j, t, 0.7, 1.2);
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

  // Geschmeidiger Parabelsprung von links nach rechts über den Schneekamm (u monoton 0 -> 1)
  const leapU = (t) => ease((t - 0.8) / 10.8);
  const yawAt = (t) => 0.3 - 0.42 * ease((t - 0.8) / 13.5);

  const poseLit = (j, t, o) => {
    const u = leapU(t);
    if (j < iHill) {
      placeStag(m.stag[j].p, leapAt(u), SC, o);
    } else if (j < iAur) {
      const p = m.hill[j - iHill].p;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < iTrail) {
      const a = m.aurora[j - iAur];
      const wave = Math.sin(1.25 * t - 5.2 * a.s);
      o[0] = a.p[0] + 0.025 * a.f * wave;
      o[1] = a.p[1] + 0.022 * a.f * Math.cos(1.0 * t - 3.6 * a.s);
      o[2] = a.p[2] + 0.075 * wave;
    } else {
      const tr = m.trail[j - iTrail];
      o[0] = tr.p[0];
      o[1] = tr.p[1] + 0.018 * Math.sin(t * 1.4 + tr.u * 8);
      o[2] = tr.p[2];
    }
    yaw(o, yawAt(t));
    pitch(o, 0.1);
    return o;
  };

  const lightLit = (j, t) => {
    const u = leapU(t);
    if (j < iHill) {
      const apex = 0.3 * Math.sin(Math.PI * u);
      return (m.stag[j].tg === 'antlers' ? 1.12 : 0.96) + apex;
    }
    if (j < iAur) return m.hill[j - iHill].tg === 'spruce' ? 0.85 : 0.9;
    if (j < iTrail) {
      const a = m.aurora[j - iAur];
      const boost = 0.35 * smooth((t - 3.2) / 3.0);
      return 0.65 + boost + 0.38 * (0.5 + 0.5 * Math.sin(1.6 * t - 6 * a.s - a.f * 2));
    }
    // Sternenstaub leuchtet exakt im Kielwasser des springenden Hirsches auf
    const tr = m.trail[j - iTrail];
    const wake = smooth((u - tr.u + 0.04) / 0.08);
    const tailGlow = Math.exp(-Math.max(0, u - tr.u) / 0.45);
    return 0.22 + wake * (0.65 + 0.72 * tailGlow) * sparkle(j, t, 0.88, 1.22);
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
