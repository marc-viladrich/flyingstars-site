// Riesenrad — architektonisches 3D-Riesenrad mit Doppelring, 12 schwerkraft-aufrechten Gondeln und Lichterspiel (ab 500 Drohnen, CAP = 640).
// Gebaut als luftiges, monumentales 3D-Linienskelett (kit.js) mit proportionaler Bogenlängen-Verteilung:
// weit gespreizte A-Rahmen-Stützen mit Promenade, vorderer und hinterer Felgenring in z = ±0,14 mit 12 klaren
// Radialspeichen je Seite, leuchtender Nabenstern und 12 hängende Passagiergondeln.
// Physikalische Echtheit: Während sich das Rad gleichmäßig dreht, kreist jeder Gondel-Aufhängungspunkt exakt mit der
// Felge, während jede Gondelkabine unter Schwerkraft dauerhaft senkrecht aufrecht hängt.
//
//   ferrisWheel3d:    Ruhige, erhabene Drehung in 3/4-Ansicht mit laufenden Cyan-/Violett-/Bernstein-Lichtwellen.
//   ferrisWheelStory: 3 Akte — A-Rahmen & Felgen erstrahlen → Rad dreht an mit aufrechten Gondeln →
//                     volles Festival-Lichterspiel mit gegenläufigen Doppel-Lichtwellen.
import { TAU, GOLD, WARM, ORANGE, CYAN, VIOLET, DIAMOND, mix, smooth, yaw, roll, pitch, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 640;
const lerp = (a, b, u) => a + (b - a) * u;

const lineLen = (l) => {
  const pts = Array.isArray(l) ? l : l.pts;
  const closed = !Array.isArray(l) && l.closed;
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], (pts[i][2] || 0) - (pts[i - 1][2] || 0));
  if (closed && pts.length > 1) L += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1], (pts[0][2] || 0) - (pts[pts.length - 1][2] || 0));
  return L;
};
const partsLen = (parts) => parts.reduce((s, p) => s + (p.lines ? p.lines.reduce((a, l) => a + lineLen(l) * (p.w ?? 1), 0) : 0), 0);

// ---------------------------------------------------------------------------------------------------------------------
// Bauplan: Riesenrad im eigenen Rahmen (Nabe bei y = +0,08, Radius R = 0,78, Bodenpromenade bei y = -0,90)
// ---------------------------------------------------------------------------------------------------------------------
const HUB_Y = 0.10;
const WHEEL_R = 0.76;
const INNER_R = 0.49;
const HUB_R = 0.145;
const RIM_Z = 0.14;
const GROUND_Y = -0.84;
const SPOKES = 12;
const WHEEL_W = 0.24; // rad/s (~26 s je Umdrehung — ruhig, würdevoll, absolut fliegbar)
const VIEW_YAW = 0.36;
const VIEW_PITCH = 0.11;

const circleXY = (cy, r, z, k = 60) => ({
  pts: Array.from({ length: k }, (_, i) => {
    const a = (i / k) * TAU;
    return [Math.cos(a) * r, cy + Math.sin(a) * r, z];
  }),
  closed: true,
});

