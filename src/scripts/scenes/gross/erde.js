// Erde im Orbit — rotierender 3D-Erdglobus mit 23,4°-Achsneigung, Kontinenten und doppelten Umlaufbahnen (ab 500 Drohnen, CAP = 620).
// Gebaut als offenes, klares 3D-Linienskelett (kit.js) mit proportionaler Bogenlängen-Verteilung:
// luftiges blau-türkises Ozean-Gradnetz (6 Längenmeridiane + Äquator & Wendekreise), sieben präzise sphärisch
// projizierte Kontinental-Umrisse (Europa, Afrika, Nord- & Südamerika, Grönland, Asien, Australien) in leuchtendem
// Smaragdgrün und warmem Gold sowie zwei gegenläufig geneigte elliptische Umlaufbahnen mit gleitenden Satellitenlichtern.
//
//   earthGlobe3d:    Ruhige, kontinuierliche 14-Sekunden-Erdrotation um die geneigte Polachse mit ziehenden Orbit-Lichtspuren.
//   earthGlobeStory: 3 Akte — blaue Ozeansphäre erwacht → Kontinente strahlen über der drehenden Erde auf →
//                    doppelte goldene Umlaufbahnen verbinden den Globus im großen Finale.
import { TAU, GOLD, WARM, GREEN, CYAN, BLUE, DIAMOND, mix, smooth, yaw, roll, pitch, part, act, share } from '../../show-motion.js';
import { curves, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 620;
const DEG = Math.PI / 180;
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
// Bauplan: Planet Erde (Radius 0,78, echte 23,4°-Achsneigung) + 2 geneigte elliptische Umlaufbahnen
// ---------------------------------------------------------------------------------------------------------------------
const R_OCEAN = 0.80;
const R_LAND = 0.816; // minimal außerhalb des Ozean-Gitters, damit Kontinente klar hervorstechen
const AXIAL_TILT = -23.4 * DEG; // reale Erdachs-Neigung
const VIEW_PITCH = 0.14;
const PERIOD = 14; // 14 s für eine ruhige volle Erdumdrehung
const EARTH_W = TAU / PERIOD;
const LON_OFFSET = -14 * DEG; // Europa & Afrika starten direkt frontal zum Publikum

const ORBITS = [
  { a: 1.50, b: 1.14, roll: 0.32, pitch: 0.54, w: TAU / 9.5, ph0: 0.45 },
  { a: 1.34, b: 1.02, roll: -0.44, pitch: -0.46, w: -TAU / 11.5, ph0: 2.85 },
];

/** Geographische Koordinaten (lat, lon in Grad) → 3D-Kugelpunkt (lon = 0° zeigt nach +z zum Publikum). */
function sph(latDeg, lonDeg, r) {
  const phi = latDeg * DEG;
  const lam = lonDeg * DEG;
  const c = Math.cos(phi);
  return [r * c * Math.sin(lam), r * Math.sin(phi), r * c * Math.cos(lam)];
}

/** Geschlossene Kontinent-Kontur mit sphärischer Zwischeninterpolation entlang der Kugeloberfläche. */
function geoLoop(coords, r, subSteps = 3) {
  const pts = [];
  const n = coords.length;
  for (let i = 0; i < n; i++) {
    const a = sph(coords[i][0], coords[i][1], r);
    const b = sph(coords[(i + 1) % n][0], coords[(i + 1) % n][1], r);
    for (let s = 0; s < subSteps; s++) {
      const u = s / subSteps;
      const x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u), z = lerp(a[2], b[2], u);
      const L = Math.hypot(x, y, z) || 1;
      pts.push([(x / L) * r, (y / L) * r, (z / L) * r]);
    }
  }
  return { pts, closed: true };
}

/** Punkt auf einer der beiden geneigten elliptischen Umlaufbahnen bei Bahnphase ang (rad). */
function orbitAt(orb, ang) {
  const p = [Math.cos(ang) * orb.a, 0, Math.sin(ang) * orb.b];
  pitch(p, orb.pitch);
  roll(p, orb.roll);
  return p;
}

