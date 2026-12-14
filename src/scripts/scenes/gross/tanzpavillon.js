// Großes Motiv: Hochzeitspavillon mit Walzerpaar (3D und 3D+, ab 1200 Drohnen, optimal bis 900 beleuchtete Drohnen).
// Festlicher 3D-Hochzeitspavillon: sechssäulige, achteckig bekrönte Pergola über achteckiger Tanzterrasse,
// geschwungene Kettenlinien-Lichtergirlanden zwischen allen Säulen, zweistufiger floraler Kronleuchter
// unter der offenen Rippenkuppel — in der Mitte ein elegant walzendes Brautpaar als feines 3D-Linienskelett.
//
//   pavilionWaltz3d: der Pavillon dreht sich majestätisch und stetig, das Paar walzt im Mittelpunkt etwas
//     rascher im ruhigen Dreivierteltakt, Lichtwellen laufen durch die Girlanden, der Kronleuchter funkelt.
//   pavilionWaltzStory: erst zeichnet sich die Pergola von der Terrasse bis zur Kuppel, dann erstrahlen
//     die Kettenlinien-Girlanden ringsum, der Blüten-Kronleuchter blüht auf und taucht das walzende Paar
//     in warmes Rampenlicht.
import { TAU, GOLD, PINK, VIOLET, BLUE, DIAMOND, mix, smooth, yaw, pitch, part, act, trace, chase, sparkle, breathe, share } from '../../show-motion.js';
import { ellipsoid, curves, assemble } from '../catalog-3d/kit.js';
import { reserve } from '../catalog-beat.js';

const CAP = 900;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
const clampRGB = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))));

// Farben (ohne reines Warmweiß -> Elfenbein, Gold, Rosé und Kristall bleiben authentisch)
const IVORY = clampRGB([250, 228, 190]);
const CHAMPAGNE = clampRGB([255, 214, 128]);
const PAV_GOLD = clampRGB(GOLD);
const DRAPE_ROSE = clampRGB([255, 192, 148]);
const CHAND_PINK = clampRGB(mix(PINK, [255, 200, 212], 0.32));
const CHAND_LILAC = clampRGB(mix(PINK, VIOLET, 0.42));
const CHAND_CRYSTAL = clampRGB(DIAMOND);
const GROOM_SUIT = clampRGB(mix(BLUE, DIAMOND, 0.36));
const BRIDE_GOWN = clampRGB([252, 226, 192]);
const BRIDE_HEM = clampRGB(mix(PINK, GOLD, 0.45));

const Y_FLOOR = -0.98;
const Y_CAP = 0.56;
const Y_CROWN = 1.04;
const R_COL = 0.94;
const VIEW_PITCH = 0.14;

/** Regelmäßiges Polygon in der horizontalen XZ-Ebene auf Höhe y. */
const polyXZ = (sides, r, y, phase = 0) => ({
  pts: Array.from({ length: sides }, (_, i) => {
    const a = phase + (i / sides) * TAU;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  }),
  closed: true,
});

const circleXZ = (r, y, k = 48) => polyXZ(k, r, y, 0);

