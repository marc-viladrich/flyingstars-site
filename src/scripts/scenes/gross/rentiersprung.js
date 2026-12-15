// Großes Motiv: Springendes 3D-Rentier mit Schlitten (ab 600 Drohnen, mit Weihnachtsmann ab 1.000).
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
//      Maul, drei parallele Bahnen je Lauf (abgewandte Läufe gedämpft), Geweih und Wedel als Doppelkontur, Ohren als
//      feine Linie, zwei schräge Halsband-Ringe mit Schalende, Nasenring. Unter 640 Rentier-Drohnen entfallen die beiden
//      Flankenbahnen, damit die Linien auch bei 600 Drohnen Linien bleiben.
//   3. Bewegung: das bewährte hierarchische Skelett (Schulter → Knie → Fessel, Hüfte → Sprunggelenk → Fessel,
//      Wirbelsäulen-Flex, Hals/Kopf, Wedel) mit Gelenkwinkeln wie in der vorigen Fassung, jetzt als Linear Blend
//      Skinning: jede Drohne hängt mit weichen Gewichten an bis zu drei Knochen, Schulter und Hüfte gehen fließend in
//      den Rumpf über, nichts reißt beim Absprung, in der Schwebe oder bei der Landung auf.
//   4. Fassung 3 (13.12.2026, Marc: „ohne Hintergrund … aktuell wirkt es zu dicht und zu klein und unbeeindruckend“):
//      Polarlicht, Schneekamm und Staubspur sind weg, die Einpassung rahmt nur noch das Rentier, das damit die ganze
//      Bühne füllt. Weniger Drohnen (CAP 700 statt 960) mit mehr Luft zwischen den Punkten, die Binnenbahnen ruhiger als
//      die Silhouette, kein Punkt mit weißem Kern außer den Augen, Lücken um Augen und Geweihansatz, Nase nur als Ring.
//
//   Fassung 4: Das Rentier zieht den Wagen der vorigen Szene. 166 Lichter halten die Kufen und Seitenwände.
//   reindeerLeap3d:    Lebendiger Sprunglauf an Ort und Stelle mit vollem Gelenk-Zyklus und 3/4-Schwenk.
//   reindeerLeapStory: Heldensprung: ein flacher Bogen über die Geschichte, darauf federnde Sprünge und eine langsame
//                      Wendung vom 3/4-Blick ins Profil.
import { TAU, mix, smooth, yaw, pitch, part, act, hash } from '../../show-motion.js';
import { reserve } from '../catalog-beat.js';
import { teamSleigh } from './schlitten.js';

const TEAM_CAP = 700, DRIVER_COUNT = 300;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const clampRGB = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))));

// Warme Fellpalette ohne nearWhite()-Konflikt (show-scenes.js: min > 190 und Spanne < 45 würde umgefärbt); Fassung 3 etwas
// tiefer im Ton, der Renderer hellt den Kern ohnehin um 70 auf, sonst wirkt das Fell weiß statt golden
const FUR_LIGHT = [248, 196, 140]; // Bauch, Kehle, Brust, Innenseiten
const FUR_DEEP = [228, 142, 78]; // Rücken, Kruppe, Hals oben
const LEG_LIGHT = [242, 188, 132];
const HOOF_COL = [200, 112, 54];
const ANTLER_COL = [252, 204, 128];
const ANTLER_TIP = [255, 218, 150];
const EYE_COL = [255, 236, 186];
const CRIMSON = [236, 44, 56];

const MODEL_SCALE = 1.06;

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
  const ears = [1, -1].map((s) => cap([0.442, 0.505, s * 0.042], [0.372, 0.548, s * 0.112], 0.018, 0.006, bHead, 'ear'));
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

/** Doppelkontur um eine Spline-Kette mit Radius (Geweih, Wedel): zwei Bahnen im Abstand ±r in der Bildebene. Wo die
 * Kette spitz zuläuft (r < 0,009), trägt nur noch die erste Bahn die Spitze, sonst stehen dort doppelte Punkte. */
