// Ausschnitte aus echten FlyingStars-Showdateien (clips-export.py / showfolge-export.py im Hub-Ordner
// flyingstars/31-shows-bokkenrijders-fruehling-2026-12-02). Geteilt von der Showfolge der Fallstudien (show-sequence.js)
// und dem Konfigurator (scenes/showclip.js).
// Format 3 (02.12.2026, Runde 2): Positionen in Perspektive vom Publikum (wie die Kundenvorschau), ×q, Bild 0 absolut,
// Bild 1 erste, ab Bild 2 zweite Differenz; Farben mit `bits` je Kanal, ab Bild 1 Differenzen. Format 1: Positionen ×q
// mit ersten Differenzen, Farben 4 Bit je Kanal.

import { decodeFsb } from './show-data-fsb.js';

/** Entpackt einen Ausschnitt: pos [Bild][Spur][xyz] in Einheiten, col [Bild][Spur] als 0xRRGGBB (0 = aus). */
export function unpackClip(d) {
  if (d instanceof ArrayBuffer) d = decodeFsb(d);
  const K = d.tracks, FP = d.p.length / (3 * K), FC = d.c.length / K, S = 3 * K;
  const pos = new Float32Array(d.p.length), col = new Int32Array(d.c.length);
  if (d.fmt === 3) {
    // zweite Differenzen zurück: v = erste Differenz, läuft mit
    const v = new Float64Array(S);
    for (let i = 0; i < S && i < d.p.length; i++) pos[i] = d.p[i];
    for (let i = S; i < 2 * S && i < d.p.length; i++) { v[i - S] = d.p[i]; pos[i] = pos[i - S] + v[i - S]; }
    for (let i = 2 * S; i < d.p.length; i++) { const k = i % S; v[k] += d.p[i]; pos[i] = pos[i - S] + v[k]; }
  } else for (let i = 0; i < d.p.length; i++) pos[i] = i < S ? d.p[i] : pos[i - S] + d.p[i];
  for (let i = 0; i < d.c.length; i++) col[i] = i < K ? d.c[i] : col[i - K] + d.c[i];
  for (let i = 0; i < pos.length; i++) pos[i] /= d.q;
  // Farben auf 8 Bit je Kanal bringen
  const bits = d.fmt === 3 ? d.bits : 4, m = (1 << bits) - 1, f = 255 / m;
  for (let i = 0; i < col.length; i++) {
    const c = col[i];
    col[i] = c ? (Math.round(((c >> (2 * bits)) & m) * f) << 16) | (Math.round(((c >> bits) & m) * f) << 8) | Math.round((c & m) * f) : 0;
  }
  // Verstärkung je Ausschnitt: das 95. Perzentil der hellsten Kanäle leuchtender Drohnen wird voll hell (höchstens ×3).
  // Linear, damit Kontraste (Porträts, LED-Wand) bleiben; gedimmte Motive (Dinosaurier, Revolver) werden hell.
  const peaks = [];
  for (let i = 0; i < col.length; i += 7) { const c = col[i]; if (c) peaks.push(Math.max((c >> 16) & 255, (c >> 8) & 255, c & 255)); }
  peaks.sort((x, y) => x - y);
  const p95 = peaks.length ? peaks[Math.floor(peaks.length * 0.95)] : 255, gain = Math.min(3, 255 / Math.max(40, p95));
  return { id: d.id, K, FP, FC, posFps: d.posFps, colFps: d.colFps, duration: d.duration, box: d.box.map((p) => p.map((v) => v / d.q)), lit: d.lit, gain, pos, col };
}

export const rgbOf = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/**
 * Helligkeit für den Bildschirm: nur die lineare Verstärkung des Ausschnitts (gain, unpackClip), damit gedimmte Motive
 * (Dinosaurier, Revolver) hell werden und Kontraste bleiben. Kein Exponent mehr: der hob alle Mitteltöne an und ließ die
 * Drohnen nach Plastik aussehen (Marc, Runde 3). Schreibt die Farbe nach out[3..5].
 */
export function lifted(r, g, b, out, gain = 1) {
  out[3] = Math.min(255, r * gain); out[4] = Math.min(255, g * gain); out[5] = Math.min(255, b * gain);
}

// Catmull-Rom: weiche Bewegung durch die Abtastpunkte (lineare Stücke ruckeln bei jedem Knick, Marc: „stockig“)
const cr = (p0, p1, p2, p3, u) => {
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (3 * p1 - p0 - 3 * p2 + p3) * u3);
};

/**
 * Zustand von Spur j zur Zeit t (s, im Ausschnitt geklemmt) nach out: [x, y, z, r, g, b, a]. Positionen weich durch die
 * Abtastpunkte, Farbe überblendet (angehoben, siehe lifted), An- und Ausgehen weich (a 0 … 1). false = aus; die Position
 * steht auch dann in out (die Showfolge überblendet über sie). gain: eigene Verstärkung (Showfolge: 1, sie hebt selbst an).
 */
export function sampleTrack(clip, j, t, out, gain = clip.gain ?? 1) {
  const { K, FP, FC, posFps, colFps, duration, pos, col } = clip, tt = Math.max(0, Math.min(duration, t));
  const fp = Math.min(FP - 1, tt * posFps), a = Math.min(FP - 2, Math.floor(fp)), u = fp - a, S = 3 * K;
  const i1 = 3 * (a * K + j), i0 = a > 0 ? i1 - S : i1, i2 = i1 + S, i3 = a + 2 < FP ? i2 + S : i2;
  for (let d = 0; d < 3; d++) out[d] = cr(pos[i0 + d], pos[i1 + d], pos[i2 + d], pos[i3 + d], u);
  const fc = Math.min(FC - 1, tt * colFps), c = Math.min(FC - 2, Math.floor(fc)), w = fc - c, c0 = col[c * K + j], c1 = col[(c + 1) * K + j];
  if (!c0 && !c1) { out[6] = 0; return false; }
  const p0 = rgbOf(c0 || c1), p1 = rgbOf(c1 || c0);
  // Harte Wechsel bleiben hart (Runde 6, Marc: „weirde Artefakte“ beim Wechsel der Bokkenrijders-Reiter von Blau zu Rot):
  // eine LED schaltet in einem Bild. Geht ein helles Licht an oder aus oder springt die Farbe weit (Blau → Rot), schaltet
  // die Drohne in der Mitte zwischen zwei Abtastpunkten, statt über- oder auszublenden; sonst stünden zwei Posen eines
  // Daumenkinos gleichzeitig da, und Blau → Rot liefe über Violett. Weiche Verläufe (Farbwellen, Auflösen) bleiben weich.
  if (!c0 || !c1) {
    const q = c0 ? p0 : p1;
    if (Math.max(q[0], q[1], q[2]) > 140) {
      if (c0 ? w >= 0.5 : w < 0.5) { out[6] = 0; return false; }
      lifted(q[0], q[1], q[2], out, gain); out[6] = 1; return true;
    }
  } else if (Math.abs(p0[0] - p1[0]) + Math.abs(p0[1] - p1[1]) + Math.abs(p0[2] - p1[2]) > 260) {
    const q = w < 0.5 ? p0 : p1;
    lifted(q[0], q[1], q[2], out, gain); out[6] = 1; return true;
  }
  lifted(p0[0] + (p1[0] - p0[0]) * w, p0[1] + (p1[1] - p0[1]) * w, p0[2] + (p1[2] - p0[2]) * w, out, gain);
  out[6] = !c0 ? w : !c1 ? 1 - w : 1;
  return true;
}
