// FSB v1: "FSB", Versionsbyte, drei uint32 LE (Headerbytes, Positionswerte, Farbwerte).
// Danach UTF-8-JSON ohne p/c, gefolgt von p und c als Zigzag-Varints (signed int32).
const PREFIX = 16;
const MAGIC_VERSION = 0x46534201;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function decodeFsb(input) {
  const bytes = ArrayBuffer.isView(input)
    ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
    : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < PREFIX || view.getUint32(0) !== MAGIC_VERSION) {
    throw new Error('Ungültiger FSB-Header oder unbekannte FSB-Version');
  }
  const end = PREFIX + view.getUint32(4, true);
  const positions = view.getUint32(8, true);
  const colours = view.getUint32(12, true);
  if (end + positions + colours > bytes.length) throw new Error('Unvollständige FSB-Datei');
  const header = JSON.parse(decoder.decode(bytes.subarray(PREFIX, end)));

  let offset = end;
  function readStream(count) {
    const values = new Int32Array(count);
    for (let i = 0; i < count; i++) {
      let byte = bytes[offset++];
      let value = byte & 127;
      for (let shift = 7; byte >= 128; shift += 7) {
        byte = bytes[offset++];
        if (shift === 28 && byte > 15) throw new Error('Ungültiger FSB-Varint');
        value |= (byte & 127) << shift;
      }
      values[i] = (value >>> 1) ^ -(value & 1);
    }
    return values;
  }
  const p = readStream(positions);
  const c = readStream(colours);
  if (offset !== bytes.length) throw new Error('FSB-Streamlänge stimmt nicht');
  return { ...header, p, c };
}

export function encodeFsb({ p, c, ...header }) {
  const json = encoder.encode(JSON.stringify(header));
  const bytes = new Uint8Array(PREFIX + json.length + 5 * (p.length + c.length));
  const view = new DataView(bytes.buffer);
  view.setUint32(0, MAGIC_VERSION);
  view.setUint32(4, json.length, true);
  view.setUint32(8, p.length, true);
  view.setUint32(12, c.length, true);
  bytes.set(json, PREFIX);

  let offset = PREFIX + json.length;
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
