// Phönix — monumentaler aufsteigender 3D-Feuervogel in heroischer 3/4-Perspektive (CAP = 640).
// Gebaut als offenes, luftiges 3D-Linienskelett (kit.js) mit bogenlängenproportionaler Drohnenverteilung:
// stolz aufgerichteter S-Hals und freigestellter Greifvogel-Profilkopf mit gebogenem Goldschnabel und zwei
// kalligrafisch im Wind fließenden Kronenfedern, zwei gewaltige aufwärts schwingende Flügel (~3,25 Einheiten
// Spannweite) mit je sieben geschwungenen, frei gefächerten Feuerfedern ohne Kreuzungs-Gitter sowie drei lange,
// seidenweiche S-Kurven-Schwanzfedern. Keine Reifen, keine Punktklumpen, null Finten.
//
//   phoenix3d:    Majestätischer Schwingenflug in heroischer 3/4-Ansicht, Gold-Feuerwellen laufen vom Herzen bis in die Spitzen.
//   phoenixStory: Drei nahtlose Akte — leuchtender Aufstieg → Entfalten der gewaltigen Schwingen → heroischer Gleitflug.
import { TAU, GOLD, WARM, ORANGE, RED, VIOLET, mix, smooth, yaw, pitch, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 640;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

const CRIMSON = [235, 58, 46];
const EMBER_TIP = mix(RED, VIOLET, 0.34);

/** Reicher Feuerverlauf: warmes Gold → glühendes Orange → tiefes Karmesinrot → dezente Glutspitze. */
function fireGrad(u) {
  const c = Math.max(0, Math.min(1, u));
  if (c < 0.28) return mix(GOLD, ORANGE, c / 0.28);
  if (c < 0.72) return mix(ORANGE, CRIMSON, (c - 0.28) / 0.44);
  return mix(CRIMSON, EMBER_TIP, (c - 0.72) / 0.28);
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

/** Catmull-Rom-Spline durch 3D-Stützpunkte für weiche kalligrafische Konturen. */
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

/** Exakte Bogenlänge einer Teileliste (einheitlicher Drohnenabstand über den gesamten Phönix). */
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
      if (l.closed && pts.length > 2) {
        const a = pts[0], b = pts[pts.length - 1];
        total += Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0)) * w;
      }
    }
  }
  return total;
}

// ---------------------------------------------------------------------------------------------------------------------
// Heroischer 3/4-Bauplan:
// - Kopf & S-Hals ragen frei und stolz in den dunklen Himmel über der linken Schulter (null Überlappung mit Flügel!)
// - Brust wölbt sich majestätisch nach vorn-links, schlanker Rumpf fließt diagonal nach rechts-unten in 3 lange Bänder
// - Beide Monumental-Schwingen schwingen als kraftvolles V weit nach oben-außen; jede Feder entspringt sauber ohne Kreuzung
// ---------------------------------------------------------------------------------------------------------------------
const HEART = [-0.14, 0.16, 0.05];
const SHOULDER_R = [0.02, 0.14, 0.08];   // rechte/vordere Schwinge (+x)
const SHOULDER_L = [-0.28, 0.16, -0.09]; // linke/hintere Schwinge (-x, tiefer in z, klar unterhalb des Kopfes)

