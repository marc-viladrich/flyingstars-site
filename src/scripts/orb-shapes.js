// Lichtpunkt-Figuren der Pakete (Markenzeichen): Ring (2D, SPARK), Kugel (3D, HORIZON) und Torus (3D+, ODYSSEY) mit n
// Punkten, dazu ihre Bewegung. Eine Quelle für die Paketkarten (site.ts) und den Himmel über dem Anfrageformular
// (himmel/schwarm.ts, Runde 6 des Formulars, Marc 03.12.2026: die Art der Show zeigt ihre Form am Himmel).
// Welche Figur zu welchem Paket gehört, steht in src/content/show-packages.json (`orb`).

const GA = Math.PI * (3 - Math.sqrt(5));

/** Punkte [x, y, z] im Einheitsraum, y nach oben; Ring in der Bildebene, Kugel und Torus um die Hochachse. */
export const ORB_SHAPES = {
  ring: (n) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0]; }),
  sphere: (n) => Array.from({ length: n }, (_, i) => { const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), t = GA * i; return [Math.cos(t) * r * 0.95, y * 0.95, Math.sin(t) * r * 0.95]; }),
  torus: (n) => { const p = [], U = 25, V = Math.round(n / U); for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const u = (i / U) * Math.PI * 2, v = (j / V) * Math.PI * 2 + i * 0.13; p.push([(0.68 + 0.28 * Math.cos(v)) * Math.cos(u), 0.28 * Math.sin(v), (0.68 + 0.28 * Math.cos(v)) * Math.sin(u)]); } return p.slice(0, n); },
};

/** Ansicht zur Zeit t (s): erst Drehung um die Hochachse (yaw), dann Neigung zum Betrachter (tilt). Der Ring schwenkt hin und
 *  her, Kugel und Torus drehen sich stetig. Stehendes Bild (reduzierte Bewegung, Pause): t = 0.8. */
export const orbView = (kind, t) => ({
  yaw: kind === 'ring' ? Math.sin(t * 0.5) * 0.7 : t * 0.4,
  tilt: kind === 'ring' ? 0.3 + Math.sin(t * 0.37) * 0.2 : kind === 'torus' ? 0.6 : 0.3,
});
export const ORB_STILL_T = 0.8;
