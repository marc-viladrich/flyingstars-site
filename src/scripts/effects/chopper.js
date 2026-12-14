// Chopper, der Bürohund, als geriggte Drohnenformation aus einer einzigen Quelle (Runde 8, 14.12.2026).
// Marc auf die Frage, ob der in Runde 7 für die Hochzeitsszene neu geriggte Dackel auch auf 404, Danke-Seite und
// Team erscheinen soll: „ja“.
//
// Eine Quelle für alle Stellen (404, Danke-Seite, Team und Hochzeitsszene in chopper-moods.js):
//   - Anatomie als Volumen (rig2d.js): tiefliegender Dackelrumpf mit stolzer Brust und Kruppe, kräftiger Hals, großer
//     runder Kopf mit weicher Schnauze, Stupsnase und nahtlos oben aufsitzender Mützenkuppel, kurze Dackelläufe mit
//     Pfoten, fröhliche Rute als Kette, großes Schlappohr.
//   - Ebenen und Licht: Schlappohr über dem Hund, abgewandte Läufe und Rute hinter dem Leib. Binnenlinien (Halsband,
//     Lächeln, Schulter- und Keulenbogen, abgewandte Läufe) leuchten ruhiger (`sw.wt`), nur das Auge trägt den hellen Kern.
//   - Skelett mit weichen Gewichten (bis zu drei Knochen je Drohne): Boden (Stauchen), Wurzel, Hüfte, Brust, Hals, Kopf,
//     Ohr in zwei Gliedern, Rute in drei Gliedern, vier Läufe in zwei Gliedern. Alle Stimmungen animieren nur Gelenkwinkel.
// Koordinaten des Rigs: Figurrahmen mit y oben, Pfoten bei y = 0, Blickrichtung +x.
import { ell, cap, chain, blob, spline, makeField, buildFigure, pose, sstep } from './rig2d.js';
import { gradientAt } from './swarm.js';

// ---------- Skelett und Geometrie (eine Quelle) ----------
const DOG_BONES = [
  { name: 'ground', at: [0.02, 0] },
  { name: 'root', parent: 'ground', at: [0.0, 0.22] },
  { name: 'hips', parent: 'root', at: [-0.07, 0.24] }, { name: 'chest', parent: 'root', at: [0.04, 0.24] },
  { name: 'neck', parent: 'chest', at: [0.18, 0.32] }, { name: 'head', parent: 'neck', at: [0.24, 0.42] },
  { name: 'earA', parent: 'head', at: [0.205, 0.578] }, { name: 'earB', parent: 'earA', at: [0.148, 0.44] },
  { name: 'tail1', parent: 'hips', at: [-0.315, 0.265] }, { name: 'tail2', parent: 'tail1', at: [-0.375, 0.345] }, { name: 'tail3', parent: 'tail2', at: [-0.408, 0.44] },
  { name: 'fN', parent: 'chest', at: [0.185, 0.145] }, { name: 'fNlo', parent: 'fN', at: [0.205, 0.075] },
  { name: 'fF', parent: 'chest', at: [0.105, 0.145] }, { name: 'fFlo', parent: 'fF', at: [0.122, 0.075] },
  { name: 'hN', parent: 'hips', at: [-0.245, 0.155] }, { name: 'hNlo', parent: 'hN', at: [-0.265, 0.075] },
  { name: 'hF', parent: 'hips', at: [-0.17, 0.155] }, { name: 'hFlo', parent: 'hF', at: [-0.188, 0.075] },
  { name: 'jaw', parent: 'head', at: [0.389, 0.404] },
  { name: 'tongue', parent: 'head', at: [0.412, 0.439] },
];
const dTrunk = (p) => { const a = sstep((p[0] + 0.13) / 0.26); return [['hips', 1 - a], ['chest', a]]; };
const NECK = [[0.165, 0.285], [0.255, 0.42]];
const dNeck = (p) => {
  const ax = [NECK[1][0] - NECK[0][0], NECK[1][1] - NECK[0][1]], s = ((p[0] - NECK[0][0]) * ax[0] + (p[1] - NECK[0][1]) * ax[1]) / (ax[0] ** 2 + ax[1] ** 2);
  const a = sstep((s + 0.15) / 0.45), h = sstep((s - 0.7) / 0.3);
  return [['chest', 1 - a], ['neck', a * (1 - h)], ['head', a * h]];
};
const dHead = () => [['head', 1]];
const dLeg = (up, body) => (p) => { const a = sstep((0.23 - p[1]) / 0.16), b = sstep((0.095 - p[1]) / 0.05); return [[body, 1 - a], [up, a * (1 - b)], [`${up}lo`, a * b]]; };
const dPaw = (up) => () => [[`${up}lo`, 1]];
const dTail = (p) => { const s = Math.hypot(p[0] + 0.315, p[1] - 0.265); const a = sstep(s / 0.055), b = sstep((s - 0.105) / 0.055), c = sstep((s - 0.205) / 0.055); return [['hips', 1 - a], ['tail1', a * (1 - b)], ['tail2', a * b * (1 - c)], ['tail3', a * b * c]]; };
const dEar = (p) => { const s = Math.hypot(p[0] - 0.205, p[1] - 0.578); const a = sstep(s / 0.06), b = sstep((s - 0.12) / 0.08); return [['head', 1 - a], ['earA', a * (1 - b)], ['earB', a * b]]; };

