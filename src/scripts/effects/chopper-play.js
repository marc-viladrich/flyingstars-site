// Hochzeitsseite, „Kinder und Hunde willkommen“. Die Kinder sind einander zugewandt.
// Schulter, Ellbogen, Handgelenk und der Anker des Wurfobjekts bilden eine Kette.
// Die Knie beugen sich zwischen Becken und fest aufgepflanzten Schuhen.
// Bühnenkoordinaten der Figuren: y oben, Füße bei y=0.
import { ell, cap, chain, blob, spline, makeField, buildFigure, pose, reach, apply, sstep } from './rig2d.js';

// Schläfe, Wange und leicht versetztes Kinn. Die Nase zeichnet die Dreiviertelansicht.
const headShape = side => [
  blob([[-0.1,0.88],[-0.07,0.951],[0.01,0.965],[0.084,0.926],[0.106,0.866],
    [0.105,0.828],[0.117,0.807],[0.106,0.798],[0.085,0.745],[0.045,0.726],
    [-0.015,0.724],[-0.082,0.741],[-0.096,0.815]].map(([x,y])=>[x*side,y]),bHead,'skin',4),
  cap([0,0.64],[0,0.78],0.032,0.029,bHead,'skin'),
];
const arc = (x0, x1, y, sag, k = 9) => Array.from({ length: k }, (_, i) => { const u = i / (k - 1); return [x0 + (x1 - x0) * u, y - sag * (1 - (2 * u - 1) ** 2)]; });

// ---------- Kinder ----------
/** Knochen eines Kindes (Eltern vor Kindern). */
const kidBones = (sh, el, wr) => [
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
  { name: 'wristL', parent: 'armLlo', at: [-wr[0],wr[1]] }, { name: 'wristR', parent: 'armRlo', at: wr },
  { name: 'footL', parent: 'root', at: [-0.06, 0.05] }, { name: 'footR', parent: 'root', at: [0.06, 0.05] },
  { name: 'legL', at: [0, 0] }, { name: 'legR', at: [0, 0] },
  { name: 'shinL', at: [-0.069, KNEE] }, { name: 'shinR', at: [0.069, KNEE] },
];
const HIP = 0.42, KNEE = 0.231, ANKLE = 0.066;

