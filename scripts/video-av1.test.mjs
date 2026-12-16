import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { videoAv1, av1Variant } from '../src/lib/videos.ts';
import { caseHeroSources } from '../src/lib/case-hero-videos.ts';
import { createPlayback, resolveVideoSource } from '../src/scripts/video-controller.ts';

const root = new URL('../', import.meta.url);

function boxes(bytes) {
  const result = [];
  for (let offset = 0; offset < bytes.length;) {
    const size = bytes.readUInt32BE(offset);
    assert.ok(size >= 8 && offset + size <= bytes.length, 'valid MP4 atom');
    result.push({ type: bytes.toString('ascii', offset + 4, offset + 8), data: bytes.subarray(offset + 8, offset + size) });
    offset += size;
  }
  return result;
}
const child = (box, type) => boxes(box.data).find((entry) => entry.type === type);

test('jede AV1-Datei existiert als stumme Faststart-MP4, hat einen H.264-Partner und steht in _headers und .htaccess', () => {
  const headers = readFileSync(new URL('public/_headers', root), 'utf8');
  const htaccess = readFileSync(new URL('public/.htaccess', root), 'utf8');
  const diskAv1 = readdirSync(new URL('public/media/video/', root))
    .filter((name) => /-av1-/.test(name) && name.endsWith('.mp4'))
    .map((name) => `/media/video/${name}`)
    .sort();
  const registeredAv1 = Object.values(videoAv1).map((v) => v.src).sort();
  assert.ok(registeredAv1.length > 0, 'mindestens eine AV1-Datei registriert');
  assert.deepEqual(diskAv1, registeredAv1, 'genau die registrierten AV1-Dateien liegen in public/media/video/');

  for (const [h264Path, variant] of Object.entries(videoAv1)) {
    const h264Bytes = readFileSync(new URL(`public${h264Path}`, root));
    const av1Bytes = readFileSync(new URL(`public${variant.src}`, root));
    assert.ok(h264Bytes.length > 0, `${h264Path}: H.264-Partner fehlt`);
    assert.ok(av1Bytes.length < h264Bytes.length, `${variant.src}: AV1 muss kleiner als H.264 sein`);
    assert.match(variant.contentType, /^video\/mp4; codecs="av01\.0\.\d{2}M\.08"$/, variant.src);

    // Faststart + eine stumme AV1-Videospur
    const atoms = boxes(av1Bytes);
    assert.ok(atoms.findIndex((b) => b.type === 'moov') < atoms.findIndex((b) => b.type === 'mdat'), `${variant.src}: Faststart`);
    const tracks = boxes(atoms.find((b) => b.type === 'moov').data).filter((b) => b.type === 'trak');
    assert.equal(tracks.length, 1, `${variant.src}: genau eine Spur`);
    const media = child(tracks[0], 'mdia');
    assert.equal(child(media, 'hdlr').data.toString('ascii', 8, 12), 'vide', `${variant.src}: keine Audiospur`);
    const stsd = child(child(child(media, 'minf'), 'stbl'), 'stsd');
    assert.equal(stsd.data.toString('ascii', 12, 16), 'av01', `${variant.src}: Codec av01`);

    // public/_headers mit exakter Bytelänge + immutable, no-transform
    const block = headers.split('\n\n').find((b) => b.split('\n')[0] === variant.src);
    assert.ok(block, `${variant.src}: Regel in public/_headers fehlt`);
    assert.ok(block.includes(`Content-Length: ${av1Bytes.length}\n`), `${variant.src}: Content-Length stimmt`);
    assert.match(block, /Cache-Control: public, max-age=31536000, immutable, no-transform/, variant.src);

    // public/.htaccess enthält den Pfad in der immutable, no-transform Regel
    const escaped = variant.src.replaceAll('.', '\\.');
    assert.ok(htaccess.includes(escaped), `${variant.src}: Eintrag in public/.htaccess fehlt`);
  }
});

test('AV1-Auswahl nutzt MediaCapabilities und fällt bei Ablehnung oder Wiedergabefehler auf H.264 zurück', async () => {
  const h264 = '/media/video/ford-v1.mp4';
  const av1 = av1Variant(h264);
  assert.ok(av1);

  // Positive Decoder-Meldung (auch Software-dav1d mit smooth:true) -> AV1 mit H.264-Fallback
  const yes = await resolveVideoSource(h264, av1, {
    decodingInfo: async () => ({ supported: true, smooth: true, powerEfficient: false }),
  });
  assert.deepEqual(yes, { src: av1.src, fallback: h264 });

  // Safari 18.6 M1 / fehlende oder ruckelnde Unterstützung -> direkt H.264
  for (const caps of [
    undefined,
    { decodingInfo: async () => ({ supported: false, smooth: false, powerEfficient: false }) },
    { decodingInfo: async () => ({ supported: true, smooth: false, powerEfficient: true }) },
    { decodingInfo: async () => { throw new Error('boom'); } },
  ]) {
    assert.equal(await resolveVideoSource(h264, av1, caps), h264);
  }

  // Case-Hero-Quellen tragen ihre AV1-Partner
  const fordHero = caseHeroSources(h264);
  assert.ok(fordHero.every((s) => s.preferred?.src.includes('-av1-')));

  // Laufzeitfehler auf AV1 schaltet automatisch auf H.264 um
  const tick = () => new Promise((r) => setImmediate(r));
  class MockVideo extends EventTarget {
    src = '';
    plays = 0;
    pauses = 0;
    removed = 0;
    loads = 0;
    play() {
      this.plays++;
      if (this.src === av1.src) {
        const err = new Error('AV1 decode failed');
        err.name = 'NotSupportedError';
        return Promise.reject(err);
      }
      return Promise.resolve();
    }
    pause() { this.pauses++; }
    removeAttribute(name) { if (name === 'src') { this.src = ''; this.removed++; } }
    load() { this.loads++; }
  }
  const v = new MockVideo();
  const states = [];
  let errors = 0;
  const player = createPlayback(v, {
    source: () => ({ src: av1.src, fallback: h264 }),
    onState: (on) => states.push(on),
    onError: () => errors++,
  });
  player.update(true);
  await tick();
  await tick();
  assert.equal(v.src, h264);
  assert.equal(errors, 0);
  assert.equal(states.at(-1), true);
  player.dispose();
});
