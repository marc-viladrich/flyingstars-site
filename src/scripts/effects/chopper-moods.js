// Chopper aus der 404 zeigt bei Danke/Team einen Salto und fängt bei der
// Hochzeit abwechselnd Ball und Frisbee. Bei reduzierter Bewegung steht das
// Spiel beim ersten Fang.
import { gradientAt, hash } from './swarm.js';
import { chopperParts, CHOPPER_COUNT, DOG_CENTER, putDog } from './chopper.js';
import { kidRig, kidPose, KID_DRONES } from './chopper-play.js';
import { skin } from './rig2d.js';

const TAU = Math.PI * 2;

// Kinder der Spielszene: geriggte Figuren aus chopper-play.js, gebaut erst mit der Spielszene (die Danke-Seite und Team
// brauchen nur den Hund aus chopper.js). Mädchen links mit Bob, Schleife und Kleid, wirft den Ball mit dem rechten Arm;
// Junge rechts mit T-Shirt und Shorts, wirft die Frisbee mit dem linken Arm.
const kidCount = (kind) => KID_DRONES[kind].body + 2 * KID_DRONES[kind].arm;
const BALL = 13, DISC = 16;
/** Farben der Teile: Haut warm hell, Kleidung in den Markenfarben, Haare kräftiger, Augen hell, Mund rosa. */
const KID_COLOR = {
  skin: () => [252, 226, 204], eye: () => [255, 250, 240], mouth: () => [255, 140, 170],
  dress: (q) => gradientAt(0.04 + (0.7 - q.y) * 0.25), sleeve: () => gradientAt(0.03), shoe: () => [196, 160, 255], bow: () => [120, 236, 245],
  shirt: (q) => gradientAt(0.97 - (0.7 - q.y) * 0.3), shorts: () => [128, 140, 255],
};

// Größe (Runde 10, Marc: „die Illustration könnte ein ganzes Stück größer sein“): Die Szene füllt ihre Bühne, statt einen
// festen Anteil der kürzeren Seite zu nehmen. PLAY_BOX ist ihr über eine ganze Schleife gemessener Rahmen in Einheiten
// (Kinder samt Wink- und Wurfarmen, Ballbogen, Flug, um die Bühnenmitte; scripts/chopper-play.test.mjs misst nach) plus
// Rand für die Lichter. Je Frame setzt die Szene sw.scale so, dass er in die Bühne passt. PLAY_SCALE ist nur der Startwert.
export const PLAY_SCALE = 0.75;
export const PLAY_BOX = { w: 2.44, h: 1.12 };
/** Maßstab des Schwarms (Anteil der kürzeren Bühnenseite je Einheit), damit PLAY_BOX in eine Bühne w × h passt. */
export const playScale = (w, h) => Math.min(w / PLAY_BOX.w, h / PLAY_BOX.h) / Math.min(w, h);
// Gleiche Figur einschließlich Propeller in beiden Stimmungen.
const DOG = CHOPPER_COUNT, PLAY_DOG = CHOPPER_COUNT;
export const MOOD_COUNT = { happy: DOG, play: PLAY_DOG + kidCount('girl') + kidCount('boy') + BALL + DISC };

const ease = (k) => k * k * (3 - 2 * k);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
/** Fortschritt 0..1 im Fenster [a, b] */
const span = (u, a, b) => clamp01((u - a) / (b - a));
/** weicher Hügel 0 → 1 → 0 im Fenster [a, b] mit Rampen der Länge r */
const hill = (u, a, b, r) => ease(span(u, a, a + r)) * (1 - ease(span(u, b - r, b)));

