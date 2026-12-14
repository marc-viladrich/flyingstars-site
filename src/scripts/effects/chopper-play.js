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
// Chopper selbst (Geometrie, Skelett, Posen) liegt seit Runde 8 (14.12.2026) zentral in chopper.js und wird hier
// unverändert weitergegeben — eine einzige Quelle für Hochzeit, 404, Danke-Seite und Team.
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

// ---------- Chopper, der Dackel (eine gemeinsame Quelle in chopper.js) ----------
export { dogRig, dogPose, DOG_BLADE, DOG_HUB, DOG_MOUTH } from './chopper.js';
