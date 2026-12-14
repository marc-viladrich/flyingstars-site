// Großes Motiv: Kristall-Weinglas mit schwingender Weinwelle & Tropfenkrone (3D und 3D+, ab 900/1000 Drohnen,
// optimal bis 780 beleuchtete Drohnen).
// Monumentales 3D-Kristallglas (schlanker Tulpenkelch, langer Stiel, weiter Fuß) mit tiefrotem,
// wirbelndem Rubin-/Roségold-Wein im Kelch sowie einer asymmetrischen 3D-Weinwelle samt funkelnder
// Tropfenkrone, die sich schwungvoll über den geneigten Glasrand erhebt.
//
//   wineGlass3d: das Glas steht leicht geneigt im sanften 3D-Schwenk; der Wein wirbelt stetig im Kelch,
//     Lichtwellen laufen durch den aufsteigenden Schwall und die schwebenden Roségold-Tropfen.
//   wineGlassStory: das Glas steht zunächst aufrecht und ruhig, neigt sich dann streng monoton ohne
//     Ausholen; der Rubinwein steigt am Kelchrand empor und bricht streng monoton als geschwungene
//     3D-Welle mit glitzernder Tropfenkrone über den Rand aus.
import { TAU, GOLD, RED, PINK, DIAMOND, mix, smooth, yaw, roll, pitch, part, act, chase, sparkle, share } from '../../show-motion.js';
import { curves, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 780;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const clampRGB = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))));

// Farben (ohne reines Warmweiß -> Kristall und Wein behalten ihren Ton)
const CRYSTAL = clampRGB([194, 234, 255]);
const CRYSTAL_RIM = clampRGB([212, 240, 255]);
const CRIMSON = clampRGB([210, 22, 58]);
const RUBY = clampRGB([242, 48, 86]);
const ROSEGOLD = clampRGB([255, 166, 146]);
const DROP_GOLD = clampRGB(mix(GOLD, PINK, 0.42));

// Glattes C-unendlich-Profil des Tulpenkelchs von Kelchboden (-0.22) bis Rand (+0.72): keine Knicke in der Beschleunigung!
function bowlR(y) {
  const u = Math.max(0, Math.min(1, (y + 0.22) / 0.94));
  // Sanft ausbauchender Tulpenkelch: 0.052 am Boden -> 0.52 Bauch (u ≈ 0.48) -> 0.39 Rand (u = 1)
  return 0.052 + 0.338 * u + 0.275 * Math.sin(Math.PI * Math.pow(u, 0.68));
}
const BOWL_PROFILE = Array.from({ length: 19 }, (_, i) => {
  const y = lerp(-0.22, 0.72, i / 18);
  return [bowlR(y), y];
});

/** Kubische Bézierkurve in 3D. */
function bez3(ctrl, u) {
  const v = 1 - u;
  return [0, 1, 2].map((c) => (
    v * v * v * ctrl[0][c]
    + 3 * v * v * u * ctrl[1][c]
    + 3 * v * u * u * ctrl[2][c]
    + u * u * u * ctrl[3][c]
  ));
}

const circleY = (r, y, k = 48) => ({
  pts: Array.from({ length: k }, (_, i) => {
    const a = (i / k) * TAU;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  }),
  closed: true,
});