function bodyParts() {
  // Stolze vordere Brust- und Kehlkontur (von unter dem Schnabel über S-Hals & gewölbte Brust zum Schweifansatz)
  const breast = spline([
    [-0.44, 0.69, 0.17], // Kehle
    [-0.34, 0.52, 0.15], // geschwungener Hals vorn
    [-0.34, 0.25, 0.15], // stolz herausgewölbte Brust
    [-0.19, -0.02, 0.10], // untere Brust
    [0.02, -0.20, 0.02], // schlanke Taille
    [0.22, -0.32, -0.04], // Schweifansatz
  ], 8);

  // Eleganter Nacken- und Rückengrat (von Scheitel über Nacken & Schulterbogen zum Schweifansatz)
  const back = spline([
    [-0.30, 0.82, 0.15], // Kopfkrone / Scheitel
    [-0.19, 0.64, 0.10], // Nackenbogen
    [-0.08, 0.36, 0.04], // oberer Rücken
    [0.05, 0.10, -0.02], // Rückenmitte
    [0.16, -0.14, -0.05], // Kruppe
    [0.24, -0.30, -0.05], // Schweifansatz
  ], 8);

  // Eine einzige luftige 3D-Brustflanke auf der Publikumsseite für plastische Tiefe ohne Enge
  const flankNear = bezier([-0.26, 0.28, 0.14], [-0.14, 0.08, 0.23], [0.04, -0.10, 0.14], [0.20, -0.29, -0.01], 14);

  // Scharfer gekrümmter Adlerschnabel frei im dunklen Himmel (blickt stolz nach links)
  const upperBeak = bezier(
    [-0.30, 0.82, 0.15],
    [-0.44, 0.83, 0.18],
    [-0.55, 0.78, 0.21],
    [-0.60, 0.67, 0.23], // scharfe Hakenspitze
    12,
  );
  const lowerBeak = bezier(
    [-0.56, 0.69, 0.22],
    [-0.50, 0.71, 0.20],
    [-0.46, 0.71, 0.18],
    [-0.43, 0.69, 0.17],
    8,
  );

  // Zwei majestätische, kalligrafisch nach hinten-oben wehende Kopfkronen-Federn
  const crestUpper = bezier(
    [-0.29, 0.82, 0.14],
    [-0.10, 0.93, 0.06],
    [0.14, 0.93, -0.04],
    [0.36, 0.84, -0.12],
    18,
  );
  const crestLower = bezier(
    [-0.24, 0.77, 0.13],
    [-0.08, 0.83, 0.05],
    [0.09, 0.81, -0.04],
    [0.25, 0.72, -0.11],
    14,
  );

  return [
    curves('torso', [breast, back, flankNear], { w: 1.0 }),
    curves('beak', [upperBeak, lowerBeak], { w: 1.08 }),
    curves('crest', [crestUpper, crestLower], { w: 1.02 }),
    spot('eye', [-0.38, 0.76, 0.19], 1, 0.015),
  ];
}

/**
 * Rechte/vordere Monumental-Schwinge (+x bis +1.64, y bis +0.98):
 * Leitkante (Schulter → Karpalbogen → äußerste Handschwinge), ein sauberer Deckfederbogen als
 * Ursprungskante (kein Querschnitt durch Federn!) und 7 geschwungene, fließend aufgefächerte
 * Feuerfedern mit großzügigem Dunkelraum zwischen den Spitzen.
 */
function rightWingParts() {
  const S = SHOULDER_R;
  // Starke, elegante Leitkante: Schulter → hoher Greifvogel-Karpalbogen → weit geschwungene Spitze
  const lead = spline([
    S,
    [0.28, 0.36, 0.14],
    [0.64, 0.64, 0.17],
    [1.14, 0.85, 0.09],
    [1.64, 0.98, -0.03],
  ], 8);

  // Innerer Deckfederbogen: folgt parallel der Oberkante; die Federn entspringen sauber an ihm
  const covert = spline([
    [0.10, 0.05, 0.06],
    [0.38, 0.23, 0.11],
    [0.66, 0.46, 0.13],
    [0.98, 0.63, 0.07],
  ], 7);

  // 7 organisch geschwungene Schwungfedern (nach außen geschweifte Feuerklingen, null Fischgräten-Kreuzung!)
  const specs = [
    [[0.98, 0.63, 0.07], [1.24, 0.72, 0.02], [1.46, 0.77, -0.04], [1.62, 0.77, -0.09]], // P1
    [[0.84, 0.54, 0.10], [1.14, 0.59, 0.04], [1.38, 0.60, -0.03], [1.54, 0.55, -0.10]], // P2
    [[0.70, 0.45, 0.12], [1.00, 0.45, 0.05], [1.24, 0.41, -0.03], [1.41, 0.32, -0.10]], // P3
    [[0.58, 0.37, 0.12], [0.85, 0.31, 0.05], [1.08, 0.23, -0.03], [1.24, 0.10, -0.10]], // P4
    [[0.46, 0.28, 0.11], [0.70, 0.19, 0.04], [0.90, 0.07, -0.03], [1.04, -0.08, -0.09]], // P5
    [[0.34, 0.19, 0.10], [0.54, 0.07, 0.03], [0.70, -0.06, -0.03], [0.80, -0.22, -0.08]], // S1
    [[0.22, 0.11, 0.08], [0.38, -0.02, 0.02], [0.50, -0.16, -0.03], [0.56, -0.32, -0.06]], // S2
  ];
  const feathers = specs.map(([p0, p1, p2, p3]) => bezier(p0, p1, p2, p3, 16));

  return [
    curves('leadR', [lead], { w: 1.12 }),
    curves('covertR', [covert], { w: 0.94 }),
    curves('featherR', feathers, { w: 1.0 }),
  ];
}

