// 3D-Hund (Katalogmotiv „hund“, Formklasse Tier, docs/katalog-3d.md), Runde 7 (13.12.2026, Marc: „3D-Hund: Rigging wie
// beim Rentier, deutlich echter, nicht so oval“). Ein Golden Retriever im Profil, Kopf links wie die 2D-Formation, gebaut
// nach dem Rentier-Paradigma (scenes/gross/rentiersprung.js):
//   1. Anatomie als glatte Vereinigung (smooth union) von Volumen: tiefer Brustkorb mit Vorbrust und Widerrist, hochgezogene
//      Taille (Lende), Kruppe; kräftiger Hals mit Brustkrause; Kopf aus breitem Schädel, deutlichem Stop, kantigem Fang,
//      Lefzen und Backen; Vorderläufe (Ellbogen, Unterarm, Vorderfußwurzel, Pfote), Hinterläufe (Keule, Knie,
//      Unterschenkel, Sprunggelenk, Mittelfuß, Pfote); die Rute als gebogene, zur Spitze schmaler werdende Röhre.
//   2. Drohnen auf Konturlinien über dieser Hülle statt auf Ovalen und Querreifen: Längsbahnen von der Kruppe über Rücken,
//      Flanke und Bauch in Hals und Kopf (Rücken- und Bauchbahn laufen über Stirn, Stop und Nasenrücken bzw. Kehle und
//      Unterkiefer bis zur Nase), die nahen Läufe mit Vorder- und Hinterkante, die abgewandten mit einer gedämpften
//      Mittelbahn (mehr Bahnen je Lauf wirkten ab 300 Drohnen wie Gestrüpp), die Schlappohren als offene Umrisse, die aus
//      dem Schädel fallen, Stirnbogen über dem Auge, Lefzenlinie, rotes Halsband mit Marke, Nase als Ring, Lichtpunkt im
//      Auge. Der Ball des Katalogmotivs („Hund mit Ball“) liegt als Tennisball vor den Vorderpfoten, hüpft und dreht sich,
//      der Hund schaut ihm nach (im Fang las er sich als rote Nase, Runde 7 Abnahme).
//      Die Binnenbahnen wachsen mit den Drohnen (200: nur Silhouette und nahes Ohr, ab 280 eine Flankenbahn, Schulter-
//      und Keulenkontur, Stirnbogen, abgewandtes Ohr, Breitenring des Balls; ab 400 drei Flankenbahnen und ein zweiter
//      Ballring), damit Linien Linien bleiben und die Punkte Luft haben. Über 480 Drohnen warten die übrigen dunkel (LIT_MAX), die Drohnenzahl-Stufen bleiben wie bisher.
//   3. Bewegung über ein hierarchisches Skelett mit Linear Blend Skinning (bis zu drei Knochen je Drohne, weiche Gewichte
//      an Schulter, Hüfte, Hals und Rutenansatz): ein federnder Trab an Ort und Stelle mit diagonalen Beinpaaren, die
//      Rute wedelt (seitlich, in zwei Gliedern), der Kopf neigt sich fragend zur Seite und wendet sich dem Publikum zu,
//      die Ohren schwingen nach, der Kopf folgt dem hüpfenden Ball. Tempo in Drohnengrenzen (scripts/catalog-3d.test.mjs),
//      rein periodisch (keine Finten).
// Vorbilder (echte Shows): der Corgi über dem Buckingham Palace (SKYMAGIC, Platinum Jubilee 2022) und der Geburtstagshund
// in Changsha (520 Drohnen, 2022) lesen sich, weil die Silhouette im reinen Profil steht, Schlappohr und Rute als
// Erkennungszeichen eigene klare Linien haben, das Auge ein einzelner heller Punkt ist und die Farbe warm und ruhig bleibt.
import { TAU, mix, smooth, hash } from '../../show-motion.js';
import { curves, spot, assemble, turn } from './kit.js';
import { body } from './body.js';

const MODEL_SCALE = 1.5; // Bauraum ~1,3 lang → Katalogmaß (~2 Einheiten wie die 2D-Formation)

// Fellpalette Golden Retriever (warm, ohne nearWhite()-Konflikt: Spanne > 45)
const FUR_LIGHT = [246, 194, 128]; // Brust, Bauch, Kehle, Läufe innen
const FUR_DEEP = [228, 140, 66]; // Rücken, Kruppe, Kopf oben, Ohren
const EAR_COL = [226, 132, 58];
const PAW_COL = [236, 168, 98];
const BALL_COL = [198, 232, 74]; // Tennisball-Gelbgrün: weder Halsband-Rot noch Fellgold
const BALL_SEAM = [226, 246, 150];
const EYE_COL = [255, 238, 196];
const NOSE_COL = [214, 112, 58];
const CRIMSON = [236, 44, 56];
const TAG_COL = [255, 214, 120];

// ---------------------------------------------------------------------------------------------------------------------
// Vektor-Helfer (wie rentiersprung.js)
// ---------------------------------------------------------------------------------------------------------------------
const lerp = (a, b, u) => a + (b - a) * u;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add3 = (a, d, s) => [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s];
const sstep = (u) => smooth(u);
const clampRGB = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))));