/** Propellerblätter: Drohnen je Blatt (seitlich gesehen), Nabe klar oben über der Mütze. */
export const DOG_BLADE = 12;
export const DOG_HUB = [0.278, 0.748];
export const DOG_MOUTH = [0.562, 0.425];
/** Visuelle Mitte im Figurrahmen (für Zentrierung und Salto-Drehpunkt). */
export const DOG_CENTER = [0.08, 0.34];
/** Gesamte Drohnenzahl von Chopper (Kontur + Binnenlinien + 2 Propellerblätter): unverändert 226. */
export const CHOPPER_COUNT = 226;
const DOG_CONTOUR = CHOPPER_COUNT - 2 * DOG_BLADE;
let dogCache = null;

/** Chopper als Dackel mit Rig: Drohnen auf den Konturen (ohne Propeller), Knochen, Farben und Lichtgewichte. */
export function dogRig() {
  if (dogCache) return dogCache;
  // Tiefliegender, charmanter Dackelrumpf: stolze tiefe Brust, weicher Bauch-Einzug, runde Kruppe (weder dünne Wurst noch Terrier)
  const trunk = [
    ell([-0.045, 0.234], [0.258, 0.102], 0.06, dTrunk, 'dog'),
    ell([0.155, 0.222], [0.138, 0.12], -0.22, dTrunk, 'dog'),
    ell([-0.225, 0.242], [0.118, 0.1], 0.22, dTrunk, 'dog'),
  ];
  const neck = [cap(NECK[0], NECK[1], 0.106, 0.094, dNeck, 'dog')];
  // Großer, runder, liebenswerter Chopper-Kopf mit weicher Schnauze, süßer Stupsnase und nahtlos aufsitzender Mützenkuppel
  const head = [
    ell([0.282, 0.484], [0.164, 0.148], -0.05, dHead, 'dog'),
    cap([0.365, 0.458], [0.515, 0.448], 0.082, 0.062, dHead, 'dog'),
    ell([0.554, 0.488], [0.034, 0.03], 0.2, dHead, 'nose'),
  ];
  // Mützenkuppel sitzt OBEN auf dem Scheitel (glatt mit dem Schädel vereinigt → keine Quernaht über der Stirn!)
  const capDome = [ell([0.278, 0.624], [0.096, 0.056], -0.04, dHead, 'hat')];
  const leg = (up, body, x0, x1, thigh) => [
    ...(thigh ? [ell([x0 + 0.015, 0.185], [0.082, 0.086], 0.3, dLeg(up, body), 'dog')] : []),
    cap([x0, 0.152], [x1, 0.042], 0.048, 0.035, dLeg(up, body), 'dog'),
    ell([x1 + 0.022, 0.028], [0.049, 0.029], 0, dPaw(up), 'paw'),
  ];
  // Kurze, kräftige Dackelläufe mit freundlichem Stand (vorn leicht vorgesetzt, hinten leicht angewinkelt)
  const near = [...leg('fN', 'chest', 0.185, 0.214), ...leg('hN', 'hips', -0.245, -0.268, true)];
  const farF = leg('fF', 'chest', 0.105, 0.128), farH = leg('hF', 'hips', -0.17, -0.19);
  // Fröhlich aufgerichtete Rute (kompakt und fern vom wartenden Kind)
  const tail = chain([[-0.31, 0.26], [-0.37, 0.33], [-0.405, 0.42], [-0.415, 0.505], [-0.402, 0.57]], [0.038, 0.031, 0.024, 0.017, 0.01], dTail, 'tail');
  // Großes, unverwechselbares Schlappohr mit weicher Tropfenform und ruhiger dunkler Innenfläche (wie im Original)
  const ear = blob([[0.242, 0.584], [0.198, 0.598], [0.142, 0.566], [0.106, 0.492], [0.098, 0.4], [0.12, 0.326], [0.168, 0.32], [0.212, 0.372], [0.238, 0.464], [0.25, 0.54]], dEar, 'ear', 6);
  const body = makeField([[trunk, 0.04, 0], [neck, 0.03, 0.04], [head, 0.022, 0.032], [capDome, 0, 0.012], [near, 0.022, 0.028]]);
  const layers = [
    { name: 'ear', field: makeField([[[ear], 0]]), box: [0.07, 0.29, 0.28, 0.63], group: 'dog' },
    { name: 'body', field: body, box: [-0.38, -0.02, 0.61, 0.71], over: ['ear'], group: 'dog' },
    { name: 'farF', field: makeField([[farF, 0.018]]), box: [0.03, -0.02, 0.22, 0.21], over: ['body'], group: 'dog', light: 0.46 },
    { name: 'farH', field: makeField([[farH, 0.018]]), box: [-0.26, -0.02, -0.08, 0.21], over: ['body'], group: 'dog', light: 0.46 },
    { name: 'tail', field: makeField([[tail, 0.014]]), box: [-0.48, 0.21, -0.27, 0.62], over: ['body'], group: 'dog' },
  ];
  const extra = [
    { pts: [[0.368, 0.52]], n: 1, ends: true, tag: 'eye', light: 1.38, layer: 'body', group: 'dog' },
    // Freundliches Lächeln mit guter Luft zum Unterkiefer, auch klein klar lesbar
    { pts: spline([[0.522, 0.432], [0.484, 0.422], [0.446, 0.432], [0.422, 0.452]], 6), tag: 'tongue', light: 0.68, inside: 'body', group: 'dog', ends: true, n: 4 },
    { pts: spline([[0.12, 0.358], [0.195, 0.312], [0.272, 0.264]], 6), tag: 'collar', light: 0.68, inside: 'body', under: ['ear'], group: 'dog', mult: 1.0 },
    { pts: [[0.278, 0.684], [0.278, 0.742]], tag: 'stem', light: 0.94, layer: 'body', group: 'dog', ends: true, n: 3 }, // Propellerstange klar über der Mütze
    { pts: [[0.265, 0.24]], n: 1, ends: true, tag: 'charm', light: 0.92, layer: 'body', group: 'dog' },
    { pts: spline([[0.09, 0.295], [0.135, 0.232], [0.15, 0.168]], 6), tag: 'dog', light: 0.45, inside: 'body', under: ['ear'], group: 'dog', mult: 0.75 }, // Schulterbogen
    { pts: spline([[-0.125, 0.308], [-0.188, 0.265], [-0.222, 0.198]], 6), tag: 'dog', light: 0.45, inside: 'body', group: 'dog', mult: 0.75 }, // Keule
  ];
  const pts = buildFigure({ layers, extra, groups: { dog: DOG_CONTOUR } });
  // Die Schnauze hat zwei getrennte Konturen. Nur die Unterkante schwenkt
  // um den Kiefer, an der Wange läuft ihr Gewicht weich aus. Die vier
  // Punkte des Lächelns werden bei geöffnetem Maul zur Zunge.
  const tongue = [];
  for (const [j, q] of pts.entries()) {
    if (q.tag === 'tongue') {
      q.b = ['tongue']; q.w = [1]; tongue.push(j);
    } else if (q.tag === 'dog' && q.x > 0.36 && q.y < 0.415) {
      const weight = sstep((q.x - 0.36) / 0.07);
      q.b = ['jaw', 'head']; q.w = [weight, 1-weight]; q.line = 'jaw';
    }
    q.bi = q.b.map((name) => DOG_BONE_INDEX[name] * 6);
  }
  const colors = new Uint8Array(CHOPPER_COUNT * 3), light = new Float32Array(CHOPPER_COUNT);
  let ci = 0;
  for (const q of pts) {
    const col = q.tag === 'eye' ? [255, 250, 240] : q.tag === 'stem' ? [150, 245, 250] : q.tag === 'collar' || q.tag === 'charm' ? [255, 204, 96] : gradientAt((q.x + 0.42) / 1.0);
    colors.set(col, 3 * ci); light[ci++] = q.light;
  }
  for (let k = 0; k < 2 * DOG_BLADE; k++) { colors.set([150, 245, 250], 3 * ci); light[ci++] = 0.92; }
  dogCache = { pts, tongue, bones: DOG_BONES, hubBind: { b: ['head'], w: [1] }, colors, light };
  return dogCache;
}

