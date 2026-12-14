// 3D-Fassungen zweier Hochzeitsmotive (Runde 7, docs/katalog-3d.md): anstoßende Gläser und verschlungene Eheringe.
// Gleiche Methode wie die übrigen Fassungen: Maße aus der Katalogformation, Skelett statt Punktwolke, ein Teil bewegt
// sich, der ganze Körper schwenkt.
import { GOLD, WARM, DIAMOND, CYAN, mix, roll, pitch, glint, breathe, chase, sparkle, smooth } from '../../show-motion.js';
import { revolve, tube, curves, spot, assemble, colour, turn, posePart, poseLine, isPlus, TAU } from './kit.js';
import { body } from './body.js';

// ---------------------------------------------------------------- Anstoßende Gläser ----------
// Zwei Weingläser wie im Katalog, schräg zueinander, die Kelche berühren sich oben in der Mitte. Jedes Glas ist ein
// Rotationskörper (Fuß, Stiel, Kelch, Rand), im eigenen Rahmen gebaut und schräg gestellt; darin goldener Sekt/Wein mit
// echter Flüssigkeitsoberfläche (waagrecht nach der Schwerkraft + gedämpftes Schwappen und Oberflächenwelle beim
// Anstoßen), aufsteigende Perlen und goldene Spritzer über den Rändern – schon in 3D (ab 200 Drohnen), in 3D+ noch
// feiner mit mehr Profillinien, zweitem Meniskus-Wellenring, drei Perlenketten und voller Spritzfontäne.
const GLASS = [[0.2, 0], [0.19, 0.03], [0.035, 0.07], [0.03, 0.5], [0.1, 0.56], [0.18, 0.64], [0.235, 0.77], [0.255, 0.9], [0.245, 1.04], [0.21, 1.17], [0.18, 1.27]];
const GLASSES = [{ c: [-0.7, -0.92], r: -0.48, side: -1 }, { c: [0.56, -0.92], r: 0.2, side: 1 }];
const TOUCH = [0.08, 0.22];
const CLINK_TIME = 1.8; // Sekunden bis zum Treffpunkt
const FILL_Y = 0.86; // Füllhöhe im Kelch (lokales y)
const BODY_Y = 0.69; // untere Flüssigkeitskontur im Kelch
const smooth5 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** Glatte analytische Kelchwand im Flüssigkeitsbereich (C∞ ohne Knicke, immer streng innerhalb von GLASS). */
const bowlR = (y) => Math.max(0.08, 0.254 - 0.85 * (y - 0.92) ** 2);

/** Ein Punkt der Flüssigkeitsoberfläche (oder -tiefe) im Weltkoordinatensystem, streng innerhalb der Kelchwand. */
function liquidWorld(g, a, rho, fillY, theta, alpha, rippleY = 0) {
  const ca = Math.cos(a), sa = Math.sin(a);
  const r0 = bowlR(fillY) * 0.9 * rho;
  const y = fillY + ca * r0 * Math.sin(clamp(alpha, -0.78, 0.78)) + rippleY;
  const r = bowlR(y) * 0.9 * rho;
  const lx = ca * r, lz = sa * r;
  const ct = Math.cos(theta), st = Math.sin(theta);
  return [g.c[0] + lx * ct - y * st, g.c[1] + lx * st + y * ct, lz];
}

/** Meniskusring auf Höhe fillY im Ruhezustand (waagrecht in der Welt trotz schräg gestelltem Glas). */
function liquidRing(g, rho, fillY, k = 32) {
  return {
    pts: Array.from({ length: k }, (_, i) => liquidWorld(g, (i / k) * TAU, rho, fillY, g.r, -g.r * (fillY < 0.75 ? 0.5 : 1), 0)),
    closed: true,
  };
}

/** Welt-Schwappwinkel φ(t) der Flüssigkeit beim und nach dem Anstoßen (glatt ab Clink, gedämpfte harmonische Welle). */
function sloshAngle(side, t) {
  const dt = Math.max(0, t - (CLINK_TIME - 0.4));
  if (dt <= 0) return 0;
  const env = smooth5(dt / 0.85) * (0.44 + 0.56 * Math.exp(-0.2 * dt));
  return side * 0.29 * env * Math.sin(2.15 * dt);
}

