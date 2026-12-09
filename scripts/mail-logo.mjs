// Logo der Kontaktmails (public/media/mail/logo.png, src/server/mail-logo.json): Punktzeichen, darunter der Schriftzug
// FLYINGSTΛRS wie im echten FlyingStars-Logo, mit dem Λ aus scripts/wordmark.py und Schrift/Laufweite des Website-Kopfs.
// Als Bild, weil Gmail und Outlook für Windows keine Webfonts laden; ein Logo ist überall ein Bild.
// Aufruf: PATH=/opt/homebrew/bin:$PATH node scripts/mail-logo.mjs   (braucht Playwright, z. B. aus flyingstars-himmel)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(process.env.PLAYWRIGHT_FROM ?? '/Users/marcviladrich/Freelance/zzdev/flyingstars-himmel/package.json');
const { chromium } = require('playwright');
const dots = JSON.parse(readFileSync(`${root}src/data/logo-dots.json`, 'utf8'));
const lambda = JSON.parse(readFileSync(`${root}src/data/wordmark-lambda.json`, 'utf8'));
const font = readFileSync(`${root}public/fonts/inter-latin-400-700-v1.woff2`).toString('base64');
const SCALE = 3;
const mark = `<svg class="mark" viewBox="-1.08 -1.08 2.16 2.16">${dots.dots.map(([x, y, r, g, b]) => `<circle cx="${x}" cy="${-y}" r="${dots.dotRadius}" fill="rgb(${r},${g},${b})"/>`).join('')}</svg>`;
const word = `FLYINGST<svg class="lambda" viewBox="0 ${-lambda.cap} ${lambda.advance} ${lambda.cap}"><path d="${lambda.d}"/></svg>RS`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 400, height: 200 }, deviceScaleFactor: SCALE });
await page.setContent(`<!doctype html><style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:400 700}
  html,body{margin:0;background:transparent}
  .logo{display:inline-flex;flex-direction:column;align-items:center;gap:12px;padding:2px 4px;color:#ede6da}
  .mark{width:44px;height:44px;display:block}
  .word{--track:0.24em;font:600 13px/1 Inter;letter-spacing:var(--track);margin-right:calc(-1 * var(--track));white-space:nowrap}
  .lambda{display:inline-block;width:${lambda.advance / lambda.upm}em;height:${lambda.cap / lambda.upm}em;margin-right:var(--track);fill:currentColor;vertical-align:baseline}
  </style><div class="logo">${mark}<span class="word">${word}</span></div>`);
await page.evaluate(() => document.fonts.ready);
const box = await page.locator('.logo').boundingBox();
await page.locator('.logo').screenshot({ path: `${root}public/media/mail/logo.png`, omitBackground: true });
await browser.close();
const size = { width: Math.round(box.width), height: Math.round(box.height) };
writeFileSync(`${root}src/server/mail-logo.json`, JSON.stringify(size) + '\n');
console.log(size);