/** Luftiges Ozean-Drahtgitter: 6 saubere Meridiane (enden bei ±76°, kein Pol-Knubbel!) + Äquator & Wendekreise. */
function oceanParts() {
  const meridians = Array.from({ length: 6 }, (_, m) => {
    const lon = m * 60;
    return Array.from({ length: 27 }, (_, i) => sph(lerp(-76, 76, i / 26), lon, R_OCEAN));
  });
  const latRing = (latDeg, k = 56) => ({
    pts: Array.from({ length: k }, (_, i) => sph(latDeg, (i / k) * 360, R_OCEAN)),
    closed: true,
  });
  return [
    curves('meridian', meridians, { w: 0.56 }),
    curves('equator', [latRing(0, 60)], { w: 0.72 }),
    curves('tropic', [latRing(23.5, 52), latRing(-23.5, 52)], { w: 0.58 }),
  ];
}

/** Sieben klar erkennbare 3D-Kontinental-Umrisse auf R_LAND (Europa, Afrika, Nord-/Südamerika, Grönland, Asien, Australien). */
function continentParts() {
  const africa = [
    [35, -6], [37, 10], [32, 20], [31, 32], [22, 37], [12, 44], [11, 51], [1, 44],
    [-11, 40], [-25, 34], [-34, 20], [-28, 15], [-16, 12], [-5, 11], [4, 9], [5, -6],
    [14, -17], [25, -15], [32, -9],
  ];
  const europe = [
    [36, -9], [43, -9], [44, -2], [48, -4], [52, 4], [58, 6], [65, 11], [70, 22],
    [68, 32], [60, 29], [54, 20], [49, 32], [44, 34], [41, 28], [38, 23], [40, 18],
    [44, 13], [41, 15], [44, 8], [41, 2], [36, -5],
  ];
  const northAmerica = [
    [62, -162], [70, -155], [68, -130], [64, -96], [58, -80], [52, -56], [44, -64],
    [38, -75], [26, -80], [30, -89], [25, -97], [15, -93], [10, -84], [16, -100],
    [24, -110], [34, -120], [46, -124], [56, -135], [60, -150],
  ];
  const greenland = [
    [60, -44], [69, -53], [78, -48], [80, -24], [72, -22], [64, -38],
  ];
  const southAmerica = [
    [10, -75], [11, -62], [3, -51], [-6, -35], [-19, -39], [-29, -49], [-41, -63],
    [-54, -68], [-46, -75], [-30, -72], [-18, -71], [-5, -81], [4, -77],
  ];
  const asia = [
    [68, 38], [71, 72], [72, 112], [67, 146], [59, 162], [51, 141], [40, 129],
    [33, 121], [22, 114], [12, 108], [14, 100], [22, 90], [8, 78], [22, 68],
    [26, 56], [14, 46], [26, 36], [37, 36], [42, 42], [53, 52],
  ];
  const australia = [
    [-12, 131], [-12, 142], [-22, 150], [-34, 151], [-38, 144], [-34, 136],
    [-34, 116], [-24, 113], [-16, 123],
  ];

  const loops = [africa, europe, northAmerica, greenland, southAmerica, asia, australia].map((c) => geoLoop(c, R_LAND, 3));
  return [curves('continent', loops, { w: 1.18 })];
}

/** 2 elegante elliptische Umlaufbahnen um den Globus (gleichmäßig abgetastet für präzise Lichtspuren). */
function orbitSlots(nOrb) {
  const lens = ORBITS.map((o) => Math.PI * (3 * (o.a + o.b) - Math.sqrt((3 * o.a + o.b) * (o.a + 3 * o.b))));
  const counts = share(nOrb, lens);
  const out = [];
  ORBITS.forEach((orb, oi) => {
    const c = counts[oi];
    for (let i = 0; i < c; i++) {
      const ang = (i / c) * TAU;
      out.push({ oi, ang, p: orbitAt(orb, ang) });
    }
  });
  return out;
}

/** Kleiner, klar geschnittener 4-Drohnen-Satelliten-Lichtknoten (Abstand ~0,065, nie verklumpt). */
const SAT_OFFSETS = [
  [0.044, 0, 0],
  [-0.044, 0, 0],
  [0, 0.044, 0],
  [0, -0.044, 0],
];

