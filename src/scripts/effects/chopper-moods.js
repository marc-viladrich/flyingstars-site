// Chopper in Stimmungen: derselbe Hund wie in chopper.js (Silhouette, Ohr, Schwanz, Propellermütze), hier mit Gefühl.
//   happy – Danke-Seite und Team-Kachel: wedelt, Propeller dreht, einmal je Schleife ein Rückwärtssalto
//   play  – Hochzeit („Kinder und Hunde willkommen“): ein Mädchen wirft einen Ball, ein Junge eine Frisbee; Chopper hebt
//           mit seinem Propeller ab, fängt in der Luft, landet und wendet sich zum anderen Kind (lebendige Wolke)
// Nahtlose Schleifen (Runde 6, Marc): jede Bewegung ist eine ganzzahlige Wiederholung der Schleifenlänge, Start- und
// Endbild sind identisch. Die Ohren schwingen bei Salto und Sprung nach, statt starr mitzudrehen.
// Koordinaten wie chopper.js (400 × 300 Rahmen). Bei reduzierter Bewegung (T = 0) zeigt jede Stimmung ein Standbild.
//
// Runde 7 vom 13.12.2026 (Marc: „wenn möglich ein ähnliches Rigging wie beim Rentier, auf ein ganz neues Level heben“):
// Die Spielszene hat geriggte, modellierte Figuren (chopper-play.js auf rig2d.js) statt Strichmännchen mit starr
// drehenden Armen. Jede Drohne hängt mit weichen Gewichten an bis zu drei Knochen. Die Kinder verlagern ihr Gewicht
// (Becken schiebt und kippt, die Füße bleiben stehen), werfen mit dem ganzen Körper, winken mit Ober- und Unterarm,
// hüpfen beim Fang; Haare, Rock und Haarwirbel schwingen verzögert nach (Nachlauf aus der eigenen Bewegung, damit die
// Schleife nahtlos bleibt). Chopper duckt sich, der Propeller dreht hoch, er hebt ab (Läufe paddeln, Ohren wehen nach),
// fängt in der Luft, sinkt, landet federnd, die Rute wedelt als Welle über drei Glieder. Binnenlinien leuchten ruhiger
// als die Silhouette (sw.wt je Drohne), die Augen tragen den einzigen hellen Kern.
import { gradientAt, hash } from './swarm.js';
import { chopperParts, CHOPPER_COUNT } from './chopper.js';
import { kidRig, kidPose, KID_DRONES, dogRig, dogPose, DOG_BLADE, DOG_HUB, DOG_MOUTH } from './chopper-play.js';
import { skin, apply } from './rig2d.js';

const S = (420 - 6) / 400, RW = Math.round(400 * S) + 6, RH = Math.round(300 * S) + 6;
const toN = (X, Y) => [(3 + X * S - RW / 2) * 2 / RW, (3 + Y * S - RH / 2) * 2 / RW];
const fromN = (x, y) => [((x * RW) / 2 + RW / 2 - 3) / S, ((y * RW) / 2 + RH / 2 - 3) / S];
const BLADE = 17;
const TAU = Math.PI * 2;

// Kinder und Dackel der Spielszene: geriggte Figuren aus chopper-play.js, gebaut erst mit der Spielszene (die Danke-Seite
// braucht nur den Hund). Mädchen links mit Bob, Schleife und Kleid, wirft den Ball mit dem rechten Arm; Junge rechts mit
// T-Shirt und Shorts, wirft die Frisbee mit dem linken Arm.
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
export const PLAY_BOX = { w: 2.44, h: 1.08 };
/** Maßstab des Schwarms (Anteil der kürzeren Bühnenseite je Einheit), damit PLAY_BOX in eine Bühne w × h passt. */
export const playScale = (w, h) => Math.min(w / PLAY_BOX.w, h / PLAY_BOX.h) / Math.min(w, h);
// Chopper ist in der Spielszene ein Dackel mit Rig (gleiche Drohnenzahl wie der Umriss aus chopper.js)
const DOG = CHOPPER_COUNT, PLAY_DOG = CHOPPER_COUNT;
export const MOOD_COUNT = { happy: DOG, play: PLAY_DOG + kidCount('girl') + kidCount('boy') + BALL + DISC };

