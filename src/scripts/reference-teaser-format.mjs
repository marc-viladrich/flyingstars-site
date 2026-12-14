// Kompaktes Binärformat FST1 (0x46535401) für kuratierte Hero-Highlight-Teaser auf Referenzen-Karten.
// Eine einzelne .fsb-Datei (+ .fsb.br) bündelt 5–6 prägnante Einstellungen einer Show in kameranormierten
// 2D-Kartenkoordinaten (Höhe = 1), mit kubischen Hermite-Positions-Splines, optionaler globaler
// 2D-Affin-Kompensation, gemeinsamer Chroma-Palette und spärlichen 4-Bit-Gamma-Helligkeits-Events.
// Reine ES-Funktionen ohne DOM-Abhängigkeit: geteilt von Generator, Wächtertests und Browser-Player.

export const TEASER_MAGIC = 0x46535401;
export const TEASER_VERSION = 1;
export const TEASER_V_LUT = new Uint8Array([
  0, 7, 13, 22, 31, 42, 55, 69, 84, 102, 122, 144, 169, 195, 224, 255,
]);

const SWEEP_DELAY = 0.09;
const SWEEP_FADE = 0.095;

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const smooth = (x) => {
  const u = clamp(x, 0, 1);
  return u * u * (3 - 2 * u);
};

function writeUVarint(out, v) {
  let n = v >>> 0;
  while (n >= 128) {
    out.push((n & 127) | 128);
    n >>>= 7;
  }
  out.push(n);
}

function writeSVarint(out, v) {
  const i = v | 0;
  writeUVarint(out, ((i << 1) ^ (i >> 31)) >>> 0);
}

function readUVarint(bytes, state) {
  let v = 0;
  let shift = 0;
  while (true) {
    if (state.off >= bytes.length) throw new Error('Unvollständige FST1-Datei (Varint)');
    const b = bytes[state.off++];
    if (shift === 28 && b > 15) throw new Error('Ungültiger FST1-Varint');
    v |= (b & 127) << shift;
    if (b < 128) return v >>> 0;
    shift += 7;
  }
}

function readSVarint(bytes, state) {
  const u = readUVarint(bytes, state);
  return (u >>> 1) ^ -(u & 1);
}

/**
 * Kodiert eine kuratierte Teaser-Struktur in FST1-Bytes.
 * @param {{ q: number, palette: number[][], shots: Array<{
 *   durationMs: number, spacingQ: number, F: number, K: number, hasAffine: boolean,
 *   baseX?: Int16Array, baseY?: Int16Array, aff?: Int32Array,
 *   pKnots: number[][], rx: Int16Array[], ry: Int16Array[],
 *   cKnots: number[][], cids: Uint8Array[], lumas: Uint8Array[]
 * }> }} data
 */