function buildModel(k) {
  const [nGlass, nWine, nSplash] = share(k, [1.0, 0.44, 0.42]);

  // 1. Kristallglas-Skelett: Fuß, Stiel, Tulpenkelch
  const glassLines = [];
  // Weiter Fuß mit Innenring und 6 feinen Fußrippen
  glassLines.push(circleY(0.44, -1.04, 48), circleY(0.22, -0.99, 32));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    glassLines.push([[Math.cos(a) * 0.05, -0.95, Math.sin(a) * 0.05], [Math.cos(a) * 0.44, -1.04, Math.sin(a) * 0.44]]);
  }
  // Schlanker Stiel (4 Kristalllinien + Knauf unter dem Kelch)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    glassLines.push([[Math.cos(a) * 0.044, -0.96, Math.sin(a) * 0.044], [Math.cos(a) * 0.044, -0.22, Math.sin(a) * 0.044]]);
  }
  glassLines.push(circleY(0.072, -0.24, 18));
  // Kelch: 8 geschwungene Meridiane + 4 Ringe
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    glassLines.push(BOWL_PROFILE.map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]));
  }
  const ringHeights = [-0.04, 0.2, 0.48, 0.72];
  for (const y of ringHeights) glassLines.push(circleY(bowlR(y), y, 48));

  const glassAsm = assemble([curves('glas', glassLines, { w: 1 })], nGlass);
  const glass = glassAsm.pts.map((p) => ({
    p,
    rim: p[1] > 0.66,
    col: p[1] > 0.66 ? CRYSTAL_RIM : CRYSTAL,
  }));

  // 2. Wirbelnder Wein im Kelch: Meniskus-Ring + 2 tiefere Schichten + 4 innere Wirbelbahnen (getrennte Radien -> keine Kollision)
  const [nMen, nMid, nLow, nSwirl] = share(nWine, [0.4, 0.24, 0.16, 0.2]);
  const wine = [];
  const addRing = (cnt, yBase, waveAmp, colA, colB) => {
    for (let i = 0; i < cnt; i++) {
      const a = (i / cnt) * TAU;
      wine.push({ a, yBase, waveAmp, rFrac: 0.86, swirlSpeed: 0.42, col: clampRGB(mix(colA, colB, 0.5 + 0.5 * Math.cos(a))) });
    }
  };
  addRing(nMen, 0.24, 0.05, RUBY, ROSEGOLD);
  addRing(nMid, 0.06, 0.03, CRIMSON, RUBY);
  addRing(nLow, -0.1, 0.014, CRIMSON, CRIMSON);
  // 4 spiralförmige Strömungslinien im inneren Kern (rFrac = 0.68, gleicher Drehtakt 0.42 -> immer frei von den Ringen)
  const perSwirl = share(nSwirl, [1, 1, 1, 1]);
  perSwirl.forEach((cnt, s) => {
    for (let i = 0; i < cnt; i++) {
      const u = (i + 0.5) / cnt;
      const a = (s / 4) * TAU + u * 1.45;
      const yBase = lerp(-0.14, 0.2, u);
      wine.push({ a, yBase, waveAmp: 0.04 * u, rFrac: 0.68, swirlSpeed: 0.42, col: clampRGB(mix(CRIMSON, ROSEGOLD, u * 0.72)) });
    }
  });

  // 3. Asymmetrische 3D-Weinwelle & Tropfenkrone über dem rechten Kelchrand
  const nDrops = Math.max(14, Math.min(20, Math.round(nSplash * 0.12)));
  const nWaves = nSplash - nDrops;
  const waveCtrls = [
    // Hauptkamm: schwingt vom rechten Rand (+0.34, +0.68) hoch und schwungvoll nach rechts außen
    [[0.26, 0.58, 0.05], [0.5, 0.98, 0.12], [0.8, 1.18, 0.14], [1.06, 0.92, 0.06]],
    // Vorderer Wirbelbogen: krümmt sich vorn herum (+z >= 0.26 -> sauber getrennt vom Hauptkamm)
    [[0.16, 0.54, 0.28], [0.42, 0.88, 0.38], [0.72, 1.04, 0.32], [0.96, 0.78, 0.22]],
    // Hinterer Schwungbogen: gibt der Welle plastische 3D-Tiefe (-z <= -0.16)
    [[0.18, 0.55, -0.22], [0.46, 0.92, -0.28], [0.74, 1.12, -0.2], [0.98, 0.86, -0.14]],
    // Hoher Peitschenkamm obenauf (klar über dem Hauptkamm)
    [[0.02, 0.64, 0.0], [0.28, 1.12, 0.04], [0.6, 1.32, 0.02], [0.88, 1.18, -0.04]],
  ];
  const perWave = share(nWaves, [1.2, 1.0, 0.95, 0.95]);
  const splash = [];
  waveCtrls.forEach((ctrl, wi) => {
    const cnt = perWave[wi];
    for (let i = 0; i < cnt; i++) {
      const s = (i + 0.5) / cnt;
      const goal = bez3(ctrl, s);
      // Ruhepunkt im oberen Kelch (Story-Start): 4 getrennte Höhenringe über 230° -> gleiche Orientierung wie die Welle
      const y0 = 0.36 + wi * 0.09;
      const a0 = -1.7 + s * 3.4 + wi * 0.22;
      const r0 = bowlR(y0) * 0.8;
      const start = [Math.cos(a0) * r0, y0, Math.sin(a0) * r0];
      const col = clampRGB(s < 0.55 ? mix(CRIMSON, RUBY, s / 0.55) : mix(RUBY, ROSEGOLD, (s - 0.55) / 0.45));
      splash.push({ start, goal, s, wi, drop: false, col });
    }
  });

  // Tropfenkrone: funkelnde Tropfen entlang des ballistischen Bogens über der Welle
  for (let i = 0; i < nDrops; i++) {
    const u = (i + 0.5) / nDrops;
    const bx = lerp(0.24, 1.2, u);
    const by = 0.96 + 0.48 * Math.sin(Math.PI * (0.12 + 0.78 * u)) + 0.08 * Math.cos(i * 2.1);
    const bz = 0.28 * Math.sin(i * 1.9 + 0.4);
    const a0 = 1.45 + u * 2.8;
    const y0 = lerp(0.42, 0.66, u);
    const r0 = bowlR(y0) * 0.62;
    const start = [Math.cos(a0) * r0, y0, Math.sin(a0) * r0];
    splash.push({ start, goal: [bx, by, bz], s: u, wi: 4, drop: true, col: i % 3 === 0 ? DROP_GOLD : ROSEGOLD });
  }

  return { glass, wine, splash, k };
}

