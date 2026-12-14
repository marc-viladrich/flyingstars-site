// Ausschnitte aus echten FlyingStars-Showdateien (clips-export.py / showfolge-export.py im Hub-Ordner
// flyingstars/31-shows-bokkenrijders-fruehling-2026-12-02). Geteilt von der Showfolge der Fallstudien (show-sequence.js)
// und dem Konfigurator (scenes/showclip.js).
// Format 4 (FSB v2): 2D-Fallstudien mit adaptiven Catmull-Rom-Positions-Splines (+ optionaler globaler Affin-Kompensation)
// und Chroma-Palette + 16-Stufen-Gamma-Helligkeit.
// Format 3 (02.12.2026, Runde 2): Positionen in Perspektive vom Publikum, ×q, Bild 0 absolut, Bild 1 erste, ab Bild 2 zweite
// Differenz; Farben mit `bits` je Kanal, ab Bild 1 Differenzen. Format 1: Positionen ×q mit ersten Differenzen, Farben 4 Bit.

import { decodeFsb } from './show-data-fsb.js';

// Box-constrained cubic smoothing spline (min 0.5 ||D2 x||^2 s.t. |x - r| <= bound, endpoints pinned).
// Removes the integer quantization staircase from FSB v2 pAff channels without lagging or slowing real motion.
function smoothAffineChannels(rawChannels, bounds, rho = 0.02, iters = 40) {
  const n = rawChannels[0].length;
  if (n <= 2) return rawChannels.map((c) => Float64Array.from(c));
  const m = n - 2;
  const a0 = new Float64Array(m), a1 = new Float64Array(m), a2 = new Float64Array(m);
  for (let k = 1; k <= n - 2; k++) {
    const idxs = [k - 1, k, k + 1], coef = [1, -2, 1];
    for (let p = 0; p < 3; p++) {
      const ip = idxs[p];
      if (ip === 0 || ip === n - 1) continue;
      const jp = ip - 1;
      for (let q = 0; q < 3; q++) {
        const iq = idxs[q];
        if (iq === 0 || iq === n - 1) continue;
        const jq = iq - 1, c = coef[p] * coef[q];
        if (jq === jp) a0[jp] += c;
        else if (jq === jp + 1) a1[jp] += c;
        else if (jq === jp + 2) a2[jp] += c;
      }
    }
  }
  for (let j = 0; j < m; j++) a0[j] += rho;
  const d = new Float64Array(m), l1 = new Float64Array(m), l2 = new Float64Array(m);
  for (let j = 0; j < m; j++) {
    let s = a0[j];
    if (j >= 1) s -= l1[j - 1] * l1[j - 1];
    if (j >= 2) s -= l2[j - 2] * l2[j - 2];
    const dj = Math.sqrt(s);
    d[j] = dj;
    if (j + 1 < m) {
      let s1 = a1[j];
      if (j >= 1) s1 -= l2[j - 1] * l1[j - 1];
      l1[j] = s1 / dj;
    }
    if (j + 2 < m) l2[j] = a2[j] / dj;
  }
  const bc = new Float64Array(m), z = new Float64Array(m), u = new Float64Array(m);
  const y = new Float64Array(m), x = new Float64Array(m);
  return rawChannels.map((raw, chIdx) => {
    const bound = bounds[chIdx];
    const out = new Float64Array(n);
    out[0] = raw[0];
    out[n - 1] = raw[n - 1];
    let constant = true;
    for (let i = 1; i < n; i++) if (raw[i] !== raw[0]) { constant = false; break; }
    if (constant || bound <= 0) { out.set(raw); return out; }
    bc.fill(0);
    bc[0] += 2 * raw[0];
    if (m > 1) bc[1] -= raw[0];
    bc[m - 1] += 2 * raw[n - 1];
    if (m > 1) bc[m - 2] -= raw[n - 1];
    u.fill(0);
    for (let j = 0; j < m; j++) z[j] = raw[j + 1];
    for (let it = 0; it < iters; it++) {
      for (let j = 0; j < m; j++) {
        let s = bc[j] + rho * (z[j] - u[j]);
        if (j >= 1) s -= l1[j - 1] * y[j - 1];
        if (j >= 2) s -= l2[j - 2] * y[j - 2];
        y[j] = s / d[j];
      }
      for (let j = m - 1; j >= 0; j--) {
        let s = y[j];
        if (j + 1 < m) s -= l1[j] * x[j + 1];
        if (j + 2 < m) s -= l2[j] * x[j + 2];
        x[j] = s / d[j];
      }
      for (let j = 0; j < m; j++) {
        const xr = 1.6 * x[j] - 0.6 * z[j];
        const v = xr + u[j];
        const r = raw[j + 1];
        const lo = r - bound, hi = r + bound;
        const zn = v < lo ? lo : v > hi ? hi : v;
        u[j] = v - zn;
        z[j] = zn;
      }
    }
    for (let j = 0; j < m; j++) out[j + 1] = z[j];
    return out;
  });
}