/** Architektonischer 3D-A-Rahmen + weit gespannte Festival-Promenade am Boden. */
function frameParts() {
  const footX = 0.66, footZ = 0.28, bearZ = 0.24;
  const braceY = -0.46, braceU = (braceY - GROUND_Y) / (HUB_Y - GROUND_Y);
  const braceX = footX * (1 - braceU), braceZ = lerp(footZ, bearZ, braceU);

  const legs = [];
  for (const sz of [-1, 1]) {
    legs.push(
      [[-footX, GROUND_Y, sz * footZ], [0, HUB_Y, sz * bearZ]],
      [[footX, GROUND_Y, sz * footZ], [0, HUB_Y, sz * bearZ]],
      [[-braceX, braceY, sz * braceZ], [braceX, braceY, sz * braceZ]],
    );
  }
  // Tiefe Querstreben an den Füßen (Lagerkappen sitzen bei z = ±0,24 klar außerhalb der Radnabe z = ±0,18!)
  const struts = [
    [[-footX, GROUND_Y, -footZ], [-footX, GROUND_Y, footZ]],
    [[footX, GROUND_Y, -footZ], [footX, GROUND_Y, footZ]],
    [[0, HUB_Y, -bearZ], [0, HUB_Y, -RIM_Z - 0.04]],
    [[0, HUB_Y, RIM_Z + 0.07], [0, HUB_Y, bearZ]],
  ];

  // Breite, elegante Festival-Promenade + Einstiegsbogen direkt unter der Radachse
  const deckX = 1.28, deckZ = 0.28;
  const base = [
    [[-deckX, GROUND_Y, deckZ], [deckX, GROUND_Y, deckZ]],
    [[-deckX, GROUND_Y, -deckZ], [deckX, GROUND_Y, -deckZ]],
    [[-deckX, GROUND_Y, -deckZ], [-deckX, GROUND_Y, deckZ]],
    [[deckX, GROUND_Y, -deckZ], [deckX, GROUND_Y, deckZ]],
  ];
  // Einstiegsbogen direkt unter der Radachse
  const portal = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * Math.PI;
    return [Math.cos(a) * 0.24, GROUND_Y + Math.sin(a) * 0.14, deckZ];
  });

  return [
    curves('aframe', [...legs, ...struts], { w: 1.05 }),
    curves('base', [...base, portal], { w: 0.88 }),
  ];
}

/** Rotierendes Doppelrad: vorderer & hinterer Felgenring (z = ±0,14), innerer Spannring, 12 Speichen je Seite & Nabenstern. */
function wheelParts() {
  const frontRim = circleXY(HUB_Y, WHEEL_R, RIM_Z, 72);
  const rearRim = circleXY(HUB_Y, WHEEL_R, -RIM_Z, 72);
  const innerRing = circleXY(HUB_Y, INNER_R, 0, 52);

  const spokes = [];
  for (let i = 0; i < SPOKES; i++) {
    const a = (i / SPOKES) * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    spokes.push(
      [[ca * HUB_R, HUB_Y + sa * HUB_R, RIM_Z], [ca * WHEEL_R, HUB_Y + sa * WHEEL_R, RIM_Z]],
      [[ca * HUB_R, HUB_Y + sa * HUB_R, -RIM_Z], [ca * WHEEL_R, HUB_Y + sa * WHEEL_R, -RIM_Z]],
    );
  }

  // Leuchtender 6-zackiger Nabenstern auf der Vorderseite + zwei Nabenringe
  const starPts = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * TAU + Math.PI / 2;
    const r = i % 2 === 0 ? HUB_R : HUB_R * 0.45;
    return [Math.cos(a) * r, HUB_Y + Math.sin(a) * r, RIM_Z + 0.025];
  });
  const hubFront = circleXY(HUB_Y, HUB_R, RIM_Z, 24);
  const hubRear = circleXY(HUB_Y, HUB_R, -RIM_Z, 24);

  return [
    curves('rimFront', [frontRim], { w: 1.18 }),
    curves('rimRear', [rearRim], { w: 1.08 }),
    curves('innerRing', [innerRing], { w: 0.85 }),
    curves('spoke', spokes, { w: 0.92 }),
    curves('hub', [hubFront, hubRear, { pts: starPts, closed: true }], { w: 1.05 }),
    spot('hubCore', [0, HUB_Y, RIM_Z + 0.04], 1, 0.022),
  ];
}

/**
 * Schwerkraft-aufrechte Gondel-Vorlage (8 sauber beabstandete Drohnen je Gondel, relativ zum Aufhängepunkt (0, 0, 0)):
 * 1 Aufhängepunkt am Querbolzen + 7 gleichmäßig verteilte Punkte entlang der abgerundeten Laternen-Kabine.
 */