export function encodeTeaserFsb(data) {
  const { q, palette, shots } = data;
  if (!Number.isInteger(q) || q <= 0) throw new RangeError(`Ungültiges FST1 q: ${q}`);
  if (!palette.length || palette.length > 255) throw new RangeError(`Ungültige FST1 Palette: ${palette.length}`);
  if (!shots.length) throw new RangeError('FST1 braucht mindestens eine Einstellung');

  const out = [0x46, 0x53, 0x54, TEASER_VERSION, 0];
  writeUVarint(out, q);
  writeUVarint(out, palette.length);
  for (const [r, g, b] of palette) {
    out.push(clamp(r | 0, 0, 255), clamp(g | 0, 0, 255), clamp(b | 0, 0, 255));
  }
  writeUVarint(out, shots.length);

  for (const sh of shots) {
    const { durationMs, spacingQ, F, K, hasAffine, baseX, baseY, aff, pKnots, rx, ry, cKnots, cids, lumas } = sh;
    out.push(hasAffine ? 1 : 0);
    writeUVarint(out, durationMs);
    writeUVarint(out, spacingQ);
    writeUVarint(out, F);
    writeUVarint(out, K);

    if (hasAffine) {
      let px = 0;
      for (let k = 0; k < K; k++) { writeSVarint(out, baseX[k] - px); px = baseX[k]; }
      let py = 0;
      for (let k = 0; k < K; k++) { writeSVarint(out, baseY[k] - py); py = baseY[k]; }
      for (let f = 1; f < F; f++) {
        for (let i = 0; i < 6; i++) writeSVarint(out, aff[f * 6 + i] - aff[(f - 1) * 6 + i]);
      }
    }

    for (let k = 0; k < K; k++) writeUVarint(out, pKnots[k].length);
    for (let k = 0; k < K; k++) {
      const ks = pKnots[k];
      for (let i = 1; i < ks.length - 1; i++) writeUVarint(out, ks[i] - ks[i - 1]);
    }
    if (!hasAffine) {
      let px = 0;
      for (let k = 0; k < K; k++) { writeSVarint(out, rx[k][0] - px); px = rx[k][0]; }
      let py = 0;
      for (let k = 0; k < K; k++) { writeSVarint(out, ry[k][0] - py); py = ry[k][0]; }
    }
    for (let k = 0; k < K; k++) {
      const ks = pKnots[k];
      for (let i = 1; i < ks.length; i++) {
        const pred = i === 1
          ? rx[k][ks[0]]
          : rx[k][ks[i - 1]] + Math.round(((rx[k][ks[i - 1]] - rx[k][ks[i - 2]]) * (ks[i] - ks[i - 1])) / (ks[i - 1] - ks[i - 2]));
        writeSVarint(out, rx[k][ks[i]] - pred);
      }
    }
    for (let k = 0; k < K; k++) {
      const ks = pKnots[k];
      for (let i = 1; i < ks.length; i++) {
        const pred = i === 1
          ? ry[k][ks[0]]
          : ry[k][ks[i - 1]] + Math.round(((ry[k][ks[i - 1]] - ry[k][ks[i - 2]]) * (ks[i] - ks[i - 1])) / (ks[i - 1] - ks[i - 2]));
        writeSVarint(out, ry[k][ks[i]] - pred);
      }
    }

    for (let k = 0; k < K; k++) writeUVarint(out, cKnots[k].length);
    for (let k = 0; k < K; k++) {
      const ks = cKnots[k];
      for (let i = 1; i < ks.length - 1; i++) writeUVarint(out, ks[i] - ks[i - 1]);
    }
    let pc = 0;
    for (let k = 0; k < K; k++) { const c0 = cids[k][0]; writeSVarint(out, c0 - pc); pc = c0; }
    let pl = 0;
    for (let k = 0; k < K; k++) { const l0 = lumas[k][0]; writeSVarint(out, l0 - pl); pl = l0; }
    for (let k = 0; k < K; k++) {
      const ks = cKnots[k];
      for (let i = 1; i < ks.length; i++) writeSVarint(out, cids[k][ks[i]] - cids[k][ks[i - 1]]);
    }
    for (let k = 0; k < K; k++) {
      const ks = cKnots[k];
      for (let i = 1; i < ks.length; i++) writeSVarint(out, lumas[k][ks[i]] - lumas[k][ks[i - 1]]);
    }
  }

  return new Uint8Array(out);
}

/**
 * Dekodiert eine FST1-Datei in spielbereite Shot-Puffer (normierte 2D-Positionen + 0xRRGGBB-Farben).
 */