const OCEAN_DEEP = [44, 102, 224];
const OCEAN_RING = [56, 168, 232];
const LAND_DIM = [32, 76, 152]; // dezentes Tiefblau für ruhende Kontinente in Akt 0 (gleicher Schwerpunkt → 0 Finten)

function globeColor(tag, p) {
  if (tag === 'continent') {
    const eq = 1 - Math.min(1, Math.abs(p[1]) / R_LAND); // wärmeres Gold nahe Äquator, leuchtendes Smaragdgrün sonst
    return mix(GREEN, GOLD, 0.16 + 0.28 * eq);
  }
  if (tag === 'equator') return OCEAN_RING;
  if (tag === 'tropic') return mix(OCEAN_DEEP, OCEAN_RING, 0.45);
  return OCEAN_DEEP;
}

/** Transformiert einen Globuspunkt um die 23,4°-geneigte Erdachse (West-nach-Ost-Drehung). */
function spinGlobe(p, spinAng, o) {
  o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
  yaw(o, LON_OFFSET + spinAng);
  roll(o, AXIAL_TILT);
  pitch(o, VIEW_PITCH);
  return o;
}

/** Winkelabstand auf dem Kreis [0, π] hinter einem gleitenden Satelliten (Schweif in Bewegungsrichtung). */
function trailGlow(ang, satAng, dir) {
  // delta in [0, TAU): 0 genau am Satelliten, wächst entgegen der Flugrichtung (Schweif hinter dem Satelliten)
  const raw = dir > 0 ? satAng - ang : ang - satAng;
  const d = ((raw % TAU) + TAU) % TAU;
  const head = Math.exp(-((Math.min(d, TAU - d) / 0.22) ** 2));
  const tail = Math.exp(-d / 1.15);
  return 0.72 * head + 0.55 * tail;
}

/** Baut das komplette Erdglobus- und Orbit-Modell mit proportionaler Bogenlängen-Verteilung auf k Drohnen. */
function buildModel(k) {
  const oParts = oceanParts();
  const cParts = continentParts();
  const orbLen = ORBITS.reduce((s, o) => s + Math.PI * (3 * (o.a + o.b) - Math.sqrt((3 * o.a + o.b) * (o.a + 3 * o.b))) * 0.86, 0);
  const nSats = ORBITS.length * SAT_OFFSETS.length; // 2 × 4 = 8 Satellitendrohnen
  const globeParts = [...oParts, ...cParts];
  const [nGlobe, nOrb] = share(k - nSats, [partsLen(globeParts), orbLen]);

  const mGlobe = assemble(globeParts, nGlobe);
  const globeLon = mGlobe.pts.map((p) => Math.atan2(p[0], p[2]));
  const sOrbs = orbitSlots(nOrb);

  const O_ORB = nGlobe;
  const O_S1 = O_ORB + nOrb;
  const O_S2 = O_S1 + SAT_OFFSETS.length;

  const cols = [
    ...mGlobe.pts.map((p, i) => globeColor(mGlobe.tags[i], p)),
    ...sOrbs.map((s) => (s.oi === 0 ? mix(GOLD, WARM, 0.22) : mix(CYAN, GOLD, 0.36))),
    ...SAT_OFFSETS.map(() => GOLD),
    ...SAT_OFFSETS.map(() => DIAMOND),
  ];

  return { mGlobe, globeLon, sOrbs, O_ORB, O_S1, O_S2, cols };
}