/**
 * Knochenlage des Dackels:
 *   root (x, y, a, squash, optional pivot [px, py] für Drehung um die Figurenmitte wie beim Salto),
 *   spine (Rücken), neck, head, ear [A, B], tail [1, 2, 3], legs { fN, fF, hN, hF: [oben, unten] }.
 */
export function dogPose(q) {
  return pose(DOG_BONES, (name) => {
    switch (name) {
      case 'ground': return { sy: q.squash ?? 1, sx: 1 / Math.sqrt(q.squash ?? 1) }; // Stauchen über dem Boden: die Pfoten bleiben stehen
      case 'root': {
        const a = q.a ?? 0;
        let tx = q.x ?? 0, ty = q.y ?? 0;
        if (q.pivot && a) {
          const dx = q.pivot[0], dy = q.pivot[1] - 0.22, ca = Math.cos(a), sa = Math.sin(a);
          tx += dx * (1 - ca) + dy * sa;
          ty += -dx * sa + dy * (1 - ca);
        }
        return { tx, ty, a };
      }
      case 'chest': return { a: q.spine ?? 0 };
      case 'hips': return { a: -(q.spine ?? 0) };
      case 'neck': return { a: q.neck ?? 0 };
      case 'head': return { a: q.head ?? 0 };
      case 'jaw': return { a: -(q.jaw ?? 0) };
      case 'tongue': return { a: -(q.tongue ?? 0) };
      case 'earA': return { a: q.ear?.[0] ?? 0 };
      case 'earB': return { a: q.ear?.[1] ?? 0 };
      case 'tail1': case 'tail2': case 'tail3': return { a: q.tail?.[+name.at(-1) - 1] ?? 0 };
      default: {
        const lo = name.endsWith('lo'), key = lo ? name.slice(0, -2) : name, l = q.legs?.[key];
        return { a: l ? l[lo ? 1 : 0] : 0 };
      }
    }
  });
}