export function decodeTeaserFsb(input) {
  const bytes = ArrayBuffer.isView(input)
    ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
    : new Uint8Array(input);
  if (bytes.length < 8) throw new Error('Unvollständige FST1-Datei');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, false) !== TEASER_MAGIC) throw new Error('Ungültiger FST1-Header');
  if (bytes[4] !== 0) throw new Error(`Unbekannte FST1-Flags: ${bytes[4]}`);

  const state = { off: 5 };
  const q = readUVarint(bytes, state);
  if (!q) throw new Error('Ungültiges FST1 q');
  const invQ = 1 / q;
  const palLen = readUVarint(bytes, state);
  if (!palLen || state.off + palLen * 3 > bytes.length) throw new Error('Unvollständige FST1-Palette');
  const palR = new Uint8Array(palLen);
  const palG = new Uint8Array(palLen);
  const palB = new Uint8Array(palLen);
  for (let i = 0; i < palLen; i++) {
    palR[i] = bytes[state.off++];
    palG[i] = bytes[state.off++];
    palB[i] = bytes[state.off++];
  }

  const shotCount = readUVarint(bytes, state);
  if (!shotCount || shotCount > 64) throw new Error('Ungültige FST1-Einstellungszahl');

  const shots = [];
  let duration = 0;
  let maxTracks = 0;

  for (let sIdx = 0; sIdx < shotCount; sIdx++) {
    if (state.off >= bytes.length) throw new Error('Unvollständige FST1-Einstellung');
    const flags = bytes[state.off++];
    const hasAffine = (flags & 1) !== 0;
    const durationMs = readUVarint(bytes, state);
    const spacingQ = readUVarint(bytes, state);
    const F = readUVarint(bytes, state);
    const K = readUVarint(bytes, state);
    if (!durationMs || F < 2 || !K || K > 4096 || F > 512) throw new Error('Ungültige FST1-Einstellungsmaße');

    let baseX = null;
    let baseY = null;
    let aff = null;
    if (hasAffine) {
      baseX = new Float32Array(K);
      baseY = new Float32Array(K);
      let acc = 0;
      for (let k = 0; k < K; k++) { acc += readSVarint(bytes, state); baseX[k] = acc; }
      acc = 0;
      for (let k = 0; k < K; k++) { acc += readSVarint(bytes, state); baseY[k] = acc; }
      aff = new Int32Array(F * 6);
      for (let f = 1; f < F; f++) {
        for (let i = 0; i < 6; i++) aff[f * 6 + i] = aff[(f - 1) * 6 + i] + readSVarint(bytes, state);
      }
    }

    const pCounts = new Uint16Array(K);
    let pDtTotal = 0;
    let pResTotal = 0;
    for (let k = 0; k < K; k++) {
      const cnt = readUVarint(bytes, state);
      if (!cnt || cnt > F) throw new Error('Ungültige FST1-Positionsknoten');
      pCounts[k] = cnt;
      if (cnt > 2) pDtTotal += cnt - 2;
      if (cnt > 1) pResTotal += cnt - 1;
    }
    const pDt = new Uint16Array(pDtTotal);
    for (let i = 0; i < pDtTotal; i++) pDt[i] = readUVarint(bytes, state);

    const pX0 = new Int32Array(K);
    const pY0 = new Int32Array(K);
    if (!hasAffine) {
      let acc = 0;
      for (let k = 0; k < K; k++) { acc += readSVarint(bytes, state); pX0[k] = acc; }
      acc = 0;
      for (let k = 0; k < K; k++) { acc += readSVarint(bytes, state); pY0[k] = acc; }
    }
    const pRxRes = new Int32Array(pResTotal);
    const pRyRes = new Int32Array(pResTotal);
    for (let i = 0; i < pResTotal; i++) pRxRes[i] = readSVarint(bytes, state);
    for (let i = 0; i < pResTotal; i++) pRyRes[i] = readSVarint(bytes, state);

    const pos = new Float32Array(F * K * 2);
    const ts = new Int32Array(F);
    const vx = new Float64Array(F);
    const vy = new Float64Array(F);
    const sx = new Float64Array(F);
    const sy = new Float64Array(F);
    let dtOff = 0;
    let resOff = 0;

    for (let k = 0; k < K; k++) {
      const cnt = pCounts[k];
      if (cnt === 1) {
        const fx = pX0[k] * invQ;
        const fy = pY0[k] * invQ;
        for (let f = 0, o = 2 * k; f < F; f++, o += 2 * K) { pos[o] = fx; pos[o + 1] = fy; }
        continue;
      }
      ts[0] = 0;
      for (let i = 1; i < cnt - 1; i++) ts[i] = ts[i - 1] + pDt[dtOff++];
      ts[cnt - 1] = F - 1;

      vx[0] = pX0[k];
      vy[0] = pY0[k];
      for (let i = 1; i < cnt; i++) {
        let px;
        let py;
        if (i === 1) {
          px = vx[0];
          py = vy[0];
        } else {
          const dtPrev = ts[i - 1] - ts[i - 2];
          const dtCur = ts[i] - ts[i - 1];
          px = vx[i - 1] + Math.round(((vx[i - 1] - vx[i - 2]) * dtCur) / dtPrev);
          py = vy[i - 1] + Math.round(((vy[i - 1] - vy[i - 2]) * dtCur) / dtPrev);
        }
        vx[i] = px + pRxRes[resOff];
        vy[i] = py + pRyRes[resOff];
        resOff++;
      }

      if (cnt === 2) {
        const invDt = 1 / Math.max(1, ts[1] - ts[0]);
        sx[0] = sx[1] = (vx[1] - vx[0]) * invDt;
        sy[0] = sy[1] = (vy[1] - vy[0]) * invDt;
      } else {
        const d0 = ts[1] - ts[0];
        sx[0] = (vx[1] - vx[0]) / d0;
        sy[0] = (vy[1] - vy[0]) / d0;
        const dn = ts[cnt - 1] - ts[cnt - 2];
        sx[cnt - 1] = (vx[cnt - 1] - vx[cnt - 2]) / dn;
        sy[cnt - 1] = (vy[cnt - 1] - vy[cnt - 2]) / dn;
        for (let i = 1; i < cnt - 1; i++) {
          const dt0 = ts[i] - ts[i - 1];
          const dt1 = ts[i + 1] - ts[i];
          const invW = 1 / (dt0 + dt1);
          sx[i] = (dt1 * ((vx[i] - vx[i - 1]) / dt0) + dt0 * ((vx[i + 1] - vx[i]) / dt1)) * invW;
          sy[i] = (dt1 * ((vy[i] - vy[i - 1]) / dt0) + dt0 * ((vy[i + 1] - vy[i]) / dt1)) * invW;
        }
      }

      for (let i = 0; i < cnt - 1; i++) {
        const t0 = ts[i];
        const t1 = ts[i + 1];
        const dt = t1 - t0;
        if (dt <= 0 || t1 >= F) throw new Error('Ungültige FST1-Knotenzeit');
        const invDt = 1 / dt;
        const v0x = vx[i];
        const v1x = vx[i + 1];
        const m0x = sx[i] * dt;
        const m1x = sx[i + 1] * dt;
        const v0y = vy[i];
        const v1y = vy[i + 1];
        const m0y = sy[i] * dt;
        const m1y = sy[i + 1] * dt;
        const end = i === cnt - 2 ? dt : dt - 1;
        for (let step = 0; step <= end; step++) {
          const u = step * invDt;
          const u2 = u * u;
          const u3 = u2 * u;
          const h00 = 2 * u3 - 3 * u2 + 1;
          const h10 = u3 - 2 * u2 + u;
          const h01 = -2 * u3 + 3 * u2;
          const h11 = u3 - u2;
          const o = ((t0 + step) * K + k) * 2;
          pos[o] = (h00 * v0x + h10 * m0x + h01 * v1x + h11 * m1x) * invQ;
          pos[o + 1] = (h00 * v0y + h10 * m0y + h01 * v1y + h11 * m1y) * invQ;
        }
      }
    }

    if (hasAffine) {
      for (let f = 0; f < F; f++) {
        const ao = f * 6;
        const m00 = 1 + aff[ao] * 1e-4;
        const m01 = aff[ao + 1] * 1e-4;
        const m10 = aff[ao + 2] * 1e-4;
        const m11 = 1 + aff[ao + 3] * 1e-4;
        const tx = aff[ao + 4];
        const ty = aff[ao + 5];
        const base = f * K * 2;
        for (let k = 0, o = base; k < K; k++, o += 2) {
          const bx = baseX[k];
          const by = baseY[k];
          pos[o] += (bx * m00 + by * m10 + tx) * invQ;
          pos[o + 1] += (bx * m01 + by * m11 + ty) * invQ;
        }
      }
    }

    // Farben und Helligkeit rekonstruieren
    const cCounts = new Uint16Array(K);
    let cDtTotal = 0;
    let cEvTotal = 0;
    for (let k = 0; k < K; k++) {
      const cnt = readUVarint(bytes, state);
      if (!cnt || cnt > F) throw new Error('Ungültige FST1-Farbknoten');
      cCounts[k] = cnt;
      if (cnt > 2) cDtTotal += cnt - 2;
      if (cnt > 1) cEvTotal += cnt - 1;
    }
    const cDt = new Uint16Array(cDtTotal);
    for (let i = 0; i < cDtTotal; i++) cDt[i] = readUVarint(bytes, state);

    const cCid0 = new Int32Array(K);
    const cLum0 = new Int32Array(K);
    let acc = 0;
    for (let k = 0; k < K; k++) { acc += readSVarint(bytes, state); cCid0[k] = acc; }
    acc = 0;
    for (let k = 0; k < K; k++) { acc += readSVarint(bytes, state); cLum0[k] = acc; }

    const cDcid = new Int32Array(cEvTotal);
    const cDlum = new Int32Array(cEvTotal);
    for (let i = 0; i < cEvTotal; i++) cDcid[i] = readSVarint(bytes, state);
    for (let i = 0; i < cEvTotal; i++) cDlum[i] = readSVarint(bytes, state);

    const col = new Int32Array(F * K);
    const packRgb = (cid, lum) => {
      const lv = TEASER_V_LUT[clamp(lum, 0, 15)];
      if (!lv) return 0;
      const idx = clamp(cid, 0, palLen - 1);
      const r = (palR[idx] * lv + 127) >> 8;
      const g = (palG[idx] * lv + 127) >> 8;
      const b = (palB[idx] * lv + 127) >> 8;
      return (r << 16) | (g << 8) | b;
    };

    let cDtOff = 0;
    let cEvOff = 0;
    const cTs = new Int32Array(F);
    const cIds = new Int32Array(F);
    const cLums = new Int32Array(F);

    for (let k = 0; k < K; k++) {
      const cnt = cCounts[k];
      if (cnt === 1) {
        const packed = packRgb(cCid0[k], cLum0[k]);
        for (let f = 0; f < F; f++) col[f * K + k] = packed;
        continue;
      }
      cTs[0] = 0;
      for (let i = 1; i < cnt - 1; i++) cTs[i] = cTs[i - 1] + cDt[cDtOff++];
      cTs[cnt - 1] = F - 1;
      cIds[0] = cCid0[k];
      cLums[0] = cLum0[k];
      for (let i = 1; i < cnt; i++) {
        cIds[i] = cIds[i - 1] + cDcid[cEvOff];
        cLums[i] = cLums[i - 1] + cDlum[cEvOff];
        cEvOff++;
      }
      for (let i = 0; i < cnt - 1; i++) {
        const t0 = cTs[i];
        const t1 = cTs[i + 1];
        const dt = t1 - t0;
        if (dt <= 0 || t1 >= F) throw new Error('Ungültige FST1-Farbzeit');
        const end = i === cnt - 2 ? dt : dt - 1;
        const id0 = cIds[i];
        const id1 = cIds[i + 1];
        const l0 = cLums[i];
        const l1 = cLums[i + 1];
        for (let step = 0; step <= end; step++) {
          const u = step / dt;
          const lum = Math.round(l0 + (l1 - l0) * u);
          const cid = l0 === 0 ? id1 : l1 === 0 ? id0 : (u < 0.5 ? id0 : id1);
          col[(t0 + step) * K + k] = packRgb(cid, lum);
        }
      }
    }

    const seconds = durationMs / 1000;
    const start = duration;
    duration += seconds;
    if (K > maxTracks) maxTracks = K;
    shots.push({
      start,
      end: duration,
      seconds,
      spacing: spacingQ / 10000,
      F,
      K,
      pos,
      col,
    });
  }

  if (state.off !== bytes.length) {
    throw new Error(`FST1-Streamlänge stimmt nicht (${state.off} != ${bytes.length})`);
  }

  return { duration, maxTracks, shots };
}