// Bindungen
const bHead = (p) => { const a = sstep((p[1] - 0.665) / 0.06); return [['chest', 1 - a], ['head', a]]; };
const bTorso = (p) => { const a = sstep((p[1] - 0.44) / 0.14); return [['pelvis', 1 - a], ['chest', a]]; };
const garment = (p,waist,hem,base) => {
  const right=sstep((p[0]+0.066)/0.132);
  return [['chest',1-waist],[base,waist*(1-hem)],['legL',hem*(1-right)],['legR',hem*right]];
};
const bDress = p => garment(p,sstep((0.6-p[1])/0.12),sstep((0.48-p[1])/0.15),'skirt');
const bShorts = p => garment(p,1,sstep((0.42-p[1])/0.112),'pelvis');
const bLeg = s => p => {
  const a = sstep((HIP + 0.02 - p[1]) / 0.1), knee = sstep((KNEE + 0.045 - p[1]) / 0.09);
  const f = sstep((0.1 - p[1]) / 0.05);
  return [['pelvis', 1-a], [`leg${s}`, a*(1-knee)], [`shin${s}`, knee*(1-f)], [`foot${s}`, f]];
};
const bFoot = (s) => () => [[`foot${s}`, 1]];
const bHair = (p) => { const a = sstep((0.85 - p[1]) / 0.08), s = p[0] < 0 ? 'L' : 'R'; return [['head', 1 - a], [`hair${s}`, a]]; };
const bTuft = (p) => { const a = sstep((p[1] - 0.985) / 0.03); return [['head', 1 - a], ['tuft', a]]; };
/** Arm: Brust → Oberarm (weich über die Schulter) → Unterarm (weich über den Ellbogen). */
const bArm = (s, sh, el, wr) => (p) => {
  const x = s === 'L' ? -p[0] : p[0], u = [el[0] - sh[0], el[1] - sh[1]], t = ((x - sh[0]) * u[0] + (p[1] - sh[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2);
  // Schulter: der sichtbare Arm samt Ärmel dreht ganz mit dem Oberarm; sein Ansatz liegt verdeckt im Rumpf. Ein weicher
  // Übergang zur Brust dehnte die Ärmelkante bei hoch geschwungenem Arm auf mehr als das Doppelte (chopper-rig.test.mjs)
  const b = sstep((t - 0.85) / 0.3);
  const wrist = sstep((wr[1]+0.022-p[1])/0.04);
  return [[`arm${s}`, 1 - b], [`arm${s}lo`, b*(1-wrist)], [`wrist${s}`, wrist]];
};

/** Bein mit Knie und Wade: Oberschenkel, schmaleres Knie, Wade, schlanker Knöchel. */
const legsFor = (direction,top) => ['L','R'].flatMap((side,i)=>{
  const sign=i ? 1 : -1;
  const x = 0.085 * sign;
  const leg = chain([[0.056*sign,top],[0.069*sign,KNEE],[0.077*sign,0.176],[x,ANKLE]],
    [0.039,0.027,0.032,0.02], bLeg(side),'skin');
  const foot = blob([[-0.028,0.058],[0.014,0.067],[0.039,0.049],[0.074,0.034],
    [0.078,0.012],[0.05,0.005],[-0.025,0.006],[-0.032,0.026]].map(([u,y])=>[x+direction*u,y]), bFoot(side),'shoe',4);
  return [...leg,foot];
});

/** Arm einer Seite als Volumen (Ärmel, Oberarm, Unterarm, Hand) im Figurrahmen; side ±1. */
function armPrims(side, s, j, sleeve) {
  const m = (p) => [side * p[0], p[1]], bind = bArm(s, j.sh, j.el, j.wr);
  const prims = [
    cap(m(j.from), m(j.el), 0.028, 0.022, bind, 'skin'),
    cap(m(j.el), m(j.wr), 0.024, 0.015, bind, 'skin'),
    ell(m(j.hand), [0.023, 0.036], side * 0.35, bind, 'skin'),
    ell(m([j.hand[0] - 0.024, j.hand[1] + 0.012]), [0.012, 0.02], side * -0.5, bind, 'skin'), // Daumen
  ];
  if (sleeve) prims.unshift(sleeve(m, bind));
  return prims;
}

const GIRL = () => {
  const j = { sh: [0.088, 0.652], el: [0.162, 0.536], from: [0.094, 0.646], wr: [0.21, 0.448], hand: [0.224, 0.418] };
  const head = headShape(1);
  // A-Linie mit Puffärmeln (am Arm), leicht gewelltem Saum; der Saum schwingt mit dem Rock-Knochen
  const dress = blob([[-0.05, 0.704], [0.05, 0.704], [0.096, 0.672], [0.088, 0.592], [0.076, 0.53], [0.13, 0.43], [0.188, 0.34], [0.12, 0.318], [0.06, 0.33], [0, 0.318], [-0.06, 0.33], [-0.12, 0.318], [-0.188, 0.34], [-0.13, 0.43], [-0.076, 0.53], [-0.088, 0.592], [-0.096, 0.672]], bDress, 'dress', 6);
  const legs = legsFor(1,HIP);
  // Über den Scheitel nach links fallendes Haar, mit einer einzelnen zurückschwingenden Locke.
  const hair = blob([[-0.143,0.705],[-0.126,0.78],[-0.132,0.868],[-0.091,0.967],
    [-0.016,0.995],[0.063,0.977],[0.107,0.931],[0.113,0.883],[0.052,0.918],
    [-0.011,0.881],[-0.069,0.854],[-0.089,0.793],[-0.092,0.724]], bHair,'hair',5);
  const bow = [ell([-0.097,0.948],[0.035,0.021],-0.7,bHair,'bow'), ell([-0.131,0.921],[0.03,0.019],0.12,bHair,'bow')];
  const puff = (m, bind) => ell(m([0.1, 0.64]), [0.042, 0.034], 0.7 * (m([1, 0])[0] > 0 ? -1 : 1), bind, 'sleeve');
  const body = makeField([[head, 0.02, 0], [[dress], 0, 0.028], [legs, 0.02, 0]]);
  return {
    j, layers: [
      { name: 'bow', field: makeField([[bow, 0.006]]), box: [-0.2, 0.86, -0.05, 1.0], group: 'body', mult: 0.9 },
      { name: 'hair', field: makeField([[[hair], 0]]), box: [-0.22, 0.65, 0.22, 1.04], over: ['bow'], group: 'body' },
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
      ...face(1),
    ],
    hairColor: [255, 200, 104],
  };
};

const BOY = () => {
  const j = { sh: [0.112, 0.646], el: [0.168, 0.53], from: [0.12, 0.632], wr: [0.212, 0.44], hand: [0.226, 0.41] };
  const head = headShape(-1);
  const shirt = blob([[-0.051,0.705],[0.05,0.705],[0.118,0.67],[0.094,0.567],[0.107,0.458],
    [0.042,0.447],[-0.103,0.464],[-0.094,0.55],[-0.11,0.66]], bTorso,'shirt',5);
  const shorts = blob([[-0.095,0.465],[0.098,0.459],[0.122,0.311],[0.023,0.3],[0,0.348],
    [-0.025,0.299],[-0.12,0.316]],bShorts,'shorts',4);
  const legs = legsFor(-1,0.34);
  // Wirbel mit eigenem Gelenk und einer vor die Stirn fallenden Strähne.
  const hair = blob([[0.117,0.8],[0.131,0.887],[0.092,0.954],[0.034,0.988],[-0.062,0.972],
    [-0.13,0.938],[-0.125,0.894],[-0.075,0.908],[-0.089,0.88],[0.016,0.913],
    [0.06,0.889],[0.075,0.839],[0.098,0.842]],bHair,'hair',5);
  const tuft = blob([[-0.068,0.972],[-0.096,1.015],[-0.04,1.007],[0.006,1.024],
    [0.047,0.979]],bTuft,'hair',5);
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
      { pts: arc(-0.09, 0.09, 0.456, 0.009), tag: 'shorts', inside: 'body', group: 'body', light: 0.66 }, // Bund
      { pts: spline([[0.03, 0.99], [0.08, 0.95], [0.12, 0.88]], 6), tag: 'hair', inside: 'hair', group: 'body', light: 0.5, mult: 0.8 },
      ...face(-1),
    ],
    hairColor: [214, 138, 82],
  };
};

