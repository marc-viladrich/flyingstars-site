// Phönix — monumentaler aufsteigender 3D-Feuervogel mit geschupptem, mehrstufigem Federkleid (CAP = 780).
// Inspiriert von großen 800-Drohnen-Shows: gewaltige, breit gefächerte und kühn nach oben geschwungene
// U-/V-Schwingen (~3,32 Einheiten Spannweite) mit fünf sauber getrennten Federebenen (schwungvolle Leitkante,
// warmer innerer Deckfederbogen, 6 weit aufgefächerte, geschmeidig aufwärts geschwungene Handschwingen-Klingen
// mit 5 äußeren Schuppenbögen, 6 fließende S-Kurven-Armschwingen und 2 luftige mittlere Deckwellen), schlanker
// aufrechter Leuchtkörper mit edlem Greifvogel-Profilkopf, scharfem Hakenschnabel und 3 kalligrafischen
// S-Flammen-Kronenfedern sowie eine üppige, 7-strängige 3D-Schweifkaskade aus flüssigen Flammenbändern.
//
//   phoenix3d:    Majestätischer Schwingenflug mit elastischer Federwelle (Schulter → Spitze), sanftem 3D-Schwenk
//                 und pulsierenden Gold-zu-Karmesin-Feuerwellen vom Herzen bis in die Spitzen.
//   phoenixStory: Drei nahtlose Akte — leuchtender Aufstieg → volles Entfalten der Schwingen → heroischer Feuerflug
//                 (Beat 2 ist zugleich der voll entfaltete Showstopper-Teaser).
import { TAU, mix, smooth, yaw, pitch, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 780;
const lerp = (a, b, u) => a + (b - a) * u;
const clamp01 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u);
const ease = (u) => {
  const c = clamp01(u);
  return c * c * c * (c * (c * 6 - 15) + 10);
};

// Feuerpalette ohne nearWhite()-Konflikt (b <= 165, r - b >= 85 -> echtes Gold/Feuer in HORIZON & ODYSSEY)
const IVORY_GOLD = [255, 230, 158]; // strahlender Warmweiß-Gold-Kern (Brust, Herz, Auge, Schnabel)
const SUN_GOLD   = [255, 198, 74];  // leuchtendes Sonnengold
const AMBER      = [255, 138, 30];  // sattes Bernstein-Orange
const FLAME_ORG  = [248, 78, 22];   // glühendes Flammenorange
const CRIMSON    = [224, 34, 30];   // tiefes Phönix-Karmesinrot
const DEEP_EMBER = [188, 22, 26];   // satte Rubinglut an den äußersten Spitzen

/** Reicher Feuerverlauf: Elfenbein-Gold → Sonnengold → Bernstein → Flammenorange → Karmesin → Rubinglut. */
function fireGrad(u) {
  const c = clamp01(u);
  if (c < 0.14) return mix(IVORY_GOLD, SUN_GOLD, c / 0.14);
  if (c < 0.32) return mix(SUN_GOLD, AMBER, (c - 0.14) / 0.18);
  if (c < 0.54) return mix(AMBER, FLAME_ORG, (c - 0.32) / 0.22);
  if (c < 0.80) return mix(FLAME_ORG, CRIMSON, (c - 0.54) / 0.26);
  return mix(CRIMSON, DEEP_EMBER, (c - 0.80) / 0.20);
}

/** Glatte kubische Bézier-Kurve in 3D mit n Punkten. */
function bezier(p0, p1, p2, p3, n = 22) {
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1), u = 1 - t;
    const b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
    return [
      b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
      b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1],
      b0 * p0[2] + b1 * p1[2] + b2 * p2[2] + b3 * p3[2],
    ];
  });
}

/** Catmull-Rom-Spline durch 3D-Stützpunkte für fließende kalligrafische Bögen. */
function spline(ctrl, per = 9) {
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

/** Gesamte gewichtete Bogenlänge einer Teileliste für gleichmäßigen, luftigen Drohnenabstand. */
function partsLength(parts) {
  let total = 0;
  for (const p of parts) {
    if (!p.lines) continue;
    const w = p.w ?? 1;
    for (const l of p.lines) {
      const pts = l.pts ?? l;
      for (let i = 1; i < pts.length; i++) {
        total += Math.hypot(
          pts[i][0] - pts[i - 1][0],
          pts[i][1] - pts[i - 1][1],
          (pts[i][2] || 0) - (pts[i - 1][2] || 0),
        ) * w;
      }
      if (l.closed && pts.length > 2) {
        const a = pts[0], b = pts[pts.length - 1];
        total += Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0)) * w;
      }
    }
  }
  return total;
}

