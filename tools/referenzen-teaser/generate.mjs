// Deterministischer Generator und CLI-Wächter für die Referenzen-Hover-Teaser (FST1 .fsb + .fsb.br).
// Erzeugt aus den echten Hero-Highlight-Reels (src/content/show-reels.mjs + showfolge.json/.fsb)
// je Show eine einzelne, hochkomprimierte Binärdatei für die Referenzen-Karten.
//
// Aufruf:
//   taskpolicy -b /opt/homebrew/bin/node tools/referenzen-teaser/generate.mjs
//   taskpolicy -b /opt/homebrew/bin/node tools/referenzen-teaser/generate.mjs --check
//   taskpolicy -b /opt/homebrew/bin/node tools/referenzen-teaser/generate.mjs --check --json
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, brotliDecompressSync, constants as zconst } from 'node:zlib';
import { cuts, selection, withHeroCut } from '../../src/content/show-reels.mjs';
import { TEASER_SHOTS, TEASER_SLUGS } from '../../src/content/reference-teasers.mjs';
import {
  TEASER_V_LUT,
  decodeTeaserFsb,
  encodeTeaserFsb,
  sampleTeaserFrame,
} from '../../src/scripts/reference-teaser-format.mjs';
import { decodeFsb } from '../../src/scripts/show-data-fsb.js';
import { createTrackSampler, unpackClip } from '../../src/scripts/show-data.js';
import { createEssenEffect } from '../../src/scripts/show-essen-reel.mjs';
import { highlightReel, reelScenes } from '../../src/scripts/show-sequence-direction.mjs';
import { createProposalEffect, createWeddingEffect } from '../../src/scripts/show-wedding-reel.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const PROJEKTE = `${ROOT}public/media/projekte/`;

// Kodierparameter (abgestimmt auf Subpixel-Treue bei Kartenhöhen 200–380 px und winzige Downloads)
export const ENCODE_CONFIG = {
  q: 384,
  fps: 8,
  posTol: 1.5,
  lumaTol: 1,
  maxPalette: 48,
};

// Verbindliche Payload- und Qualitätsbudgets für den deterministischen CLI-Wächter
export const PAYLOAD_BUDGETS = {
  maxShowBrBytes: 28 * 1024,
  maxTotalBrBytes: 170 * 1024,
  maxAvgBrBytes: 14.5 * 1024,
  maxP95PosErrHeightFrac: 0.0048, // < 1.5 px bei 320 px Kartenhöhe
};

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

function morton(x, y) {
  const xi = clamp(Math.round(x + 512), 0, 1023);
  const yi = clamp(Math.round(y + 512), 0, 1023);
  let m = 0;
  for (let b = 0; b < 10; b++) {
    m |= ((xi >> b) & 1) << (2 * b);
    m |= ((yi >> b) & 1) << (2 * b + 1);
  }
  return m;
}

