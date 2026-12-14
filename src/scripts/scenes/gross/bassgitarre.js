// E-Bassgitarre — ikonischer 3D-Rock-Bass mit schwingenden Saiten und Klangwellen (ab 500 Drohnen, CAP = 650).
// Gebaut als offenes 3D-Linienskelett (kit.js): konturierter Double-Cutaway-Korpus mit vorderer/hinterer Kante,
// Schlagbrett, Doppel-Tonabnehmern, Steg, langem Bundhals mit 4 Stimmwirbeln, 4 straffen leuchtenden Saiten und
// konzentrischen Cyan-/Orchidee-Klangwellenringen, die rhythmisch vom Korpus ausstrahlen.
//
//   bassGuitar3d:    Schräg gestellter 3D-Rock-Bass im Schwenk, Saiten-Lichtläufe und pulsierende Schallwellen.
//   bassGuitarStory: Stimmen der vier Saiten (E-A-D-G) → einsetzender Groove mit wachsenden Wellen → Rock-Solo-Finale.
import { TAU, GOLD, WARM, ORANGE, RED, PINK, VIOLET, CYAN, DIAMOND, mix, smooth, yaw, roll, pitch, chase, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 650;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

// ---------------------------------------------------------------------------------------------------------------------
// E-Bass im eigenen Rahmen (Hals entlang +y, Korpus unten, Saiten bei +z), anschließend um TILT schräg gestellt
// ---------------------------------------------------------------------------------------------------------------------
const TILT = -0.54; // dynamische 31°-Rock-Neigung (Kopfplatte rechts oben, Korpus links unten)
const BODY_Z = 0.085;
const NECK_Y0 = -0.10, NECK_Y1 = 0.78, BRIDGE_Y = -0.64;

// Konturierter Double-Cutaway-Basskorpus (oberes längeres Horn links, unteres kürzeres Horn rechts)
const BODY_POLY = [
  [-0.08, -0.08], // Halsansatz links
  [-0.14, 0.04],
  [-0.23, 0.14],  // Oberes Horn Spitze
  [-0.31, 0.08],
  [-0.30, -0.10],
  [-0.23, -0.26], // Taille links
  [-0.35, -0.44],
  [-0.37, -0.64], // Unterbauch links
  [-0.27, -0.82],
  [-0.06, -0.89], // Bodenmitte
  [0.18, -0.86],
  [0.34, -0.72],  // Unterbauch rechts
  [0.36, -0.52],
  [0.24, -0.34],  // Taille rechts
  [0.30, -0.14],
  [0.27, -0.02],  // Unteres Horn Spitze
  [0.18, 0.01],
  [0.10, -0.09],  // Halsansatz rechts
];

function bodyParts() {
  const face = (z) => ({ pts: BODY_POLY.map(([x, y]) => [x, y, z]), closed: true });
  // Querkanten an markanten Konturpunkten für echtes 3D-Volumen
  const struts = [2, 5, 7, 9, 11, 13, 15].map((i) => {
    const [x, y] = BODY_POLY[i];
    return [[x, y, -BODY_Z], [x, y, BODY_Z]];
  });
  // Schlagbrett auf der Vorderseite
  const guard = {
    pts: [[-0.22, 0.04, BODY_Z + 0.008], [-0.22, -0.28, BODY_Z + 0.008], [-0.08, -0.50, BODY_Z + 0.008], [0.16, -0.52, BODY_Z + 0.008], [0.22, -0.26, BODY_Z + 0.008], [0.16, -0.06, BODY_Z + 0.008]],
    closed: true,
  };
  // Stegblock + zwei Doppelspulen-Tonabnehmer (Pickups)
  const rectZ = (x0, x1, y0, y1, z) => ({ pts: [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], closed: true });
  const hw = [
    rectZ(-0.11, 0.11, BRIDGE_Y - 0.045, BRIDGE_Y + 0.035, BODY_Z + 0.012),
    rectZ(-0.10, 0.10, -0.45, -0.39, BODY_Z + 0.014),
    rectZ(-0.10, 0.10, -0.31, -0.25, BODY_Z + 0.014),
  ];
  // Drei Potiknöpfe (Volume / Tone)
  const knobs = [
    spot('knob', [0.18, -0.60, BODY_Z + 0.016], 3, 0.022),
    spot('knob', [0.24, -0.68, BODY_Z + 0.016], 3, 0.022),
    spot('knob', [0.14, -0.73, BODY_Z + 0.016], 3, 0.022),
  ];
  return [
    curves('body', [face(BODY_Z), face(-BODY_Z), ...struts], { w: 1.05 }),
    curves('guard', [guard], { w: 0.78 }),
    curves('pickup', hw, { w: 1.15 }),
    ...knobs,
  ];
}

function neckParts() {
  // Verjüngter langer Basshals (Vorderkanten Griffbrett + Rückgrat in -z)
  const w0 = 0.085, w1 = 0.058, zF = BODY_Z * 0.72, zB = -BODY_Z * 0.45;
  const edges = [
    [[-w0, NECK_Y0, zF], [-w1, NECK_Y1, zF]],
    [[w0, NECK_Y0, zF], [w1, NECK_Y1, zF]],
    [[0, NECK_Y0, zB], [0, NECK_Y1, zB]],
  ];
  // 9 leuchtende Bundstäbe entlang des Griffbretts
  const frets = Array.from({ length: 9 }, (_, i) => {
    const u = (i + 1) / 10, y = lerp(NECK_Y0, NECK_Y1, u), w = lerp(w0, w1, u);
    return [[-w, y, zF + 0.004], [w, y, zF + 0.004]];
  });
  // Asymmetrische Bass-Kopfplatte (4-in-Line)
  const head = {
    pts: [
      [-w1, NECK_Y1, zF],
      [-0.10, NECK_Y1 + 0.08, zF],
      [-0.11, NECK_Y1 + 0.28, zF],
      [-0.03, NECK_Y1 + 0.34, zF],
      [0.06, NECK_Y1 + 0.29, zF],
      [0.055, NECK_Y1 + 0.10, zF],
      [w1, NECK_Y1, zF],
    ],
    closed: true,
  };
  // 4 charakteristische Kleeblatt-Stimmwirbel links an der Kopfplatte
  const pegs = [0, 1, 2, 3].flatMap((i) => {
    const py = NECK_Y1 + 0.07 + i * 0.064;
    const stem = [[-0.10, py, zF], [-0.17, py + 0.012, zF]];
    return [curves('peg', [stem], { w: 1.0 }), spot('pegHead', [-0.185, py + 0.015, zF], 3, 0.022)];
  });
  return [
    curves('neck', [...edges, head], { w: 1.0 }),
    curves('fret', frets, { w: 0.92 }),
    ...pegs,
  ];
}

// 4 straffe Bass-Saiten (E, A, D, G): jede Drohne kennt Saitenindex (0..3) und normierte Länge u
function stringSlots(count) {
  const per = share(count, [1, 1, 1, 1]);
  const zS = BODY_Z + 0.028;
  const out = [];
  per.forEach((c, si) => {
    const xBot = lerp(-0.067, 0.067, si / 3);
    const xTop = lerp(-0.040, 0.040, si / 3);
    const yTop = NECK_Y1 + 0.07 + si * 0.055;
    for (let i = 0; i < c; i++) {
      const u = (i + 0.5) / Math.max(1, c);
      out.push({ si, u, x: lerp(xBot, xTop, u), y: lerp(BRIDGE_Y, yTop, u), z: zS });
    }
  });
  return out;
}

// Licht und Auslenkung folgen demselben Zupfmuster. Vier einzelne
// Stimmtöne, dann Viertel im Groove und Achtel im Schlusslauf.
function plucks(story) {
  const notes = Array.from({length:4},(_,si) => story ? [0.5+0.9*si] : []);
  for(let t=story ? 4.2 : 0.25, i=0; t<16; t+=story && t>=10.19 ? 0.3 : 0.6, i++)
    notes[[0,1,2,3,2,0,3,1][i%8]].push(t);
  return ({si,u},t,light=false) => {
    let v=0;
    for(const start of notes[si]) {
      const age=t-start;
      if(age<=0 || age>=1.8) continue;
      const attack=smooth(age/0.08);
      if(light) v+=attack*Math.exp(-(((u-1.45*age)/0.14)**2));
      else v+=attack*Math.exp(-1.65*age)*(1-smooth((age-1.35)/0.45))*Math.sin(TAU*age*(1.9+0.32*si));
    }
    return light ? v : 0.019*Math.sin(Math.PI*u)*v;
  };
}

// 5 konzentrische 3D-Klangwellenbögen links und rechts vom Korpus (Cyan → Orchidee)
function waveSlots(count) {
  const rings = 5;
  const radii = [0.56, 0.74, 0.92, 1.10, 1.28];
  const per = share(count, radii);
  const out = [];
  const cx = 0, cy = -0.44;
  per.forEach((c, ri) => {
    const half = Math.floor(c / 2);
    const sides = [half, c - half];
    sides.forEach((sc, sideIdx) => {
      const s = sideIdx === 0 ? -1 : 1; // links & rechts vom Korpus
      const r = radii[ri];
      const zOff = (ri - 2) * 0.055;
      for (let i = 0; i < sc; i++) {
        const v = (i + 0.5) / Math.max(1, sc);
        const a = lerp(-0.62, 0.62, v);
        out.push({
          ri, s, r,
          x: cx + s * Math.cos(a) * r,
          y: cy + Math.sin(a) * r,
          z: zOff + 0.06 * Math.cos(a * 2),
        });
      }
    });
  });
  return out;
}

const ORCHID = mix(VIOLET, PINK, 0.42);

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Schräg gestellter E-Bass mit Klangwellen und schwingenden Saiten
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 13;

function bassGuitar3d(n, caption) {
  const k = Math.min(n, CAP);
  const [nBody, nNeck, nStr, nWave] = share(k, [0.34, 0.23, 0.17, 0.26]);
  const mBody = assemble(bodyParts(), nBody);
  const mNeck = assemble(neckParts(), nNeck);
  const pluck = plucks(false);
  const sStr = stringSlots(nStr);
  const sWave = waveSlots(nWave);

  const O_NE = nBody, O_ST = O_NE + nNeck, O_WA = O_ST + nStr;
  const cols = [
    ...mBody.pts.map((_, i) => {
      const t = mBody.tags[i];
      if (t === 'pickup' || t === 'knob') return GOLD;
      if (t === 'guard') return mix(DIAMOND, WARM, 0.35);
      return mix(RED, PINK, 0.42);
    }),
    ...mNeck.pts.map((_, i) => {
      const t = mNeck.tags[i];
      if (t === 'peg' || t === 'pegHead') return GOLD;
      if (t === 'fret') return DIAMOND;
      return mix(WARM, ORANGE, 0.25);
    }),
    ...sStr.map((s) => mix(CYAN, DIAMOND, 0.25 + 0.45 * (s.si / 3))),
    ...sWave.map((w) => mix(CYAN, ORCHID, w.ri / 4)),
  ];

  const pose = (j, t, o) => {
    if (j < O_NE) {
      const p = mBody.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < O_ST) {
      const p = mNeck.pts[j - O_NE];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < O_WA) {
      const s = sStr[j - O_ST];
      o[0] = s.x + pluck(s,t); o[1] = s.y; o[2] = s.z;
    } else {
      const w = sWave[j - O_WA];
      const breatheR = 1 + 0.032 * Math.sin((t * TAU) / 4.2 - w.ri * 0.65);
      o[0] = w.x * breatheR;
      o[1] = -0.44 + (w.y + 0.44) * breatheR;
      o[2] = w.z;
    }
    roll(o, TILT);
    yaw(o, 0.32 + 0.28 * Math.sin((t * TAU) / 16));
    pitch(o, 0.14);
    return o;
  };

  const light = (j, t) => {
    if (j < O_NE) {
      const tag = mBody.tags[j];
      if (tag === 'pickup' || tag === 'knob') return 1.15 + 0.4 * Math.max(0, Math.sin((t * TAU) / 1.6));
      return 0.98;
    }
    if (j < O_ST) {
      const tag = mNeck.tags[j - O_NE];
      if (tag === 'fret') {
        const y = mNeck.pts[j - O_NE][1];
        return 0.9 + 0.5 * Math.exp(-((((y - lerp(NECK_Y0, NECK_Y1, 0.5 + 0.42 * Math.sin(t * 1.4))) / 0.14) ** 2)));
      }
      return 0.98;
    }
    if (j < O_WA) {
      const s = sStr[j - O_ST];
      return 0.85 + 0.95 * pluck(s,t,true);
    }
    const w = sWave[j - O_WA];
    return chase(w.r, t, 0.85, 0.56, 0.38, 1.65);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 4.0, 8.0, 12.0].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('korpus', litPts.slice(0, O_NE), { rigid: true }),
    part('hals', litPts.slice(O_NE, O_ST), { rigid: true }),
    part('saiten', litPts.slice(O_ST, O_WA), { rigid: true }),
    part('wellen', litPts.slice(O_WA), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Rock-Bassgitarre mit Klangwellen',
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
// 3D+ Story: Einzeln gezupfte Saiten → anschwellender Groove → elektrisches Rock-Finale
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_STORY = 16;

function bassGuitarStory(n, caption) {
  const k = Math.min(n, CAP);
  const [nBody, nNeck, nStr, nWave] = share(k, [0.33, 0.23, 0.17, 0.27]);
  const mBody = assemble(bodyParts(), nBody);
  const mNeck = assemble(neckParts(), nNeck);
  const pluck = plucks(true);
  const sStr = stringSlots(nStr);
  const sWave = waveSlots(nWave);

  const O_NE = nBody, O_ST = O_NE + nNeck, O_WA = O_ST + nStr;
  const cols = [
    ...mBody.pts.map((_, i) => (mBody.tags[i] === 'pickup' || mBody.tags[i] === 'knob' ? GOLD : mBody.tags[i] === 'guard' ? mix(DIAMOND, WARM, 0.35) : mix(RED, PINK, 0.42))),
    ...mNeck.pts.map((_, i) => (mNeck.tags[i] === 'peg' || mNeck.tags[i] === 'pegHead' ? GOLD : mNeck.tags[i] === 'fret' ? DIAMOND : mix(WARM, ORANGE, 0.25))),
    ...sStr.map((s) => mix(CYAN, DIAMOND, 0.25 + 0.45 * (s.si / 3))),
    ...sWave.map((w) => mix(CYAN, ORCHID, w.ri / 4)),
  ];

  // Monotone Ausbreitung der Schallwellen ab dem Groove-Einsatz (t = 4.2s) und heroischer Kamera-Schwenk im Finale
  const pose = (j, t, o) => {
    if (j < O_NE) {
      const p = mBody.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < O_ST) {
      const p = mNeck.pts[j - O_NE];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < O_WA) {
      const s = sStr[j - O_ST];
      o[0] = s.x + pluck(s,t); o[1] = s.y; o[2] = s.z;
    } else {
      const w = sWave[j - O_WA];
      const sc = lerp(0.68, 1.06, ease((t - 4.2) / 5.4));
      o[0] = w.x * sc;
      o[1] = -0.44 + (w.y + 0.44) * sc;
      o[2] = w.z;
    }
    roll(o, TILT);
    yaw(o, -0.22 + 0.62 * ease((t - 10.2) / 5.4));
    pitch(o, 0.14);
    return o;
  };

  const light = (j, t) => {
    const groove = smooth((t - 4.2) / 1.2);
    const finale = smooth((t - 10.2) / 1.2);
    if (j < O_NE) {
      const tag = mBody.tags[j];
      if (tag === 'pickup' || tag === 'knob') return 0.95 + 0.7 * groove * Math.max(0, Math.sin((t * TAU) / 1.2));
      return 0.85 + 0.25 * groove + 0.2 * finale;
    }
    if (j < O_ST) {
      const tag = mNeck.tags[j - O_NE];
      if (tag === 'fret') {
        const y = mNeck.pts[j - O_NE][1];
        const walk = lerp(NECK_Y0, NECK_Y1, 0.5 + 0.45 * Math.sin(t * 2.1));
        return 0.75 + 0.8 * groove * Math.exp(-(((y - walk) / 0.12) ** 2));
      }
      return 0.9;
    }
    if (j < O_WA) {
      const s = sStr[j - O_ST];
      return 0.35 + 0.55 * groove + (1.25 - 0.28 * groove) * pluck(s,t,true);
    }
    // Klangwellen: erwachen beim Groove und strahlen im Finale als kraftvolle Ringe nach außen
    const w = sWave[j - O_WA];
    const open = smooth((t - 4.0 - w.ri * 0.35) / 0.65);
    return 0.14 + open * chase(w.r, t, 0.95 + 0.35 * finale, 0.54, 0.4, 1.75);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 4.2, 8.0, 12.0, HOLD_STORY].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('korpus', litPts.slice(0, O_NE), { rigid: true }),
    part('hals', litPts.slice(O_NE, O_ST), { rigid: true }),
    part('saiten', litPts.slice(O_ST, O_WA), { rigid: true }),
    part('wellen', litPts.slice(O_WA), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Bass-Solo mit Klangwellen-Finale',
        hold: HOLD_STORY,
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

export const builders = { bassGuitar3d, bassGuitarStory };
