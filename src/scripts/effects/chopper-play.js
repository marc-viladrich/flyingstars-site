// Die Figuren der Chopper-Spielszene (Hochzeit, „Kinder und Hunde willkommen“): Mädchen, Junge und Chopper als Dackel mit
// Propellermütze. Runde 7 vom 13.12.2026 (Marc: „wenn möglich ein ähnliches Rigging wie beim Rentier, auf ein ganz neues
// Level heben“): keine Strichmännchen aus Röhren und Ovalen mehr, sondern modellierte Figuren nach dem Phönix-/Rentier-
// Paradigma, gebaut mit rig2d.js:
//   - Volumen: Kopf, Hals, Kleid bzw. T-Shirt und Shorts, Beine, Schuhe, Arme mit Ärmel und Hand; beim Dackel tiefer
//     Rumpf mit stolzer Brust und Kruppe, kräftiger Hals, großer runder Kopf mit weicher Schnauze, Stupsnase und nahtlos
//     oben aufsitzender Mützenkuppel, kurze Dackelläufe mit Pfoten, fröhliche Rute als Kette, großes Schlappohr.
//   - Ebenen: Haare über dem Kopf, großes Schlappohr über dem Hund, Arme hinter dem Rumpf, abgewandte Läufe und Rute
//     hinter dem Leib. Binnenlinien leuchten ruhiger: Kragen, Kleidfalten, Haarsträhnen, Bund, Halsband, Lächeln,
//     Schulter- und Keulenbogen des Dackels.
//   - Skelett mit weichen Gewichten (bis zu drei Knochen je Drohne): Wurzel, Becken, Brust, Kopf, Haarsträhnen bzw.
//     Wirbel, Rock, Ober- und Unterarme, Beine mit festem Fuß; beim Dackel Hüfte, Brust, Hals, Kopf, Ohr in zwei Gliedern,
//     Rute in drei Gliedern, vier Läufe in zwei Gliedern.
// Der Charme bleibt: dieselben Figuren, Farben je Körperteil, Chopper mit Propellermütze, der Junge mit der Frisbee.
// Chopper auf 404, Danke-Seite und Team bleibt der Umriss aus chopper.js (eine Quelle dort); diese Szene hat ihr eigenes Rig.
//
// Koordinaten: Figurrahmen, y oben, Füße bei y = 0, Kopfscheitel bei gut 1 (Kinder); der Dackel steht ebenfalls bei y = 0
// und schaut nach +x. Die Szene (chopper-moods.js) setzt die Figuren in ihre Bühne (y unten).
import { ell, cap, chain, blob, spline, makeField, buildFigure, pose, reach, apply, sstep } from './rig2d.js';

const HEAD = { c: [0, 0.85], r: [0.125, 0.135] };
const arc = (x0, x1, y, sag, k = 9) => Array.from({ length: k }, (_, i) => { const u = i / (k - 1); return [x0 + (x1 - x0) * u, y - sag * (1 - (2 * u - 1) ** 2)]; });

// ---------- Kinder ----------
/** Knochen eines Kindes (Eltern vor Kindern). */
const kidBones = (sh, el) => [
  { name: 'root', at: [0, 0] },
  { name: 'pelvis', parent: 'root', at: [0, 0.42] },
  { name: 'chest', parent: 'pelvis', at: [0, 0.5] },
  { name: 'head', parent: 'chest', at: [0, 0.7] },
  { name: 'hairL', parent: 'head', at: [-0.12, 0.84] },
  { name: 'hairR', parent: 'head', at: [0.12, 0.84] },
  { name: 'tuft', parent: 'head', at: [0.012, 0.99] },
  { name: 'skirt', parent: 'pelvis', at: [0, 0.56] },
  { name: 'armL', parent: 'chest', at: [-sh[0], sh[1]] }, { name: 'armLlo', parent: 'armL', at: [-el[0], el[1]] },
  { name: 'armR', parent: 'chest', at: sh }, { name: 'armRlo', parent: 'armR', at: el },
  { name: 'footL', parent: 'root', at: [-0.06, 0.05] }, { name: 'footR', parent: 'root', at: [0.06, 0.05] },
  { name: 'legL', at: [0, 0] }, { name: 'legR', at: [0, 0] },
];
const HIP = 0.42, ANKLE = 0.075;