/**
 * Linke/hintere Monumental-Schwinge (-x bis -1.62, y bis +0.94):
 * Führt mit großzügigem Dunkelraum unterhalb des frei stehenden Adlerkopfs hinaus und schwingt stolz weit aufwärts.
 */
function leftWingParts() {
  const S = SHOULDER_L;
  const lead = spline([
    S,
    [-0.58, 0.34, -0.12],
    [-0.92, 0.58, -0.16],
    [-1.28, 0.79, -0.21],
    [-1.62, 0.94, -0.28],
  ], 8);

  const covert = spline([
    [-0.38, 0.06, -0.09],
    [-0.66, 0.22, -0.12],
    [-0.92, 0.41, -0.16],
    [-1.20, 0.58, -0.21],
  ], 7);

  const specs = [
    [[-1.20, 0.58, -0.21], [-1.38, 0.67, -0.25], [-1.51, 0.72, -0.28], [-1.60, 0.73, -0.32]], // P1
    [[-1.06, 0.50, -0.19], [-1.27, 0.54, -0.23], [-1.43, 0.54, -0.27], [-1.54, 0.48, -0.31]], // P2
    [[-0.92, 0.41, -0.16], [-1.15, 0.41, -0.20], [-1.33, 0.36, -0.24], [-1.44, 0.26, -0.28]], // P3
    [[-0.80, 0.33, -0.14], [-1.02, 0.28, -0.18], [-1.19, 0.19, -0.22], [-1.30, 0.06, -0.26]], // P4
    [[-0.68, 0.24, -0.12], [-0.88, 0.15, -0.16], [-1.03, 0.03, -0.19], [-1.12, -0.12, -0.22]], // P5
    [[-0.56, 0.16, -0.10], [-0.72, 0.04, -0.13], [-0.84, -0.09, -0.16], [-0.90, -0.25, -0.19]], // S1
    [[-0.44, 0.08, -0.09], [-0.56, -0.05, -0.11], [-0.64, -0.18, -0.13], [-0.66, -0.34, -0.15]], // S2
  ];
  const feathers = specs.map(([p0, p1, p2, p3]) => bezier(p0, p1, p2, p3, 16));

  return [
    curves('leadL', [lead], { w: 1.12 }),
    curves('covertL', [covert], { w: 0.94 }),
    curves('featherL', feathers, { w: 1.0 }),
  ];
}

