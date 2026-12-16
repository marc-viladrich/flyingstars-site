// Erzeugt public/og/flyingstars.jpg (1200 × 630) aus tools/og-brand/stage.html: node tools/og-brand/render.cjs
// Screenshot als PNG, JPEG über sharp/mozjpeg (Qualität 84 ≈ 48 KB; Playwrights eigenes JPEG lag bei gleichem Bild bei 104 KB).
const path = require('node:path');
const { writeFileSync } = require('node:fs');
const { chromium } = require('playwright');
const sharp = require('sharp');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto('file://' + path.join(__dirname, 'stage.html'));
  await page.waitForLoadState('networkidle');
  const png = await page.locator('.og').screenshot({ type: 'png' });
  await browser.close();
  const jpeg = await sharp(png).jpeg({ quality: 84, mozjpeg: true, progressive: true }).toBuffer();
  writeFileSync(path.join(__dirname, '../../public/og/flyingstars.jpg'), jpeg);
  console.log(`public/og/flyingstars.jpg ${Math.round(jpeg.length / 1024)} KB`);
})();
