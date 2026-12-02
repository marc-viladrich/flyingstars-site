// Ausschnitte aus echten FlyingStars-Showdateien (Format aus clips-export.py / showfolge-export.py im Hub-Ordner
// flyingstars/31-shows-bokkenrijders-fruehling-2026-12-02): alle Spuren, Positionen posFps je Sekunde, Farben colFps je
// Sekunde, ab dem zweiten Bild als Differenz. Positionen in Einheiten (größte Ausdehnung von x oder y = 2), Farben 0xRGB mit
// 4 Bit je Kanal, 0 = aus. Geteilt von der Showfolge der Fallstudien (show-sequence.js) und dem Konfigurator (scenes/showclip.js).

/** Entpackt einen Ausschnitt: pos [Bild][Spur][xyz], col [Bild][Spur]. */
export function unpackClip(d) {
  const K = d.tracks, FP = d.p.length / (3 * K), FC = d.c.length / K;
  const pos = new Float32Array(d.p.length), col = new Int32Array(d.c.length);
  for (let i = 0; i < d.p.length; i++) pos[i] = i < 3 * K ? d.p[i] : pos[i - 3 * K] + d.p[i];
  for (let i = 0; i < d.c.length; i++) col[i] = i < K ? d.c[i] : col[i - K] + d.c[i];
  for (let i = 0; i < pos.length; i++) pos[i] /= d.q;
  return { id: d.id, K, FP, FC, posFps: d.posFps, colFps: d.colFps, duration: d.duration, box: d.box.map((p) => p.map((v) => v / d.q)), lit: d.lit, pos, col };
}

export const rgbOf = (c) => [((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17];

/**
 * Zustand von Spur j zur Zeit t (s, im Ausschnitt geklemmt) nach out: [x, y, z, r, g, b, a]. Positionen linear zwischen den
 * Abtastpunkten, Farbe überblendet, An- und Ausgehen weich (a 0 … 1). Gibt false zurück, wenn die Drohne aus ist.
 */
export function sampleTrack(clip, j, t, out) {
  const { K, FP, FC, posFps, colFps, duration, pos, col } = clip, tt = Math.max(0, Math.min(duration, t));
  const fp = Math.min(FP - 1, tt * posFps), a = Math.min(FP - 2, Math.floor(fp)), u = fp - a, i0 = 3 * (a * K + j), i1 = i0 + 3 * K;
  out[0] = pos[i0] + (pos[i1] - pos[i0]) * u; out[1] = pos[i0 + 1] + (pos[i1 + 1] - pos[i0 + 1]) * u; out[2] = pos[i0 + 2] + (pos[i1 + 2] - pos[i0 + 2]) * u;
  const fc = Math.min(FC - 1, tt * colFps), c = Math.min(FC - 2, Math.floor(fc)), w = fc - c, c0 = col[c * K + j], c1 = col[(c + 1) * K + j];
  if (!c0 && !c1) { out[6] = 0; return false; }
  const p0 = rgbOf(c0 || c1), p1 = rgbOf(c1 || c0);
  for (let d = 0; d < 3; d++) out[3 + d] = p0[d] + (p1[d] - p0[d]) * w;
  out[6] = !c0 ? w : !c1 ? 1 - w : 1;
  return true;
}
