// Vorher/Nachher-Tabelle (Markdown) des Highlight-Takts: node tools/showfolge-takt/vergleich.mjs <altes show-sequence-time.mjs> slug …
// Das alte Modul gibt es z. B. mit `git show <ref>:src/scripts/show-sequence-time.mjs > /tmp/alt.mjs`.
import { pathToFileURL } from 'node:url';
import { loadShow, measure } from './messen.mjs';

const [altPath, ...slugs] = process.argv.slice(2);
const alt = await import(pathToFileURL(altPath).href);
const f = (x) => x.toFixed(2).replace('.', ',');
for (const slug of slugs) {
  const show = loadShow(slug), a = measure(show, { time: alt, legacy: true }), b = measure(show);
  const before = new Map(a.motifs.map((m) => [m.key, m]));
  console.log(`\n### ${slug}\n\nUmlauf (erstes Motiv bis erstes Motiv): **${f(a.cycle)} s → ${f(b.cycle)} s**\n`);
  console.log('| Szene | Stand (Ausschnitt-s) | Aufbau vorher → nachher | Steht vorher → nachher | Auflösen vorher → nachher | Wolke/Überblendung vorher → nachher |');
  console.log('|---|---|---|---|---|---|');
  for (const m of b.motifs) {
    const o = before.get(m.key);
    const pair = (k) => (o ? `${f(o[k])} → ${f(m[k])}` : `– → ${f(m[k])}`);
    console.log(`| ${m.scene} | ${m.at} | ${pair('aufbau')} | ${pair('steht')} | ${pair('aufloesen')} | ${pair('wolke')} |`);
  }
}
