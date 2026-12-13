// Großes Motiv: Springendes 3D-Rentier über Schneekamm und Polarlicht (CAP = 960, freigeschaltet ab 600 Drohnen).
// 13.12.2026 (Marc: „man sieht halt einfach, dass es nur zwei Ovale sind … mega billig … realistische und majestätische
// Darstellung, auch wenn es deutlich mehr Drohnen braucht“): Der Körper ist keine Linienzeichnung aus Ovalen mehr,
// sondern EINE geschlossene, modellierte Oberfläche wie bei den 1.000-Drohnen-Rentieren der Galerie:
//   1. Anatomie als glatte Vereinigung (smooth union) von Volumen: Rumpf (Brustkorb, Widerrist, Bauch, Kruppe),
//      gewölbter Hals mit Kehlmähne, Kopf (Schädel, Nasenrücken, Maul, Ganasche, Ohren), vier Läufe mit Schulter-
//      bzw. Keulenmuskel, Unterarm/Unterschenkel, Röhrbein, Fessel und Huf, kurzer Wedel, zwei verzweigte Geweihstangen
//      (Augspross, Eissprosse, Hintersprosse, Krone). Die Übergänge sind ausgerundet, keine Naht zwischen Teilen.
//   2. Fassung 2 (13.12.2026, Marc: „keine durchgehende Fläche, sondern mehrere Linien, die zusammen die volumetrische
//      Kontur erzeugen“): die Drohnen sitzen nicht mehr gestreut auf der Hülle, sondern auf Konturlinien über dieser
//      Hülle — 9 Längsbahnen von der Kruppe über Rücken, Flanke und Bauch, davon 5 weiter über den Hals und 3 bis zum
//      Maul, drei bis fünf parallele Bahnen je Lauf (abgewandte Läufe gedämpft), Geweih, Ohren und Wedel als
//      Doppelkontur, zwei schräge Halsband-Ringe mit Schalende, Nasenring. Unter 640 Rentier-Drohnen entfallen die
//      Zwischenbahnen, damit die Linien auch bei 600 Drohnen Linien bleiben.
//   3. Bewegung: das bewährte hierarchische Skelett (Schulter → Knie → Fessel, Hüfte → Sprunggelenk → Fessel,
//      Wirbelsäulen-Flex, Hals/Kopf, Wedel) mit Gelenkwinkeln wie in der vorigen Fassung, jetzt als Linear Blend
//      Skinning: jede Drohne hängt mit weichen Gewichten an bis zu drei Knochen, Schulter und Hüfte gehen fließend in
//      den Rumpf über, nichts reißt beim Absprung, in der Schwebe oder bei der Landung auf.
//
//   reindeerLeap3d:    Lebendiger Sprunglauf über dem Schneekamm mit vollem Gelenk-Zyklus und 3/4-Schwenk.
//   reindeerLeapStory: Parabelsprung von Kuppe zu Kuppe mit aufleuchtender Sternenstaub-Spur und wogendem Polarlicht.
import { TAU, CYAN, VIOLET, mix, smooth, yaw, pitch, part, act, share, hash } from '../../show-motion.js';
import { reserve } from '../catalog-beat.js';

const CAP = 960;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const clampRGB = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))));

// Warme Fellpalette ohne nearWhite()-Konflikt (show-scenes.js: min > 190 und Spanne < 45 würde umgefärbt)
const FUR_LIGHT = [255, 226, 176]; // Bauch, Kehle, Brust, Innenseiten
const FUR_DEEP = [236, 164, 94]; // Rücken, Kruppe, Hals oben
const LEG_LIGHT = [250, 214, 160];
const HOOF_COL = [206, 120, 58];
const ANTLER_COL = [255, 228, 150];
const ANTLER_TIP = [255, 238, 178];
const EYE_COL = [255, 238, 188];
const CRIMSON = [236, 44, 56];
const SNOW_COL = clampRGB([168, 214, 255]);
const AUR_GREEN = clampRGB([84, 238, 152]);
const AUR_CYAN = clampRGB(CYAN);
const AUR_VIOLET = clampRGB(mix(VIOLET, [126, 118, 255], 0.38));
const DUST_GOLD = clampRGB([255, 214, 120]);
const DUST_ICE = clampRGB([176, 222, 255]);

const MODEL_SCALE = 1.06;
const DEER_SHARE = 0.83; // Anteil des Rentiers an den leuchtenden Drohnen

// ---------------------------------------------------------------------------------------------------------------------
// Vektor-Helfer
// ---------------------------------------------------------------------------------------------------------------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const sstep = (u) => smooth(u);
/** Deterministischer Zufall (gleiches Rentier bei jedem Bau). */
const rnd = (i, s) => hash(i * 7.31 + s * 113.17 + 0.5);

/** Catmull-Rom-Spline in 3D (glatte Geweihstangen); Radius als vierte Koordinate läuft mit. */
function spline(ctrl, per = 4) {
  const out = [];
  const D = ctrl[0].length;
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const u = k / per, u2 = u * u, u3 = u2 * u;
      const q = [];
      for (let d = 0; d < D; d++) q.push(0.5 * (2 * p1[d] + (p2[d] - p0[d]) * u + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * u2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * u3));
      out.push(q);
    }
  }
  out.push(ctrl[ctrl.length - 1].slice());
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Skelett: Gelenk-Drehpunkte im Körperrahmen (Blick nach +x, y oben, z seitlich; R = Publikumsseite +z)
// ---------------------------------------------------------------------------------------------------------------------
const LZ = 0.074; // seitlicher Abstand der Läufe von der Mittelebene
const J = {
  spine: [-0.05, 0.02],
  tail: [-0.43, 0.07],
  neck: [0.25, 0.11],
  head: [0.455, 0.47],
  shR: [0.24, -0.05], knR: [0.24, -0.30], fAnkR: [0.24, -0.58],
  shL: [0.21, -0.055], knL: [0.21, -0.305], fAnkL: [0.21, -0.585],
  hipR: [-0.28, -0.04], hkR: [-0.28, -0.34], hAnkR: [-0.28, -0.66],
  hipL: [-0.30, -0.04], hkL: [-0.30, -0.34], hAnkL: [-0.30, -0.66],
};

const BONES = ['hind', 'chest', 'neck', 'head', 'tail',
  'fUpR', 'fLoR', 'fHfR', 'fUpL', 'fLoL', 'fHfL',
  'hUpR', 'hLoR', 'hHfR', 'hUpL', 'hLoL', 'hHfL'];
const B = Object.fromEntries(BONES.map((b, i) => [b, i]));