// ---------------------------------------------------------------------------------------------------------------------
// Monumentaler 3D-Bauplan (heroische Front-Silhouette mit stolzem Profilkopf nach rechts):
// - Spannweite x ∈ [-1.66, +1.66] (3,32 Einheiten), Höhe y ∈ [-1.16, +1.06] (2,22 Einheiten -> 1,50-Verhältnis)
// - Plastische 3D-Wölbung z ∈ [-0.14, +0.17]: vorgewölbte Brust & innere Schulterbögen, sanft nach hinten-oben
//   schwingende Spitzen (bleiben auch bei ±32° 3/4-Drehung breit, geschichtet und majestätisch lesbar!)
// ---------------------------------------------------------------------------------------------------------------------
const HEART = [0.0, 0.14, 0.12];
const SHOULDER_L = [-0.13, 0.08, 0.06];
const SHOULDER_R = [0.13, 0.08, 0.06];
const WAIST = [0.0, -0.22, 0.01];

/** Schlanker aufrechter Leuchtkörper, eleganter S-Hals, stolzer Profilkopf & 3 S-geschwungene Flammen-Kronenfedern. */
function bodyParts() {
  // Schlanke, nahtlose Sanduhr-Silhouette vom Hinterkopf/Kehle bis zur schmalen Taille
  const contourL = spline([
    [-0.06, 0.58, 0.06],  // Hinterkopf / oberer Nacken
    [-0.09, 0.40, 0.07],  // geschmeidiger S-Hals
    [-0.14, 0.16, 0.09],  // gewölbte linke Brust
    [-0.10, -0.06, 0.06], // schlanke Flanke
    [-0.04, -0.22, 0.01], // schmale Taille
  ], 10);

  const contourR = spline([
    [0.06, 0.50, 0.11],   // Kehle nahtlos aus dem Unterschnabel
    [0.08, 0.34, 0.13],   // vorderer S-Halsbogen
    [0.14, 0.15, 0.11],   // stolze rechte Brust
    [0.10, -0.06, 0.06],  // schlanke Flanke
    [0.04, -0.22, 0.01],  // schmale Taille
  ], 10);

  // Sanft S-geschwungener vorderer Brustgrat (organische 3D-Wölbung zum Publikum hin)
  const sternum = spline([
    [0.02, 0.42, 0.14],
    [0.02, 0.20, 0.17],
    [-0.01, -0.02, 0.13],
    [0.00, -0.18, 0.05],
  ], 9);

  // Rückgrat in der Tiefe (-z) für echte 3D-Plastik beim Schwenken (endet sauber über der Taille)
  const dorsal = spline([
    [-0.03, 0.48, -0.02],
    [-0.01, 0.21, -0.08],
    [0.00, -0.02, -0.08],
    [0.00, -0.16, -0.04],
  ], 8);

  // Edler Greifvogel-/Phönix-Profilkopf (blickt stolz nach rechts) mit scharfem, nobel gekrümmtem Hakenschnabel
  const crownBeak = spline([
    [-0.06, 0.59, 0.06],  // Hinterkopf
    [0.04, 0.65, 0.11],   // stolze Stirn
    [0.17, 0.61, 0.14],   // gebogener Schnabelrücken
    [0.25, 0.48, 0.16],   // scharfe Hakenspitze
  ], 9);
  const lowerBeak = bezier(
    [0.21, 0.50, 0.15],
    [0.15, 0.52, 0.14],
    [0.10, 0.51, 0.12],
    [0.06, 0.50, 0.11],
    9,
  );

  // Drei kalligrafische, erst nach hinten und dann flammend nach oben geschwungene S-Kronenfedern
  const crestMain = bezier(
    [0.00, 0.64, 0.09],
    [-0.14, 0.67, 0.04],
    [-0.27, 0.75, -0.01],
    [-0.22, 0.92, -0.04], // geschwungener aufwärts züngelnder Flammenhaken
    20,
  );
  const crestMid = bezier(
    [-0.05, 0.61, 0.06],
    [-0.19, 0.62, 0.01],
    [-0.31, 0.68, -0.04],
    [-0.34, 0.80, -0.07],
    18,
  );
  const crestNape = bezier(
    [-0.07, 0.56, 0.05],
    [-0.21, 0.55, 0.00],
    [-0.33, 0.57, -0.04],
    [-0.40, 0.64, -0.08],
    16,
  );

  return [
    curves('torso', [contourL, contourR, sternum, dorsal], { w: 1.0 }),
    curves('head', [crownBeak, lowerBeak], { w: 1.12 }),
    curves('crest', [crestMain, crestMid, crestNape], { w: 1.04 }),
    spot('eye', [0.072, 0.590, 0.138], 1, 0.018),
  ];
}