/** Position einer Weindrohne im Kelchrahmen (wirbelt stetig, bleibt glatt und sicher innerhalb der Kelchwand). */
function winePos(w, t, surge, o) {
  const ang = w.a + w.swirlSpeed * t;
  // Schräger Flüssigkeitsspiegel skaliert weich mit der Höhe im Kelch (kein hartes Anschneiden am Boden!)
  const hScale = Math.max(0, (w.yBase + 0.18) / 0.42);
  const tiltRise = surge * 0.14 * hScale * Math.cos(ang);
  const y = w.yBase + tiltRise + w.waveAmp * Math.cos(w.a - 1.5 * t);
  const r = bowlR(y) * w.rFrac;
  o[0] = Math.cos(ang) * r;
  o[1] = y;
  o[2] = Math.sin(ang) * r;
  return o;
}

function wineGlass3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const iWine = m.glass.length;
  const iSplash = iWine + m.wine.length;

  const TILT = -0.22; // elegante Neigung zur Schwall-Seite
  const OMEGA = 0.22; // ruhige, stetige 3D-Drehung

  const poseLit = (j, t, o) => {
    if (j < iWine) {
      const p = m.glass[j].p;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < iSplash) {
      winePos(m.wine[j - iWine], t, 1, o);
    } else {
      const sp = m.splash[j - iSplash];
      const wave = 0.028 * sp.s * Math.sin(3.6 * sp.s - 1.8 * t + sp.wi * 0.7);
      const waveZ = 0.026 * sp.s * Math.cos(3.2 * sp.s - 1.6 * t + sp.wi);
      o[0] = sp.goal[0];
      o[1] = sp.goal[1] + wave;
      o[2] = sp.goal[2] + waveZ;
    }
    roll(o, TILT, 0, -0.25);
    yaw(o, OMEGA * t);
    pitch(o, 0.13);
    return o;
  };

  const lightLit = (j, t) => {
    if (j < iWine) return m.glass[j].rim ? 1.12 : 0.88 + 0.12 * Math.sin(t * 1.4 + m.glass[j].p[1] * 3);
    if (j < iSplash) {
      const w = m.wine[j - iWine];
      return 0.94 + 0.28 * (0.5 + 0.5 * Math.cos(w.a - 1.5 * t));
    }
    const sp = m.splash[j - iSplash];
    if (sp.drop) return sparkle(j, t, 0.92, 1.52);
    return chase(sp.s, t, 0.42, 0.62, 0.84, 1.48);
  };

  const allCols = [...m.glass.map((g) => g.col), ...m.wine.map((w) => w.col), ...m.splash.map((s) => s.col)];
  const litAt = (t) => allCols.map((c, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...c];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 3.5, 7, 10.5, 14].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('glas', pts.slice(0, iWine), { rigid: true }),
    part('wein', pts.slice(iWine, iSplash), { rigid: false }),
    part('schwall', pts.slice(iSplash, k), { rigid: false }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(k), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold: 14,
        drones: k,
        shimmer: false,
        fitPts,
        live: (b, j, t, o) => {
          if (j >= k) { const q = pts[j]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0; return; }
          poseLit(j, t, o);
          o[3] = lightLit(j, t);
        },
      }),
    }],
  };
}