const GONDOLA_LOCAL = (() => {
  const pts = [{ p: [0, 0, 0], kind: 'hanger' }];
  // Abgerundete Kabinensilhouette (hängt senkrecht unter dem Bolzen: Dach bei y = -0,054, Boden bei y = -0,152)
  const rx = 0.070, ry = 0.049, cy = -0.103;
  const N = 7;
  for (let i = 0; i < N; i++) {
    const a = Math.PI / 2 + (i / N) * TAU;
    const x = Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    // Leichte 3D-Wölbung der Kabinenkontur für plastische Tiefe in 3/4-Ansicht
    const z = (i % 2 === 0 ? 1 : -1) * 0.028 * Math.abs(Math.cos(a));
    pts.push({ p: [x, y, z], kind: Math.sin(a) > 0.25 ? 'roof' : 'cabin' });
  }
  return pts;
})();

/** Sanfter zyklischer Festival-Farbverlauf Cyan → Violett → Bernstein/Gold → Cyan. */
const AMBER = mix(GOLD, ORANGE, 0.38);
function festivalWave(u) {
  const f = ((u % 1) + 1) % 1;
  if (f < 1 / 3) return mix(CYAN, VIOLET, smooth(f * 3));
  if (f < 2 / 3) return mix(VIOLET, AMBER, smooth((f - 1 / 3) * 3));
  return mix(AMBER, CYAN, smooth((f - 2 / 3) * 3));
}

/** Gegenläufiger Gold-Violett-Cyan-Festverlauf für die hintere Felge im Story-Finale. */
function counterWave(u) {
  const f = ((u % 1) + 1) % 1;
  if (f < 0.5) return mix(GOLD, ORANGE, smooth(f * 2));
  return mix(ORANGE, GOLD, smooth((f - 0.5) * 2));
}

function wheelBaseColor(tag, ang) {
  if (tag === 'hub' || tag === 'hubCore') return GOLD;
  if (tag === 'rimFront') return festivalWave(ang / TAU * 2);
  if (tag === 'rimRear') return festivalWave(ang / TAU * 2 + 0.35);
  if (tag === 'innerRing') return mix(CYAN, GOLD, 0.45);
  return mix(GOLD, WARM, 0.28);
}

/** Baut das komplette 3D-Riesenrad-Modell mit exakter Bogenlängen-Verteilung auf k Drohnen. */
function buildModel(k) {
  const fParts = frameParts();
  const wParts = wheelParts();
  const nGonTotal = SPOKES * GONDOLA_LOCAL.length; // 12 × 8 = 96 Gondeldrohnen
  const [nFrame, nWheel] = share(k - nGonTotal, [partsLen(fParts), partsLen(wParts)]);

  const mFrame = assemble(fParts, nFrame);
  const mWheel = assemble(wParts, nWheel);
  const wheelAng = mWheel.pts.map((p) => Math.atan2(p[1] - HUB_Y, p[0]));

  const O_WH = nFrame;
  const O_GO = O_WH + nWheel;
  const G_LEN = GONDOLA_LOCAL.length;

  const gondolas = [];
  for (let g = 0; g < SPOKES; g++) {
    const a0 = (g / SPOKES) * TAU;
    for (let q = 0; q < G_LEN; q++) {
      gondolas.push({ g, a0, local: GONDOLA_LOCAL[q].p, kind: GONDOLA_LOCAL[q].kind });
    }
  }

  const cols = [
    ...mFrame.pts.map((_, i) => (mFrame.tags[i] === 'base' ? mix(GOLD, ORANGE, 0.28) : mix(GOLD, WARM, 0.3))),
    ...mWheel.pts.map((_, i) => wheelBaseColor(mWheel.tags[i], wheelAng[i])),
    ...gondolas.map((gd) => (gd.kind === 'hanger' ? DIAMOND : gd.kind === 'roof' ? GOLD : mix(GOLD, ORANGE, 0.32))),
  ];

  return { mFrame, mWheel, wheelAng, gondolas, O_WH, O_GO, G_LEN, cols };
}

