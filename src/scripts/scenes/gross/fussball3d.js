// 3D-Fußball — exakter geodätischer Ikosaederstumpf mit Stadion-Lichtring (ab 400/500 Drohnen, CAP = 480).
// Mathematisch exaktes Buckyball-Drahtgitter (12 Fünfecke, 20 Sechsecke, 60 Ecken, 90 Kanten auf der Kugel):
// helle weiße Sechsecknähte, leuchtende Cyan-/Gold-Fünfeckakzente und goldene Fünfeckzentren, umkreist von
// einem schräg geneigten Stadion-Flutlichtring.
//
//   soccerBall3d:    Präzise 3D-Rotation des geodätischen Fußballs im schwingenden Stadion-Lichtring.
//   soccerBallStory: Der Ball dreht hoch → goldene Fünfecke zünden → feierlicher goldener Sternen-Ausbruch.
import { TAU, GOLD, WARM, ORANGE, CYAN, BLUE, DIAMOND, mix, smooth, yaw, roll, pitch, chase, sparkle, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 480;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const L = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / L, a[1] / L, a[2] / L]; };

// ---------------------------------------------------------------------------------------------------------------------
// Mathematisch exakter Ikosaederstumpf (Truncated Icosahedron, Radius R)
// ---------------------------------------------------------------------------------------------------------------------
const BALL_R = 0.72;