/**
 * Gewaltige, breit und geschwungen gefächerte 5-stufige Phönix-Schwinge (s = -1 links, +1 rechts):
 * - Ebene 1: Schwungvolle U-/V-Leitkante (höchste aufwärts gekrümmte Spitze bei x = 1,35, y = 1,06) + Deckfederbogen
 * - Ebene 2: 6 weit aufgefächerte, konkav nach oben geschwungene Handschwingen-Flammenklingen (x bis ±1,66)
 * - Ebene 3: 5 geschwungene äußere Schuppen-Spitzenbögen im weiten Außenbereich (x > 1,04), null Innen-Unruhe!
 * - Ebene 4: 6 tiefe, rhythmisch geschuppte S-Kurven-Armschwingen (weiche Feuerwellen, nahtlos an der Brust)
 * - Ebene 5: 2 luftige mittlere Deckwellen im großzügigen Flügelinneren
 */
function wingParts(s) {
  const pt = (x, y, z) => [s * x, y, z];

  // Ebene 1: Majestätische U-/V-Leitkante mit schwungvoll aufwärts gekrümmter Spitze & Deckfederbogen
  const lead = spline([
    pt(0.13, 0.11, 0.06),
    pt(0.42, 0.16, 0.11),
    pt(0.76, 0.39, 0.11),
    pt(1.08, 0.70, 0.03),
    pt(1.35, 1.06, -0.08),
  ], 10);

  const covert = spline([
    pt(0.14, 0.01, 0.08),
    pt(0.44, 0.06, 0.13),
    pt(0.74, 0.24, 0.11),
    pt(1.01, 0.47, 0.04),
  ], 9);

  // Ebene 2: 6 lange, organisch konkav nach oben geschwungene Handschwingen (Flammen-Säbelkurven!)
  // Kontrollpunkte senken sich sanft nach außen und schwingen im äußeren Drittel kraftvoll AUFWÄRTS in Flammenspitzen!
  const primarySpecs = [
    [[0.85, 0.46, 0.08], [1.14, 0.56, 0.02], [1.38, 0.73, -0.04], [1.53, 0.96, -0.10]], // P1
    [[0.81, 0.35, 0.08], [1.15, 0.42, 0.01], [1.45, 0.56, -0.06], [1.65, 0.80, -0.12]], // P2 (längste Schwingenspitze!)
    [[0.76, 0.24, 0.08], [1.11, 0.28, 0.00], [1.42, 0.39, -0.07], [1.66, 0.61, -0.13]], // P3 (weiteste Außenklinge!)
    [[0.70, 0.14, 0.07], [1.04, 0.16, -0.01], [1.35, 0.24, -0.08], [1.59, 0.42, -0.13]], // P4
    [[0.63, 0.05, 0.06], [0.95, 0.05, -0.01], [1.24, 0.10, -0.08], [1.48, 0.24, -0.12]], // P5 (goldener Schuppen-Schwung!)
    [[0.55, -0.02, 0.05], [0.85, -0.04, -0.02], [1.12, -0.01, -0.08], [1.34, 0.09, -0.11]], // P6
  ];
  const primaries = primarySpecs.map(([a, b, c, d]) => bezier(pt(...a), pt(...b), pt(...c), pt(...d), 18));

  // Ebene 3: 5 konkav aufwärts geschwungene äußere Federfahnen-Bögen (sauber in den weiten Spitzen-Zwischenräumen)
  const vaneSpecs = [
    [[1.05, 0.62, 0.04], [1.23, 0.72, -0.01], [1.36, 0.86, -0.06], [1.44, 1.01, -0.09]],
    [[1.12, 0.50, 0.01], [1.32, 0.59, -0.04], [1.49, 0.72, -0.08], [1.60, 0.88, -0.11]],
    [[1.12, 0.36, 0.00], [1.34, 0.42, -0.05], [1.52, 0.53, -0.09], [1.65, 0.70, -0.13]],
    [[1.06, 0.22, -0.01], [1.28, 0.27, -0.05], [1.47, 0.36, -0.09], [1.62, 0.51, -0.13]],
    [[0.97, 0.10, -0.01], [1.18, 0.13, -0.05], [1.37, 0.19, -0.09], [1.52, 0.32, -0.12]],
  ];
  const vanes = vaneSpecs.map(([a, b, c, d]) => bezier(pt(...a), pt(...b), pt(...c), pt(...d), 14));

  // Ebene 4: 6 tiefe, weich geschuppte S-Armschwingen (rhythmische Feuerwellen, nahtlos an die Schulter gebunden)
  const secondarySpecs = [
    [[0.49, -0.04, 0.05], [0.75, -0.11, -0.01], [1.02, -0.12, -0.06], [1.23, -0.04, -0.10]], // S1
    [[0.41, -0.07, 0.04], [0.65, -0.18, -0.01], [0.90, -0.22, -0.06], [1.10, -0.16, -0.10]], // S2
    [[0.34, -0.10, 0.04], [0.56, -0.23, -0.01], [0.78, -0.29, -0.05], [0.96, -0.25, -0.09]], // S3
    [[0.27, -0.11, 0.03], [0.47, -0.26, 0.00], [0.65, -0.33, -0.04], [0.81, -0.30, -0.07]],  // S4
    [[0.20, -0.11, 0.03], [0.37, -0.26, 0.00], [0.52, -0.34, -0.03], [0.66, -0.33, -0.06]],  // S5
    [[0.14, -0.10, 0.03], [0.26, -0.23, 0.00], [0.38, -0.30, -0.02], [0.50, -0.31, -0.04]],  // S6 (nahtlos zur Flanke)
  ];
  const secondaries = secondarySpecs.map(([a, b, c, d]) => bezier(pt(...a), pt(...b), pt(...c), pt(...d), 14));

  // Ebene 5: 2 luftige mittlere Deckwellen (schließen die innere Schulter organisch an das Gefieder an)
  const midCovertSpecs = [
    [[0.57, 0.11, 0.08], [0.77, 0.10, 0.04], [0.96, 0.14, 0.00], [1.11, 0.24, -0.04]],
    [[0.24, -0.04, 0.07], [0.45, -0.10, 0.04], [0.66, -0.10, 0.00], [0.85, -0.04, -0.04]],
  ];
  const midCoverts = midCovertSpecs.map(([a, b, c, d]) => bezier(pt(...a), pt(...b), pt(...c), pt(...d), 13));

  const tag = (name) => `${name}${s < 0 ? 'L' : 'R'}`;
  return [
    curves(tag('lead'), [lead], { w: 1.08 }),
    curves(tag('covert'), [covert], { w: 0.96 }),
    curves(tag('primary'), primaries, { w: 1.0 }),
    curves(tag('vane'), vanes, { w: 0.90 }),
    curves(tag('secondary'), secondaries, { w: 0.96 }),
    curves(tag('scallop'), midCoverts, { w: 0.86 }),
  ];
}

