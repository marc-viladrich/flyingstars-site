import type { Page } from '@playwright/test';

// Seit perf/show-renderer zeichnet die Bühne per WebGL2 (show-field-renderer.js, 2D nur als Rückfall). Ein WebGL-Canvas hat
// keinen 2D-Kontext, und sein Puffer ist außerhalb des Zeichenaufrufs leer. Darum misst der Test das, was der Browser
// tatsächlich zusammensetzt: ein Bildschirmfoto des Canvas, im Browser auf einen 2D-Canvas gezeichnet und dort ausgelesen.
// Funktioniert mit beiden Renderern und in Chromium wie WebKit.

/** Rahmen der hellen Punkte (Summe RGB > threshold) relativ zur Bühne, in CSS-Pixeln. */
export async function litBox(page: Page, { canvas = '#cfg-field', stage = '.cfg-stage', threshold = 300 } = {}) {
  const png = await page.locator(canvas).screenshot({ animations: 'allow' });
  return page.evaluate(async ({ b64, canvas, stage, threshold }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const cr = document.querySelector(canvas)!.getBoundingClientRect(), s = document.querySelector(stage)!.getBoundingClientRect();
    const k = c.width / cr.width;
    let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
    for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) { const o = (y * c.width + x) * 4; if (d[o] + d[o + 1] + d[o + 2] > threshold) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
    const ox = cr.left - s.left, oy = cr.top - s.top;
    return { top: oy + y0 / k, bottom: s.height - (oy + y1 / k), left: ox + x0 / k, right: s.width - (ox + x1 / k), H: s.height, W: s.width };
  }, { b64: png.toString('base64'), canvas, stage, threshold });
}