// ---------------------------------------------------------------------------------------------------------------------
// Anatomie als Volumen (Signed Distance) mit Bindung an das Skelett
// ---------------------------------------------------------------------------------------------------------------------
/** Ellipsoid um c, Halbachsen r, in der Bildebene um rl gedreht. */
function ell(c, r, rl, bind, tag) {
  const cr = Math.cos(rl), sr = Math.sin(rl), mn = Math.min(r[0], r[1], r[2]);
  const R = Math.max(r[0], r[1], r[2]);
  const sd = (p) => {
    const dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2];
    const x = (dx * cr + dy * sr) / r[0], y = (-dx * sr + dy * cr) / r[1], z = dz / r[2];
    return (Math.hypot(x, y, z) - 1) * mn;
  };
  return { sd, c, R, bind, tag };
}

/** Konische Kapsel von a (Radius ra) nach b (Radius rb); zs < 1 plättet den Querschnitt seitlich. */
function cap(a, b, ra, rb, bind, tag, zs = 1) {
  const ab = sub(b, a), L2 = dot(ab, ab) || 1e-9, L = Math.sqrt(L2);
  const dir = norm(ab);
  let n1 = cross(dir, [0, 0, 1]);
  if (len(n1) < 1e-6) n1 = [1, 0, 0];
  n1 = norm(n1);
  const n2 = cross(dir, n1);
  const sd = (p) => {
    const px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2];
    const t = Math.max(0, Math.min(1, (px * ab[0] + py * ab[1] + pz * ab[2]) / L2));
    const dx = px - ab[0] * t, dy = py - ab[1] * t, dz = (pz - ab[2] * t) / zs;
    return Math.hypot(dx, dy, dz) - (ra + (rb - ra) * t);
  };
  const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  return { sd, c, R: L / 2 + Math.max(ra, rb), bind, tag };
}

// Bindungen (Skin-Gewichte je Volumen, abhängig von der Lage des Punkts in der Bindepose)
const bTorso = (p) => { const a = sstep((p[0] + 0.22) / 0.40); return [[B.hind, 1 - a], [B.chest, a]]; };
const NECK_AX = [J.head[0] - J.neck[0], J.head[1] - J.neck[1]];
const NECK_L2 = NECK_AX[0] ** 2 + NECK_AX[1] ** 2;
const bNeck = (p) => {
  const s = ((p[0] - J.neck[0]) * NECK_AX[0] + (p[1] - J.neck[1]) * NECK_AX[1]) / NECK_L2;
  const a = sstep((s + 0.10) / 0.40), h = sstep((s - 0.80) / 0.25);
  return [[B.chest, 1 - a], [B.neck, a * (1 - h)], [B.head, a * h]];
};
const bHead = () => [[B.head, 1]];
const bTail = (p) => { const a = sstep((J.tail[0] + 0.01 - p[0]) / 0.05); return [[B.hind, 1 - a], [B.tail, a]]; };
/** Lauf: Rumpf → Oberteil → Unterteil → Huf, weich über Schulter/Hüfte, Knie/Sprunggelenk und Fessel. */
function bLeg(body, up, lo, hf, yTop, yBody, yJoint, yAnk) {
  return (p) => {
    const a = sstep((yTop - p[1]) / (yTop - yBody));
    const b = sstep((yJoint + 0.035 - p[1]) / 0.07);
    const c = sstep((yAnk + 0.018 - p[1]) / 0.036);
    return [[body, 1 - a], [up, a * (1 - b)], [lo, a * b * (1 - c)], [hf, a * b * c]];
  };
}