const rot = (x, y, cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - cy; return [cx + dx * c - dy * s, cy + dx * s + dy * c]; };
const ease = (k) => k * k * (3 - 2 * k);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
/** Fortschritt 0..1 im Fenster [a, b] */
const span = (u, a, b) => clamp01((u - a) / (b - a));
/** weicher Hügel 0 → 1 → 0 im Fenster [a, b] mit Rampen der Länge r */
const hill = (u, a, b, r) => ease(span(u, a, a + r)) * (1 - ease(span(u, b - r, b)));

/** Kopf-Drohnen des Hundes (Kopf, Schnauze, Mütze), damit er ihn neigen kann. */
function headMask(body) {
  return body.map((q) => { const [X, Y] = fromN(q.x, q.y); return (X > 250 && Y < 146) || (X > 238 && Y < 96); });
}

/**
 * Setzt den Hund in tx/ty ab Index i. pose: Position, Größe, Blickrichtung, Ganzkörper-Drehung, Kopfneigung,
 * Schwanz-, Ohr- und Propellerwinkel. Gibt den nächsten freien Index und die Lage der Schnauze zurück.
 */
function putDog(p, mask, tx, ty, i, pose) {
  const { x = 0, y = 0, size = 0.78, face = 1, spin = 0, head = 0, tail = 0, ear = 0, blade = 0 } = pose;
  const [cx, cy] = toN(230, 160), [nx, ny] = toN(258, 132), [tbx, tby] = toN(116, 161), [ebx, eby] = toN(266, 78);
  const [pcx, pcy] = toN(294, 27), half = toN(352, 0)[0] - toN(294, 0)[0];
  const put = (qx, qy) => {
    const [rx, ry] = rot(qx, qy, cx, cy, spin);
    tx[i] = x + (rx - cx) * size * face; ty[i] = y + (ry - cy) * size; i++;
  };
  const headRot = (qx, qy) => rot(qx, qy, nx, ny, head);
  p.body.forEach((q, k) => mask[k] ? put(...headRot(q.x, q.y)) : put(q.x, q.y));
  for (const q of p.ear) put(...headRot(...rot(q.x, q.y, ebx, eby, ear)));
  for (const q of p.tail) put(...rot(q.x, q.y, tbx, tby, tail));
  for (let b = 0; b < 2; b++) {
    const ang = blade + b * Math.PI;
    for (let k = 1; k <= BLADE; k++) { const u = k / BLADE; put(...headRot(pcx + Math.cos(ang) * half * u, pcy + Math.sin(ang) * half * u * 0.12)); }
  }
  const [mx0, my0] = headRot(...toN(376, 132));
  const [mx, my] = rot(mx0, my0, cx, cy, spin);
  return { i, mouth: [x + (mx - cx) * size * face, y + (my - cy) * size] };
}

/** Farben je Drohne in derselben Reihenfolge wie putDog. */
function dogColors(p, out, i) {
  for (const q of [...p.body, ...p.ear, ...p.tail]) out.set(gradientAt((q.x + 0.9) / 1.8), 3 * i++);
  for (let k = 0; k < BLADE * 2; k++) out.set([150, 245, 250], 3 * i++);
  return i;
}

