#!/usr/bin/env node
// Schnitt in Showfolge-Ausschnitten (Marc, 09.12.2026: „der Hammer darf nur einmal auf den Amboss schlagen“, Countdown nur
// „3, 2, 1“, Field Goal schneller). Ausgang ist die verlustfreie FSB-v1-Fassung eines Ausschnitts aus der Git-Historie
// (vor ec30cc5b, FSB v2), nicht die gepackte v2-Datei: so geht der Ausschnitt nur einmal durch den verlustbehafteten
// v2-Packer. Ein Ausschnitt wird auf Fenster in Ausschnittzeit gekürzt (keep) und kann in mehrere Dateien geteilt
// werden; ein Teil, dessen Fenster direkt an den vorigen anschließt, läuft im Player nahtlos weiter (joined), wenn
// from/to der Szenen zusammenpassen. Kopf (Rahmen box, lit, q, Bildraten) bleibt; gain wird aus der aktuellen
// v2-Datei übernommen, damit die Helligkeit gleich bleibt (unpackClip errechnet sie sonst neu aus dem Material).
//
// Aufruf: node tools/showfolge-takt/schnitt.mjs <plan.json>
//   plan: { "slug": "nfl", "ref": "ec30cc5b^", "clips": [ { "src": "n05", "id": "n05", "keep": [[0, 6], [24, 36]] } ] }
//   statt src/ref auch "json": <frischer Export von clips-export.py>, keep fehlt = ganzer Ausschnitt
// Danach packt der Aufruf die neuen v1-Dateien mit scripts/showdaten-pack-v2.py (PYTHON, Standard python3) in
// public/media/projekte/<slug>/showfolge/<id>.fsb + .fsb.br. Die showfolge.json pflegt der Plan nicht.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeFsb, encodeFsb } from '../../src/scripts/show-data-fsb.js';
import { unpackClip } from '../../src/scripts/show-data.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const projekte = join(root, 'public/media/projekte');

/** Absolute, quantisierte Positionen [Bild][3K] und gepackte Farben [Bild][K] einer FSB-v1-Datei (fmt 3 oder älter). */
export function rawFrames(d) {
  const K = d.tracks, S = 3 * K, FP = d.p.length / S, FC = d.c.length / K;
  assert.ok(Number.isInteger(FP) && Number.isInteger(FC), `${d.id}: unvollständige Ströme`);
  const pos = [], col = [];
  if (d.fmt === 3) {
    const v = new Array(S).fill(0);
    for (let f = 0; f < FP; f++) {
      const row = new Array(S);
      for (let i = 0; i < S; i++) {
        const x = d.p[f * S + i];
        if (f === 0) row[i] = x;
        else { v[i] = f === 1 ? x : v[i] + x; row[i] = pos[f - 1][i] + v[i]; }
      }
      pos.push(row);
    }
  } else {
    for (let f = 0; f < FP; f++) pos.push(Array.from({ length: S }, (_, i) => (f ? pos[f - 1][i] : 0) + d.p[f * S + i]));
  }
  for (let f = 0; f < FC; f++) col.push(Array.from({ length: K }, (_, k) => (f ? col[f - 1][k] : 0) + d.c[f * K + k]));
  return { pos, col };
}

/** Bildindizes eines Stroms für die Fenster: erstes Fenster mit Anfangsbild, jedes weitere ohne (es ist derselbe Zeitpunkt).
 *  Grenzen runden je Strom auf das nächste Bild; jede herausgeschnittene Spanne muss in beiden Strömen (Positionen 5/s,
 *  Farben 8/s) ganze Bilder lang sein (ganze Sekunden), sonst verschieben sich Licht und Lage gegeneinander. */
export function frameIndices(windows, fps, count) {
  const out = [];
  windows.forEach(([a, b], w) => {
    if (w) {
      const gap = (a - windows[w - 1][1]) * fps;
      assert.ok(Math.abs(gap - Math.round(gap)) < 1e-6, `Schnitt ${windows[w - 1][1]}–${a} s ist bei ${fps} Bildern/s keine ganze Bildzahl`);
    }
    const i0 = Math.round(a * fps), i1 = Math.round(b * fps);
    assert.ok(i0 >= 0 && i0 < i1 && i0 < count, `Fenster ${a}–${b} s außerhalb des Ausschnitts (${count} Bilder)`);
    for (let i = w ? i0 + 1 : i0; i <= Math.min(i1, count - 1); i++) out.push(i);
  });
  return out;
}