/**
 * Lange, flüssig-königliche 7-strängige Flammenband-Schweifkaskade (y: -0.22 bis -1.16):
 * Gestaffelte Ansätze unter der schmalen Taille, harmonisch herabfließende 3D-S-Bänder mit graziösen
 * seitlichen Flammenzüngeln und glühenden Spitzen.
 */
function tailParts() {
  // 1. Linkes Hauptband: tiefster, souveräner S-Bogen bis y = -1.16
  const ribbon0 = spline([
    [-0.02, -0.23, 0.02],
    [-0.07, -0.46, 0.07],
    [-0.12, -0.74, 0.04],
    [-0.07, -0.99, -0.05],
    [0.01, -1.16, -0.09],
  ], 10);

  // 2. Rechtes Hauptband: verwobene Gegen-S-Kurve bis y = -1.12 (mit warmgoldenen Glutspitzen)
  const ribbon1 = spline([
    [0.02, -0.23, -0.02],
    [0.08, -0.47, -0.07],
    [0.12, -0.74, 0.04],
    [0.06, -0.96, 0.09],
    [0.13, -1.12, 0.04],
  ], 10);

  // 3. Mittleres linkes Flammenband
  const ribbon2 = spline([
    [-0.05, -0.28, -0.03],
    [-0.15, -0.50, -0.08],
    [-0.19, -0.75, -0.10],
    [-0.15, -0.94, -0.06],
    [-0.21, -1.04, -0.02],
  ], 9);

  // 4. Mittleres rechtes Flammenband
  const ribbon3 = spline([
    [0.05, -0.28, 0.04],
    [0.15, -0.50, 0.09],
    [0.20, -0.74, 0.06],
    [0.16, -0.93, -0.01],
    [0.23, -1.02, -0.06],
  ], 9);

  // 5. Äußeres linkes Flammenzüngeln (schwingt graziös nach links aus)
  const ribbon4 = spline([
    [-0.07, -0.32, 0.03],
    [-0.19, -0.47, 0.07],
    [-0.27, -0.63, 0.04],
    [-0.25, -0.74, -0.01],
    [-0.33, -0.80, -0.05],
  ], 8);

  // 6. Äußeres rechtes Flammenzüngeln (schwingt graziös nach rechts aus)
  const ribbon5 = spline([
    [0.07, -0.32, -0.03],
    [0.20, -0.48, -0.06],
    [0.28, -0.65, -0.07],
    [0.26, -0.76, -0.03],
    [0.34, -0.83, 0.02],
  ], 8);

  // 7. Zentrales vorderes Leuchtband (3D-Fülle nach vorn +z)
  const ribbon6 = spline([
    [0.00, -0.27, 0.06],
    [0.01, -0.49, 0.12],
    [-0.03, -0.71, 0.09],
    [0.03, -0.86, 0.03],
    [-0.01, -0.96, -0.02],
  ], 8);

  return [
    curves('tailMain', [ribbon0, ribbon1], { w: 1.06 }),
    curves('tailMid', [ribbon2, ribbon3, ribbon6], { w: 0.96 }),
    curves('tailOuter', [ribbon4, ribbon5], { w: 0.90 }),
  ];
}