// ---------- happy: eine Schleife von 5 s mit einem Rückwärtssalto (über Gelenkwinkel) ----------
const HAPPY = 5, HAPPY_SIZE = 1.12;
export function happyPose(t) {
  const hw = TAU / HAPPY, u = ((t % HAPPY) + HAPPY) % HAPPY;
  const s = span(u, 1.2, 2.5);
  const flip = TAU * ease(s);                               // Rückwärtssalto (Figurrahmen y oben: +TAU = Nase hoch und über den Rücken)
  const lift = Math.sin(Math.PI * s) ** 2;                  // Absprung und Landung ohne Ruck
  const crouch = hill(u, 0.85, 1.35, 0.25);                 // Ducken vor dem Absprung
  const land = hill(u, 2.4, 2.95, 0.22);                    // federndes Abfangen nach der Landung
  const c = crouch + land;
  const vel = 6 * s * (1 - s);                              // Drehgeschwindigkeit des Saltos
  const after = span(u, 2.5, 3.7);                          // Nachschwingen der Ohren nach der Landung
  const settle = after > 0 && after < 1 ? Math.sin(TAU * 2 * after) * (1 - after) ** 2 : 0;
  const wag = 13 * hw * u, amp = 0.26 + 0.12 * lift;
  const paddle = Math.sin(10 * hw * u);
  return {
    stage: { x: 0, y: 0.14 + 0.02 * Math.sin(2 * hw * u) - 0.18 * lift, size: HAPPY_SIZE, face: 1 },
    q: {
      squash: 1 - 0.08 * crouch - 0.1 * land,
      a: flip + 0.025 * Math.sin(2 * hw * u),
      pivot: DOG_CENTER,
      spine: 0.09 * lift - 0.04 * c + 0.02 * Math.sin(2 * hw * u),
      neck: 0.08 * lift - 0.06 * crouch - 0.04 * land + 0.03 * Math.sin(2 * hw * u),
      head: 0.06 * Math.sin(2 * hw * u) - 0.1 * crouch + 0.1 * lift - 0.06 * land,
      ear: [
        Math.max(-0.52, Math.min(0.32, 0.12 * Math.sin(4 * hw * u) - 0.36 * vel + 0.28 * settle)),
        Math.max(-0.46, Math.min(0.32, 0.13 * Math.sin(4 * hw * u - 0.6) - 0.3 * vel + 0.26 * settle)),
      ],
      tail: [-0.14 + amp * Math.sin(wag), 0.72 * amp * Math.sin(wag - 0.9), 0.62 * amp * Math.sin(wag - 1.8)],
      legs: {
        fN: [lift * (0.32 + 0.16 * paddle) - 0.16 * c, -lift * (0.52 + 0.2 * paddle) + 0.28 * c],
        fF: [lift * (0.28 - 0.16 * paddle) - 0.16 * c, -lift * (0.52 - 0.2 * paddle) + 0.28 * c],
        hN: [-lift * (0.36 + 0.16 * paddle) + 0.16 * c, lift * (0.44 + 0.18 * paddle) - 0.24 * c],
        hF: [-lift * (0.32 - 0.16 * paddle) + 0.16 * c, lift * (0.44 - 0.18 * paddle) - 0.24 * c],
      },
      // Phase 2,55: bei T = 0 (Standbild, GIF-Startbild) steht der Propeller breit und gut lesbar
      blade: 2.55 + (14 * Math.PI / HAPPY) * u + 4 * Math.PI * ease(s),
    },
  };
}

/**
 * Stimmung als Formation für Swarm.follow(). Liefert { count, colors, behaviour }.
 * @param {'happy'|'play'} mood
 */
export async function chopperMood(mood) {
  const dog = await chopperParts();
  const count = MOOD_COUNT[mood];
  const colors = new Uint8Array(count * 3);
  colors.set(dog.colors, 0);
  if (mood === 'happy') {
    let t0 = null;
    const behaviour = (T, tx, ty, sw) => {
      if (t0 === null && T) t0 = T;
      if (sw?.wt) sw.wt.set(dog.light);
      const { q, stage } = happyPose(T ? T - t0 : 0);
      putDog(dog, q, stage, tx, ty, 0);
    };
    return { count, colors, behaviour };
  }

  return playScene(dog, count, colors);
}

/** Kurz abgeben, damit der Bau der Figuren (je einige 10 ms) keine lange Aufgabe am Stück wird. */
const idle = () => new Promise((r) => setTimeout(r, 0));

// ---------- play: 12,4 s, erst wirft das Mädchen (Ball), dann der Junge (Frisbee) ----------
const P = 12.4, H = P / 2, w = TAU / P;
// Abstand Kind ↔ Chopper (Runde 10b, Marc: „Die Kinder brauchen nur etwas mehr Abstand zu Chopper“): Chopper steht mittig,
// die Kinder bei ±0,84. Wächter: scripts/chopper-play.test.mjs (Mindestabstand über die ganze Schleife).
const K = 0.86, DK = 0.755, floor = 0.492, girlX = -0.84, boyX = 0.84, dogX = 0, DOG_MID = 0.032;
const RELEASE = 0.85, CATCH = 2.15, DROP = 3.4, HOME = 4.6, PICK = 5.2;
/** Nachlauf: Haare, Rock und Wirbel folgen der Bewegung um LAG Sekunden verzögert. */
const LAG = 0.16;

