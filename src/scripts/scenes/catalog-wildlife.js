import { sampleOutline } from '../show-geometry.js';
import { roll, pitch } from '../show-motion.js';

// Die fünf Federbögen der Katalogzeichnung enden oberhalb der Halslinie.
// Die Handschwinge folgt der Schulter etwas später als die Armschwinge.
export function dove(points) {
  const wings = points.map(([x, y]) => (y > 0.22 && x > 0.26 ? -1 : y > -0.065 && x < 0.29 ? 1 : 0));
  return {
    live(b, j, t, o) {
      const phase = 2.45 * t + 0.13 * Math.sin(1.13 * t);
      const side = wings[j];
      if (side) {
        const beat = phase + (side < 0 ? 0.27 : 0);
        const stroke = 0.5 - 0.5 * Math.cos(beat);
        // Hauptflügel öffnet nach links, hinterer Flügel fächert nach rechts.
        roll(o, (side > 0 ? 0.31 : -0.235) * stroke, 0.285, -0.066);
        pitch(o, side * 0.43 * (0.5 - 0.5 * Math.cos(beat - 0.36)), -0.066);
      }
      roll(o, 0.022 * Math.sin(phase - 0.68), 0.18, -0.19);
      o[1] += 0.041 * Math.sin(phase - 0.9) + 0.022 * Math.sin(0.88 * t);
      o[0] += 0.029 * Math.sin(0.92 * t);
      o[3] = 0.94 + 0.09 * Math.cos(phase - b[1] * 1.65);
    },
  };
}

// Zwei Eckenschnitte glätten die Silhouette. Jede Teilkontur hat ein eigenes
// Budget, damit das einzelne Auge und die hinteren Beine erhalten bleiben.
function stroke(points, count, colour) {
  for (let pass = 0; pass < 2; pass++) {
    const next = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      for (const u of [0.25, 0.75]) next.push(a.map((x, d) => x + (b[d] - x) * u));
    }
    next.push(points.at(-1));
    points = next;
  }
  return sampleOutline([{ pts: points, closed: false }], count).map(([x, y]) => [x, y, 0, ...colour]);
}

export function elephant(n) {
  const k = Math.min(n, 158);
  const ivory = [255, 238, 215],
    far = [163, 181, 223],
    pearl = [224, 233, 255];
  const pts = [],
    parts = [];
  function add(tag, count, colour, path) {
    pts.push(...stroke(path, count, colour));
    parts.push(...Array(count).fill(tag));
  }
  const share = (v) => Math.round(v * (k - 1));
  // Eine leichte Schrittstellung trennt die vier Füße. Die entfernten Beine
  // enden etwas oberhalb der Standlinie und verschwinden hinter dem Bauch.
  add('far', share(0.086), far, [
    [-0.15, -0.14],
    [-0.12, -0.32],
    [-0.14, -0.57],
    [0.035, -0.57],
    [0.045, -0.39],
    [0.01, -0.19],
  ]);
  add('far', share(0.081), far, [
    [0.27, -0.17],
    [0.24, -0.34],
    [0.195, -0.57],
    [0.36, -0.57],
    [0.41, -0.38],
    [0.43, -0.23],
  ]);
  add('tail', share(0.054), pearl, [
    [0.773, 0.325],
    [0.87, 0.21],
    [0.89, -0.055],
    [0.956, -0.195],
    [0.92, -0.27],
  ]);
  add('ear', share(0.137), pearl, [
    [-0.55, 0.356],
    [-0.39, 0.51],
    [-0.17, 0.54],
    [-0.048, 0.443],
    [-0.105, 0.223],
    [-0.19, 0.047],
    [-0.32, -0.027],
    [-0.46, 0.06],
    [-0.49, 0.211],
  ]);
  add('trunk', share(0.167), pearl, [
    [-0.754, 0.155],
    [-0.795, -0.014],
    [-0.8, -0.323],
    [-0.86, -0.422],
    [-0.967, -0.393],
    [-1, -0.3],
    [-1.064, -0.302],
    [-1.042, -0.476],
    [-0.9, -0.568],
    [-0.76, -0.527],
    [-0.681, -0.367],
    [-0.659, -0.106],
    [-0.6, 0.019],
  ]);
  add('tusk', share(0.041), ivory, [
    [-0.52, 0.045],
    [-0.612, -0.079],
    [-0.748, -0.124],
    [-0.88, -0.073],
  ]);
  add('body', k - pts.length - 1, pearl, [
    [-0.755, 0.139],
    [-0.708, 0.356],
    [-0.575, 0.493],
    [-0.425, 0.54],
    [-0.274, 0.621],
    [-0.121, 0.612],
    [0.08, 0.544],
    [0.327, 0.566],
    [0.56, 0.551],
    [0.717, 0.453],
    [0.809, 0.269],
    [0.832, 0.055],
    [0.771, -0.217],
    [0.788, -0.47],
    [0.836, -0.65],
    [0.586, -0.65],
    [0.579, -0.447],
    [0.487, -0.27],
    [0.447, -0.098],
    [0.269, -0.109],
    [0.105, -0.095],
    [-0.105, -0.05],
    [-0.232, -0.091],
    [-0.269, -0.304],
    [-0.248, -0.528],
    [-0.217, -0.65],
    [-0.48, -0.65],
    [-0.457, -0.49],
    [-0.485, -0.296],
    [-0.463, -0.122],
    [-0.529, -0.023],
    [-0.605, 0.016],
  ]);
  pts.push([-0.613, 0.24, 0, 255, 177, 76]);
  return {
    pts,
    live(b, j, t, o) {
      const breath = Math.sin(1.32 * t);
      if (parts[j] === 'trunk') {
        // Das Ende pendelt dem Rüsselansatz nach.
        roll(o, -0.104 * Math.sin(1.57 * t - 0.56), -0.698, 0.09);
        if (b[1] < -0.28) roll(o, -0.128 * Math.sin(1.57 * t - 1.13), -0.763, -0.314);
      } else if (parts[j] === 'ear') {
        roll(o, 0.062 * Math.sin(1.63 * t), -0.52, 0.32);
        pitch(o, 0.24 * Math.sin(1.63 * t - 0.36), 0.32);
      } else if (parts[j] === 'tail') roll(o, 0.117 * Math.sin(2.04 * t), 0.77, 0.325);
      roll(o, 0.012 * breath, 0, -0.55);
      o[3] = 0.93 + 0.07 * Math.cos(1.12 * t - 2 * b[0]);
    },
  };
}