/** Catmull-Rom-Spline in 3D; eine vierte Koordinate (Radius) läuft mit. */
function spline(ctrl, per = 4) {
  const out = [], D = ctrl[0].length;
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const u = k / per, u2 = u * u, u3 = u2 * u, q = [];
      for (let d = 0; d < D; d++) q.push(0.5 * (2 * p1[d] + (p2[d] - p0[d]) * u + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * u2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * u3));
      out.push(q);
    }
  }
  out.push(ctrl[ctrl.length - 1].slice());
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Skelett im Baurahmen: Blick nach +x, y oben, z seitlich (+z = Publikumsseite); gespiegelt wird erst am Ende
// ---------------------------------------------------------------------------------------------------------------------
const LZ = 0.075; // seitlicher Abstand der Läufe von der Mittelebene
// Ball vor den Vorderpfoten (Boden = Pfotensohle −0,506), ein Stück zum Publikum; hüpft um HOP mit Periode BOUNCE
const BALL = { c: [0.5, -0.444, 0.05], r: 0.064 };
const HOP = 0.07, BOUNCE = 1.6;
/** Sprunghöhe 0…1: abgerundeter Betrag des Sinus (kurzer, weicher Bodenkontakt statt Knick, Beschleunigung begrenzt). */
const hopAt = (t) => { const s = Math.sin((Math.PI * t) / BOUNCE), e = 0.32; return (Math.sqrt(s * s + e * e) - e) / (Math.sqrt(1 + e * e) - e); };
const J = {
  spine: [0.0, 0.04],
  tail: [-0.405, 0.075], tail2: [-0.56, 0.15],
  neck: [0.26, 0.1], head: [0.41, 0.36],
  earR: [0.415, 0.43], earL: [0.415, 0.43],
  shR: [0.25, -0.02], elR: [0.245, -0.2], wrR: [0.255, -0.415],
  shL: [0.215, -0.02], elL: [0.205, -0.2], wrL: [0.215, -0.415],
  hipR: [-0.29, 0.0], stR: [-0.225, -0.19], hkR: [-0.355, -0.335],
  hipL: [-0.315, 0.0], stL: [-0.255, -0.19], hkL: [-0.385, -0.335],
};
const BONES = ['hind', 'chest', 'neck', 'head', 'tail1', 'tail2', 'earR', 'earL',
  'fUpR', 'fLoR', 'fPwR', 'fUpL', 'fLoL', 'fPwL', 'hUpR', 'hLoR', 'hPwR', 'hUpL', 'hLoL', 'hPwL'];
const B = Object.fromEntries(BONES.map((b, i) => [b, i]));

// ---------------------------------------------------------------------------------------------------------------------
// Anatomie als Volumen (Signed Distance) mit Bindung an das Skelett
// ---------------------------------------------------------------------------------------------------------------------
function ell(c, r, rl, bind, tag) {
  const cr = Math.cos(rl), sr = Math.sin(rl), mn = Math.min(r[0], r[1], r[2]), cz = c[2] ?? 0;
  const sd = (p) => {
    const dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - cz;
    const x = (dx * cr + dy * sr) / r[0], y = (-dx * sr + dy * cr) / r[1], z = dz / r[2];
    return (Math.hypot(x, y, z) - 1) * mn;
  };
  return { sd, c: [c[0], c[1], cz], R: Math.max(...r), bind, tag };
}
function cap(a, b, ra, rb, bind, tag, zs = 1) {
  const ab = sub(b, a), L2 = dot(ab, ab) || 1e-9, L = Math.sqrt(L2);
  const sd = (p) => {
    const px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2];
    const t = Math.max(0, Math.min(1, (px * ab[0] + py * ab[1] + pz * ab[2]) / L2));
    const dx = px - ab[0] * t, dy = py - ab[1] * t, dz = (pz - ab[2] * t) / zs;
    return Math.hypot(dx, dy, dz) - (ra + (rb - ra) * t);
  };
  return { sd, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], R: L / 2 + Math.max(ra, rb), bind, tag };
}

const bTorso = (p) => { const a = sstep((p[0] + 0.2) / 0.36); return [[B.hind, 1 - a], [B.chest, a]]; };
const NECK_AX = [J.head[0] - J.neck[0], J.head[1] - J.neck[1]];
const NECK_L2 = NECK_AX[0] ** 2 + NECK_AX[1] ** 2;
const bNeck = (p) => {
  const s = ((p[0] - J.neck[0]) * NECK_AX[0] + (p[1] - J.neck[1]) * NECK_AX[1]) / NECK_L2;
  const a = sstep((s + 0.15) / 0.45), h = sstep((s - 0.78) / 0.3);
  return [[B.chest, 1 - a], [B.neck, a * (1 - h)], [B.head, a * h]];
};
const bHead = () => [[B.head, 1]];
const bTail = (p) => {
  const a = sstep((J.tail[0] + 0.005 - p[0]) / 0.06), b = sstep((J.tail2[0] + 0.03 - p[0]) / 0.08);
  return [[B.hind, 1 - a], [B.tail1, a * (1 - b)], [B.tail2, a * b]];
};
/** Lauf: Rumpf → Oberteil → Unterteil → Pfote, weich über Schulter/Hüfte, Ellbogen/Knie und Fußwurzel/Sprunggelenk. */
function bLeg(bodyBone, up, lo, pw, yTop, yBody, yJoint, yAnk) {
  return (p) => {
    const a = sstep((yTop - p[1]) / (yTop - yBody));
    const b = sstep((yJoint + 0.035 - p[1]) / 0.07);
    const c = sstep((yAnk + 0.025 - p[1]) / 0.05);
    return [[bodyBone, 1 - a], [up, a * (1 - b)], [lo, a * b * (1 - c)], [pw, a * b * c]];
  };
}