// Zur Wurfseite versetzter Blick, leicht asymmetrisches Lächeln.
const face = side => [
  ...[-0.01,0.065].map(x => ({ pts: [[side*x,0.827]], n:1, tag:'eye', light:1.3, layer:'body', group:'body' })),
  { pts: spline([[side*0.006,0.793],[side*0.039,0.778],[side*0.073,0.788]]), n:4,
    ends:true, tag:'mouth', light:0.92, layer:'body', group:'body' },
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
  const bones = kidBones(k.j.sh, k.j.el, k.j.wr);
  // Ball und Scheibe liegen vor den Fingerspitzen und folgen der Handgelenkdrehung.
  const grip = kind==='girl' ? 0.041 : 0.056;
  const anchor = (sign,side) => ({x:sign*(k.j.hand[0]+grip*0.72),y:k.j.hand[1]-grip,b:['wrist'+side],w:[1]});
  const hand = { L:anchor(-1,'L'), R:anchor(1,'R') };
  cache[kind] = { pts, bones, j: k.j, hand, hairColor: k.hairColor, direction:kind==='girl' ? 1 : -1 };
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
  const knees = {};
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
      case 'wristL': return { a: -(q.arm?.L?.wrist ?? 0) };
      case 'wristR': return { a: q.arm?.R?.wrist ?? 0 };
      case 'legL': case 'legR': {
        const s=name.at(-1), sign=s==='L' ? -1 : 1;
        const hip=[sign*0.056,HIP], knee=[sign*0.069,KNEE], ankle=[sign*0.085,ANKLE];
        const from=apply(M.pelvis,...hip), to=apply(M['foot'+s],...ankle);
        const ratio=(HIP-KNEE)/(HIP-ANKLE);
        // Die Verkürzung zwischen Hüfte und Knöchel beugt das Knie nach vorn.
        // Die Projektion bleibt etwas schmaler als ein rein seitlich gesehenes Bein.
        const bend=0.075*Math.tanh(Math.max(0,HIP-ANKLE-(from[1]-to[1]))*7);
        const mid=[from[0]+ratio*(to[0]-from[0])+rig.direction*bend,from[1]+ratio*(to[1]-from[1])];
        knees[s]=reach(knee,ankle,mid,to);
        return reach(hip,knee,from,mid);
      }
      case 'shinL': case 'shinR': return knees[name.at(-1)];
      default: return {};
    }
  });
}

// ---------- Chopper, der Dackel (eine gemeinsame Quelle in chopper.js) ----------
export { dogRig, dogPose, DOG_BLADE, DOG_HUB, DOG_MOUTH } from './chopper.js';