/**
 * Elastischer, majestätischer Flügelschlag mit echter Federwellen-Verzögerung:
 * Schulter führt den Schlag, Mittelflügel folgt, äußere Handschwingen federn geschmeidig nach und wölben sich in z.
 */
function flapWing(p, S, s, phase, amp, spread, liftBias, o) {
  const dx = (p[0] - S[0]) * spread;
  const dy = p[1] - S[1];
  const dz = p[2] - S[2];
  const dist = Math.hypot(dx, dy);
  const u = clamp01(dist / 1.76);

  const waveAng = amp * Math.sin(phase - u * 0.62);
  const tipFlex = amp * 0.28 * u * u * Math.sin(phase - u * 0.94);
  const a = s * ((liftBias + waveAng) * (0.35 + 0.65 * u) + tipFlex);
  const c = Math.cos(a), sn = Math.sin(a);

  const zBillow = -0.08 * (amp / 0.19) * u * Math.cos(phase - u * 0.62) - 0.09 * (1 - spread) * u;

  o[0] = S[0] + dx * c - dy * sn;
  o[1] = S[1] + dx * sn + dy * c;
  o[2] = S[2] + dz + zBillow;
  return o;
}

/** Weicher gaußscher Goldglut-Akzent für seidig-malerische Farbübergänge (keine harten Farbsprünge). */
const softSpot = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));

/** Bogenlängenproportionale Modellmontage — einheitlicher, luftiger Drohnenabstand über den gesamten Phönix. */
function buildPhoenix(k) {
  const pBody = bodyParts();
  const pWL = wingParts(-1);
  const pWR = wingParts(1);
  const pTail = tailParts();

  const lengths = [partsLength(pBody), partsLength(pWL), partsLength(pWR), partsLength(pTail)];
  const counts = share(k, lengths);

  const mBody = assemble(pBody, counts[0]);
  const mWL = assemble(pWL, counts[1]);
  const mWR = assemble(pWR, counts[2]);
  const mTail = assemble(pTail, counts[3]);

  const O_WL = counts[0];
  const O_WR = O_WL + counts[1];
  const O_TA = O_WR + counts[2];

  const wingColor = (p, tag, S) => {
    const ax = Math.abs(p[0]);
    const dist = Math.hypot(p[0] - S[0], p[1] - S[1]);
    const u = clamp01(dist / 1.72);

    // Seidige goldene Lichtakzente wie im 800er-Original (mittleres Außen-Schuppenfeld & innerer unterer Flügelsaum)
    const midOuterGlow = softSpot(ax, p[1], 1.32, 0.18, 0.28, 0.18);
    const lowerInnerGlow = softSpot(ax, p[1], 0.66, -0.30, 0.24, 0.12);

    if (tag.startsWith('covert')) return fireGrad(0.10 + 0.56 * u);
    if (tag.startsWith('lead')) return fireGrad(0.14 + 0.78 * u);
    if (tag.startsWith('scallop')) return fireGrad(0.30 + 0.44 * u);
    if (tag.startsWith('secondary')) {
      return mix(fireGrad(0.32 + 0.58 * u), SUN_GOLD, lowerInnerGlow * 0.42);
    }
    if (tag.startsWith('vane')) {
      return mix(fireGrad(0.58 + 0.40 * u), SUN_GOLD, midOuterGlow * 0.52);
    }
    return mix(fireGrad(0.42 + 0.58 * u), SUN_GOLD, midOuterGlow * 0.44);
  };

  const cols = [
    ...mBody.pts.map((p, i) => {
      const tg = mBody.tags[i];
      if (tg === 'eye') return IVORY_GOLD;
      if (tg === 'head') return mix(IVORY_GOLD, SUN_GOLD, 0.44);
      if (tg === 'crest') {
        const u = clamp01(Math.hypot(p[0] + 0.02, p[1] - 0.61) / 0.40);
        return fireGrad(0.16 + 0.80 * u);
      }
      const d = Math.hypot((p[0] - HEART[0]) * 1.8, (p[1] - HEART[1]) * 0.95);
      const backDepth = p[2] < 0 ? 0.28 : 0;
      return fireGrad(Math.min(0.62, 0.03 + 0.48 * clamp01(d / 0.52) + backDepth));
    }),
    ...mWL.pts.map((p, i) => wingColor(p, mWL.tags[i], SHOULDER_L)),
    ...mWR.pts.map((p, i) => wingColor(p, mWR.tags[i], SHOULDER_R)),
    ...mTail.pts.map((p, i) => {
      const tg = mTail.tags[i];
      const u = clamp01((WAIST[1] - p[1]) / 0.94);
      const innerGold = tg === 'tailMain' ? smooth((u - 0.60) / 0.34) * 0.44 : 0;
      return mix(fireGrad(0.18 + 0.82 * u), SUN_GOLD, innerGold);
    }),
  ];

  const crestMeta = mBody.pts.map((p, i) => (
    mBody.tags[i] === 'crest' ? clamp01(Math.hypot(p[0] + 0.02, p[1] - 0.61) / 0.40) : 0
  ));
  const radWL = mWL.pts.map((p) => Math.hypot(p[0] - SHOULDER_L[0], p[1] - SHOULDER_L[1]));
  const radWR = mWR.pts.map((p) => Math.hypot(p[0] - SHOULDER_R[0], p[1] - SHOULDER_R[1]));
  const tailMeta = mTail.pts.map((p) => {
    const u = clamp01((WAIST[1] - p[1]) / 0.94);
    const ribbonPhase = Math.atan2(p[2], p[0] * 1.4);
    return { u, ribbonPhase };
  });

  return { mBody, mWL, mWR, mTail, O_WL, O_WR, O_TA, cols, crestMeta, radWL, radWR, tailMeta };
}

