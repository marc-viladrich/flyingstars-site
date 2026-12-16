import { t as message } from "../../i18n/ui.mjs";
import { TAU, WARM, GOLD, paint, yaw, roll, pitch, breathe, glint, mix, smooth, reveal, part } from "../show-motion.js";
import { bulb2d, bulb3d, share, sample3d } from "../show-shapes.js";

function bulb2dScene(n, caption) {
  const [g] = share(n, [4, 1.2]); // the filament glows, light runs over the glass
  return { beats: [{ pts: paint(bulb2d(n), (p) => (Math.abs(p[0]) < 0.09 && p[1] > -0.43 && p[1] < 0.12 ? GOLD : WARM)), caption, live: (b, j, t, o) => { o[3] = j >= g ? breathe(t, 1.8) + 0.15 : glint(b[0] - b[1] * 0.3, t, 4, 0.3); } }] };
}

function bulb3dScene(n, caption) {
  const [glass, fil] = bulb3d(n);
  return { beats: [{ pts: [...paint(glass, WARM), ...paint(fil, GOLD)], caption, live: (b, j, t, o) => { yaw(o, t * 0.3); if (j >= glass.length) o[3] = breathe(t, 1.8) + 0.2; } }] };
}

export const builders = { bulb2d: bulb2dScene, bulb3d: bulb3dScene, bulbStory: tungstenStory };

// Ab 200 Drohnen. Ein einziges Glasprofil von der Fassung bis zum Scheitel.
// Reflexe folgen demselben Rotationskörper, ohne die Pole mehrfach zu besetzen.
const curve = (steps, at) => Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
function cubic(a, b, c, d) {
  return curve(40, u => a.map((v, i) => v * (1-u)**3 + 3*b[i]*u*(1-u)**2 + 3*c[i]*u*u*(1-u) + d[i]*u**3));
}
const profile = [
  ...cubic([0.225, -0.5], [0.225, -0.18], [0.60, -0.06], [0.60, 0.39]),
  ...cubic([0.60, 0.39], [0.60, 0.73], [0.34, 1], [0, 1]).slice(1),
];
const arc = (side, angle, start = 0, end = profile.length) =>
  profile.slice(start, end).map(([r, y]) => [side * r * Math.cos(angle), y, r * Math.sin(angle)]);

function tungstenModel(n) {
  // Bei kleiner Flotte zuerst die kurzen Reflexe weglassen. Jeder der neun
  // Strahlen behält mindestens drei Punkte, die längeren erhalten zuerst vier.
  const compact = n < 300;
  // Die drei Windungen erhalten jeweils gleich viele Punkte.
  const [wireCount, rayCount] = n < 230 ? [27, 27] : n < 270 ? [30, 32] : [33, 36];
  const [coil, stem, glass, reflection, socket, rays] = compact
    ? [wireCount, ...share(n - wireCount - rayCount, [40, 100, n < 250 ? 18 : 26, 54]), rayCount]
    : share(n, [36, 40, 100, 34, 54, 36]);
  // Die glühende Wendel spannt sich zwischen zwei gebogenen Zuleitungen.
  const wire = curve(144, u => {
    const a = 3 * TAU * u;
    return [0.54 * (u - 0.5), 0.32 - 0.11 * Math.cos(a), 0.046 * Math.sin(a)];
  });
  const leads = [-1, 1].map(s => ({ pts: [[s*0.055, -0.50, 0],
    ...cubic([s*0.055, -0.22, 0], [s*0.055, -0.08, 0], [s*0.27, 0.05, 0], [s*0.27, 0.21, 0])] }));
  const outline = [...arc(-1, 0), ...arc(1, 0).reverse().slice(1)];
  const glints = [arc(-1, 0.72, 35, 67)];
  if (n >= 250) glints.push(arc(1, 0.92, 12, 34));
  if (!compact) glints.push(arc(1, -0.87, 47, 59));
  // Nur die sichtbare Hälfte jedes Gewindegangs zeichnen. Der schräge
  // Anschnitt und der gewölbte Kragen bewahren die Tiefe ohne Kreuzlinien.
  const groove = (r, y, rise) => ({ pts: curve(48, u => {
    const a = (u - 0.5) * 2.36;
    return [r * Math.sin(a), y + rise * (u - 0.5), r * Math.cos(a)];
  }) });
  const metal = [groove(0.245, -0.51, 0), ...[0, 1, 2].map(i => groove(0.222 - i*0.01, -0.612 - i*0.105, 0.055)),
    { pts: [[-0.18, -0.89, 0], [-0.09, -0.95, 0.07], [0.09, -0.95, 0.07], [0.18, -0.89, 0]] },
    { pts: [[-0.075, -1.01, 0], [0.075, -1.01, 0]] }];
  const beamCounts = rays === 32 ? [4, 3, 4, 3, 4, 3, 4, 3, 4] : share(rays, Array(9).fill(1));
  const beams = beamCounts.flatMap((count, i) => {
    const a = (i - 4) * Math.PI / 6;
    return curve(count - 1, u => {
      const r = 0.77 + u * (i % 2 ? 0.15 : 0.235);
      return [r * Math.sin(a), 0.35 + r * Math.cos(a), 0];
    });
  });
  return [
    part("filament", paint(sample3d([{ pts: wire }], coil), GOLD)),
    part("stem", paint(sample3d(leads, stem), p => mix([152, 193, 225], GOLD, smooth((p[1]+0.3)*2)))),
    part("glass", paint(sample3d([{ pts: outline }], glass), p => mix([97, 177, 245], [195, 234, 255], (p[1]+0.5)/1.5))),
    part("reflection", paint(sample3d(glints.map(pts => ({ pts })), reflection), p => p[2] > 0 ? [158, 218, 254] : [88, 152, 224])),
    part("socket", paint(sample3d(metal, socket), p => mix([154, 126, 101], [255, 215, 164], 1 - Math.abs(p[0])*4))),
    part("rays", paint(beams, GOLD)),
  ];
}

