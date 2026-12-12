// Phönix — monumentaler 3D-Feuervogel mit geschichteten Schwingen und drei Feuerschweifen (ab 1000 Drohnen, CAP = 840).
// Gebaut als offenes 3D-Linienskelett (kit.js): stolz geschwungener Hals mit Federkrone und Schnabel, zwei weit
// ausladende Schwingen aus je fünf gefächerten Federrippen (weicher, fintenfreier Flügelschlag) und drei lange
// lodernde Schwanzfedern im Farbverlauf Gold → Orange → Rot → Violett.
//
//   phoenix3d:    Majestätischer Segel- und Schwingenflug im 3/4-Schwenk, Feuerimpulse laufen über jede Feder.
//   phoenixStory: Wiedergeburt aus goldener Glut → Erheben und volles Entfalten der Schwingen → strahlender Flug.
import { TAU, GOLD, WARM, ORANGE, RED, VIOLET, mix, smooth, yaw, pitch, chase, sparkle, part, act, share } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 840;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

const fireGrad = (u) => {
  const c = Math.max(0, Math.min(1, u));
  if (c < 0.35) return mix(GOLD, ORANGE, c / 0.35);
  if (c < 0.72) return mix(ORANGE, RED, (c - 0.35) / 0.37);
  return mix(RED, VIOLET, (c - 0.72) / 0.28);
};

// ---------------------------------------------------------------------------------------------------------------------
// Körper, stolzer Hals, Federkrone, geschichtete Flügel und drei Feuerschweife
// ---------------------------------------------------------------------------------------------------------------------
const SHOULDER_X = 0.14, SHOULDER_Y = 0.12, SHOULDER_Z = 0.06;

function bodyParts() {
  // Geschwungene Wirbelsäule & stolze Brust
  const spine = [
    [0, -0.26, -0.08],
    [0, -0.06, 0.04],
    [0, 0.16, 0.14],
    [0, 0.36, 0.19],
    [0, 0.54, 0.24], // Kopf
  ];
  const chestL = [
    [0, -0.24, -0.04],
    [-0.14, -0.02, 0.08],
    [-0.12, 0.18, 0.14],
    [-0.07, 0.42, 0.20],
    [0, 0.54, 0.24],
  ];
  const chestR = chestL.map(([x, y, z]) => [-x, y, z]);
  const breast = [
    [0, -0.22, 0.04],
    [0, 0.02, 0.22],
    [0, 0.24, 0.24],
    [0, 0.46, 0.26],
  ];
  // Scharfer goldener Schnabel
  const beak = [
    [[0, 0.56, 0.26], [0, 0.52, 0.44], [0, 0.45, 0.41], [0, 0.49, 0.26]],
  ];
  // Drei kühn nach hinten geschwungene Kopfkronen-Federn
  const crest = [
    [[0, 0.58, 0.22], [0, 0.76, 0.08], [0, 0.86, -0.10]],
    [[-0.03, 0.57, 0.20], [-0.11, 0.72, 0.06], [-0.16, 0.78, -0.08]],
    [[0.03, 0.57, 0.20], [0.11, 0.72, 0.06], [0.16, 0.78, -0.08]],
  ];
  return [
    curves('torso', [spine, chestL, chestR, breast], { w: 1.05 }),
    curves('beak', beak, { w: 1.15 }),
    curves('crest', crest, { w: 1.1 }),
    spot('eyeL', [-0.045, 0.55, 0.29], 1, 0.018),
    spot('eyeR', [0.045, 0.55, 0.29], 1, 0.018),
  ];
}

// Eine Schwinge (s = +1 rechts, -1 links): Leitkante + 5 geschichtete Federrippen + feine Innenbögen
function wingParts(s) {
  const leading = Array.from({ length: 22 }, (_, i) => {
    const u = i / 21;
    const x = s * (SHOULDER_X + 1.32 * u);
    const y = SHOULDER_Y + 0.36 * Math.sin(u * Math.PI * 0.78) + 0.16 * u;
    const z = SHOULDER_Z + 0.12 * Math.sin(u * Math.PI) - 0.18 * u * u;
    return [x, y, z];
  });
  // 5 gestaffelte Hauptfederrippen, die sich fächerförmig nach außen und hinten auffächern
  const feathers = [0, 1, 2, 3, 4].map((fi) => {
    const f = fi / 4; // 0 = oberste Handschwinge, 1 = innerste Armschwinge
    const uStart = lerp(0.24, 0.06, f);
    const span = lerp(1.44, 0.62, f);
    const tipY = lerp(0.42, -0.26, f);
    const tipZ = lerp(-0.22, -0.16, f);
    return Array.from({ length: 14 }, (_, i) => {
      const q = i / 13;
      const x0 = s * (SHOULDER_X + 0.9 * uStart);
      const y0 = SHOULDER_Y + 0.22 * (1 - f * 0.7);
      const z0 = SHOULDER_Z + 0.05;
      const x = lerp(x0, s * (SHOULDER_X + span), q);
      const arch = 0.14 * Math.sin(q * Math.PI) * (1 - 0.4 * f);
      const y = lerp(y0, tipY, Math.pow(q, 1.15)) + arch;
      const z = lerp(z0, tipZ, q) + 0.05 * Math.sin(q * Math.PI);
      return [x, y, z];
    });
  });
  // Verbindende hintere Federkante für klare Silhouette
  const trailEdge = feathers.map((fe) => fe[fe.length - 1]);
  return [
    curves('lead', [leading], { w: 1.15 }),
    curves('feather', feathers, { w: 1.0 }),
    curves('tip', [trailEdge], { w: 0.72 }),
  ];
}