function anatomy() {
  const torso = [
    ell([0.11, -0.01, 0], [0.235, 0.168, 0.13], 0.04, bTorso, 'body'), // Brustkorb, tief bis zum Ellbogen
    ell([0.25, -0.02, 0], [0.1, 0.14, 0.11], 0.32, bTorso, 'body'), // Vorbrust
    ell([0.3, -0.045, 0], [0.062, 0.095, 0.085], 0.2, bTorso, 'body'), // Bug, vor den Vorderläufen
    ell([0.17, 0.1, 0], [0.15, 0.06, 0.085], -0.06, bTorso, 'body'), // Widerrist
    ell([-0.14, 0.045, 0], [0.18, 0.092, 0.1], 0.1, bTorso, 'body'), // Lende, Bauch hochgezogen
    ell([-0.295, 0.035, 0], [0.13, 0.118, 0.112], -0.22, bTorso, 'body'), // Kruppe
  ];
  const neck = [
    cap([0.19, 0.07, 0], [0.32, 0.27, 0], 0.105, 0.078, bNeck, 'neck', 0.82),
    cap([0.32, 0.27, 0], [0.4, 0.355, 0], 0.078, 0.07, bNeck, 'neck', 0.86),
  ];
  const head = [
    ell([0.433, 0.389, 0], [0.113, 0.094, 0.087], -0.12, bHead, 'head'), // breiter Schädel
    ell([0.513, 0.331, 0], [0.069, 0.06, 0.076], 0.05, bHead, 'head'), // Backen
    cap([0.542, 0.358, 0], [0.682, 0.326, 0], 0.055, 0.047, bHead, 'head', 0.92), // Fang mit Stop am Ansatz
    ell([0.617, 0.28, 0], [0.078, 0.037, 0.049], -0.12, bHead, 'head'), // Lefzen und Unterkiefer
    ell([0.696, 0.33, 0], [0.028, 0.028, 0.033], 0, bHead, 'nose'), // Nasenkuppe
  ];
  const tail = [
    cap([-0.40, 0.075, 0], [-0.52, 0.095, 0], 0.036, 0.03, bTail, 'tail'),
    cap([-0.52, 0.095, 0], [-0.62, 0.145, 0], 0.03, 0.022, bTail, 'tail'),
    cap([-0.62, 0.145, 0], [-0.68, 0.225, 0], 0.022, 0.01, bTail, 'tail'),
  ];
  const legs = [];
  for (const side of ['R', 'L']) {
    const z = side === 'R' ? LZ : -LZ;
    const sh = J[`sh${side}`], el = J[`el${side}`], wr = J[`wr${side}`];
    const fb = bLeg(B.chest, B[`fUp${side}`], B[`fLo${side}`], B[`fPw${side}`], -0.04, -0.15, el[1], wr[1]);
    const paw = [wr[0] + 0.03, -0.482];
    legs.push({
      side, fore: true,
      prims: [
        ell([sh[0] + 0.01, sh[1] - 0.06, z], [0.07, 0.115, 0.048], -0.1, fb, 'leg'), // Oberarm
        cap([el[0], el[1], z], [wr[0], wr[1], z], 0.047, 0.034, fb, 'leg', 0.9), // Unterarm
        cap([wr[0], wr[1], z], [paw[0] - 0.01, paw[1] + 0.02, z], 0.03, 0.028, fb, 'leg', 0.92), // Vordermittelfuß
        ell([paw[0] + 0.012, paw[1], z], [0.048, 0.024, 0.034], 0, fb, 'paw'), // Pfote
      ],
      axis: [[sh[0], sh[1] + 0.06, z], [sh[0] + 0.01, sh[1] - 0.08, z], [el[0], el[1], z], [wr[0], wr[1], z], [paw[0], paw[1] + 0.01, z], [paw[0] + 0.04, paw[1] - 0.004, z]],
    });
    const hip = J[`hip${side}`], st = J[`st${side}`], hk = J[`hk${side}`];
    const hb = bLeg(B.hind, B[`hUp${side}`], B[`hLo${side}`], B[`hPw${side}`], 0.0, -0.13, st[1], hk[1]);
    const hpaw = [hk[0] + 0.03, -0.482];
    legs.push({
      side, fore: false,
      prims: [
        ell([hip[0] + 0.03, hip[1] - 0.08, z * 1.04], [0.105, 0.15, 0.055], 0.3, hb, 'leg'), // Keule
        cap([st[0], st[1], z], [hk[0], hk[1], z], 0.056, 0.033, hb, 'leg', 0.85), // Unterschenkel
        cap([hk[0], hk[1], z], [hpaw[0] - 0.012, hpaw[1] + 0.02, z], 0.028, 0.027, hb, 'leg', 0.92), // Mittelfuß
        ell([hpaw[0] + 0.01, hpaw[1], z], [0.046, 0.024, 0.033], 0, hb, 'paw'), // Pfote
      ],
      axis: [[hip[0] - 0.01, hip[1] + 0.05, z], [hip[0] + 0.03, hip[1] - 0.09, z], [st[0], st[1], z], [hk[0], hk[1], z], [hpaw[0] - 0.01, hpaw[1] + 0.012, z], [hpaw[0] + 0.035, hpaw[1] - 0.004, z]],
    });
  }
  // Mittelachse: Rutenansatz → Kruppe → Rücken → Widerrist → Hals → Genick → Stirn → Fang → Nase (Bindepose, z = 0)
  const trunkAxis = [[-0.395, 0.07, 0], [-0.3, 0.04, 0], [-0.15, 0.04, 0], [0.0, 0.02, 0], [0.13, 0.0, 0], [0.24, 0.06, 0],
    [0.3, 0.17, 0], [0.355, 0.27, 0], [0.41, 0.35, 0], [0.47, 0.375, 0], [0.56, 0.345, 0], [0.64, 0.33, 0], [0.7, 0.332, 0]];
  const tailAxis = [[-0.4, 0.075, 0], [-0.52, 0.095, 0], [-0.62, 0.145, 0], [-0.68, 0.225, 0]];
  return {
    legs, tailAxis, trunkAxis, tail,
    trunk: [[torso, 0, 0.07], [neck, 0.06, 0.045], [head, 0.035, 0.03]],
    tree: [[torso, 0, 0.07], [neck, 0.06, 0.045], [head, 0.035, 0.03], [tail, 0.03, 0.02], ...legs.map((g) => [g.prims, 0.05, 0.025])],
  };
}

