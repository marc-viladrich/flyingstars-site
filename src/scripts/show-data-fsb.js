// FSB v1 (0x46534201): "FSB\x01", drei uint32 LE (Headerbytes, Positionswerte, Farbwerte), UTF-8-JSON, p/c Zigzag-Varints.
// FSB v2 (0x46534202): "FSB\x02", uint32 LE (Headerbytes), UTF-8-JSON (fmt: 4), gefolgt von kompakten Spline-Positions-
// und Chroma/Luma-Farbstreams (2D-Fallstudien und 3D-Showclips, ausgelegt für Brotli-11 / HTTP-Kompression).
const PREFIX_V1 = 16;
const PREFIX_V2 = 8;
const MAGIC_V1 = 0x46534201;
const MAGIC_V2 = 0x46534202;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function readUVarints(bytes, state, count) {
  const out = new Uint32Array(count);
  let off = state.off;
  for (let i = 0; i < count; i++) {
    let b = bytes[off++];
    let v = b & 127;
    for (let shift = 7; b >= 128; shift += 7) {
      b = bytes[off++];
      if (shift === 28 && b > 15) throw new Error('Ungültiger FSB-Varint');
      v |= (b & 127) << shift;
    }
    out[i] = v >>> 0;
  }
  state.off = off;
  return out;
}

function readSVarints(bytes, state, count) {
  const out = new Int32Array(count);
  let off = state.off;
  for (let i = 0; i < count; i++) {
    let b = bytes[off++];
    let v = b & 127;
    for (let shift = 7; b >= 128; shift += 7) {
      b = bytes[off++];
      if (shift === 28 && b > 15) throw new Error('Ungültiger FSB-Varint');
      v |= (b & 127) << shift;
    }
    out[i] = (v >>> 1) ^ -(v & 1);
  }
  state.off = off;
  return out;
}

function decodeFsbV2(bytes, view) {
  if (bytes.length < PREFIX_V2) throw new Error('Unvollständige FSB-v2-Datei');
  const hlen = view.getUint32(4, true);
  const end = PREFIX_V2 + hlen;
  if (end > bytes.length) throw new Error('Unvollständiger FSB-v2-Header');
  const header = JSON.parse(decoder.decode(bytes.subarray(PREFIX_V2, end)));
  const K = header.tracks;
  const FP = header.FP;
  const cF = header.cF;
  const cMode = header.cMode;
  const state = { off: end };

  let pos0 = null;
  let aff = null;
  if (header.pAff) {
    pos0 = readSVarints(bytes, state, 2 * K);
    aff = readSVarints(bytes, state, 6 * FP);
  }

  const pCounts = readUVarints(bytes, state, K);
  let dtLen = 0;
  let resLen = 0;
  for (let k = 0; k < K; k++) {
    const cnt = pCounts[k];
    if (cnt > 2) dtLen += cnt - 2;
    if (cnt > 1) resLen += cnt - 1;
  }
  const dims = header.dims === 3 ? 3 : 2;
  const pDt = readUVarints(bytes, state, dtLen);
  const pRx0 = readSVarints(bytes, state, K);
  const pRy0 = readSVarints(bytes, state, K);
  const pRz0 = dims === 3 ? readSVarints(bytes, state, K) : null;
  const pRxRes = readSVarints(bytes, state, resLen);
  const pRyRes = readSVarints(bytes, state, resLen);
  const pRzRes = dims === 3 ? readSVarints(bytes, state, resLen) : null;

  let perm = null;
  if (cMode >= 2) {
    const dPerm = readSVarints(bytes, state, K);
    perm = new Int32Array(K);
    let acc = 0;
    for (let k = 0; k < K; k++) {
      acc += dPerm[k];
      perm[k] = acc;
    }
  }

  let cCounts = null;
  let cDt = null;
  let cDidx = null;
  let cDense = null;
  if (cMode === 4) {
    const len = K * cF;
    if (state.off + len > bytes.length) throw new Error('Unvollständiger FSB-v2-Farbstream');
    cDense = new Int8Array(bytes.buffer, bytes.byteOffset + state.off, len);
    state.off += len;
  } else {
    cCounts = readUVarints(bytes, state, K);
    let evTotal = 0;
    for (let k = 0; k < K; k++) evTotal += cCounts[k];
    cDt = readUVarints(bytes, state, evTotal);
    cDidx = readSVarints(bytes, state, evTotal);
  }

  const lumaLen = cMode === 3 ? ((K * cF + 1) >> 1) : K * cF;
  if (state.off + lumaLen > bytes.length) throw new Error('Unvollständiger FSB-v2-Helligkeitsstream');
  const luma = cMode === 1
    ? new Int8Array(bytes.buffer, bytes.byteOffset + state.off, lumaLen)
    : bytes.subarray(state.off, state.off + lumaLen);
  state.off += lumaLen;

  if (state.off !== bytes.length) throw new Error(`FSB-v2-Streamlänge stimmt nicht (${state.off} != ${bytes.length})`);
  return { ...header, v: 2, dims, pos0, aff, pCounts, pDt, pRx0, pRy0, pRz0, pRxRes, pRyRes, pRzRes, perm, cCounts, cDt, cDidx, cDense, luma };
}

export function decodeFsb(input) {
  const bytes = ArrayBuffer.isView(input)
    ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
    : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < PREFIX_V2) throw new Error('Ungültiger FSB-Header oder unbekannte FSB-Version');
  const magic = view.getUint32(0);
  if (magic === MAGIC_V2) return decodeFsbV2(bytes, view);
  if (bytes.length < PREFIX_V1 || magic !== MAGIC_V1) {
    throw new Error('Ungültiger FSB-Header oder unbekannte FSB-Version');
  }
  const end = PREFIX_V1 + view.getUint32(4, true);
  const positions = view.getUint32(8, true);
  const colours = view.getUint32(12, true);
  if (end + positions + colours > bytes.length) throw new Error('Unvollständige FSB-Datei');
  const header = JSON.parse(decoder.decode(bytes.subarray(PREFIX_V1, end)));

  const state = { off: end };
  const p = readSVarints(bytes, state, positions);
  const c = readSVarints(bytes, state, colours);
  if (state.off !== bytes.length) throw new Error('FSB-Streamlänge stimmt nicht');
  return { ...header, p, c };
}

export function encodeFsb({ p, c, ...header }) {
  const json = encoder.encode(JSON.stringify(header));
  const bytes = new Uint8Array(PREFIX_V1 + json.length + 5 * (p.length + c.length));
  const view = new DataView(bytes.buffer);
  view.setUint32(0, MAGIC_V1);
  view.setUint32(4, json.length, true);
  view.setUint32(8, p.length, true);
  view.setUint32(12, c.length, true);
  bytes.set(json, PREFIX_V1);

  let offset = PREFIX_V1 + json.length;
  for (const stream of [p, c]) {
    for (const value of stream) {
      if ((value | 0) !== value || Object.is(value, -0)) {
        throw new RangeError(`FSB braucht signed int32, gefunden: ${value}`);
      }
      let zigzag = ((value << 1) ^ (value >> 31)) >>> 0;
      while (zigzag >= 128) {
        bytes[offset++] = (zigzag & 127) | 128;
        zigzag >>>= 7;
      }
      bytes[offset++] = zigzag;
    }
  }
  return bytes.subarray(0, offset);
}