function quantizeLuma(v) {
  if (v <= 2) return 0;
  let best = 1;
  let bestD = 999;
  for (let i = 1; i < 16; i++) {
    const d = Math.abs(TEASER_V_LUT[i] - v);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

function fitAffine2D(bx, by, tx, ty) {
  const n = bx.length;
  if (n < 6) return null;
  let sxx = 0, sxy = 0, sx = 0, syy = 0, sy = 0;
  let rxX = 0, rxY = 0, rx1 = 0, ryX = 0, ryY = 0, ry1 = 0;
  for (let i = 0; i < n; i++) {
    const x = bx[i], y = by[i], ux = tx[i], uy = ty[i];
    sxx += x * x; sxy += x * y; sx += x; syy += y * y; sy += y;
    rxX += x * ux; rxY += y * ux; rx1 += ux;
    ryX += x * uy; ryY += y * uy; ry1 += uy;
  }
  const solve3 = (a, b, c, d, e, f, g, h, k, r0, r1, r2) => {
    const det = a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g);
    if (Math.abs(det) < 1e-6) return null;
    return [
      (r0 * (e * k - f * h) - b * (r1 * k - f * r2) + c * (r1 * h - e * r2)) / det,
      (a * (r1 * k - f * r2) - r0 * (d * k - f * g) + c * (d * r2 - r1 * g)) / det,
      (a * (e * r2 - r1 * h) - b * (d * r2 - r1 * g) + r0 * (d * h - e * g)) / det,
    ];
  };
  const mx = solve3(sxx, sxy, sx, sxy, syy, sy, sx, sy, n, rxX, rxY, rx1);
  const my = solve3(sxx, sxy, sx, sxy, syy, sy, sx, sy, n, ryX, ryY, ry1);
  if (!mx || !my) return null;
  return [mx[0] - 1, my[0], mx[1], my[1] - 1, mx[2], my[2]];
}

function hermiteEval(ts, vs, F) {
  const cnt = ts.length;
  const out = new Float64Array(F);
  if (cnt === 1) { out.fill(vs[0]); return out; }
  const s = new Float64Array(cnt);
  if (cnt === 2) {
    s[0] = s[1] = (vs[1] - vs[0]) / Math.max(1, ts[1] - ts[0]);
  } else {
    s[0] = (vs[1] - vs[0]) / (ts[1] - ts[0]);
    s[cnt - 1] = (vs[cnt - 1] - vs[cnt - 2]) / (ts[cnt - 1] - ts[cnt - 2]);
    for (let i = 1; i < cnt - 1; i++) {
      const dt0 = ts[i] - ts[i - 1], dt1 = ts[i + 1] - ts[i];
      s[i] = (dt1 * ((vs[i] - vs[i - 1]) / dt0) + dt0 * ((vs[i + 1] - vs[i]) / dt1)) / (dt0 + dt1);
    }
  }
  for (let i = 0; i < cnt - 1; i++) {
    const t0 = ts[i], t1 = ts[i + 1], dt = t1 - t0, invDt = 1 / dt;
    const v0 = vs[i], v1 = vs[i + 1], m0 = s[i] * dt, m1 = s[i + 1] * dt;
    const end = i === cnt - 2 ? dt : dt - 1;
    for (let step = 0; step <= end; step++) {
      const u = step * invDt, u2 = u * u, u3 = u2 * u;
      out[t0 + step] = (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * m1;
    }
  }
  return out;
}

function hermiteSimplify(xs, ys, tol) {
  const F = xs.length;
  if (F <= 1) return [0];
  let allSame = true;
  for (let i = 1; i < F; i++) {
    if (Math.hypot(xs[i] - xs[0], ys[i] - ys[0]) > tol) { allSame = false; break; }
  }
  if (allSame) return [0];
  const knots = [0, F - 1];
  for (let iter = 0; iter < F; iter++) {
    const vx = knots.map((t) => xs[t]);
    const vy = knots.map((t) => ys[t]);
    const ex = hermiteEval(knots, vx, F);
    const ey = hermiteEval(knots, vy, F);
    let bestT = -1;
    let bestE = tol;
    for (let t = 1; t < F - 1; t++) {
      const e = Math.hypot(xs[t] - ex[t], ys[t] - ey[t]);
      if (e > bestE) { bestE = e; bestT = t; }
    }
    if (bestT < 0) break;
    knots.push(bestT);
    knots.sort((a, b) => a - b);
  }
  return knots;
}

function simplifyColor(cids, lumas, lumaTol) {
  const n = lumas.length;
  let constant = true;
  for (let i = 1; i < n; i++) {
    if (Math.abs(lumas[i] - lumas[0]) > lumaTol || (lumas[i] > 0 && lumas[0] > 0 && cids[i] !== cids[0])) {
      constant = false;
      break;
    }
  }
  if (constant) return [0];
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  for (let i = 1; i < n; i++) {
    if (lumas[i] > 0 && lumas[i - 1] > 0 && cids[i] !== cids[i - 1]) { keep[i - 1] = 1; keep[i] = 1; }
    if ((lumas[i] === 0) !== (lumas[i - 1] === 0)) { keep[i - 1] = 1; keep[i] = 1; }
  }
  let segStart = 0;
  for (let end = 1; end < n; end++) {
    if (!keep[end]) continue;
    const stack = [[segStart, end]];
    while (stack.length) {
      const [a, b] = stack.pop();
      if (b - a <= 1) continue;
      let bestI = -1;
      let bestE = lumaTol;
      for (let i = a + 1; i < b; i++) {
        const u = (i - a) / (b - a);
        const e = Math.abs(lumas[i] - (lumas[a] + (lumas[b] - lumas[a]) * u));
        if (e > bestE) { bestE = e; bestI = i; }
      }
      if (bestI >= 0) { keep[bestI] = 1; stack.push([a, bestI], [bestI, b]); }
    }
    segStart = end;
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(i);
  return out;
}

/** Zweistufige deterministische Palette: erst breite Farbdeckung (auch kleine Akzente), dann feine Verläufe. */
function buildPalette(samples, maxColors) {
  const hist = new Map();
  for (let i = 0; i < samples.length; i += 3) {
    const r = samples[i], g = samples[i + 1], b = samples[i + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const e = hist.get(key) ?? { r: 0, g: 0, b: 0, n: 0, key };
    e.r += r; e.g += g; e.b += b; e.n++;
    hist.set(key, e);
  }
  const sorted = [...hist.values()]
    .map((e) => [Math.round(e.r / e.n), Math.round(e.g / e.n), Math.round(e.b / e.n), e.n, e.key])
    .sort((a, b) => b[3] - a[3] || a[4] - b[4]);
  const pal = [];
  for (const minDist of [28, 16]) {
    for (const [r, g, b] of sorted) {
      if (pal.length >= maxColors) break;
      if (pal.some(([pr, pg, pb]) => Math.hypot(r - pr, g - pg, b - pb) < minDist)) continue;
      pal.push([r, g, b]);
    }
  }
  if (!pal.length) pal.push([255, 255, 255]);
  pal.sort((a, b) => (a[0] * 3 + a[1] * 6 + a[2]) - (b[0] * 3 + b[1] * 6 + b[2]) || a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return pal;
}

function effectFor(slug, clip) {
  if (slug === 'heiratsantrag-hugenpoet') return createProposalEffect(clip, true);
  if (slug === 'fruehlingsfest-essen') return createEssenEffect(clip);
  if (slug === 'hochzeit-recklinghausen') return createWeddingEffect(clip);
  return null;
}

function brotli(bytes, quality = 11) {
  return brotliCompressSync(bytes, { params: { [zconst.BROTLI_PARAM_QUALITY]: quality } });
}

/** Erzeugt ein deterministisches FST1-Teaser-Paket samt Qualitäts- und Größenmessungen für eine Show. */
export function buildShowTeaser(slug) {
  const { q, fps, posTol, lumaTol, maxPalette } = ENCODE_CONFIG;
  const seqUrl = `/media/projekte/${slug}/showfolge.json`;
  const rawIdx = JSON.parse(readFileSync(`${PROJEKTE}${slug}/showfolge.json`, 'utf8'));
  const idx = withHeroCut(seqUrl, rawIdx);
  const { label, reel } = selection(slug, idx);
  const scenes = reelScenes(idx);
  const hr = highlightReel({ reel }, scenes);

  const shotIndices = TEASER_SHOTS[slug];
  assert.ok(Array.isArray(shotIndices) && shotIndices.length >= 4, `${slug}: fehlende Kuratierung`);

  const clips = new Map();
  let heroBrBytes = 0;
  let heroRawBytes = 0;
  for (const s of scenes) {
    const raw = readFileSync(`${PROJEKTE}${slug}/showfolge/${s.id}.fsb`);
    const br = readFileSync(`${PROJEKTE}${slug}/showfolge/${s.id}.fsb.br`);
    heroRawBytes += raw.length;
    heroBrBytes += br.length;
    clips.set(s.id, unpackClip(decodeFsb(raw)));
  }

  const pickedShots = shotIndices.map((idxInReel) => {
    assert.ok(idxInReel >= 0 && idxInReel < hr.shots.length, `${slug}: ungültiger Shot-Index ${idxInReel}`);
    return hr.shots[idxInReel];
  });

  const sampledShots = [];
  const chromaSamples = [];

  for (const shot of pickedShots) {
    const s = scenes[shot.i];
    const c = clips.get(s.id);
    const sampler = createTrackSampler(c, true);
    const eff = effectFor(slug, c);

    // Exakte Kamerarahmung wie show-sequence.js (normiert auf Kartenhöhe = 1, 16:9-Breite = 16/9)
    const [lo, hi] = s.box ?? idx.box ?? c.box;
    const w = Math.max(hi[0] - lo[0], 0.2);
    const h = Math.max(hi[1] - lo[1], 0.2);
    const zoom = s.zoom ?? 1;
    const [fw, fh] = idx.cameraSize ?? [w, h];
    const frameScale = Math.min(((16 / 9) * 0.9) / fw, 0.92 / fh);
    const scale = zoom * (idx.fitMotifs ? Math.min(((16 / 9) * 0.9) / w, 0.92 / h) : frameScale);
    const cx = (lo[0] + hi[0]) / 2;
    const cy = (lo[1] + hi[1]) / 2;
    const spacing = Math.sqrt(((hi[0] - lo[0]) * (hi[1] - lo[1])) / Math.max(1, c.lit)) * (idx.fitMotifs ? frameScale : scale);
    const spacingQ = Math.max(1, Math.round(spacing * 10000));

    const F = Math.max(2, Math.round(shot.seconds * fps) + 1);
    const dtFrame = shot.seconds / (F - 1);
    const lightTime = s.lightTime ?? idx.lightTime ?? 0;
    const tmp = new Float32Array(7);
    const out = new Float32Array(c.K * 6);
    const filt = new Float32Array(c.K * 6);

    const xs = Array.from({ length: c.K }, () => new Float64Array(F));
    const ys = Array.from({ length: c.K }, () => new Float64Array(F));
    const rs = Array.from({ length: c.K }, () => new Uint8Array(F));
    const gs = Array.from({ length: c.K }, () => new Uint8Array(F));
    const bs = Array.from({ length: c.K }, () => new Uint8Array(F));
    const ls = Array.from({ length: c.K }, () => new Uint8Array(F));
    const everLit = new Uint8Array(c.K);
    const gain = c.gain;

    for (let f = 0; f < F; f++) {
      const u = f / (F - 1);
      const tau = shot.from + (shot.to - shot.from) * u * (1 + shot.bend * (1 - u));
      const clock = s.stillFade ? s.still : tau;
      const op = s.stillFade ? clamp(Math.min(tau, c.duration - tau) / s.stillFade, 0, 1) : 1;
      for (let j = 0, o = 0; j < c.K; j++, o += 6) {
        const on = sampler(clock, j, tmp, 1, Boolean(s.softLight || idx.softLight));
        out[o] = tmp[0];
        out[o + 1] = tmp[1];
        if (on) {
          out[o + 2] = tmp[3];
          out[o + 3] = tmp[4];
          out[o + 4] = tmp[5];
          out[o + 5] = tmp[6] * op;
        } else {
          out[o + 5] = 0;
        }
      }
      eff?.(tau, out);
      if (f === 0 || !lightTime) {
        filt.set(out);
      } else {
        const lk = 1 - Math.exp(-dtFrame / lightTime);
        for (let o = 0; o < out.length; o += 6) {
          filt[o] = out[o];
          filt[o + 1] = out[o + 1];
          if (out[o + 5] > 0) {
            const cw = filt[o + 5] < 0.01 ? 1 : lk;
            for (let d = 2; d < 5; d++) filt[o + d] += (out[o + d] - filt[o + d]) * cw;
          }
          filt[o + 5] += (out[o + 5] - filt[o + 5]) * lk;
        }
      }

      for (let j = 0, o = 0; j < c.K; j++, o += 6) {
        xs[j][f] = (filt[o] - cx) * scale * q;
        ys[j][f] = (filt[o + 1] - cy) * scale * q;
        const a = clamp(filt[o + 5], 0, 1);
        const r = Math.min(255, filt[o + 2] * gain);
        const g = Math.min(255, filt[o + 3] * gain);
        const b = Math.min(255, filt[o + 4] * gain);
        const peak = Math.max(r, g, b);
        const lum = quantizeLuma(peak * a);
        ls[j][f] = lum;
        if (lum > 0 && peak > 1) {
          everLit[j] = 1;
          const cr = Math.min(255, Math.round((r * 255) / peak));
          const cg = Math.min(255, Math.round((g * 255) / peak));
          const cb = Math.min(255, Math.round((b * 255) / peak));
          rs[j][f] = cr;
          gs[j][f] = cg;
          bs[j][f] = cb;
          chromaSamples.push(cr, cg, cb);
        }
      }
    }

    const litIdx = [];
    for (let j = 0; j < c.K; j++) if (everLit[j]) litIdx.push(j);
    // Die Box der Hero-Kamera darf Randpunkte anschneiden. Für die kleineren Karten
    // einmal den gesamten beleuchteten Flugweg einpassen, ohne mit dem Motiv zu zoomen.
    let extent = 0;
    for (const j of litIdx) {
      for (let f = 0; f < F; f++) {
        if (!ls[j][f]) continue;
        extent = Math.max(extent, Math.abs(xs[j][f]) * 9 / 8, Math.abs(ys[j][f]) * 2);
      }
    }
    const fit = extent > 0.94 * q ? 0.94 * q / extent : 1;
    if (fit < 1) {
      for (const j of litIdx) {
        for (let f = 0; f < F; f++) {
          xs[j][f] *= fit;
          ys[j][f] *= fit;
        }
      }
    }
    const mid = F >> 1;
    litIdx.sort((a, b) => morton(xs[a][mid], ys[a][mid]) - morton(xs[b][mid], ys[b][mid]) || a - b);
    sampledShots.push({
      id: s.id,
      durationMs: Math.round(shot.seconds * 1000),
      spacingQ: Math.max(1, Math.round(spacingQ * fit)),
      F,
      litIdx,
      xs,
      ys,
      rs,
      gs,
      bs,
      ls,
    });
  }

  const palette = buildPalette(chromaSamples, maxPalette);
  const nearest = (r, g, b) => {
    let best = 0;
    let bestD = 1e9;
    for (let i = 0; i < palette.length; i++) {
      const dr = r - palette[i][0];
      const dg = g - palette[i][1];
      const db = b - palette[i][2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  };

  const packShot = (sh, hasAffine) => {
    const K = sh.litIdx.length;
    const F = sh.F;
    const rx = Array.from({ length: K }, () => new Int16Array(F));
    const ry = Array.from({ length: K }, () => new Int16Array(F));
    let baseX;
    let baseY;
    let aff;
    if (hasAffine) {
      baseX = new Int16Array(K);
      baseY = new Int16Array(K);
      aff = new Int32Array(F * 6);
      for (let k = 0; k < K; k++) {
        baseX[k] = Math.round(sh.xs[sh.litIdx[k]][0]);
        baseY[k] = Math.round(sh.ys[sh.litIdx[k]][0]);
      }
      const fx = new Float64Array(K);
      const fy = new Float64Array(K);
      for (let f = 1; f < F; f++) {
        for (let k = 0; k < K; k++) {
          fx[k] = sh.xs[sh.litIdx[k]][f];
          fy[k] = sh.ys[sh.litIdx[k]][f];
        }
        const af = fitAffine2D(baseX, baseY, fx, fy) ?? [0, 0, 0, 0, 0, 0];
        const qa = [
          Math.round(af[0] * 1e4),
          Math.round(af[1] * 1e4),
          Math.round(af[2] * 1e4),
          Math.round(af[3] * 1e4),
          Math.round(af[4]),
          Math.round(af[5]),
        ];
        for (let i = 0; i < 6; i++) aff[f * 6 + i] = qa[i];
        const m00 = 1 + qa[0] * 1e-4;
        const m01 = qa[1] * 1e-4;
        const m10 = qa[2] * 1e-4;
        const m11 = 1 + qa[3] * 1e-4;
        const tx = qa[4];
        const ty = qa[5];
        for (let k = 0; k < K; k++) {
          rx[k][f] = Math.round(fx[k] - (baseX[k] * m00 + baseY[k] * m10 + tx));
          ry[k][f] = Math.round(fy[k] - (baseX[k] * m01 + baseY[k] * m11 + ty));
        }
      }
    } else {
      for (let k = 0; k < K; k++) {
        const j = sh.litIdx[k];
        for (let f = 0; f < F; f++) {
          rx[k][f] = Math.round(sh.xs[j][f]);
          ry[k][f] = Math.round(sh.ys[j][f]);
        }
      }
    }

    const pKnots = [];
    const cKnots = [];
    const cids = [];
    const lumas = [];
    for (let k = 0; k < K; k++) {
      const j = sh.litIdx[k];
      pKnots.push(hermiteSimplify(rx[k], ry[k], posTol));
      const cArr = new Uint8Array(F);
      const lArr = sh.ls[j];
      for (let f = 0; f < F; f++) {
        cArr[f] = lArr[f] ? nearest(sh.rs[j][f], sh.gs[j][f], sh.bs[j][f]) : 0;
      }
      cids.push(cArr);
      lumas.push(lArr);
      cKnots.push(simplifyColor(cArr, lArr, lumaTol));
    }

    return {
      durationMs: sh.durationMs,
      spacingQ: sh.spacingQ,
      F,
      K,
      hasAffine,
      baseX,
      baseY,
      aff,
      pKnots,
      rx,
      ry,
      cKnots,
      cids,
      lumas,
    };
  };

  let affineCount = 0;
  const encodedShots = sampledShots.map((sh) => {
    const plain = packShot(sh, false);
    const aff = packShot(sh, true);
    const brPlain = brotli(encodeTeaserFsb({ q, palette, shots: [plain] }), 6).length;
    const brAff = brotli(encodeTeaserFsb({ q, palette, shots: [aff] }), 6).length;
    if (brAff < brPlain) { affineCount++; return aff; }
    return plain;
  });

  const rawBytes = encodeTeaserFsb({ q, palette, shots: encodedShots });
  const brBytes = brotli(rawBytes, 11);

  // Dekodierzeit & Positionsgenauigkeit gegenüber der abgetasteten Hero-Wahrheit messen
  const t0 = performance.now();
  const decoded = decodeTeaserFsb(rawBytes);
  const decodeMs = performance.now() - t0;

  const posErrs = [];
  for (let sIdx = 0; sIdx < sampledShots.length; sIdx++) {
    const ref = sampledShots[sIdx];
    const dec = decoded.shots[sIdx];
    assert.equal(dec.K, ref.litIdx.length);
    assert.equal(dec.F, ref.F);
    for (let f = 0; f < ref.F; f++) {
      for (let k = 0; k < dec.K; k++) {
        const j = ref.litIdx[k];
        if (!ref.ls[j][f]) continue;
        const o = (f * dec.K + k) * 2;
        const dx = dec.pos[o] - ref.xs[j][f] / q;
        const dy = dec.pos[o + 1] - ref.ys[j][f] / q;
        posErrs.push(Math.hypot(dx, dy));
      }
    }
  }
  posErrs.sort((a, b) => a - b);
  const p95PosErr = posErrs.length ? posErrs[Math.floor(posErrs.length * 0.95)] : 0;

  // Stichprobe des Echtzeit-Samplers über alle Einstellungen (25 %, 50 %, 75 % — inkl. Blinzeln wie Essen f08)
  const sampleBuf = new Float32Array(decoded.maxTracks * 6);
  for (const shot of decoded.shots) {
    let peakLit = 0;
    for (const frac of [0.25, 0.5, 0.75]) {
      let lit = 0;
      const res = sampleTeaserFrame(decoded, shot.start + shot.seconds * frac, sampleBuf, true);
      for (let k = 0, o = 0; k < res.count; k++, o += 6) {
        assert.ok(Number.isFinite(sampleBuf[o]) && Number.isFinite(sampleBuf[o + 1]), `${slug}: NaN-Position`);
        if (sampleBuf[o + 5] > 0.05) lit++;
      }
      if (lit > peakLit) peakLit = lit;
    }
    assert.ok(peakLit > 0, `${slug}: Einstellung ohne sichtbare Drohnen`);
  }

  return {
    slug,
    label,
    tracks: rawIdx.tracks,
    shots: encodedShots.length,
    shotIds: sampledShots.map((s) => s.id),
    affineShots: affineCount,
    paletteSize: palette.length,
    durationSec: Number(decoded.duration.toFixed(2)),
    rawBytes,
    brBytes,
    heroRawBytes,
    heroBrBytes,
    decodeMs: Number(decodeMs.toFixed(2)),
    p95PosErrFrac: Number(p95PosErr.toFixed(5)),
  };
}

export function runAll({ check = false, json = false } = {}) {
  assert.deepEqual(new Set(TEASER_SLUGS), new Set(Object.keys(cuts)), 'Teaser-Slugs müssen exakt allen 12 Hero-Reels entsprechen');
  const results = [];
  let totalRaw = 0;
  let totalBr = 0;
  let totalHeroBr = 0;

  for (const slug of TEASER_SLUGS) {
    const built = buildShowTeaser(slug);
    const fsbPath = `${PROJEKTE}${slug}/showfolge/teaser.fsb`;
    const brPath = `${fsbPath}.br`;

    if (check) {
      assert.ok(existsSync(fsbPath), `${slug}: ${fsbPath} fehlt`);
      assert.ok(existsSync(brPath), `${slug}: ${brPath} fehlt`);
      const diskRaw = readFileSync(fsbPath);
      const diskBr = readFileSync(brPath);
      assert.ok(Buffer.from(built.rawBytes).equals(diskRaw), `${slug}: teaser.fsb weicht vom deterministischen Generator ab`);
      assert.ok(Buffer.from(built.brBytes).equals(diskBr), `${slug}: teaser.fsb.br weicht vom deterministischen Generator ab`);
      assert.ok(brotliDecompressSync(diskBr).equals(diskRaw), `${slug}: teaser.fsb.br entpackt nicht bytegenau zu teaser.fsb`);
      assert.throws(() => decodeTeaserFsb(diskRaw.subarray(0, -1)), /FST1/);
    } else {
      writeFileSync(fsbPath, built.rawBytes);
      writeFileSync(brPath, built.brBytes);
    }

    assert.ok(built.brBytes.length <= PAYLOAD_BUDGETS.maxShowBrBytes, `${slug}: Brotli-Budget überschritten (${built.brBytes.length} > ${PAYLOAD_BUDGETS.maxShowBrBytes})`);
    assert.ok(built.brBytes.length < built.heroBrBytes, `${slug}: Teaser nicht kleiner als Hero-FSB`);
    assert.ok(built.p95PosErrFrac <= PAYLOAD_BUDGETS.maxP95PosErrHeightFrac, `${slug}: Positionsfehler P95 zu hoch (${built.p95PosErrFrac})`);

    totalRaw += built.rawBytes.length;
    totalBr += built.brBytes.length;
    totalHeroBr += built.heroBrBytes;

    results.push({
      slug: built.slug,
      label: built.label,
      tracks: built.tracks,
      shots: built.shots,
      shotIds: built.shotIds,
      affineShots: built.affineShots,
      paletteSize: built.paletteSize,
      durationSec: built.durationSec,
      rawBytes: built.rawBytes.length,
      brBytes: built.brBytes.length,
      heroBrBytes: built.heroBrBytes,
      ratioVsHero: Number((built.heroBrBytes / built.brBytes.length).toFixed(1)),
      decodeMs: built.decodeMs,
      p95PosErrPx320: Number((built.p95PosErrFrac * 320).toFixed(2)),
    });
  }

  const avgBr = totalBr / results.length;
  assert.ok(totalBr <= PAYLOAD_BUDGETS.maxTotalBrBytes, `Gesamt-Brotli-Budget überschritten (${totalBr} > ${PAYLOAD_BUDGETS.maxTotalBrBytes})`);
  assert.ok(avgBr <= PAYLOAD_BUDGETS.maxAvgBrBytes, `Durchschnitts-Brotli-Budget überschritten (${avgBr.toFixed(0)} > ${PAYLOAD_BUDGETS.maxAvgBrBytes})`);

  const summary = {
    mode: check ? 'check' : 'generate',
    count: results.length,
    totalRawBytes: totalRaw,
    totalBrBytes: totalBr,
    avgBrBytes: Math.round(avgBr),
    totalHeroBrBytes: totalHeroBr,
    ratioVsHero: Number((totalHeroBr / totalBr).toFixed(1)),
    shows: results,
  };

  if (json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    for (const r of results) {
      console.log(
        `${r.slug.padEnd(24)} ${r.shots} shots (${r.durationSec.toFixed(1)}s) ` +
        `raw=${(r.rawBytes / 1024).toFixed(1).padStart(5)}KB br=${(r.brBytes / 1024).toFixed(1).padStart(5)}KB ` +
        `(hero ${(r.heroBrBytes / 1024).toFixed(1).padStart(5)}KB, ${String(r.ratioVsHero).padStart(4)}x) ` +
        `p95=${r.p95PosErrPx320.toFixed(2)}px@320h dec=${r.decodeMs.toFixed(1)}ms`,
      );
    }
    console.log(
      `\n[${summary.mode.toUpperCase()}] ${summary.count} shows: ` +
      `raw=${(totalRaw / 1024).toFixed(1)}KB, br=${(totalBr / 1024).toFixed(1)}KB ` +
      `(avg ${(avgBr / 1024).toFixed(1)}KB/show) vs hero br=${(totalHeroBr / 1024).toFixed(1)}KB (${summary.ratioVsHero}x smaller)`,
    );
  }
  return summary;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = new Set(process.argv.slice(2));
  runAll({ check: args.has('--check'), json: args.has('--json') });
}