/** Das ganze Rentier in Bindepose: Volumen-Gruppen (glatt vereinigt), Achsen für die Konturlinien, Geweih-Splines. */
function anatomy() {
  const torso = [
    ell([-0.04, -0.006, 0], [0.30, 0.132, 0.114], 0.06, bTorso, 'body'), // Brustkorb und Bauch (schlanker, Bauch hochgezogen)
    ell([0.165, -0.002, 0], [0.15, 0.148, 0.108], 0.44, bTorso, 'body'), // tiefe Brust bis zum Brustbein
    ell([0.10, 0.08, 0], [0.18, 0.075, 0.085], -0.08, bTorso, 'body'), // Widerrist
    ell([-0.30, 0.022, 0], [0.15, 0.125, 0.108], -0.40, bTorso, 'body'), // Kruppe
  ];
  const neck = [
    cap([0.19, 0.07, 0], [0.31, 0.255, 0], 0.104, 0.075, bNeck, 'neck', 0.74),
    cap([0.31, 0.255, 0], [0.425, 0.43, 0], 0.075, 0.058, bNeck, 'neck', 0.78),
    ell([0.31, 0.13, 0], [0.062, 0.11, 0.058], -0.55, bNeck, 'mane'), // Kehlmähne
  ];
  const head = [
    ell([0.465, 0.475, 0], [0.082, 0.068, 0.061], -0.25, bHead, 'head'), // Schädel
    cap([0.49, 0.462, 0], [0.64, 0.384, 0], 0.058, 0.036, bHead, 'head', 0.86), // Nasenrücken
    ell([0.66, 0.372, 0], [0.047, 0.04, 0.039], -0.30, bHead, 'nose'), // Maul
    ell([0.525, 0.425, 0], [0.07, 0.044, 0.051], -0.42, bHead, 'head'), // Ganasche
  ];
  const ears = [1, -1].map((s) => cap([0.452, 0.522, s * 0.036], [0.395, 0.592, s * 0.105], 0.019, 0.006, bHead, 'ear'));
  const tail = [cap([-0.425, 0.075, 0], [-0.49, 0.145, 0], 0.034, 0.018, bTail, 'tail')];

  const legs = [];
  for (const side of ['R', 'L']) {
    const z = side === 'R' ? LZ : -LZ;
    const sh = J[`sh${side}`], kn = J[`kn${side}`], fa = J[`fAnk${side}`];
    const fb = bLeg(B.chest, B[`fUp${side}`], B[`fLo${side}`], B[`fHf${side}`], -0.02, -0.13, kn[1], fa[1]);
    legs.push({
      side, fore: true,
      prims: [
        ell([sh[0] - 0.005, sh[1] - 0.01, z], [0.07, 0.112, 0.046], -0.18, fb, 'leg'), // Schultermuskel
        cap([sh[0] + 0.014, sh[1] - 0.075, z], [kn[0], kn[1], z], 0.048, 0.031, fb, 'leg', 0.92), // Unterarm
        cap([kn[0], kn[1], z], [fa[0], fa[1], z], 0.031, 0.024, fb, 'leg', 0.9), // Röhrbein
        cap([fa[0], fa[1], z], [fa[0] + 0.034, fa[1] - 0.068, z], 0.025, 0.027, fb, 'hoof', 0.95), // Fessel und Huf
      ],
      axis: [[sh[0] - 0.01, sh[1] + 0.07, z], [sh[0] + 0.004, sh[1] - 0.06, z], [kn[0], kn[1], z], [fa[0], fa[1], z], [fa[0] + 0.03, fa[1] - 0.06, z], [fa[0] + 0.04, fa[1] - 0.088, z]],
    });
    const hip = J[`hip${side}`], hk = J[`hk${side}`], ha = J[`hAnk${side}`];
    const hb = bLeg(B.hind, B[`hUp${side}`], B[`hLo${side}`], B[`hHf${side}`], 0.0, -0.15, hk[1], ha[1]);
    legs.push({
      side, fore: false,
      prims: [
        ell([hip[0] + 0.005, hip[1] - 0.05, z * 1.02], [0.1, 0.142, 0.05], 0.30, hb, 'leg'), // Keule
        cap([hip[0] + 0.022, hip[1] - 0.13, z], [hk[0], hk[1], z], 0.05, 0.032, hb, 'leg', 0.9), // Unterschenkel
        cap([hk[0], hk[1] + 0.01, z], [hk[0] - 0.03, hk[1] + 0.022, z], 0.026, 0.02, hb, 'leg'), // Fersenhöcker
        cap([hk[0], hk[1], z], [ha[0], ha[1], z], 0.031, 0.023, hb, 'leg', 0.9), // Röhrbein
        cap([ha[0], ha[1], z], [ha[0] + 0.034, ha[1] - 0.074, z], 0.025, 0.027, hb, 'hoof', 0.95), // Fessel und Huf
      ],
      axis: [[hip[0] - 0.01, hip[1] + 0.06, z], [hip[0] + 0.012, hip[1] - 0.12, z], [hk[0], hk[1], z], [ha[0], ha[1], z], [ha[0] + 0.03, ha[1] - 0.066, z], [ha[0] + 0.04, ha[1] - 0.094, z]],
    });
  }

  // Zwei Geweihstangen: Stange mit Augspross, Eisspross, Hintersprosse und zweizackiger Krone, nach außen gespreizt
  const antlers = [];
  const base = [0.455, 0.53];
  const AS = 0.8;
  for (const s of [1, -1]) {
    const dx = s > 0 ? 0 : -0.025;
    const P = (x, y, z, r) => [base[0] + (x - base[0]) * AS + dx, base[1] + (y - base[1]) * AS, s * z, r];
    const chains = [
      [P(0.455, 0.535, 0.034, 0.024), P(0.43, 0.63, 0.09, 0.022), P(0.38, 0.75, 0.16, 0.02), P(0.33, 0.87, 0.215, 0.018), P(0.32, 0.98, 0.245, 0.016), P(0.36, 1.07, 0.25, 0.014), P(0.43, 1.12, 0.235, 0.011), P(0.50, 1.135, 0.215, 0.006)],
      [P(0.44, 0.60, 0.07, 0.016), P(0.52, 0.63, 0.085, 0.012), P(0.585, 0.695, 0.08, 0.006)], // Augspross
      [P(0.40, 0.71, 0.14, 0.015), P(0.48, 0.765, 0.17, 0.011), P(0.525, 0.845, 0.18, 0.006)], // Eisspross
      [P(0.33, 0.89, 0.222, 0.014), P(0.25, 0.945, 0.26, 0.01), P(0.185, 1.02, 0.28, 0.0055)], // Hintersprosse
      [P(0.325, 1.0, 0.247, 0.013), P(0.305, 1.10, 0.268, 0.009), P(0.30, 1.175, 0.278, 0.005)], // Krone hinten
      [P(0.385, 1.09, 0.245, 0.012), P(0.415, 1.165, 0.25, 0.0085), P(0.43, 1.225, 0.25, 0.005)], // Krone vorn
    ];
    antlers.push(chains.map((ch) => spline(ch, 10)));
  }

  // Mittelachse des Stamms: Kruppe → Rücken → Brust → gewölbter Hals → Genick → Nasenrücken → Maul (Bindepose, z = 0)
  const trunkAxis = [[-0.44, 0.035, 0], [-0.32, 0.024, 0], [-0.16, 0.004, 0], [0.0, 0.004, 0], [0.12, 0.022, 0], [0.205, 0.085, 0],
    [0.27, 0.19, 0], [0.335, 0.305, 0], [0.4, 0.41, 0], [0.465, 0.462, 0], [0.555, 0.432, 0], [0.665, 0.374, 0]];

  return {
    antlers, legs, ears, tail, trunkAxis,
    trunk: [[torso, 0, 0.07], [neck, 0.06, 0.04], [head, 0.035, 0.03]],
    tree: [
      [torso, 0, 0.07],
      [neck, 0.06, 0.04],
      [head, 0.035, 0.03],
      [ears, 0.012, 0],
      [tail, 0.03, 0],
      ...legs.map((g) => [g.prims, 0.045, 0.022]),
    ],
  };
}