/** Baut genau k beleuchtete Drohnen: Pergola (6 Säulen + Achteck), Girlanden, Kronleuchter, Walzerpaar. */
function buildModel(k) {
  const [nPav, nDrape, nChand, nCouple] = share(k, [1.52, 0.53, 0.36, 1.29]);

  // 1. Sechssäulige achteckige Pergola mit offener Rippenkuppel und achteckiger Tanzterrasse
  // Die 6 Säulen stehen bei 30°, 90°, 150°, 210°, 270°, 330° -> vorn (0°) und hinten (180°) bleiben frei!
  const colAngles = Array.from({ length: 6 }, (_, i) => (i / 6) * TAU + Math.PI / 6);
  const pavParts = [];

  // Achteckige Terrasse unten + runder Tanzparkett-Ring
  pavParts.push(curves('terrace', [
    polyXZ(8, 1.05, Y_FLOOR, Math.PI / 8),
    circleXZ(0.68, Y_FLOOR + 0.05, 44),
  ], { w: 1.0 }));

  // 6 schlanke Säulen mit Sockel- und Kapitellringen
  const colLines = [];
  for (const a of colAngles) {
    const cx = Math.cos(a) * R_COL, cz = Math.sin(a) * R_COL;
    colLines.push([[cx, Y_FLOOR + 0.02, cz], [cx, Y_CAP, cz]]);
    colLines.push({
      pts: Array.from({ length: 10 }, (_, q) => {
        const b = (q / 10) * TAU;
        return [cx + Math.cos(b) * 0.052, Y_CAP - 0.03, cz + Math.sin(b) * 0.052];
      }),
      closed: true,
    });
  }
  pavParts.push(curves('columns', colLines, { w: 1.05 }));

  // Achteckiges Kranzgesims oben (2 Ringe) + 6 geschwungene Kuppelrippen bis zur Laterne
  const roofLines = [
    polyXZ(8, 0.98, Y_CAP, Math.PI / 8),
    polyXZ(8, 0.94, Y_CAP + 0.08, Math.PI / 8),
    circleXZ(0.2, Y_CROWN, 24),
    [[0, Y_CROWN, 0], [0, Y_CROWN + 0.12, 0]],
  ];
  for (const a of colAngles) {
    const rib = Array.from({ length: 15 }, (_, i) => {
      const u = i / 14;
      // Ogee-geschwungener Kuppelbogen von (R_COL, Y_CAP+0.06) zu (0.20, Y_CROWN)
      const r = lerp(R_COL, 0.2, Math.pow(u, 0.85)) + 0.06 * Math.sin(Math.PI * u);
      const y = lerp(Y_CAP + 0.06, Y_CROWN, Math.sin((u * Math.PI) / 2));
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    });
    roofLines.push(rib);
  }
  pavParts.push(curves('roof', roofLines, { w: 1.0 }));

  const pavAsm = assemble(pavParts, nPav);
  const pavilion = pavAsm.pts.map((p, j) => {
    const tg = pavAsm.tags[j];
    const col = tg === 'roof' ? PAV_GOLD : tg === 'terrace' ? CHAMPAGNE : IVORY;
    const uH = Math.max(0, Math.min(1, (p[1] - Y_FLOOR) / (Y_CROWN + 0.12 - Y_FLOOR)));
    return { p, tg, uH, col };
  });

  // 2. Geschwungene Kettenlinien-Lichtergirlanden (2 Ebenen) zwischen je zwei benachbarten Säulen
  const drapes = [];
  const spans = 6;
  const perSpan = share(nDrape, Array(spans).fill(1));
  for (let s = 0; s < spans; s++) {
    const a0 = colAngles[s];
    const a1 = colAngles[(s + 1) % spans];
    const [nUpper, nLower] = share(perSpan[s], [0.46, 0.54]);
    const addCatenary = (cnt, sag, rScale, yTop, colA, colB) => {
      for (let i = 0; i < cnt; i++) {
        const u = 0.06 + 0.88 * ((i + 0.5) / cnt); // Abstand zu den Säulenkapitellen
        // Winkel entlang der Sehne + leichter Bogen nach außen (runder Grundriss)
        const p0 = [Math.cos(a0) * R_COL * rScale, Math.sin(a0) * R_COL * rScale];
        const p1 = [Math.cos(a1) * R_COL * rScale, Math.sin(a1) * R_COL * rScale];
        const mx = lerp(p0[0], p1[0], u), mz = lerp(p0[1], p1[1], u);
        const bulge = 1 + 0.07 * Math.sin(Math.PI * u);
        // Kettenlinien-Durchhang: cosh-ähnliche Parabel 4u(1-u)
        const y = yTop - sag * (4 * u * (1 - u));
        drapes.push({
          p: [mx * bulge, y, mz * bulge],
          span: s,
          u,
          ringU: (s + u) / spans,
          col: clampRGB(mix(colA, colB, Math.sin(Math.PI * u))),
        });
      }
    };
    addCatenary(nUpper, 0.14, 1.0, Y_CAP - 0.03, CHAMPAGNE, DRAPE_ROSE);
    addCatenary(nLower, 0.3, 0.95, Y_CAP - 0.07, DRAPE_ROSE, PAV_GOLD);
  }

  // 3. Zweistufiger floraler Kronleuchter unter der Kuppelmitte (über dem Paar)
  const chandParts = [
    curves('ringTop', [circleXZ(0.31, 0.68, 36)], { w: 1.0 }),
    curves('ringBot', [circleXZ(0.43, 0.54, 44)], { w: 1.15 }),
  ];
  // 4 feine Aufhängeketten zur Kuppel + 6 florale Kristall-Gehänge am unteren Ring
  const chainLines = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    chainLines.push([[Math.cos(a) * 0.18, Y_CROWN - 0.02, Math.sin(a) * 0.18], [Math.cos(a) * 0.31, 0.68, Math.sin(a) * 0.31]]);
    chainLines.push([[Math.cos(a) * 0.31, 0.68, Math.sin(a) * 0.31], [Math.cos(a) * 0.43, 0.54, Math.sin(a) * 0.43]]);
  }
  const dropLines = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const x = Math.cos(a) * 0.43, z = Math.sin(a) * 0.43;
    dropLines.push([[x, 0.53, z], [x * 0.94, 0.43, z * 0.94]]);
  }
  chandParts.push(curves('chains', chainLines, { w: 0.72 }), curves('drops', dropLines, { w: 1.1 }));
  const chandAsm = assemble(chandParts, nChand);
  const chandelier = chandAsm.pts.map((p, j) => {
    const tg = chandAsm.tags[j];
    const col = tg === 'drops' ? CHAND_CRYSTAL : tg === 'ringBot' ? CHAND_PINK : tg === 'ringTop' ? CHAND_LILAC : CHAMPAGNE;
    const a = ((Math.atan2(p[2], p[0]) + TAU) % TAU) / TAU;
    return { p, tg, a, col };
  });

  // 4. Walzendes Brautpaar als feines 3D-Linienskelett im Zentrum (y = -0.90 .. +0.26)
  const coupleParts = [];
  // Bräutigam (links, x ≈ -0.15, z ≈ +0.03)
  coupleParts.push(
    ellipsoid('groomHead', [-0.15, 0.19, 0.03], [0.066, 0.08, 0.066], { lat: [0], mer: [0.5], w: 0.95 }),
    ellipsoid('groomTorso', [-0.15, -0.07, 0.03], [0.102, 0.175, 0.08], { lat: [-0.45, 0.3], mer: [0.4], w: 1.0 }),
    curves('groomLimbs', [
      // Beine im ruhigen Walzerschritt
      [[-0.19, -0.24, 0.05], [-0.24, -0.58, 0.07], [-0.26, -0.9, 0.08]],
      [[-0.11, -0.24, 0.0], [-0.08, -0.58, -0.02], [-0.1, -0.9, -0.04]],
      // Rechter Arm um ihre Taille, linker Arm erhoben in Tanzhaltung
      [[-0.1, 0.03, -0.04], [0.04, -0.08, -0.09], [0.14, -0.13, -0.08]],
      [[-0.2, 0.04, 0.1], [-0.12, 0.09, 0.22], [-0.01, 0.15, 0.27]],
    ], { w: 1.05 }),
  );
  // Braut (rechts, x ≈ +0.16, z ≈ -0.03, leichte elegante Walzer-Rückneigung)
  const bx = 0.16, bz = -0.03;
  const skirtLines = [
    circleXZ(0.085, -0.22, 18),
    circleXZ(0.19, -0.56, 28),
    circleXZ(0.28, -0.89, 36),
  ].map((l) => ({ ...l, pts: l.pts.map(([x, y, z]) => [x + bx, y, z + bz]) }));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.25;
    skirtLines.push(Array.from({ length: 11 }, (_, q) => {
      const u = q / 10;
      const r = lerp(0.085, 0.28, Math.pow(u, 0.88));
      const sweep = 0.24 * u * u; // sanfter Walzerschwung der Kleidfalten
      return [bx + Math.cos(a - sweep) * r, lerp(-0.22, -0.89, u), bz + Math.sin(a - sweep) * r];
    }));
  }
  coupleParts.push(
    ellipsoid('brideHead', [0.2, 0.14, -0.03], [0.062, 0.074, 0.062], { lat: [0], mer: [0.5], w: 0.95 }),
    ellipsoid('brideBodice', [0.16, -0.08, -0.03], [0.082, 0.135, 0.07], { roll: -0.14, lat: [0.1], w: 0.95 }),
    curves('brideSkirt', skirtLines, { w: 1.08 }),
    curves('brideArms', [
      [[0.12, 0.01, -0.08], [-0.01, 0.04, -0.06], [-0.11, 0.06, -0.02]],
      [[0.17, 0.02, 0.04], [0.11, 0.09, 0.18], [0.03, 0.15, 0.24]],
    ], { w: 1.0 }),
  );
  const coupleAsm = assemble(coupleParts, nCouple);
  const couple = coupleAsm.pts.map((p, j) => {
    const tg = coupleAsm.tags[j];
    const isBride = tg.startsWith('bride');
    const isSkirt = tg === 'brideSkirt';
    const col = !isBride
      ? (tg === 'groomHead' ? IVORY : GROOM_SUIT)
      : isSkirt && p[1] < -0.74
        ? BRIDE_HEM
        : BRIDE_GOWN;
    return { p, tg, isSkirt, col };
  });

  return { pavilion, drapes, chandelier, couple, k };
}

