// Blitz-Wächter für die Showfolge oben (Fallstudien-Kopf), über die Player-Uhr wie messen.mjs.
// Marc, 09.12.2026 zur Pyramide im Frühlingsfest Essen: „teilweise viel zu schnell … epileptikerunfreundlich“. Ursache war
// keine einzelne Szene, sondern die Raffung: ein Farbwechsel, der im Original ruhig läuft, wird in der Standzeit (1,5 s für
// 14 Ausschnittsekunden) neunmal so schnell. Deshalb prüft dieser Wächter alle Showfolgen, alle Szenen, so wie der Player
// sie abspielt.
//
// Regel nach WCAG 2.3.1 (drei Blitze, allgemeine Blitzschwelle): ein Blitz ist ein Paar gegenläufiger Wechsel einer
// FLÄCHE, nicht einer einzelnen Drohne (eine Laufschrift oder ein drehender Ring schaltet jede Drohne oft, ohne zu blitzen).
// Das Motiv wird in GRID × GRID Felder über seinen Rahmen geteilt. Je Feld zählt jeder Wechsel seines Lichts um mindestens
// LUM (Anteil am hellsten Zustand des Felds in dieser Szene) gegen die Richtung des vorigen, dazu jeder große Farbwechsel
// (mittlere Farbe des Felds, Summe der Kanäle ≥ COLOR, z. B. Türkis ↔ Orange bei gleicher Helligkeit). Ein Treffer ist ein
// Zeitpunkt, zu dem Felder mit mehr als SHARE des Lichts in der letzten Sekunde mehr als MAX Blitze hatten (≥ 2·MAX+1
// Wechsel). Überblendungen zählen nicht (zwei Szenen gemischt, kein Motiv). Das Licht folgt der Lichtuhr des Players
// (scene.lightPace, lightAt in show-sequence-time.mjs), die Positionen der Ausschnittzeit.
//
// Aufruf: node tools/showfolge-takt/blitz.mjs [slug …]   (ohne slug: alle Showfolgen)
import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createTrackSampler } from '../../src/scripts/show-data.js';
import { lightAt } from '../../src/scripts/show-sequence-time.mjs';
import { loadShow, simulate } from './messen.mjs';

export const FLASH = { GRID: 2, LUM: 0.4, COLOR: 0.5, WINDOW: 1, MAX: 3, SHARE: 0.5 };
const ROOT = new URL('../../public/media/projekte/', import.meta.url);

/** Alle Fallstudien mit Showfolge. */
export const allSlugs = () => readdirSync(ROOT).filter((s) => existsSync(new URL(`${s}/showfolge.json`, ROOT))).sort();

const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };

/**
 * Treffer: [{ scene, from, to, share, real }] (from/to Ausschnittzeit, real = Echtzeit des ersten Bilds), dazu je Szene die
 * höchste Blitzzahl eines Felds in einer Sekunde (peak) und der höchste Lichtanteil blitzender Felder (maxShare).
 */