/** Antrieb eines Kindes (ohne Nachschwingen). role: 'throw' | 'wait'; side: Richtung zum Hund (+1 Mädchen, −1 Junge). */
function kidDrive(role, side, ph, u) {
  const v = ((u % H) + H) % H;
  // Gewicht verlagern: Becken schiebt und kippt langsam, Oberkörper gleicht aus, Kopf neigt sich
  const sway = Math.sin(2 * w * u + ph), q = {
    shift: 0.013 * sway, tilt: -0.05 * sway, lean: 0.03 * sway, head: 0.05 * Math.sin(4 * w * u + ph * 1.7) - 0.02 * sway,
    hop: 0, sink: 0, arm: { L: { s: 0.04 * Math.sin(2 * w * u + ph + 1), e: 0.12 }, R: { s: 0.04 * Math.sin(2 * w * u + ph + 2), e: 0.12 } },
  };
  const toDog = side > 0 ? 'R' : 'L', free = side > 0 ? 'L' : 'R';
  // Erst folgt der Blick dem Spielzeug, dann der Oberkörper. Die Kinder beobachten
  // denselben Fang aus entgegengesetzten Richtungen und reagieren zeitversetzt.
  q.head += side * (-0.17 + 0.21 * hill(v,0.65,2.95,0.72));
  q.arm[free].s -= 0.14;
  q.arm[free].e += 0.13;
  if (role === 'throw') {
    const wind = hill(v,0,0.83,0.39);
    const toss = ease(span(v,0.42,0.98)) * (1-ease(span(v,1,1.82)));
    const flick = hill(v,0.69,1.28,0.22);
    const joy = hill(v,2.18,3.54,0.42);
    const cheer = hill(v,2.29,3.35,0.44);
    const pick = hill(v,4.03,5.94,0.77);
    const step = hill(v,0.38,1.53,0.48);
    q.shift += side * (0.023*step - 0.033*wind - 0.078*pick);
    q.sink -= 0.051*wind + 0.183*pick + 0.033*hill(v,2.08,2.45,0.17);
    q.tilt += side * (0.06*wind - 0.045*step - 0.14*pick);
    q.lean += side * (0.08*wind - 0.09*step - 0.73*pick);
    q.head -= side * (0.09*wind + 0.11*pick);
    q.arm[toDog] = {
      s: q.arm[toDog].s*(1-hill(v,0,H,0.28)) - 0.5*wind + 1.16*toss + 0.78*joy + 0.65*pick,
      e: 0.12 + 0.27*wind + 0.12*toss + 0.59*cheer,
      wrist: -0.31*wind + 0.4*flick - 0.29*pick,
    };
    q.arm[free].s += 0.39*step + 1.21*cheer + 0.31*pick;
    q.arm[free].e += 0.38*joy;
    q.hop += 0.051 * Math.sin(Math.PI*span(v,2.39,2.97))**2;
  } else {
    const c = hill(v,1.75,3.95,0.45), wave = Math.sin(18 * w * u);
    q.arm[free] = { s:q.arm[free].s+0.93*c, e:0.25+c*(0.78+0.16*wave), wrist:0.46*c*wave };
    q.hop = 0.048 * Math.sin(Math.PI*span(v,2.04,2.65))**2;
    q.sink -= 0.042 * (hill(v,1.68,2.06,0.18)+hill(v,2.65,3.12,0.21));
    q.head += 0.06 * c * Math.sin(10 * w * u);
    q.lean += side * 0.04 * c;
  }
  return q;
}
/** Pose eines Kindes mit Nachschwingen von Haaren, Rock und Wirbel. */
function kidQ(role, side, ph, u) {
  const previous = dt => kidDrive(u%H < dt ? (role==='throw' ? 'wait' : 'throw') : role, side, ph, u-dt);
  const q = kidDrive(role, side, ph, u), p = previous(LAG), pp = previous(2*LAG);
  const ang = (r) => r.tilt + r.lean + r.head, hx = (r) => r.shift + 0.4 * (r.tilt + r.lean), hy = (r) => r.hop + r.sink;
  // Haare: hängen der Kopfbewegung nach (seitlich und Drehung), fliegen beim Fallen nach außen
  const lagX = 0.23*Math.tanh(5 * (hx(p)-hx(q)) + 3 * (hx(pp)-hx(p)));
  const lagA = 0.34*(ang(p)-ang(q)), vy = (hy(q) - hy(p)) / LAG;
  q.hair = { L: lagX + lagA + 0.41 * Math.min(0, vy), R: lagX + lagA - 0.41 * Math.min(0, vy) };
  q.tuft = -lagX + lagA;
  // Rock: pendelt dem Becken nach und bauscht sich beim Hüpfen
  q.skirt = 5 * (p.shift - q.shift) + 0.6 * (p.tilt - q.tilt);
  q.flare = 1 + 0.12 * Math.abs(vy);
  return q;
}

