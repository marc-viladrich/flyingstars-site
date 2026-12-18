// Logo der Kontaktmails (public/media/mail/logo.png, src/server/mail-logo.json): Punktzeichen, darunter der Original-
// Schriftzug FLYINGSTΛRS aus dem Logo (scripts/wordmark.py), so breit wie im Website-Kopf.
// Als Bild, weil Gmail und Outlook für Windows keine Webfonts laden; ein Logo ist überall ein Bild.
// Die Wortmarke ist hell, deshalb liegt das Logo auf einer eingebackenen, abgerundeten Fläche in der Mailgrundfarbe
// (GROUND = C.ground in src/server/contact-mails.mjs). Auf dem dunklen Mailgrund ist sie unsichtbar; Programme, die
// die Mailfarben umdrehen, Bilder aber nicht (Apple Mail beim Weiterleiten, Gmail iOS, Outlook Windows), zeigen das Logo
// dann als dunkle Plakette auf hellem Grund statt einer unsichtbaren hellen Wortmarke.
// Aufruf: PATH=/opt/homebrew/bin:$PATH node scripts/mail-logo.mjs   (braucht Playwright, z. B. aus flyingstars-himmel)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(process.env.PLAYWRIGHT_FROM ?? '/Users/marcviladrich/Freelance/zzdev/flyingstars-himmel/package.json');
const { chromium } = require('playwright');
const dots = JSON.parse(readFileSync(`${root}src/data/logo-dots.json`, 'utf8'));
const wordmark = JSON.parse(readFileSync(`${root}src/data/wordmark.json`, 'utf8'));
const SCALE = 3;
const GROUND = '#0f0d0c';
const mark = `<svg class="mark" viewBox="-1.08 -1.08 2.16 2.16">${dots.dots.map(([x, y, r, g, b]) => `<circle cx="${x}" cy="${-y}" r="${dots.dotRadius}" fill="rgb(${r},${g},${b})"/>`).join('')}</svg>`;
const word = `<svg class="word" viewBox="0 0 ${wordmark.width} ${wordmark.height}"><path d="${wordmark.d}"/></svg>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 400, height: 200 }, deviceScaleFactor: SCALE });
await page.setContent(`<!doctype html><style>
  html,body{margin:0;background:transparent}
  .logo{display:inline-flex;flex-direction:column;align-items:center;gap:12px;padding:10px 12px;border-radius:6px;background:${GROUND};color:#ede6da}
  .mark{width:44px;height:44px;display:block}
  .word{display:block;width:121px;height:auto;aspect-ratio:${wordmark.width}/${wordmark.height};fill:currentColor}
  </style><div class="logo">${mark}${word}</div>`);
const box = await page.locator('.logo').boundingBox();
await page.locator('.logo').screenshot({ path: `${root}public/media/mail/logo.png`, omitBackground: true });
await browser.close();
const size = { width: Math.round(box.width), height: Math.round(box.height) };
writeFileSync(`${root}src/server/mail-logo.json`, JSON.stringify(size) + '\n');
console.log(size);
