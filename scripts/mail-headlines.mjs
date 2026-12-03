// Schlagzeile der Eingangsbestätigung als Bild je Sprache (public/media/mail/headline-<locale>.png) plus
// src/server/mail-headlines.json. Grund: Gmail und Outlook für Windows laden keine Webfonts; als Bild steht die
// Schlagzeile überall in Space Grotesk mit Verlaufswort. Ändert sich mail.confirm.headline in src/i18n/ui.json, nutzt die
// Mail bis zum nächsten Lauf automatisch die Textfassung (Vergleich über `text` in der JSON-Datei).
// Aufruf: PATH=/opt/homebrew/bin:$PATH node scripts/mail-headlines.mjs   (braucht Playwright, z. B. aus flyingstars-himmel)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(process.env.PLAYWRIGHT_FROM ?? '/Users/marcviladrich/Freelance/zzdev/flyingstars-himmel/package.json');
const { chromium } = require('playwright');
const ui = JSON.parse(readFileSync(`${root}src/i18n/ui.json`, 'utf8'))['mail.confirm.headline'];
const font = readFileSync(`${root}public/fonts/space-grotesk-0.woff2`).toString('base64');
const WIDTH = 520;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: 400 }, deviceScaleFactor: 2 });
const manifest = {};
for (const locale of ['de', 'en', 'nl']) {
  const text = ui[locale];
  const html = text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\*([^*]+)\*/, '<span class="grad">$1</span>');
  await page.setContent(`<!doctype html><style>@font-face{font-family:SG;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:300 700}
    html,body{margin:0;background:#0f0d0c}h1{margin:0;width:${WIDTH}px;font:500 36px/1.12 SG;letter-spacing:-0.02em;color:#ede6da;text-wrap:balance;padding:0 0 4px}
    .grad{background-image:linear-gradient(90deg,#ff9e29 0%,#db64e8 50%,#33edf2 100%);-webkit-background-clip:text;background-clip:text;color:transparent}</style><h1>${html}</h1>`);
  await page.evaluate(() => document.fonts.ready);
  const box = await page.locator('h1').boundingBox();
  const height = Math.ceil(box.height);
  await page.locator('h1').screenshot({ path: `${root}public/media/mail/headline-${locale}.png` });
  manifest[locale] = { text, width: WIDTH, height };
}
await browser.close();
writeFileSync(`${root}src/server/mail-headlines.json`, JSON.stringify(manifest, null, 2) + '\n');
console.log(manifest);