function unpackFsbV2(d) {
  const { tracks: K, FP, FC, posFps, colFps, duration, q, pq, pStep, colDiv, cF, cMode, pAff, lit, vLut, pal } = d;
  const invQ = 1 / q;
  const scaleP = pq * invQ;
  const S = 3 * K;
  const pos = new Float32Array(FP * S);

  // 1. Reconstruct 2D or 3D positions from non-uniform Catmull-Rom knots
  const is2d = d.dims !== 3;
  const { pCounts, pDt, pRx0, pRy0, pRz0, pRxRes, pRyRes, pRzRes } = d;
  let dtOff = 0;
  let resOff = 0;
  const ts = new Int32Array(FP);
  const vx = new Float64Array(FP);
  const vy = new Float64Array(FP);
  const vz = is2d ? null : new Float64Array(FP);
  const sx = new Float64Array(FP);
  const sy = new Float64Array(FP);
  const sz = is2d ? null : new Float64Array(FP);

  for (let k = 0; k < K; k++) {
    const cnt = pCounts[k];
    const x0 = pRx0[k];
    const y0 = pRy0[k];
    const z0 = is2d ? 0 : pRz0[k];
    if (cnt <= 1) {
      const fx = x0 * scaleP;
      const fy = y0 * scaleP;
      const fz = z0 * scaleP;
      for (let f = 0, o = 3 * k; f < FP; f++, o += S) {
        pos[o] = fx;
        pos[o + 1] = fy;
        if (!is2d) pos[o + 2] = fz;
      }
      continue;
    }

    ts[0] = 0;
    for (let i = 1; i < cnt - 1; i++) {
      ts[i] = ts[i - 1] + pDt[dtOff++] * pStep;
    }
    ts[cnt - 1] = FP - 1;

    vx[0] = x0;
    vy[0] = y0;
    if (!is2d) vz[0] = z0;
    for (let i = 1; i < cnt; i++) {
      let px;
      let py;
      let pz = 0;
      if (i === 1) {
        px = vx[0];
        py = vy[0];
        if (!is2d) pz = vz[0];
      } else {
        const dtPrev = ts[i - 1] - ts[i - 2];
        const dtCur = ts[i] - ts[i - 1];
        px = vx[i - 1] + Math.round(((vx[i - 1] - vx[i - 2]) * dtCur) / dtPrev);
        py = vy[i - 1] + Math.round(((vy[i - 1] - vy[i - 2]) * dtCur) / dtPrev);
        if (!is2d) pz = vz[i - 1] + Math.round(((vz[i - 1] - vz[i - 2]) * dtCur) / dtPrev);
      }
      vx[i] = px + pRxRes[resOff];
      vy[i] = py + pRyRes[resOff];
      if (!is2d) vz[i] = pz + pRzRes[resOff];
      resOff++;
    }

    if (cnt === 2) {
      const invDt = 1 / Math.max(1, ts[1] - ts[0]);
      sx[0] = sx[1] = (vx[1] - vx[0]) * invDt;
      sy[0] = sy[1] = (vy[1] - vy[0]) * invDt;
      if (!is2d) sz[0] = sz[1] = (vz[1] - vz[0]) * invDt;
    } else {
      const d0 = ts[1] - ts[0];
      sx[0] = (vx[1] - vx[0]) / d0;
      sy[0] = (vy[1] - vy[0]) / d0;
      if (!is2d) sz[0] = (vz[1] - vz[0]) / d0;
      const dn = ts[cnt - 1] - ts[cnt - 2];
      sx[cnt - 1] = (vx[cnt - 1] - vx[cnt - 2]) / dn;
      sy[cnt - 1] = (vy[cnt - 1] - vy[cnt - 2]) / dn;
      if (!is2d) sz[cnt - 1] = (vz[cnt - 1] - vz[cnt - 2]) / dn;
      for (let i = 1; i < cnt - 1; i++) {
        const dt0 = ts[i] - ts[i - 1];
        const dt1 = ts[i + 1] - ts[i];
        const invW = 1 / (dt0 + dt1);
        sx[i] = (dt1 * ((vx[i] - vx[i - 1]) / dt0) + dt0 * ((vx[i + 1] - vx[i]) / dt1)) * invW;
        sy[i] = (dt1 * ((vy[i] - vy[i - 1]) / dt0) + dt0 * ((vy[i + 1] - vy[i]) / dt1)) * invW;
        if (!is2d) sz[i] = (dt1 * ((vz[i] - vz[i - 1]) / dt0) + dt0 * ((vz[i + 1] - vz[i]) / dt1)) * invW;
      }
    }

    for (let i = 0; i < cnt - 1; i++) {
      const t0 = ts[i];
      const t1 = ts[i + 1];
      const dt = t1 - t0;
      const invDt = 1 / dt;
      const v0x = vx[i], v1x = vx[i + 1], m0x = sx[i] * dt, m1x = sx[i + 1] * dt;
      const v0y = vy[i], v1y = vy[i + 1], m0y = sy[i] * dt, m1y = sy[i + 1] * dt;
      const v0z = is2d ? 0 : vz[i], v1z = is2d ? 0 : vz[i + 1], m0z = is2d ? 0 : sz[i] * dt, m1z = is2d ? 0 : sz[i + 1] * dt;
      const end = i === cnt - 2 ? dt : dt - 1;
      for (let step = 0; step <= end; step++) {
        const u = step * invDt;
        const u2 = u * u;
        const u3 = u2 * u;
        const h00 = 2 * u3 - 3 * u2 + 1;
        const h10 = u3 - 2 * u2 + u;
        const h01 = -2 * u3 + 3 * u2;
        const h11 = u3 - u2;
        const o = (t0 + step) * S + 3 * k;
        pos[o] = (h00 * v0x + h10 * m0x + h01 * v1x + h11 * m1x) * scaleP;
        pos[o + 1] = (h00 * v0y + h10 * m0y + h01 * v1y + h11 * m1y) * scaleP;
        if (!is2d) pos[o + 2] = (h00 * v0z + h10 * m0z + h01 * v1z + h11 * m1z) * scaleP;
      }
    }
  }

  // Optional global 2D affine motion compensation: pos[f, k] += A[f] * [x0, y0, 1]
  // Dequantize the integer-rounded affine channels within their rounding tube so the whole
  // formation never exhibits coherent staircase jitter (especially at timelapse speeds).
  if (pAff) {
    const { pos0, aff } = d;
    const x0Arr = new Float32Array(K);
    const y0Arr = new Float32Array(K);
    for (let k = 0; k < K; k++) {
      x0Arr[k] = pos0[2 * k] * invQ;
      y0Arr[k] = pos0[2 * k + 1] * invQ;
    }
    const rawChannels = Array.from({ length: 6 }, () => new Float64Array(FP));
    const acc = new Float64Array(6);
    for (let f = 0; f < FP; f++) {
      const ao = 6 * f;
      for (let m = 0; m < 6; m++) {
        acc[m] += aff[ao + m];
        rawChannels[m][f] = acc[m];
      }
    }
    const sm = smoothAffineChannels(rawChannels, [2.0, 2.0, 2.0, 2.0, 0.55, 0.55]);
    for (let f = 0; f < FP; f++) {
      const m00 = sm[0][f] * 1e-4, m01 = sm[1][f] * 1e-4;
      const m10 = sm[2][f] * 1e-4, m11 = sm[3][f] * 1e-4;
      const t0 = sm[4][f] * invQ, t1 = sm[5][f] * invQ;
      const base = f * S;
      for (let k = 0, o = base; k < K; k++, o += 3) {
        const bx = x0Arr[k];
        const by = y0Arr[k];
        pos[o] += bx * m00 + by * m10 + t0;
        pos[o + 1] += bx * m01 + by * m11 + t1;
      }
    }
  }

  // 2. Reconstruct Luma [cF * K] (in original track order)
  const vSub = new Uint8Array(cF * K);
  const { perm, luma } = d;
  if (cMode === 0) {
    for (let k = 0; k < K; k++) {
      const src = k * cF;
      for (let f = 0; f < cF; f++) vSub[f * K + k] = luma[src + f];
    }
  } else if (cMode === 1) {
    for (let k = 0; k < K; k++) {
      const src = k * cF;
      let acc = 0;
      for (let f = 0; f < cF; f++) {
        acc += luma[src + f];
        vSub[f * K + k] = acc;
      }
    }
  } else if (cMode === 2 || cMode === 4) {
    for (let s = 0; s < K; s++) {
      const k = perm[s];
      const src = s * cF;
      for (let f = 0; f < cF; f++) vSub[f * K + k] = luma[src + f];
    }
  } else if (cMode === 3) {
    for (let s = 0; s < K; s++) {
      const k = perm[s];
      const base = s * cF;
      for (let f = 0; f < cF; f++) {
        const idx = base + f;
        const byte = luma[idx >> 1];
        vSub[f * K + k] = (idx & 1) ? (byte & 15) : (byte >> 4);
      }
    }
  }

  // 3. Reconstruct Chroma palette index [cF * K] (in original track order)
  const cSub = new Uint16Array(cF * K);
  if (cMode === 4) {
    const { cDense } = d;
    for (let s = 0; s < K; s++) {
      const k = perm[s];
      const src = s * cF;
      let acc = 0;
      for (let f = 0; f < cF; f++) {
        acc += cDense[src + f];
        cSub[f * K + k] = acc;
      }
    }
  } else {
    const { cCounts, cDt, cDidx } = d;
    let evOff = 0;
    for (let k = 0; k < K; k++) {
      const evs = cCounts[k];
      if (!evs) continue;
      let t = 0;
      let cid = 0;
      let nextF = cDt[evOff];
      let nextCid = cDidx[evOff];
      evOff++;
      let remaining = evs - 1;
      for (let f = 0; f < cF; f++) {
        while (f === nextF) {
          cid = nextCid;
          if (remaining > 0) {
            t = nextF;
            nextF = t + cDt[evOff];
            nextCid = cid + cDidx[evOff];
            evOff++;
            remaining--;
          } else {
            nextF = -1;
          }
        }
        cSub[f * K + k] = cid;
      }
    }
  }

  // 4. Combine Palette + Luma LUT -> 8-bit 0xRRGGBB, upsampling colDiv > 1 linearly to exact FC frames
  const palLen = pal.length / 3;
  const palR = new Float32Array(palLen);
  const palG = new Float32Array(palLen);
  const palB = new Float32Array(palLen);
  for (let i = 0; i < palLen; i++) {
    palR[i] = pal[3 * i];
    palG[i] = pal[3 * i + 1];
    palB[i] = pal[3 * i + 2];
  }
  const scaleRgb = 255 / (63 * 63);
  const col = new Int32Array(FC * K);

  if (colDiv === 1) {
    for (let i = 0, n = FC * K; i < n; i++) {
      const vi = vSub[i];
      if (!vi) continue;
      const lv = vLut[vi] * scaleRgb;
      const cid = cSub[i];
      const r = Math.min(255, Math.round(palR[cid] * lv));
      const g = Math.min(255, Math.round(palG[cid] * lv));
      const b = Math.min(255, Math.round(palB[cid] * lv));
      col[i] = (r << 16) | (g << 8) | b;
    }
  } else {
    // Subsampled frames sit at idx_f = [0, colDiv, 2*colDiv, ..., FC-1]
    const subRgb = new Uint8Array(cF * K * 3);
    for (let i = 0, n = cF * K; i < n; i++) {
      const vi = vSub[i];
      if (!vi) continue;
      const lv = vLut[vi] * scaleRgb;
      const cid = cSub[i];
      const o = 3 * i;
      subRgb[o] = Math.min(255, Math.round(palR[cid] * lv));
      subRgb[o + 1] = Math.min(255, Math.round(palG[cid] * lv));
      subRgb[o + 2] = Math.min(255, Math.round(palB[cid] * lv));
    }
    const lastIdx = cF - 1;
    for (let i = 0; i < lastIdx; i++) {
      const f0 = i * colDiv;
      const f1 = i === lastIdx - 1 ? FC - 1 : (i + 1) * colDiv;
      const span = f1 - f0;
      const endStep = i === lastIdx - 1 ? span : span - 1;
      const base0 = i * K * 3;
      const base1 = (i + 1) * K * 3;
      for (let step = 0; step <= endStep; step++) {
        const w = step / span;
        const iw = 1 - w;
        const dstBase = (f0 + step) * K;
        for (let k = 0, o0 = base0, o1 = base1; k < K; k++, o0 += 3, o1 += 3) {
          const r = Math.round(subRgb[o0] * iw + subRgb[o1] * w);
          const g = Math.round(subRgb[o0 + 1] * iw + subRgb[o1 + 1] * w);
          const b = Math.round(subRgb[o0 + 2] * iw + subRgb[o1 + 2] * w);
          col[dstBase + k] = (r | g | b) ? ((r << 16) | (g << 8) | b) : 0;
        }
      }
    }
  }

  return {
    id: d.id,
    K,
    FP,
    FC,
    posFps,
    colFps,
    duration,
    box: d.box.map((p) => p.map((v) => v * invQ)),
    lit,
    gain: d.gain,
    pos,
    col,
    is2d,
  };
}