function earthPartsList(m, lit, rest) {
  const parts = [
    part('erde', lit.slice(0, m.O_ORB), { rigid: true }),
    part('orbits', lit.slice(m.O_ORB, m.O_S1), { rigid: true }),
    part('sat1', lit.slice(m.O_S1, m.O_S2), { rigid: true }),
    part('sat2', lit.slice(m.O_S2), { rigid: true }),
  ];
  if (rest.length) parts.push(part('reserve', rest, { rigid: true }));
  return parts;
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Kontinuierlich rotierender 3D-Erdglobus (23,4° Neigung, 14 s Umlauf) mit leuchtenden Orbit-Spuren
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 14;

function earthGlobe3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const { mGlobe, sOrbs, O_ORB, O_S1, O_S2, cols } = m;

  const pose = (j, t, o) => {
    if (j < O_ORB) return spinGlobe(mGlobe.pts[j], EARTH_W * t, o);
    if (j < O_S1) {
      const p = sOrbs[j - O_ORB].p;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      return o;
    }
    const oi = j < O_S2 ? 0 : 1;
    const off = SAT_OFFSETS[j < O_S2 ? j - O_S1 : j - O_S2];
    const orb = ORBITS[oi];
    const c = orbitAt(orb, orb.ph0 + orb.w * t);
    o[0] = c[0] + off[0]; o[1] = c[1] + off[1]; o[2] = c[2] + off[2];
    return o;
  };

  const light = (j, t) => {
    if (j < O_ORB) {
      const tag = mGlobe.tags[j], p = mGlobe.pts[j];
      if (tag === 'continent') return 1.18 + 0.18 * Math.sin(t * 1.4 + p[1] * 2.5);
      // Subtiles, weiches Ozean-Gitter (lift(0.42..0.48) ≈ 0,66..0,82 → Kontinente strahlen klar davor!)
      return tag === 'equator' ? 0.48 : 0.42;
    }
    if (j < O_S1) {
      const s = sOrbs[j - O_ORB], orb = ORBITS[s.oi];
      const glow = trailGlow(s.ang, orb.ph0 + orb.w * t, orb.w);
      return 0.44 + 1.05 * glow;
    }
    return 1.55 + 0.2 * Math.sin(t * 4.2 + j);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.5, 7.0, 10.5, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  return {
    beats: [{
      ...act(earthPartsList(m, litPts, rest), {
        caption: caption || 'Rotierende 3D-Erde im globalen Orbit',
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
// 3D+ Story (3 Akte): Ozeansphäre erwacht → Kontinente leuchten auf → Doppel-Orbits verbinden die Welt
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_B0 = 4.6;
const HOLD_B1 = 5.6;
const HOLD_B2 = 6.4;

function earthGlobeStory(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const { mGlobe, globeLon, sOrbs, O_ORB, O_S1, O_S2, cols } = m;

  // Satelliten ruhen in Akt 0 & 1 dunkel auf ihrer Startposition für Akt 2 (D = 0 beim Wechsel → 0 Flugfinten!)
  const satRestPos = (oi, q) => {
    const c = orbitAt(ORBITS[oi], ORBITS[oi].ph0);
    const off = SAT_OFFSETS[q];
    return [c[0] + off[0], c[1] + off[1], c[2] + off[2]];
  };

  const poseAt = (j, spinTime, satActive, satTime, o) => {
    if (j < O_ORB) return spinGlobe(mGlobe.pts[j], EARTH_W * spinTime, o);
    if (j < O_S1) {
      const p = sOrbs[j - O_ORB].p;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      return o;
    }
    const oi = j < O_S2 ? 0 : 1;
    const q = j < O_S2 ? j - O_S1 : j - O_S2;
    if (!satActive) {
      const p = satRestPos(oi, q);
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      return o;
    }
    const orb = ORBITS[oi];
    const c = orbitAt(orb, orb.ph0 + orb.w * satTime);
    const off = SAT_OFFSETS[q];
    o[0] = c[0] + off[0]; o[1] = c[1] + off[1]; o[2] = c[2] + off[2];
    return o;
  };

  const atState = (spinTime, satActive, satTime) => Array.from({ length: k }, (_, j) => [...poseAt(j, spinTime, satActive, satTime, [0, 0, 0]), ...cols[j]]);
  const lit0 = atState(0, false, 0);
  const lit1 = atState(HOLD_B0, false, 0);
  const lit2 = atState(HOLD_B0 + HOLD_B1, true, 0);
  const rest = n > k ? reserve(n - k, lit0) : [];

  const fitPts = [0, 3.5, 7.0, 10.5, 14.0].flatMap((T) => atState(T, true, T).map((p) => p.slice(0, 3))).filter((_, i) => i % 3 === 0);

  // Akt 0: Blaue Ozean-Sphäre leuchtet vom Äquator zu den Polen auf (Kontinente noch im dunklen Ozeanblau verborgen)
  const shadeBeat0 = (j, t, o) => {
    if (j < O_ORB) {
      const tag = mGlobe.tags[j], p = mGlobe.pts[j];
      if (tag === 'continent') {
        o[4] = LAND_DIM[0]; o[5] = LAND_DIM[1]; o[6] = LAND_DIM[2];
        o[3] = 0.22; // sanft im Hintergrund, bleibt aber im Schwerpunkt-Netz (0 Finten)
        return;
      }
      const lat = Math.abs(p[1]) / R_OCEAN;
      const wake = smooth((t - 0.15 - lat * 1.4) / 1.1);
      o[3] = 0.24 + (tag === 'equator' ? 0.28 : 0.22) * wake;
      return;
    }
    o[3] = 0; // Orbits und Satelliten warten unsichtbar aufs Finale
  };

  // Akt 1: Kontinente erwachen in einer smaragdgrün-goldenen Morgenröte-Welle über der rotierenden Erde
  const shadeBeat1 = (j, t, o) => {
    if (j < O_ORB) {
      const tag = mGlobe.tags[j];
      if (tag === 'continent') {
        const u = ((globeLon[j] + Math.PI) / TAU); // gleichmäßige Welle rund um die Erdkugel
        const wake = smooth((t - 0.15 - u * 2.2) / 0.9);
        const crest = Math.exp(-(((t - 0.50 - u * 2.2) / 0.35) ** 2));
        const c = mix(LAND_DIM, cols[j], wake);
        o[4] = c[0]; o[5] = c[1]; o[6] = c[2];
        o[3] = 0.22 + 1.02 * wake + 0.42 * crest;
        return;
      }
      o[3] = tag === 'equator' ? 0.48 : 0.42;
      return;
    }
    if (j < O_S1) { o[3] = 0.12 * smooth((t - 3.6) / 1.8); return; } // zarte Vorahnung der Umlaufbahnen
    o[3] = 0;
  };

  // Akt 2: Twin-Orbits & Satelliten zünden zum strahlenden Connected-World-Finale
  const shadeBeat2 = (j, t, o) => {
    if (j < O_ORB) {
      const tag = mGlobe.tags[j], p = mGlobe.pts[j];
      if (tag === 'continent') { o[3] = 1.24 + 0.22 * Math.sin(t * 1.8 + p[1] * 2.5); return; }
      o[3] = tag === 'equator' ? 0.50 : 0.44;
      return;
    }
    if (j < O_S1) {
      const s = sOrbs[j - O_ORB], orb = ORBITS[s.oi];
      const wake = smooth((t - 0.15) / 1.1);
      const glow = trailGlow(s.ang, orb.ph0 + orb.w * t, orb.w);
      o[3] = 0.22 + wake * (0.28 + 1.12 * glow);
      return;
    }
    o[3] = 1.55 + 0.25 * Math.sin(t * 4.5 + j);
  };

  return {
    beats: [
      {
        ...act(earthPartsList(m, lit0, rest), {
          caption: caption || 'Die blaue Erdkugel erstrahlt im Nachthimmel',
          hold: HOLD_B0,
          live: (b, j, t, o) => {
            if (j >= k) { o[3] = 0; return; }
            poseAt(j, t, false, 0, o);
            shadeBeat0(j, t, o);
          },
        }),
        fitPts,
        drones: k,
        shimmer: false,
      },
      {
        ...act(earthPartsList(m, lit1, rest), {
          caption: 'Kontinente leuchten über der rotierenden Erde auf',
          hold: HOLD_B1,
          live: (b, j, t, o) => {
            if (j >= k) { o[3] = 0; return; }
            poseAt(j, HOLD_B0 + t, false, 0, o);
            shadeBeat1(j, t, o);
          },
        }),
        fitPts,
        drones: k,
        shimmer: false,
      },
      {
        ...act(earthPartsList(m, lit2, rest), {
          caption: 'Goldene Umlaufbahnen verbinden die ganze Welt',
          hold: HOLD_B2,
          live: (b, j, t, o) => {
            if (j >= k) { o[3] = 0; return; }
            poseAt(j, HOLD_B0 + HOLD_B1 + t, true, t, o);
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

export const builders = { earthGlobe3d, earthGlobeStory };