const DOG_BONE_INDEX = Object.fromEntries(DOG_BONES.map((b, i) => [b.name, i]));
const DOG_BONE_PARENT = Int8Array.from(DOG_BONES, (b) => (b.parent ? DOG_BONE_INDEX[b.parent] : -1));
const DOG_MATS = new Float64Array(DOG_BONES.length * 6);
const DOG_HEAD_IDX = DOG_BONE_INDEX.head * 6;

/** Schreibt eine 2D-Affinmatrix (Drehung/Skalierung um (px, py) + Verschiebung) direkt in DOG_MATS ab Offset o. */
function writeBone(idx, a, sx, sy, tx, ty) {
  const b = DOG_BONES[idx], px = b.at[0], py = b.at[1], o = idx * 6;
  const c = Math.cos(a), s = Math.sin(a), A = c * sx, B = -s * sy, C = s * sx, D = c * sy;
  const E = px + tx - A * px - B * py, F = py + ty - C * px - D * py;
  const p = DOG_BONE_PARENT[idx];
  if (p < 0) {
    DOG_MATS[o] = A; DOG_MATS[o + 1] = B; DOG_MATS[o + 2] = C; DOG_MATS[o + 3] = D; DOG_MATS[o + 4] = E; DOG_MATS[o + 5] = F;
    return;
  }
  const po = p * 6, p0 = DOG_MATS[po], p1 = DOG_MATS[po + 1], p2 = DOG_MATS[po + 2], p3 = DOG_MATS[po + 3];
  DOG_MATS[o] = p0 * A + p1 * C;
  DOG_MATS[o + 1] = p0 * B + p1 * D;
  DOG_MATS[o + 2] = p2 * A + p3 * C;
  DOG_MATS[o + 3] = p2 * B + p3 * D;
  DOG_MATS[o + 4] = p0 * E + p1 * F + DOG_MATS[po + 4];
  DOG_MATS[o + 5] = p2 * E + p3 * F + DOG_MATS[po + 5];
}

