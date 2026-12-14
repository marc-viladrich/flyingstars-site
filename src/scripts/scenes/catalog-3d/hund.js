// 3D-Hund (Katalogmotiv „hund“, Formklasse Tier, docs/katalog-3d.md), Runde 8 (14.12.2026, Marc: „Der 3D-Hund hat nur
// so Strichmännchen-Beine hinten (seine beiden rechten Beine). Ich glaube, es wäre deutlich nicer, wenn der Hund so eine
// lebensechte, schön geriggte Frisbee- oder Ball-Fangbewegung machen würde, so im Sprung. So ähnlich wie der Puma von
// der PUMA-Show so einen Sprung macht“; Ballfarbe rot wie beim 2D-Hund).
// Golden Retriever im Profil, Kopf links wie die 2D-Formation, gebaut nach dem Rentier-Paradigma (scenes/gross/rentiersprung.js):
//   1. Anatomie als glatte Vereinigung (smooth union) von Volumen: tiefer Brustkorb mit Vorbrust und Widerrist, hochgezogene
//      Taille (Lende), Kruppe; kräftiger Hals; Kopf aus breitem Schädel, deutlichem Stop, Fang, Unterkiefer (eigenes
//      Gelenk zum Öffnen/Schließen beim Fang) und Nasenkuppe; alle vier Läufe als volle Volumen (Oberarm/Unterarm/
//      Handgelenk/Pfote bzw. Keule/Unterschenkel/Sprunggelenk/Pfote); gefederte Rute in zwei Gliedern.
//   2. Konturlinien über dieser Hülle: Längsbahnen über Rumpf, Hals und Kopf; ALLE vier Läufe mit Vorder- und Hinterkante
//      (keine Strichbeine mehr — die abgewandten Läufe stehen ruhiger im Licht und etwas dunkler im Goldton, damit sie sich
//      tiefenräumlich sauber von den nahen trennen); offenes Schlappohr, Stirnbogen, Lefze, Halsband mit Marke, Nasenring,
//      ein einzelner heller Augenpunkt. Der rote Ball ([235, 40, 45] wie in public/media/katalog/show-hund.json) hat einen
//      Umrissring und ab 280/400 Drohnen ein bzw. zwei schräge Breitenringe. Über 480 Drohnen warten die übrigen dunkel.
//   3. Bewegung über ein hierarchisches Skelett mit Linear Blend Skinning und periodischem kubischen B-Spline (C²-glatt,
//      ohne Finten, Beschleunigung in Drohnengrenzen): Sammeln (Hinterläufe tief gebeugt, Blick zum aufsteigenden Ball),
//      Absprung (Hinterläufe voll gestreckt, Rumpf steil aufgerichtet), Flug im PUMA-Bogen mit lang gestrecktem Körper und
//      weit vorgestreckten Vorderläufen, Fang (Unterkiefer öffnet sich dem anfliegenden roten Ball entgegen und schließt um
//      ihn), Landung auf den Vorderläufen, Hinterläufe setzen nach, Loslassen des Balls in einen plausiblen Abprallbogen
//      vor den Pfoten und ruhiges Zurückkehren in die Ausgangspose. Rute (zwei Glieder) und Schlappohren schwingen mit
//      echtem zeitlichem Nachlauf nach.
import { TAU, mix, smooth, hash } from '../../show-motion.js';
import { curves, spot, assemble, turn } from './kit.js';
import { body } from './body.js';

const MODEL_SCALE = 1.5; // Bauraum ~1,3 lang → Katalogmaß (~2 Einheiten wie die 2D-Formation)

