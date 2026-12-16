import { test, expect } from '@playwright/test';
import { routes } from './routes';

// Datensparsamkeit: Die Site darf ohne Nutzerinteraktion keine Requests an fremde Hosts auslösen.
// Erlaubt sind nur eigene Origin und die hier gelisteten Hosts (z. B. Medienspeicher).
const allowed = new Set<string>([
  '127.0.0.1',
  ...(process.env.MEDIA_HOST ? [process.env.MEDIA_HOST] : []),
]);
// Fathom lädt in Builds mit Tracking-ID cookielos ohne Einwilligung (Marc, 16.12.2026). Erlaubt, aber im Test
// abgebrochen, damit kein Test echte Zählungen auslöst.
const consentFree = new Set<string>(process.env.CONSENT_TEST_ENABLED === '1' ? ['cdn.usefathom.com'] : []);

for (const route of routes) {
  test(`keine Third-Party-Requests: ${route}`, async ({ page }) => {
    const offenders: string[] = [];
    const fonts = new Set<string>();
    // Failures remain observable, but a regression must never contact Google in tests.
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      return allowed.has(url.hostname) ? route.continue() : route.abort();
    });
    page.on('request', (req) => {
      const url = new URL(req.url());
      if (url.protocol === 'blob:' || url.protocol === 'data:') return; // im Browser erzeugt (z. B. SVG → Raster), kein Netzwerk
      const host = url.hostname;
      if (req.resourceType() === 'font') fonts.add(url.pathname);
      if (!allowed.has(host) && !consentFree.has(host)) offenders.push(req.url());
    });
    await page.goto(route, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    expect([...fonts].sort(), 'Only display and body webfonts on every built route').toEqual(['/fonts/inter-latin-400-700-v1.woff2', '/fonts/space-grotesk-0.woff2']);
    expect(offenders, `Unerlaubte Requests:\n${offenders.join('\n')}`).toEqual([]);
  });
}