/** Berechnet alle 18 Knochenmatrizen ohne Objekt-Allokation direkt in DOG_MATS (Hotpath für putDog). */
function solveDogMats(q) {
  const sq = q.squash ?? 1;
  writeBone(0, 0, 1 / Math.sqrt(sq), sq, 0, 0);
  const a = q.a ?? 0;
  let tx = q.x ?? 0, ty = q.y ?? 0;
  if (q.pivot && a) {
    const dx = q.pivot[0], dy = q.pivot[1] - 0.22, ca = Math.cos(a), sa = Math.sin(a);
    tx += dx * (1 - ca) + dy * sa;
    ty += -dx * sa + dy * (1 - ca);
  }
  writeBone(1, a, 1, 1, tx, ty);
  const sp = q.spine ?? 0;
  writeBone(2, -sp, 1, 1, 0, 0);
  writeBone(3, sp, 1, 1, 0, 0);
  writeBone(4, q.neck ?? 0, 1, 1, 0, 0);
  writeBone(5, q.head ?? 0, 1, 1, 0, 0);
  const ear = q.ear, tail = q.tail, legs = q.legs;
  writeBone(6, ear?.[0] ?? 0, 1, 1, 0, 0);
  writeBone(7, ear?.[1] ?? 0, 1, 1, 0, 0);
  writeBone(8, tail?.[0] ?? 0, 1, 1, 0, 0);
  writeBone(9, tail?.[1] ?? 0, 1, 1, 0, 0);
  writeBone(10, tail?.[2] ?? 0, 1, 1, 0, 0);
  const fN = legs?.fN, fF = legs?.fF, hN = legs?.hN, hF = legs?.hF;
  writeBone(11, fN?.[0] ?? 0, 1, 1, 0, 0); writeBone(12, fN?.[1] ?? 0, 1, 1, 0, 0);
  writeBone(13, fF?.[0] ?? 0, 1, 1, 0, 0); writeBone(14, fF?.[1] ?? 0, 1, 1, 0, 0);
  writeBone(15, hN?.[0] ?? 0, 1, 1, 0, 0); writeBone(16, hN?.[1] ?? 0, 1, 1, 0, 0);
  writeBone(17, hF?.[0] ?? 0, 1, 1, 0, 0); writeBone(18, hF?.[1] ?? 0, 1, 1, 0, 0);
  writeBone(DOG_BONE_INDEX.jaw, -(q.jaw ?? 0), 1, 1, 0, 0);
  writeBone(DOG_BONE_INDEX.tongue, -(q.tongue ?? 0), 1, 1, 0, 0);
}

/**
 * Schreibt den geriggten Chopper ab Index `start` in tx/ty (Kontur, dann Propeller) und gibt nächsten Index sowie
 * die Lage des Mauls zurück. Gemeinsame Ausgabe für 404, happy (Danke/Team) und play (Hochzeit).
 */