// 3 lange fließende Feuerschweife (Mitte mit Spitzenraute + zwei äußere Schwungfedern)
function tailParts() {
  const center = Array.from({ length: 24 }, (_, i) => {
    const u = i / 23;
    return [0.06 * Math.sin(u * Math.PI * 1.4), -0.24 - 0.84 * u, -0.06 - 0.26 * u + 0.05 * Math.sin(u * TAU)];
  });
  const flank = (s) => Array.from({ length: 20 }, (_, i) => {
    const u = i / 19;
    return [s * (0.05 + 0.36 * Math.pow(u, 0.85)), -0.24 - 0.72 * u, -0.08 - 0.20 * u];
  });
  // Augen-Raute am Ende der mittleren Schwanzfeder
  const eye = {
    pts: [[0, -0.96, -0.28], [-0.075, -1.04, -0.31], [0, -1.14, -0.34], [0.075, -1.04, -0.31]],
    closed: true,
  };
  return [curves('tail', [center, flank(-1), flank(1), eye], { w: 1.05 })];
}

// Goldene Glut-Spirale für die Story-Wiedergeburt
function emberParts() {
  const rings = [0, 1, 2].map((ri) => {
    const r = 0.26 + ri * 0.26, y = -0.82 + ri * 0.04;
    return {
      pts: Array.from({ length: 30 }, (_, i) => {
        const a = (i / 30) * TAU + ri * 0.5;
        return [Math.cos(a) * r, y + 0.025 * Math.sin(a * 3), Math.sin(a) * r * 0.65];
      }),
      closed: true,
    };
  });
  return [curves('ember', rings, { w: 1.0 })];
}