// ---------- happy: eine Schleife von 5 s mit einem Salto ----------
const HAPPY = 5;
function happyPose(t) {
  const w = TAU / HAPPY, u = ((t % HAPPY) + HAPPY) % HAPPY;
  const s = span(u, 1.2, 2.5), inFlip = s > 0 && s < 1;
  const flip = -TAU * ease(s);
  const lift = Math.sin(Math.PI * s) ** 2;                 // Absprung und Landung ohne Ruck
  const crouch = hill(u, 0.85, 1.35, 0.25) + hill(u, 2.4, 2.9, 0.2);
  const vel = 6 * s * (1 - s);                             // Drehgeschwindigkeit des Saltos
  const after = span(u, 2.5, 3.6);                          // Nachschwingen nach der Landung
  const ear = 0.16 * Math.sin(4 * w * u) + 0.55 * vel + (after > 0 && after < 1 ? 0.3 * Math.sin(TAU * 2 * after) * (1 - after) ** 2 : 0);
  return {
    x: 0, y: 0.04 + 0.022 * Math.sin(2 * w * u) - 0.34 * lift + 0.03 * crouch, size: 0.8, spin: flip,
    head: 0.06 * Math.sin(2 * w * u) - 0.12 * crouch, tail: 0.55 * Math.sin(13 * w * u), ear,
    blade: (14 * Math.PI / HAPPY) * u + 4 * Math.PI * ease(s), inFlip,
  };
}

/**
 * Stimmung als Formation für Swarm.follow(). Liefert { count, colors, behaviour }.
 * @param {'happy'|'play'} mood
 */
export async function chopperMood(mood) {
  const p = await chopperParts();
  const mask = headMask(p.body);
  const count = MOOD_COUNT[mood];
  const colors = new Uint8Array(count * 3);
  let ci = dogColors(p, colors, 0);
  if (mood === 'happy') {
    let t0 = null;
    const behaviour = (T, tx, ty) => {
      if (t0 === null && T) t0 = T;
      putDog(p, mask, tx, ty, 0, happyPose(T ? T - t0 : 0));
    };
    return { count, colors, behaviour };
  }

  return playScene(count, colors);
}

/** Kurz abgeben, damit der Bau der drei Figuren (je einige 10 ms) keine lange Aufgabe am Stück wird. */
const idle = () => new Promise((r) => setTimeout(r, 0));

// ---------- play: 12,4 s, erst wirft das Mädchen (Ball), dann der Junge (Frisbee) ----------
const P = 12.4, H = P / 2, w = TAU / P;
// Abstand Kind ↔ Chopper (Runde 10b, Marc: „Die Kinder brauchen nur etwas mehr Abstand zu Chopper“): Chopper steht mittig,
// die Kinder bei ±0,83. Wächter: scripts/chopper-play.test.mjs (Mindestabstand über die ganze Schleife).
const K = 0.86, DK = 0.755, floor = 0.5, girlX = -0.84, boyX = 0.82, dogX = -0.01, DOG_MID = 0.112;
const RELEASE = 0.85, CATCH = 2.15, DROP = 3.4, HOME = 4.6, PICK = 5.2;
/** Nachlauf: Haare, Rock und Wirbel folgen der Bewegung um LAG Sekunden verzögert. */
const LAG = 0.16;