function twinEdges(chain, clip) {
  const edges = [[], []];
  chain.forEach((q, i) => {
    const a = chain[Math.max(0, i - 1)], b = chain[Math.min(chain.length - 1, i + 1)];
    const dir = norm(sub(b, a));
    let n1 = cross(dir, [0, 0, 1]); if (len(n1) < 1e-6) n1 = [1, 0, 0]; n1 = norm(n1);
    [1, -1].forEach((e, k) => {
      const p = [q[0] + n1[0] * q[3] * e, q[1] + n1[1] * q[3] * e, q[2] + n1[2] * q[3] * e];
      if (k === 1 && q[3] < 0.009) return;
      if (!clip || !clip(p)) edges[k].push(p);
    });
  });
  return edges.filter((e) => e.length > 2);
}

// Linienbudget: Stamm-Bahnen (Rücken … Bauch über die Publikumsseite), Stufe 0 läuft bis zum Maul, Stufe 1 bis auf den
// Kopf, Stufe 2 endet, wo der Leib in den Hals übergeht (sonst rücken die Bahnen am schmalen Hals zu eng zusammen).
const TRUNK_LINES = 9;
const DENSE_FROM = 640; // Rentier-Drohnen, ab denen die beiden Flankenbahnen dazukommen (darunter fünf Bahnen am Leib)
// Fassung 3 („zu dicht“): die beiden Bahnen direkt neben Rücken- und Bauchlinie entfallen ganz (Stufe 3 wird nie gezogen),
// sie verdichteten nur die Silhouette; es bleiben sieben Bahnen mit dunklem Himmel dazwischen
const TRUNK_LEVEL = [0, 3, 1, 2, 0, 2, 1, 3, 0];
const LEVEL_W = [0.016, 0.044, 0.084, Infinity]; // Mindest-Halbbreite (z) der Hülle je Stufe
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

  // Fassung 3: Lücken, damit Auge und Geweihansatz klar stehen statt in einem hellen Knoten: um jedes Auge setzen die
  // Bahnen aus, ebenso dort, wo die Stangen aus dem Schädel wachsen; die Binnenbahnen enden vor dem Nasenring
  const roots = A.antlers.map((ch) => ch[0][0]);
  const nearEye = (p) => eyes.some((e) => Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]) < 0.03);
  const nearRoot = (p) => p[1] > 0.48 && roots.some((r) => Math.hypot(p[0] - r[0], p[1] - r[1]) < 0.034);
  // Stamm
  const tAxis = axisOf(A.trunkAxis, 14);
  const tSt = stations(tAxis, 1.15, 1.2);
  const width = tSt.map((st) => { const d = dirAt(st, Math.PI / 2), h = rayHit(trunk.field, st.o, d, 0.3); return h < 0 ? 0 : add3(st.o, d, h)[2]; });
  // Halsband: zwei Ringe am unteren Hals (Achsenstellen über y), die Längsbahnen setzen dort aus
  const collarAt = [0.172, 0.218].map((y) => tSt.findIndex((st) => !st.bend && st.o[1] > y));
  const collarBand = (i) => collarAt.some((c) => Math.abs(i - c) <= 2);
  for (let li = 0; li < TRUNK_LINES; li++) {
    const th = trunkTheta(li), wMin = LEVEL_W[TRUNK_LEVEL[li]];
    const rim = li === 0 || li === TRUNK_LINES - 1;
    const segs = traceLine(tSt, trunk.field, th, 0.3, (p, st, i) => width[i] >= wMin && !collarBand(i) && !inLeg(p) && !nearEye(p) && !nearRoot(p) && (rim || p[0] < 0.6));
    for (const s of segs) push(s, 'trunk', { line: li, lvl: TRUNK_LEVEL[li], rim, mid: li === (TRUNK_LINES - 1) / 2 });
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
    // Fassung 3: drei Bahnen je Lauf (Vorderkante, Mitte, Hinterkante), die Zwischenbahnen an Schulter und Keule entfallen
    const set = [[0, 0], [Math.PI / 2, 0], [Math.PI, 0]];
    for (const [th, wMin] of set) {
      const segs = traceLine(sts, lf, th, 0.22, (p, st, i) => lw[i] >= wMin && trunk.field(p) > -0.003);
      for (const s of segs) push(s, 'leg', { mult: near ? 0.92 : 0.7, near, fore: g.fore, side: g.side, lvl: wMin > 0 ? 2 : 0, rim: th === 0 || th === Math.PI });
    }
  });

  // Geweih als Doppelkontur je Stange und Spross; Sprosse beginnen erst außerhalb der Hauptstange
  A.antlers.forEach((chains) => {
    const beam = chains[0];
    const inBeam = (p) => beam.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < q[3] * 1.05);
    chains.forEach((ch, ci) => {
      // die Stange beginnt erst mit etwas Luft über der Schädeldecke (kein überheller Knoten am Ansatz)
      const clip = (p) => trunk.field(p) < 0.026 || (ci > 0 && inBeam(p));
      for (const e of twinEdges(ch, clip)) push(e, 'antler', { mult: 0.78, tipFrom: e[0], main: ci === 0 });
    });
  });
  // Ohren als je eine feine Linie (Fassung 3: die Doppelkontur verdichtete die Schädeldecke zu einem hellen Knoten),
  // Wedel als Doppelkontur
  for (const s of [1, -1]) {
    const ch = spline([[0.442, 0.505, s * 0.042], [0.405, 0.53, s * 0.078], [0.372, 0.548, s * 0.112]], 6);
    const line = ch.filter((p) => trunk.field(p) >= 0.012);
    if (line.length > 2) push(line, 'ear', { mult: 0.8 });
  }
  {
    const ch = spline([[-0.43, 0.08, 0, 0.03], [-0.46, 0.115, 0, 0.026], [-0.49, 0.145, 0, 0.014]], 6);
    for (const e of twinEdges(ch, (p) => trunk.field(p) < 0)) push(e, 'tail', { mult: 0.9 });
  }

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
  const curves = S.curves.filter((c) =>
    ((c.lvl ?? 0) < 2 || n >= DENSE_FROM) &&
    // Im Gespann tragen zwei Kanten jeden Lauf. Die dritte Linie
    // würde bei knapp 400 Punkten die Kontur zu sehr ausdünnen.
    (n >= 540 || c.tag !== 'leg' || c.rim));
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
      const d = { p, tag: sk.tag, curve: c.tag, near: c.near, rim: c.rim, mid: c.mid, bones: sk.bones, w: sk.w, role: 0 };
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
    // Licht (Fassung 3): die Silhouette (Rücken- und Bauchlinie, Vorder- und Hinterkante der Läufe, Ohren, Wedel) klar,
    // die Binnenbahnen ruhiger (unter 0,6, sonst hebt lift() sie auf volle Helligkeit), die abgewandten Läufe noch ruhiger,
    // damit sich gekreuzte Läufe in der Seitenansicht sauber trennen
    if (d.curve === 'leg') d.light = d.near ? (d.rim ? 1 : 0.5) : (d.rim ? 0.4 : 0.34);
    else if (d.curve === 'trunk') d.light = d.rim ? 1 : d.mid ? 0.52 : 0.47;
    else d.light = 1;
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
  // The head stabilises the gaze while the chest extends. Gather the
  // forefeet on recovery and unroll the hooves after the carpus.
  const gather = (0.5 - 0.5 * Math.cos(ph - 0.48)) ** 2;
  const reach = ph - 0.12 * Math.sin(ph);
  const fore = (p) => ({
    sh: 0.56 + 0.56 * Math.cos(p) + 0.42 * Math.sin(p),
    kn: -1.05 - 0.76 * Math.cos(p) + 0.68 * Math.sin(p),
    hf: -0.12 + 0.36 * Math.sin(p - 0.66) - 0.14 * gather,
  });
  const hind = (p) => ({
    hip: -0.225 - 0.65 * Math.cos(p) - 0.60 * Math.sin(p),
    hk: -0.52 + 0.40 * Math.cos(p - 0.45),
    hf: -0.12 + 0.28 * Math.cos(p - 1.02),
  });
  return {
    chestFlex: 0.052 * Math.cos(ph - 0.25),
    hindFlex: -0.048 * Math.cos(ph - 0.25),
    neck: 0.095 * Math.sin(ph - 0.2),
    head: -0.088 * Math.sin(ph - 0.55) - 0.058 * Math.cos(ph - 0.15),
    tail: 0.26 * Math.sin(ph - 1.1),
    fR: fore(reach),
    fL: fore(reach - 0.48),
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
// Szene: gemeinsame Flugbahn. Der Schlitten behält die Fahrtrichtung aus
// dem vorigen Motiv. Er folgt der Brust mit gedämpftem, verzögertem Hub.
// ---------------------------------------------------------------------------------------------------------------------
function placeDeer(o, pose, sc) {
  const ca = Math.cos(pose.a), sa = Math.sin(pose.a);
  const x = o[0] * sc, y = o[1] * sc, z = o[2] * sc;
  o[0] = pose.x + x * ca - y * sa;
  o[1] = pose.y + x * sa + y * ca;
  o[2] = z;
  return o;
}

/** Sitzende Dreiviertelfigur, vom hohen Rand des Schlittens bis zur Mütze.
 * Die Schnitte liegen in der Ebene des mittleren Blickwinkels, die dritte
 * Koordinate modelliert die Tiefe von Gesicht, Bart, Mantel und Ärmeln. */
function driver(dir) {
  const wool = [255, 242, 211], silver = [177, 205, 244], ice = [119, 159, 209];
  const ruby = [234, 21, 33], shade = [154, 12, 31], red = [255, 54, 28];
  const skin = [255, 167, 107], rose = [232, 93, 61], gold = [255, 192, 72];
  const curves = [];
  // Beim Richtungswechsel liegt die sichtbare Schulter auf der anderen
  // Seite der Bank. Der geringere Schwenk der Geschichte braucht weniger Versatz.
  function local([x, y, z]) {
    const turn = dir === 1 ? 0.38 : 0.29;
    const height = y + dir*(0.22*z - 0.1*x);
    const seat = dir === -1 ? 7*smooth((38-x)/30) : 0;
    return [(x - turn*z)/100, (height + seat)/100, z/100];
  }
  let head = true;
  function seam(col, controls, mult = 1, closed = false) {
    const pts = spline(controls.map(local), 6);
    let L = closed ? len(sub(pts.at(-1), pts[0])) : 0;
    for (let i = 1; i < pts.length; i++) L += len(sub(pts[i], pts[i-1]));
    curves.push({ col, pts, L, mult, closed, head });
  }

  // Samtmütze mit einer nach hinten fallenden Falte und runder Fellkrempe.
  seam(red, [[-63,125,-6],[-60,144,-9],[-50,157,-12],[-34,163,-13],[-18,162,-10],[-5,155,-6],[2,143,-4]]);
  seam(ruby, [[-57,125,2],[-52,139,4],[-44,144,6],[-36,145,8],[-31,141,10]]);
  seam(shade, [[-54,148,0],[-39,155,10],[-24,155,16],[-8,150,9]]);
  seam(ruby, [[-35,149,13],[-23,149,19],[-14,145,15]]);
  seam(wool, [[-63,121,2],[-69,117,4],[-69,110,5],[-63,105,6],[-55,108,5],[-53,115,3],[-58,120,2]], 1, true);
  seam(ice, [[-65,114,10],[-61,111,11],[-57,112,10]], 0.82);
  seam(wool, [[-39,131,-4],[-34,138,10],[-22,142,20],[-8,143,18],[4,140,7],[6,134,-5]]);
  seam(silver, [[-38,126,0],[-29,131,15],[-17,134,22],[-5,135,17],[3,133,4]]);
  // Die Stirn geht in den Nasenrücken über. Freiraum zwischen Braue und Wange.
  seam(skin, [[3,129,3],[4,123,7],[11,117,16],[10,113,15],[4,112,11]], 1.14);
  seam(wool, [[-15,126,16],[-10,129,17],[-4,129,15],[-1,127,12]]);
  seam(rose, [[-17,116,17],[-12,114,18],[-7,115,17]]);
  seam(skin, [[-26,123,15],[-30,122,16],[-30,116,15],[-26,113,16]]);
  seam(silver, [[-38,121,4],[-41,114,6],[-39,107,9],[-43,102,8],[-34,101,12],[-29,106,14]]);
  // Überlappende Locken mit kühleren Schatten hinter dem warmweißen Schnurrbart.
  seam(wool, [[-17,107,19],[-9,108,20],[-2,111,17],[5,106,14],[12,105,9]]);
  seam(wool, [[-23,111,17],[-22,104,22],[-15,98,25],[-10,91,26],[0,88,24],[9,82,14],[17,86,5]]);
  seam(silver, [[13,101,0],[18,96,-4],[16,90,-1]]);
  seam(silver, [[-10,103,23],[-4,98,24],[4,97,21],[9,91,16]]);
  seam(ice, [[-3,104,21],[4,102,18],[9,100,14]], 0.82);
  head = false;
  // Mantelrücken, Pelzkragen und weiche Zugfalten über der Hüfte.
  seam(red, [[-41,97,-2],[-48,91,-6],[-51,82,-10],[-49,69,-6],[-40,58,0],[-30,54,10]]);
  seam(shade, [[-39,90,14],[-43,81,15],[-42,71,16],[-38,65,17]]);
  seam(wool, [[-36,96,13],[-29,99,18],[-22,96,21],[-17,91,23]]);
  seam(ruby, [[-29,56,19],[-20,53,20],[-6,51,23],[6,51,22],[16,52,21],[25,55,18]]);
  // Der hintere Arm hält den zweiten Zügel etwas höher.
  seam(shade, [[16,82,-8],[23,88,-12],[30,91,-13],[35,92,-14]]);
  seam(silver, [[36,87,-12],[39,90,-15],[40,94,-16]]);
  seam(gold, [[44,91,-13],[49,87,-14],[46,83,-16]]);
  // Ellbogen vor der Brust, Ärmel mit zwei Nähten und aufgesetzter Manschette.
  seam(red, [[-32,90,15],[-25,91,19],[-19,86,23],[-10,77,26],[-2,73,25],[10,76,23],[19,80,25],[24,79,23]]);
  seam(ruby, [[-36,87,17],[-35,78,23],[-28,71,26],[-15,65,24],[-4,62,23],[9,63,21],[24,67,24]]);
  seam(shade, [[-29,84,30],[-24,78,35],[-15,72,37],[-6,67,36],[6,68,34],[17,72,31]]);
  seam(wool, [[28,79,18],[26,74,28],[28,68,29],[33,64,19]]);
  seam(silver, [[33,80,20],[32,74,30],[35,69,27]]);
  seam(red, [[37,79,19],[42,82,18],[48,80,18],[49,74,19],[45,69,21],[39,68,23]], 1.12);
  seam(gold, [[42,75,24],[46,73,25],[54,69,26]], 1.1);

  const counts = allot(curves, DRIVER_COUNT - 1);
  const dots = [{ p: local([-7, 121, 17]), col: [134, 218, 255], head: true, weight: 1, light: 1 }];
  curves.forEach(({ pts, col, closed, head }, i) => {
    for (const p of resample(pts, counts[i], closed)) {
      // Die Schultern folgen dem Sprung verzögert. Hüfte und Griff bleiben fest.
      const weight = smooth((p[1] - 0.53) / 0.52) * smooth((0.31 - p[0]) / 0.28);
      // lift() sättigt ab 0,6. Die Schatten unter der Krempe und am
      // hinteren Arm bleiben darunter, auch wenn der Kopf sich dreht.
      const light = col === shade || col === ice ? 0.34 : col === silver ? 0.45 : col === wool ? 0.59 : 0.52;
      dots.push({ p, col, weight, head, light });
    }
  });
  return dots;
}

/** Gemeinsamer Bau beider Fassungen; cfg liefert Pose, Schwenk und Licht. */
function buildScene(n, caption, cfg) {
  const team = Math.min(n, TEAM_CAP);
  const dir = cfg.story ? -1 : 1;
  const rider = n >= TEAM_CAP + DRIVER_COUNT ? driver(dir) : [];
  const k = team + rider.length;
  const sled = teamSleigh();
  const knots = Math.round(team / 24);
  const deer = deerModel(team - sled.length - 2 * knots);
  const seat = sled.length + deer.length, harness = seat + rider.length;
  const traces = [1, -1].map(side => {
    const collar = deer.filter(d => d.curve === 'collar' && d.p[1] > 0.14)
      .sort((a,b) => side * (b.p[2] - a.p[2]))[0];
    return { collar, side, from: [], to: [] };
  });
  let memoT = NaN, memoM, memoPose, memoSled, memoU, tension, angle, lean, turn;
  const placeSled = (p, o) => {
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    return placeDeer(o, memoSled, 0.92);
  };
  const ready = (t) => {
    if (t === memoT) return;
    memoT = t;
    const st = cfg.state(t), lag = cfg.state(t - 0.58);
    memoM = boneMats(gaitAngles(st.ph));
    memoPose = { ...st.pose, x: st.pose.x + 0.85, y: st.pose.y + 0.035 };
    memoSled = {
      x: -0.97 + lag.pose.x + 0.034 * Math.sin(lag.ph),
      y: -0.41 + 0.57 * lag.pose.y,
      a: 0.038 + 0.048 * Math.cos(lag.ph),
    };
    // Ein Blick vom Rentier zur Seite. Die Schulter dreht sich leicht
    // mit, die Hand bleibt am Beschlag und der Sitz auf der Bank.
    turn = -0.07 + 0.18 * Math.sin(TAU * t / cfg.hold - 0.75);
    lean = 0.046 * Math.sin(lag.ph - 0.48);
    memoU = st.u ?? 0;
    angle = cfg.yawAt(t);
    tension = 0.084 - 0.035 * Math.sin(st.ph);
    for (const q of traces) {
      placeSled([0.475, 0.694, 0.26 * q.side], q.from);
      skin(q.collar, memoM, q.to);
      placeDeer(q.to, memoPose, cfg.SC);
    }
  };

  const poseLit = (j, t, o) => {
    ready(t);
    if (j < sled.length) {
      placeSled(sled[j].p, o);
      o[2] *= dir; // Die Wende in der Geschichte vertauscht auch die Kufen.
    } else if (j < seat) {
      skin(deer[j - sled.length], memoM, o);
      placeDeer(o, memoPose, cfg.SC);
    } else if (j < harness) {
      const { p, weight, head } = rider[j - seat];
      const a = lean * weight;
      o[0] = p[0] - a * (p[1] - 0.53);
      o[1] = p[1] + a * (p[0] + 0.16);
      o[2] = p[2];
      yaw(o, turn * (head ? 1 : 0.38 * weight), -0.19, 0.05);
      o[2] *= dir;
      placeDeer(o, memoSled, 0.92);
    } else {
      const index = j - harness;
      const { side, from, to } = traces[Math.floor(index / knots)];
      const u = (1 + index % knots) / (knots + 1), bow = 4 * u * (1 - u);
      o[0] = lerp(from[0], to[0], u);
      o[1] = lerp(from[1], to[1], u) - bow * (tension + 0.034 * side);
      o[2] = lerp(from[2], to[2], u) + 0.068 * side * bow;
    }
    o[0] *= dir;
    yaw(o, angle);
    pitch(o, 0.14);
    return o;
  };

  // Licht ohne Blendung: kein Punkt über 1 (sonst legt der Renderer den weißen Kern darüber), nur die Augen funkeln.
  // Die Silhouette leuchtet klar, die Binnenbahnen ruhiger (lift() in show-tempo.js hebt alles ab 0,6 auf volle Helligkeit,
  // deshalb liegen sie darunter), die abgewandten Läufe noch ruhiger.
  const lightLit = (j, t) => {
    ready(t);
    if (j < sled.length) return sled[j].tag.endsWith(cfg.story ? 'V' : 'H') ? 0.5 : 0.95;
    if (j >= seat && j < harness) {
      const { light, p, head } = rider[j - seat];
      const depth = p[2] - (head ? turn * (p[0] + 0.19) : 0);
      return Math.max(0.31, light + 0.55 * (depth - 0.11));
    }
    if (j >= harness) return j < k - knots ? 0.81 : 0.42;
    const d = deer[j - sled.length];
    const lift = cfg.story ? 0.04 * Math.sin(Math.PI * memoU) : 0;
    if (d.role === 1) return 0.5 + 0.07 * (0.5 + 0.5 * Math.sin(t * 1.8 - d.p[1] * 6)) + lift; // nach lift(): 0,88 … 0,99
    if (d.role === 2) return 0.84 + 0.12 * (0.5 + 0.5 * Math.sin(t * 2.1 + d.p[0] * 4)) + lift;
    if (d.role === 3) return 1.32; // das Auge als einziger funkelnder Punkt (heller Kern auch nach der Tiefenschattierung)
    return d.light + lift;
  };

  const colours = [...sled, ...deer, ...rider].map(q => q.col);
  for (let i = 0; i < 2 * knots; i++) colours.push([252, 189, 88]);
  const litAt = (t) => colours.map((col, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...col];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = cfg.fitTimes.flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 3 === 0);

  const parts = [
    part('schlitten', pts.slice(0, sled.length), { rigid: true }),
    part('hirsch', pts.slice(sled.length, sled.length + deer.length), { rigid: true }),
    ...(rider.length ? [part('kutscher', pts.slice(seat, harness), { rigid: true })] : []),
    part('geschirr', pts.slice(harness, k), { rigid: true }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(k), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold: cfg.hold,
        cloud: rider.length ? ['hirsch', 'kutscher', 'geschirr'] : ['hirsch', 'geschirr'],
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
    fitTimes: [0, 0.875, 1.75, 2.625, 3.5, 4.375, 5.25, 6.125, 7.0, 8.75, 10.5, 12.25, 14],
    yawAt: (t) => 0.42 + 0.11 * Math.sin((t * TAU) / 14),
    state: (t) => {
      const ph = ((t - 0.7) * TAU) / GAIT_PERIOD;
      return { ph, pose: { x: 0, y: 0.092 * Math.sin(ph - 0.35), a: 0.11 + 0.11 * Math.cos(ph - 0.15) } };
    },
  });
}

function reindeerLeapStory(n, caption) {
  const GAIT_PERIOD = 3.2; // 5 harmonische Sprungzyklen über 16 s
  const leapU = (t) => ease((t - 0.5) / 14.2);
  return buildScene(n, caption, {
    story: true,
    SC: 0.9,
    hold: 16,
    fitTimes: [0, 0.8, 1.6, 2.4, 3.2, 4, 6, 8, 10, 12, 14, 16],
    yawAt: (t) => 0.42 - 0.19 * ease((t - 0.5) / 14.8),
    // Heldenbogen an Ort und Stelle: ein flacher Bogen über die ganze Geschichte, darauf federn die Sprünge; das Rentier
    // fliegt nicht mehr über die Bühne, sonst müsste die Einpassung den ganzen Weg rahmen und es wieder klein zeigen
    state: (t) => {
      const u = leapU(t);
      const ph = ((t - 0.8) * TAU) / GAIT_PERIOD;
      return { ph, u, pose: { x: lerp(-0.08, 0.08, u), y: 0.06 * Math.sin(Math.PI * u) + 0.076 * Math.sin(ph - 0.35), a: 0.12 * (1 - 2 * u) + 0.09 * Math.cos(ph - 0.15) } };
    },
  });
}

export const builders = { reindeerLeap3d, reindeerLeapStory };