/** Entpackt einen Ausschnitt: pos [Bild][Spur][xyz] in Einheiten, col [Bild][Spur] als 0xRRGGBB (0 = aus). */
export function unpackClip(d) {
  if (d instanceof ArrayBuffer || ArrayBuffer.isView(d)) d = decodeFsb(d);
  if (d.fmt === 4) return unpackFsbV2(d);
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
  // Ein nachträglich gekürzter Export kann die Verstärkung des längeren Ausschnitts bewahren.
  let gain = d.gain;
  if (gain === undefined) {
    const peaks = [];
    for (let i = 0; i < col.length; i += 7) { const c = col[i]; if (c) peaks.push(Math.max((c >> 16) & 255, (c >> 8) & 255, c & 255)); }
    peaks.sort((x, y) => x - y);
    const p95 = peaks.length ? peaks[Math.floor(peaks.length * 0.95)] : 255;
    gain = Math.min(3, 255 / Math.max(40, p95));
  }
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
 * Bereitet die Zeitindizes für alle Spuren eines Ausschnitts einmal pro Abtastzeit vor.
 * Schreibt [x, y, z, r, g, b, a] nach out. Auch dunkle Spuren behalten ihre Position.
 * Die 2D-Showfolge braucht keine Z-Koordinate, die Konfiguratorbühne schon.
 */
export function createTrackSampler(clip, planar = false) {
  const { K, FP, FC, posFps, colFps, duration, pos, col, is2d } = clip, S = 3 * K;
  let time = NaN, ctime = NaN, i0, i1, i2, i3, c0At, c1At, u, w;
  // tc: eigene Lichtuhr (Ausschnittzeit für die Farben, Standard t). Die Showfolge oben verlangsamt damit nur das Blinken,
  // die Drohnen fliegen weiter nach t (scene.lightPace, show-sequence-time.mjs lightAt).
  return function sample(t, j, out, gain = clip.gain ?? 1, softLight = false, tc = t) {
    if (t !== time || tc !== ctime) {
      time = t; ctime = tc;
      const tt = Math.max(0, Math.min(duration, t));
      const fp = Math.min(FP - 1, tt * posFps), a = Math.min(FP - 2, Math.floor(fp));
      u = fp - a;
      i1 = a * S; i0 = a > 0 ? i1 - S : i1; i2 = i1 + S; i3 = a + 2 < FP ? i2 + S : i2;
      const fc = Math.min(FC - 1, Math.max(0, Math.min(duration, tc)) * colFps), c = Math.min(FC - 2, Math.floor(fc));
      w = fc - c;
      c0At = c * K; c1At = (c + 1) * K;
    }
    const p = j * 3;
    out[0] = cr(pos[i0 + p], pos[i1 + p], pos[i2 + p], pos[i3 + p], u);
    out[1] = cr(pos[i0 + p + 1], pos[i1 + p + 1], pos[i2 + p + 1], pos[i3 + p + 1], u);
    out[2] = is2d || planar ? 0 : cr(pos[i0 + p + 2], pos[i1 + p + 2], pos[i2 + p + 2], pos[i3 + p + 2], u);
    const c0 = col[c0At + j], c1 = col[c1At + j];
    if (!c0 && !c1) { out[6] = 0; return false; }
    const p0 = c0 || c1, p1 = c1 || c0;
    const r0 = p0 >> 16, g0 = (p0 >> 8) & 255, b0 = p0 & 255;
    const r1 = p1 >> 16, g1 = (p1 >> 8) & 255, b1 = p1 & 255;
    // Default: retain hard LED switches in source scenes with distinct poses.
    if (!softLight && (!c0 || !c1) && Math.max(r0, g0, b0) > 140) {
      if (c0 ? w >= 0.5 : w < 0.5) { out[6] = 0; return false; }
      lifted(r0, g0, b0, out, gain); out[6] = 1; return true;
    }
    if (!softLight && Math.abs(r0 - r1) + Math.abs(g0 - g1) + Math.abs(b0 - b1) > 260) {
      if (w < 0.5) lifted(r0, g0, b0, out, gain);
      else lifted(r1, g1, b1, out, gain);
      out[6] = 1; return true;
    }
    lifted(r0 + (r1 - r0) * w, g0 + (g1 - g0) * w, b0 + (b1 - b0) * w, out, gain);
    out[6] = !c0 ? w : !c1 ? 1 - w : 1;
    return true;
  };
}

const trackSamplers = new WeakMap();
export function sampleTrack(clip, j, t, out, gain, softLight) {
  let sample = trackSamplers.get(clip);
  if (!sample) { sample = createTrackSampler(clip); trackSamplers.set(clip, sample); }
  return sample(t, j, out, gain, softLight);
}