// Fellpalette Golden Retriever (warm, ohne nearWhite()-Konflikt: Spanne > 45)
const FUR_LIGHT = [246, 194, 128]; // Brust, Bauch, Kehle, Läufe innen
const FUR_DEEP = [228, 140, 66]; // Rücken, Kruppe, Kopf oben, Ohren
const EAR_COL = [226, 132, 58];
const PAW_COL = [236, 168, 98];
const BALL_COL = [235, 40, 45]; // Rot wie beim 2D-Hund (public/media/katalog/show-hund.json)
const BALL_SEAM = [248, 118, 108]; // schräge rote Breitenringe für klare Kugelwirkung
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
const ease5 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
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
// Roter Ball in Bindepose (vor den Vorderpfoten, Boden = Pfotensohle −0,506); im 3D+-Sprung fliegt er im Bogen ins Maul
const BALL = { c: [0.80, -0.432, 0.032], r: 0.068 };
// Fangpunkt im Kopfraum (zwischen Oberfang und leicht geöffnetem Unterkiefer, damit der rote Ball klar zwischen den Kiefern sitzt)
const MOUTH_LOCAL = [0.725, 0.286, 0.015];
const J = {
  spine: [0.0, 0.04],
  tail: [-0.405, 0.075], tail2: [-0.56, 0.15],
  neck: [0.26, 0.1], head: [0.41, 0.36], jaw: [0.532, 0.302],
  earR: [0.42, 0.442], earL: [0.42, 0.442],
  shR: [0.25, -0.03], elR: [0.245, -0.2], wrR: [0.255, -0.415],
  shL: [0.215, -0.03], elL: [0.205, -0.2], wrL: [0.215, -0.415],
  hipR: [-0.285, -0.025], stR: [-0.225, -0.19], hkR: [-0.355, -0.335],
  hipL: [-0.31, -0.025], stL: [-0.255, -0.19], hkL: [-0.385, -0.335],
};
const BONES = ['hind', 'chest', 'neck', 'head', 'jaw', 'tail1', 'tail2', 'earR', 'earL',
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
/** Unterkiefer: ab dem Mundwinkel (x > 0,52) direkt ans Kiefergelenk gebunden, damit der Oberfang den Ausschlag nicht dämpft. */
const bJaw = (p) => {
  const a = sstep((p[0] - 0.515) / 0.055);
  return [[B.head, 1 - a], [B.jaw, a]];
};
const bTail = (p) => {
  const a = sstep((J.tail[0] + 0.005 - p[0]) / 0.06), b = sstep((J.tail2[0] + 0.03 - p[0]) / 0.08);
  return [[B.hind, 1 - a], [B.tail1, a * (1 - b)], [B.tail2, a * b]];
};
/** Lauf: Rumpf → Oberteil → Unterteil → Pfote, weich über Schulter/Hüfte, Ellbogen/Knie und Handgelenk/Sprunggelenk. */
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
    ell([0.617, 0.278, 0], [0.078, 0.037, 0.049], -0.12, bJaw, 'jaw'), // Unterkiefer und Lefzen (beweglich beim Fang)
    ell([0.696, 0.332, 0], [0.028, 0.028, 0.033], 0, bHead, 'nose'), // Nasenkuppe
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
        ell([sh[0] + 0.01, sh[1] - 0.05, z], [0.07, 0.115, 0.048], -0.1, fb, 'leg'), // Oberarm
        cap([el[0], el[1], z], [wr[0], wr[1], z], 0.047, 0.034, fb, 'leg', 0.9), // Unterarm
        cap([wr[0], wr[1], z], [paw[0] - 0.01, paw[1] + 0.02, z], 0.03, 0.028, fb, 'leg', 0.92), // Vordermittelfuß
        ell([paw[0] + 0.012, paw[1], z], [0.048, 0.024, 0.034], 0, fb, 'paw'), // Pfote
      ],
      axis: [[sh[0], sh[1] + 0.07, z], [sh[0] + 0.01, sh[1] - 0.07, z], [el[0], el[1], z], [wr[0], wr[1], z], [paw[0], paw[1] + 0.01, z], [paw[0] + 0.04, paw[1] - 0.004, z]],
    });
    const hip = J[`hip${side}`], st = J[`st${side}`], hk = J[`hk${side}`];
    const hb = bLeg(B.hind, B[`hUp${side}`], B[`hLo${side}`], B[`hPw${side}`], 0.02, -0.15, st[1], hk[1]);
    const hpaw = [hk[0] + 0.03, -0.482];
    legs.push({
      side, fore: false,
      prims: [
        ell([hip[0] + 0.03, hip[1] - 0.06, z * 1.04], [0.105, 0.15, 0.055], 0.3, hb, 'leg'), // Keule
        cap([st[0], st[1], z], [hk[0], hk[1], z], 0.056, 0.033, hb, 'leg', 0.85), // Unterschenkel
        cap([hk[0], hk[1], z], [hpaw[0] - 0.012, hpaw[1] + 0.02, z], 0.028, 0.027, hb, 'leg', 0.92), // Mittelfuß
        ell([hpaw[0] + 0.01, hpaw[1], z], [0.046, 0.024, 0.033], 0, hb, 'paw'), // Pfote
      ],
      axis: [[hip[0] - 0.01, hip[1] + 0.06, z], [hip[0] + 0.03, hip[1] - 0.07, z], [st[0], st[1], z], [hk[0], hk[1], z], [hpaw[0] - 0.01, hpaw[1] + 0.012, z], [hpaw[0] + 0.035, hpaw[1] - 0.004, z]],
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
  let a = 0, b = 0.009;
  while (field(add3(o, d, b)) < 0) { a = b; b += 0.009; if (b > rMax) return -1; }
  for (let i = 0; i < 11; i++) { const m = (a + b) / 2; if (field(add3(o, d, m)) >= 0) b = m; else a = m; }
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
  const back = capBack ? fan(axis[0], -1, capBack, 8).reverse() : [];
  const front = capFront ? fan(axis[axis.length - 1], 1, capFront, 8) : [];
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

// Stammbahnen über die Publikumsseite (θ = 0 Rücken, π Bauch). Stufe 0 (Silhouette) läuft bis zur Nase bzw. Kinnspitze,
// Stufe 1 ab 280, Stufe 2 ab 400 leuchtenden Drohnen.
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
    for (let it = 0; it < 5; it++) {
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
    for (let k = 4; k <= 32; k++) {
      const a = (k / 36) * TAU;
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

  // Stamm: die Bauch-/Kieferbahn (θ = π) endet an der Kinnspitze, statt die Maulspalte zur Nase zu schließen, damit sich
  // der Unterkiefer beim Fang sauber vom Oberfang lösen kann
  const tSt = stations(axisOf(A.trunkAxis, 8), 1.1, 1.25);
  const width = tSt.map((st) => { const d = dirAt(st, Math.PI / 2), h = rayHit(trunk.field, st.o, d, 0.3); return h < 0 ? 0 : add3(st.o, d, h)[2]; });
  const collarAt = tSt.findIndex((st) => !st.bend && st.o[1] > 0.19);
  const collarBand = (i) => Math.abs(i - collarAt) <= 1;
  for (const { th, lvl } of TRUNK) {
    const rim = lvl === 0, bottom = th > 0.8 * Math.PI;
    const segs = traceLine(tSt, trunk.field, th, 0.3, (p, st, i) => !collarBand(i) && !inLeg(p) && !inEar(p) && !nearEye(p)
      && !(bottom && p[0] > 0.672 && p[1] > 0.285)
      && (rim || (p[0] < 0.27 && width[i] > 0.07)));
    for (const s of segs) push(s, rim ? 'trunk|rim' : 'trunk|in', { lvl });
  }
  // Die Haut ist in der Bindepose geschlossen. Die Kontaktflächen der Kiefer
  // liegen innen und lassen sich deshalb nicht über die äußere Hülle abtasten.
  // Zwei Bögen vom gemeinsamen Mundwinkel zeichnen Lefze und Unterkiefer.
  push(spline([[0.485,0.325,0.067],[0.538,0.316,0.073],[0.599,0.292,0.056],
    [0.655,0.289,0.045],[0.69,0.299,0.031],[0.70,0.319,0.024]], 6), 'lip', { w: 1.36 });
  push(spline([[0.536,0.299,0.05],[0.582,0.286,0.05],[0.655,0.278,0.042],
    [0.684,0.268,0.026],[0.677,0.247,0.014]], 6), 'mandible', { w: 1.18 });
  // Ein schmaler rosiger Bogen liegt entlang des Unterkiefers.
  push(spline([[0.548,0.302,0.014],[0.592,0.301,0.019],[0.632,0.306,0.017],
    [0.66,0.3,0.015],[0.673,0.285,0.014]], 6), 'tongue', { w: 1.14 });
  push([[0.62,0.295,0.037],[0.633,0.263,0.034],[0.644,0.292,0.033]], 'canine', { lvl: 1, w: 1.3 });
  // Halsband, schräg (im Nacken weiter hinten als an der Kehle), mit Marke an der Kehle
  let tagAt = null;
  {
    const st = tSt[collarAt], ring = [];
    for (let k = 0; k < 56; k++) {
      const th = (k / 56) * TAU, d = dirAt(st, th), o = add3(st.o, st.T, -0.04 * Math.cos(th)), h = rayHit(trunk.field, o, d, 0.3);
      if (h <= 0) continue;
      const p = add3(o, d, h + 0.008);
      ring.push(p);
      if (k === 28) tagAt = add3(p, [0, -1, 0], 0.03);
    }
    push(ring, 'collar', { closed: true, w: 1.15 });
  }
  // Nase als Ring um den Nasenspiegel, schräg zum Publikum gestellt
  {
    const c = [0.71, 0.34, 0.012], nn = norm([0.75, 0.15, 0.65]), u = norm(cross([0, 1, 0], nn)), v = cross(nn, u), ring = [];
    for (let k = 0; k < 28; k++) { const a = (k / 28) * TAU; ring.push(add3(add3(c, u, 0.025 * Math.cos(a)), v, 0.021 * Math.sin(a))); }
    push(ring, 'nose', { closed: true, w: 1.2 });
  }
  // Roter Ball (wie 2D-Hund): Umriss zum Publikum, ab 280 Drohnen ein schräger Breitenring, ab 400 ein zweiter quer dazu;
  // beide Breitenringe schneiden die Kugel sichtbar schräg und klappen beim Schwenk (−0,42…−0,10) nie zu einem Strich zusammen
  {
    const ring = (nrm, r) => { const nn = norm(nrm), u = norm(cross(Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], nn)), v = cross(nn, u);
      return Array.from({ length: 36 }, (_, k) => { const a = (k / 36) * TAU; return add3(add3(BALL.c, u, r * Math.cos(a)), v, r * Math.sin(a)); }); };
    push(ring([0, 0, 1], BALL.r), 'ball', { closed: true, w: 1.55 });
    push(ring([0.34, 0.56, 0.75], BALL.r * 0.97), 'ball|seam', { closed: true, w: 1.35, lvl: 1 });
    push(ring([0.58, -0.34, 0.74], BALL.r * 0.97), 'ball|seam', { closed: true, w: 1.2, lvl: 2 });
  }
  // Ohren: beide Umrisse, das abgewandte gedämpft (erst ab 280, sonst Knäuel am Kopf bei 200 Drohnen)
  push(earOutline(1), 'ear|R', { w: 1.08 });
  push(earOutline(-1), 'ear|L', { w: 0.7, lvl: 1 });
  // Stirnbogen über dem Auge (wacher Blick), ab 280 Drohnen
  {
    const brow = spline([[0.556, 0.414], [0.54, 0.436], [0.515, 0.44], [0.498, 0.43]], 5).map(([x, y]) => { const q = toSkin([x, y, 0.06]); return [q[0], q[1], q[2] + 0.004]; });
    push(brow, 'brow', { lvl: 1, w: 1.2 });
  }

  // Runde 8 (Marc: „Der 3D-Hund hat nur so Strichmännchen-Beine hinten“): ALLE vier Läufe tragen Vorder- und Hinterkante
  // (echtes Volumen mit Schulter/Ellbogen/Handgelenk bzw. Hüfte/Knie/Sprunggelenk). Die abgewandten Läufe (side = L) sind
  // etwas leichter gewichtet und ruhiger im Licht, damit sie tiefenräumlich sauber hinter den nahen stehen.
  A.legs.forEach((g, gi) => {
    const lf = legFields[gi];
    const sts = stations(axisOf(g.axis, 7), 0, 1.2);
    for (const th of [0, Math.PI]) {
      const segs = traceLine(sts, lf, th, 0.2, (p) => trunk.field(p) > -0.002);
      const tag = `${g.fore ? 'fore' : 'hind'}|${g.side}|rim`;
      for (const s of segs) push(s, tag, { w: g.side === 'R' ? 1.0 : 0.78 });
    }
  });
  // Muskelkonturen (ab 280): Schulterblatt und Keule als Volumen-Fortsetzung über den Rumpf
  {
    const full = makeField(A.tree).field;
    const contour = (ctrl) => spline(ctrl, 6).map(([x, y]) => { const o = [x, y, 0.05], h = rayHit(full, o, [0, 0, 1], 0.3); return h < 0 ? null : [x, y, o[2] + h + 0.004]; }).filter(Boolean);
    push(contour([[0.165, 0.07], [0.16, -0.02], [0.175, -0.1], [0.2, -0.155]]), 'muscle|R|in', { lvl: 1 });
    push(contour([[-0.13, 0.08], [-0.135, 0.01], [-0.15, -0.045]]), 'muscle|R|in', { lvl: 1 });
  }
  // Rute als Doppelkontur, die untere Kante mit Befederung
  {
    const ch = spline(A.tailAxis.map((p, i) => [...p, [0.036, 0.03, 0.022, 0.012][i]]), 6);
    for (const e of twinEdges(ch, (p) => trunk.field(p) < 0.004, (u) => 1 + 1.3 * Math.sin(Math.PI * Math.min(1, u * 1.15)))) push(e, 'tail', { w: 1.08 });
  }

  SHAPE = { lines, eye, tagAt, prims: makeField(A.tree).prims };
  return SHAPE;
}

let PRIMS = null;
/** Volumen der ganzen Figur (analytisch, ohne Strahlenwurf) für die Skin-Gewichte im Hauptthread. */
const skinPrims = () => (PRIMS ??= anatomy().tree.flatMap(([g]) => g));

/** Skin-Gewichte eines Punkts in Bindepose: weiches Minimum über die nahen Volumen (wie rentiersprung.js). */
function weights(prims, p) {
  const ds = prims.map((q) => {
    const x = p[0] - q.c[0], y = p[1] - q.c[1], z = p[2] - q.c[2];
    const far = Math.sqrt(x*x + y*y + z*z) - q.R;
    return far > 0.1 ? far : q.sd(p);
  });
  const dmin = Math.min(...ds), acc = new Float64Array(BONES.length);
  prims.forEach((q, qi) => {
    const e = ds[qi] - dmin;
    if (e > 0.05) return;
    const sw = Math.exp(-e / 0.012);
    for (const [bi, bw] of q.bind(p)) acc[bi] += sw * bw;
  });
  const ranked = [];
  for (let i = 0; i < acc.length; i++) if (acc[i] > 1e-4) ranked.push([acc[i], i]);
  ranked.sort((a, b) => b[0] - a[0]);
  if (ranked.length > 3) ranked.length = 3;
  const tot = ranked.reduce((s, [v]) => s + v, 0) || 1;
  return { bones: ranked.map(([, i]) => i), w: ranked.map(([v]) => v / tot) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Vorwärts-Kinematik: 3×4-Affinmatrizen (Gelenke beugen in der Bildebene, Rute wedelt um y und schwingt in z)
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
const applyMat = ([R, tr], p) => [
  R[0] * p[0] + R[1] * p[1] + R[2] * p[2] + tr[0],
  R[3] * p[0] + R[4] * p[1] + R[5] * p[2] + tr[1],
  R[6] * p[0] + R[7] * p[1] + R[8] * p[2] + tr[2],
];

// ---------------------------------------------------------------------------------------------------------------------
// Fangsprung-Choreografie (Runde 8, PUMA-Vorbild): gleichmäßiger periodischer kubischer B-Spline über 10 Schlüsselposen
// (C²-stetig ohne Knicke oder Überschwingen, Periode CYCLE = 7,0 s für ruhige Drohnen-Physik).
const CYCLE = 7.0;
const frac = (x) => ((x % 1) + 1) % 1;

/** Periodischer kubischer B-Spline über ein Array von Zahlenarrays (C²-stetig, konvexe Hülle → kein Überschwingen). */
function bspline(keys, u) {
  const M = keys.length, s = frac(u) * M, i = Math.floor(s), f = s - i;
  const f2 = f * f, f3 = f2 * f, mf = 1 - f;
  const w0 = (mf * mf * mf) / 6;
  const w1 = (3 * f3 - 6 * f2 + 4) / 6;
  const w2 = (-3 * f3 + 3 * f2 + 3 * f + 1) / 6;
  const w3 = f3 / 6;
  const p0 = keys[(i - 1 + M) % M], p1 = keys[i % M], p2 = keys[(i + 1) % M], p3 = keys[(i + 2) % M];
  const out = new Array(p0.length);
  for (let d = 0; d < p0.length; d++) out[d] = w0 * p0[d] + w1 * p1[d] + w2 * p2[d] + w3 * p3[d];
  return out;
}

// Kanäle je Schlüsselpose (10 Posen gleichmäßig über u = 0…1):
//   0:bx, 1:by, 2:pitch, 3:flex, 4:neck, 5:headNod, 6:jaw,
//   7:fShR, 8:fElR, 9:fWrR,  10:fShL, 11:fElL, 12:fWrL,
//  13:hHpR,14:hStR,15:hHkR,  16:hHpL, 17:hStL, 18:hHkL,
//  19:tailLift, 20:tailLift2
// Winkelkonvention (rz in Bildebene, Blick +x):
//   Beine (+ = vor, − = zurück), Rumpf/Kopf (+ = Nase hoch), Unterkiefer (− = Maul auf), Rute (− = steil hoch wie PUMA)
const LEAP_KEYS = [
  // 0 (u=0.0): Ausgangspose, aufmerksam, Ball prallt vorn auf dem Boden ab
  [-0.02, 0.00, 0.00, 0.00, 0.00, -0.14, 0.00,
    0.06, -0.04, 0.00, -0.06, -0.05, 0.00,
    0.04, -0.06, 0.04, -0.06, 0.00, 0.02,
    -0.06, -0.06],
  // 1 (u=0.1): Sammeln (Hinterläufe tief gebeugt, Rumpf senkt sich, Blick hebt sich zum aufsteigenden Ball, Rute tief)
  [-0.085, -0.09, -0.10, -0.11, -0.06, 0.18, -0.05,
    0.26, -0.54, 0.32, 0.12, -0.44, 0.26,
    0.60, -0.84, 0.64, 0.44, -0.66, 0.50,
    0.28, 0.34],
  // 2 (u=0.2): Übergang in den Absprung (Vorderkörper steigt an, Vorderläufe ziehen kurz unter die Brust wie beim PUMA)
  [-0.05, -0.01, 0.24, -0.02, 0.04, 0.28, -0.20,
    0.60, -0.78, -0.30, 0.38, -0.68, -0.26,
    0.04, -0.10, 0.00, 0.14, -0.20, 0.12,
    0.02, 0.14],
  // 3 (u=0.3): Kraftvoller Absprung (Hinterläufe strecken voll nach hinten-unten, sauber geschert, Rute peitscht hoch)
  [0.03, 0.14, 0.42, 0.06, -0.10, 0.16, -0.46,
    1.00, -0.34, -0.18, 0.76, -0.50, -0.26,
    -0.78, 0.54, -0.68, -0.50, 0.34, -0.44,
    -0.38, -0.22],
  // 4 (u=0.4): Flug — gestreckter PUMA-Bogen (Vorderläufe weit nach vorn, Hinterläufe geschert lang zurück, Maul offen)
  [0.10, 0.225, 0.24, 0.10, -0.20, 0.06, -0.52,
    1.24, -0.05, -0.08, 0.96, -0.14, -0.14,
    -0.86, 0.58, -0.74, -0.54, 0.38, -0.48,
    -0.60, -0.30],
  // 5 (u=0.5): FANG im Scheitelpunkt! (Unterkiefer schließt um den roten Ball, Körper gleitet gestreckt weiter)
  [0.13, 0.205, 0.02, 0.04, -0.12, 0.00, -0.14,
    1.04, -0.08, -0.08, 0.78, -0.16, -0.12,
    -0.64, 0.44, -0.54, -0.36, 0.22, -0.30,
    -0.52, -0.26],
  // 6 (u=0.6): Landung auf den Vorderläufen (Vorderpfoten greifen zuerst zum Boden, Hinterläufe noch in der Luft)
  [0.11, 0.075, -0.24, -0.04, 0.05, 0.14, -0.14,
    0.36, -0.06, 0.16, 0.20, -0.08, 0.14,
    -0.34, 0.06, -0.20, -0.12, -0.08, -0.02,
    -0.32, -0.20],
  // 7 (u=0.7): Hinterläufe setzen nach (Vorderläufe federn ab, Hinterpfoten schwingen unter den Bauch und setzen auf)
  [0.06, -0.025, -0.08, -0.06, 0.08, 0.04, -0.14,
    0.04, -0.26, 0.24, -0.08, -0.20, 0.20,
    0.26, -0.38, 0.28, 0.34, -0.44, 0.34,
    -0.20, -0.14],
  // 8 (u=0.8): Alle vier Pfoten am Boden, Hund öffnet das Maul und lässt den roten Ball nach vorn fallen
  [0.02, -0.015, -0.02, -0.02, 0.02, -0.14, -0.36,
    -0.04, -0.12, 0.10, 0.06, -0.10, 0.08,
    0.06, -0.14, 0.12, 0.14, -0.22, 0.18,
    -0.14, -0.10],
  // 9 (u=0.9): Kurzes Zurückkehren in die Ausgangspose, Blick folgt dem fallenden Ball zum Boden
  [0.00, 0.00, 0.00, 0.00, 0.00, -0.20, -0.06,
    0.02, -0.04, 0.02, -0.04, -0.05, 0.02,
    0.00, -0.04, 0.02, -0.04, -0.02, 0.02,
    -0.08, -0.08],
];

// Ball-Schlüsselpunkte im Baurahmen [x, y, z] für denselben 10-Posen-Zyklus (u = 0…1).
// Zwischen u = 0,48 und 0,74 klemmt der Ball nahtlos am animierten Fangpunkt (MOUTH_LOCAL); die Punkte 5–7 liegen bereits
// dicht am animierten Maul, damit der Übergang beim Fang und Loslassen ohne Beschleunigungsspitze gelingt.
const BALL_KEYS = [
  [0.82, -0.43, 0.032], // 0 (u=0.0): weicher Bodenkontakt vor den Pfoten
  [0.86, -0.14, 0.030], // 1 (u=0.1): prallt hoch
  [0.88, 0.20, 0.025],  // 2 (u=0.2): steigt hoch vor dem Hund
  [0.87, 0.45, 0.020],  // 3 (u=0.3): nähert sich dem Scheitelpunkt
  [0.84, 0.55, 0.017],  // 4 (u=0.4): Scheitelpunkt, krümmt sich ins geöffnete Maul
  [0.82, 0.50, 0.015],  // 5 (u=0.5): Fangpunkt (hier übernimmt mouthPos zu 100 %)
  [0.81, 0.28, 0.015],  // 6 (u=0.6): im Maul bei der Vorderlauf-Landung
  [0.77, 0.21, 0.015],  // 7 (u=0.7): im Maul beim Nachsetzen
  [0.75, 0.14, 0.020],  // 8 (u=0.8): löst sich nach vorn aus dem Maul
  [0.79, -0.18, 0.028], // 9 (u=0.9): fällt im Parabelbogen zum Abprallpunkt
];

/** Gewicht 0…1, wie stark der Ball im Maul gehalten wird (C²-weicher Übergang beim Fang und Loslassen). */
function holdWeight(u) {
  const f = frac(u);
  if (f <= 0.40 || f >= 0.86) return 0;
  if (f < 0.51) return ease5((f - 0.40) / 0.11);
  if (f <= 0.72) return 1;
  return 1 - ease5((f - 0.72) / 0.14);
}

/**
 * Pose zum Zeitpunkt t.
 * live = true (3D+, im Konfigurator ab 200 Drohnen): voller PUMA-Fangsprung mit Nachlauf an Rute und Ohren.
 * live = false (3D-Standreferenz): ruhiger Stand auf allen vier Beinen, Rute wedelt, Kopf folgt leicht.
 */
function pose(t, live) {
  const u = frac(t / CYCLE);
  const wag = (t * TAU) / (CYCLE / 3); // 3 ruhige Wedelperioden je Sprungzyklus (streng periodisch)
  if (!live) {
    const idle = (t * TAU) / CYCLE;
    return {
      bx: 0, by: 0, pitch: 0, flex: 0,
      neck: 0.03 * Math.sin(idle),
      head: { nod: -0.08 + 0.04 * Math.sin(idle * 2), tilt: 0.16 * Math.sin(idle + 0.6), turn: 0.14 + 0.12 * Math.sin(idle - 0.4) },
      jaw: 0,
      tail: { lift: 0.05 * Math.sin(idle), lift2: 0.04 * Math.sin(idle - 0.6), wag: 0.22 * Math.sin(wag), wag2: 0.22 * Math.sin(wag - 0.7) },
      earR: 0.06 * Math.sin(idle + 0.5), earL: 0.05 * Math.sin(idle + 0.5),
      fR: { sh: 0.04, el: -0.04, wr: 0 }, fL: { sh: -0.04, el: -0.04, wr: 0 },
      hR: { hip: 0.03, st: -0.05, hk: 0.03 }, hL: { hip: -0.04, st: 0.0, hk: 0.02 },
    };
  }
  const v = bspline(LEAP_KEYS, u);
  // Nachlauf (Follow-through): verzögerte Abtastung derselben periodischen Kurve für Rute und Ohren
  const prev = bspline(LEAP_KEYS, u - 0.05);
  const lag1 = bspline(LEAP_KEYS, u - 0.065);
  const lag2 = bspline(LEAP_KEYS, u - 0.125);
  const vy = (v[1] - prev[1]) / (0.05 * CYCLE);
  const vp = (v[2] - prev[2]) / (0.05 * CYCLE);
  // Schlappohren: wehen beim Aufstieg/Absprung nach hinten, schwingen beim Sinkflug/Landen nach vorn (weich begrenzt)
  const earDrag = 0.44 * Math.tanh((-1.3 * vy - 0.52 * vp) / 0.44);
  const earDragL = 0.38 * Math.tanh((-1.15 * vy - 0.45 * vp) / 0.38);
  // Rute: Gegengewicht nach PUMA-Vorbild + verzögerte Welle in Glied 2; fröhliches Wedeln beim Stehen/Landen
  const airborne = Math.max(0, Math.min(1, v[1] / 0.19));
  const wagAmp = 0.2 * (1 - 0.65 * airborne);
  return {
    bx: v[0], by: v[1], pitch: v[2], flex: v[3],
    neck: v[4],
    head: { nod: v[5], tilt: 0.09 * Math.sin(u * TAU + 0.4) * (1 - 0.6 * airborne), turn: 0.12 + 0.08 * Math.sin(u * TAU - 0.5) },
    jaw: v[6],
    tail: {
      lift: 0.55 * v[19] + 0.45 * lag1[19],
      lift2: 0.45 * v[20] + 0.55 * lag2[20] - 0.16 * vy,
      wag: wagAmp * Math.sin(wag),
      wag2: wagAmp * 1.05 * Math.sin(wag - 0.75),
    },
    earR: earDrag,
    earL: earDragL,
    fR: { sh: v[7], el: v[8], wr: v[9] },
    fL: { sh: v[10], el: v[11], wr: v[12] },
    hR: { hip: v[13], st: v[14], hk: v[15] },
    hL: { hip: v[16], st: v[17], hk: v[18] },
  };
}

function boneMats(q) {
  const M = new Array(BONES.length);
  const root = comp([I3, [q.bx, q.by, 0]], about(rz(q.pitch), J.spine));
  M[B.hind] = comp(root, about(rz(-q.flex), J.spine));
  M[B.chest] = comp(root, about(rz(q.flex), J.spine));
  M[B.neck] = comp(M[B.chest], about(rz(q.neck), J.neck));
  M[B.head] = comp(M[B.neck], about(mul3(mul3(rz(q.head.nod), ry(q.head.turn)), rx(q.head.tilt)), J.head));
  M[B.jaw] = comp(M[B.head], about(rz(q.jaw), J.jaw));
  M[B.tail1] = comp(M[B.hind], about(mul3(ry(q.tail.wag), rz(q.tail.lift)), J.tail));
  M[B.tail2] = comp(M[B.tail1], about(mul3(ry(q.tail.wag2), rz(q.tail.lift2)), J.tail2));
  M[B.earR] = comp(M[B.head], about(rz(q.earR), J.earR));
  M[B.earL] = comp(M[B.head], about(rz(q.earL), J.earL));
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

/** Lage und Drehung des roten Balls zum Zeitpunkt t (Bogenflug → fester Griff im Maul → Loslassen → Abprall). */
function ballFrame(t, M, live) {
  if (!live) {
    const hop = 0.045 * (0.5 - 0.5 * Math.cos((t * TAU) / 2.2));
    return { c: [BALL.c[0], BALL.c[1] + hop, BALL.c[2]], a: (t * TAU) / 5.5 };
  }
  const u = frac(t / CYCLE);
  const arc = bspline(BALL_KEYS, u);
  // A cubic spline rounds off the bounce. Recover the lost ground contact
  // without a velocity discontinuity at the loop seam.
  arc[1] -= 0.101 * (0.5 + 0.5 * Math.cos(TAU * u)) ** 16;
  const mouth = applyMat(M[B.head], MOUTH_LOCAL);
  const h = holdWeight(u);
  const c = [lerp(arc[0], mouth[0], h), lerp(arc[1], mouth[1], h), lerp(arc[2], mouth[2], h)];
  // C∞-stetige Vorwärtsdrehung: im freien Flug rollend, während des Haltens im Maul (u ≈ 0,62) nahezu still
  const a = TAU * u - 0.92 * Math.sin(TAU * (u - 0.62));
  return { c, a };
}

// Bau- und Anzeigerahmen: der Hund schaut im Katalogbild nach links (x gespiegelt), Maßstab MODEL_SCALE
const toShow = (p) => [-p[0] * MODEL_SCALE, p[1] * MODEL_SCALE, p[2] * MODEL_SCALE];
const toBuild = (p) => [-p[0] / MODEL_SCALE, p[1] / MODEL_SCALE, p[2] / MODEL_SCALE];

/** Leuchtende Bahnen je Drohnenzahl: Stufe 1 ab 280, Stufe 2 ab 400. */
const linesFor = (n) => shape().lines.filter((l) => n >= LEVEL_AT[l.lvl]);

function dogGeometry(n, withBall) {
  const S = shape();
  const lines = linesFor(n).filter(l => withBall || !l.tag.startsWith('ball'));
  const parts = lines.map((l) => curves(l.tag, [{ pts: l.pts.map(toShow), closed: !!l.closed }], { w: l.w }));
  parts.push(spot('eye', toShow(S.eye), 1, 0.02), spot('tag', toShow(S.tagAt), n >= 400 ? 3 : 1, 0.014));
  return assemble(parts, n);
}

function bindDog(geometry, live, withBall) {
  // Ab hier im Hauptthread: aus Punkten und Teilnamen werden Skin-Gewichte, Farben und Licht (kein Strahlenwurf)
  const prims = skinPrims();
  const drones = geometry.pts.map((q, j) => {
    const p = toBuild(q), tag = geometry.tags[j], [kind, side, role] = tag.split('|');
    let sk;
    if (kind === 'ear') sk = { bones: [B[`ear${side}`]], w: [1] };
    else if (kind === 'tongue' || kind === 'mandible') sk = { bones: [B.jaw], w: [1] };
    else if (kind === 'canine' || kind === 'eye' || kind === 'nose' || kind === 'lip' || kind === 'brow') sk = { bones: [B.head], w: [1] };
    else if (kind === 'ball') sk = { bones: [], w: [] };
    else if (kind === 'trunk' && side === 'rim' && p[0] > 0.515 && p[1] < 0.308) {
      // Kinn und Unterkiefer-Silhouette direkt an das Kiefergelenk (ohne Dämpfung durch den Oberfang)
      const bw = bJaw(p);
      sk = { bones: bw.map(([bi]) => bi), w: bw.map(([, w]) => w) };
    } else sk = weights(prims, p);
    // Farbe
    const jit = (hash(j * 3.1 + 0.7) - 0.5) * 0.08;
    let col;
    if (kind === 'eye') col = EYE_COL;
    else if (kind === 'tongue') col = [255, 104, 132];
    else if (kind === 'canine') col = [255, 223, 175];
    else if (kind === 'lip') col = [240, 158, 85];
    else if (kind === 'collar') col = CRIMSON;
    else if (kind === 'tag') col = TAG_COL;
    else if (kind === 'nose') col = NOSE_COL;
    else if (kind === 'ball') col = side === 'seam' ? BALL_SEAM : BALL_COL;
    else if (kind === 'ear') col = mix(EAR_COL, FUR_DEEP, 0.3 + jit);
    else if (kind === 'fore' || kind === 'hind') {
      const paw = p[1] < -0.45;
      col = paw ? PAW_COL : mix(FUR_DEEP, FUR_LIGHT, 0.35 + 0.55 * sstep((-0.05 - p[1]) / 0.3) + jit);
      if (side === 'L') col = mix(col, FUR_DEEP, 0.32);
    } else if (kind === 'tail') col = mix(FUR_DEEP, FUR_LIGHT, 0.25 + 0.6 * sstep((-0.45 - p[0]) / 0.25));
    else {
      const top = p[0] > 0.2 ? 0.5 - (p[1] - (0.1 + 0.6 * (p[0] - 0.2))) / 0.18 : 0.5 - (p[1] + 0.02) / 0.22;
      col = mix(FUR_DEEP, FUR_LIGHT, top + (p[0] > 0.52 ? 0.25 : 0) + jit);
    }
    // Licht: Silhouette klar, Binnenbahnen ruhig (unter 0,6, sonst hebt lift() sie an), abgewandte Läufe ruhiger
    let light = 1;
    if (kind === 'eye') light = 1.32;
    else if (role === 'in') light = side === 'L' ? 0.34 : 0.48;
    else if (kind === 'fore' || kind === 'hind') light = side === 'L' ? 0.44 : 1;
    else if (kind === 'trunk' && side === 'in') light = 0.48;
    else if (kind === 'ball') light = side === 'seam' ? 0.72 : 1;
    else if (kind === 'brow') light = 0.7;
    else if (kind === 'lip') light = 0.9;
    else if (kind === 'ear') light = side === 'L' ? 0.45 : 1;
    else if (kind === 'nose') light = 0.84;
    else if (kind === 'collar') light = 0.9;
    const foot = kind === 'fore' || kind === 'hind' ? (kind === 'fore' ? 'f' : 'h') + side : null;
    const oral = kind === 'tongue' || kind === 'canine' || kind === 'mandible';
    return { p, ...sk, col: clampRGB(col), light, oral, foot, sole: foot ? sstep((-p[1]-0.18)/0.28) : 0 };
  });
  const pts = geometry.pts.map((q, j) => [q[0], q[1], q[2], ...drones[j].col]);

  const feet = {};
  function plant(t,M){
    const u = frac(t / CYCLE);
    for (const side of ['R','L']) for(const front of [true,false]){
      const key=(front?'f':'h')+side, x=J[(front?'wr':'hk')+side][0]+0.04;
      const paw=applyMat(M[B[key[0]+'Pw'+side]],[x,-0.482,0]);
      const leave=front?0.025:0.085, land=front?0.535:0.625;
      const contact=1-ease5((u-leave)/0.21)+ease5((u-land)/0.235);
      feet[key]=[(x-paw[0])*contact,(-0.482-paw[1])*contact];
    }
  }
  let memoT = NaN, M = null, bf = null, open = 0;
  function update(t) {
    if (t !== memoT) {
      memoT = t;
      const q = pose(t, live);
      M = boneMats(q);
      if (withBall) bf = ballFrame(t, M, live);
      // Innenkonturen sind nur bei freiem, geöffnetem Fang zu sehen.
      open = sstep((-q.jaw - 0.09) / 0.23) * (1 - holdWeight(t / CYCLE));
      if (live) plant(t, M);
    }
  }
  function sample(j, o) {
    const d = drones[j], x = d.p[0], y = d.p[1], z = d.p[2];
    let X = 0, Y = 0, Z = 0;
    if (!d.bones.length) { // Roter Ball: fliegt im Bogen ins Maul, wird gehalten und prallt wieder ab
      const c = Math.cos(bf.a), s = Math.sin(bf.a);
      const dx = x - BALL.c[0], dy = y - BALL.c[1], dz = z - BALL.c[2];
      X = bf.c[0] + dx * c - dy * s; Y = bf.c[1] + dx * s + dy * c; Z = bf.c[2] + dz;
    } else {
      for (let i = 0; i < d.bones.length; i++) {
        const [R, tr] = M[d.bones[i]], w = d.w[i];
        X += w * (R[0] * x + R[1] * y + R[2] * z + tr[0]);
        Y += w * (R[3] * x + R[4] * y + R[5] * z + tr[1]);
        Z += w * (R[6] * x + R[7] * y + R[8] * z + tr[2]);
      }
    }
    if(live && d.sole){
      const offset=feet[d.foot];
      X+=d.sole*offset[0]; Y+=d.sole*offset[1];
    }
    o[0] = X; o[1] = Y; o[2] = Z;
    o[3] = d.oral ? d.light * open : d.light;
  }
  return { pts, update, sample, onHead: p => applyMat(M[B.head], p) };
}

// Die Spielszene hat eigene Wurfobjekte und projiziert den Hund direkt in den 2D-Schwarm.
// Fang und Mütze bewegen sich im selben Kopfraum wie der Unterkiefer.
export function playDog(n) {
  const shape = dogGeometry(n, false);
  const dog = bindDog(shape, true, false);
  return {
    ...dog, tags: shape.tags,
    frame: phase => dog.update(phase * CYCLE),
    mouth: () => dog.onHead(MOUTH_LOCAL),
  };
}

export const hund = body(function* (n, stufe = '3D+') {
  const geometry = yield () => dogGeometry(n, true);
  const dog = bindDog(geometry, stufe === '3D+', true);
  return { pts: dog.pts, hold: CYCLE, fitTimes: Array.from({length: 29}, (_,i)=>i*CYCLE/28), live: (b, j, t, o) => {
    dog.update(t);
    dog.sample(j, o);
    o[0] *= -MODEL_SCALE; o[1] *= MODEL_SCALE; o[2] *= MODEL_SCALE;
    turn(o, t, -0.26, 0.16, 13, 0, 0);
  } };
});