/** Polynomielles smooth-min: weiche Vereinigung zweier Abstände mit Rundungsradius k. */
const smin = (a, b, k) => {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

function makeField(tree) {
  const prims = tree.flatMap(([g]) => g);
  const field = (p) => {
    let d = Infinity;
    for (const [g, kJoin, kIn] of tree) {
      let gd = Infinity;
      for (const q of g) {
        // weit entfernte Volumen: untere Schranke genügt (sie beeinflussen die Rundung nicht)
        const far = Math.hypot(p[0] - q.c[0], p[1] - q.c[1], p[2] - q.c[2]) - q.R;
        const v = far > 0.12 ? far : q.sd(p);
        gd = gd === Infinity ? v : smin(gd, v, kIn);
      }
      d = d === Infinity ? gd : smin(d, gd, kJoin);
    }
    return d;
  };
  return { prims, field };
}

// ---------------------------------------------------------------------------------------------------------------------
// Konturlinien statt Punktwolke (13.12.2026, Marc: „keine durchgehende Fläche, sondern mehrere Linien, die alle zusammen
// die volumetrische Kontur erzeugen, so wie im Original“). Jede Linie ist ein Längsschnitt über die glatt vereinigte
// Oberfläche: von einer Mittelachse aus wird je Achsenstelle ein Strahl unter festem Winkel bis zur Haut geschickt. So
// laufen die Bahnen ohne Naht von der Kruppe über Rücken und Flanke in Hals, Genick und Maul, an den Läufen als drei bis
// vier parallele Bahnen bis zum Huf; die Drohnen sitzen in gleichem Abstand auf diesen Bahnen.
// ---------------------------------------------------------------------------------------------------------------------
const add3 = (a, d, s) => [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s];

/** Abstand vom inneren Punkt o in Richtung d bis zur Hülle (erster Austritt), −1 ohne Treffer. */
function rayHit(field, o, d, rMax) {
  if (field(o) >= 0) return -1;
  let a = 0, b = 0.005;
  while (field(add3(o, d, b)) < 0) { a = b; b += 0.005; if (b > rMax) return -1; }
  for (let i = 0; i < 16; i++) { const m = (a + b) / 2; if (field(add3(o, d, m)) >= 0) b = m; else a = m; }
  return (a + b) / 2;
}

/** Dichte Achse mit Tangente T und Normale N in der Bildebene (N = Rücken- bzw. Vorderseite). */
function axisOf(ctrl, per) {
  const pts = spline(ctrl, per).map((p) => [p[0], p[1], p[2] ?? 0]);
  return pts.map((p, i) => {
    const T = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    return { p, T, N: [-T[1], T[0], 0] };
  });
}

/**
 * Röhre um eine Achse: Strahlenfächer je Achsenstelle, an beiden Enden als Kappe zur Spitze hin gebogen.
 * Liefert je Station die Richtungsbasis; dir(θ) = cos θ · N + sin θ · Z (θ = 0 Rücken/Vorderkante, π/2 Publikumsseite).
 */
function stations(axis, capBack, capFront) {
  const out = axis.map((a, i) => ({ o: a.p, N: a.N, T: a.T, bend: 0, k: i }));
  const fan = (a, sgn, amax, steps) => {
    const st = [];
    for (let s = 1; s <= steps; s++) st.push({ o: a.p, N: a.N, T: a.T, bend: sgn * (amax * s) / steps, k: 0 });
    return st;
  };
  const back = capBack ? fan(axis[0], -1, capBack, 10).reverse() : [];
  const front = capFront ? fan(axis[axis.length - 1], 1, capFront, 10) : [];
  return [...back, ...out, ...front];
}
const dirAt = (st, th) => {
  const c = Math.cos(th), s = Math.sin(th), cb = Math.cos(st.bend), sb = Math.sin(st.bend);
  return norm([(c * st.N[0]) * cb + st.T[0] * sb, (c * st.N[1]) * cb + st.T[1] * sb, s * cb + st.T[2] * sb]);
};

/** Bahn unter Winkel θ über alle Stationen; keep(p, st, i) entscheidet je Punkt. Rückläufige Stellen (Faltung an der
 * Innenseite einer Biegung) fallen weg; Lücken trennen die Bahn in Teilstücke. */
function traceLine(sts, field, th, rMax, keep) {
  const segs = [];
  let cur = [], last = null;
  sts.forEach((st, i) => {
    const d = dirAt(st, th), h = rayHit(field, st.o, d, rMax);
    const p = h < 0 ? null : add3(st.o, d, h);
    if (!p || !keep(p, st, i)) { if (cur.length) segs.push(cur); cur = []; last = null; return; }
    if (last) {
      const step = sub(p, last);
      if (len(step) < 0.0015) return;
      if (!st.bend && dot(step, st.T) < 0) return;
    }
    cur.push(p); last = p;
  });
  if (cur.length) segs.push(cur);
  return segs;
}

const polyLen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += len(sub(pts[i], pts[i - 1])); return L; };

/** m Punkte in gleichem Bogenabstand auf einer Polylinie (geschlossen: Ring). */
function resample(pts, m, closed) {
  const P = closed ? [...pts, pts[0]] : pts;
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + len(sub(P[i], P[i - 1])));
  const L = cum[cum.length - 1], out = [];
  let j = 1;
  for (let k = 0; k < m; k++) {
    const d = closed ? (k / m) * L : m === 1 ? L / 2 : (k / (m - 1)) * L * 0.96 + L * 0.02;
    while (j < P.length - 1 && cum[j] < d) j++;
    const u = (d - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1);
    out.push([lerp(P[j - 1][0], P[j][0], u), lerp(P[j - 1][1], P[j][1], u), lerp(P[j - 1][2], P[j][2], u)]);
  }
  return out;
}

/** Doppelkontur um eine Spline-Kette mit Radius (Geweih, Ohr, Wedel): zwei Bahnen im Abstand ±r in der Bildebene. */
function twinEdges(chain, clip) {
  const edges = [[], []];
  chain.forEach((q, i) => {
    const a = chain[Math.max(0, i - 1)], b = chain[Math.min(chain.length - 1, i + 1)];
    const dir = norm(sub(b, a));
    let n1 = cross(dir, [0, 0, 1]); if (len(n1) < 1e-6) n1 = [1, 0, 0]; n1 = norm(n1);
    [1, -1].forEach((e, k) => {
      const p = [q[0] + n1[0] * q[3] * e, q[1] + n1[1] * q[3] * e, q[2] + n1[2] * q[3] * e];
      if (!clip || !clip(p)) edges[k].push(p);
    });
  });
  return edges.filter((e) => e.length > 2);
}

// Linienbudget: Stamm-Bahnen (Rücken … Bauch über die Publikumsseite), Stufe 0 läuft bis zum Maul, Stufe 1 bis auf den
// Kopf, Stufe 2 endet, wo der Leib in den Hals übergeht (sonst rücken die Bahnen am schmalen Hals zu eng zusammen).
const TRUNK_LINES = 9;
const DENSE_FROM = 640; // Rentier-Drohnen, ab denen die Zwischenbahnen dazukommen (≈ 770 Drohnen gesamt)
const TRUNK_LEVEL = [0, 2, 1, 2, 0, 2, 1, 2, 0];
const LEVEL_W = [0.016, 0.044, 0.084]; // Mindest-Halbbreite (z) der Hülle je Stufe
const trunkTheta = (i) => { const s = i / (TRUNK_LINES - 1); return 0.55 * Math.acos(1 - 2 * s) + 0.45 * Math.PI * s; };