/** Neuer v1-Ausschnitt aus den behaltenen Fenstern (Ausschnittzeit), gleiche Kodierung (fmt 3: zweite Differenzen). */
export function cut(d, windows, { id = d.id, gain } = {}) {
  const { pos, col } = rawFrames(d);
  const P = frameIndices(windows, d.posFps, pos.length).map((i) => pos[i]);
  const C = frameIndices(windows, d.colFps, col.length).map((i) => col[i]);
  const p = [];
  P.forEach((row, f) => row.forEach((x, i) => p.push(f === 0 ? x : f === 1 || d.fmt !== 3 ? x - P[f - 1][i] : x - 2 * P[f - 1][i] + P[f - 2][i])));
  const c = [];
  C.forEach((row, f) => row.forEach((x, k) => c.push(f === 0 ? x : x - C[f - 1][k])));
  const duration = Math.round(windows.reduce((s, [a, b]) => s + b - a, 0) * 1000) / 1000;
  const { p: _p, c: _c, ...header } = d;
  return { ...header, id, duration, ...(gain === undefined ? {} : { gain }), p, c };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const plan = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const src = mkdtempSync(join(tmpdir(), 'showfolge-schnitt-'));
  const dir = join(src, plan.slug, 'showfolge');
  mkdirSync(dir, { recursive: true });
  // Show- und Szeneneinstellungen (speed, lightTime, storyStyle) steuern im Packer die Farbabtastung: aus der aktuellen
  // showfolge.json übernehmen
  const index = JSON.parse(readFileSync(join(projekte, plan.slug, 'showfolge.json'), 'utf8'));
  const scenes = [];
  for (const clip of plan.clips) {
    // Quelle: v1-Datei aus der Git-Historie (src, ref) oder ein frischer Export im Exporter-Format (json)
    const path = `public/media/projekte/${plan.slug}/showfolge/${clip.src}.fsb`;
    const v1 = clip.json ? JSON.parse(readFileSync(clip.json, 'utf8'))
      : decodeFsb(execFileSync('git', ['show', `${plan.ref}:${path}`], { cwd: root, maxBuffer: 1 << 30 }));
    assert.equal(v1.fmt === 4, false, `${plan.ref}:${path} ist schon FSB v2`);
    // Helligkeit wie bisher: gain der aktuellen v2-Datei (bei einem frischen Export ohne Vorgänger neu errechnet)
    const gain = clip.gain ?? (clip.json ? undefined : unpackClip(decodeFsb(readFileSync(join(projekte, plan.slug, 'showfolge', `${clip.gainFrom ?? clip.src}.fsb`)))).gain);
    const keep = clip.keep ?? [[0, v1.duration]];
    const out = cut(v1, keep, { id: clip.id, gain });
    // Gegenprobe: entpackt stimmt jedes behaltene Bild exakt mit der Quelle überein
    const a = unpackClip(decodeFsb(encodeFsb(v1))), b = unpackClip(decodeFsb(encodeFsb(out)));
    const fp = frameIndices(keep, v1.posFps, a.FP), fc = frameIndices(keep, v1.colFps, a.FC);
    assert.equal(b.FP, fp.length); assert.equal(b.FC, fc.length);
    fp.forEach((i, f) => { for (let k = 0; k < 3 * a.K; k++) assert.equal(b.pos[3 * a.K * f + k], a.pos[3 * a.K * i + k]); });
    fc.forEach((i, f) => { for (let k = 0; k < a.K; k++) assert.equal(b.col[a.K * f + k], a.col[a.K * i + k]); });
    writeFileSync(join(dir, `${clip.id}.fsb`), encodeFsb(out));
    scenes.push({ ...(index.scenes.find((x) => x.id === (clip.src ?? clip.id)) ?? {}), id: clip.id, ...(clip.scene ?? {}) });
    console.log(`${plan.slug}/${clip.id}: ${clip.json ? 'Export' : clip.src} ${JSON.stringify(keep)} → ${out.duration} s, gain ${gain ?? 'neu'}`);
  }
  writeFileSync(join(src, plan.slug, 'showfolge.json'), JSON.stringify({ ...index, scenes }));
  execFileSync(process.env.PYTHON ?? 'python3', ['-B', 'scripts/showdaten-pack-v2.py', '--src', src, '--dst', projekte, '--only', plan.slug], {
    cwd: root, stdio: 'inherit', env: { ...process.env, OPENBLAS_NUM_THREADS: '1' },
  });
}