/**
 * Gezielte, organische Feuerwelle vom Herzen in die Schwingen- und Schweifspitzen:
 * Hält satte Karmesin-/Orange-Farben unverwässert und legt einen sanften weißgoldenen Glutpuls darüber.
 */
function fireWave(dist, t, speed = 0.72, span = 2.15, base = 0.93, boost = 0.22) {
  const head = ((t * speed) % (span + 0.75)) - 0.35;
  const d = dist - head;
  const w = d < 0 ? 0.30 : 0.14;
  return base + boost * Math.exp(-((d / w) ** 2));
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Monumentaler Phönix im ruhigen, kraftvollen Schwingenflug
// FLAP_PERIOD = 4.4 s, YAW_PERIOD = 13.2 s (= 3 × FLAP_PERIOD), PH0 = 0.56 -> stolze offene Ruhepose bei t = 0!
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 13.2;
const FLAP_PERIOD = 4.4;
const YAW_PERIOD = 13.2;
const PH0 = 0.56;

function phoenix3d(n, caption) {
  const k = Math.min(n, CAP);
  const M = buildPhoenix(k);
  const { mBody, mWL, mWR, mTail, O_WL, O_WR, O_TA, cols, crestMeta, radWL, radWR, tailMeta } = M;

  const pose = (j, t, o) => {
    const ph = PH0 + (t * TAU) / FLAP_PERIOD;
    const lift = -0.048 * Math.sin(ph - 0.32);

    if (j < O_WL) {
      const p = mBody.pts[j];
      const cu = crestMeta[j];
      if (cu > 0) {
        const w = cu * cu;
        o[0] = p[0] + 0.028 * w * Math.sin(ph - cu * 1.2);
        o[1] = p[1] + lift + 0.022 * w * Math.cos(ph - cu * 1.1);
        o[2] = p[2] + 0.024 * w * Math.sin(ph - cu * 1.4);
      } else {
        o[0] = p[0];
        o[1] = p[1] + lift;
        o[2] = p[2];
      }
    } else if (j < O_WR) {
      flapWing(mWL.pts[j - O_WL], SHOULDER_L, -1, ph, 0.19, 1.0, 0.0, o);
      o[1] += lift;
    } else if (j < O_TA) {
      flapWing(mWR.pts[j - O_WR], SHOULDER_R, 1, ph, 0.19, 1.0, 0.0, o);
      o[1] += lift;
    } else {
      const idx = j - O_TA;
      const p = mTail.pts[idx];
      const { u, ribbonPhase } = tailMeta[idx];
      const w = u * Math.sqrt(u);
      o[0] = p[0] + 0.062 * w * Math.sin(ph - u * 2.1 + ribbonPhase * 0.32);
      o[1] = p[1] + lift + 0.018 * w * Math.cos(ph - u * 1.7);
      o[2] = p[2] + 0.064 * w * Math.cos(ph - u * 2.3 + ribbonPhase * 0.42);
    }

    yaw(o, 0.29 * Math.sin((t * TAU) / YAW_PERIOD));
    pitch(o, 0.07);
    return o;
  };

  const light = (j, t) => {
    if (j < O_WL) {
      const tg = mBody.tags[j];
      if (tg === 'eye') return 1.34;
      if (tg === 'head') return 1.03;
      if (tg === 'crest') return fireWave(crestMeta[j] * 1.2, t, 0.78, 1.4, 0.94, 0.22);
      const d = Math.hypot(mBody.pts[j][0] - HEART[0], mBody.pts[j][1] - HEART[1]);
      return 1.01 + 0.12 * (0.5 + 0.5 * Math.sin(t * 2.1 - d * 3.0));
    }
    if (j < O_WR) return fireWave(radWL[j - O_WL], t, 0.74, 1.95, 0.93, 0.22);
    if (j < O_TA) return fireWave(radWR[j - O_WR], t, 0.74, 1.95, 0.93, 0.22);
    return fireWave(tailMeta[j - O_TA].u * 1.50, t - 0.32, 0.64, 1.70, 0.93, 0.23);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 1.1, 2.2, 3.3, 6.6, 9.9, HOLD_3D]
    .flatMap((t) => at(t).map((p) => p.slice(0, 3)))
    .filter((_, i) => i % 2 === 0);

  const parts = [
    part('koerper', litPts.slice(0, O_WL), { rigid: true }),
    part('fluegelL', litPts.slice(O_WL, O_WR), { rigid: true }),
    part('fluegelR', litPts.slice(O_WR, O_TA), { rigid: true }),
    part('schweif', litPts.slice(O_TA), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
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
// 3D+ Story: Drei nahtlose Akte (Aufstieg aus der Glut → volles Entfalten der Schwingen → majestätischer Feuerflug)
// Beat 2 (all.at(-1)) zeigt den voll entfalteten, lebendig schwingenden Phönix — zugleich Homepage-Teaser-Highlight!
// ---------------------------------------------------------------------------------------------------------------------
const H0 = 4.4;
const H1 = 4.8;
const H2 = 8.8; // genau 2 volle Flügelschläge (2 × 4.4 s)

function phoenixStory(n, caption) {
  const k = Math.min(n, CAP);
  const M = buildPhoenix(k);
  const { mBody, mWL, mWR, mTail, O_WL, O_WR, O_TA, cols, crestMeta, radWL, radWR, tailMeta } = M;

  const pose2 = (j, t, o) => {
    const ph = PH0 + (t * TAU) / FLAP_PERIOD;
    const lift = 0.04 - 0.046 * Math.sin(ph - 0.32);

    if (j < O_WL) {
      const p = mBody.pts[j];
      const cu = crestMeta[j];
      if (cu > 0) {
        const w = cu * cu;
        o[0] = p[0] + 0.026 * w * Math.sin(ph - cu * 1.2);
        o[1] = p[1] + lift + 0.020 * w * Math.cos(ph - cu * 1.1);
        o[2] = p[2] + 0.022 * w * Math.sin(ph - cu * 1.4);
      } else {
        o[0] = p[0]; o[1] = p[1] + lift; o[2] = p[2];
      }
    } else if (j < O_WR) {
      flapWing(mWL.pts[j - O_WL], SHOULDER_L, -1, ph, 0.19, 1.0, 0.0, o);
      o[1] += lift;
    } else if (j < O_TA) {
      flapWing(mWR.pts[j - O_WR], SHOULDER_R, 1, ph, 0.19, 1.0, 0.0, o);
      o[1] += lift;
    } else {
      const idx = j - O_TA;
      const p = mTail.pts[idx];
      const { u, ribbonPhase } = tailMeta[idx];
      const w = u * Math.sqrt(u);
      o[0] = p[0] + 0.060 * w * Math.sin(ph - u * 2.1 + ribbonPhase * 0.32);
      o[1] = p[1] + lift + 0.018 * w * Math.cos(ph - u * 1.7);
      o[2] = p[2] + 0.062 * w * Math.cos(ph - u * 2.3 + ribbonPhase * 0.42);
    }

    yaw(o, 0.28 * Math.sin((t * TAU) / YAW_PERIOD));
    pitch(o, 0.07);
    return o;
  };

  const p2Start = Array.from({ length: k }, (_, j) => pose2(j, 0, [0, 0, 0]));

  const makeRisePose = (j, liftY, spread, liftBias, yawAng, o) => {
    if (j < O_WL) {
      const p = mBody.pts[j];
      o[0] = p[0]; o[1] = p[1] + liftY; o[2] = p[2];
    } else if (j < O_WR) {
      flapWing(mWL.pts[j - O_WL], SHOULDER_L, -1, 0, 0.0, spread, liftBias, o);
      o[1] += liftY;
    } else if (j < O_TA) {
      flapWing(mWR.pts[j - O_WR], SHOULDER_R, 1, 0, 0.0, spread, liftBias, o);
      o[1] += liftY;
    } else {
      const p = mTail.pts[j - O_TA];
      o[0] = p[0] * (0.86 + 0.14 * spread);
      o[1] = p[1] + liftY;
      o[2] = p[2];
    }
    yaw(o, yawAng);
    pitch(o, 0.07);
    return o;
  };

  const p0Start = Array.from({ length: k }, (_, j) => makeRisePose(j, -0.20, 0.80, 0.18, -0.22, [0, 0, 0]));
  const p1Start = Array.from({ length: k }, (_, j) => makeRisePose(j, -0.04, 0.90, 0.09, -0.11, [0, 0, 0]));

  const pose0 = (j, t, o) => {
    const u = ease(t / H0);
    const a = p0Start[j], b = p1Start[j];
    o[0] = lerp(a[0], b[0], u);
    o[1] = lerp(a[1], b[1], u);
    o[2] = lerp(a[2], b[2], u);
    return o;
  };

  const pose1 = (j, t, o) => {
    const u = ease(t / H1);
    const a = p1Start[j], b = p2Start[j];
    o[0] = lerp(a[0], b[0], u);
    o[1] = lerp(a[1], b[1], u);
    o[2] = lerp(a[2], b[2], u);
    return o;
  };

  const lightAt = (actIdx, j, t) => {
    const T = (actIdx === 0 ? 0 : actIdx === 1 ? H0 : H0 + H1) + Math.max(0, t);
    const boost = actIdx === 1 ? 0.26 : 0.22;
    if (j < O_WL) {
      const tg = mBody.tags[j];
      if (tg === 'eye') return 1.34;
      if (tg === 'head') return 1.03;
      if (tg === 'crest') return fireWave(crestMeta[j] * 1.2, T, 0.80, 1.4, 0.94, boost);
      const d = Math.hypot(mBody.pts[j][0] - HEART[0], mBody.pts[j][1] - HEART[1]);
      return 1.01 + 0.12 * (0.5 + 0.5 * Math.sin(T * 2.1 - d * 3.0));
    }
    if (j < O_WR) return fireWave(radWL[j - O_WL], T, 0.78, 1.95, 0.93, boost);
    if (j < O_TA) return fireWave(radWR[j - O_WR], T, 0.78, 1.95, 0.93, boost);
    return fireWave(tailMeta[j - O_TA].u * 1.50, T - 0.32, 0.66, 1.70, 0.93, boost);
  };

  const poses = [pose0, pose1, pose2];
  const holds = [H0, H1, H2];
  const sampleAt = (pFn, t) => Array.from({ length: k }, (_, j) => [...pFn(j, t, [0, 0, 0]), ...cols[j]]);

  const fitPts = [
    ...sampleAt(pose0, 0), ...sampleAt(pose0, H0),
    ...sampleAt(pose1, H1 * 0.5), ...sampleAt(pose1, H1),
    ...sampleAt(pose2, FLAP_PERIOD * 0.25), ...sampleAt(pose2, FLAP_PERIOD * 0.75),
    ...sampleAt(pose2, YAW_PERIOD * 0.25),
  ].map((p) => p.slice(0, 3)).filter((_, i) => i % 3 === 0);

  const makeGroups = (litPts, rest) => [
    part('koerper', litPts.slice(0, O_WL), { rigid: true }),
    part('fluegelL', litPts.slice(O_WL, O_WR), { rigid: true }),
    part('fluegelR', litPts.slice(O_WR, O_TA), { rigid: true }),
    part('schweif', litPts.slice(O_TA), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  const baseRest = n > k ? reserve(n - k, sampleAt(pose0, 0)) : [];
  const cap = caption || 'Phönix erhebt sich und entfaltet seine Schwingen';

  const beats = poses.map((poseFn, idx) => {
    const litPts = sampleAt(poseFn, 0);
    const rest = baseRest.length ? baseRest.map((p) => p.slice()) : [];
    return {
      ...act(makeGroups(litPts, rest), {
        caption: cap,
        hold: holds[idx],
        live: (b, j, t, o) => {
          if (j >= k) {
            const q = rest[j - k];
            o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0;
            return;
          }
          poseFn(j, t, o);
          o[3] = lightAt(idx, j, t);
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