// Bindungen
const bHead = (p) => { const a = sstep((p[1] - 0.665) / 0.06); return [['chest', 1 - a], ['head', a]]; };
const bTorso = (p) => { const a = sstep((p[1] - 0.44) / 0.14); return [['pelvis', 1 - a], ['chest', a]]; };
const bDress = (p) => { const a = sstep((0.6 - p[1]) / 0.12); return [['chest', 1 - a], ['skirt', a]]; };
const bLeg = (s) => (p) => { const a = sstep((HIP + 0.02 - p[1]) / 0.1), f = sstep((0.1 - p[1]) / 0.05); return [['pelvis', 1 - a], [`leg${s}`, a * (1 - f)], [`foot${s}`, a * f]]; };
const bFoot = (s) => () => [[`foot${s}`, 1]];
const bHair = (p) => { const a = sstep((0.85 - p[1]) / 0.08), s = p[0] < 0 ? 'L' : 'R'; return [['head', 1 - a], [`hair${s}`, a]]; };
const bTuft = (p) => { const a = sstep((p[1] - 0.985) / 0.03); return [['head', 1 - a], ['tuft', a]]; };
/** Arm: Brust → Oberarm (weich über die Schulter) → Unterarm (weich über den Ellbogen). */
const bArm = (s, sh, el) => (p) => {
  const x = s === 'L' ? -p[0] : p[0], u = [el[0] - sh[0], el[1] - sh[1]], t = ((x - sh[0]) * u[0] + (p[1] - sh[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2);
  // Schulter: der sichtbare Arm samt Ärmel dreht ganz mit dem Oberarm; sein Ansatz liegt verdeckt im Rumpf. Ein weicher
  // Übergang zur Brust dehnte die Ärmelkante bei hoch geschwungenem Arm auf mehr als das Doppelte (chopper-rig.test.mjs)
  const b = sstep((t - 0.85) / 0.3);
  return [[`arm${s}`, 1 - b], [`arm${s}lo`, b]];
};

/** Bein mit Knie und Wade: Oberschenkel, schmaleres Knie, Wade, schlanker Knöchel. */
const leg = (x, top, bind) => chain([[x, top], [x * 1.01, 0.235], [x * 1.03, 0.165], [x * 1.04, ANKLE + 0.008]], [0.035, 0.028, 0.031, 0.024], bind, 'skin');

/** Arm einer Seite als Volumen (Ärmel, Oberarm, Unterarm, Hand) im Figurrahmen; side ±1. */
function armPrims(side, s, j, sleeve) {
  const m = (p) => [side * p[0], p[1]], bind = bArm(s, j.sh, j.el);
  const prims = [
    cap(m(j.from), m(j.el), 0.029, 0.025, bind, 'skin'),
    cap(m(j.el), m(j.wr), 0.025, 0.021, bind, 'skin'),
    ell(m(j.hand), [0.031, 0.036], side * 0.35, bind, 'skin'),
    ell(m([j.hand[0] - 0.024, j.hand[1] + 0.012]), [0.012, 0.02], side * -0.5, bind, 'skin'), // Daumen
  ];
  if (sleeve) prims.unshift(sleeve(m, bind));
  return prims;
}

const GIRL = () => {
  const j = { sh: [0.088, 0.652], el: [0.162, 0.536], from: [0.094, 0.646], wr: [0.21, 0.448], hand: [0.224, 0.418] };
  const head = [ell(HEAD.c, HEAD.r, 0, bHead, 'skin'), cap([0, 0.64], [0, 0.735], 0.031, 0.031, bHead, 'skin')];
  // A-Linie mit Puffärmeln (am Arm), leicht gewelltem Saum; der Saum schwingt mit dem Rock-Knochen
  const dress = blob([[-0.05, 0.704], [0.05, 0.704], [0.096, 0.672], [0.088, 0.592], [0.076, 0.53], [0.13, 0.43], [0.188, 0.34], [0.12, 0.318], [0.06, 0.33], [0, 0.318], [-0.06, 0.33], [-0.12, 0.318], [-0.188, 0.34], [-0.13, 0.43], [-0.076, 0.53], [-0.088, 0.592], [-0.096, 0.672]], bDress, 'dress', 6);
  const legs = ['L', 'R'].flatMap((s, i) => { const x = (i ? 1 : -1) * 0.058; return [...leg(x, HIP, bLeg(s)), ell([x * 1.25, 0.034], [0.05, 0.03], 0, bFoot(s), 'shoe')]; });
  // Bob mit Pony und nach außen schwingenden Spitzen; die Spitzen hängen an hairL/hairR
  const hair = blob([[0.172, 0.738], [0.15, 0.782], [0.16, 0.86], [0.12, 0.952], [0.04, 0.996], [-0.04, 0.996], [-0.12, 0.952], [-0.16, 0.86], [-0.15, 0.782], [-0.172, 0.738], [-0.13, 0.744], [-0.112, 0.8], [-0.09, 0.862], [-0.045, 0.878], [0, 0.866], [0.045, 0.878], [0.09, 0.862], [0.112, 0.8], [0.13, 0.744]], bHair, 'hair', 6);
  const bow = [ell([0.114, 0.952], [0.03, 0.018], 0.7, bHair, 'bow'), ell([0.14, 0.922], [0.03, 0.018], 0.15, bHair, 'bow')];
  const puff = (m, bind) => ell(m([0.1, 0.64]), [0.042, 0.034], 0.7 * (m([1, 0])[0] > 0 ? -1 : 1), bind, 'sleeve');
  const body = makeField([[head, 0.02, 0], [[dress], 0, 0.028], [legs, 0.02, 0]]);
  return {
    j, layers: [
      { name: 'bow', field: makeField([[bow, 0.006]]), box: [0.05, 0.86, 0.2, 1.0], group: 'body', mult: 0.9 },
      { name: 'hair', field: makeField([[[hair], 0]]), box: [-0.22, 0.7, 0.22, 1.04], over: ['bow'], group: 'body' },
      { name: 'body', field: body, box: [-0.26, -0.02, 0.26, 1.0], over: ['hair'], group: 'body' },
      ...[-1, 1].map((side) => ({ name: side < 0 ? 'armL' : 'armR', field: makeField([[armPrims(side, side < 0 ? 'L' : 'R', j, puff), 0.014]]), box: side < 0 ? [-0.3, 0.36, -0.03, 0.72] : [0.03, 0.36, 0.3, 0.72], over: ['body'], group: side < 0 ? 'left' : 'right' })),
    ],
    extra: [
      { pts: arc(-0.052, 0.052, 0.708, 0.03, 9), tag: 'dress', light: 0.75, layer: 'body', group: 'body', ends: true }, // Kragen
      // Falten: vom Mieder in den Rock, ruhig (Abstand zur Mitte: dort liegt keine Drohne)
      { pts: spline([[0.062, 0.47], [0.08, 0.415], [0.104, 0.365]], 6), tag: 'dress', inside: 'body', group: 'body', light: 0.5, mult: 0.8 },
      { pts: spline([[-0.062, 0.47], [-0.08, 0.415], [-0.104, 0.365]], 6), tag: 'dress', inside: 'body', group: 'body', light: 0.5, mult: 0.8 },
      // Strähnen: Scheitel bis zum Pony
      { pts: spline([[0.0, 0.992], [-0.06, 0.955], [-0.1, 0.895]], 6), tag: 'hair', inside: 'hair', group: 'body', light: 0.5, mult: 0.8 },
      ...face(),
    ],
    hairColor: [255, 200, 104],
  };
};

const BOY = () => {
  const j = { sh: [0.112, 0.646], el: [0.168, 0.53], from: [0.12, 0.632], wr: [0.212, 0.44], hand: [0.226, 0.41] };
  const head = [ell(HEAD.c, HEAD.r, 0, bHead, 'skin'), cap([0, 0.64], [0, 0.735], 0.032, 0.032, bHead, 'skin')];
  const shirt = blob([[-0.056, 0.706], [0.056, 0.706], [0.112, 0.684], [0.108, 0.6], [0.104, 0.448], [-0.104, 0.448], [-0.108, 0.6], [-0.112, 0.684]], bTorso, 'shirt', 6);
  const shorts = blob([[-0.104, 0.452], [0.104, 0.452], [0.122, 0.3], [0.018, 0.296], [0, 0.37], [-0.018, 0.296], [-0.122, 0.3]], bTorso, 'shorts', 5);
  const legs = ['L', 'R'].flatMap((s, i) => { const x = (i ? 1 : -1) * 0.064; return [...leg(x, 0.34, bLeg(s)), ell([x * 1.2, 0.034], [0.052, 0.031], 0, bFoot(s), 'shoe')]; });
  // kurze Haare mit schrägem Pony (rechts hoch, links tief) und einem Wirbel obenauf (eigener Knochen, wippt nach)
  const hair = blob([[0.142, 0.82], [0.15, 0.9], [0.11, 0.966], [0.04, 0.997], [-0.04, 0.997], [-0.11, 0.966], [-0.148, 0.89], [-0.14, 0.81], [-0.118, 0.822], [-0.09, 0.856], [-0.05, 0.884], [0, 0.906], [0.05, 0.924], [0.1, 0.92], [0.124, 0.85]], bHair, 'hair', 6);
  const tuft = blob([[-0.012, 0.99], [-0.006, 1.03], [0.014, 1.058], [0.026, 1.04], [0.024, 1.0]], bTuft, 'hair', 5);
  const sleeve = (m, bind) => cap(m([0.11, 0.662]), m([0.158, 0.57]), 0.044, 0.04, bind, 'shirt');
  const body = makeField([[head, 0.02, 0], [[shirt, shorts], 0, 0.028], [legs, 0.02, 0]]);
  return {
    j, layers: [
      { name: 'hair', field: makeField([[[hair, tuft], 0.012]]), box: [-0.2, 0.76, 0.2, 1.09], group: 'body' },
      { name: 'body', field: body, box: [-0.26, -0.02, 0.26, 1.0], over: ['hair'], group: 'body' },
      ...[-1, 1].map((side) => ({ name: side < 0 ? 'armL' : 'armR', field: makeField([[armPrims(side, side < 0 ? 'L' : 'R', j, sleeve), 0.012]]), box: side < 0 ? [-0.3, 0.34, -0.03, 0.72] : [0.03, 0.34, 0.3, 0.72], over: ['body'], group: side < 0 ? 'left' : 'right' })),
    ],
    extra: [
      { pts: arc(-0.054, 0.054, 0.71, 0.034, 9), tag: 'shirt', light: 0.75, layer: 'body', group: 'body', ends: true }, // Halsausschnitt
      { pts: [[-0.13, 0.449], [0.13, 0.449]], tag: 'shorts', inside: 'body', group: 'body', light: 0.66 }, // Bund
      { pts: spline([[0.03, 0.99], [0.08, 0.95], [0.12, 0.88]], 6), tag: 'hair', inside: 'hair', group: 'body', light: 0.5, mult: 0.8 },
      ...face(),
    ],
    hairColor: [214, 138, 82],
  };
};

/** Gesicht: zwei Augen (Lichtpunkt) und ein Lächeln. */
const face = () => [
  ...[-1, 1].map((s) => ({ pts: [[s * 0.046, 0.8]], n: 1, ends: true, tag: 'eye', light: 1.3, layer: 'body', group: 'body' })),
  { pts: arc(-0.04, 0.04, 0.766, 0.018, 7), n: 5, ends: true, tag: 'mouth', light: 0.9, layer: 'body', group: 'body' },
];

/** Drohnen je Teil (Körper, je Arm). */
export const KID_DRONES = { girl: { body: 170, arm: 28 }, boy: { body: 172, arm: 28 } };
const BUILD = { girl: GIRL, boy: BOY };
const cache = {};

/** Kind mit Rig: Drohnen [{ x, y, tag, b, w, light, group }] (Körper, linker Arm, rechter Arm), Knochen, Gelenke. */
export function kidRig(kind) {
  if (cache[kind]) return cache[kind];
  const k = BUILD[kind](), n = KID_DRONES[kind];
  const pts = buildFigure({ layers: k.layers, extra: k.extra, groups: { body: n.body, left: n.arm, right: n.arm } });
  const bones = kidBones(k.j.sh, k.j.el);
  // Handpunkt am Unterarm (dort liegt Ball bzw. Frisbee)
  const hand = { L: { x: -k.j.hand[0], y: k.j.hand[1] - 0.012, b: ['armLlo'], w: [1] }, R: { x: k.j.hand[0], y: k.j.hand[1] - 0.012, b: ['armRlo'], w: [1] } };
  cache[kind] = { pts, bones, j: k.j, hand, hairColor: k.hairColor };
  return cache[kind];
}

/** Kind (wie bisher) als Punkte im Figurrahmen: body, left, right je [{ x, y, tag }], dazu Schultern und Hände. */
export function kidFigure(kind) {
  const r = kidRig(kind), flat = (g) => r.pts.filter((p) => p.group === g).map(({ x, y, tag }) => ({ x, y, tag }));
  return {
    body: flat('body'), left: flat('left'), right: flat('right'),
    shoulder: { left: [-r.j.sh[0], r.j.sh[1]], right: r.j.sh }, hand: { left: [r.hand.L.x, r.hand.L.y], right: [r.hand.R.x, r.hand.R.y] },
  };
}

/**
 * Knochenlage eines Kindes für die Pose q (alle Winkel im Bogenmaß, Arme „nach außen positiv“, gespiegelt je Seite):
 *   x, hop: ganze Figur; shift, tilt: Becken (Gewicht verlagern); lean: Oberkörper; head: Kopfneigung;
 *   arm: { L: { s, e }, R: { s, e } } Schulter und Ellbogen; hair: { L, R }, tuft: Nachschwingen; skirt, flare: Rock.
 */
export function kidPose(rig, q) {
  const hips = { L: [-0.058, HIP], R: [0.058, HIP] }, ankles = { L: [-0.06, ANKLE], R: [0.06, ANKLE] };
  return pose(rig.bones, (name, M) => {
    switch (name) {
      case 'root': return { tx: q.x ?? 0, ty: q.hop ?? 0 };
      case 'pelvis': return { a: q.tilt ?? 0, tx: q.shift ?? 0, ty: q.sink ?? 0 };
      case 'chest': return { a: q.lean ?? 0 };
      case 'head': return { a: q.head ?? 0 };
      case 'hairL': return { a: q.hair?.L ?? 0 };
      case 'hairR': return { a: q.hair?.R ?? 0 };
      case 'tuft': return { a: q.tuft ?? 0 };
      case 'skirt': return { a: q.skirt ?? 0, sx: q.flare ?? 1 };
      case 'armL': return { a: -(q.arm?.L?.s ?? 0) };
      case 'armLlo': return { a: -(q.arm?.L?.e ?? 0) };
      case 'armR': return { a: q.arm?.R?.s ?? 0 };
      case 'armRlo': return { a: q.arm?.R?.e ?? 0 };
      case 'legL': case 'legR': {
        const s = name.at(-1), hip = hips[s], ank = ankles[s];
        return reach(hip, ank, apply(M.pelvis, ...hip), apply(M[`foot${s}`], ...ank));
      }
      default: return {};
    }
  });
}

// ---------- Chopper, der Dackel ----------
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
const DOG_CONTOUR = 226 - 2 * DOG_BLADE;
let dogCache = null;

/** Chopper als Dackel mit Rig: Drohnen auf den Konturen (ohne Propeller), Knochen. */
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
    { pts: spline([[0.522, 0.432], [0.484, 0.422], [0.446, 0.432], [0.422, 0.452]], 6), tag: 'dog', light: 0.68, inside: 'body', group: 'dog', ends: true, n: 4 },
    { pts: spline([[0.12, 0.358], [0.195, 0.312], [0.272, 0.264]], 6), tag: 'collar', light: 0.68, inside: 'body', under: ['ear'], group: 'dog', mult: 1.0 },
    { pts: [[0.278, 0.684], [0.278, 0.742]], tag: 'stem', light: 0.94, layer: 'body', group: 'dog', ends: true, n: 3 }, // Propellerstange klar über der Mütze
    { pts: [[0.265, 0.24]], n: 1, ends: true, tag: 'charm', light: 0.92, layer: 'body', group: 'dog' },
    { pts: spline([[0.09, 0.295], [0.135, 0.232], [0.15, 0.168]], 6), tag: 'dog', light: 0.45, inside: 'body', under: ['ear'], group: 'dog', mult: 0.75 }, // Schulterbogen
    { pts: spline([[-0.125, 0.308], [-0.188, 0.265], [-0.222, 0.198]], 6), tag: 'dog', light: 0.45, inside: 'body', group: 'dog', mult: 0.75 }, // Keule
  ];
  const pts = buildFigure({ layers, extra, groups: { dog: DOG_CONTOUR } });
  dogCache = { pts, bones: DOG_BONES, hubBind: { b: ['head'], w: [1] } };
  return dogCache;
}

/** Knochenlage des Dackels: root (x, y, a, squash), spine (Rücken), neck, head, ear [A, B], tail [1, 2, 3], legs { fN, fF, hN, hF: [oben, unten] }. */
export function dogPose(q) {
  return pose(DOG_BONES, (name) => {
    switch (name) {
      case 'ground': return { sy: q.squash ?? 1, sx: 1 / Math.sqrt(q.squash ?? 1) }; // Stauchen über dem Boden: die Pfoten bleiben stehen
      case 'root': return { tx: q.x ?? 0, ty: q.y ?? 0, a: q.a ?? 0 };
      case 'chest': return { a: (q.spine ?? 0) };
      case 'hips': return { a: -(q.spine ?? 0) };
      case 'neck': return { a: q.neck ?? 0 };
      case 'head': return { a: q.head ?? 0 };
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
