import { lightRank, trace } from '../show-motion.js';
import { reserve, say } from './catalog-beat.js';
import { LIT_MAX } from './catalog-3d/load.js';
import { unpackPoints } from './point-buffer.js';

// Runde 6 (Marc, 18.11.2026: „proper 3D versions of each motif … not just adding a second plane“): eigene 3D-Fassungen
// (scenes/catalog-3d/, Methode in docs/katalog-3d.md) für die Show-Arten 3D und Storytelling. Die Figur wird einmal je
// Drohnenzahl gebaut und zwischengespeichert; Drohnen über LIT_MAX warten dunkel hinter der Form.
export function unpackBody({ shape, pts, fit, order }) {
  return {
    shape: { pts: unpackPoints(shape.pts, 3), tags: shape.tags },
    pts: unpackPoints(pts, 6),
    fit: unpackPoints(fit, 3),
    order,
  };
}

export function bodyScene(builder, { shape, pts: front, fit, order }, tier, n, name) {
  // 12.12.2026 (Marc): Ohne 3D/3D+-Trennung spielen schon ab 200 Drohnen (HORIZON) die vollen 3D-Animationen (Winken etc.).
  const stufe = n >= 200 ? '3D+' : '3D';
  const k = Math.min(n, LIT_MAX), rest = reserve(n - k, front);
  const { pts: built, live, hold } = builder.plan(k, stufe).animate(shape);
  // Die vorberechneten Punkte sind die Ruhelage. Die Bewegungsfunktion erwartet weiterhin den Bauzustand.
  const run = (b, j, t, o) => {
    if (j >= k) { o[3] = 0; return; }
    const q = built[j];
    o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; live(q, j, t, o);
  };
  const beat = { pts: [...front, ...rest], fitPts: fit, live: run, drones: k, ...(hold ? { hold } : {}), shimmer: false, catalog3d: true };
  if (tier !== 'ODYSSEY') return { beats: [{ ...beat, caption: say('body', name) }] };
  // Die kleine 3D-Geometrie hat keine vorberechnete Zeichenfolge.
  const drawOrder = order ?? lightRank(front);
  return { beats: [
    { ...beat, caption: say('lightDraws', name), hold: 1.6, live: (b, j, t, o) => { if (j >= k) { o[3] = 0; return; } run(b, j, 0, o); o[3] *= trace(drawOrder[j], t, 2.2); } },
    { ...beat, caption: say('comesAlive', name) },
  ] };
}