let SHAPE = null;
/** Alle Konturbahnen in Bindepose (einmal gebaut, dann je Drohnenzahl nur neu verteilt). */
function shape() {
  if (SHAPE) return SHAPE;
  const A = anatomy();
  const full = makeField(A.tree), trunk = makeField(A.trunk);
  const legFields = A.legs.map((g) => makeField([[g.prims, 0, 0.022]]).field);
  const inLeg = (p, f = -0.004) => legFields.some((lf) => lf(p) < f);
  const curves = [];
  const push = (pts, tag, o = {}) => { const L = o.closed ? polyLen([...pts, pts[0]]) : polyLen(pts); if (L > 0.03 && pts.length > 1) curves.push({ pts, L, tag, mult: 1, ...o }); };

  // Stamm
  const tAxis = axisOf(A.trunkAxis, 14);
  const tSt = stations(tAxis, 1.15, 1.2);
  const width = tSt.map((st) => { const d = dirAt(st, Math.PI / 2), h = rayHit(trunk.field, st.o, d, 0.3); return h < 0 ? 0 : add3(st.o, d, h)[2]; });
  // Halsband: zwei Ringe am unteren Hals (Achsenstellen über y), die Längsbahnen setzen dort aus
  const collarAt = [0.172, 0.218].map((y) => tSt.findIndex((st) => !st.bend && st.o[1] > y));
  const collarBand = (i) => collarAt.some((c) => Math.abs(i - c) <= 2);
  for (let li = 0; li < TRUNK_LINES; li++) {
    const th = trunkTheta(li), wMin = LEVEL_W[TRUNK_LEVEL[li]];
    const segs = traceLine(tSt, trunk.field, th, 0.3, (p, st, i) => width[i] >= wMin && !collarBand(i) && !inLeg(p));
    for (const s of segs) push(s, 'trunk', { line: li, lvl: TRUNK_LEVEL[li] });
  }
  // je Ring schräg gelegt (im Nacken höher als an der Kehle), am unteren Ring hängt das Schalende als Schlaufe
  collarAt.forEach((ci, ri) => {
    const st = tSt[ci], ring = [];
    let low = null;
    for (let k = 0; k < 72; k++) {
      const th = (k / 72) * TAU, d = dirAt(st, th), o = add3(st.o, st.T, 0.024 * Math.cos(th)), h = rayHit(trunk.field, o, d, 0.3);
      if (h <= 0) continue;
      const p = add3(o, d, h + 0.008);
      ring.push(p);
      if (Math.abs(th - (Math.PI * 0.8)) < TAU / 144) low = p;
    }
    push(ring, 'collar', { closed: true, mult: 1.2 });
    if (ri === 0 && low) {
      const dn = norm([0.3, -1, 0]), sd = [-dn[1], dn[0], 0], loop = [];
      for (let k = 0; k < 40; k++) {
        const t = (k / 40) * TAU, a = 0.11 * (1 - Math.cos(t)) / 2, w = 0.024 * Math.sin(t) * Math.sin(t / 2);
        loop.push([low[0] + dn[0] * a + sd[0] * w, low[1] + dn[1] * a + sd[1] * w, low[2] + 0.02 + 0.45 * a]);
      }
      push(loop, 'collar', { closed: true, mult: 1.2 });
    }
  });
  // Nasenspiegel: kleiner Ring kurz vor der Maulspitze
  {
    const st = tSt.find((q) => !q.bend && q.o[0] > 0.63);
    const ring = [];
    for (let k = 0; k < 40; k++) {
      const th = (k / 40) * TAU, d = dirAt(st, th), h = rayHit(trunk.field, st.o, d, 0.2);
      if (h > 0) ring.push(add3(st.o, d, h + 0.004));
    }
    push(ring, 'nose', { closed: true, mult: 1.35 });
  }

  // Läufe: drei Bahnen (Vorderkante, Publikumsseite, Hinterkante), an Schulter und Keule zwei Zwischenbahnen
  A.legs.forEach((g, gi) => {
    const lf = legFields[gi];
    const sts = stations(axisOf(g.axis, 12), 0, 1.1);
    const lw = sts.map((st) => { const d = dirAt(st, Math.PI / 2), h = rayHit(lf, st.o, d, 0.2); return h < 0 ? 0 : h * Math.cos(st.bend); });
    const near = g.side === 'R';
    const set = near ? [[0, 0], [Math.PI / 4, 0.05], [Math.PI / 2, 0], [(3 * Math.PI) / 4, 0.05], [Math.PI, 0]] : [[0, 0], [Math.PI / 2, 0], [Math.PI, 0]];
    for (const [th, wMin] of set) {
      const segs = traceLine(sts, lf, th, 0.22, (p, st, i) => lw[i] >= wMin && trunk.field(p) > -0.003);
      for (const s of segs) push(s, 'leg', { near, fore: g.fore, side: g.side, lvl: wMin > 0 ? 2 : 0 });
    }
  });

  // Geweih als Doppelkontur je Stange und Spross; Sprosse beginnen erst außerhalb der Hauptstange
  A.antlers.forEach((chains) => {
    const beam = chains[0];
    const inBeam = (p) => beam.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < q[3] * 1.05);
    chains.forEach((ch, ci) => {
      for (const e of twinEdges(ch, ci ? inBeam : null)) push(e, 'antler', { mult: 1.12, tipFrom: e[0], main: ci === 0 });
    });
  });
  // Ohren und Wedel als feine Doppelkontur
  for (const s of [1, -1]) {
    const ch = spline([[0.452, 0.522, s * 0.036, 0.017], [0.425, 0.56, s * 0.07, 0.013], [0.395, 0.592, s * 0.105, 0.004]], 6);
    for (const e of twinEdges(ch, (p) => trunk.field(p) < 0)) push(e, 'ear', { mult: 1.1 });
  }
  {
    const ch = spline([[-0.43, 0.08, 0, 0.03], [-0.46, 0.115, 0, 0.026], [-0.49, 0.145, 0, 0.014]], 6);
    for (const e of twinEdges(ch, (p) => trunk.field(p) < 0)) push(e, 'tail', { mult: 0.9 });
  }

  // Augen auf der Kopfhaut
  const eyes = [1, -1].map((s) => {
    const p = [0.532, 0.468, s * 0.05];
    for (let it = 0; it < 5; it++) {
      const f = trunk.field(p), h = 1e-4;
      const gr = [(trunk.field([p[0] + h, p[1], p[2]]) - f) / h, (trunk.field([p[0], p[1] + h, p[2]]) - f) / h, (trunk.field([p[0], p[1], p[2] + h]) - f) / h];
      const g2 = dot(gr, gr) || 1;
      for (let q = 0; q < 3; q++) p[q] -= (f * gr[q]) / g2;
    }
    return p;
  });

  SHAPE = { curves, eyes, prims: full.prims, field: full.field };
  return SHAPE;
}