/** Chopper: Pose in Hälfte v (Zeit u für Dauerbewegungen). */
function dogDrive(v, u) {
  const crouch = hill(v, 0.95, 1.45, 0.22);
  const up = ease(span(v, 1.3, 2.12)), down = ease(span(v, 2.35, 3.05)), lift = up * (1 - down);
  const land = hill(v, 3.0, 3.4, 0.14);
  const y = 0.42 * lift + 0.012 * lift * Math.sin(16 * w * u);
  return { crouch, lift, land, y };
}
// Erst öffnet Chopper weit, fasst beim Kontakt nach und löst den Griff
// vor dem Rollenlassen. Die Frisbee braucht weniger Platz als der Ball.
function jawAngle(v, disc) {
  const grip = disc ? 0.245 : 0.405;
  const reach = disc ? 0.63 : 0.65; // Kürzerer Kiefer braucht auch für den Scheibenrand einen weiten Fang.
  return grip * hill(v, CATCH-0.66, DROP+0.58, 0.38)
    + (reach-grip) * hill(v, CATCH-0.54, CATCH+0.14, 0.28)
    + 0.21 * hill(v, DROP-0.19, DROP+0.42, 0.23);
}
function dogQ(v, u) {
  const d = dogDrive(v, u), b = dogDrive(v - 0.06, u - 0.06), c = dogDrive(v - 0.14, u - 0.14);
  const vy = (d.y - b.y) / 0.06, vyLate = (b.y - c.y) / 0.08;
  const excite = hill(v, 2.1, 4.4, 0.4), fly = d.lift;
  const wag = 24 * w * u, amp = 0.2 + 0.15 * excite + 0.07 * fly;
  const paddle = Math.sin(30 * w * u);
  const settle = v > 3.0 && v < 4.2 ? Math.sin(TAU * 2.6 * (v - 3.0)) * Math.exp(-3 * (v - 3.0)) : 0;
  const flutter = fly * 0.14 * Math.sin(18 * w * u);
  const disc = u >= H, jaw = jawAngle(v, disc);
  return {
    jaw, rim: (disc ? 0.054 : 0.018) * hill(v, RELEASE, HOME, 0.4),
    tongue: 0.42 * jaw + 0.52 * jawAngle(v - 0.085, disc) + 0.06 * jaw * Math.sin(12 * v),
    // Leicht zurückfedern und dem Spielzeug zuletzt entgegenspringen.
    // So landet es zwischen den Lippen und durchquert nicht erst die Nase.
    x: -0.104 * ease(span(v, 1.32, 1.88)) * (1 - ease(span(v, 1.95, 2.23))),
    y: d.y, squash: 1 - 0.06 * d.crouch - 0.08 * d.land,
    a: 0.15 * hill(v, 1.2, 2.05, 0.35) - 0.1 * hill(v, 2.3, 3.05, 0.3) + 0.015 * Math.sin(2 * w * u),
    spine: 0.05 * fly - 0.03 * d.crouch,
    neck: 0.07 * hill(v, 0.5, 2.0, 0.4) - 0.05 * d.crouch,
    head: 0.19 * hill(v, 0.5, 2.16, 0.4) - 0.10 * hill(v, 2.05, 2.45, 0.12) + 0.08 * hill(v, 2.4, 3.4, 0.2) + 0.04 * Math.sin(4 * w * u),
    // Ohr flattert im Propellerwind und schwingt beim Steigen/Sinken natürlich mit (klappt nie unnatürlich waagerecht weg)
    ear: [
      Math.max(-0.55, Math.min(0.32, 0.22 * vy - 0.18 * fly)) + flutter + 0.24 * settle + 0.06 * Math.sin(6 * w * u),
      Math.max(-0.45, Math.min(0.3, 0.25 * vyLate - 0.12 * fly)) + 1.2 * flutter + 0.22 * settle,
    ],
    // Rute fröhlich aufrecht wedelnd (negativ = aufwärts/vorwärts, bleibt weit weg vom wartenden Kind)
    tail: [-0.14 + amp * Math.sin(wag), 0.7 * amp * Math.sin(wag - 0.9), 0.6 * amp * Math.sin(wag - 1.8)],
    legs: {
      fN: [fly * (0.28 + 0.18 * paddle) - 0.12 * d.crouch, -fly * (0.48 + 0.22 * paddle) + 0.22 * d.crouch], fF: [fly * (0.24 - 0.18 * paddle) - 0.12 * d.crouch, -fly * (0.48 - 0.22 * paddle) + 0.22 * d.crouch],
      hN: [-fly * (0.34 + 0.18 * paddle) + 0.12 * d.crouch, fly * (0.4 + 0.2 * paddle) - 0.18 * d.crouch], hF: [-fly * (0.3 - 0.18 * paddle) + 0.12 * d.crouch, fly * (0.4 - 0.2 * paddle) - 0.18 * d.crouch],
    },
    // Propeller: Grunddrehung (14 halbe Umdrehungen je Schleife) + 10 halbe beim Abheben; Phase so, dass er bei Ruhe, Fang und Standbild breit steht
    blade: 2.55 + (14 * Math.PI / P) * u + 10 * Math.PI * ease(span(v, 0.9, 3.4)) + (u >= H ? 10 * Math.PI : 0),
  };
}