/** Berechnet die 3D-Position von Drohne j bei Radwinkel theta und Kameraschwenk viewYaw. */
function wheelPose(m, j, theta, viewYaw, o) {
  const { mFrame, mWheel, gondolas, O_WH, O_GO } = m;
  if (j < O_WH) {
    const p = mFrame.pts[j];
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
  } else if (j < O_GO) {
    const p = mWheel.pts[j - O_WH];
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    roll(o, theta, 0, HUB_Y);
  } else {
    // Schwerkraft-aufrechte Gondel: Aufhängepunkt kreist mit dem Rad, Kabine bleibt exakt lotrecht!
    const gd = gondolas[j - O_GO];
    const a = gd.a0 + theta;
    const px = Math.cos(a) * WHEEL_R;
    const py = HUB_Y + Math.sin(a) * WHEEL_R;
    o[0] = px + gd.local[0];
    o[1] = py + gd.local[1];
    o[2] = gd.local[2];
  }
  yaw(o, viewYaw);
  pitch(o, VIEW_PITCH);
  return o;
}

/** Baut die benannten starren Teile: Rahmen, Rad + je eine eigene starre Gruppe pro Gondel (0 Residuum!). */
function wheelPartsList(m, lit, rest) {
  const parts = [
    part('rahmen', lit.slice(0, m.O_WH), { rigid: true }),
    part('rad', lit.slice(m.O_WH, m.O_GO), { rigid: true }),
  ];
  for (let g = 0; g < SPOKES; g++) {
    const start = m.O_GO + g * m.G_LEN;
    parts.push(part(`gondel${g}`, lit.slice(start, start + m.G_LEN), { rigid: true }));
  }
  if (rest.length) parts.push(part('reserve', rest, { rigid: true }));
  return parts;
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Erhabenes 3D-Riesenrad in gleichmäßiger Drehung mit buntem Felgen-Lauflicht
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 14;

function ferrisWheel3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const { mFrame, mWheel, wheelAng, gondolas, O_WH, O_GO, cols } = m;

  // Rein periodische, gleichmäßige Drehung + sanfter 3/4-Schwenk (ohne Anfangsknick → 0 Finten!)
  const yawAt = (t) => VIEW_YAW + 0.16 * Math.sin((t * TAU) / 18);
  const pose = (j, t, o) => wheelPose(m, j, WHEEL_W * t, yawAt(t), o);

  const shade = (j, t, o) => {
    if (j < O_WH) {
      const p = mFrame.pts[j];
      const glow = 0.92 + 0.22 * Math.sin(t * 1.4 + p[0] * 2.2);
      o[3] = glow;
      return;
    }
    if (j < O_GO) {
      const idx = j - O_WH, tag = mWheel.tags[idx], a = wheelAng[idx];
      if (tag === 'rimFront' || tag === 'rimRear') {
        const dir = tag === 'rimFront' ? 1 : -0.75;
        const phase = (a / TAU) * 2 - dir * t * 0.28;
        const c = festivalWave(phase);
        o[4] = c[0]; o[5] = c[1]; o[6] = c[2];
        const crest = Math.pow(0.5 + 0.5 * Math.cos(phase * TAU * 2), 3);
        o[3] = 0.96 + 0.52 * crest;
        return;
      }
      if (tag === 'hubCore') { o[3] = 1.45 + 0.25 * Math.sin(t * 2.8); return; }
      if (tag === 'hub') { o[3] = 1.2 + 0.22 * Math.sin(t * 2.1 + a * 3); return; }
      if (tag === 'innerRing') {
        const wave = Math.pow(0.5 + 0.5 * Math.cos(a * 3 + t * 2.2), 2);
        o[3] = 0.94 + 0.42 * wave;
        return;
      }
      // Speichen: sanftes radiales Lichtlaufen von der Nabe nach außen
      const p = mWheel.pts[idx];
      const r = Math.hypot(p[0], p[1] - HUB_Y) / WHEEL_R;
      const pulse = Math.exp(-((((r - ((t * 0.45) % 1.3 - 0.15)) / 0.14) ** 2)));
      o[3] = 0.92 + 0.36 * pulse;
      return;
    }
    const gd = gondolas[j - O_GO];
    o[3] = gd.kind === 'hanger' ? 1.05 : 1.18 + 0.22 * Math.sin(t * 1.9 + gd.g * 0.8);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.5, 7.0, 10.5, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  return {
    beats: [{
      ...act(wheelPartsList(m, litPts, rest), {
        caption: caption || 'Beleuchtetes 3D-Riesenrad im Festglanz',
        hold: HOLD_3D,
        live: (b, j, t, o) => {
          if (j >= k) { o[3] = 0; return; }
          pose(j, t, o);
          shade(j, t, o);
        },
      }),
      fitPts,
      drones: k,
      shimmer: false,
    }],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D+ Story (3 Akte): Architektur erstrahlt → graziöse Drehung mit aufrechten Gondeln → Festival-Doppelwellen
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_B0 = 4.8;
const HOLD_B1 = 5.8;
const HOLD_B2 = 6.2;

function ferrisWheelStory(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const { mFrame, mWheel, wheelAng, gondolas, O_WH, O_GO, cols } = m;

  const atAngle = (theta) => Array.from({ length: k }, (_, j) => [...wheelPose(m, j, theta, VIEW_YAW, [0, 0, 0]), ...cols[j]]);
  const lit0 = atAngle(0);
  const theta1End = WHEEL_W * HOLD_B1;
  const lit2 = atAngle(theta1End);
  const rest = n > k ? reserve(n - k, lit0) : [];

  const fitPts = [0, 0.5, 1.0, 1.5, 2.0, 2.5].flatMap((a) => atAngle(a).map((p) => p.slice(0, 3))).filter((_, i) => i % 3 === 0);

  // Akt 0: Rad ruht (keine Bewegung → 0 Finten), Stützen & Felgen erstrahlen in ruhiger Licht-Choreografie
  const shadeBeat0 = (j, t, o) => {
    if (j < O_WH) {
      const p = mFrame.pts[j];
      const h = (p[1] - GROUND_Y) / (HUB_Y - GROUND_Y); // 0 unten → 1 an der Nabe
      const on = smooth((t - 0.15 - h * 1.3) / 0.85);
      o[3] = 0.22 + 0.88 * on;
      return;
    }
    if (j < O_GO) {
      const idx = j - O_WH, tag = mWheel.tags[idx], a = wheelAng[idx];
      // Umlaufendes Einschalten ab oben (π/2) im Uhrzeigersinn über beide Felgen
      const u = ((Math.PI / 2 - a) / TAU + 2) % 1;
      if (tag === 'rimFront' || tag === 'rimRear') {
        const on = smooth((t - 1.3 - u * 1.9) / 0.65);
        const head = Math.exp(-(((t - 1.45 - u * 1.9) / 0.28) ** 2));
        o[3] = 0.22 + 0.82 * on + 0.52 * head;
        return;
      }
      if (tag === 'hub' || tag === 'hubCore') {
        const on = smooth((t - 2.6) / 1.0);
        o[3] = 0.24 + 1.15 * on;
        return;
      }
      const on = smooth((t - 1.8 - u * 1.4) / 0.7);
      o[3] = 0.22 + 0.78 * on;
      return;
    }
    // Gondeln erwachen warm kurz vor dem Anfahren
    const gd = gondolas[j - O_GO];
    const on = smooth((t - 3.1 - (gd.g / SPOKES) * 0.9) / 0.65);
    o[3] = 0.22 + 0.96 * on;
  };

  // Akt 1: Gleichmäßige, stolze Drehung (rein periodisch für alle t → 0 Finten!) mit warm leuchtenden Gondeln
  const shadeBeat1 = (j, t, o) => {
    if (j < O_WH) { o[3] = 0.98; return; }
    if (j < O_GO) {
      const idx = j - O_WH, tag = mWheel.tags[idx], a = wheelAng[idx];
      if (tag === 'rimFront' || tag === 'rimRear') {
        const phase = (a / TAU) * 2 - t * 0.24;
        const c = festivalWave(phase);
        o[4] = c[0]; o[5] = c[1]; o[6] = c[2];
        o[3] = 1.0 + 0.38 * Math.pow(0.5 + 0.5 * Math.cos(phase * TAU * 2), 2);
        return;
      }
      if (tag === 'hubCore') { o[3] = 1.4; return; }
      if (tag === 'hub') { o[3] = 1.18 + 0.2 * Math.sin(t * 2.0 + a * 3); return; }
      o[3] = 0.98;
      return;
    }
    const gd = gondolas[j - O_GO];
    o[3] = gd.kind === 'hanger' ? 1.05 : 1.24 + 0.22 * Math.sin(t * 2.2 + gd.g * 0.7);
  };

  // Akt 2: Volle Festival-Illumination mit gegenläufigen Doppel-Lichtwellen (vorn Cyan/Violett, hinten Gold/Bernstein)
  const shadeBeat2 = (j, t, o) => {
    const T = HOLD_B1 + t;
    if (j < O_WH) {
      const p = mFrame.pts[j];
      const shimmer = Math.exp(-((((p[0] + 1.5 - ((t * 0.9) % 3.2)) / 0.34) ** 2)));
      o[3] = 0.96 + 0.45 * shimmer;
      return;
    }
    if (j < O_GO) {
      const idx = j - O_WH, tag = mWheel.tags[idx], a = wheelAng[idx];
      if (tag === 'rimFront') {
        const phase = (a / TAU) * 3 - t * 0.42;
        const c = festivalWave(phase);
        o[4] = c[0]; o[5] = c[1]; o[6] = c[2];
        o[3] = 1.0 + 0.58 * Math.pow(0.5 + 0.5 * Math.cos(phase * TAU), 3);
        return;
      }
      if (tag === 'rimRear') {
        const phase = (a / TAU) * 3 + t * 0.42; // exakt gegenläufig zur vorderen Felge!
        const c = counterWave(phase);
        o[4] = c[0]; o[5] = c[1]; o[6] = c[2];
        o[3] = 1.0 + 0.55 * Math.pow(0.5 + 0.5 * Math.cos(phase * TAU), 3);
        return;
      }
      if (tag === 'hubCore') { o[3] = 1.58 + 0.22 * Math.sin(t * 3.6); return; }
      if (tag === 'hub') { o[3] = 1.28 + 0.28 * Math.sin(t * 3.0 + a * 3); return; }
      if (tag === 'innerRing') {
        const pulse = Math.pow(0.5 + 0.5 * Math.cos(a * 4 - t * 3.2), 2);
        o[3] = 1.0 + 0.48 * pulse;
        return;
      }
      const p = mWheel.pts[idx];
      const r = Math.hypot(p[0], p[1] - HUB_Y) / WHEEL_R;
      const wave = Math.exp(-((((r - ((T * 0.55) % 1.2 - 0.1)) / 0.12) ** 2)));
      o[3] = 0.98 + 0.48 * wave;
      return;
    }
    const gd = gondolas[j - O_GO];
    o[3] = gd.kind === 'hanger' ? 1.1 : 1.28 + 0.28 * Math.sin(t * 3.1 + gd.g * 0.9);
  };

  return {
    beats: [
      {
        ...act(wheelPartsList(m, lit0, rest), {
          caption: caption || 'Riesenrad und Stützen erstrahlen im Abendlicht',
          hold: HOLD_B0,
          live: (b, j, t, o) => {
            if (j >= k) { o[3] = 0; return; }
            shadeBeat0(j, t, o);
          },
        }),
        fitPts,
        drones: k,
        shimmer: false,
      },
      {
        ...act(wheelPartsList(m, lit0, rest), {
          caption: 'Gondeln schweben aufrecht im ruhigen Kreis',
          hold: HOLD_B1,
          live: (b, j, t, o) => {
            if (j >= k) { o[3] = 0; return; }
            wheelPose(m, j, WHEEL_W * t, VIEW_YAW, o);
            shadeBeat1(j, t, o);
          },
        }),
        fitPts,
        drones: k,
        shimmer: false,
      },
      {
        ...act(wheelPartsList(m, lit2, rest), {
          caption: 'Festliches Lichterspiel mit gegenläufigen Lichtwellen',
          hold: HOLD_B2,
          live: (b, j, t, o) => {
            if (j >= k) { o[3] = 0; return; }
            wheelPose(m, j, WHEEL_W * (HOLD_B1 + t), VIEW_YAW, o);
            shadeBeat2(j, t, o);
          },
        }),
        fitPts,
        drones: k,
        shimmer: false,
      },
    ],
  };
}

export const builders = { ferrisWheel3d, ferrisWheelStory };