/** Verteilt genau m Drohnen auf die Bahnen: gemeinsamer Abstand (je Bahn mit Gewicht), Rest nach größtem Bruchteil. */
function allot(curves, m) {
  const want = (rho) => curves.map((c) => c.L * rho * c.mult);
  const count = (w) => w.reduce((s, v) => s + Math.max(2, Math.round(v)), 0);
  let lo = 0, hi = 4000;
  for (let it = 0; it < 50; it++) { const mid = (lo + hi) / 2; if (count(want(mid)) > m) hi = mid; else lo = mid; }
  const w = want(lo), k = w.map((v) => Math.max(2, Math.round(v)));
  let diff = m - k.reduce((s, v) => s + v, 0);
  const order = w.map((v, i) => [v - Math.round(v), i]).sort((a, b) => b[0] - a[0]);
  for (let q = 0; diff !== 0 && q < order.length * 4; q++) {
    const i = order[q % order.length][1];
    if (diff > 0) { k[i]++; diff--; } else if (k[i] > 2) { k[i]--; diff++; }
  }
  return k;
}

/** Skin-Gewichte eines Punkts: weiches Minimum über die nahen Volumen, jedes trägt seine Bindung bei. */
function weights(S, p) {
  const ds = S.prims.map((q) => {
    const far = Math.hypot(p[0] - q.c[0], p[1] - q.c[1], p[2] - q.c[2]) - q.R;
    return far > 0.1 ? far : q.sd(p);
  });
  const dmin = Math.min(...ds);
  const acc = new Float64Array(BONES.length);
  let tag = 'body', best = Infinity;
  S.prims.forEach((q, qi) => {
    const e = ds[qi] - dmin;
    if (e > 0.05) return;
    const sw = Math.exp(-e / 0.012);
    for (const [bi, bw] of q.bind(p)) acc[bi] += sw * bw;
    if (ds[qi] < best) { best = ds[qi]; tag = q.tag; }
  });
  const ranked = Array.from(acc, (v, i) => [v, i]).filter(([v]) => v > 1e-4).sort((a, b) => b[0] - a[0]).slice(0, 3);
  const tot = ranked.reduce((s, [v]) => s + v, 0) || 1;
  return { tag, bones: ranked.map(([, i]) => i), w: ranked.map(([v]) => v / tot) };
}

/** Rentier mit genau n Drohnen: Punkte, Skin-Gewichte, Farben, Licht-Rolle. */
function deerModel(n) {
  const S = shape();
  // Zwischenbahnen (Stufe 2) nur, wenn genug Drohnen da sind: der Abstand entlang einer Bahn muss klar kleiner bleiben
  // als der Abstand zwischen den Bahnen, sonst wird aus den Linien ein Raster
  const curves = n >= DENSE_FROM ? S.curves : S.curves.filter((c) => (c.lvl ?? 0) < 2);
  const k = allot(curves, n - S.eyes.length);
  const deer = [];
  const NECK_U = norm([NECK_AX[0], NECK_AX[1], 0]);
  curves.forEach((c, ci) => {
    const pts = resample(c.pts, k[ci], c.closed);
    pts.forEach((p, pi) => {
      const u = pts.length > 1 ? pi / (pts.length - 1) : 0;
      if (c.tag === 'antler') {
        deer.push({ p, tag: 'antler', bones: [B.head], w: [1], role: 1, tip: u, main: c.main });
        return;
      }
      const sk = weights(S, p);
      const d = { p, tag: sk.tag, curve: c.tag, near: c.near, bones: sk.bones, w: sk.w, role: 0 };
      if (c.tag === 'collar' || c.tag === 'nose') { d.role = 2; d.crimson = true; }
      if (c.tag === 'trunk' && p[0] > 0.648) { d.role = 2; d.crimson = true; }
      deer.push(d);
    });
  });
  for (const p of S.eyes) deer.push({ p: p.slice(), tag: 'eye', bones: [B.head], w: [1], role: 3 });

  // Farben: Fell hell an Bauch, Brust und Kehle, tiefer Goldton auf Rücken und Kruppe; Halsband und Nase karminrot
  deer.forEach((d, i) => {
    const p = d.p, jit = (rnd(i, 9) - 0.5) * 0.1;
    let col;
    if (d.tag === 'eye') col = EYE_COL;
    else if (d.tag === 'antler') col = mix(ANTLER_COL, ANTLER_TIP, d.tip);
    else if (d.crimson) col = CRIMSON;
    else if (d.curve === 'leg') {
      const yTop = p[0] > 0 ? -0.12 : -0.14;
      const hoof = p[1] < (p[0] > 0 ? -0.575 : -0.655);
      col = hoof ? HOOF_COL : mix(FUR_DEEP, LEG_LIGHT, 0.5 + 0.45 * sstep((yTop - p[1]) / 0.22) + jit);
      if (!d.near) col = mix(col, FUR_DEEP, 0.35);
    } else {
      let u;
      if (d.tag === 'neck' || d.tag === 'mane') {
        const side = (p[0] - J.neck[0]) * -NECK_U[1] + (p[1] - J.neck[1]) * NECK_U[0]; // >0: Kehlseite
        u = 0.5 + 0.5 * Math.tanh(side / 0.05) - 0.15;
      } else if (d.tag === 'head' || d.tag === 'ear' || d.tag === 'nose') u = 0.35 + 2.2 * (0.46 - p[1]);
      else u = 0.5 - p[1] / 0.26 + (p[0] > 0.12 ? 0.18 : 0);
      col = mix(FUR_DEEP, FUR_LIGHT, u + jit);
    }
    d.col = clampRGB(col);
    // Licht: alle Bahnen gleich klar (der Glanz kommt aus den Linien selbst), die abgewandten Läufe ruhiger, damit sich
    // gekreuzte Läufe in der Seitenansicht sauber trennen
    d.light = d.curve === 'leg' && !d.near ? 0.38 : 1;
  });
  return deer;
}

// ---------------------------------------------------------------------------------------------------------------------
// Hierarchische Vorwärts-Kinematik (Gelenkwinkel wie in der vorigen Fassung, von Marc für die Sprungbewegung gelobt)
// ---------------------------------------------------------------------------------------------------------------------
/**
 *   ph = 0       Absprung / Antrieb (Hinterläufe kraftvoll gestreckt, Vorderläufe eng unter der Brust angezogen)
 *   ph = π / 2   Schwebephase (Vorderläufe schwingen vor und öffnen sich, Hinterläufe fliegen nach)
 *   ph = π       Landung (Vorderläufe greifen nach unten, Hinterläufe holen unter den Bauch aus)
 *   ph = 3π / 2  Sammeln (Hinterläufe federnd unter dem Bauch, Vorderläufe klappen zum nächsten Sprung an)
 * Rechts/Links leicht phasenversetzt für einen natürlichen Galopp.
 */