export function flashCheck(show, { fps = 60, userK = 1, rules = FLASH, ...clock } = {}) {
  const { scenes, clips } = show;
  // clock: { time, legacy } wie messen.mjs simulate (z. B. Quelltempo zum Vergleich mit dem Original)
  const { frames, dt } = simulate(show, { fps, loops: 1, userK, ...clock });
  const soft = scenes.map((s) => !!(s.softLight || show.index.softLight));
  const samplers = clips.map((c) => createTrackSampler(c, true));
  const G = rules.GRID, C = G * G, out = new Float64Array(7);
  // Je Bild und Feld: Licht (Summe der Leuchtdichte) und Farbsumme
  const cells = frames.map((f) => {
    if (f.xf) return null;
    const clip = clips[f.cur], [[x0, y0], [x1, y1]] = clip.box, w = Math.max(1e-6, x1 - x0), h = Math.max(1e-6, y1 - y0);
    const tc = lightAt(scenes[f.cur].lightPace, f.tau);
    const Y = new Float64Array(C), R = new Float64Array(C), Gr = new Float64Array(C), B = new Float64Array(C);
    for (let j = 0; j < clip.K; j++) {
      if (!samplers[f.cur](f.tau, j, out, clip.gain ?? 1, soft[f.cur], tc)) continue;
      const a = out[6], r = out[3] * a, g = out[4] * a, b = out[5] * a;
      const cx = Math.min(G - 1, Math.max(0, Math.floor(((out[0] - x0) / w) * G))), cy = Math.min(G - 1, Math.max(0, Math.floor(((out[1] - y0) / h) * G)));
      const c = cy * G + cx;
      Y[c] += 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); R[c] += r; Gr[c] += g; B[c] += b;
    }
    return { Y, R, G: Gr, B };
  });
  // hellster Zustand je Szene und Feld (Maßstab für LUM)
  const peakY = scenes.map(() => new Float64Array(C));
  frames.forEach((f, n) => { if (cells[n]) for (let c = 0; c < C; c++) peakY[f.cur][c] = Math.max(peakY[f.cur][c], cells[n].Y[c]); });
  const stats = scenes.map(() => ({ peak: 0, maxShare: 0 })), hits = [];
  const anchor = new Float64Array(4 * C), dir = new Int8Array(C), events = Array.from({ length: C }, () => []);
  let open = null, fresh = true, scene = -1;
  frames.forEach((f, n) => {
    const t = n * dt, cell = cells[n];
    if (!cell) { fresh = true; open = null; return; }
    if (fresh || f.cur !== scene) { anchor.fill(NaN); events.forEach((e) => (e.length = 0)); fresh = false; scene = f.cur; }
    const P = peakY[f.cur];
    let light = 0, flashing = 0, peak = 0;
    for (let c = 0; c < C; c++) {
      if (P[c] <= 0) continue;
      const v = cell.Y[c] / P[c], sum = cell.R[c] + cell.G[c] + cell.B[c];
      const col = sum > 0 ? [cell.R[c] / sum, cell.G[c] / sum, cell.B[c] / sum] : [0, 0, 0];
      const ev = events[c];
      while (ev.length && ev[0] <= t - rules.WINDOW) ev.shift();
      const k = 4 * c;
      if (Number.isNaN(anchor[k])) { anchor[k] = v; anchor.set(col, k + 1); dir[c] = 0; }
      else {
        const dV = v - anchor[k];
        // Farbe nur, wo beide Zustände sichtbar leuchten (sonst ist es ein Helligkeitswechsel)
        const dC = Math.min(v, anchor[k]) > 0.15 ? (Math.abs(col[0] - anchor[k + 1]) + Math.abs(col[1] - anchor[k + 2]) + Math.abs(col[2] - anchor[k + 3])) / 2 : 0;
        const lum = Math.abs(dV) >= rules.LUM;
        if (lum || dC >= rules.COLOR) {
          const d = lum ? Math.sign(dV) : 0;
          if (!(lum && d === dir[c])) ev.push(t);
          dir[c] = d; anchor[k] = v; anchor.set(col, k + 1);
        }
      }
      light += P[c];
      if (ev.length >= 2 * rules.MAX + 1) flashing += P[c];
      peak = Math.max(peak, Math.floor(ev.length / 2));
    }
    const share = light ? flashing / light : 0, st = stats[f.cur];
    st.peak = Math.max(st.peak, peak); st.maxShare = Math.max(st.maxShare, share);
    if (share > rules.SHARE) {
      if (open && open.cur === f.cur) { open.to = f.tau; open.share = Math.max(open.share, share); }
      else { open = { cur: f.cur, scene: scenes[f.cur].id, from: f.tau, to: f.tau, share, real: t }; hits.push(open); }
    } else open = null;
  });
  return { hits: hits.map(({ cur, ...h }) => h), stats: Object.fromEntries(scenes.map((s, i) => [s.id, stats[i]])) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const slugs = process.argv.slice(2).length ? process.argv.slice(2) : allSlugs();
  for (const slug of slugs) {
    const { hits, stats } = flashCheck(loadShow(slug));
    const worst = Object.entries(stats).sort((a, b) => b[1].maxShare - a[1].maxShare)[0];
    console.log(`${slug}: ${hits.length ? `${hits.length} Treffer` : 'keine Treffer'} (höchster Anteil ${(worst[1].maxShare * 100).toFixed(0)} % in ${worst[0]}, ${worst[1].peak} Blitze/s eines Felds)`);
    for (const h of hits) console.log(`  ${h.scene} Ausschnitt ${h.from.toFixed(2)}–${h.to.toFixed(2)} s, ab ${h.real.toFixed(1)} s Echtzeit, bis ${(h.share * 100).toFixed(0)} % des Lichts > 3 Blitze/s`);
  }
}