// Both partners share a centre of mass and the same closed hold.
// Transfer weight on one, rise over two and three, then change leading foot.
function waltz(cp,t,flare,o) {
  const ph=t*TAU/6.4, [x,y,z]=cp.p;
  const hem=cp.isSkirt?smooth((-0.22-y)/0.67):0;
  const weight=smooth((y+0.9)/0.62);
  const rise=0.058*Math.sin(ph)**2;
  o[0]=x+0.086*weight*Math.sin(ph)+hem*(0.1*flare*(x-0.16)-0.055*Math.cos(ph));
  o[1]=y+weight*rise;
  o[2]=z+0.045*weight*Math.cos(ph)+hem*0.1*flare*(z+0.03);
  if(cp.tg==='groomLimbs' && y < -0.24){
    const side=z>0?1:-1, u=1-weight;
    o[2]+=0.12*side*u*Math.sin(ph);
    o[1]+=0.062*u*Math.max(0,side*Math.cos(ph))**2;
  }
  if(cp.isSkirt) yaw(o,-0.38*hem*Math.sin(ph-0.7),0.16,-0.03);
  yaw(o,0.19*weight*Math.cos(ph-0.3));
}

function pavilionWaltz3d(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const iDrape = m.pavilion.length;
  const iChand = iDrape + m.drapes.length;
  const iCouple = iChand + m.chandelier.length;

  const OMEGA_PAV = 0.12;    // ruhige, majestätische Pavillon-Drehung
  const OMEGA_COUPLE = 0.34; // sanfte Walzerdrehung des Paares im Mittelpunkt

  const poseLit = (j, t, o) => {
    if (j < iDrape) {
      const p = m.pavilion[j].p;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      yaw(o, OMEGA_PAV * t);
    } else if (j < iChand) {
      const d = m.drapes[j - iDrape];
      const sway = 0.016 * Math.sin(Math.PI * d.u) * Math.sin(t * 1.35 + d.span * 1.1);
      o[0] = d.p[0]; o[1] = d.p[1] + sway; o[2] = d.p[2];
      yaw(o, OMEGA_PAV * t);
    } else if (j < iCouple) {
      const c = m.chandelier[j - iChand];
      o[0] = c.p[0]; o[1] = c.p[1]; o[2] = c.p[2];
      yaw(o, OMEGA_PAV * t + 0.08 * t);
    } else {
      const cp = m.couple[j - iCouple];
      waltz(cp,t,1,o);
      yaw(o, OMEGA_COUPLE * t);
    }
    pitch(o, VIEW_PITCH);
    return o;
  };

  const lightLit = (j, t) => {
    if (j < iDrape) return m.pavilion[j].tg === 'roof' ? 0.65 : 0.56;
    if (j < iChand) {
      const d = m.drapes[j - iDrape];
      return chase(d.ringU, t, 0.22, 0.5, 0.82, 1.48);
    }
    if (j < iCouple) {
      const c = m.chandelier[j - iChand];
      return c.tg === 'drops' ? sparkle(j, t, 0.9, 1.52) : breathe(t, 3.0, c.a * 1.5);
    }
    return 1.08 + 0.14 * Math.sin((t * TAU) / 3.4);
  };

  const allCols = [
    ...m.pavilion.map((x) => x.col),
    ...m.drapes.map((x) => x.col),
    ...m.chandelier.map((x) => x.col),
    ...m.couple.map((x) => x.col),
  ];
  const litAt = (t) => allCols.map((c, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...c];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 3.8, 7.5, 11.2, 15].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('pavillon', pts.slice(0, iDrape), { rigid: true }),
    part('girlanden', pts.slice(iDrape, iChand), { rigid: false }),
    part('kronleuchter', pts.slice(iChand, iCouple), { rigid: true }),
    part('paar', pts.slice(iCouple, k), { rigid: true }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(k), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold: 15,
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

function pavilionWaltzStory(n, caption) {
  const k = Math.min(n, CAP);
  const m = buildModel(k);
  const iDrape = m.pavilion.length;
  const iChand = iDrape + m.drapes.length;
  const iCouple = iChand + m.chandelier.length;

  const OMEGA_PAV = 0.12;
  const OMEGA_COUPLE = 0.32;

  const poseLit = (j, t, o) => {
    if (j < iDrape) {
      const p = m.pavilion[j].p;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      yaw(o, OMEGA_PAV * t);
    } else if (j < iChand) {
      const d = m.drapes[j - iDrape];
      const sway = 0.015 * Math.sin(Math.PI * d.u) * Math.sin(t * 1.35 + d.span * 1.1);
      o[0] = d.p[0]; o[1] = d.p[1] + sway; o[2] = d.p[2];
      yaw(o, OMEGA_PAV * t);
    } else if (j < iCouple) {
      const c = m.chandelier[j - iChand];
      o[0] = c.p[0]; o[1] = c.p[1]; o[2] = c.p[2];
      yaw(o, OMEGA_PAV * t + 0.08 * t);
    } else {
      const cp = m.couple[j - iCouple];
      waltz(cp,t,ease((t-8.2)/3.5),o);
      yaw(o, OMEGA_COUPLE * t);
    }
    pitch(o, VIEW_PITCH);
    return o;
  };

  const lightLit = (j, t) => {
    // Akt 1 (0..4.4s): Pergola zieht von der Tanzterrasse bis zur Kuppel ins Licht
    if (j < iDrape) {
      const q = m.pavilion[j];
      const on = smooth((t - q.uH * 2.8) / 1.0);
      return 0.24 + on * (t < 4.5 ? trace(q.uH, t, 3.2, { lit: 0.92 }) : 0.92);
    }
    // Akt 2 (3.8..7.6s): Kettenlinien-Girlanden laufen festlich um den Pavillon auf
    if (j < iChand) {
      const d = m.drapes[j - iDrape];
      const on = smooth((t - 3.8 - d.ringU * 2.4) / 0.9);
      return 0.22 + on * chase(d.ringU, t - 3.8, 0.24, 0.5, 0.72, 1.46);
    }
    // Akt 3 (6.2..9.4s): Doppelring-Blüten-Kronleuchter erblüht von oben nach unten
    if (j < iCouple) {
      const c = m.chandelier[j - iChand];
      const hFrac = Math.max(0, Math.min(1, (1.0 - c.p[1]) / 0.6));
      const on = smooth((t - 6.2 - hFrac * 1.4) / 1.0);
      return 0.22 + on * (c.tg === 'drops' ? sparkle(j, t, 0.9, 1.54) : breathe(t, 2.8, c.a * 1.5));
    }
    // Akt 4 (7.8..17s): Das Walzerpaar tritt im warmen Mittelpunkt-Licht hervor
    const spot = smooth((t - 7.6) / 1.6);
    const bloom = 0.35 * Math.exp(-(((t - 9.4) / 1.0) ** 2));
    return 0.24 + spot * (1.02 + 0.14 * Math.sin((t * TAU) / 3.5) + bloom);
  };

  const allCols = [
    ...m.pavilion.map((x) => x.col),
    ...m.drapes.map((x) => x.col),
    ...m.chandelier.map((x) => x.col),
    ...m.couple.map((x) => x.col),
  ];
  const litAt = (t) => allCols.map((c, j) => {
    const o = [0, 0, 0, 1];
    poseLit(j, t, o);
    return [o[0], o[1], o[2], ...c];
  });

  const litPts = litAt(0);
  const rest = n > k ? reserve(n - k, litPts) : [];
  const pts = rest.length ? [...litPts, ...rest] : litPts;
  const fitPts = [0, 4.2, 8.5, 12.8, 16.5].flatMap((t) => litAt(t).map((p) => p.slice(0, 3))).filter((_, i) => i % 2 === 0);

  const parts = [
    part('pavillon', pts.slice(0, iDrape), { rigid: true }),
    part('girlanden', pts.slice(iDrape, iChand), { rigid: false }),
    part('kronleuchter', pts.slice(iChand, iCouple), { rigid: true }),
    part('paar', pts.slice(iCouple, k), { rigid: false }),
  ];
  if (rest.length) parts.push(part('reserve', pts.slice(k), { rigid: true }));

  return {
    beats: [{
      ...act(parts, {
        caption,
        hold: 17,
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

export const builders = { pavilionWaltz3d, pavilionWaltzStory };