function gaitAngles(ph) {
  const fore = (p) => ({
    sh: 0.56 + 0.56 * Math.cos(p) + 0.42 * Math.sin(p),
    kn: -1.05 - 0.76 * Math.cos(p) + 0.68 * Math.sin(p),
    hf: -0.15 + 0.28 * Math.sin(p - 0.35),
  });
  const hind = (p) => ({
    hip: -0.225 - 0.65 * Math.cos(p) - 0.60 * Math.sin(p),
    hk: -0.52 + 0.40 * Math.cos(p - 0.45),
    hf: -0.12 + 0.20 * Math.cos(p - 0.8),
  });
  return {
    chestFlex: 0.052 * Math.cos(ph - 0.25),
    hindFlex: -0.048 * Math.cos(ph - 0.25),
    neck: 0.095 * Math.sin(ph - 0.2),
    head: -0.065 * Math.sin(ph - 0.55),
    tail: 0.18 * Math.sin(ph - 0.75),
    fR: fore(ph),
    fL: fore(ph - 0.48),
    hR: hind(ph),
    hL: hind(ph + 0.45),
  };
}

/** 2D-Affinmatrix [a, b, c, d, e, f]: x' = a x + b y + e, y' = c x + d y + f. */
const rot = (ang, px, py) => { const c = Math.cos(ang), s = Math.sin(ang); return [c, -s, s, c, px - c * px + s * py, py - s * px - c * py]; };
const comp = (P, C) => [
  P[0] * C[0] + P[1] * C[2], P[0] * C[1] + P[1] * C[3],
  P[2] * C[0] + P[3] * C[2], P[2] * C[1] + P[3] * C[3],
  P[0] * C[4] + P[1] * C[5] + P[4], P[2] * C[4] + P[3] * C[5] + P[5],
];

/** Weltlage aller Knochen für die Gelenkwinkel g (Eltern ∘ eigenes Gelenk, wie die Kette der vorigen Fassung). */
function boneMats(g) {
  const M = new Array(BONES.length);
  M[B.hind] = rot(g.hindFlex, J.spine[0], J.spine[1]);
  M[B.chest] = rot(g.chestFlex, J.spine[0], J.spine[1]);
  M[B.neck] = comp(M[B.chest], rot(g.neck, J.neck[0], J.neck[1]));
  M[B.head] = comp(M[B.neck], rot(g.head, J.head[0], J.head[1]));
  M[B.tail] = comp(M[B.hind], rot(g.tail, J.tail[0], J.tail[1]));
  for (const s of ['R', 'L']) {
    const f = g[`f${s}`], h = g[`h${s}`];
    M[B[`fUp${s}`]] = comp(M[B.chest], rot(f.sh, J[`sh${s}`][0], J[`sh${s}`][1]));
    M[B[`fLo${s}`]] = comp(M[B[`fUp${s}`]], rot(f.kn, J[`kn${s}`][0], J[`kn${s}`][1]));
    M[B[`fHf${s}`]] = comp(M[B[`fLo${s}`]], rot(f.hf, J[`fAnk${s}`][0], J[`fAnk${s}`][1]));
    M[B[`hUp${s}`]] = comp(M[B.hind], rot(h.hip, J[`hip${s}`][0], J[`hip${s}`][1]));
    M[B[`hLo${s}`]] = comp(M[B[`hUp${s}`]], rot(h.hk, J[`hk${s}`][0], J[`hk${s}`][1]));
    M[B[`hHf${s}`]] = comp(M[B[`hLo${s}`]], rot(h.hf, J[`hAnk${s}`][0], J[`hAnk${s}`][1]));
  }
  return M;
}

/** Linear Blend Skinning einer Drohne. */
function skin(d, M, o) {
  const x = d.p[0], y = d.p[1];
  let X = 0, Y = 0;
  for (let i = 0; i < d.bones.length; i++) {
    const m = M[d.bones[i]], w = d.w[i];
    X += w * (m[0] * x + m[1] * y + m[4]);
    Y += w * (m[2] * x + m[3] * y + m[5]);
  }
  o[0] = X * MODEL_SCALE; o[1] = Y * MODEL_SCALE; o[2] = d.p[2] * MODEL_SCALE;
  return o;
}

// ---------------------------------------------------------------------------------------------------------------------
// Szene: Rentier, Schneekamm, zwei Polarlichtbänder, Sternenstaub
// ---------------------------------------------------------------------------------------------------------------------
/** Schneekamm-Höhenprofil (zwei Kuppen links/rechts, dazwischen das Tal für den Sprung). */
const hillY = (x) => -0.90 + 0.22 * Math.exp(-(((x + 1.06) / 0.62) ** 2)) + 0.21 * Math.exp(-(((x - 1.06) / 0.62) ** 2));

/** Sprungparabel im Szenenrahmen (u ∈ [0, 1] von links nach rechts). */
const leapAt = (u) => ({
  x: lerp(-0.86, 0.86, u),
  y: -0.12 + 0.42 * Math.sin(Math.PI * u),
  a: 0.26 * (1 - 2 * u),
});

function buildModel(k, story) {
  const [nDeer, nAurora, nHill, nTrail] = share(k, [DEER_SHARE, 0.105, story ? 0.035 : 0.045, story ? 0.03 : 0.02]);
  const deer = deerModel(nDeer);

  // Schneekamm vorn: eine ruhige Linie, an den Kuppen etwas dichter
  const hill = [];
  for (let i = 0; i < nHill; i++) {
    const s = (i + 0.5) / nHill;
    const x = lerp(-1.66, 1.66, s);
    hill.push({ p: [x, hillY(x), 0.22], col: SNOW_COL, s });
  }

  // Zwei seidige Polarlicht-Bänder hoch über dem Geweih (deutlicher Abstand zum Nachthimmel darunter)
  const nLow = Math.round(nAurora * 0.52), nHigh = nAurora - nLow;
  const aurora = [];
  for (let i = 0; i < nLow; i++) {
    const s = (i + 0.5) / nLow, x = lerp(-1.62, 1.62, s);
    const y = 1.50 + 0.13 * Math.sin(Math.PI * s) + 0.10 * Math.sin(TAU * 1.15 * s - 0.3);
    const z = -0.66 + 0.22 * Math.sin(TAU * 1.1 * s);
    const col = clampRGB(s < 0.55 ? mix(AUR_GREEN, AUR_CYAN, s / 0.55) : mix(AUR_CYAN, AUR_GREEN, ((s - 0.55) / 0.45) * 0.5));
    aurora.push({ p: [x, y, z], s, band: 0, col });
  }
  for (let i = 0; i < nHigh; i++) {
    const s = (i + 0.5) / nHigh, x = lerp(-1.54, 1.54, s);
    const y = 1.70 + 0.12 * Math.sin(Math.PI * s) - 0.11 * Math.sin(TAU * 1.1 * s + 0.4);
    const z = -0.90 + 0.24 * Math.cos(TAU * 1.05 * s + 0.5);
    const col = clampRGB(s < 0.5 ? mix(AUR_CYAN, AUR_VIOLET, s / 0.5) : mix(AUR_VIOLET, AUR_CYAN, ((s - 0.5) / 0.5) * 0.45));
    aurora.push({ p: [x, y, z], s, band: 1, col });
  }

  // Sternenstaub: 3D = feiner Schimmer unter den Hufen, Story = Spur entlang der Sprungparabel
  const trail = [];
  for (let i = 0; i < nTrail; i++) {
    const u = (i + 0.5) / nTrail;
    const band = i % 2 ? 1 : -1;
    let p;
    if (story) {
      const lp = leapAt(u * 0.92);
      p = [lp.x - 0.18, lp.y - 0.30 + band * 0.07, band * 0.12];
    } else {
      const x = lerp(-0.95, 0.75, u);
      p = [x, -0.80 + 0.05 * Math.sin(u * 9) + band * 0.035, band * 0.1];
    }
    trail.push({ p, u: u * (story ? 0.92 : 1), col: i % 3 === 0 ? DUST_ICE : DUST_GOLD });
  }

  return { deer, hill, aurora, trail, k };
}