/** Antrieb eines Kindes (ohne Nachschwingen). role: 'throw' | 'wait'; side: Richtung zum Hund (+1 Mädchen, −1 Junge). */
function kidDrive(role, side, ph, u) {
  const v = ((u % H) + H) % H, out = side; // Arm zum Hund ist bei beiden der „äußere“ Arm zur Bühnenmitte
  // Gewicht verlagern: Becken schiebt und kippt langsam, Oberkörper gleicht aus, Kopf neigt sich
  const sway = Math.sin(2 * w * u + ph), q = {
    shift: 0.013 * sway, tilt: -0.05 * sway, lean: 0.03 * sway, head: 0.05 * Math.sin(4 * w * u + ph * 1.7) - 0.02 * sway,
    hop: 0, sink: 0, arm: { L: { s: 0.04 * Math.sin(2 * w * u + ph + 1), e: 0.12 }, R: { s: 0.04 * Math.sin(2 * w * u + ph + 2), e: 0.12 } },
  };
  const toDog = side > 0 ? 'R' : 'L', free = side > 0 ? 'L' : 'R';
  if (role === 'throw') {
    // Wurf von unten: ausholen (Arm zum Körper), nach außen oben schwingen (Abwurf bei 0,85 s), ausschwingen, zurück
    const s = v < 0.6 ? -0.55 * ease(v / 0.6) : v < RELEASE ? -0.55 + 2.02 * ease((v - 0.6) / (RELEASE - 0.6)) : v < 1.7 ? 1.47 * (1 - ease((v - RELEASE) / (1.7 - RELEASE))) : 0;
    const e = v < 0.6 ? 0.12 + 0.35 * ease(v / 0.6) : v < RELEASE ? 0.47 - 0.45 * ease((v - 0.6) / (RELEASE - 0.6)) : 0.02 + 0.1 * ease(span(v, RELEASE, 1.7));
    q.arm[toDog] = { s, e };
    // der ganze Körper wirft mit: Gewicht nach vorn, Oberkörper neigt sich zum Hund, freier Arm schwingt gegen
    const push = hill(v, 0.35, 1.35, 0.35);
    q.shift += side * 0.022 * push; q.tilt += -side * 0.05 * push; q.lean += -side * 0.07 * push; q.head += -side * 0.06 * push;
    q.arm[free].s += 0.35 * push;
    // Freude beim Fang: beide Arme offen nach außen hoch (deutlich Luft zu den Haaren)
    const joy = hill(v, 2.2, 3.3, 0.3);
    q.arm[toDog].s += 1.32 * joy; q.arm[free].s += 1.32 * joy; q.arm[toDog].e += 0.24 * joy; q.arm[free].e += 0.24 * joy;
    q.hop += 0.03 * joy * Math.abs(Math.sin(10 * w * u));
    // Ball aufheben: in die Knie, Arm zum Boden
    const pick = hill(v, HOME - 0.3, PICK + 0.4, 0.3);
    q.sink -= 0.03 * pick; q.lean += -side * 0.06 * pick; q.arm[toDog].s -= 0.25 * pick;
  } else {
    // Winken und Hüpfen beim Fang: Oberarm frei seitlich unter den Haaren, Unterarm winkt fröhlich nach oben
    const c = hill(v, 1.75, 3.95, 0.4), wave = Math.sin(18 * w * u);
    q.arm[free] = { s: q.arm[free].s + 1.28 * c, e: 0.12 + c * (0.44 + 0.22 * wave) };
    q.hop = 0.045 * c * Math.abs(Math.sin(10 * w * u));
    q.head += 0.06 * c * Math.sin(10 * w * u);
    q.lean += side * 0.04 * c;
  }
  return q;
}
/** Pose eines Kindes mit Nachschwingen von Haaren, Rock und Wirbel. */
function kidQ(role, side, ph, u) {
  const q = kidDrive(role, side, ph, u), p = kidDrive(role, side, ph, u - LAG), pp = kidDrive(role, side, ph, u - 2 * LAG);
  const ang = (r) => r.tilt + r.lean + r.head, hx = (r) => r.shift + 0.4 * (r.tilt + r.lean), hy = (r) => r.hop + r.sink;
  // Haare: hängen der Kopfbewegung nach (seitlich und Drehung), fliegen beim Fallen nach außen
  const lagX = 7 * (hx(p) - hx(q)) + 3 * (hx(pp) - hx(p)), lagA = 0.9 * (ang(p) - ang(q)), vy = (hy(q) - hy(p)) / LAG;
  q.hair = { L: lagX + lagA + 1.2 * Math.min(0, vy), R: lagX + lagA - 1.2 * Math.min(0, vy) };
  q.tuft = -2.4 * (hx(p) - hx(q)) + 1.2 * (ang(p) - ang(q));
  // Rock: pendelt dem Becken nach und bauscht sich beim Hüpfen
  q.skirt = 5 * (p.shift - q.shift) + 0.6 * (p.tilt - q.tilt);
  q.flare = 1 + 0.12 * Math.abs(vy);
  return q;
}