export function putDog(rig, q, { x = 0, y = 0, size = 1, face = 1, ox = DOG_CENTER[0], oy = DOG_CENTER[1] }, tx, ty, start = 0) {
  solveDogMats(q);
  const pts = rig.pts, sx = face * size;
  let i = start;
  for (let k = 0; k < pts.length; k++) {
    const d = pts[k], bi = d.bi, w = d.w;
    let px = 0, py = 0;
    for (let j = 0; j < bi.length; j++) {
      const o = bi[j], ww = w[j];
      px += ww * (DOG_MATS[o] * d.x + DOG_MATS[o + 1] * d.y + DOG_MATS[o + 4]);
      py += ww * (DOG_MATS[o + 2] * d.x + DOG_MATS[o + 3] * d.y + DOG_MATS[o + 5]);
    }
    tx[i] = x + sx * (px - ox);
    ty[i] = y - size * (py - oy);
    i++;
  }
  const h0 = DOG_MATS[DOG_HEAD_IDX], h1 = DOG_MATS[DOG_HEAD_IDX + 1], h2 = DOG_MATS[DOG_HEAD_IDX + 2], h3 = DOG_MATS[DOG_HEAD_IDX + 3], h4 = DOG_MATS[DOG_HEAD_IDX + 4], h5 = DOG_MATS[DOG_HEAD_IDX + 5];
  const half = 0.18;
  for (let bl = 0; bl < 2; bl++) {
    const ang = (q.blade ?? 0) + bl * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang);
    for (let k = 1; k <= DOG_BLADE; k++) {
      const r = (k / DOG_BLADE) * half;
      const lx = DOG_HUB[0] + ca * r, ly = DOG_HUB[1] + sa * r * 0.14;
      const hx = h0 * lx + h1 * ly + h4, hy = h2 * lx + h3 * ly + h5;
      tx[i] = x + sx * (hx - ox);
      ty[i] = y - size * (hy - oy);
      i++;
    }
  }
  // Der Fangpunkt sitzt zwischen den Lippen. Die flache Scheibe greift
  // Chopper am Rand, der Ball liegt etwas tiefer im Maul.
  const biteX = DOG_MOUTH[0] + (q.rim ?? 0);
  const biteY = DOG_MOUTH[1] - 0.086 * Math.sin(q.jaw ?? 0);
  const mx = h0 * biteX + h1 * biteY + h4;
  const my = h2 * biteX + h3 * biteY + h5;
  return { i, mouth: [x + sx * (mx - ox), y - size * (my - oy)] };
}

/** Asynchroner Zugang zum Rig (kompatibel zu bestehenden Aufrufern); gerechnet wird synchron und einmal je Seite. */
export async function chopperParts() { return dogRig(); }

/** Farben je Drohne in derselben Reihenfolge wie putDog(): Fell im Verlauf, Halsband warm, Auge weiß, Propeller kühl. */
export function chopperColors(rig = dogRig()) { return rig.colors; }

/**
 * Verhalten auf der 404-Seite: Chopper schwebt hin und her, wippt, der Propeller dreht, die 3-Glied-Rute wedelt,
 * das 2-Glied-Schlappohr flattert im Rotorwind und die kurzen Dackelläufe paddeln sanft in der Luft.
 * An den Enden wendet er über eine langsame lebendige Wolke (3,2 s). Bei Aufmerksamkeit (Button-Hover)
 * fliegt er zu den Buttons, wedelt schneller und der Propeller dreht hoch.
 */