function tungstenStory(n) {
  const parts = tungstenModel(n);
  const cuts = [0, 1.8, 4.4, 7.4];
  const captions = [
    message('showScenes.aFilamentGlows'),
    message('showScenes.aLightBulbFormsAroundIt'),
    message('showScenes.andItShines'),
  ];
  const pts = parts.flatMap(p => p.pts);
  const groups = parts.map(({ name, pts }) => ({ name, count: pts.length, rigid: true }));
  const kind = parts.flatMap(p => p.pts.map(() => p.name));
  const pose = (j, t, out) => {
    const p = pts[j], phase = t * TAU / cuts.at(-1);
    const stretch = kind[j] === 'rays' ? 1 + 0.08 * smooth((t - cuts[2]) / 2.8) : 1;
    out[0] = p[0] * stretch;
    out[1] = p[1] + (p[1] - 0.35) * (stretch - 1);
    out[2] = p[2];
    yaw(out, -0.185 * Math.cos(phase / 2));
    pitch(out, 0.042 * Math.sin(phase));
    roll(out, 0.14 * Math.cos(phase / 2));
    out[1] += 0.052 * Math.sin(phase);
    return out;
  };
  function light(j, t, out) {
    const [x, y] = pts[j];
    if (kind[j] === 'filament') {
      const u = j / (groups[0].count - 1);
      const age = t - 1.4 * u;
      const heat = smooth(age / 0.38);
      out[4] = 255;
      out[5] = 96 + 105 * heat;
      out[6] = 28 + 56 * heat;
      return 0.16 + heat * (1.04 + 0.55 * Math.exp(-(((age - 0.34) / 0.3)**2)) + 0.1 * Math.sin(t*3 - u*4));
    }
    if (kind[j] === 'stem') return reveal((0.21 - y) / 0.71, t, 0.65, { delay: 1.15 });
    if (kind[j] === 'socket') return reveal((-0.51 - y) / 0.5, t, 0.65, { delay: cuts[1] });
    const radius = Math.hypot(x, y - 0.35);
    if (kind[j] === 'rays') return reveal(Math.max(0, radius - 0.77) / 0.235, t, 1.15, { delay: cuts[2], soft: 0.6 });
    const rise = reveal((y + 0.5) / 1.5, t, 1.75, { delay: 2.07 });
    return rise * (1 + 0.48 * Math.exp(-(((x + 0.34*y - (t-5.8)*0.7) / 0.19)**2)));
  }
  // Ein Modell und eine Uhr für die ganze Geschichte. Auch dunkle Punkte
  // fliegen mit, damit der Wechsel der Bildunterschrift keinen Anflug auslöst.
  const at = t => pts.map((p, j) => pose(j, t, p.slice()));
  const fitPts = cuts.flatMap(at);
  return { beats: captions.map((caption, i) => ({
    pts: at(cuts[i]), groups, fitPts, caption, clock: 'authored', run: false,
    hold: cuts[i+1] - cuts[i], seamless: i > 0,
    live(base, j, time, out) {
      const t = Math.min(cuts[i+1], cuts[i] + Math.max(0, time));
      pose(j, t, out);
      out[3] = light(j, t, out);
    },
  })) };
}