/** Spritzbögen über dem Berührpunkt der Ränder (bleiben in der Ruhelage nah am Rand, springen beim Klirren auf). */
function splashArcs(rich) {
  const specs = rich
    ? [[-0.22, 0.24, 0.08], [-0.09, 0.3, -0.06], [0.1, 0.31, 0.07], [0.24, 0.23, -0.08]]
    : [[-0.17, 0.24, 0.05], [0.18, 0.25, -0.05]];
  return specs.map(([dx, dy, dz]) => ({
    pts: Array.from({ length: 6 }, (_, i) => {
      const u = i / 5;
      return [TOUCH[0] + dx * (0.35 + 0.65 * u), TOUCH[1] + 0.14 + dy * u - 0.03 * u * u, dz * u];
    }),
    closed: false,
  }));
}

export const anstossen = body(function* (n, stufe) {
  const rich = isPlus(stufe, n), parts = [];
  for (const g of GLASSES) {
    const tag = g.side < 0 ? 'L' : 'R';
    // Glas ist durchsichtig (solid: false), damit Wein-Meniskus, Füllung und Perlen im Kelch nicht als verdeckt entfallen
    parts.push(posePart(revolve(`glass${tag}`, [0, 0], GLASS, {
      meridians: rich ? 6 : 4,
      rings: rich ? [0, 0.64, 0.96, 1.27] : [0, 1.27],
      phase: 0,
      solid: false,
    }), g.r, g.c));
    // Goldener Sekt/Wein: waagrechter 3D-Meniskus (in 3D+ zusätzlich innerer Wellenring) + untere Kelchkontur
    parts.push(curves(`wine${tag}`, [liquidRing(g, 1, FILL_Y, 36)], { w: rich ? 1.4 : 1.5 }));
    if (rich) parts.push(curves(`wineIn${tag}`, [liquidRing(g, 0.56, FILL_Y, 24)], { w: 1.0 }));
    parts.push(curves(`liq${tag}`, [liquidRing(g, 0.92, BODY_Y, 24)], { w: rich ? 0.95 : 0.95 }));
    // Aufsteigende Perlenketten im Kelch (1 in 3D, 3 in 3D+)
    const streams = rich ? [[-0.07, 0.04], [0.01, -0.05], [0.08, 0.03]] : [[0.0, 0.02]];
    parts.push(curves(`pearl${tag}`, streams.map(([x, z]) => poseLine({ pts: [[x, 0.6, z], [x * 1.25, 0.83, z * 1.25]] }, g.r, g.c)), { w: rich ? 0.9 : 1.1 }));
  }
  parts.push(curves('splash', splashArcs(rich), { w: rich ? 1.1 : 1.2 }));

  const shape = yield () => assemble(parts, n);
  // Für jede Flüssigkeitsdrohne einmalig (Azimut, Radiusanteil, Schicht) vorberechnen
  const liqMeta = shape.pts.map((p, j) => {
    const tag = shape.tags[j];
    if (!tag.startsWith('wine') && !tag.startsWith('liq')) return null;
    const g = GLASSES[tag.endsWith('L') ? 0 : 1];
    const dx = p[0] - g.c[0], dy = p[1] - g.c[1];
    const cr = Math.cos(-g.r), sr = Math.sin(-g.r);
    const lx = dx * cr - dy * sr, lz = p[2] || 0;
    const isBody = tag.startsWith('liq');
    const rho = tag.startsWith('wineIn') ? 0.56 : isBody ? 0.92 : 1.0;
    return { g, a: Math.atan2(lz, lx), rho, fillY: isBody ? BODY_Y : FILL_Y, isBody };
  });
  const splashDirs = shape.pts.map((p, j) => {
    if (shape.tags[j] !== 'splash') return null;
    const dx = p[0] - TOUCH[0], dy = Math.max(0.08, p[1] - TOUCH[1]), dz = p[2] || 0;
    const d = Math.hypot(dx, dy, dz) || 1;
    return [dx / d, dy / d, dz / d];
  });

  const wineEdge = mix(GOLD, WARM, 0.22);
  const bubbleCol = mix(GOLD, WARM, 0.52);
  const splashCol = mix(GOLD, WARM, 0.42);
  const pts = colour(shape, {
    wineL: wineEdge, wineR: wineEdge,
    wineInL: GOLD, wineInR: GOLD,
    liqL: GOLD, liqR: GOLD,
    pearlL: bubbleCol, pearlR: bubbleCol,
    splash: splashCol,
  }, () => mix(WARM, CYAN, 0.16));

  return { pts, live: (b, j, t, o) => {
    const tag = shape.tags[j];
    const side = tag.endsWith('L') ? -1 : tag.endsWith('R') ? 1 : 0;
    // Monotone Neigung zueinander bis zum Treffpunkt (kein Zurückfedern → keine Finte, show-finte.test.mjs)
    const clink = smooth5(Math.max(0, t) / CLINK_TIME);
    const dtClink = Math.max(0, t - (CLINK_TIME - 0.4));

    if (tag === 'splash') {
      // Spritzer warten dunkel am Rand und steigen genau beim Klirren in einem weichen Bogen nach oben/außen auf
      const burst = smooth5(Math.max(0, t - (CLINK_TIME - 0.15)) / 1.45);
      const dir = splashDirs[j];
      o[0] = b[0] + dir[0] * 0.18 * burst;
      o[1] = b[1] + (0.06 + dir[1] * 0.17) * burst;
      o[2] = b[2] + dir[2] * 0.1 * burst;
      if (burst <= 0.001) {
        o[3] = 0;
      } else {
        const flash = Math.exp(-Math.max(0, t - CLINK_TIME) / 0.85);
        o[3] = smooth(burst * 3.5) * (0.95 + 0.65 * flash) * (0.88 + 0.18 * Math.sin(t * 4.5 + b[0] * 6));
      }
      turn(o, t, 0.3, rich ? 0.38 : 0.3, rich ? 13 : 14, -0.05, 0);
      return;
    }

    const meta = liqMeta[j];
    if (meta) {
      const g = meta.g;
      const theta = g.r + g.side * 0.12 * (clink - 0.5);
      const phi = sloshAngle(g.side, t);
      const rippleEnv = dtClink > 0 ? smooth5(dtClink / 0.8) * (0.42 + 0.58 * Math.exp(-0.22 * dtClink)) : 0;
      const rippleY = meta.isBody ? 0 : 0.02 * rippleEnv * Math.cos(2 * meta.a - 2.6 * dtClink + (g.side < 0 ? 0 : 1.1));
      const alpha = (phi - theta) * (meta.isBody ? 0.45 : 1);
      const w = liquidWorld(g, meta.a, meta.rho, meta.fillY, theta, alpha, rippleY);
      o[0] = w[0]; o[1] = w[1]; o[2] = w[2];
      // Goldener Lichtschimmer + Wellenreflex auf dem Meniskus
      const waveLight = 0.25 * rippleEnv * (0.5 + 0.5 * Math.cos(2 * meta.a - 2.6 * dtClink));
      o[3] = glint(w[0], t, 3.0, 0.42, -0.65, 0.65) + waveLight;
      turn(o, t, 0.3, rich ? 0.38 : 0.3, rich ? 13 : 14, -0.05, 0);
      return;
    }

    if (side) {
      const g = GLASSES[side < 0 ? 0 : 1];
      roll(o, side * 0.12 * (clink - 0.5), g.c[0], g.c[1]);
    }
    if (tag.startsWith('pearl')) {
      // Aufsteigende Perlen: Licht läuft nach oben durch den Kelch
      o[3] = chase(b[1], t, 0.3, 0.16, 0.55, 1.45);
    } else {
      // Klirren: Lichtblitz an der Berührstelle der Gläser (in 3D und 3D+)
      const flash = Math.exp(-(((t - CLINK_TIME) / 0.38) ** 2));
      o[3] = 1 + (rich ? 1.0 : 0.8) * flash * Math.exp(-(((b[0] - TOUCH[0]) ** 2 + (b[1] - TOUCH[1]) ** 2) / 0.055));
    }
    turn(o, t, 0.3, rich ? 0.38 : 0.3, rich ? 13 : 14, -0.05, 0);
  } };

});

// Two separate, interlocked bands. The setting is rigidly attached to the left one.
import { linkedBands } from '../jewellery.js';
export const eheringe = body(function* (n, stufe) {
  const shape=yield () => {
    const { left, right, gem }=linkedBands(n,isPlus(stufe,n));
    return { pts:[...left,...right,...gem], tags:[...left.map(()=>'ringA'),...right.map(()=>'ringB'),...gem.map(()=>'stone')] };
  };
  const pts=colour(shape,{ringA: [255,184,80],ringB: [255,216,185],stone: [194,240,255]},GOLD);
  return {pts,hold:5.6, live:(b,j,t,o)=>{
    const tag=shape.tags[j], left=tag!=='ringB';
    const a=Math.atan2(b[1],b[0]+(left?0.36:-0.36));
    turn(o,t,0,0.31,8);
    pitch(o,0.08*Math.sin(t));
    o[3]=tag==='stone' ? sparkle(j,t,0.88,1.32) : glint(left?-a:a,t,5,0.35,-Math.PI,Math.PI);
  }};
});