// Flügelschlag um die Schulter (s = +1 rechts, -1 links): sanfte Welle vom Ansatz zur Spitze
function flapWing(p, s, flapAngle, spread, o) {
  const dx = (p[0] - s * SHOULDER_X) * spread;
  const dy = p[1] - SHOULDER_Y;
  const dz = p[2] - SHOULDER_Z;
  const u = Math.min(1, Math.abs(dx) / 1.45);
  const a = s * flapAngle * (0.45 + 0.55 * u);
  const c = Math.cos(a), sn = Math.sin(a);
  o[0] = s * SHOULDER_X + dx * c - dy * sn;
  o[1] = SHOULDER_Y + dx * sn + dy * c;
  o[2] = SHOULDER_Z + dz - 0.14 * (1 - spread) * u;
  return o;
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D: Monumentaler Phönix im ruhigen, kraftvollen Schwingenflug
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_3D = 13;

function phoenix3d(n, caption) {
  const k = Math.min(n, CAP);
  const [nBody, nWL, nWR, nTail] = share(k, [0.19, 0.32, 0.32, 0.17]);
  const mBody = assemble(bodyParts(), nBody);
  const mWL = assemble(wingParts(-1), nWL);
  const mWR = assemble(wingParts(1), nWR);
  const mTail = assemble(tailParts(), nTail);

  const O_WL = nBody, O_WR = O_WL + nWL, O_TA = O_WR + nWR;
  const cols = [
    ...mBody.pts.map((p, i) => {
      const t = mBody.tags[i];
      if (t === 'beak' || t.startsWith('eye')) return WARM;
      if (t === 'crest') return mix(GOLD, ORANGE, Math.max(0, (p[1] - 0.56) / 0.32));
      return mix(GOLD, ORANGE, 0.25 + 0.35 * Math.max(0, (0.5 - p[1]) / 0.8));
    }),
    ...mWL.pts.map((p) => fireGrad(Math.min(1, Math.abs(p[0]) / 1.52))),
    ...mWR.pts.map((p) => fireGrad(Math.min(1, Math.abs(p[0]) / 1.52))),
    ...mTail.pts.map((p) => fireGrad(Math.min(1, (-0.2 - p[1]) / 0.94))),
  ];

  const FLAP_PERIOD = 3.8;
  const pose = (j, t, o) => {
    const phase = (t * TAU) / FLAP_PERIOD;
    // Gleichmäßiger periodischer Flügelschlag (ohne Finte, ohne Anfangssprung)
    const flap = 0.25 * Math.sin(phase);
    const lift = -0.045 * Math.sin(phase); // Körper hebt sich leicht im Abschlag
    if (j < O_WL) {
      const p = mBody.pts[j];
      o[0] = p[0]; o[1] = p[1] + lift; o[2] = p[2];
    } else if (j < O_WR) {
      const p = mWL.pts[j - O_WL];
      const u = Math.min(1, Math.abs(p[0] + SHOULDER_X) / 1.45);
      flapWing(p, -1, 0.25 * Math.sin(phase - u * 0.55), 1, o);
      o[1] += lift;
    } else if (j < O_TA) {
      const p = mWR.pts[j - O_WR];
      const u = Math.min(1, Math.abs(p[0] - SHOULDER_X) / 1.45);
      flapWing(p, 1, 0.25 * Math.sin(phase - u * 0.55), 1, o);
      o[1] += lift;
    } else {
      const p = mTail.pts[j - O_TA];
      const u = Math.max(0, Math.min(1, (-0.22 - p[1]) / 0.92));
      o[0] = p[0] + 0.055 * u * Math.sin(phase - u * 1.4);
      o[1] = p[1] + lift;
      o[2] = p[2] + 0.06 * u * Math.sin(phase - u * 1.6);
    }
    yaw(o, 0.28 * Math.sin((t * TAU) / 16));
    pitch(o, 0.14);
    return o;
  };

  const light = (j, t) => {
    if (j < O_WL) {
      const tag = mBody.tags[j];
      if (tag === 'beak' || tag.startsWith('eye')) return 1.45;
      return 1.05 + 0.25 * Math.sin(t * 2.4 + mBody.pts[j][1] * 3);
    }
    if (j < O_TA) {
      const p = j < O_WR ? mWL.pts[j - O_WL] : mWR.pts[j - O_WR];
      return chase(Math.abs(p[0]), t, 0.85, 0.95, 0.72, 1.55);
    }
    const p = mTail.pts[j - O_TA];
    return chase(-p[1], t, 0.75, 0.62, 0.65, 1.55);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 1.0, 2.0, 3.8, 7.6, 11.4, HOLD_3D].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('koerper', litPts.slice(0, O_WL), { rigid: true }),
    part('fluegelL', litPts.slice(O_WL, O_WR), { rigid: true }),
    part('fluegelR', litPts.slice(O_WR, O_TA), { rigid: true }),
    part('schweif', litPts.slice(O_TA), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Phönix im majestätischen Feuerflug',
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
// 3D+ Story: Wiedergeburt aus goldener Glut in den voll entfalteten Flug
// ---------------------------------------------------------------------------------------------------------------------
const HOLD_STORY = 16;

function phoenixStory(n, caption) {
  const k = Math.min(n, CAP);
  const [nBody, nWL, nWR, nTail, nEmber] = share(k, [0.16, 0.27, 0.27, 0.15, 0.15]);
  const mBody = assemble(bodyParts(), nBody);
  const mWL = assemble(wingParts(-1), nWL);
  const mWR = assemble(wingParts(1), nWR);
  const mTail = assemble(tailParts(), nTail);
  const mEmber = assemble(emberParts(), nEmber);

  const O_WL = nBody, O_WR = O_WL + nWL, O_TA = O_WR + nWR, O_EM = O_TA + nTail;
  const cols = [
    ...mBody.pts.map((p, i) => (mBody.tags[i] === 'beak' || mBody.tags[i].startsWith('eye') ? WARM : mix(GOLD, ORANGE, 0.25 + 0.35 * Math.max(0, (0.5 - p[1]) / 0.8)))),
    ...mWL.pts.map((p) => fireGrad(Math.min(1, Math.abs(p[0]) / 1.52))),
    ...mWR.pts.map((p) => fireGrad(Math.min(1, Math.abs(p[0]) / 1.52))),
    ...mTail.pts.map((p) => fireGrad(Math.min(1, (-0.2 - p[1]) / 0.94))),
    ...mEmber.pts.map((p) => mix(GOLD, ORANGE, Math.min(1, Math.hypot(p[0], p[2]) / 0.85))),
  ];

  // Phase 1 (0–2.8s): Glut erwacht; Phase 2 (2.8–9.2s): Phönix steigt auf & entfaltet Schwingen monoton;
  // kurze majestätische Pause (9.2–10.0s, toRest = true → null Finten!); Phase 3 (10.0–16s): volle Schwingen & Hero-Schwenk
  const RISE_T0 = 2.8, RISE_DUR = 6.4, SOAR_T0 = 10.0;

  const pose = (j, t, o) => {
    const riseU = ease((t - RISE_T0) / RISE_DUR);
    const spread = lerp(0.36, 1.0, ease((t - 3.2) / 5.4));
    const liftY = lerp(-0.46, 0.20, riseU);
    // Beim Entfalten heben sich die Flügel monoton von -0.28 auf +0.18; nach 0.8s Ruhe schlagen sie gleichmäßig
    const unfoldAng = lerp(-0.28, 0.18, ease((t - 3.2) / 5.6));
    const soarBeat = t > SOAR_T0 ? -0.26 * (0.5 - 0.5 * Math.cos(((t - SOAR_T0) * TAU) / 3.4)) : 0;
    const wingAng = unfoldAng + soarBeat;

    if (j < O_WL) {
      const p = mBody.pts[j];
      o[0] = p[0]; o[1] = p[1] + liftY; o[2] = p[2];
    } else if (j < O_WR) {
      flapWing(mWL.pts[j - O_WL], -1, wingAng, spread, o);
      o[1] += liftY;
    } else if (j < O_TA) {
      flapWing(mWR.pts[j - O_WR], 1, wingAng, spread, o);
      o[1] += liftY;
    } else if (j < O_EM) {
      const p = mTail.pts[j - O_TA];
      o[0] = p[0]; o[1] = p[1] + liftY; o[2] = p[2];
    } else {
      // Glutringe dehnen sich beim Aufstieg sanft nach außen und steigen leicht mit auf
      const p = mEmber.pts[j - O_EM];
      const sc = lerp(1.0, 1.28, ease((t - 3.0) / 6.5));
      o[0] = p[0] * sc; o[1] = p[1] + 0.14 * ease((t - 3.0) / 7.0); o[2] = p[2] * sc;
    }
    yaw(o, -0.18 + 0.42 * ease((t - SOAR_T0) / 5.6));
    pitch(o, 0.14);
    return o;
  };

  const light = (j, t) => {
    const ignite = smooth((t - 2.2) / 2.2);
    if (j < O_WL) {
      const tag = mBody.tags[j];
      if (tag === 'beak' || tag.startsWith('eye')) return 0.35 + 1.15 * ignite;
      return 0.25 + 0.95 * ignite;
    }
    if (j < O_TA) {
      const p = j < O_WR ? mWL.pts[j - O_WL] : mWR.pts[j - O_WR];
      const dist = Math.abs(p[0]);
      const lit = smooth((t - 2.6 - dist * 1.1) / 1.0);
      return 0.18 + lit * chase(dist, t, 0.9, 0.95, 0.72, 1.65);
    }
    if (j < O_EM) {
      const p = mTail.pts[j - O_TA];
      const lit = smooth((t - 3.4 - (-0.2 - p[1]) * 0.9) / 1.0);
      return 0.18 + lit * chase(-p[1], t, 0.8, 0.65, 0.68, 1.6);
    }
    // Goldene Glut: hell am Start, funkelt beim Aufstieg nach
    return (1.25 - 0.35 * smooth((t - 8.5) / 3.0)) * sparkle(j, t, 0.75, 1.3);
  };

  const at = (t) => Array.from({ length: k }, (_, j) => [...pose(j, t, [0, 0, 0]), ...cols[j]]);
  const litPts = at(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const fitPts = [0, 3.2, 6.5, 9.6, 11.7, 13.4, HOLD_STORY].flatMap((t) => at(t).map((p) => p.slice(0, 3)));
  const parts = [
    part('koerper', litPts.slice(0, O_WL), { rigid: true }),
    part('fluegelL', litPts.slice(O_WL, O_WR), { rigid: true }),
    part('fluegelR', litPts.slice(O_WR, O_TA), { rigid: true }),
    part('schweif', litPts.slice(O_TA, O_EM), { rigid: true }),
    part('glut', litPts.slice(O_EM), { rigid: true }),
    ...(rest.length ? [part('reserve', rest, { rigid: true })] : []),
  ];

  return {
    beats: [{
      ...act(parts, {
        caption: caption || 'Phönix erhebt sich aus der Glut',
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

export const builders = { phoenix3d, phoenixStory };
