#!/usr/bin/env node
// Konfigurator-Ausschnitt aus einer Showfolge, nur mit den Spuren, die im Ausschnitt leuchten (Format 3, show-data.js).
// Marc, Runde 4: das FlyingStars-Logo aus dem Frühlingsfest Essen (erst das Zeichen, dann der Schriftzug) eröffnet Marketing
// in 3D und 3D+ schon bei 200 Drohnen; es leuchten 198 von 220 Spuren.
// Aufruf: node scripts/showclip-compact.mjs <showfolge-Ausschnitt.json|.fsb> <Ausschnitt-ID>
// Nach jedem Export im Site-Repo: node scripts/showdaten-pack.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { decodeFsb } from '../src/scripts/show-data-fsb.js';
import { unpackClip } from '../src/scripts/show-data.js';

const [src, id] = process.argv.slice(2);
const bytes = readFileSync(src);
const raw = src.endsWith('.fsb') ? decodeFsb(bytes) : JSON.parse(bytes.toString('utf8'));
const c = unpackClip(raw), BITS = raw.bits ?? 6, Q = raw.q;
const keep = [...Array(c.K).keys()].filter((j) => { for (let f = 0; f < c.FC; f++) if (c.col[f * c.K + j]) return true; return false; });
const K = keep.length, q = [];
for (let f = 0; f < c.FP; f++) q.push(keep.flatMap((j) => [0, 1, 2].map((d) => Math.round(c.pos[3 * (f * c.K + j) + d] * Q))));
const p = [...q[0], ...(q[1] ?? []).map((v, i) => v - q[0][i])];
for (let f = 2; f < q.length; f++) for (let i = 0; i < q[f].length; i++) p.push(q[f][i] - 2 * q[f - 1][i] + q[f - 2][i]);
const sh = 8 - BITS, pack = (v) => (v ? (((v >> 16) & 255) >> sh) << (2 * BITS) | ((((v >> 8) & 255) >> sh) << BITS) | ((v & 255) >> sh) : 0);
const P = [];
for (let f = 0; f < c.FC; f++) P.push(keep.map((j) => pack(c.col[f * c.K + j])));
const col = [...P[0]];
for (let f = 1; f < P.length; f++) for (let k = 0; k < K; k++) col.push(P[f][k] - P[f - 1][k]);
const box = c.box.map((b) => b.map((v) => Math.round(v * Q)));
const out = { id, fmt: 3, tracks: K, q: Q, bits: BITS, posFps: c.posFps, colFps: c.colFps, duration: c.duration, box, lit: raw.lit, p, c: col };
writeFileSync(new URL(`../public/media/szenen/showclips/${id}.json`, import.meta.url), JSON.stringify(out));
console.log(id, K, 'Spuren');