/** Dackel: Pose in Hälfte v (Zeit u für Dauerbewegungen). */
function dogDrive(v, u) {
  const crouch = hill(v, 0.95, 1.45, 0.22);
  const up = ease(span(v, 1.3, 2.12)), down = ease(span(v, 2.35, 3.05)), lift = up * (1 - down);
  const land = hill(v, 3.0, 3.4, 0.14);
  const y = 0.42 * lift + 0.012 * lift * Math.sin(16 * w * u);
  return { crouch, lift, land, y };
}
function dogQ(v, u) {
  const d = dogDrive(v, u), b = dogDrive(v - 0.06, u - 0.06), c = dogDrive(v - 0.14, u - 0.14);
  const vy = (d.y - b.y) / 0.06, vyLate = (b.y - c.y) / 0.08;
  const excite = hill(v, 2.1, 4.4, 0.4), fly = d.lift;
  const wag = 24 * w * u, amp = 0.2 + 0.15 * excite + 0.07 * fly;
  const paddle = Math.sin(30 * w * u);
  const settle = v > 3.0 && v < 4.2 ? Math.sin(TAU * 2.6 * (v - 3.0)) * Math.exp(-3 * (v - 3.0)) : 0;
  const flutter = fly * 0.14 * Math.sin(18 * w * u);
  return {
    y: d.y, squash: 1 - 0.06 * d.crouch - 0.08 * d.land,
    a: 0.15 * hill(v, 1.2, 2.05, 0.35) - 0.1 * hill(v, 2.3, 3.05, 0.3) + 0.015 * Math.sin(2 * w * u),
    spine: 0.05 * fly - 0.03 * d.crouch,
    neck: 0.07 * hill(v, 0.5, 2.0, 0.4) - 0.05 * d.crouch,
    head: 0.12 * hill(v, 0.5, 2.0, 0.4) - 0.14 * hill(v, 2.05, 2.45, 0.12) + 0.08 * hill(v, 2.4, 3.4, 0.2) + 0.04 * Math.sin(4 * w * u),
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

async function playScene(count, colors) {
  const girl = kidRig('girl'); await idle();
  const boy = kidRig('boy'); await idle();
  const dog = dogRig();
  // Farben und Licht je Drohne in der Reihenfolge des Verhaltens: Hund (Kontur, Propeller), Mädchen, Junge, Ball, Frisbee
  const light = new Float32Array(count);
  let ci = 0;
  for (const q of dog.pts) {
    const col = q.tag === 'eye' ? [255, 250, 240] : q.tag === 'stem' ? [150, 245, 250] : q.tag === 'collar' || q.tag === 'charm' ? [255, 204, 96] : gradientAt((q.x + 0.42) / 1.0);
    colors.set(col, 3 * ci); light[ci++] = q.light;
  }
  for (let k = 0; k < 2 * DOG_BLADE; k++) { colors.set([150, 245, 250], 3 * ci); light[ci++] = 0.92; }
  for (const f of [girl, boy]) for (const q of f.pts) { colors.set(q.tag === 'hair' ? f.hairColor : KID_COLOR[q.tag](q), 3 * ci); light[ci++] = q.light; }
  for (let b = 0; b < BALL + DISC; b++) { colors.set([255, 236, 190], 3 * ci); light[ci++] = 1; }

  const sA = new Float32Array(PLAY_DOG), sB = new Float32Array(PLAY_DOG), sC = new Float32Array(PLAY_DOG), sD = new Float32Array(PLAY_DOG);
  const delay = Float32Array.from({ length: PLAY_DOG }, (_, d) => hash(d, 5) * 0.35);
  const offX = Float32Array.from({ length: PLAY_DOG }, (_, d) => hash(d, 11) - 0.5), offY = Float32Array.from({ length: PLAY_DOG }, (_, d) => hash(d, 13) - 1); // Wolke nur nach oben, nie unter den Boden
  const o = [0, 0];

  /** Hund in tx/ty: Kontur, dann Propeller. Gibt die Lage des Mauls zurück. */
  const putDog = (q, face, tx, ty) => {
    const M = dogPose(q), X = (x) => dogX + face * DK * (x - DOG_MID), Y = (y) => floor - DK * y;
    let i = 0;
    for (const d of dog.pts) { skin(M, d, o); tx[i] = X(o[0]); ty[i] = Y(o[1]); i++; }
    const half = 0.18;
    for (let b = 0; b < 2; b++) {
      const ang = q.blade + b * Math.PI;
      for (let k = 1; k <= DOG_BLADE; k++) {
        const r = (k / DOG_BLADE) * half, [hx, hy] = apply(M.head, DOG_HUB[0] + Math.cos(ang) * r, DOG_HUB[1] + Math.sin(ang) * r * 0.14);
        tx[i] = X(hx); ty[i] = Y(hy); i++;
      }
    }
    const [mx, my] = apply(M.head, ...DOG_MOUTH);
    return [X(mx), Y(my)];
  };
  /** Kind in tx/ty ab Index i; liefert nächsten Index und die Lage der Hand zum Hund. */
  const putKid = (f, q, ox, tx, ty, i, handSide) => {
    const M = kidPose(f, q);
    for (const d of f.pts) { skin(M, d, o); tx[i] = ox + K * o[0]; ty[i] = floor - K * o[1]; i++; }
    skin(M, f.hand[handSide], o);
    return { i, hand: [ox + K * o[0], floor - K * o[1]] };
  };

  let t0 = null;
  const behaviour = (T, tx, ty, sw) => {
    if (t0 === null && T) t0 = T;
    const t = T ? T - t0 : CATCH + 0.1, u = ((t % P) + P) % P;
    if (sw?.w && sw?.h) sw.scale = playScale(sw.w, sw.h);
    if (sw?.wt) sw.wt.set(light);
    const half = u < H ? 0 : 1, v = u - half * H;
    const face = half === 0 ? -1 : 1; // Chopper schaut zum werfenden Kind
    const dq = dogQ(v, u);
    // Wende zum anderen Kind am Ende jeder Hälfte als lebendige Wolke (wie die 404)
    const tk = span(v, HOME, H);
    let mouth;
    if (tk <= 0) mouth = putDog(dq, face, tx, ty);
    else {
      putDog(dq, face, sA, sB);
      mouth = putDog(dq, -face, sC, sD);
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
      if (v < CATCH) { const f = ease((v - RELEASE) / (CATCH - RELEASE)); return [from[0] + (mouth[0] - from[0]) * f, from[1] + (mouth[1] - from[1]) * f - Math.sin(Math.PI * f) * arc]; }
      if (v < DROP) return mouth;
      const ground = floor - 0.035;
      if (v < HOME) { const f = (v - DROP) / (HOME - DROP); const x = mouth[0] + (feetX - mouth[0]) * ease(f); const yy = f < 0.25 ? mouth[1] + (ground - mouth[1]) * (f / 0.25) ** 2 : ground - Math.abs(Math.sin((f - 0.25) / 0.75 * TAU)) * 0.06 * (1 - f) * arc / 0.5; return [x, yy]; }
      if (v < PICK) { const f = ease((v - HOME) / (PICK - HOME)); return [feetX + (from[0] - feetX) * f, ground + (from[1] - ground) * f]; }
      return from;
    };
    const ball = half === 0 ? flight(girlHand, girlX + 0.24, 0.45) : girlHand;
    const disc = half === 1 ? flight(boyHand, boyX - 0.24, 0.24) : boyHand;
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