export async function chopperBehaviour(getAttention) {
  const rig = await chopperParts();
  const size = 1.32; // füllt die 404-Bühne mit Platz zum Hin- und Herfliegen
  // ruhig statt hektisch (Marc 30.10.): langsamer Flug, Propeller, Wedeln und Wippen; Wende als langsame Wolke
  const TURN_MS = 3200;
  let last = 0, x = -0.2, face = 1, turn = 1, spin = 2.55, wag = 0, padPhase = 0, goal = 0.22, hold = 0, turningUntil = 0;
  let att = false, attRaw = false, attSince = 0, attAmt = 0, moveAmt = 0;
  const q = {
    x: 0, y: 0, a: 0, pivot: DOG_CENTER, spine: 0, neck: 0, head: 0,
    ear: [0, 0], tail: [0, 0, 0],
    legs: { fN: [0, 0], fF: [0, 0], hN: [0, 0], hF: [0, 0] },
    blade: 2.55,
  };
  return (T, tx, ty, sw) => {
    if (sw?.wt) sw.wt.set(rig.light);
    if (!T) {
      // Standbild bei reduzierter Bewegung: ruhiger schwebender Chopper, Propeller breit lesbar
      q.a = 0; q.spine = 0.02; q.neck = 0.03; q.head = 0.04;
      q.ear[0] = -0.1; q.ear[1] = -0.05;
      q.tail[0] = -0.14; q.tail[1] = 0.04; q.tail[2] = 0.06;
      q.legs.fN[0] = 0.16; q.legs.fN[1] = -0.28; q.legs.fF[0] = 0.1; q.legs.fF[1] = -0.24;
      q.legs.hN[0] = -0.2; q.legs.hN[1] = 0.24; q.legs.hF[0] = -0.14; q.legs.hF[1] = 0.2;
      q.blade = 2.55;
      putDog(rig, q, { x: -0.14, y: 0.02, size, face: 1 }, tx, ty);
      return;
    }
    const dt = last ? Math.min(0.05, T - last) : 0; last = T;
    // Aufmerksamkeit entprellt: kurzes Überstreichen der Buttons löst keine Wende aus
    const raw = getAttention(); if (raw !== attRaw) { attRaw = raw; attSince = T; }
    if (attRaw !== att && T - attSince > (attRaw ? 0.4 : 1.2)) att = attRaw;
    const target = att ? 0.24 : goal;
    // Er fliegt nie rückwärts: Zeigt das Ziel in die andere Richtung, wendet er zuerst auf der Stelle
    // (lebendige Wolke) und fliegt erst los, wenn die Wolke durch ist. Während der Wende zählt kein neues Ziel.
    const want = Math.abs(target - x) > 0.01 ? Math.sign(target - x) : face;
    const turning = T < turningUntil;
    let moving = 0;
    if (!turning && want !== face) { face = want; turn = face; turningUntil = T + TURN_MS / 1000; sw?.retarget(TURN_MS); }
    else if (!turning && Math.abs(target - x) > 0.01) { x += face * Math.min(Math.abs(target - x), dt * (att ? 0.22 : 0.1)); hold = 0; moving = 1; }
    else if (!turning && !att && (hold += dt) > 3.5) goal = goal > 0 ? -0.22 : 0.22;
    const blend = Math.min(1, dt * 4);
    attAmt += ((att ? 1 : 0) - attAmt) * blend;
    moveAmt += (moving - moveAmt) * blend;
    spin += dt * (6 + 5 * attAmt);
    wag += dt * (4 + 4 * attAmt);
    padPhase += dt * (4.2 + 2.3 * moveAmt + 2.5 * attAmt);
    const bob = Math.sin(T * 1.3) * 0.032, bobVel = Math.cos(T * 1.3);
    const fly = 0.7 + 0.16 * moveAmt + 0.2 * attAmt, pad = Math.sin(padPhase);
    const amp = 0.22 + 0.12 * attAmt;
    q.a = (0.025 + 0.02 * attAmt) * Math.sin(T * 0.8) - 0.045 * moveAmt;
    q.spine = 0.035 * Math.sin(T * 1.3) + 0.025 * attAmt;
    q.neck = 0.02 + 0.05 * attAmt + 0.025 * Math.sin(T * 1.1);
    q.head = 0.02 + 0.07 * attAmt + (0.035 + 0.025 * attAmt) * Math.sin(T * 1.7);
    const flutter = 0.055 * Math.sin(T * 7.2);
    q.ear[0] = Math.max(-0.48, Math.min(0.28, -0.12 + 0.14 * Math.sin(T * 2.4) - 0.06 * bobVel + 0.07 * attAmt + flutter));
    q.ear[1] = Math.max(-0.42, Math.min(0.28, -0.07 + 0.15 * Math.sin(T * 2.4 - 0.6) - 0.05 * bobVel + 0.06 * attAmt + 1.15 * flutter));
    q.tail[0] = -0.14 + amp * Math.sin(wag);
    q.tail[1] = 0.72 * amp * Math.sin(wag - 0.85);
    q.tail[2] = 0.62 * amp * Math.sin(wag - 1.7);
    q.legs.fN[0] = fly * (0.22 + 0.14 * pad); q.legs.fN[1] = -fly * (0.38 + 0.16 * pad);
    q.legs.fF[0] = fly * (0.18 - 0.14 * pad); q.legs.fF[1] = -fly * (0.38 - 0.16 * pad);
    q.legs.hN[0] = -fly * (0.28 + 0.14 * pad); q.legs.hN[1] = fly * (0.32 + 0.16 * pad);
    q.legs.hF[0] = -fly * (0.24 - 0.14 * pad); q.legs.hF[1] = fly * (0.32 - 0.16 * pad);
    q.blade = spin;
    putDog(rig, q, { x, y: bob, size, face: turn }, tx, ty);
  };
}

export { dogRig as chopperOutline };