function wineGlassStory(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const iWine = m.glass.length;
  const iSplash = iWine + m.wine.length;

  const OMEGA = 0.2;

  // Streng monotone Neigung (-0.26 rad) + streng monotoner Ausbruch der 3D-Weinwelle und Tropfenkrone
  const poseLit = (j, t, o) => {
    const tiltU = ease((t - 1.2) / 4.4);
    const tilt = -0.26 * tiltU;
    if (j < iWine) {
      const p = m.glass[j].p;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    } else if (j < iSplash) {
      winePos(m.wine[j - iWine], t, tiltU, o);
    } else {
      const sp = m.splash[j - iSplash];
      const erupt = ease((t - 3.4 - sp.wi * 0.22) / 4.8);
      // Monotone Bogenbahn vom inneren Kelchrand über die Lippe zur freien Welle (ohne Rückprall)
      const archY = 0.14 * Math.sin(Math.PI * erupt);
      o[0] = lerp(sp.start[0], sp.goal[0], erupt);
      o[1] = lerp(sp.start[1], sp.goal[1], erupt) + archY;
      o[2] = lerp(sp.start[2], sp.goal[2], erupt);
    }
    roll(o, tilt, 0, -0.25);
    yaw(o, OMEGA * t);
    pitch(o, 0.13);
    return o;
  };

  const lightLit = (j, t) => {
    if (j < iWine) return m.glass[j].rim ? 1.12 : 0.88 + 0.1 * Math.sin(t * 1.4 + m.glass[j].p[1] * 3);
    if (j < iSplash) {
      const w = m.wine[j - iWine];
      return 0.9 + 0.3 * (0.5 + 0.5 * Math.cos(w.a - 1.5 * t));
    }
    const sp = m.splash[j - iSplash];
    const out = smooth((t - 3.6 - sp.s * 0.9) / 1.4);
    if (sp.drop) return 0.32 + out * sparkle(j, t, 0.92, 1.56);
    return 0.36 + out * chase(sp.s, t - 3.4, 0.44, 0.62, 0.72, 1.48);
  };

  const allCols = [...m.glass.map((g) => g.col), ...m.wine.map((w) => w.col), ...m.splash.map((s) => s.col)];
  const litAt = (t) => allCols.map((c, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...c];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 4, 8, 12, 15.5].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('glas', pts.slice(0, iWine), { rigid: true }),
    part('wein', pts.slice(iWine, iSplash), { rigid: false }),
    part('schwall', pts.slice(iSplash, k), { rigid: false }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(k), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold: 16,
        drones: k,
        shimmer: false,
        fitPts,
        live: (b, j, t, o) => {
          if (j >= k) { const q = pts[j]; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = 0; return; }
          poseLit(j, t, o);
          o[3] = lightLit(j, t);
        },
      }),
    }],
  };
}

export const builders = { wineGlass3d, wineGlassStory };