function placeDeer(o, pose, sc) {
  const ca = Math.cos(pose.a), sa = Math.sin(pose.a);
  const x = o[0] * sc, y = o[1] * sc, z = o[2] * sc;
  o[0] = pose.x + x * ca - y * sa;
  o[1] = pose.y + x * sa + y * ca;
  o[2] = z;
  return o;
}

/** Gemeinsamer Bau beider Fassungen; cfg liefert Pose, Schwenk und Licht. */
function buildScene(n, caption, cfg) {
  const k = Math.min(n, CAP);
  const m = buildModel(k, cfg.story);
  const iHill = m.deer.length, iAur = iHill + m.hill.length, iTrail = iAur + m.aurora.length;

  let memoT = NaN, memoM = null, memoPose = null, memoU = 0;
  const ready = (t) => {
    if (t === memoT) return;
    memoT = t;
    const st = cfg.state(t);
    memoM = boneMats(gaitAngles(st.ph));
    memoPose = st.pose;
    memoU = st.u ?? 0;
  };

  const poseLit = (j, t, o) => {
    ready(t);
    if (j < iHill) {
      skin(m.deer[j], memoM, o);
      placeDeer(o, memoPose, cfg.SC);
    } else if (j < iAur) {
      const p = m.hill[j - iHill].p;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < iTrail) {
      const a = m.aurora[j - iAur];
      const ph = 1.15 * t - 4.8 * a.s + a.band * 1.7;
      o[0] = a.p[0];
      o[1] = a.p[1] + 0.04 * Math.sin(ph);
      o[2] = a.p[2] + 0.09 * Math.cos(ph * 0.85);
    } else {
      const tr = m.trail[j - iTrail];
      o[0] = tr.p[0];
      o[1] = tr.p[1] + 0.018 * Math.sin(t * 1.4 + tr.u * 8);
      o[2] = tr.p[2];
    }
    yaw(o, cfg.yawAt(t));
    pitch(o, 0.10);
    return o;
  };

  const lightLit = (j, t) => {
    ready(t);
    if (j < iHill) {
      const d = m.deer[j];
      const lift = cfg.story ? 0.06 * Math.sin(Math.PI * memoU) : 0;
      if (d.role === 1) return 0.94 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.8 - d.p[1] * 6)) + lift;
      if (d.role === 2) return 0.86 + 0.14 * (0.5 + 0.5 * Math.sin(t * 2.1 + d.p[0] * 4)) + lift;
      if (d.role === 3) return 1.18;
      return d.light + lift;
    }
    if (j < iAur) return 0.70 + 0.12 * (0.5 + 0.5 * Math.sin(1.1 * t - m.hill[j - iHill].s * 7));
    if (j < iTrail) {
      const a = m.aurora[j - iAur];
      const boost = cfg.story ? 0.14 * smooth((t - 3.2) / 3.0) : 0.06;
      return 0.64 + boost + 0.22 * (0.5 + 0.5 * Math.sin(1.4 * t - 5.4 * a.s + a.band * 1.8));
    }
    const tr = m.trail[j - iTrail];
    if (!cfg.story) return 0.36 + 0.26 * (0.5 + 0.5 * Math.sin(2.2 * t - tr.u * 11));
    const u = memoU;
    const wake = smooth((u - tr.u + 0.04) / 0.08);
    const tailGlow = Math.exp(-Math.max(0, u - tr.u) / 0.45);
    const pulse = 0.86 + 0.16 * Math.sin(2.4 * t - tr.u * 9.0);
    return 0.2 + wake * (0.5 + 0.4 * tailGlow) * pulse;
  };

  const allCols = [...m.deer, ...m.hill, ...m.aurora, ...m.trail].map((q) => q.col);
  const litAt = (t) => allCols.map((c, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...c];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = cfg.fitTimes.flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 3 === 0);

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
        hold: cfg.hold,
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

function reindeerLeap3d(n, caption) {
  const GAIT_PERIOD = 3.5; // 4 volle Sprungzyklen in 14 s, rein periodisch (keine Finten)
  return buildScene(n, caption, {
    story: false,
    SC: 0.9,
    hold: 14,
    fitTimes: [0, 1.75, 3.5, 5.25, 7.0, 8.75, 10.5, 12.25, 14],
    yawAt: (t) => 0.26 + 0.18 * Math.sin((t * TAU) / 14),
    state: (t) => {
      const ph = ((t - 0.7) * TAU) / GAIT_PERIOD;
      return { ph, pose: { x: 0.02, y: 0.06 + 0.07 * Math.sin(ph - 0.35), a: 0.11 + 0.13 * Math.cos(ph - 0.15) } };
    },
  });
}

function reindeerLeapStory(n, caption) {
  const GAIT_PERIOD = 3.2; // 5 harmonische Sprungzyklen über 16 s
  const leapU = (t) => ease((t - 0.5) / 14.2);
  return buildScene(n, caption, {
    story: true,
    SC: 0.82,
    hold: 16,
    fitTimes: [0, 2, 4, 6, 8, 10, 12, 14, 16],
    yawAt: (t) => 0.26 - 0.36 * ease((t - 0.5) / 14.8),
    state: (t) => {
      const u = leapU(t);
      const ph = ((t - 0.8) * TAU) / GAIT_PERIOD;
      const lp = leapAt(u);
      return { ph, u, pose: { x: lp.x, y: lp.y, a: lp.a + 0.08 * Math.cos(ph - 0.15) } };
    },
  });
}

export const builders = { reindeerLeap3d, reindeerLeapStory };