async function playScene(dog, count, colors) {
  await idle();
  const girl = kidRig('girl'); await idle();
  const boy = kidRig('boy');
  // Farben und Licht je Drohne in der Reihenfolge des Verhaltens: Hund mit Propeller, Mädchen, Junge, Ball, Frisbee
  const light = new Float32Array(count);
  light.set(dog.light, 0);
  let ci = PLAY_DOG;
  for (const f of [girl, boy]) for (const q of f.pts) { colors.set(q.tag === 'hair' ? f.hairColor : KID_COLOR[q.tag](q), 3 * ci); light[ci++] = q.light; }
  for (let b = 0; b < BALL + DISC; b++) { colors.set(b < BALL ? [240, 46, 64] : [96, 220, 255], 3 * ci); light[ci++] = 1; }

  const sA = new Float32Array(PLAY_DOG), sB = new Float32Array(PLAY_DOG), sC = new Float32Array(PLAY_DOG), sD = new Float32Array(PLAY_DOG);
  const delay = Float32Array.from({ length: PLAY_DOG }, (_, d) => hash(d, 5) * 0.35);
  const offX = Float32Array.from({ length: PLAY_DOG }, (_, d) => hash(d, 11) - 0.5), offY = Float32Array.from({ length: PLAY_DOG }, (_, d) => hash(d, 13) - 1); // Wolke nur nach oben, nie unter den Boden
  const o = [0, 0];

  /** Hund in tx/ty über das gemeinsame putDog() aus chopper.js; gibt die Lage des Mauls zurück. */
  const placeDog = (q, face, tx, ty) => putDog(dog, q, { x: dogX, y: floor, size: DK, face, ox: DOG_MID, oy: 0 }, tx, ty, 0).mouth;
  /** Kind in tx/ty ab Index i; liefert nächsten Index und die Lage der Hand zum Hund. */
  const putKid = (f, q, ox, tx, ty, i, handSide) => {
    const M = kidPose(f, q);
    for (const d of f.pts) { skin(M, d, o); tx[i] = ox + K * o[0]; ty[i] = floor - K * o[1]; i++; }
    skin(M, f.hand[handSide], o);
    return { i, hand: [ox + K * o[0], floor - K * o[1]] };
  };

  // Fixe Endpunkte im Moment von Abwurf und Fang. Ein losgelassener Ball
  // darf dem zurückschwingenden Arm und dem abspringenden Hund nicht folgen.
  const release = [girl,boy].map((f,i)=>{
    const q=kidQ('throw',f.direction,i ? 2.3 : 0.4,i*H+RELEASE);
    const p=skin(kidPose(f,q),f.hand[i?'L':'R']);
    return [(i?boyX:girlX)+K*p[0],floor-K*p[1]];
  });
  const targets = [-1,1].map((face,half)=>placeDog(dogQ(CATCH, half*H + CATCH), face, sA, sB));

  let t0 = null;
  const behaviour = (T, tx, ty, sw) => {
    if (t0 === null && T) t0 = T;
    const t = T ? T - t0 : CATCH + 0.1, u = ((t % P) + P) % P;
    if (sw?.w && sw?.h) sw.scale = playScale(sw.w, sw.h);
    if (sw?.wt) sw.wt.set(light);
    const half = u < H ? 0 : 1, v = u - half * H;
    const face = half === 0 ? -1 : 1; // Chopper schaut zum werfenden Kind
    const dq = dogQ(v, u);
    const blush = ease(span(dq.jaw, 0, 0.26));
    for (const j of dog.tongue) {
      if (sw?.wt) sw.wt[j] += 0.31 * blush;
      if (sw?.col) {
        const c = j * 3;
        sw.col[c] = colors[c] + (255 - colors[c]) * blush;
        sw.col[c+1] = colors[c+1] + (93 - colors[c+1]) * blush;
        sw.col[c+2] = colors[c+2] + (153 - colors[c+2]) * blush;
      }
    }
    // Wende zum anderen Kind am Ende jeder Hälfte als lebendige Wolke (wie die 404)
    const tk = span(v, HOME, H);
    let mouth;
    if (tk <= 0) mouth = placeDog(dq, face, tx, ty);
    else {
      placeDog(dq, face, sA, sB);
      mouth = placeDog(dq, -face, sC, sD);
      for (let d = 0; d < PLAY_DOG; d++) {
        const e = ease(clamp01((tk - delay[d]) / 0.65)), a = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e;
        const mx = (sA[d] + sC[d]) / 2 + offX[d] * 0.5, my = (sB[d] + sD[d]) / 2 + offY[d] * 0.35;
        tx[d] = a * sA[d] + b * mx + c * sC[d]; ty[d] = a * sB[d] + b * my + c * sD[d];
      }
    }
    // Werfendes Kind dieser Hälfte, das andere winkt beim Fang
    const g = putKid(girl, kidQ(half === 0 ? 'throw' : 'wait', 1, 0.4, u), girlX, tx, ty, PLAY_DOG, 'R');
    const by = putKid(boy, kidQ(half === 1 ? 'throw' : 'wait', -1, 2.3, u), boyX, tx, ty, g.i, 'L');
    let i = by.i;
    const girlHand = g.hand, boyHand = by.hand;
    // Wurfobjekt: Ball (Mädchen) bzw. Frisbee (Junge); das jeweils andere liegt in der Hand seines Kindes
    const flight = (from, feetX, arc) => {
      if (v < RELEASE) return from;
      if (v < CATCH) {
        const a=release[half], b=targets[half], f=(v-RELEASE)/(CATCH-RELEASE);
        return [a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f - 4*arc*f*(1-f)];
      }
      if (v < DROP) return mouth;
      const ground = floor - 0.035;
      if (v < HOME) { const f = (v - DROP) / (HOME - DROP); const x = mouth[0] + (feetX - mouth[0]) * ease(f); const yy = f < 0.25 ? mouth[1] + (ground - mouth[1]) * (f / 0.25) ** 2 : ground - Math.abs(Math.sin((f - 0.25) / 0.75 * TAU)) * 0.06 * (1 - f) * arc / 0.5; return [x, yy]; }
      if (v < PICK) { const f = ease((v - HOME) / (PICK - HOME)); return [feetX + (from[0] - feetX) * f, ground + (from[1] - ground) * f]; }
      return from;
    };
    const ball = half === 0 ? flight(girlHand, girlX + 0.2, 0.27) : girlHand;
    const disc = half === 1 ? flight(boyHand, boyX - 0.2, 0.14) : boyHand;
    const r = 0.034;
    for (let b = 0; b < BALL; b++) {
      const a = b < 9 ? (b / 9) * TAU + 6 * w * u : b * 2.1, rr = b < 9 ? r : r * 0.35;
      tx[i] = ball[0] + Math.cos(a) * rr; ty[i] = ball[1] + Math.sin(a) * rr; i++;
    }
    const discFlying = half === 1 && v > RELEASE && v < CATCH, tilt = discFlying ? -0.25 * Math.sin(Math.PI * (v - RELEASE) / (CATCH - RELEASE)) : 0;
    for (let b = 0; b < DISC; b++) {
      const a = (b / DISC) * TAU, ex = Math.cos(a) * 0.075, ey = Math.sin(a) * 0.022;
      tx[i] = disc[0] + ex * Math.cos(tilt) - ey * Math.sin(tilt); ty[i] = disc[1] + ex * Math.sin(tilt) + ey * Math.cos(tilt); i++;
    }
  };
  return { count, colors, behaviour };
}