const SOCCER_GEO = (() => {
  const phi = (1 + Math.sqrt(5)) / 2;
  const ico = [];
  for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
    ico.push([0, s1, s2 * phi], [s1, s2 * phi, 0], [s2 * phi, 0, s1]);
  }
  const adj = Array.from({ length: 12 }, () => []);
  for (let i = 0; i < 12; i++) {
    for (let j = i + 1; j < 12; j++) {
      const d = Math.hypot(ico[i][0] - ico[j][0], ico[i][1] - ico[j][1], ico[i][2] - ico[j][2]);
      if (d < 2.1) { adj[i].push(j); adj[j].push(i); }
    }
  }
  const trunc = (i, j) => {
    const a = ico[i], b = ico[j];
    const p = norm([(2 * a[0] + b[0]) / 3, (2 * a[1] + b[1]) / 3, (2 * a[2] + b[2]) / 3]);
    return [p[0] * BALL_R, p[1] * BALL_R, p[2] * BALL_R];
  };
  const pentagons = [];
  const centers = [];
  for (let i = 0; i < 12; i++) {
    const nrm = norm(ico[i]);
    const ref = Math.abs(nrm[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const e1 = norm(cross(nrm, ref)), e2 = cross(nrm, e1);
    const ordered = [...adj[i]].sort((a, b) => {
      const da = [ico[a][0] - ico[i][0], ico[a][1] - ico[i][1], ico[a][2] - ico[i][2]];
      const db = [ico[b][0] - ico[i][0], ico[b][1] - ico[i][1], ico[b][2] - ico[i][2]];
      return Math.atan2(dot(da, e2), dot(da, e1)) - Math.atan2(dot(db, e2), dot(db, e1));
    });
    pentagons.push({ pts: ordered.map((j) => trunc(i, j)), closed: true });
    centers.push([nrm[0] * (BALL_R * 0.985), nrm[1] * (BALL_R * 0.985), nrm[2] * (BALL_R * 0.985)]);
  }
  const hexEdges = [];
  for (let i = 0; i < 12; i++) {
    for (const j of adj[i]) if (j > i) hexEdges.push([trunc(i, j), trunc(j, i)]);
  }
  return { pentagons, hexEdges, centers };
})();

function ballParts() {
  return [
    curves('pent', SOCCER_GEO.pentagons, { w: 1.05 }),
    curves('hex', SOCCER_GEO.hexEdges, { w: 1.0 }),
    ...SOCCER_GEO.centers.map((c) => spot('center', c, 1, 0.02, c)),
  ];
}

// Schräg geneigter Stadion-Lichtring um den Fußball
function ringSlots(count) {
  const [nOuter, nInner] = share(count, [0.62, 0.38]);
  const out = [];
  for (let i = 0; i < nOuter; i++) {
    const a = (i / nOuter) * TAU;
    out.push({ r: 1.12, a, ring: 0 });
  }
  for (let i = 0; i < nInner; i++) {
    const a = (i / nInner) * TAU + 0.15;
    out.push({ r: 0.98, a, ring: 1 });
  }
  return out;
}

function ringPoint(slot, sc, o) {
  const r = slot.r * sc;
  o[0] = Math.cos(slot.a) * r;
  o[1] = slot.ring ? 0.05 : -0.05;
  o[2] = Math.sin(slot.a) * r;
  pitch(o, 0.42);
  roll(o, 0.24);
  return o;
}

// 10 symmetrische 3D-Sieges-Sternenstrahlen für die Story-Fassung (ruhen eng am Ring und strahlen beim Torjubel auf)
function starBurstSlots(count) {
  const rays = 10;
  const per = share(count, Array(rays).fill(1));
  const out = [];
  per.forEach((c, ri) => {
    const az = (ri / rays) * TAU + 0.18;
    const el = ((ri % 2 === 0 ? 1 : -1) * 0.42) + 0.12 * Math.sin(ri * 2.1);
    const dir = norm([Math.cos(az) * Math.cos(el), Math.sin(el) + 0.12, Math.sin(az) * Math.cos(el)]);
    for (let i = 0; i < c; i++) {
      const f = (i + 0.5) / Math.max(1, c); // 0 = innen, 1 = Spitze des Strahls
      out.push({ ri, f, dir });
    }
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Geodätischer 3D-Fußball mit schwebendem Stadion-Lichtring
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 13;

function soccerBall3d(n, caption) {
  const k = Math.min(n, CAP);
  const [nBall, nRing] = share(k, [0.76, 0.24]);
  const mBall = assemble(ballParts(), nBall);
  const sRing = ringSlots(nRing);

  const cols = [
    ...mBall.pts.map((_, i) => {
      const t = mBall.tags[i];
      if (t === 'center') return GOLD;
      if (t === 'pent') return mix(CYAN, GOLD, 0.3);
      return DIAMOND;
    }),
    ...sRing.map((s) => (s.ring === 0 ? mix(CYAN, DIAMOND, 0.35) : GOLD)),
  ];

  const SPIN_W = 0.32;
  const pose = (j, t, o) => {
    if (j < nBall) {
      const p = mBall.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      // Gleichmäßige 3D-Drehung um leicht gekippte Achse (Tempo <= 0.24 → extrem sauber)
      yaw(o, SPIN_W * t);
      pitch(o, 0.28);
      roll(o, 0.18);
    } else {
      const s = sRing[j - nBall];
      ringPoint(s, 1, o);
      yaw(o, 0.16 * Math.sin((t * TAU) / 14));
    }
    return o;
  };

  const light = (j, t) => {
    if (j < nBall) {
      const tag = mBall.tags[j];
      if (tag === 'center') return 1.25 + 0.35 * Math.sin(t * 2.5 + j);
      if (tag === 'pent') return 1.05 + 0.25 * Math.sin(t * 1.8 + mBall.pts[j][1] * 2);
      return 0.98;
    }
    const s = sRing[j - nBall];
    return chase(s.a / TAU, t, s.ring === 0 ? 0.34 : -0.26, 0.25, 0.45, 1.65);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.5, 7.0, 10.5, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('ball', litPts.slice(0, nBall), { rigid: true }),
    part('ring', litPts.slice(nBall), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Geodätischer 3D-Fußball im Lichtring',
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
// 3D+ Story: Ball dreht hoch → Stadionring öffnet zur Krone → goldener Sternen-Ausbruch
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_STORY = 16;

function soccerBallStory(n, caption) {
  const k = Math.min(n, CAP);
  const [nBall, nRing, nStars] = share(k, [0.66, 0.17, 0.17]);
  const mBall = assemble(ballParts(), nBall);
  const sRing = ringSlots(nRing);
  const sStars = starBurstSlots(nStars);

  const O_RI = nBall, O_ST = O_RI + nRing;
  const cols = [
    ...mBall.pts.map((_, i) => (mBall.tags[i] === 'center' ? GOLD : mBall.tags[i] === 'pent' ? mix(CYAN, GOLD, 0.35) : DIAMOND)),
    ...sRing.map((s) => (s.ring === 0 ? mix(CYAN, DIAMOND, 0.35) : GOLD)),
    ...sStars.map((s) => mix(GOLD, ORANGE, 0.2 + 0.55 * s.f)),
  ];

  // Sanft beschleunigende, rein monotone Rotation des Balls (analytisches Integral, 0.16 → 0.35 rad/s)
  const spinAngle = (t) => {
    const w0 = 0.16, dw = 0.19, dur = 5.5;
    if (t <= 0) return w0 * t;
    if (t < dur) { const u = t / dur; return w0 * t + dw * dur * (u * u * u - 0.5 * u * u * u * u); }
    return w0 * t + dw * (0.5 * dur + (t - dur));
  };
  const BURST_T0 = 6.2, BURST_DUR = 3.8;

  const pose = (j, t, o) => {
    if (j < O_RI) {
      const p = mBall.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      yaw(o, spinAngle(t));
      pitch(o, 0.28);
      roll(o, 0.18);
    } else if (j < O_ST) {
      const sc = lerp(1.02, 1.22, ease((t - 5.6) / 3.8));
      ringPoint(sRing[j - O_RI], sc, o);
    } else {
      // Goldener Sternen-Ausbruch: weitet sich rein monoton strahlenförmig nach außen (null Umkehr, null Finte)
      const st = sStars[j - O_ST];
      const u = ease((t - BURST_T0) / BURST_DUR);
      const r = lerp(0.80 + 0.10 * st.f, 0.94 + 0.64 * st.f, u);
      o[0] = st.dir[0] * r;
      o[1] = st.dir[1] * r;
      o[2] = st.dir[2] * r;
    }
    return o;
  };

  const light = (j, t) => {
    const burst = smooth((t - BURST_T0) / 0.8);
    if (j < O_RI) {
      const tag = mBall.tags[j];
      if (tag === 'center') return 1.15 + 0.7 * Math.exp(-(((t - BURST_T0) / 0.8) ** 2)) + 0.25 * burst;
      if (tag === 'pent') return 1.0 + 0.45 * Math.exp(-(((t - BURST_T0) / 1.0) ** 2));
      return 0.96;
    }
    if (j < O_ST) {
      const s = sRing[j - O_RI];
      return chase(s.a / TAU, t, 0.26 + 0.22 * burst, 0.25, 0.48, 1.7);
    }
    // Sternen-Ausbruch glüht erst schwach am Ball, zündet beim Ausbruch und funkelt im Siegesjubel
    const st = sStars[j - O_ST];
    if (t < BURST_T0 - 0.5) return 0.14;
    const wave = Math.exp(-((((st.f - (t - BURST_T0) * 0.42) / 0.26) ** 2)));
    return 0.14 + burst * (0.85 + 0.65 * wave) * sparkle(j, t, 0.72, 1.32);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 4.0, 7.5, 10.5, HOLD_STORY].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('ball', litPts.slice(0, O_RI), { rigid: true }),
    part('ring', litPts.slice(O_RI, O_ST), { rigid: true }),
    part('sterne', litPts.slice(O_ST), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || '3D-Fußball mit goldenem Sternenjubel',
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

export const builders = { soccerBall3d, soccerBallStory };
