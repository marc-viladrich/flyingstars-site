// Weltenuhr — monumentale 3D-Astronomie-Uhrwerkssphäre mit verzahnten Kegelrädern (ab 800 Drohnen, CAP = 1000).
// Gebaut als offenes 3D-Linienskelett (kit.js): 12-Stunden-Ekliptik-Tierkreisring mit goldenen Stundenleuchtfeuern,
// drei ineinandergreifende Messing-Zahnräder im exakten Übersetzungsverhältnis 1 : -1,5 : 2 (18, 12 und 9 Zähne),
// zwei drehende Astrolabium-Zeiger (Sonnen- und Sternenzeiger) sowie äußere goldene Feuerwerks-Koronabögen.
//
//   celestialClockwork3d:    Uhrwerkssphäre im harmonischen Lauf, exakter Zahneingriff, Korona funkelt im Takt.
//   celestialClockworkStory: Stundenfeuer erwachen → Konjunktion um 12 Uhr → große goldene Feuerwerks-Korona blüht auf.
import { TAU, GOLD, WARM, ORANGE, RED, CYAN, BLUE, DIAMOND, VIOLET, mix, smooth, yaw, roll, pitch, burstLight, sparkle, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 1000;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

const circle3 = (c, r, u, v, k = 48) => ({
  pts: Array.from({ length: k }, (_, i) => {
    const a = (i / k) * TAU;
    return [
      c[0] + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * r,
      c[1] + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * r,
      c[2] + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * r,
    ];
  }),
  closed: true,
});

// ---------------------------------------------------------------------------------------------------------------------
// 3 exakt ineinandergreifende Messing-Zahnräder im Verhältnis 1 : -1.5 : 2 (18, 12, 9 Zähne)
// ---------------------------------------------------------------------------------------------------------------------
const A01 = -0.44;
const A12 = 1.42;
const C0 = [-0.24, 0.06, 0.04];
const C1 = [C0[0] + 0.75 * Math.cos(A01), C0[1] + 0.75 * Math.sin(A01), 0.04];
const C2 = [C1[0] + 0.525 * Math.cos(A12), C1[1] + 0.525 * Math.sin(A12), 0.04];

// Exakte Phasenlage am Berührpunkt: Zahn trifft exakt auf Zahnlücke
const P0 = A01;
const P1 = A01 + Math.PI + 0.5 * (TAU / 12);
const U1 = (A12 - P1) / (TAU / 12);
const P2 = A12 + Math.PI + (0.5 - U1) * (TAU / 9);

const GEARS = [
  { c: C0, pitch: 0.45, teeth: 18, ratio: 1.0, phase: P0, spokes: 6 },
  { c: C1, pitch: 0.30, teeth: 12, ratio: -1.5, phase: P1, spokes: 5 },
  { c: C2, pitch: 0.225, teeth: 9, ratio: 2.0, phase: P2, spokes: 4 },
];

function gearParts(g, tag) {
  const { c, pitch: rp, teeth, phase, spokes } = g;
  const tip = rp + 0.038, root = rp - 0.038, zF = c[2] + 0.045;
  const toothPts = [];
  for (let i = 0; i < teeth; i++) {
    const a0 = phase + (i / teeth) * TAU, d = TAU / teeth;
    // Trapezförmiges Zahnprofil mit Zahnkopf bei u = 0 und Zahnlücke bei u = 0.5
    const prof = [[-0.14, tip], [0.14, tip], [0.24, root], [0.76, root]];
    for (const [u, r] of prof) toothPts.push([c[0] + Math.cos(a0 + u * d) * r, c[1] + Math.sin(a0 + u * d) * r, zF]);
  }
  const lines = [
    { pts: toothPts, closed: true },
    // Speichenring und Nabe bleiben vor dem Zifferblatt frei

    circle3([c[0], c[1], zF], rp * 0.67, [1, 0, 0], [0, 1, 0], 32),
    circle3([c[0], c[1], zF + 0.02], rp * 0.22, [1, 0, 0], [0, 1, 0], 18),
  ];
  for (let i = 0; i < spokes; i++) {
    const a = phase + (i / spokes) * TAU;
    lines.push([
      [c[0] + Math.cos(a) * rp * 0.23, c[1] + Math.sin(a) * rp * 0.23, zF],
      [c[0] + Math.cos(a) * rp * 0.67, c[1] + Math.sin(a) * rp * 0.67, zF],
    ]);
  }
  return [curves(tag, lines, { w: 1.0 }), spot(`${tag}Axle`, [c[0], c[1], zF + 0.05], 2, 0.022)];
}

// ---------------------------------------------------------------------------------------------------------------------
// 12-Stunden-Ekliptik-Armillarsphäre mit goldenen Tierkreis-Leuchtfeuern
// ---------------------------------------------------------------------------------------------------------------------
const SPHERE_R = 1.06;

function sphereParts() {
  // Äußerer Meridianring (Zifferblatt)
  const dial = circle3([0, 0, 0], SPHERE_R, [1, 0, 0], [0, 1, 0], 64);
  const innerDial = circle3([0, 0, 0], SPHERE_R * 0.91, [1, 0, 0], [0, 1, 0], 56);
  // Schräg um 23.5° geneigter Ekliptik-Tierkreisring in voller 3D-Tiefe (gestaffelte Radien für klaren Abstand)
  const tilt = 0.41;
  const ecliptic = circle3([0, 0, 0], SPHERE_R * 0.96, [Math.cos(tilt), Math.sin(tilt), 0], [0, 0, 1], 56);
  // Äquatorialring + 3D-Meridianbogen
  const equator = circle3([0, 0, 0], SPHERE_R * 0.92, [1, 0, 0], [0, 0.26, 0.965], 52);
  const meridian = circle3([0, 0, 0], SPHERE_R * 0.88, [0, 1, 0], [0.35, 0, 0.936], 48);

  // 12 Stundenstriche + 12 goldene Tierkreis-Leuchtfeuer (0 = 12 Uhr oben)
  const ticks = [];
  const beacons = [];
  for (let h = 0; h < 12; h++) {
    const a = Math.PI / 2 - (h / 12) * TAU;
    const major = h % 3 === 0;
    const r0 = SPHERE_R * (major ? 0.84 : 0.89);
    ticks.push([[Math.cos(a) * r0, Math.sin(a) * r0, 0.02], [Math.cos(a) * (SPHERE_R - 0.01), Math.sin(a) * (SPHERE_R - 0.01), 0.02]]);
    beacons.push(spot(`hour${h}`, [Math.cos(a) * (SPHERE_R + 0.045), Math.sin(a) * (SPHERE_R + 0.045), 0.02], major ? 4 : 2, major ? 0.032 : 0.02));
  }
  return [
    curves('dial', [dial, innerDial], { w: 1.05 }),
    curves('ecliptic', [ecliptic], { w: 1.05 }),
    curves('armillary', [equator, meridian], { w: 0.78 }),
    curves('tick', ticks, { w: 1.0 }),
    ...beacons,
  ];
}

// Zwei kunstvolle Astrolabium-Zeiger (Sonnen-Stundenzeiger & Sternen-Minutenzeiger, bei Winkel 0 nach 12 Uhr)
function sunHandParts() {
  const z = 0.16;
  const shaft = [[0, -0.18, z], [0, 0.72, z]];
  const sunRing = circle3([0, 0.46, z], 0.085, [1, 0, 0], [0, 1, 0], 18);
  const tip = [[-0.045, 0.64, z], [0, 0.78, z], [0.045, 0.64, z]];
  return [curves('sunHand', [shaft, sunRing, tip], { w: 1.1 })];
}

function starHandParts() {
  const z = 0.21;
  const pointer = { pts: [[0, 0.94, z], [-0.038, 0.14, z], [0, -0.22, z], [0.038, 0.14, z]], closed: true };
  return [curves('starHand', [pointer], { w: 1.15 }), spot('starTip', [0, 0.96, z], 2, 0.02)];
}

// 12 äußere goldene Feuerwerks-Koronabögen rund um die Weltenuhr
function coronaSlots(count) {
  const rays = 12;
  const per = share(count, Array(rays).fill(1));
  const out = [];
  per.forEach((c, ri) => {
    const aBase = Math.PI / 2 - (ri / rays) * TAU;
    for (let i = 0; i < c; i++) {
      const f = (i + 0.5) / Math.max(1, c); // 0 = Sphärenrand, 1 = äußerste Koronaspitze
      out.push({ ri, f, aBase });
    }
  });
  return out;
}

function coronaPos(slot, bloom, o) {
  // Sanft geschwungene goldene Sonnen-/Feuerwerksbögen rund um die Armillarsphäre
  const r0 = SPHERE_R + 0.06;
  const len = lerp(0.14, 0.46, bloom);
  const r = r0 + len * slot.f;
  const curl = (slot.ri % 2 === 0 ? 1 : -1) * 0.16 * slot.f * slot.f;
  const a = slot.aBase + curl;
  o[0] = Math.cos(a) * r;
  o[1] = Math.sin(a) * r;
  o[2] = -0.08 * slot.f + 0.06 * Math.sin(slot.ri * 1.5);
  return o;
}

function sphereColor(tag) {
  if (tag.startsWith('hour')) return GOLD;
  if (tag === 'ecliptic') return mix(GOLD, ORANGE, 0.3);
  if (tag === 'tick') return WARM;
  if (tag === 'armillary') return mix(CYAN, BLUE, 0.35);
  return mix(DIAMOND, CYAN, 0.3);
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Grandiose astronomische Uhrwerkssphäre im ewigen Gleichlauf
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 14;

function celestialClockwork3d(n, caption) {
  const k = Math.min(n, CAP);
  const [nSph, nG0, nG1, nG2, nH, nM, nCor] = share(k, [0.35, 0.19, 0.13, 0.095, 0.045, 0.05, 0.14]);
  const mSph = assemble(sphereParts(), nSph);
  const mG0 = assemble(gearParts(GEARS[0], 'g0'), nG0);
  const mG1 = assemble(gearParts(GEARS[1], 'g1'), nG1);
  const mG2 = assemble(gearParts(GEARS[2], 'g2'), nG2);
  const mH = assemble(sunHandParts(), nH);
  const mM = assemble(starHandParts(), nM);
  const sCor = coronaSlots(nCor);

  const O1 = nSph, O2 = O1 + nG0, O3 = O2 + nG1, O4 = O3 + nG2, O5 = O4 + nH, O6 = O5 + nM;
  const cols = [
    ...mSph.pts.map((_, i) => sphereColor(mSph.tags[i])),
    ...mG0.pts.map((_, i) => (mG0.tags[i].endsWith('Axle') ? WARM : GOLD)),
    ...mG1.pts.map((_, i) => (mG1.tags[i].endsWith('Axle') ? WARM : mix(GOLD, ORANGE, 0.38))),
    ...mG2.pts.map((_, i) => (mG2.tags[i].endsWith('Axle') ? WARM : mix(ORANGE, GOLD, 0.28))),
    ...mH.pts.map(() => GOLD),
    ...mM.pts.map(() => DIAMOND),
    ...sCor.map((c) => (c.f < 0.55 ? mix(GOLD, ORANGE, c.f * 1.4) : mix(ORANGE, VIOLET, (c.f - 0.55) / 0.45))),
  ];

  // Exaktes Übersetzungsverhältnis 1 : -1.5 : 2
  const W_BASE = 0.24;
  const pose = (j, t, o) => {
    if (j < O1) {
      const p = mSph.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < O2) {
      const p = mG0.pts[j - O1];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, W_BASE * GEARS[0].ratio * t, C0[0], C0[1]);
    } else if (j < O3) {
      const p = mG1.pts[j - O2];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, W_BASE * GEARS[1].ratio * t, C1[0], C1[1]);
    } else if (j < O4) {
      const p = mG2.pts[j - O3];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, W_BASE * GEARS[2].ratio * t, C2[0], C2[1]);
    } else if (j < O5) {
      const p = mH.pts[j - O4];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, -0.16 * t - 0.65);
    } else if (j < O6) {
      const p = mM.pts[j - O5];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, -0.38 * t);
    } else {
      coronaPos(sCor[j - O6], 0.85, o);
    }
    yaw(o, 0.28 * Math.sin((t * TAU) / 18));
    pitch(o, 0.16);
    return o;
  };

  const light = (j, t) => {
    if (j < O1) {
      const tag = mSph.tags[j];
      if (tag === 'armillary' || tag === 'ecliptic') return 0.37;
      if (tag.startsWith('hour')) {
        const h = +tag.slice(4);
        const hAng = Math.PI / 2 - (h / 12) * TAU;
        const mAng = Math.PI / 2 - 0.38 * t;
        const align = Math.max(0, Math.cos(hAng - mAng)) ** 10;
        return 0.95 + 0.75 * align;
      }
      return 0.92;
    }
    if (j < O4) return 0.71 + 0.16 * Math.sin(t * 2.2 + j * 0.05);
    if (j < O6) return 1.3;
    const c = sCor[j - O6];
    const [alpha] = burstLight(c.f, t, 4.6, (c.ri % 3) * 0.55);
    return 0.35 + alpha * 1.15;
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.5, 7.0, 10.5, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('sphaere', litPts.slice(0, O1), { rigid: true }),
    part('rad0', litPts.slice(O1, O2), { rigid: true }),
    part('rad1', litPts.slice(O2, O3), { rigid: true }),
    part('rad2', litPts.slice(O3, O4), { rigid: true }),
    part('zeigerH', litPts.slice(O4, O5), { rigid: true }),
    part('zeigerM', litPts.slice(O5, O6), { rigid: true }),
    part('korona', litPts.slice(O6), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Astronomische Weltenuhr im Gleichlauf',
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
// 3D+ Story: Erwachen der Stundenfeuer → Konjunktion um 12 Uhr → Aufblühen der goldenen Feuerwerks-Korona
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_STORY = 17;

function celestialClockworkStory(n, caption) {
  const k = Math.min(n, CAP);
  const [nSph, nG0, nG1, nG2, nH, nM, nCor] = share(k, [0.35, 0.19, 0.13, 0.095, 0.045, 0.05, 0.14]);
  const mSph = assemble(sphereParts(), nSph);
  const mG0 = assemble(gearParts(GEARS[0], 'g0'), nG0);
  const mG1 = assemble(gearParts(GEARS[1], 'g1'), nG1);
  const mG2 = assemble(gearParts(GEARS[2], 'g2'), nG2);
  const mH = assemble(sunHandParts(), nH);
  const mM = assemble(starHandParts(), nM);
  const sCor = coronaSlots(nCor);

  const O1 = nSph, O2 = O1 + nG0, O3 = O2 + nG1, O4 = O3 + nG2, O5 = O4 + nH, O6 = O5 + nM;
  const cols = [
    ...mSph.pts.map((_, i) => sphereColor(mSph.tags[i])),
    ...mG0.pts.map((_, i) => (mG0.tags[i].endsWith('Axle') ? WARM : GOLD)),
    ...mG1.pts.map((_, i) => (mG1.tags[i].endsWith('Axle') ? WARM : mix(GOLD, ORANGE, 0.38))),
    ...mG2.pts.map((_, i) => (mG2.tags[i].endsWith('Axle') ? WARM : mix(ORANGE, GOLD, 0.28))),
    ...mH.pts.map(() => GOLD),
    ...mM.pts.map(() => DIAMOND),
    ...sCor.map((c) => (c.f < 0.55 ? mix(GOLD, ORANGE, c.f * 1.4) : mix(ORANGE, VIOLET, (c.f - 0.55) / 0.45))),
  ];

  // Sanfter, streng monotoner Anlauf der Zahnräder (exaktes Verhältnis 1 : -1.5 : 2 zu jeder Millisekunde!)
  const gearTheta = (t) => {
    const w = 0.26, dur = 3.2;
    if (t <= 0) return 0;
    if (t < dur) { const u = t / dur; return w * dur * (u * u * u - 0.5 * u * u * u * u); }
    return w * (0.5 * dur + (t - dur));
  };
  const ALIGN_T = 10.2;
  // Beide Zeiger laufen streng monoton im Uhrzeigersinn bis zur exakten 12-Uhr-Konjunktion bei ALIGN_T
  const sunAng = (t) => lerp(1.15, 0, ease((t - 1.2) / (ALIGN_T - 1.2)));
  const starAng = (t) => lerp(2.65, 0, ease((t - 1.2) / (ALIGN_T - 1.2)));

  const pose = (j, t, o) => {
    const th = gearTheta(t);
    if (j < O1) {
      const p = mSph.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < O2) {
      const p = mG0.pts[j - O1];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, th * GEARS[0].ratio, C0[0], C0[1]);
    } else if (j < O3) {
      const p = mG1.pts[j - O2];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, th * GEARS[1].ratio, C1[0], C1[1]);
    } else if (j < O4) {
      const p = mG2.pts[j - O3];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, th * GEARS[2].ratio, C2[0], C2[1]);
    } else if (j < O5) {
      const p = mH.pts[j - O4];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, sunAng(t));
    } else if (j < O6) {
      const p = mM.pts[j - O5];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      roll(o, starAng(t));
    } else {
      // Äußere Feuerwerks-Korona blüht ab der Konjunktion streng monoton weit auf
      const bloom = ease((t - ALIGN_T) / 3.4);
      coronaPos(sCor[j - O6], bloom, o);
    }
    yaw(o, -0.24 + 0.52 * ease((t - ALIGN_T) / 6.0));
    pitch(o, 0.16);
    return o;
  };

  const light = (j, t) => {
    const conj = Math.exp(-(((t - ALIGN_T) / 0.85) ** 2));
    const after = smooth((t - ALIGN_T) / 0.9);
    if (j < O1) {
      const tag = mSph.tags[j];
      if (tag === 'armillary' || tag === 'ecliptic') return 0.37;
      if (tag.startsWith('hour')) {
        const h = +tag.slice(4);
        // 12 Stundenleuchtfeuer erwachen reihum im Uhrzeigersinn
        const wake = smooth((t - 0.4 - h * 0.34) / 0.55);
        return 0.2 + 0.85 * wake + (h === 0 ? 0.8 * conj : 0.35 * conj);
      }
      return 0.78 + 0.28 * smooth(t / 2.5) + 0.35 * conj;
    }
    if (j < O4) return 0.55 + 0.21 * smooth((t - 1.0) / 2.2) + 0.4 * conj;
    if (j < O6) return 1.15 + 0.65 * conj;
    // Korona zündet zur Konjunktion mit strahlenden Feuerwerks-Kaskaden
    const c = sCor[j - O6];
    if (t < ALIGN_T - 0.5) return 0.14;
    const [alpha] = burstLight(c.f, t - ALIGN_T, 3.8, (c.ri % 3) * 0.35);
    return 0.14 + after * (0.45 + alpha * 1.25) * sparkle(j, t, 0.78, 1.25);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 5.0, 10.2, 13.6, HOLD_STORY].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('sphaere', litPts.slice(0, O1), { rigid: true }),
    part('rad0', litPts.slice(O1, O2), { rigid: true }),
    part('rad1', litPts.slice(O2, O3), { rigid: true }),
    part('rad2', litPts.slice(O3, O4), { rigid: true }),
    part('zeigerH', litPts.slice(O4, O5), { rigid: true }),
    part('zeigerM', litPts.slice(O5, O6), { rigid: true }),
    part('korona', litPts.slice(O6), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Weltenuhr — Konjunktion und goldene Korona',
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

export const builders = { celestialClockwork3d, celestialClockworkStory };