const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function makeField(tree) {
  const prims = tree.flatMap(([g]) => g);
  const field = (p) => {
    let d = Infinity;
    for (const [g, kJoin, kIn] of tree) {
      let gd = Infinity;
      for (const q of g) {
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
// Konturlinien über der Hülle (Verfahren wie rentiersprung.js: Strahl je Achsenstelle unter festem Winkel bis zur Haut)
// ---------------------------------------------------------------------------------------------------------------------
function rayHit(field, o, d, rMax) {
  if (field(o) >= 0) return -1;
  let a = 0, b = 0.005;
  while (field(add3(o, d, b)) < 0) { a = b; b += 0.005; if (b > rMax) return -1; }
  for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (field(add3(o, d, m)) >= 0) b = m; else a = m; }
  return (a + b) / 2;
}
function axisOf(ctrl, per) {
  const pts = spline(ctrl, per).map((p) => [p[0], p[1], p[2] ?? 0]);
  return pts.map((p, i) => {
    const T = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    return { p, T, N: [-T[1], T[0], 0] };
  });
}
function stations(axis, capBack, capFront) {
  const out = axis.map((a) => ({ o: a.p, N: a.N, T: a.T, bend: 0 }));
  const fan = (a, sgn, amax, steps) => Array.from({ length: steps }, (_, s) => ({ o: a.p, N: a.N, T: a.T, bend: (sgn * amax * (s + 1)) / steps }));
  const back = capBack ? fan(axis[0], -1, capBack, 10).reverse() : [];
  const front = capFront ? fan(axis[axis.length - 1], 1, capFront, 10) : [];
  return [...back, ...out, ...front];
}
const dirAt = (st, th) => {
  const c = Math.cos(th), s = Math.sin(th), cb = Math.cos(st.bend), sb = Math.sin(st.bend);
  return norm([c * st.N[0] * cb + st.T[0] * sb, c * st.N[1] * cb + st.T[1] * sb, s * cb + st.T[2] * sb]);
};
function traceLine(sts, field, th, rMax, keep) {
  const segs = [];
  let cur = [], last = null;
  sts.forEach((st, i) => {
    const d = dirAt(st, th), h = rayHit(field, st.o, d, rMax);
    const p = h < 0 ? null : add3(st.o, d, h);
    if (!p || !keep(p, st, i)) { if (cur.length > 1) segs.push(cur); cur = []; last = null; return; }
    if (last) {
      const step = sub(p, last);
      if (len(step) < 0.0015) return;
      if (!st.bend && dot(step, st.T) < 0) return;
    }
    cur.push(p); last = p;
  });
  if (cur.length > 1) segs.push(cur);
  return segs;
}
/** Doppelkontur um eine Kette mit Radius (Rute): zwei Bahnen im Abstand ±r in der Bildebene. */
function twinEdges(chain, clip, feather = () => 1) {
  const edges = [[], []];
  chain.forEach((q, i) => {
    const a = chain[Math.max(0, i - 1)], b = chain[Math.min(chain.length - 1, i + 1)];
    const dir = norm(sub(b, a));
    let n1 = cross(dir, [0, 0, 1]); if (len(n1) < 1e-6) n1 = [1, 0, 0]; n1 = norm(n1);
    [1, -1].forEach((e, k) => {
      if (k === 1 && q[3] < 0.012) return;
      const r = q[3] * (e < 0 ? feather(i / (chain.length - 1)) : 1);
      const p = [q[0] + n1[0] * r * e, q[1] + n1[1] * r * e, q[2] + n1[2] * r * e];
      if (!clip || !clip(p)) edges[k].push(p);
    });
  });
  return edges.filter((e) => e.length > 2);
}

// Stammbahnen über die Publikumsseite (θ = 0 Rücken, π Bauch). Stufe 0 (Silhouette) läuft bis zur Nase, Stufe 1 und 2
// enden, wo der Leib in den Hals übergeht; Stufe 1 ab 280, Stufe 2 ab 400 leuchtenden Drohnen.
const TRUNK = [[0, 0], [0.3, 2], [0.5, 1], [0.72, 2], [1, 0]].map(([s, lvl]) => ({ th: s * Math.PI, lvl }));
const LEVEL_AT = [0, 280, 400];

let SHAPE = null;
/** Alle Konturbahnen in Bindepose (einmal gebaut, im Worker), Teilname kodiert Rolle und Lauf. */
function shape() {
  if (SHAPE) return SHAPE;
  const A = anatomy();
  const trunk = makeField(A.trunk);
  const legFields = A.legs.map((g) => makeField([[g.prims, 0, 0.025]]).field);
  const inLeg = (p, f = -0.004) => legFields.some((lf) => lf(p) < f);
  const lines = [];
  const push = (pts, tag, o = {}) => { if (pts.length > 1) lines.push({ pts, tag, w: 1, lvl: 0, ...o }); };

  // Auge auf der Kopfhaut (Newton-Schritte auf die Oberfläche)
  const toSkin = (p0) => {
    const p = p0.slice();
    for (let it = 0; it < 6; it++) {
      const f = trunk.field(p), h = 1e-4;
      const gr = [(trunk.field([p[0] + h, p[1], p[2]]) - f) / h, (trunk.field([p[0], p[1] + h, p[2]]) - f) / h, (trunk.field([p[0], p[1], p[2] + h]) - f) / h];
      const g2 = dot(gr, gr) || 1;
      for (let q = 0; q < 3; q++) p[q] -= (f * gr[q]) / g2;
    }
    return p;
  };
  const eye = toSkin([0.527, 0.402, 0.06]);
  // Schlappohr: Ansatz am Schädel, hängt flach an der Kopfseite bis unter die Backe (Umriss im Ohrrahmen)
  const EAR = { root: [0.425, 0.452], tip: [0.395, 0.236], w: 0.064 };
  const earOutline = (s) => {
    const pts = [];
    // offen am Ansatz: der Lappen fällt aus dem Schädel heraus (ein geschlossener Ring liest sich als Oval)
    for (let k = 4; k <= 32; k++) {
      const a = (k / 36) * TAU;
      // Tropfenform: oben schmal am Ansatz, unten rund und breit
      const v = 0.5 - 0.5 * Math.cos(a), u = Math.sin(a) * EAR.w * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, v * 1.1) * 0.62));
      const x = lerp(EAR.root[0], EAR.tip[0], v) + u * 0.95, y = lerp(EAR.root[1], EAR.tip[1], v) + u * 0.25;
      const hz = toSkin([x, y, s * 0.09])[2];
      pts.push([x, y, hz + s * (0.016 + 0.02 * v)]);
    }
    return pts;
  };
  const inEar = (p) => {
    if (Math.abs(p[2]) < 0.025 || p[1] > EAR.root[1] + 0.02 || p[1] < EAR.tip[1] - 0.03) return false;
    const v = (EAR.root[1] - p[1]) / (EAR.root[1] - EAR.tip[1]), cx = lerp(EAR.root[0], EAR.tip[0], Math.max(0, Math.min(1, v)));
    return Math.abs(p[0] - cx) < EAR.w * 1.25;
  };
  const nearEye = (p) => Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]) < 0.036;

  // Stamm
  const tSt = stations(axisOf(A.trunkAxis, 12), 1.1, 1.25);
  const width = tSt.map((st) => { const d = dirAt(st, Math.PI / 2), h = rayHit(trunk.field, st.o, d, 0.3); return h < 0 ? 0 : add3(st.o, d, h)[2]; });
  const collarAt = tSt.findIndex((st) => !st.bend && st.o[1] > 0.19);
  const collarBand = (i) => Math.abs(i - collarAt) <= 2;
  for (const { th, lvl } of TRUNK) {
    const rim = lvl === 0;
    const segs = traceLine(tSt, trunk.field, th, 0.3, (p, st, i) => !collarBand(i) && !inLeg(p) && !inEar(p) && !nearEye(p)
      && (rim || (p[0] < 0.27 && width[i] > 0.07)));
    for (const s of segs) push(s, rim ? 'trunk|rim' : 'trunk|in', { lvl });
  }
  // Lefzenlinie (Maulspalte) unter dem Fang
  {
    const lip = traceLine(tSt, trunk.field, 0.74 * Math.PI, 0.3, (p) => p[0] > 0.565 && p[0] < 0.675);
    for (const s of lip) push(s, 'lip');
  }
  // Halsband, schräg (im Nacken weiter hinten als an der Kehle), mit Marke an der Kehle
  let tagAt = null;
  {
    const st = tSt[collarAt], ring = [];
    for (let k = 0; k < 64; k++) {
      const th = (k / 64) * TAU, d = dirAt(st, th), o = add3(st.o, st.T, -0.04 * Math.cos(th)), h = rayHit(trunk.field, o, d, 0.3);
      if (h <= 0) continue;
      const p = add3(o, d, h + 0.008);
      ring.push(p);
      if (k === 32) tagAt = add3(p, [0, -1, 0], 0.03);
    }
    push(ring, 'collar', { closed: true, w: 1.15 });
  }
  // Nase als Ring um den Nasenspiegel, schräg zum Publikum gestellt (im Profil eine Ellipse, kein Strich)
  {
    const c = [0.71, 0.338, 0.012], nn = norm([0.75, 0.15, 0.65]), u = norm(cross([0, 1, 0], nn)), v = cross(nn, u), ring = [];
    for (let k = 0; k < 32; k++) { const a = (k / 32) * TAU; ring.push(add3(add3(c, u, 0.026 * Math.cos(a)), v, 0.022 * Math.sin(a))); }
    push(ring, 'nose', { closed: true, w: 1.3 });
  }
  // Ball (Katalogmotiv „Hund mit Ball“) vor den Vorderpfoten: Umriss zum Publikum, ab 280 Drohnen ein schräger
  // Breitenring (Kugel statt Scheibe), ab 400 ein zweiter quer dazu; er hüpft und dreht sich (BALL, live). Die Ringe
  // stehen zu ≥ 0,8 zum Publikum: bei jedem Schwenk (turn −0,5…−0,1) bleiben sie Ellipsen und kippen nie zu einem
  // Strich durch den Kreis (der läse sich als Verbotsschild)
  {
    const ring = (nrm, r) => { const nn = norm(nrm), u = norm(cross(Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], nn)), v = cross(nn, u);
      return Array.from({ length: 40 }, (_, k) => { const a = (k / 40) * TAU; return add3(add3(BALL.c, u, r * Math.cos(a)), v, r * Math.sin(a)); }); };
    push(ring([0, 0, 1], BALL.r), 'ball', { closed: true, w: 1.5 });
    push(ring([0.15, 0.58, 0.8], BALL.r * 0.97), 'ball|seam', { closed: true, w: 1.5, lvl: 1 });
    push(ring([0.55, -0.23, 0.8], BALL.r * 0.97), 'ball|seam', { closed: true, w: 1.3, lvl: 2 });
  }
  // Ohren: beide Umrisse, das abgewandte gedämpft
  push(earOutline(1), 'ear|R', { w: 1.1 });
  push(earOutline(-1), 'ear|L', { w: 0.7, lvl: 1 }); // bei 200 Drohnen nur das nahe Ohr (sonst Knäuel am Kopf)
  // Stirn: ein kurzer Bogen über dem Auge (freundlicher, wacher Blick), ab 280 Drohnen
  {
    const brow = spline([[0.556, 0.414], [0.54, 0.436], [0.515, 0.44], [0.498, 0.43]], 6).map(([x, y]) => { const q = toSkin([x, y, 0.06]); return [q[0], q[1], q[2] + 0.004]; });
    push(brow, 'brow', { lvl: 1, w: 1.2 });
  }

  // Läufe: Vorder- und Hinterkante (Stufe 0), Mitte (Stufe 1), nur außerhalb des Rumpfs
  A.legs.forEach((g, gi) => {
    const lf = legFields[gi];
    const sts = stations(axisOf(g.axis, 10), 0, 1.2);
    // der nahe Lauf mit Vorder- und Hinterkante, der abgewandte nur mit einer Mittelbahn (gedämpft): sonst verdichten
    // sich vier Läufe zu Gestrüpp, und die Silhouette bleibt die lauteste Linie
    for (const th of g.side === 'R' ? [0, Math.PI] : [Math.PI / 2]) {
      const segs = traceLine(sts, lf, th, 0.2, (p) => trunk.field(p) > -0.002);
      const tag = `${g.fore ? 'fore' : 'hind'}|${g.side}|rim`;
      for (const s of segs) push(s, tag, { w: g.side === 'R' ? 1 : 0.75 });
    }
  });
  // Muskelkonturen (ab 280): Hinterkante des Oberarms bis zum Schulterblatt, Vorderkante der Keule bis in die Flanke;
  // sie setzen die Kanten der Läufe über den Rumpf fort, so stehen Schulter und Keule als Volumen
  {
    const full = makeField(A.tree).field;
    const contour = (ctrl) => spline(ctrl, 8).map(([x, y]) => { const o = [x, y, 0.05], h = rayHit(full, o, [0, 0, 1], 0.3); return h < 0 ? null : [x, y, o[2] + h + 0.004]; }).filter(Boolean);
    push(contour([[0.165, 0.07], [0.16, -0.02], [0.175, -0.1], [0.2, -0.155]]), 'muscle|R|in', { lvl: 1 });
    push(contour([[-0.13, 0.08], [-0.135, 0.01], [-0.15, -0.045]]), 'muscle|R|in', { lvl: 1 });
  }
  // Rute als Doppelkontur, die untere Kante mit Befederung (zur Spitze hin weiter abstehend)
  {
    const ch = spline(A.tailAxis.map((p, i) => [...p, [0.036, 0.03, 0.022, 0.012][i]]), 8);
    for (const e of twinEdges(ch, (p) => trunk.field(p) < 0.004, (u) => 1 + 1.3 * Math.sin(Math.PI * Math.min(1, u * 1.15)))) push(e, 'tail', { w: 1.1 });
  }

  SHAPE = { lines, eye, tagAt, prims: makeField(A.tree).prims };
  return SHAPE;
}

