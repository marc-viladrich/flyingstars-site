#!/usr/bin/env node
// Mehr Luft zwischen FlyingStars-Zeichen und Schriftzug in den Logo-Ausschnitten aus echten Shows (Marc, Runde 5: „der
// Schriftzug unten ist zu nah an dem unteren Teil des Logos … zu crammed“). Betrifft Triple Z (Fallstudie f19,
// Konfigurator fs-logo) und Frühlingsfest Essen (Fallstudie f11, Konfigurator fe-logo).
// Schriftzug = die Drohnen, die erst nach dem Zeichen aufleuchten (in beiden Shows leuchtet zuerst das FS, dann der
// Schriftzug): Beginn ihrer letzten Leuchtphase, größte Lücke in diesen Zeiten. Sie rücken um DELTA (Anteil der
// Bildhöhe des Logos) nach unten, eingeblendet, bevor sie aufleuchten; wer schon leuchtet, steht von Anfang an dort.
// Aufruf nach jedem Export (showfolge-export.py, clips-export.py, Nachbau Essen), vor dem Binär-Packen:
//   node scripts/logo-abstand.mjs <ausschnitt.json …>   (setzt "logoGap" im Kopf; ein zweiter Lauf ändert nichts)
import { readFileSync, writeFileSync } from 'node:fs';
import { unpackClip } from '../src/scripts/show-data.js';

const DELTA = 0.09;
for (const file of process.argv.slice(2)) {
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  if (raw.logoGap) { console.log(file, 'schon versetzt'); continue; }
  const c = unpackClip(raw), { K, FP, FC, posFps, colFps } = c, Q = raw.q, BITS = raw.bits;
  // Bezugsbild: das mit den meisten leuchtenden Drohnen (das ganze Logo); je Spur der Beginn der Leuchtphase, die dieses
  // Bild enthält. Zeichen und Schriftzug sind die ersten beiden Gruppen dieser Zeiten (Lücke > 0,6 s; Triple Z schreibt den
  // Schriftzug innerhalb von 1,5 s von links nach rechts, das zählt als eine Gruppe)
  let fr = 0, most = -1;
  for (let f = 0; f < FC; f++) { let n = 0; for (let j = 0; j < K; j++) if (c.col[f * K + j]) n++; if (n >= most) { most = n; fr = f; } }
  const start = new Float64Array(K).fill(-1);
  for (let j = 0; j < K; j++) {
    if (!c.col[fr * K + j]) continue;
    let f = fr; while (f > 0 && c.col[(f - 1) * K + j]) f--;
    start[j] = f / colFps;
  }
  const lit = [...Array(K).keys()].filter((j) => start[j] >= 0), ts = [...new Set(lit.map((j) => start[j]))].sort((a, b) => a - b);
  const groups = [[ts[0]]];
  for (let i = 1; i < ts.length; i++) { if (ts[i] - ts[i - 1] > 0.6) groups.push([]); groups.at(-1).push(ts[i]); }
  const inGroup = (k) => (j) => groups[k] && start[j] >= groups[k][0] && start[j] <= groups[k].at(-1);
  const gap = groups.length > 1 ? groups[1][0] - groups[0].at(-1) : 0;
  const letters = lit.filter(inGroup(1)), mark = lit.filter(inGroup(0));
  const fpr = Math.min(FP - 1, Math.round((fr / colFps) * posFps)), yEnd = (j) => c.pos[3 * (fpr * K + j) + 1], mean = (js) => js.reduce((s, j) => s + yEnd(j), 0) / js.length;
  if (!letters.length || gap < 0.6 || mean(letters) >= mean(mark)) { console.log(file, 'kein Schriftzug erkannt', { gap, letters: letters.length }); continue; }
  const ys = lit.map(yEnd), h = Math.max(...ys) - Math.min(...ys), d = DELTA * h, t1 = Math.min(...letters.map((j) => start[j]));
  // eingeblendet in der Sekunde vor dem Aufleuchten des Schriftzugs (die Drohnen sind dann noch dunkel)
  const ramp = (t) => { const u = Math.max(0, Math.min(1, (t - (t1 - 1.2)) / 1)); return u * u * (3 - 2 * u); };
  for (const j of letters) for (let f = 0; f < FP; f++) c.pos[3 * (f * K + j) + 1] -= d * ramp(f / posFps);
  // zurück in Format 3: Positionen ×q (Bild 0 absolut, Bild 1 erste, ab Bild 2 zweite Differenz), Farben wie gehabt
  const q = Array.from({ length: FP }, (_, f) => Array.from({ length: 3 * K }, (_, i) => Math.round(c.pos[3 * f * K + i] * Q)));
  const p = [...q[0], ...(q[1] ?? []).map((v, i) => v - q[0][i])];
  for (let f = 2; f < FP; f++) for (let i = 0; i < 3 * K; i++) p.push(q[f][i] - 2 * q[f - 1][i] + q[f - 2][i]);
  const box = raw.box.map((b) => [...b]); box[0][1] = Math.min(box[0][1], Math.round((Math.min(...letters.map(yEnd))) * Q));
  writeFileSync(file, JSON.stringify({ ...raw, box, p, logoGap: DELTA }));
  console.log(file, letters.length, 'Drohnen im Schriftzug, um', d.toFixed(3), 'nach unten');
}
