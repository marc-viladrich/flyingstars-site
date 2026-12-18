// Rendert eine Vorschau des Monatsberichts (HTML aus `monthly-report.php --dry-run=…` oder der Fixture-Vorschau) in
// Playwright WebKit: normal und umgedreht (filter am html, Bilder zurückgedreht, wie die Prüfung der Kontaktmails),
// bei 600 und 390 px. Aufruf: node scripts/monthly-report/render.mjs <bericht.html> <ausgabeordner> [präfix]
import { webkit } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [file, outDir, prefix = 'bericht'] = process.argv.slice(2);
if (!file || !outDir) throw Error('Aufruf: render.mjs <bericht.html> <ausgabeordner> [präfix]');
mkdirSync(outDir, { recursive: true });
const browser = await webkit.launch();
const shots = [];
try {
  for (const width of [600, 390]) {
    for (const inverted of [false, true]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
      await page.goto(pathToFileURL(resolve(file)).href);
      if (inverted) await page.addStyleTag({ content: 'html{filter:invert(1) hue-rotate(180deg)}img{filter:invert(1) hue-rotate(180deg)}' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const path = join(outDir, `${prefix}-${width}${inverted ? '-umgedreht' : ''}.png`);
      await page.screenshot({ path, fullPage: true });
      shots.push({ path, overflow });
      await page.close();
    }
  }
} finally { await browser.close(); }
console.log(JSON.stringify(shots, null, 1));
