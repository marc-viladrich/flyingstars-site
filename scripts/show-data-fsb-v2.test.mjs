// FSB v2 + Brotli-11 Wächtertests (Aufruf: node --test scripts/show-data-fsb-v2.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { decodeFsb } from '../src/scripts/show-data-fsb.js';
import { unpackClip, sampleTrack } from '../src/scripts/show-data.js';

const ROOT = new URL('../public/media/projekte/', import.meta.url);

test('jede FSB-v2-Datei hat eine bytegenau passende Brotli-11-Kopie (.fsb.br) und entpackt fehlerfrei', () => {
  let checked = 0;
  for (const slug of readdirSync(ROOT)) {
    const idxUrl = new URL(`${slug}/showfolge.json`, ROOT);
    if (!existsSync(idxUrl)) continue;
    const { tracks, scenes } = JSON.parse(readFileSync(idxUrl, 'utf8'));
    for (const { id } of scenes) {
      const fsbBytes = readFileSync(new URL(`${slug}/showfolge/${id}.fsb`, ROOT));
      const brBytes = readFileSync(new URL(`${slug}/showfolge/${id}.fsb.br`, ROOT));
      const decompressed = brotliDecompressSync(brBytes);
      assert.ok(decompressed.equals(fsbBytes), `${slug}/${id}: .fsb.br stimmt nicht bytegenau mit .fsb überein`);

      const decoded = decodeFsb(fsbBytes);
      assert.equal(decoded.fmt, 4, `${slug}/${id}: erwarte FSB v2 (fmt: 4)`);
      assert.equal(decoded.tracks, tracks, `${slug}/${id}: Spurzahl`);
      assert.throws(() => decodeFsb(fsbBytes.subarray(0, -1)), /FSB/);

      const clip = unpackClip(decoded);
      assert.equal(clip.K, tracks);
      assert.equal(clip.is2d, true);
      assert.ok(Number.isFinite(clip.gain) && clip.gain > 0 && clip.gain <= 3);

      const out = new Float32Array(7);
      for (const t of [0, clip.duration * 0.5, clip.duration]) {
        sampleTrack(clip, 0, t, out);
        assert.ok(Number.isFinite(out[0]) && Number.isFinite(out[1]), `${slug}/${id}: ungültige Position bei t=${t}`);
      }
      checked++;
    }
  }
  assert.ok(checked >= 130, `zu wenige Clips geprüft: ${checked}`);
});
