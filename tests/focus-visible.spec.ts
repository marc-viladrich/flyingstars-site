import { test, expect, type Page } from '@playwright/test';
import { routes } from './routes';

// Runde 7 (Marc, 13.12.2026): Zwischen dem letzten Presse-Logo und dem ersten Anlass-Link verschwand der Fokus-Indikator.
// Ursache war die Slider-Spur der Anlasskarten: fokussierbar (tabindex=0), aber ihre mask-image (Ausblendung rechts)
// schneidet auch den eigenen Fokusrahmen weg. Wächter für die ganze Klasse: Auf jeder Seite wird mit Tab jedes Ziel
// angesteuert und geprüft, ob es sichtbar ist und einen Fokusrahmen zeigt, der nicht von Überlauf, Maske, clip-path oder
// paint-containment eines Vorfahren (oder der eigenen Maske) zu mehr als der Hälfte abgeschnitten wird.
// Versteckte Formular-Eingaben (Pills, Schalter) zählen über ihr sichtbares Gegenstück (Label bzw. Nachbar-Element).

type Finding = { stop: number; what: string; why: string };

/** Läuft im Browser: prüft das gerade fokussierte Element. */
function inspect(): { key: string; finding: string | null; body: boolean } {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body || el === document.documentElement) return { key: 'body', finding: null, body: true };
  const name = (e: Element) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${typeof (e as HTMLElement).className === 'string' && (e as HTMLElement).className ? `.${(e as HTMLElement).className.trim().split(/\s+/).slice(0, 3).join('.')}` : ''} „${((e.getAttribute('aria-label') ?? (e as HTMLElement).innerText ?? '') || '').trim().replace(/\s+/g, ' ').slice(0, 40)}“`;
  const key = name(el) + (el.getAttribute('href') ?? '');
  if (el.tagName === 'IFRAME') return { key, finding: null, body: false };
  // Video/Audio mit nativen Bedienelementen: der Fokus liegt auf dem inneren Knopf, der Browser zeichnet dort seinen Rahmen
  if (/^(VIDEO|AUDIO)$/.test(el.tagName) && el.hasAttribute('controls')) return { key, finding: null, body: false };
  const alpha = (c: string) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return c === 'transparent' ? 0 : 1; const p = m[1].split(/[ ,/]+/).filter(Boolean); return p.length > 3 ? parseFloat(p[3]) : 1; };
  const ring = (e: Element) => {
    const cs = getComputedStyle(e);
    const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1 && alpha(cs.outlineColor) > 0.2;
    return { outline, shadow: cs.boxShadow !== 'none', offset: outline ? parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth) : 0 };
  };
  const opacity = (e: Element | null) => { let o = 1; for (let u = e; u; u = u.parentElement) o *= parseFloat(getComputedStyle(u).opacity); return o; };
  const box = (e: Element) => e.getBoundingClientRect();
  const tiny = (r: DOMRect) => r.width < 2 || r.height < 2;
  // Versteckte Eingabe → ihr sichtbares Gegenstück
  let host: Element = el;
  const hiddenInput = el.tagName === 'INPUT' && (tiny(box(el)) || opacity(el) < 0.05 || getComputedStyle(el).clipPath !== 'none' || getComputedStyle(el).clip !== 'auto');
  if (hiddenInput) {
    const input = el as HTMLInputElement;
    const cands = [input.nextElementSibling, ...(input.labels ? Array.from(input.labels) : []), input.closest('label'), input.parentElement].filter(Boolean) as Element[];
    const withRing = cands.find((c) => { const r = ring(c); return r.outline || r.shadow; }) ?? cands.flatMap((c) => Array.from(c.querySelectorAll('*'))).find((c) => ring(c).outline);
    if (!withRing) return { key, finding: `${name(el)}: versteckte Eingabe ohne sichtbaren Fokus am Label`, body: false };
    host = withRing;
  }
  const cs = getComputedStyle(host);
  const r = box(host);
  if (tiny(r)) return { key, finding: `${name(el)}: fokussierbar, aber ohne Fläche (${Math.round(r.width)}×${Math.round(r.height)})`, body: false };
  if (cs.visibility !== 'visible') return { key, finding: `${name(el)}: fokussierbar, aber visibility: ${cs.visibility}`, body: false };
  const op = opacity(host);
  if (op < 0.2) return { key, finding: `${name(el)}: fokussierbar, aber fast durchsichtig (opacity ${op.toFixed(2)})`, body: false };
  // Rahmen: Outline am Element selbst oder (z. B. Bild-Kacheln) an einem Kind
  let rr = ring(host), ringEl: Element = host;
  // Klickbare Karten (.focus-parent, global.css → Clickable-Parent): der Rahmen sitzt an der Karte, nicht am Hauptlink
  const parent = !rr.outline && !rr.shadow ? host.closest('.focus-parent') : null;
  if (parent && ring(parent).outline) { ringEl = parent; rr = ring(parent); }
  if (!rr.outline && !rr.shadow) {
    const child = Array.from(host.querySelectorAll('*')).find((c) => ring(c).outline);
    if (!child) return { key, finding: `${name(el)}: kein Fokusrahmen (weder outline noch box-shadow)`, body: false };
    ringEl = child; rr = ring(child);
  }
  const rb = box(ringEl), d = rr.outline ? rr.offset : 0;
  const ringBox = { l: rb.left - d, t: rb.top - d, r: rb.right + d, b: rb.bottom + d };
  // Abschneidende Boxen: Überlauf/paint-containment der Vorfahren (Innenkante), Maske und clip-path (auch die eigene)
  const clips: { l: number; t: number; r: number; b: number }[] = [{ l: 0, t: 0, r: innerWidth, b: innerHeight }];
  for (let u: Element | null = ringEl; u && u !== document.documentElement; u = u.parentElement) {
    const s = getComputedStyle(u), b = box(u);
    if (u !== ringEl && (s.overflowX !== 'visible' || s.overflowY !== 'visible' || /paint|strict|content/.test(s.contain))) {
      const bl = parseFloat(s.borderLeftWidth), bt = parseFloat(s.borderTopWidth), br = parseFloat(s.borderRightWidth), bb = parseFloat(s.borderBottomWidth);
      clips.push({ l: s.overflowX === 'visible' ? -Infinity : b.left + bl, r: s.overflowX === 'visible' ? Infinity : b.right - br, t: s.overflowY === 'visible' ? -Infinity : b.top + bt, b: s.overflowY === 'visible' ? Infinity : b.bottom - bb });
    }
    const mask = s.getPropertyValue('mask-image') || s.getPropertyValue('-webkit-mask-image');
    if ((mask && mask !== 'none') || s.clipPath !== 'none') clips.push({ l: b.left, t: b.top, r: b.right, b: b.bottom });
  }
  // Anteil des Rahmen-Umfangs, der in allen Boxen liegt (40 Stichpunkte)
  let seen = 0; const N = 40;
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N * 4, side = Math.floor(u), f = u - side;
    const x = side === 0 ? ringBox.l + f * (ringBox.r - ringBox.l) : side === 1 ? ringBox.r : side === 2 ? ringBox.r - f * (ringBox.r - ringBox.l) : ringBox.l;
    const y = side === 0 ? ringBox.t : side === 1 ? ringBox.t + f * (ringBox.b - ringBox.t) : side === 2 ? ringBox.b : ringBox.b - f * (ringBox.b - ringBox.t);
    if (clips.every((c) => x >= c.l - 1 && x <= c.r + 1 && y >= c.t - 1 && y <= c.b + 1)) seen++;
  }
  if (rr.outline && seen / N < 0.5) return { key, finding: `${name(el)}: Fokusrahmen zu ${Math.round(100 - (seen / N) * 100)} % abgeschnitten (Überlauf, Maske oder Bildschirmrand)`, body: false };
  // Verdeckt? Mindestens ein Stichpunkt im Inneren muss das Element (oder etwas darin/darum) treffen
  const pts = [[0.5, 0.5], [0.2, 0.5], [0.8, 0.5], [0.5, 0.2], [0.5, 0.8]].map(([fx, fy]) => [r.left + fx * r.width, r.top + fy * r.height]);
  // Verdeckt heißt sichtbar verdeckt: Ein darüberliegendes Element zählt nur, wenn es deckt (Bild, Video, Canvas, deckender
  // Hintergrund); transparente Zeilenboxen großer Überschriften verdecken nichts
  const opaque = (top: Element) => {
    for (let u: Element | null = top; u && !u.contains(host); u = u.parentElement) {
      if (/^(IMG|VIDEO|CANVAS|IFRAME|PICTURE|svg)$/.test(u.tagName)) return true;
      const s = getComputedStyle(u);
      if (alpha(s.backgroundColor) > 0.5 || s.backgroundImage !== 'none') return true;
    }
    return false;
  };
  const hit = pts.some(([x, y]) => { if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false; const top = document.elementFromPoint(x, y); return !!top && (top === host || host.contains(top) || top.contains(host) || el.contains(top) || !opaque(top)); });
  if (!hit) return { key, finding: `${name(el)}: verdeckt oder außerhalb des Bildausschnitts`, body: false };
  return { key, finding: null, body: false };
}

async function tabAudit(page: Page): Promise<Finding[]> {
  const out: Finding[] = [];
  const seen = new Set<string>();
  let first = '';
  for (let stop = 0; stop < 400; stop++) {
    await page.keyboard.press('Tab');
    let res = await page.evaluate(inspect);
    // Fokus-Scrollen, Skip-Link-Ausblendung und Kopfzeile brauchen einen Moment: erst ein bleibender Befund zählt
    if (res.finding) { await page.waitForTimeout(700); res = await page.evaluate(inspect); }
    if (res.body) { if (stop > 0) break; continue; }
    if (stop > 0 && res.key === first) break; // einmal rum
    if (!first) first = res.key;
    if (res.finding && !seen.has(res.finding)) { seen.add(res.finding); out.push({ stop, what: res.key, why: res.finding }); }
  }
  return out;
}

test.use({ reducedMotion: 'reduce' });
test.describe.configure({ mode: 'parallel' });

for (const route of routes) {
  test(`Fokus sichtbar: ${route}`, async ({ page }) => {
    test.setTimeout(180_000); // lange Seiten haben weit über hundert Tab-Ziele (mobile WebKit braucht dafür über 30 s)
    await page.goto(route);
    await page.waitForLoadState('load');
    const findings = await tabAudit(page);
    expect(findings, findings.map((f) => `#${f.stop} ${f.why}`).join('\n')).toEqual([]);
  });
}

