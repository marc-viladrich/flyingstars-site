// Lokale, netzunabhängige Schnittabnahme mit dem echten Showfolge-Player.
// Die zusätzlichen Bedienelemente und Schnittlisten gehen nicht in das Site-Bundle.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync, gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { cuts, selection, reelCards, withHeroCut } from '../../../src/content/show-reels.mjs';
import { highlightReel } from '../../../src/scripts/show-sequence-direction.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const read = path => readFileSync(root + path, 'utf8');
const dir = 'tools/showfolge-takt/reels/';
const projects = new Map();
for (const name of readdirSync(root + 'src/content/projects').filter(x => x.endsWith('.md'))) {
  const { showcase } = JSON.parse(read('src/content/projects/' + name).split('---')[1]);
  const src = showcase?.sequence?.src;
  if (src) projects.set(src.split('/').at(-2), { src, titles: showcase.setlist.at(-1).items.map(x=>x.value) });
}
assert.deepEqual(new Set(Object.keys(cuts)), new Set(projects.keys()));
const assets = {}, shows = [];
for (const slug in cuts) {
  const { src, titles } = projects.get(slug);
  const index = withHeroCut(src, JSON.parse(read('public' + src)));
  const { label, reel } = selection(slug, index);
  const scenes = reelCards(index, titles);
  assert.ok(scenes.every(s => s.title));
  const { duration } = highlightReel({ reel }, scenes);
  let bytes = 0;
  for (const scene of index.scenes.filter(s=>!s.storyOnly)) {
    const file = src.replace('.json', '/' + scene.id + '.fsb');
    const br = readFileSync(root + 'public' + file + '.br');
    const raw = brotliDecompressSync(br);
    assert.ok(raw.equals(readFileSync(root + 'public' + file)) && raw.readUInt32BE() === 0x46534202, file);
    if (scenes.some(s => s.id === scene.id)) bytes += br.length;
    // file:// hat kein Content-Encoding. Nur für diese Einzeldatei verlustfrei
    // umhüllen, damit auch Browser ohne DecompressionStream('brotli') laufen.
    assets[file] = gzipSync(raw).toString('base64');
  }
  console.log(label, reel.length, duration.toFixed(2), bytes);
  shows.push({ src, label, index, titles, reel, scenes, duration });
}

// Kleine Inspektionsschnittstelle ausschließlich im Offline-Bundle. Bei Änderungen
// am Player bricht die Erzeugung ab, statt eine abweichende Vorschau zu liefern.
let source = read('src/scripts/show-sequence.js');
function adapt(marker, replacement) {
  assert.equal(source.split(marker).length, 2, marker);
  source = source.replace(marker, () => replacement);
}
adapt('const reduce = () => Boolean(reduceQuery?.matches);', 'const reduce = () => false;');
adapt('const index = await loadIndex(src),', 'const index = canvas.index,');
// Die kurze Fassung nutzt die geschnittene Uhr und braucht keine Standzeitanalyse.
adapt('index.maxCachedClips, gaps ?? []', 'index.maxCachedClips, highlights ? null : (gaps ?? [])');
adapt('new IntersectionObserver(([e])', 'const observer = new IntersectionObserver(([e])');
adapt('}, { threshold: 0.1 }).observe(canvas);', '}, { threshold: 0.1 }); observer.observe(canvas);');
adapt("if ('ResizeObserver' in window) new ResizeObserver", 'const resizeWatch = new ResizeObserver');
adapt('  }).observe(canvas);','  }); resizeWatch.observe(canvas);');
adapt('renderer.draw(output, cw, ch,', 'canvas.report(reelTime); renderer.draw(output, cw, ch,');
adapt('    scenes, cardOf, go, groupEnd,', `
    scenes, cardOf, go, groupEnd,
    async prepare() {
      if (!reel) return;
      for (let i=0; i<N; i++) await get(i);
    },
    seek(t) {
      stepReel(t); glide(0); lit.set(M); draw();
    },
    dispose() {
      active=false; run(); observer.disconnect(); resizeWatch.disconnect();
      document.removeEventListener('visibilitychange',run);
      document.removeEventListener('flyingstars:motion-change',run);
      ready.clear(); clips.clear();
      if (renderer.webgl) canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
    },`);
const bundle = await build({
  entryPoints: [root + dir + 'vorschau.mjs'], bundle: true, minify: true, write: false,
  format: 'iife', platform: 'browser', define: { 'import.meta.url': '""', Worker:'undefined' },
  plugins: [{ name:'review', setup(b) {
    b.onLoad({filter:/show-sequence\.js$/}, () => ({contents:source+'\nexport {createPlayer};'}));
  }}],
});
const html = read(dir + 'vorschau.html')
  .replace('/*DATEN*/', () => JSON.stringify({assets,shows}).replaceAll('<','\\u003c'))
  .replace('/*PLAYER*/', () => bundle.outputFiles[0].text);
writeFileSync(process.argv[2] ?? root + '../FlyingStars-Reels.html', html);
