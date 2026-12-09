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
  // 07.12.2026: Showfolgen zum Highlight-Reel gekürzt (Bokkenrijders, Frühlingsfest), seitdem 129 Clips
  assert.ok(checked >= 125, `zu wenige Clips geprüft: ${checked}`);
});

const CLIPS_ROOT = new URL('../public/media/szenen/showclips/', import.meta.url);

test('jeder 3D-Showclip (Konfigurator / Formular) nutzt FSB v2 (dims: 3) mit bytegenauer .fsb.br-Kopie', () => {
  const files = readdirSync(CLIPS_ROOT).filter((name) => name.endsWith('.fsb')).sort();
  assert.ok(files.length >= 20, `zu wenige Showclips gefunden: ${files.length}`);
  for (const file of files) {
    const fsbBytes = readFileSync(new URL(file, CLIPS_ROOT));
    const brBytes = readFileSync(new URL(`${file}.br`, CLIPS_ROOT));
    assert.ok(brotliDecompressSync(brBytes).equals(fsbBytes), `${file}: .fsb.br stimmt nicht bytegenau mit .fsb überein`);

    const decoded = decodeFsb(fsbBytes);
    assert.equal(decoded.fmt, 4, `${file}: erwarte FSB v2 (fmt: 4)`);
    assert.equal(decoded.dims, 3, `${file}: erwarte dims: 3`);
    assert.throws(() => decodeFsb(fsbBytes.subarray(0, -1)), /FSB/);

    const clip = unpackClip(decoded);
    assert.equal(clip.is2d, false, `${file}: 3D-Showclip darf nicht is2d sein`);
    assert.ok(Number.isFinite(clip.gain) && clip.gain > 0 && clip.gain <= 3);

    const out = new Float32Array(7);
    let hasZ = false;
    for (let j = 0; j < clip.K; j += Math.max(1, Math.floor(clip.K / 20))) {
      sampleTrack(clip, j, clip.duration * 0.5, out);
      assert.ok(Number.isFinite(out[0]) && Number.isFinite(out[1]) && Number.isFinite(out[2]), `${file}: ungültige 3D-Position`);
      if (Math.abs(out[2]) > 0.01) hasZ = true;
    }
    assert.ok(hasZ, `${file}: erwarte echte 3D-Tiefe (z != 0)`);
  }
});