/** Drei lange, majestätisch fließende kalligrafische S-Band-Schwanzfedern (ohne Raute, weit ausschwingend). */
function tailParts() {
  // Hauptschweif: elegante lange S-Welle tief hinab und graziös ausschwingend
  const main = spline([
    [0.22, -0.31, -0.04],
    [0.52, -0.44, -0.10],
    [0.72, -0.64, -0.14],
    [0.60, -0.82, -0.16],
    [0.30, -0.92, -0.14],
  ], 10);

  // Obere äußere Schwungfeder: weites feuriges Seidenband mit sanftem S-Auslauf nach rechts-unten
  const upper = spline([
    [0.24, -0.29, -0.06],
    [0.62, -0.34, -0.14],
    [0.98, -0.48, -0.20],
    [1.18, -0.68, -0.24],
    [1.04, -0.85, -0.24],
  ], 9);

  // Untere innere Schwungfeder: sanfte Gegenkurve tief nach unten-links
  const lower = spline([
    [0.19, -0.33, -0.02],
    [0.32, -0.54, -0.04],
    [0.18, -0.74, -0.06],
    [-0.14, -0.88, -0.05],
    [-0.38, -0.83, -0.04],
  ], 9);

  return [curves('tail', [main, upper, lower], { w: 1.02 })];
}

/** Zwei zarte aufsteigende Glut-Schleier klar außerhalb des Schweifs für die Story (keine Ringe!). */
function emberWispParts() {
  const w1 = bezier([-0.68, -0.76, 0.04], [-0.56, -0.64, 0.06], [-0.46, -0.52, 0.04], [-0.42, -0.38, 0.02], 10);
  const w2 = bezier([1.22, -0.92, -0.16], [1.34, -0.82, -0.18], [1.44, -0.68, -0.19], [1.50, -0.52, -0.19], 10);
  return [curves('ember', [w1, w2], { w: 0.72 })];
}

/** Weicher, kraftvoller Flügelschlag um die Schulter (s = +1 rechts, -1 links). */
function flapWing(p, S, s, flapAngle, spread, o) {
  const dx = (p[0] - S[0]) * spread;
  const dy = p[1] - S[1];
  const dz = p[2] - S[2];
  const u = Math.min(1, Math.hypot(dx, dy) / 1.75);
  const a = s * flapAngle * (0.40 + 0.60 * u);
  const c = Math.cos(a), sn = Math.sin(a);
  o[0] = S[0] + dx * c - dy * sn;
  o[1] = S[1] + dx * sn + dy * c;
  o[2] = S[2] + dz - 0.08 * Math.sin(flapAngle) * u - 0.09 * (1 - spread) * u;
  return o;
}

/** Bogenlängenproportionale Modellmontage — jeder Teil erhält exakt denselben Drohnenabstand. */
function buildPhoenix(k, withEmbers = false) {
  const pBody = bodyParts();
  const pWL = leftWingParts();
  const pWR = rightWingParts();
  const pTail = tailParts();
  const pEmber = withEmbers ? emberWispParts() : null;

  const lengths = [partsLength(pBody), partsLength(pWL), partsLength(pWR), partsLength(pTail)];
  if (pEmber) lengths.push(partsLength(pEmber) * 0.68);
  const counts = share(k, lengths);

  const mBody = assemble(pBody, counts[0]);
  const mWL = assemble(pWL, counts[1]);
  const mWR = assemble(pWR, counts[2]);
  const mTail = assemble(pTail, counts[3]);
  const mEmber = pEmber ? assemble(pEmber, counts[4]) : null;

  const O_WL = counts[0];
  const O_WR = O_WL + counts[1];
  const O_TA = O_WR + counts[2];
  const O_EM = O_TA + counts[3];

  const cols = [
    ...mBody.pts.map((p, i) => {
      const tg = mBody.tags[i];
      if (tg === 'eye') return WARM;
      if (tg === 'beak') return mix(WARM, GOLD, 0.42);
      if (tg === 'crest') return fireGrad(0.08 + 0.58 * Math.max(0, Math.min(1, (p[0] + 0.30) / 0.64)));
      const d = Math.hypot(p[0] - HEART[0], p[1] - HEART[1]);
      return mix(mix(WARM, GOLD, 0.72), ORANGE, Math.min(1, d / 0.68));
    }),
    ...mWL.pts.map((p, i) => {
      const d = Math.hypot(p[0] - SHOULDER_L[0], p[1] - SHOULDER_L[1]) / 1.54;
      const base = mWL.tags[i] === 'leadL' ? d * 0.70 : d;
      return fireGrad(Math.min(1, base));
    }),
    ...mWR.pts.map((p, i) => {
      const d = Math.hypot(p[0] - SHOULDER_R[0], p[1] - SHOULDER_R[1]) / 1.78;
      const base = mWR.tags[i] === 'leadR' ? d * 0.70 : d;
      return fireGrad(Math.min(1, base));
    }),
    ...mTail.pts.map((p) => {
      const d = Math.hypot(p[0] - 0.22, p[1] + 0.31) / 1.18;
      return fireGrad(0.16 + 0.84 * Math.min(1, d));
    }),
    ...(mEmber ? mEmber.pts.map((p) => mix(GOLD, ORANGE, Math.min(1, (p[0] + 0.6) / 2.0))) : []),
  ];

  const radWL = mWL.pts.map((p) => Math.hypot(p[0] - SHOULDER_L[0], p[1] - SHOULDER_L[1]));
  const radWR = mWR.pts.map((p) => Math.hypot(p[0] - SHOULDER_R[0], p[1] - SHOULDER_R[1]));
  const radTail = mTail.pts.map((p) => Math.hypot(p[0] - 0.22, p[1] + 0.31));

  return { mBody, mWL, mWR, mTail, mEmber, O_WL, O_WR, O_TA, O_EM, cols, radWL, radWR, radTail };
}