// Runde 8 (Marc, 14.12.2026: „on mobile wenn ich das Hamburger-Menü öffne, zeigt das Logo einen Fokusrahmen … ausschalten,
// wenn man nicht proaktiv Tab benutzt“). Klasse: Fokus per Skript nach Tipp/Klick zeigt keinen Rahmen (focus-modality.ts),
// die Tastatur zeigt ihn weiter.
const outlined = (page: Page) => page.evaluate(() => {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body) return null;
  const cs = getComputedStyle(el);
  return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1 ? `${el.tagName.toLowerCase()}.${el.className}` : '';
});
test('Menü per Tipp: kein Fokusrahmen beim Öffnen und Schließen, per Tastatur weiterhin', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Hamburger-Menü nur auf schmalen Breiten');
  await page.goto('/');
  const open = page.locator('[data-menu-open]');
  await open.tap();
  await expect(page.locator('#mobile-menu')).toBeVisible();
  expect(await outlined(page), 'nach dem Öffnen per Tipp').toBe('');
  await page.locator('[data-menu-close]').tap();
  await expect(page.locator('#mobile-menu')).toBeHidden();
  expect(await outlined(page), 'nach dem Schließen per Tipp').toBe('');
  // Tastatur: Tab nach einem Tipp zeigt den Rahmen sofort wieder
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#mobile-menu')).toBeVisible();
  await page.keyboard.press('Tab');
  expect(await outlined(page), 'Tab im offenen Menü (WebKit überspringt Links, daher irgendein Ziel)').toBeTruthy();
});