const cr = (p0, p1, p2, p3, u) => {
  const u2 = u * u;
  const u3 = u2 * u;
  return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (3 * p1 - p0 - 3 * p2 + p3) * u3);
};

/**
 * Tastet ein Einzelbild bei Abspielzeit t in out [x, y, r, g, b, a] × K ab, inklusive
 * Catmull-Rom-Zwischenbild und diagonaler Schnittwelle (wie show-reel-sweep.mjs).
 */
export function sampleTeaserFrame(teaser, time, out, sweep = true) {
  const t = ((time % teaser.duration) + teaser.duration) % teaser.duration;
  let shotIndex = 0;
  for (let i = 0; i < teaser.shots.length; i++) {
    if (t < teaser.shots[i].end) { shotIndex = i; break; }
  }
  const shot = teaser.shots[shotIndex];
  const elapsed = t - shot.start;
  const left = shot.end - t;
  const progress = clamp(elapsed / shot.seconds, 0, 1);

  const { F, K, pos, col } = shot;
  const fp = progress * (F - 1);
  const a = Math.min(F - 2, Math.floor(fp));
  const u = fp - a;
  const S = K * 2;
  const i1 = a * S;
  const i0 = a > 0 ? i1 - S : i1;
  const i2 = i1 + S;
  const i3 = a + 2 < F ? i2 + S : i2;
  const c0Base = a * K;
  const c1Base = (a + 1) * K;
  const doSweep = sweep && Math.min(elapsed, left) < SWEEP_DELAY + SWEEP_FADE;
  const entering = elapsed < left;

  for (let k = 0, o = 0; k < K; k++, o += 6) {
    const p = k * 2;
    const x = cr(pos[i0 + p], pos[i1 + p], pos[i2 + p], pos[i3 + p], u);
    const y = cr(pos[i0 + p + 1], pos[i1 + p + 1], pos[i2 + p + 1], pos[i3 + p + 1], u);
    out[o] = x;
    out[o + 1] = y;

    const c0 = col[c0Base + k];
    const c1 = col[c1Base + k];
    if (!c0 && !c1) { out[o + 5] = 0; continue; }

    const p0 = c0 || c1;
    const p1 = c1 || c0;
    const r0 = p0 >> 16;
    const g0 = (p0 >> 8) & 255;
    const b0 = p0 & 255;
    const r1 = p1 >> 16;
    const g1 = (p1 >> 8) & 255;
    const b1 = p1 & 255;
    let alpha;
    if ((!c0 || !c1) && Math.max(r0, g0, b0) > 140) {
      if (c0 ? u >= 0.5 : u < 0.5) { out[o + 5] = 0; continue; }
      out[o + 2] = r0;
      out[o + 3] = g0;
      out[o + 4] = b0;
      alpha = 1;
    } else if (Math.abs(r0 - r1) + Math.abs(g0 - g1) + Math.abs(b0 - b1) > 260) {
      if (u < 0.5) { out[o + 2] = r0; out[o + 3] = g0; out[o + 4] = b0; }
      else { out[o + 2] = r1; out[o + 3] = g1; out[o + 4] = b1; }
      alpha = 1;
    } else {
      out[o + 2] = r0 + (r1 - r0) * u;
      out[o + 3] = g0 + (g1 - g0) * u;
      out[o + 4] = b0 + (b1 - b0) * u;
      alpha = !c0 ? u : !c1 ? 1 - u : 1;
    }

    if (doSweep && alpha > 0) {
      // Normierte Kartenkoordinaten (16:9 Breite ≈ 1.778): diagonale Welle wie show-reel-sweep.mjs
      const phase = clamp(0.5 + x * 0.5625 - y * 0.32, 0, 1);
      alpha *= entering
        ? smooth((elapsed - SWEEP_DELAY * phase) / SWEEP_FADE)
        : smooth((left - SWEEP_DELAY * (1 - phase)) / SWEEP_FADE);
    }
    out[o + 5] = alpha;
  }

  return { shotIndex, progress, count: K, spacing: shot.spacing };
}