let PRIMS = null;
/** Volumen der ganzen Figur (analytisch, ohne Strahlenwurf) für die Skin-Gewichte im Hauptthread. */
const skinPrims = () => (PRIMS ??= anatomy().tree.flatMap(([g]) => g));

/** Skin-Gewichte eines Punkts in Bindepose: weiches Minimum über die nahen Volumen (wie rentiersprung.js). */
function weights(prims, p) {
  const ds = prims.map((q) => { const far = Math.hypot(p[0] - q.c[0], p[1] - q.c[1], p[2] - q.c[2]) - q.R; return far > 0.1 ? far : q.sd(p); });
  const dmin = Math.min(...ds), acc = new Float64Array(BONES.length);
  prims.forEach((q, qi) => {
    const e = ds[qi] - dmin;
    if (e > 0.05) return;
    const sw = Math.exp(-e / 0.012);
    for (const [bi, bw] of q.bind(p)) acc[bi] += sw * bw;
  });
  const ranked = Array.from(acc, (v, i) => [v, i]).filter(([v]) => v > 1e-4).sort((a, b) => b[0] - a[0]).slice(0, 3);
  const tot = ranked.reduce((s, [v]) => s + v, 0) || 1;
  return { bones: ranked.map(([, i]) => i), w: ranked.map(([v]) => v / tot) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Vorwärts-Kinematik: 3×4-Affinmatrizen (Gelenke beugen in der Bildebene, Rute wedelt um die Hochachse, Kopf neigt sich
// um die Längsachse)
// ---------------------------------------------------------------------------------------------------------------------
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mul3 = (A, C) => [
  A[0] * C[0] + A[1] * C[3] + A[2] * C[6], A[0] * C[1] + A[1] * C[4] + A[2] * C[7], A[0] * C[2] + A[1] * C[5] + A[2] * C[8],
  A[3] * C[0] + A[4] * C[3] + A[5] * C[6], A[3] * C[1] + A[4] * C[4] + A[5] * C[7], A[3] * C[2] + A[4] * C[5] + A[5] * C[8],
  A[6] * C[0] + A[7] * C[3] + A[8] * C[6], A[6] * C[1] + A[7] * C[4] + A[8] * C[7], A[6] * C[2] + A[7] * C[5] + A[8] * C[8],
];
const rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
const ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
/** Drehung R um den Punkt P (z = 0) als [R(9), t(3)]. */
const about = (R, P) => [R, [P[0] - (R[0] * P[0] + R[1] * P[1]), P[1] - (R[3] * P[0] + R[4] * P[1]), -(R[6] * P[0] + R[7] * P[1])]];
const comp = ([R1, t1], [R2, t2]) => [mul3(R1, R2), [
  R1[0] * t2[0] + R1[1] * t2[1] + R1[2] * t2[2] + t1[0],
  R1[3] * t2[0] + R1[4] * t2[1] + R1[5] * t2[2] + t1[1],
  R1[6] * t2[0] + R1[7] * t2[1] + R1[8] * t2[2] + t1[2],
]];

/**
 * Trab (Periode GAIT): diagonale Beinpaare (vorn rechts mit hinten links), je Lauf ein Vorschwung mit gebeugter
 * Fußwurzel bzw. gebeugtem Sprunggelenk, der Rumpf federt zweimal je Takt. live = false: der Hund steht, nur Rute, Kopf
 * und Ohren leben (Stufe 3D).
 */
const GAIT = 2.5, WAG = 1.6, TILT = 10;
function pose(t, live) {
  const g = live ? 1 : 0;
  const ph = (t * TAU) / GAIT;
  const swing = (p) => 0.5 + 0.5 * Math.cos(p);
  const fore = (p) => ({ sh: g * 0.3 * Math.sin(p), el: -g * 0.16 * swing(p - 0.5), wr: -g * 0.62 * swing(p - 0.15) });
  const hind = (p) => ({ hip: g * 0.27 * Math.sin(p), st: -g * 0.26 * swing(p - 0.4), hk: g * 0.42 * swing(p - 0.2) });
  const wag = (t * TAU) / WAG, tilt = (t * TAU) / TILT;
  return {
    flex: g * 0.025 * Math.cos(2 * ph), bob: g * 0.012 * Math.cos(2 * ph - 0.6),
    neck: 0.04 * Math.sin(tilt) + g * 0.03 * Math.cos(2 * ph - 1.1),
    head: { nod: g * 0.04 * Math.cos(2 * ph - 1.6) - 0.05 * Math.sin(tilt) - 0.1 + 0.035 * hopAt(t), tilt: 0.24 * Math.sin(tilt + 0.6), turn: 0.2 + 0.16 * Math.sin(tilt - 0.4) },
    tail: { lift: 0.06 * Math.sin(tilt), wag: 0.27 * Math.sin(wag), wag2: 0.26 * Math.sin(wag - 0.7) },
    ear: g * 0.1 * Math.cos(2 * ph - 1.9) + 0.08 * Math.sin(tilt + 0.6),
    fR: fore(ph), fL: fore(ph + Math.PI), hR: hind(ph + Math.PI), hL: hind(ph),
  };
}
function boneMats(q) {
  const M = new Array(BONES.length);
  const lift = [I3, [0, q.bob, 0]];
  M[B.hind] = comp(lift, about(rz(-q.flex), J.spine));
  M[B.chest] = comp(lift, about(rz(q.flex), J.spine));
  M[B.neck] = comp(M[B.chest], about(rz(q.neck), J.neck));
  M[B.head] = comp(M[B.neck], about(mul3(mul3(rz(q.head.nod), ry(q.head.turn)), rx(q.head.tilt)), J.head));
  M[B.tail1] = comp(M[B.hind], about(mul3(ry(q.tail.wag), rz(q.tail.lift)), J.tail));
  M[B.tail2] = comp(M[B.tail1], about(ry(q.tail.wag2), J.tail2));
  M[B.earR] = comp(M[B.head], about(rz(q.ear), J.earR));
  M[B.earL] = comp(M[B.head], about(rz(q.ear * 0.8), J.earL));
  for (const s of ['R', 'L']) {
    const f = q[`f${s}`], h = q[`h${s}`];
    M[B[`fUp${s}`]] = comp(M[B.chest], about(rz(f.sh), J[`sh${s}`]));
    M[B[`fLo${s}`]] = comp(M[B[`fUp${s}`]], about(rz(f.el), J[`el${s}`]));
    M[B[`fPw${s}`]] = comp(M[B[`fLo${s}`]], about(rz(f.wr), J[`wr${s}`]));
    M[B[`hUp${s}`]] = comp(M[B.hind], about(rz(h.hip), J[`hip${s}`]));
    M[B[`hLo${s}`]] = comp(M[B[`hUp${s}`]], about(rz(h.st), J[`st${s}`]));
    M[B[`hPw${s}`]] = comp(M[B[`hLo${s}`]], about(rz(h.hk), J[`hk${s}`]));
  }
  return M;
}

// Bau- und Anzeigerahmen: der Hund schaut im Katalogbild nach links (x gespiegelt), Maßstab MODEL_SCALE
const toShow = (p) => [-p[0] * MODEL_SCALE, p[1] * MODEL_SCALE, p[2] * MODEL_SCALE];
const toBuild = (p) => [-p[0] / MODEL_SCALE, p[1] / MODEL_SCALE, p[2] / MODEL_SCALE];

/** Leuchtende Bahnen je Drohnenzahl: Stufe 1 ab 280, Stufe 2 ab 400. */
const linesFor = (n) => shape().lines.filter((l) => n >= LEVEL_AT[l.lvl]);

export const hund = body(function* (n, stufe = '3D+') {
  const geometry = yield () => {
    const S = shape();
    const parts = linesFor(n).map((l) => curves(l.tag, [{ pts: l.pts.map(toShow), closed: !!l.closed }], { w: l.w }));
    parts.push(spot('eye', toShow(S.eye), 1, 0.02), spot('tag', toShow(S.tagAt), n >= 400 ? 3 : 1, 0.014));
    return assemble(parts, n);
  };
  // Ab hier im Hauptthread: aus Punkten und Teilnamen werden Skin-Gewichte, Farben und Licht (kein Strahlenwurf)
  const prims = skinPrims();
  const live = stufe === '3D+';
  const drones = geometry.pts.map((q, j) => {
    const p = toBuild(q), tag = geometry.tags[j], [kind, side, role] = tag.split('|');
    let sk;
    if (kind === 'ear') sk = { bones: [B[`ear${side}`]], w: [1] };
    else if (kind === 'eye' || kind === 'nose' || kind === 'lip' || kind === 'brow') sk = { bones: [B.head], w: [1] };
    else if (kind === 'ball') sk = { bones: [], w: [] };
    else sk = weights(prims, p);
    // Farbe
    const jit = (hash(j * 3.1 + 0.7) - 0.5) * 0.08;
    let col;
    if (kind === 'eye') col = EYE_COL;
    else if (kind === 'collar') col = CRIMSON;
    else if (kind === 'tag') col = TAG_COL;
    else if (kind === 'nose') col = NOSE_COL;
    else if (kind === 'ball') col = side === 'seam' ? BALL_SEAM : BALL_COL;
    else if (kind === 'ear') col = mix(EAR_COL, FUR_DEEP, 0.3 + jit);
    else if (kind === 'fore' || kind === 'hind') {
      const paw = p[1] < -0.45;
      col = paw ? PAW_COL : mix(FUR_DEEP, FUR_LIGHT, 0.35 + 0.55 * sstep((-0.05 - p[1]) / 0.3) + jit);
      if (side === 'L') col = mix(col, FUR_DEEP, 0.3);
    } else if (kind === 'tail') col = mix(FUR_DEEP, FUR_LIGHT, 0.25 + 0.6 * sstep((-0.45 - p[0]) / 0.25));
    else {
      // Rücken und Kopf oben tiefer golden, Brust, Kehle, Bauch und Fang hell
      const top = p[0] > 0.2 ? 0.5 - (p[1] - (0.1 + 0.6 * (p[0] - 0.2))) / 0.18 : 0.5 - (p[1] + 0.02) / 0.22;
      col = mix(FUR_DEEP, FUR_LIGHT, top + (p[0] > 0.52 ? 0.25 : 0) + jit);
    }
    // Licht: Silhouette klar, Binnenbahnen ruhig (unter 0,6, sonst hebt lift() sie an), abgewandte Läufe noch ruhiger
    let light = 1;
    if (kind === 'eye') light = 1.32;
    else if (role === 'in') light = side === 'L' ? 0.34 : 0.48;
    else if (kind === 'fore' || kind === 'hind') light = side === 'L' ? 0.42 : 1;
    else if (kind === 'trunk' && side === 'in') light = 0.48;
    else if (kind === 'ball') light = side === 'seam' ? 0.62 : 1;
    else if (kind === 'brow') light = 0.7;
    else if (kind === 'lip') light = 0.5;
    else if (kind === 'ear') light = side === 'L' ? 0.45 : 1;
    else if (kind === 'nose') light = 0.86;
    else if (kind === 'collar') light = 0.9;
    return { p, ...sk, col: clampRGB(col), light };
  });
  const pts = geometry.pts.map((q, j) => [q[0], q[1], q[2], ...drones[j].col]);

  let memoT = NaN, M = null;
  return { pts, live: (b, j, t, o) => {
    if (t !== memoT) { memoT = t; M = boneMats(pose(t, live)); }
    const d = drones[j], x = d.p[0], y = d.p[1], z = d.p[2];
    let X = 0, Y = 0, Z = 0;
    if (!d.bones.length) { // Ball: dreht sich um die Bildnormale (rollt nach vorn) und hüpft
      const a = (t * TAU) / 5.5, c = Math.cos(a), s = Math.sin(a), dx = x - BALL.c[0], dy = y - BALL.c[1];
      X = BALL.c[0] + dx * c - dy * s; Y = BALL.c[1] + dx * s + dy * c + HOP * hopAt(t); Z = z;
    }
    for (let i = 0; i < d.bones.length; i++) {
      const [R, tr] = M[d.bones[i]], w = d.w[i];
      X += w * (R[0] * x + R[1] * y + R[2] * z + tr[0]);
      Y += w * (R[3] * x + R[4] * y + R[5] * z + tr[1]);
      Z += w * (R[6] * x + R[7] * y + R[8] * z + tr[2]);
    }
    o[0] = -X * MODEL_SCALE; o[1] = Y * MODEL_SCALE; o[2] = Z * MODEL_SCALE;
    o[3] = d.light;
    turn(o, t, -0.3, 0.2, 13, 0, 0);
  } };
});