/** Sanfte, gezielte Feuerwelle vom Herzen in die Schwingen- und Schweifspitzen (ohne Überstrahlen). */
function fireWave(dist, t, speed = 0.75, span = 2.0, base = 0.86, boost = 0.28) {
  const head = ((t * speed) % (span + 0.6)) - 0.3;
  const d = dist - head;
  const w = d < 0 ? 0.28 : 0.14;
  return base + boost * Math.exp(-((d / w) ** 2));
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Monumentaler Phönix im ruhigen, kraftvollen Schwingenflug in heroischer 3/4-Perspektive
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 14;

function phoenix3d(n, caption) {
  const k = Math.min(n, CAP);
  const M = buildPhoenix(k, false);
  const { mBody, mWL, mWR, mTail, O_WL, O_WR, O_TA, cols, radWL, radWR, radTail } = M;

  const FLAP_PERIOD = 4.2;
  const pose = (j, t, o) => {
    const ph = (t * TAU) / FLAP_PERIOD;
    const lift = -0.04 * Math.sin(ph);
    if (j < O_WL) {
      const p = mBody.pts[j];
      o[0] = p[0]; o[1] = p[1] + lift; o[2] = p[2];
    } else if (j < O_WR) {
      const idx = j - O_WL, u = Math.min(1, radWL[idx] / 1.54);
      flapWing(mWL.pts[idx], SHOULDER_L, -1, 0.20 * Math.sin(ph - u * 0.48), 1.0, o);
      o[1] += lift;
    } else if (j < O_TA) {
      const idx = j - O_WR, u = Math.min(1, radWR[idx] / 1.78);
      flapWing(mWR.pts[idx], SHOULDER_R, 1, 0.20 * Math.sin(ph - u * 0.48), 1.0, o);
      o[1] += lift;
    } else {
      const idx = j - O_TA, p = mTail.pts[idx], u = Math.min(1, radTail[idx] / 1.18);
      o[0] = p[0] + 0.045 * u * Math.sin(ph - u * 1.4);
      o[1] = p[1] + lift + 0.028 * u * Math.cos(ph - u * 1.2);
      o[2] = p[2] + 0.052 * u * Math.sin(ph - u * 1.6);
    }
    yaw(o, 0.22 * Math.sin((t * TAU) / 16));
    pitch(o, 0.10);
    return o;
  };

  const light = (j, t) => {
    if (j < O_WL) {
      const tg = mBody.tags[j];
      if (tg === 'eye') return 1.16;
      if (tg === 'beak') return 1.10;
      return 0.90 + 0.16 * (0.5 + 0.5 * Math.sin(t * 1.8 - mBody.pts[j][1] * 2.2));
    }
    if (j < O_WR) return fireWave(radWL[j - O_WL], t, 0.72, 1.8, 0.85, 0.28);
    if (j < O_TA) return fireWave(radWR[j - O_WR], t, 0.72, 1.95, 0.85, 0.28);
    return fireWave(radTail[j - O_TA], t - 0.35, 0.62, 1.5, 0.84, 0.30);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 1.05, 2.1, 3.15, 6.0, 10.0, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);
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
          if (j >= k) { o[3] = 0; return; }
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
// 3D+ Story: Drei nahtlose Akte (Aufstieg mit erhobenen Schwingen → Entfalten → heroischer Gleitflug)
// Beat 2 (all.at(-1)) zeigt den voll entfalteten monumentalen Phönix — auch direkt als Teaser-Highlight!
// ---------------------------------------------------------------------------------------------------------------------
const H0 = 4.6, H1 = 5.4, H2 = 7.4;

function phoenixStory(n, caption) {
  const k = Math.min(n, CAP);
  const M = buildPhoenix(k, true);
  const { mBody, mWL, mWR, mTail, mEmber, O_WL, O_WR, O_TA, O_EM, cols, radWL, radWR, radTail } = M;

  const evalPose = (j, { liftY, wingAng, spread, tailSway, emberLift, emberSpread, yawAng }, o) => {
    if (j < O_WL) {
      const p = mBody.pts[j];
      o[0] = p[0]; o[1] = p[1] + liftY; o[2] = p[2];
    } else if (j < O_WR) {
      const idx = j - O_WL, u = Math.min(1, radWL[idx] / 1.54);
      flapWing(mWL.pts[idx], SHOULDER_L, -1, wingAng(u), spread, o);
      o[1] += liftY;
    } else if (j < O_TA) {
      const idx = j - O_WR, u = Math.min(1, radWR[idx] / 1.78);
      flapWing(mWR.pts[idx], SHOULDER_R, 1, wingAng(u), spread, o);
      o[1] += liftY;
    } else if (j < O_EM) {
      const idx = j - O_TA, p = mTail.pts[idx], u = Math.min(1, radTail[idx] / 1.18);
      o[0] = p[0] + tailSway(u, 0);
      o[1] = p[1] + liftY + tailSway(u, 1);
      o[2] = p[2] + tailSway(u, 2);
    } else {
      const p = mEmber.pts[j - O_EM];
      o[0] = p[0] * emberSpread;
      o[1] = p[1] + emberLift;
      o[2] = p[2] * emberSpread;
    }
    yaw(o, yawAng);
    pitch(o, 0.10);
    return o;
  };

  // Akt 0: Erhebende Flammen-Silhouette — Schwingen bereits kraftvoll hochgestellt, streng monotoner Aufstieg.
  const pose0 = (j, t, o) => {
    const u = ease(t / H0);
    return evalPose(j, {
      liftY: lerp(-0.22, -0.02, u),
      wingAng: () => lerp(0.18, 0.15, u),
      spread: lerp(0.84, 0.90, u),
      tailSway: () => 0,
      emberLift: lerp(-0.14, 0.06, u),
      emberSpread: lerp(0.96, 1.04, u),
      yawAng: lerp(-0.14, -0.07, u),
    }, o);
  };

  // Akt 1: Monumentale Schwingen spreizen sich streng monoton zur vollen ~3,25-Spannweite, Feuerwellen strahlen aus.
  const pose1 = (j, t, o) => {
    const u = ease(t / H1);
    return evalPose(j, {
      liftY: lerp(-0.02, 0.04, u),
      wingAng: () => lerp(0.15, 0.0, u),
      spread: lerp(0.90, 1.0, u),
      tailSway: () => 0,
      emberLift: lerp(0.06, 0.18, u),
      emberSpread: lerp(1.04, 1.12, u),
      yawAng: lerp(-0.07, 0.05, u),
    }, o);
  };

  // Akt 2: Heroischer Gleit- und Schwingenflug in vollem Glanz — rein periodisch ab t = 0 (nahtloser Anschluss an Akt 1).
  const SOAR_PER = 4.2;
  const pose2 = (j, t, o) => {
    const ph = (t * TAU) / SOAR_PER;
    return evalPose(j, {
      liftY: 0.04 - 0.036 * Math.sin(ph),
      wingAng: (u) => 0.17 * Math.sin(ph - u * 0.44),
      spread: 1.0,
      tailSway: (u, axis) => (axis === 0 ? 0.042 * u * Math.sin(ph - u * 1.4) : axis === 1 ? 0.024 * u * Math.sin(ph - u * 1.2) : 0.046 * u * Math.sin(ph - u * 1.6)),
      emberLift: 0.18 + 0.022 * Math.sin(ph * 0.5),
      emberSpread: 1.12,
      yawAng: 0.05 + 0.20 * Math.sin((t * TAU) / 14.8),
    }, o);
  };

  const lightAt = (actIdx, j, t) => {
    const T = (actIdx === 0 ? 0 : actIdx === 1 ? H0 : H0 + H1) + Math.max(0, t);
    if (j < O_WL) {
      const tg = mBody.tags[j];
      if (tg === 'eye') return 1.16;
      if (tg === 'beak') return 1.10;
      return 0.90 + 0.16 * (0.5 + 0.5 * Math.sin(T * 1.8 - mBody.pts[j][1] * 2.2));
    }
    if (j < O_WR) return fireWave(radWL[j - O_WL], T, 0.78, 1.85, 0.85, actIdx === 1 ? 0.34 : 0.28);
    if (j < O_TA) return fireWave(radWR[j - O_WR], T, 0.78, 1.98, 0.85, actIdx === 1 ? 0.34 : 0.28);
    if (j < O_EM) return fireWave(radTail[j - O_TA], T - 0.35, 0.65, 1.5, 0.84, 0.30);
    const fade = actIdx === 0 ? 0.88 : actIdx === 1 ? lerp(0.88, 0.38, smooth(t / H1)) : 0.36;
    return fade * (0.85 + 0.15 * Math.sin(T * 1.6 + (j - O_EM) * 0.4));
  };

  const poses = [pose0, pose1, pose2];
  const holds = [H0, H1, H2];
  const sampleAt = (pFn, t) => Array.from({ length: k }, (_, j) => [...pFn(j, t, [0, 0, 0]), ...cols[j]]);

  const fitPts = [
    ...sampleAt(pose0, 0), ...sampleAt(pose0, H0),
    ...sampleAt(pose1, H1 * 0.5), ...sampleAt(pose1, H1),
    ...sampleAt(pose2, SOAR_PER * 0.25), ...sampleAt(pose2, SOAR_PER * 0.75),
  ].map((p) => p.slice(0, 3)).filter((_, i) => i % 4 === 0);

  const makeGroups = (litPts, rest) => [
    part('koerper', litPts.slice(0, O_WL), { rigid: true }),
    part('fluegelL', litPts.slice(O_WL, O_WR), { rigid: true }),
    part('fluegelR', litPts.slice(O_WR, O_TA), { rigid: true }),
    part('schweif', litPts.slice(O_TA, O_EM), { rigid: true }),
    part('glut', litPts.slice(O_EM), { rigid: true }),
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
          if (j >= k) { o[3] = 0; return; }
          poseFn(j, t, o);
          o[3] = lightAt(idx, j, t);
        },
      }),
      fitPts,
      drones: k,
      shimmer: false,
    };
  });

  return { beats };
}

export const builders = { phoenix3d, phoenixStory };
