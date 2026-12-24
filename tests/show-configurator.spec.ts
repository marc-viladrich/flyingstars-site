import { test, expect, type Page } from '@playwright/test';
import { reach, tap } from './helpers/reach';
import { litBox } from './helpers/stage-pixels';
import { readableCanvases, type CanvasData } from './helpers/canvas-read';
import { DRONES_START, fromPrice } from '../src/content/price-model.mjs';
import { dronesToSlider, sliderToDrones } from '../src/content/preview-slider.mjs';
import { startingPrice } from '../src/lib/price.mjs';
import { answerStep1Top } from './helpers/step1';

// Runde 5 (18.11.2026): seit Moritz' Preistext gibt es keine Paketknöpfe mehr. Der Konfigurator startet als „Individuelles
// Paket“; Drohnenzahl und Art der Show (2D · 3D · 3D+, Runde 6 als Pills mit Häkchen) bestimmen Vorschau und Preis, die drei Pakete sind
// feste Startpunkte („SPARK anpassen“). Die Tests der alten Paketwahl (Paketknöpfe, Bereichswechsel am Regler, Paketfarben,
// gleitender Paketrahmen) sind entfernt und durch die Tests am Ende dieser Datei ersetzt.
// Preismodell 2027 (12.12.2026): auch Show-Art, Paket-Startpunkte und Upgrades sind raus; Anlass und Drohnenzahl bestimmen
// Vorschau und Ab-Preis. Alte Links mit ?paket= (SPARK 100, HORIZON 200, ODYSSEY 300) öffnen die passende Drohnenzahl.

// Show configurator v13 (seamless drone ranges, motifs unlocked by the drone count, see docs). v12: Anlass plays a sequence of four or five motifs; package buttons and the drone slider set package
// and price (every package has its own drone range, crossing it switches the package); switching the package turns the
// motif on stage into its version for that package. The player bar (pause, tempo, a track with one mark per picture)
// runs on the virtual show clock. Shape counts, prices and the data model are unit-tested in scripts/show-*.test.mjs,
// the motion in tests/show-physics.spec.ts.

// Sechzehnte Fassung (31.10.2026): der Konfigurator ist eine Komponente auf der Preisseite (/show-konfigurator/ leitet
// dorthin weiter). CFG_PATH stellt eine andere Seite ein.
const CFG = process.env.CFG_PATH ?? '/drohnenshow-preise/';
// Runde 11: Auf der Preisseite steht der Konfigurator seit dem 31.10. unter den Paketen. Die Specs öffnen ihn wie jeder
// Link auf der Site über den Anker #konfigurator (sonst steht die Bühne außerhalb des Viewports und zeichnet nicht).
// Runde 11: Ordnung der Startseiten-Karten (Silvester rückt im November und Dezember nach vorn, eigener Test unten)
const OCCASIONS = ['launch', 'jubilaeum', 'festival', 'hochzeit', 'kultur', 'silvester'];
const STEPS = [['SPARK', '7.900', '100'], ['HORIZON', '15.900', '200'], ['ODYSSEY', '34.900', '300']] as const;
// Runde 22: der Anlass ist wieder eine Pill-Gruppe (#cfg-occasion, Radios name=occasion)
const occasion = (page: Page, id: string) => page.locator(`#cfg-occasion label[data-occasion="${id}"]`).click();
const chosenOccasion = (page: Page) => page.locator('#cfg-occasion input:checked');
const pkg = (page: Page, k: number) => page.locator(`label:has([name=pkg][value="${k}"])`).click();
const scene = (page: Page) => page.locator('#cfg-scene');
/** Captions of all pictures of the running show, stepping with › until the first comes back. */
const walk = async (page: Page) => {
  const first = await scene(page).textContent(), seen: { caption: string; points: string | null }[] = [];
  for (let i = 0; i < 30; i++) {
    seen.push({ caption: (await scene(page).textContent()) ?? '', points: await field(page).getAttribute('data-points') });
    await page.locator('#cfg-next').click();
    if (await scene(page).textContent() === first) break;
  }
  return seen;
};
const paused = (page: Page) => page.addInitScript(() => sessionStorage.setItem('flyingstars:motion', 'paused'));
const field = (page: Page) => page.locator('#cfg-field');
/** Width of the lit drone picture in canvas pixels; area: width × height of its bounding box. Needs readableCanvases(page). */
const picture = (page: Page) => field(page).evaluate((node) => {
  const c = node as HTMLCanvasElement, d = (window as unknown as { __canvasData: CanvasData }).__canvasData(c).data;
  let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 60) { const p = (i - 3) / 4, x = p % c.width, y = Math.floor(p / c.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { width: x1 - x0, area: Math.max(0, x1 - x0) * Math.max(0, y1 - y0) };
});
const pictureWidth = async (page: Page) => (await picture(page)).width;

test('Dasselbe Motiv wird mit dem Paket größer', async ({ page }) => {
  await paused(page);
  await readableCanvases(page);
  const areas: number[] = [];
  // per link: a click on ODYSSEY would fly on to the motif it unlocks (Kopfsprung, ab 300)
  for (const k of [0, 2]) {
    await page.goto(`${CFG}?anlass=jubilaeum&paket=${STEPS[k][0]}&motiv=wappen#konfigurator`);
    await expect(scene(page)).toHaveText(k === 0 ? 'Wappen mit Stern und wehender Fahne' : '…mit Krone und kreisendem Sternenkranz');
    await page.waitForTimeout(300);
    areas.push((await picture(page)).area);
  }
  expect(areas[1] / areas[0]).toBeGreaterThan(1.5); // three times the drones at the same spacing: a larger picture
});

test('ODYSSEY erzählt jedes Motiv in Akten, ↻ beginnt die Show von vorn', async ({ page }) => {
  await page.goto(`${CFG}#konfigurator`);
  await page.goto(`${CFG}?anlass=launch&paket=ODYSSEY&motiv=idee#konfigurator`);
  await expect(scene(page)).toHaveText('Ein Glühfaden glimmt');
  await expect(scene(page)).toHaveText('um ihn formt sich die Glühbirne', { timeout: 20_000 });
  // Runde 10: am Handy gibt es keine Strichleiste mehr (nur Pfeile), dort entfällt der Sprung an den Anfang
  if (!(await page.locator('#cfg-track').isVisible())) return;
  await page.locator('#cfg-track').focus();
  await page.keyboard.press('Home'); // the track's start: the show from the beginning
  // Runde 16 (54377284, 21.11.2026): in 3D+ eröffnet Launch mit der Logo-Geschichte (qrLogoStory: das Logo zerlegt sich zu
  // Handy und QR-Code), nicht mehr mit dem Chat
  await expect(scene(page)).toHaveText('Euer Logo am Himmel');
});

test('Direktlink öffnet Anlass, Drohnenzahl und Motiv; ein alter Paketname wird zur Drohnenzahl', async ({ page }) => {
  await page.goto(`${CFG}?anlass=launch&paket=HORIZON&motiv=rakete#konfigurator`);
  await expect(chosenOccasion(page)).toHaveValue('launch');
  await expect(page.locator('#cfg-dronecount')).toHaveAttribute('data-n', '200');
  expect(new URL(page.url()).searchParams.get('paket')).toBeNull();
  await expect(scene(page)).toContainText('Rakete');
});

/** Drone count shown next to the slider. */
const droneCount = (page: Page) => page.locator('#cfg-dronecount');

test('Vorführ-Steuerung: Pause friert das Bild ein, Tempo und Bildsprung über die Spur', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await readableCanvases(page); // WebGL-Bühne: ohne erhaltenen Puffer wäre toDataURL() immer dasselbe leere Bild
  await page.goto(`${CFG}?anlass=launch&paket=ODYSSEY&motiv=idee#konfigurator`);
  await expect(scene(page)).toHaveText('Ein Glühfaden glimmt');
  const frame = () => field(page).evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  await page.waitForTimeout(800);
  await page.locator('#cfg-play').click();
  await expect(page.locator('#cfg-play')).toHaveAttribute('aria-label', 'Vorführung abspielen');
  const still = await frame(); await page.waitForTimeout(700);
  expect(await frame()).toBe(still); // the exact frame stays, nothing jumps to a finished picture
  await page.locator('#cfg-play').click();
  await page.waitForTimeout(400);
  expect(await frame()).not.toBe(still);
  // tempo: one of three, the pressed one is announced
  await page.locator('[data-rate="2"]').click();
  await expect(page.locator('[data-rate="2"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-rate="1"]')).toHaveAttribute('aria-pressed', 'false');
  // the track: a click near its end jumps to a later picture; keyboard steps one picture. Runde 10: auf dem Handy gibt es
  // die Spur nicht mehr (nur die Pfeile, eigener Test unten)
  test.skip(Boolean(info.project.use.isMobile), 'Spur nur ab Tablet-Breite');
  const track = page.locator('#cfg-track'), box = (await track.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
  await expect.poll(async () => Number(await track.getAttribute('aria-valuenow'))).toBeGreaterThan(6); // ODYSSEY Launch with 300 drones: 9 pictures
  const at = Number(await track.getAttribute('aria-valuenow'));
  await track.focus(); await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => Number(await track.getAttribute('aria-valuenow'))).toBe(at - 1);
  await expect(track).toHaveAttribute('aria-valuetext', /^Bild \d+ von \d+: /);
  expect(errors).toEqual([]);
});

test('Große Bildschirme: Bedienung links, Bühne rechts; mobil gestapelt', async ({ page }, info) => {
  for (const [w, h] of info.project.use.isMobile ? [[390, 844]] : [[1440, 900], [2560, 1440]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${CFG}#konfigurator`);
    const panel = (await page.locator('#cfg').boundingBox())!, stage = (await page.locator('.cfg-stage').boundingBox())!;
    if (w >= 1000) {
      expect(panel.x + panel.width, `${w}: Bedienung links neben der Bühne`).toBeLessThanOrEqual(stage.x);
      expect(stage.width, `${w}: die Bühne nimmt den größeren Teil`).toBeGreaterThan(panel.width * 1.5);
      await expect(page.locator('#cfg-drones')).toBeInViewport();
      // Runde 6 (Marc: Aufbau wie vor Runde 5): die Paket-Box steht links unter der Bedienung, bei 1440 × 900 unter dem
      // ersten Bildschirm wie damals; die mobile Preisleiste bzw. das Scrollen bringt sie ins Bild
    } else expect(stage.y + stage.height, 'Bühne über der Bedienung').toBeLessThanOrEqual(panel.y + 1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, `${w}: kein seitliches Scrollen`).toBeLessThanOrEqual(0);
  }
});

// Runde 11 (Marc 20.11.2026: „das Konfigurator-Window ist auf dem Laptop viel zu eng … dann wäre das Overlay auch nicht
// komplett broken“): Bei Laptop-Fenstern ist die Bühne mindestens 36 rem hoch. 08.12.2026: statt des Logo-Hinweises steht
// im Logo-Anlass das Schaufenster; seine Bedienung bleibt in der linken Spalte, die Namenliste scrollt in sich.
test.skip('Laptop: Bühne mindestens 36 rem hoch, Logo-Schaufenster bleibt in seiner Spalte', async ({ page }, info) => {
  test.skip(!!info.project.use.isMobile, 'Desktop-Fenster');
  test.setTimeout(180000);
  for (const prefix of ['', '/en', '/nl']) for (const [w, h] of [[1100, 700], [1280, 720], [1366, 768], [1440, 800], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${prefix}${CFG}?drohnen=200&art=2d#konfigurator`);
    await page.reload(); // gleiche Adresse mit Anker lädt sonst nicht neu, und der Logo-Anlass bliebe offen
    await expect(page.locator('#cfg-field')).toHaveAttribute('data-points', /[0-9]+/);
    await tap(page, page.locator('[data-occasion="logo"]'));
    await expect(page.locator('#cfg-showcase')).toBeVisible();
    await expect(page.locator('#cfg')).toHaveAttribute('data-showcase', /.+/);
    const m = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const stage = r('.cfg-stage'), panel = r('#cfg-showcase'), chips = document.querySelector<HTMLElement>('#cfg-sc-chips')!;
      const inside = [...document.querySelectorAll('#cfg-showcase *')].every((el) => { const b = el.getBoundingClientRect(); return !b.width || (b.left >= panel.left - 1 && b.right <= panel.right + 1); });
      return { rem, stage: stage.height, beside: panel.right <= stage.left, inside, chips: chips.clientHeight, scrolls: chips.scrollHeight > chips.clientHeight };
    });
    expect(m.stage, `${prefix || '/de'} ${w}×${h}: Bühnenhöhe`).toBeGreaterThanOrEqual(36 * m.rem - 1);
    expect(m.beside, `${prefix || '/de'} ${w}×${h}: Schaufenster links neben der Bühne`).toBe(true);
    expect(m.inside, `${prefix || '/de'} ${w}×${h}: nichts ragt aus der Spalte`).toBe(true);
    expect(m.scrolls, `${prefix || '/de'} ${w}×${h}: Namenliste zeigt alle ohne Scrollbalken`).toBe(false);
  }
});

// ---------- Vierzehnte Fassung (A): Bedienung ----------

/** Records every beat and how it is reached (data-cloud: all / part / empty) on the stage. */
const recordBeats = (page: Page) => field(page).evaluate((node) => {
  const w = window as unknown as { __beats: string[] };
  w.__beats = [];
  new MutationObserver(() => w.__beats.push(`${(node as HTMLElement).dataset.beat}:${(node as HTMLElement).dataset.cloud}`)).observe(node, { attributes: true, attributeFilter: ['data-beat', 'data-cloud'] });
});
const beatsSeen = (page: Page) => page.evaluate(() => (window as unknown as { __beats: string[] }).__beats);

test('Ein Klick irgendwo auf die Bühne hält an und lässt weiterlaufen; Leertaste bei Fokus auf der Bühne', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await readableCanvases(page); // WebGL-Bühne: ohne erhaltenen Puffer wäre toDataURL() immer dasselbe leere Bild
  await page.goto(`${CFG}#konfigurator`);
  await occasion(page, 'launch');
  await page.waitForTimeout(600);
  const frame = () => field(page).evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  const hit = page.locator('#cfg-hit'), box = (await page.locator('.cfg-stage').boundingBox())!;
  await expect(hit).toHaveAttribute('aria-pressed', 'false');
  await expect(hit).toHaveAccessibleName('Vorführung anhalten');
  // a corner, the package badge, the middle: wherever the click lands
  const spots: [number, number][] = [[box.x + 30, box.y + 30], [box.x + box.width * 0.5, box.y + box.height * 0.45], [box.x + box.width - 20, box.y + box.height * 0.3]];
  for (const [x, y] of spots) {
    if (info.project.name.startsWith('mobile')) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    await expect(hit).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#cfg-play')).toHaveAttribute('aria-label', 'Vorführung abspielen');
    const still = await frame(); await page.waitForTimeout(500);
    expect(await frame(), 'das genaue Bild bleibt stehen').toBe(still);
    if (info.project.name.startsWith('mobile')) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    await expect(hit).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(300);
    expect(await frame()).not.toBe(still);
  }
  // the player bar keeps its own buttons: a click on › does not pause
  await page.locator('#cfg-next').click();
  await expect(hit).toHaveAttribute('aria-pressed', 'false');
  // keyboard: Space on the focused stage
  await hit.focus();
  await page.keyboard.press('Space');
  await expect(hit).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Space');
  await expect(hit).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});

test('Spur: Überfahren und Fokus zeigen, ab wie vielen Drohnen eine Sequenz möglich ist', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('mobile'), 'Hover gibt es nur mit Maus; der Fokus-Fall läuft auf dem Desktop.');
  await page.goto(`${CFG}?anlass=hochzeit&paket=ODYSSEY&drohnen=600#konfigurator`);
  const track = page.locator('#cfg-track'), tip = page.locator('#cfg-tip');
  await expect(tip).not.toHaveClass(/is-on/);
  await expect.poll(async () => Number(await track.getAttribute('aria-valuemax'))).toBeGreaterThan(10);
  // Seit 4c19a006 (20.11.2026) ist die Bühne am Desktop mindestens 36 rem hoch; bei 1280 × 720 steht die Spur nach dem
  // Laden unter dem Fensterrand. Wer sie überfährt, hat sie ins Bild gescrollt.
  await track.scrollIntoViewIfNeeded();
  await expect(tip).not.toHaveClass(/is-on/);
  const box = (await track.boundingBox())!, seen = new Set<string>();
  for (let x = 0.02; x < 1; x += 0.04) { await page.mouse.move(box.x + box.width * x, box.y + box.height / 2); await expect(tip).toHaveClass(/is-on/); seen.add((await tip.textContent()) ?? ''); }
  // every motif of the occasion with its minimum; Runde 10: der Antrag ab dem Einstieg in 3D+ (300), die Lotusblüten mit der
  // zweiten Stufe von 3D+ (400)
  expect([...seen]).toEqual(expect.arrayContaining(['Antrag · ab 300 Drohnen', 'Lotusblüten · ab 400 Drohnen', 'Ringe · ab 300 Drohnen']));
  // the hint stays inside the stage
  const t = (await tip.boundingBox())!, stage = (await page.locator('.cfg-stage').boundingBox())!;
  expect(t.x).toBeGreaterThanOrEqual(stage.x); expect(t.x + t.width).toBeLessThanOrEqual(stage.x + stage.width);
  await page.mouse.move(box.x + box.width / 2, box.y - 200);
  await expect(tip).not.toHaveClass(/is-on/);
  // keyboard: focus shows the hint for the picture on stage, arrows move it
  await track.focus();
  await expect(tip).toHaveClass(/is-on/);
  await expect(tip).toContainText('Drohnen');
  await expect(track).toHaveAttribute('aria-describedby', 'cfg-tip');
});

/** A test PNG: a red ring, a blue box and a black triangle on transparent ground (black lights as warm white). */
const LOGO_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAHgAAABaCAYAAABzAJLvAAACk0lEQVR42u2doVLDUBBFk5XofAKiGlVRhUDxaXwHX4BCI/gERBU6GlsUM0wm07y2eXm7d8+1MOR1D/dukpduug4hhBBCCCGEEEIIIYQQqqu+5cGPu8Op9Hfvvz56cDkHfAlQgAcCvCZYQDsBXBMqsMtlKnBbHjeNgz0VGDevDPhauCUgav5tADu83OHyakPApcWuUeiWx04BuKTAWxTXyzqkAC8VtUVBPa4p5GWS10IuHTfjZVSv6JLj7nB6fHhJF8ffr/v+JgdHiUAujyrcyaKowQGfcy9wgwMGLhGNFAHjXgHAbMEldTDuFQCMe5M6GPdyFo0AjJoCpv8mdTD9l4hGAG6nn/dnAKvDzQSZiAawZjRncbFl7rsZIFv2kyp1yOl68N3TGz24E9lhmrrzD+4UsrKLTfWO1aXQVCFb1mjOEtWSgIdhOJXAzBDVpjYqYQo3+61MU9o5moO7FMVzP1eCbMoDT0r7rHI/NpX939K+WwpZxcWmMFXn1r6r3I8lz6LHcey5y3UB4HMx3drFU/deC1c1qm2NZ7FaQa4VzUpRbVGn3M3BvdW9ipdOpjLk5D/cNdah0o/7iFN2zvXdtde2do+X+G5STSef67tb/ONt1ffTTrqbc1TtdUR2cahZldNCfw67rtWxo0C2rcYnHXeH0y3RfW001jofiBLVIeZFzxWzxL2120MEJ4eY+L4fv5rDjRrVvfd3J1wKd4vdr0iQzfOsyClcr1ubnvux6/cmlbjXC1SvLnb75rMluB4eRIgA2eW7C+ei2WPxIpxVUzTx9Zrq0xmszyHgqLcDp+v0dFZtKg+sqz2ALx/R0fZdva7XiGbtqO6JMm13G3C1PydjlDq+H4x7+bwIIYQQQgghpKJfeZOW/W2RGroAAAAASUVORK5CYII=', 'base64');

test('Ein Klick auf die Bühne hält die Show an (ohne alte Logo-Einladung auf der Bühne)', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('mobile'), 'Überfahren mit der Maus gibt es nur am Desktop.');
  await page.goto(`${CFG}#konfigurator`);
  await expect(page.locator('.cfg-drop')).toHaveCount(0);
  await expect(page.locator('#cfg-upload')).toHaveCount(0);
  const stage = page.locator('.cfg-stage'), b = (await stage.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  await page.mouse.down(); await page.mouse.up();
  await expect(page.locator('#cfg-hit')).toHaveAttribute('aria-pressed', 'true');
});

test('Text-Durchlauf, Anlasswechsel und Rücksprung bleiben fliegbar (Grenzen wie tests/show-physics.spec.ts)', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Die Bewegung ist auf allen Geräten dieselbe.');
  test.setTimeout(600_000);
  const { expectFlyable, measure } = await import('./helpers/physics');
  await page.clock.install();
  await page.goto(`${CFG}?anlass=hochzeit&paket=ODYSSEY&drohnen=600#konfigurator`);
  await page.clock.runFor(1000);
  await page.evaluate(() => { (window as unknown as { __showTrace: unknown[] }).__showTrace = []; });
  await expect(chosenOccasion(page)).toHaveValue('hochzeit');
  const showDrones = Number(await droneCount(page).textContent());
  expect(showDrones).toBe(600);
  await page.locator('#cfg-text').fill('Anna & Ben');
  await page.locator('#cfg-text').press('Enter');
  await page.clock.runFor(90_000); // the run-through, motifs
  expectFlyable(await measure(page), 'Text-Durchlauf', 600, 92);
  await occasion(page, 'kultur'); // through the cloud
  await expect(chosenOccasion(page)).toHaveValue('kultur');
  await page.clock.runFor(150_000); // a whole round and the loop back to the start
  expectFlyable(await measure(page), 'Anlasswechsel und Rücksprung', showDrones, 150);
});

const transitionX = (page: Page) => page.evaluate(() => (window as unknown as { __transitionX: number | null }).__transitionX);

test('Runde 22: nicht gewählte Anlässe gedämpft, aber über 4,5:1, beim Zeigen voll', async ({ page, hasTouch }) => {
  await page.goto(`${CFG}?anlass=launch#konfigurator`);
  const span = (id: string) => page.locator(`#cfg-occasion label[data-occasion="${id}"] span`);
  const ratio = (fg: string, bg = [15, 13, 12]) => { const c = fg.match(/[\d.]+/g)!.map(Number); const a = c[3] ?? 1; const mix = c.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a)); const L = (x: number[]) => { const [r, g, b] = x.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; return (L(mix) + 0.05) / (L(bg) + 0.05); };
  const dim = ratio(await span('hochzeit').evaluate((e) => getComputedStyle(e).color));
  expect(dim).toBeGreaterThanOrEqual(4.5);
  expect(dim).toBeLessThan(6);
  // Der Kontrast gilt überall; „beim Zeigen voll“ ist ein Maus-Zustand (:hover). Touch-Profile (Pixel 7, iPhone 13) haben
  // keinen Zeiger, der stehen bleibt, dort endet der Test nach der Kontrastprüfung.
  test.skip(hasTouch, 'Zeigen (Hover) gibt es nur mit Maus; auf Touch-Geräten gilt nur die Kontrastprüfung oben');
  await page.locator('#cfg-occasion label[data-occasion="hochzeit"]').hover();
  await expect.poll(async () => ratio(await span('hochzeit').evaluate((e) => getComputedStyle(e).color))).toBeGreaterThan(15);
});

test('Runde 24: Katalogmotive spielen ab ihrer Punktzahl, der eigene Text hebt die Drohnenzahl auf seinen Bedarf', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // Drehzahlmesser spielt ab der Stufe 150 (Runde 10: Freischaltungen nur auf Stufen); ein Link mit weniger öffnet ihn mit genug Drohnen
  await page.goto(`${CFG}?anlass=launch&paket=SPARK&drohnen=100&motiv=drehzahl#konfigurator`);
  await expect(page.locator('#cfg-dronecount')).toHaveText('150');
  await expect(scene(page)).toHaveText('Drehzahlmesser, eine Formation aus dem FlyingStars-Katalog');
  await expect(field(page)).toHaveAttribute('data-points', '150');
  // ein Lichtpunkt je Schwelle auf der Spur des Reglers: bei 100 Drohnen schaltet erst 150 wieder mehrere Motive frei (Runde 10)
  await page.goto(`${CFG}?anlass=launch&paket=SPARK&drohnen=100#konfigurator`);
  const locks = page.locator('.cfg-ladder .cfg-rung');
  await expect(locks.first()).toHaveAttribute('data-at', '150'); // Runde 10: keine Einzel-Freischaltung bei 110–140
  const thresholds = await locks.evaluateAll((els) => els.map((el) => Number((el as HTMLElement).dataset.at)));
  expect(new Set(thresholds).size).toBe(thresholds.length);
  // Text: 10 Drohnen je Zeichen ohne Leerzeichen; „ANNA & BEN TOM“ = 11 Zeichen → 110 Drohnen
  const budget = page.locator('#cfg-text-budget');
  await expect(budget).toBeHidden();
  await page.locator('#cfg-text').fill('ANNA & BEN');
  await page.locator('#cfg-text').press('Enter');
  await expect(budget).toHaveText('8 von 10 Zeichen bei 100 Drohnen');
  await expect(page.locator('#cfg-dronecount')).toHaveText('100');
  await page.locator('#cfg-text').fill('ANNA & BEN TOM');
  await page.locator('#cfg-text').press('Enter');
  await expect(page.locator('#cfg-dronecount')).toHaveText('110');
  await expect(budget).toContainText('11 von 11 Zeichen bei 110 Drohnen');
  await expect(budget).toContainText('mindestens 110 Drohnen');
  // ein Absenken unter den Bedarf hält der Regler fest
  // der Wert des Reglers ist seit dem Preismodell 2027 die Position auf der geknickten Spur, nicht die Drohnenzahl
  const max = Number(await page.locator('#cfg-drones').getAttribute('max'));
  await page.locator('#cfg-drones').fill(String(Math.round(dronesToSlider(100) * max)));
  await expect(page.locator('#cfg-dronecount')).toHaveText('110');
  await expect(budget).toContainText('Mit eurem Text bleiben es mindestens 110 Drohnen');
  expect(errors).toEqual([]);
});

// ---------- Preismodell 2027 (12.12.2026): nur Anlass und Drohnenzahl ----------
// Show-Art, Paketnamen, Paket-Startpunkte und Upgrades sind raus. Der Konfigurator zeigt die Drohnenzahl groß und zählend,
// darunter den Ab-Preis aus src/content/price-model.mjs (günstigster Termin vor Frühbuchungsrabatt) und den Hinweis,
// wovon der Preis abhängt. Die Fassung der Motive (SPARK/HORIZON/ODYSSEY, intern) folgt allein der Drohnenzahl. Die Preise
// selbst prüft scripts/price-model.test.mjs ohne Browser; hier geht es um Anzeige, Bedienung und Links.
const price = (page: Page) => page.locator('#cfg-price');
const fromText = (n: number) => startingPrice(fromPrice(n), 'de');
const slider = (page: Page) => page.locator('#cfg-drones');
/** Drohnenzahl, Ab-Preis und Regler stimmen überein. */
const showsDrones = async (page: Page, n: number) => {
  await expect(droneCount(page)).toHaveText(n.toLocaleString('de-DE'));
  await expect(droneCount(page)).toHaveAttribute('data-n', String(n));
  await expect(price(page)).toHaveText(fromText(n));
  await expect(slider(page)).toHaveAttribute('aria-valuenow', String(n));
};

test('Preismodell 2027: Start bei 200 Drohnen mit Ab-Preis und Hinweis, ohne Show-Art, Paket und Upgrades', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${CFG}#konfigurator`);
  await showsDrones(page, DRONES_START);
  await expect(price(page)).toHaveText('ab 15.800 €');
  await expect(page.locator('#cfg-meta')).toHaveText('netto zzgl. Anfahrt');
  await expect(slider(page)).toHaveAttribute('aria-valuemin', '100');
  await expect(slider(page)).toHaveAttribute('aria-valuemax', '1200');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', `200 Drohnen, ${fromText(200)}`);
  for (const gone of ['#cfg-arts', '#cfg-pkg', '#cfg-pkg-label', '#cfg-upgrades', '#cfg-up-toggle', '#cfg-floor-note', '.cfg-check-list']) await expect(page.locator(gone)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Preismodell 2027: Pfeiltasten gehen 10 Drohnen, Bild-Tasten 100, Pos1/Ende an die Grenzen; der Preis zählt mit', async ({ page }) => {
  await page.goto(`${CFG}#konfigurator`);
  await showsDrones(page, 200);
  await slider(page).focus();
  await page.keyboard.press('ArrowRight');
  await showsDrones(page, 210);
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  await showsDrones(page, 190);
  await page.keyboard.press('PageUp');
  await showsDrones(page, 290);
  await page.keyboard.press('PageDown'); await page.keyboard.press('PageDown');
  await showsDrones(page, 100);
  await page.keyboard.press('ArrowLeft'); // unter 100 geht es nicht
  await showsDrones(page, 100);
  await expect(price(page)).toHaveText('ab 7.900 €');
  await page.keyboard.press('End');
  await showsDrones(page, 1200);
  await page.keyboard.press('ArrowRight');
  await showsDrones(page, 1200);
  await page.keyboard.press('Home');
  await showsDrones(page, 100);
});

test('Preismodell 2027: der Regler hat einen Knick, 100–300 Drohnen liegen auf 60 % der Spur', async ({ page }) => {
  await page.goto(`${CFG}#konfigurator`);
  const max = Number(await slider(page).getAttribute('max'));
  expect(max).toBeGreaterThan(90);
  await expect(slider(page)).toHaveValue(String(Math.round(dronesToSlider(200) * max)));
  for (const n of [300, 150, 600]) {
    const pos = Math.round(dronesToSlider(n) * max);
    await slider(page).fill(String(pos));
    await showsDrones(page, sliderToDrones(pos / max));
  }
  expect(sliderToDrones(Math.round(dronesToSlider(300) * max) / max)).toBe(300);
  expect(dronesToSlider(300)).toBeCloseTo(0.6, 2);
  // die Füllung der Spur folgt der Position, nicht der Drohnenzahl
  await slider(page).fill(String(Math.round(dronesToSlider(300) * max)));
  expect(parseFloat(await slider(page).evaluate((el) => (el as HTMLElement).style.getPropertyValue('--fill')))).toBeCloseTo(66.67, 0);
});

test('Preismodell 2027: alte Paket- und Art-Links werden zur Drohnenzahl, die Adresse verliert den Paketnamen', async ({ page }) => {
  for (const [query, n] of [['?paket=SPARK', 100], ['?paket=HORIZON', 200], ['?paket=ODYSSEY', 300], ['?art=2d', 100], ['?art=story', 300]] as const) {
    await page.goto(`${CFG}${query}#konfigurator`);
    await showsDrones(page, n);
    await expect(field(page)).toHaveAttribute('data-points', String(n));
    expect(new URL(page.url()).searchParams.get('paket')).toBeNull();
  }
});

test('Preismodell 2027: die Fassung der Motive folgt allein der Drohnenzahl (100 flach, 200+ in 3D, ab 300+ zusätzliche Großmotive)', async ({ page }) => {
  const captions: Record<number, string[]> = {};
  for (const n of [100, 200, 500]) {
    await page.goto(`${CFG}?anlass=hochzeit&drohnen=${n}#konfigurator`);
    await expect(field(page)).toHaveAttribute('data-points', String(n));
    await page.waitForTimeout(400);
    captions[n] = [];
    for (let i = 0; i < 4; i++) { captions[n].push((await scene(page).textContent()) ?? ''); await page.locator('#cfg-next').click(); }
  }
  expect(captions[100][0]).not.toBe(captions[200][0]);
  expect(new Set([...captions[100], ...captions[200], ...captions[500]]).size).toBeGreaterThanOrEqual(5);
});

test('Preismodell 2027: die Anfrage nimmt Drohnenzahl, Anlass und Ab-Preis mit, ohne Paket', async ({ page }) => {
  await page.goto(`${CFG}?anlass=hochzeit&drohnen=300#konfigurator`);
  await showsDrones(page, 300);
  for (const id of ['#cfg-cta', '#cfg-bar-cta']) {
    const link = new URL((await page.locator(id).getAttribute('href')) ?? '', page.url());
    expect(link.pathname).toBe('/drohnenshow-preise/');
    expect(link.hash).toBe('#anfrage');
    expect(link.searchParams.get('drohnen')).toBe('300');
    expect(link.searchParams.get('anlass')).toBe('privat'); // das Formular führt die Hochzeit unter „Privat“ (occasion.anlass)
    expect(link.searchParams.get('paket')).toBeNull();
    // Runde 4 (Marc, 13.12.2026): keine Zusammenfassung mehr, das Nachrichtenfeld des Formulars bleibt leer
    expect(link.searchParams.has('show')).toBe(false);
  }
  // eine Beispielzeile der Preisseite setzt die Zahl ohne Neuladen
  const row = page.locator('a[data-cfg-drones="500"]').first();
  await row.evaluate((a: HTMLElement) => a.click()); // auf dem Handy liegt die Preisleiste über der Tabelle
  await showsDrones(page, 500);
  expect(new URL(page.url()).searchParams.get('drohnen')).toBe('500');
  const link = new URL((await page.locator('#cfg-cta').getAttribute('href')) ?? '', page.url());
  expect(link.searchParams.get('drohnen')).toBe('500');
});

test('Runde 6: Aufbau – Bedienung mit Preis-Box links, Vorschau rechts; Immer dabei unter der Box; Kopfabstand', async ({ page }, info) => {
  test.skip(Boolean(info.project.use.isMobile), 'Desktop-Anordnung');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(CFG);
  // Seit 4c19a006 (20.11.2026) ist die Bühne so hoch wie das Fenster (calc(100svh - 6.75rem), sticky); unter Kopf und
  // Abstand beginnt sie im ersten Bildschirm und steht beim Scrollen ganz im Bild
  await expect(page.locator('.cfg-stage')).toBeInViewport();
  await expect(page.locator('#cfg-drones')).toBeInViewport();
  const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
  const panel = await box('#cfg'), stage = await box('.cfg-stage'), sum = await box('.cfg-sum'), always = await box('.cfg-always'), drones = await box('#cfg-drones');
  expect(panel.x + panel.width, 'Bedienung links neben der Bühne').toBeLessThanOrEqual(stage.x);
  for (const b of [sum, always]) expect(b.x + b.width, 'Preis-Box und Immer dabei in der Bedienung').toBeLessThanOrEqual(stage.x);
  expect(sum.y, 'Preis-Box unter dem Regler').toBeGreaterThan(drones.y + drones.height - 1);
  expect(always.y, 'Immer dabei unter der Preis-Box').toBeGreaterThan(sum.y + sum.height - 1);
  const h1 = await box('.cfg-head h1');
  expect(panel.y - (h1.y + h1.height), 'mehr Abstand Kopf → Werkzeug').toBeGreaterThanOrEqual(64);
  // Zahl, Ab-Preis und Hinweis stehen untereinander, die Zahl ist das größte Element der Bedienung
  const count = await box('#cfg-dronecount'), from = await box('#cfg-price'), meta = await box('#cfg-meta');
  expect(from.y).toBeGreaterThanOrEqual(count.y + count.height - 1);
  expect(meta.y).toBeGreaterThanOrEqual(from.y + from.height - 1);
  const size = (sel: string) => page.locator(sel).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(await size('#cfg-dronecount')).toBeGreaterThan(2 * await size('#cfg-price'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
});

// Runde 9: 2D-Verdichtung (dde819cd, 02.12.2026, docs/katalog-2d.md): gezeichnete Konturen werden mit festen Punktabständen
// abgetastet. Mehr Drohnen machen die Zeichnung nicht dichter, die Lichter bleiben getrennt; was die Zeichnung nicht trägt,
// bleibt dunkel. Seit dem Preismodell 2027 folgt die 2D-Fassung allein der Drohnenzahl (SPARK-Bereich bis 190 Drohnen,
// preview-policy.json). Den Punktabstand selbst prüft catalog-spark-density.test.mjs.
test('Runde 5/6: Katalogmotive zeichnen in 2D mehr als die 99 Katalogpunkte, weitere Drohnen bleiben dunkel', async ({ page }) => {
  const lit: number[] = [];
  for (const n of [150, 190]) {
    await page.goto(`${CFG}?anlass=silvester&motiv=lebkuchen&drohnen=${n}#konfigurator`);
    await expect(scene(page)).toContainText('Lebkuchen');
    await expect(field(page)).toHaveAttribute('data-points', String(n));
    // vorher leuchteten immer die 99 Katalogpunkte; jetzt trägt die Zeichnung mindestens 100 Lichter
    await expect.poll(async () => Number(await field(page).getAttribute('data-lit')), { timeout: 15_000 }).toBeGreaterThanOrEqual(100);
    await page.waitForTimeout(1500); // die Formation steht
    lit.push(Number(await field(page).getAttribute('data-lit')));
    expect(lit.at(-1)).toBeLessThanOrEqual(n);
  }
  expect(lit[1], 'bei 190 Drohnen dieselbe Zeichnung, die übrigen bleiben dunkel').toBeLessThanOrEqual(lit[0] * 1.05);
});

// Linkabgleich (19.11.2026, Preismodell 2027): ?drohnen gewinnt vor ?paket und ?art und wird auf 100–1.000 begrenzt; die Bühne
// zeigt ein Motiv mit dieser Zahl, die Seite wirft keinen Fehler.
for (const [query, want] of [
  ['?anlass=kultur&drohnen=190', { drones: 190, occasion: 'kultur' }],
  ['?art=story&drohnen=190', { drones: 190 }],
  ['?paket=ODYSSEY&drohnen=190', { drones: 190 }],
  ['?drohnen=400', { drones: 400 }],
  ['?drohnen=40', { drones: 100 }],
  ['?drohnen=5000', { drones: 1200 }],
] as const) {
  test(`Linkabgleich ${query}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${CFG}${query}#konfigurator`);
    await showsDrones(page, want.drones);
    expect(new URL(page.url()).searchParams.get('paket')).toBeNull();
    if ('occasion' in want) await expect(page.locator(`input[name=occasion][value="${want.occasion}"]`)).toBeChecked();
    await expect(field(page)).toHaveAttribute('data-points', String(want.drones));
    await expect(scene(page)).not.toHaveText('');
    expect(errors).toEqual([]);
  });
}

// ---------- Runde 10 (Marc 20.11.2026) ----------

test('Runde 10: der Konfigurator startet direkt mit dem ersten Motiv, ohne lebendige Wolke vorweg', async ({ page }) => {
  // jede Bildbeschreibung, die die Bühne ansagt; die Wolke des Einstiegs (Runde 9) hatte eine leere
  await page.addInitScript(() => {
    const seen: string[] = ((window as unknown as { __captions: string[] }).__captions = []);
    document.addEventListener('DOMContentLoaded', () => {
      const node = document.querySelector('#cfg-scene');
      if (node) new MutationObserver(() => seen.push(node.textContent ?? '')).observe(node, { childList: true, characterData: true, subtree: true });
    });
  });
  await page.goto(`${CFG}#konfigurator`);
  await expect.poll(async () => Number(await field(page).getAttribute('data-lit'))).toBeGreaterThan(0);
  await page.waitForTimeout(2500);
  const captions = await page.evaluate(() => (window as unknown as { __captions: string[] }).__captions);
  expect(captions.length).toBeGreaterThan(0);
  expect(captions.filter((c) => !c.trim()), 'keine Wolke ohne Bildbeschreibung').toEqual([]);
});

test('Runde 10: am Handy hat die Steuerleiste nur Pause, Pfeile und Tempo, über die volle Breite', async ({ page }, info) => {
  test.skip(!info.project.use.isMobile, 'schmale Breiten');
  await page.goto(`${CFG}?anlass=hochzeit#konfigurator`);
  await expect.poll(async () => Number(await field(page).getAttribute('data-lit'))).toBeGreaterThan(0);
  await expect(page.locator('#cfg-track')).toBeHidden();
  for (const id of ['#cfg-play', '#cfg-prev', '#cfg-next', '[data-rate="1"]']) await expect(page.locator(id)).toBeVisible();
  const bar = (await page.locator('#cfg-player').boundingBox())!, stage = (await page.locator('.cfg-stage').boundingBox())!;
  expect(bar.width, 'Leiste so breit wie die Bühne (abzüglich Rand)').toBeGreaterThan(stage.width - 32);
  const before = await scene(page).textContent();
  await page.locator('#cfg-next').tap();
  await expect(scene(page)).not.toHaveText(before ?? '');
});

test('Runde 10: das Motiv steht im freien Teil der Bühne, über der Steuerleiste und unter der Oberkante', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // jedes Motiv steht sofort in Ruhe
  await readableCanvases(page);
  await page.goto(`${CFG}?anlass=silvester&art=story&drohnen=600#konfigurator`);
  await expect.poll(async () => Number(await field(page).getAttribute('data-lit'))).toBeGreaterThan(0);
  for (let i = 0; i < 6; i++) {
    const r = await page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>('#cfg-field')!, k = c.width / c.getBoundingClientRect().width;
      const d = (window as unknown as { __canvasData: CanvasData }).__canvasData(c).data;
      let y0 = Infinity, y1 = -1;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const o = (y * c.width + x) * 4; if (d[o] + d[o + 1] + d[o + 2] > 300) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
      const s = document.querySelector('.cfg-stage')!.getBoundingClientRect(), p = document.querySelector('#cfg-player')!.getBoundingClientRect();
      return { top: y0 / k, bottom: y1 / k, bar: p.top - s.top, scene: document.querySelector('#cfg-scene')!.textContent };
    });
    expect(r.top, `${r.scene}: oben frei`).toBeGreaterThan(2);
    expect(r.bottom, `${r.scene}: über der Leiste`).toBeLessThan(r.bar);
    await page.locator('#cfg-next').evaluate((b) => (b as HTMLButtonElement).click());
    await page.waitForTimeout(400);
  }
});

// ---------- Runde 10b (Marc 20.11.2026) ----------

test('Runde 10b: ein X im Textfeld nimmt den eigenen Text mit einem Klick heraus, auch per Tastatur', async ({ page }) => {
  await page.goto(`${CFG}#konfigurator`);
  await expect.poll(async () => Number(await field(page).getAttribute('data-lit'))).toBeGreaterThan(0);
  const input = page.locator('#cfg-text'), clear = page.locator('#cfg-text-clear');
  await expect(clear).toBeHidden();
  await reach(page, input); await input.fill('ANNA & BEN'); await input.press('Enter');
  await expect(clear).toBeVisible();
  await expect(clear).toHaveAccessibleName('Text entfernen');
  await expect(page.locator('#cfg-styles')).toBeVisible();
  await tap(page, clear);
  await expect(input).toHaveValue('');
  await expect(clear).toBeHidden();
  await expect(page.locator('#cfg-styles')).toBeHidden(); // wie ein leeres Feld: Schriftwahl weg, Show ohne Text
  await expect(input).toBeFocused();
  // Tastatur: Tab vom Feld auf das X, Eingabe leert
  await input.fill('LISA'); await expect(clear).toBeVisible();
  await clear.focus(); await page.keyboard.press('Enter'); // Safari springt mit Tab standardmäßig nicht auf Knöpfe
  await expect(input).toHaveValue('');
  // das X steht im Feld, rechts innen, und der Text läuft nicht darunter
  await input.fill('EIN LANGER NAME HIER');
  const i = (await input.boundingBox())!, x = (await clear.boundingBox())!;
  expect(x.x + x.width).toBeLessThanOrEqual(i.x + i.width + 0.5);
  expect(x.x).toBeGreaterThan(i.x + i.width / 2);
  expect(await input.evaluate((el) => parseFloat(getComputedStyle(el).paddingRight))).toBeGreaterThanOrEqual(x.width);
});

test('Runde 10b: „Herz mit Initialen“ in der Hochzeit kommt aus dem Text-Weg (Initialen im Herz, „A & T“)', async ({ page }) => {
  await page.goto(`${CFG}?anlass=hochzeit&art=2d&drohnen=100&motiv=initialen#konfigurator`);
  await expect(scene(page)).toHaveText('Ein Herz, eure Initialen darin');
  await expect(field(page)).toHaveAttribute('data-points', '100'); // schon bei 100 Drohnen (Marc)
});

const WAPPEN = `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500" viewBox="0 0 500 500"><path d="M35 25H465L437 315Q420 438 250 478Q80 438 63 315Z" fill="#ad1b23" stroke="#ffe66c" stroke-width="16"/><path d="M220 58H280V180H412V240H280V420H220V240H88V180H220Z" fill="#ffe66c"/></svg>`;

// ---------- Logo-Schaufenster (08.12.2026) ----------
// Der Live-Konverter ist raus. Im Anlass „Logo“ zeigt der Himmel 15 geprüfte Logos (BMW raus, 15.12.2026) der Reihe nach (logo-showcase.mjs);
// links Zahl, Name, Art, ‹ Pause ›, Filter und Namen; ein eigenes Logo geht als Datei mit der Anfrage
// (tests/logo-attachment.spec.ts). Daten und Lage jedes Logos prüft src/scripts/logo-showcase.test.mjs ohne Browser.
const SHOWCASE_START = ['fckoeln', 'amazon', 'eon', 'edeka', 'eisenhuettenstadt'];
// 15.12.2026: Logo-Anlass entfallen, die Schaufenster-Tests ruhen (nur noch intern über ?entwurf=)
const openShowcase = async (page: Page, query = '?anlass=logo') => {
  await page.goto(`${CFG}${query}#konfigurator`);
  await expect(page.locator('#cfg-showcase')).toBeVisible();
  await expect(page.locator('#cfg')).toHaveAttribute('data-showcase', /.+/, { timeout: 15_000 });
};
const shown = (page: Page) => page.locator('#cfg').getAttribute('data-showcase');

test.skip('Schaufenster: Direktlinks öffnen den Logo-Anlass, Show-Bedienung tritt zurück, 1. FC Köln eröffnet', async ({ page }) => {
  for (const query of ['?anlass=logo', '?mode=logo']) {
    await openShowcase(page, query);
    await expect(page.locator('#cfg-occasion input:checked')).toHaveValue('logo');
    await expect(page.locator('#cfg')).toHaveAttribute('data-showcase', 'fckoeln');
    await expect(page.locator('#cfg-sc-n')).toHaveText('300');
    await expect(page.locator('#cfg-sc-label')).toHaveText('1. FC Köln');
    await expect(page.locator('#cfg-sc-badge')).toHaveText('Aus unseren Shows');
    await expect(page.locator('#cfg-sc-pos')).toHaveText('1 / 16');
    await expect(page.locator('#cfg-sc-chips [data-logo]:not([hidden])')).toHaveCount(16);
    await expect(page.locator('#cfg-sc-chips .cfg-sc-divider')).toHaveCount(2);
    await expect(page.locator('#cfg-sc-chips [aria-pressed="true"]')).toHaveText('1. FC Köln');
    // nur Show-Modus: Drohnenregler, Art, Preis, eigener Text; Steuerleiste (#cfg-player) bleibt fürs Tempo im Logo-Schaufenster sichtbar
    for (const sel of ['#cfg-drones', '.cfg-art', '.cfg-sum', '#cfg-text']) await expect(page.locator(sel)).toBeHidden();
    await expect(page.locator('#cfg-player')).toBeVisible();
    await expect(page.locator('#cfg-player [data-rate="1"]')).toBeVisible();
    for (const sel of ['#cfg-detail', '#cfg-examples', '#cfg-over-card', '#cfg-use-logo', '#cfg-notice', '#cfg-minimap', '#cfg-pick']) await expect(page.locator(sel)).toHaveCount(0);
    await expect(field(page)).toHaveAttribute('data-lit', '300');
  }
  await page.goto(`${CFG}#logo-showcase`);
  await expect(page.locator('#cfg-showcase')).toBeVisible();
  await expect(page.locator('#cfg-occasion input:checked')).toHaveValue('logo');
  // zurück zur Show: Regler wieder da, Schaufenster weg
  await page.locator('#cfg-back').click();
  await expect(page.locator('#cfg-showcase')).toBeHidden();
  await expect(page.locator('#cfg-drones')).toBeVisible();
  await expect(page.locator('#cfg')).not.toHaveAttribute('data-showcase', /.+/);
});

test.skip('Schaufenster: Durchlauf etwa alle 4 s in der bestellten Reihenfolge; Name anklicken hält an, Abspielen läuft weiter', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Zeitmessung einmal, die Bewegung ist überall dieselbe');
  test.setTimeout(90_000);
  await openShowcase(page);
  const seen: [string, number][] = [];
  await page.exposeFunction('__seen', (id: string, t: number) => { seen.push([id, t]); });
  await page.evaluate(() => {
    const form = document.querySelector('#cfg')!, log = () => (window as unknown as { __seen: (id: string, t: number) => void }).__seen(form.getAttribute('data-showcase') ?? '', performance.now());
    log(); new MutationObserver(log).observe(form, { attributes: true, attributeFilter: ['data-showcase'] });
  });
  await expect.poll(() => seen.length, { timeout: 25_000 }).toBeGreaterThanOrEqual(5);
  const ids = seen.map(([id]) => id);
  expect(ids.slice(0, 5)).toEqual(SHOWCASE_START);
  const gaps = seen.slice(2, 5).map(([, t], i) => (t - seen[i + 1][1]) / 1000);
  for (const g of gaps) { expect(g, `Abstand ${g.toFixed(2)} s`).toBeGreaterThan(3); expect(g).toBeLessThan(5.5); }
  // ein Name: sofort dorthin, angehalten
  await page.locator('#cfg-sc-chips [data-logo="eisenhuettenstadt"]').click();
  await expect(page.locator('#cfg')).toHaveAttribute('data-showcase', 'eisenhuettenstadt');
  await expect(page.locator('#cfg-sc-play')).toHaveAttribute('data-paused', 'true');
  await expect(page.locator('#cfg-sc-play')).toHaveAccessibleName('Abspielen');
  await expect(page.locator('#cfg-sc-n')).toHaveText('250');
  await expect(page.locator('#cfg-sc-badge')).toHaveText('Aus unseren Shows');
  await page.waitForTimeout(5500);
  expect(await shown(page)).toBe('eisenhuettenstadt');
  await page.locator('#cfg-sc-play').click();
  await expect(page.locator('#cfg-sc-play')).toHaveAttribute('data-paused', 'false');
  await expect(page.locator('#cfg')).toHaveAttribute('data-showcase', 'fckafd', { timeout: 7_000 });
  // Vor/Zurück
  await page.locator('#cfg-sc-next').click();
  await expect(page.locator('#cfg')).toHaveAttribute('data-showcase', 'nfl');
  await page.locator('#cfg-sc-prev').click();
  await page.locator('#cfg-sc-prev').click();
  await expect(page.locator('#cfg')).toHaveAttribute('data-showcase', 'eisenhuettenstadt');
  await expect(page.locator('#cfg-sc-pos')).toHaveText('6 / 16');
});

test.skip('Schaufenster trennt echte Stadtshows von Beispielen in der Gesamtansicht und im Städtefilter', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openShowcase(page);
  const chips = page.locator('#cfg-sc-chips');
  const groups = chips.locator('.cfg-sc-divider');
  const real = chips.locator('[data-logo][data-group="real"]');
  const examples = chips.locator('[data-logo][data-group="city"]');
  const headings = ['Aus unseren Shows', 'Beispiele · Städte & Länder'];
  const names = ['Bayern', 'Franken', 'Hessen', 'Stadt Hamburg'];
  await expect(groups).toHaveText(headings);
  await expect(real).toHaveCount(12);
  await expect(examples).toHaveText(names);
  await page.locator('#cfg-sc-filters label:has([value="city"])').click();
  await expect(groups).toHaveText(headings);
  await expect(real).toHaveText(['Eisenhüttenstadt', 'Stadt Nieheim']);
  await expect(examples).toHaveText(names);
  await expect(page.locator('#cfg-sc-badge')).toHaveText('Aus unseren Shows');
  await examples.first().click();
  await expect(page.locator('#cfg-sc-badge')).toHaveText('Beispiel · Stadt & Land');
  await real.last().click();
  await expect(page.locator('#cfg-sc-badge')).toHaveText('Aus unseren Shows');
  await page.locator('#cfg-sc-filters label:has([value="real"])').click();
  await expect(page.locator('#cfg')).toHaveAttribute('data-showcase', 'nieheim');
  await expect(real).toHaveCount(12);
  await expect(examples).toHaveCount(0);
  await expect(groups).toHaveCount(0);
  await page.locator('#cfg-sc-filters label:has([value="all"])').click();
  await expect(groups).toHaveText(headings);
  await expect(page.locator('#cfg')).toHaveAttribute('data-showcase', 'nieheim');
  await expect(page.locator('#cfg-sc-pos')).toHaveText('12 / 16');
});

test.skip('Schaufenster: jedes Logo steht sauber auf der Bühne über der Steuerleiste, nichts am Rand', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await readableCanvases(page);
  await openShowcase(page);
  // reduzierte Bewegung: kein Pause-Knopf, aber Namen und Vor/Zurück
  await expect(page.locator('#cfg-sc-play')).toBeHidden();
  for (const id of await page.locator('#cfg-sc-chips [data-logo]').evaluateAll((l) => l.map((x) => (x as HTMLElement).dataset.logo!))) {
    await page.locator(`#cfg-sc-chips [data-logo="${id}"]`).evaluate((b) => (b as HTMLButtonElement).click());
    await expect(page.locator('#cfg')).toHaveAttribute('data-showcase', id);
    const m = await page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>('#cfg-field')!;
      const cr = c.getBoundingClientRect(), s = document.querySelector('.cfg-stage')!.getBoundingClientRect(), p = document.querySelector('#cfg-player')!.getBoundingClientRect();
      const k = c.width / cr.width, d = (window as unknown as { __canvasData: CanvasData }).__canvasData(c).data;
      let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
      for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) { const o = (y * c.width + x) * 4; if (d[o] + d[o + 1] + d[o + 2] > 300) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
      const top = y0 / k, bottom = y1 / k, barTop = p.top - s.top;
      return { top, bottomAboveBar: barTop - bottom, left: x0 / k, right: s.width - x1 / k, W: s.width, freeH: barTop };
    });
    expect(Math.abs(m.top - m.bottomAboveBar), `${id}: oben ${m.top.toFixed(0)} px, über Leiste ${m.bottomAboveBar.toFixed(0)} px`).toBeLessThanOrEqual(0.16 * m.freeH);
    expect(Math.abs(m.left - m.right), `${id}: links ${m.left.toFixed(0)} px, rechts ${m.right.toFixed(0)} px`).toBeLessThanOrEqual(0.08 * m.W);
    expect(Math.min(m.top, m.bottomAboveBar, m.left, m.right), `${id}: am Rand oder hinter der Leiste`).toBeGreaterThan(2);
  }
});

test.skip('Schaufenster: eine Datei auf die Ablagefläche ziehen hängt sie an, ohne Umrechnung; der Himmel zeigt weiter die Logos', async ({ page }) => {
  const workers: string[] = []; page.on('worker', (w) => workers.push(w.url()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openShowcase(page);
  await page.evaluate((markup) => {
    const dt = new DataTransfer();
    dt.items.add(new File([markup], 'test-wappen.svg', { type: 'image/svg+xml' }));
    const drop = document.querySelector('#cfg-sc-drop')!;
    for (const type of ['dragenter', 'dragover']) drop.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    if (!drop.classList.contains('is-drag')) throw new Error('Drag zeigt die Ablagefläche nicht');
    drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, WAPPEN);
  await expect(page.locator('#cfg-sc-attached')).toBeVisible();
  await expect(page.locator('#cfg-sc-filename')).toHaveText('test-wappen.svg');
  await expect(page.locator('#cfg')).toHaveAttribute('data-showcase', 'flyingstars');
  await page.locator('#cfg-sc-remove').click();
  await expect(page.locator('#cfg-sc-attached')).toBeHidden();
  await expect(page.locator('#cfg-sc-drop')).toBeVisible();
  expect(workers.filter((url) => /logo-worker/.test(url))).toEqual([]);
});

test.skip('Schaufenster: der Wechsel zwischen Logos bleibt fliegbar (Grenzen wie tests/show-physics.spec.ts)', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Die Bewegung ist auf allen Geräten dieselbe.');
  test.setTimeout(300_000);
  const { expectFlyable, measure } = await import('./helpers/physics');
  await page.clock.install();
  await page.goto(`${CFG}?anlass=logo#konfigurator`);
  // der Konfigurator lädt nach; erst wenn das erste Logo auf dem Himmel steht, beginnt die Messung
  await expect(page.locator('#cfg-showcase')).toBeVisible();
  await expect.poll(async () => { await page.clock.runFor(250); return shown(page); }, { timeout: 20_000 }).toBe('flyingstars');
  await page.evaluate(() => { (window as unknown as { __showTrace: unknown[] }).__showTrace = []; });
  await page.clock.runFor(60_000); // gut 15 Logos mit 62 bis 294 Drohnen
  expect(await shown(page)).not.toBe('flyingstars');
  expectFlyable(await measure(page), 'Logo-Schaufenster', 250, 55);
});

test('Runde 3: Pfeiltasten links/rechts und Wischen auf der Bühne schalten Motive, Textfeld und Pause bleiben ungestört', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${CFG}?anlass=festival&drohnen=800#konfigurator`);
  await showsDrones(page, 800);
  await expect(field(page)).toHaveAttribute('data-beat', /\d+/);
  const firstScene = await scene(page).textContent();
  expect(firstScene).toBeTruthy();

  // Pfeil rechts → nächstes Motiv, Pfeil links → zurück
  await page.locator('#cfg-hit').focus();
  await page.keyboard.press('ArrowRight');
  await expect(scene(page)).not.toHaveText(firstScene!);
  const secondScene = await scene(page).textContent();
  await page.keyboard.press('ArrowLeft');
  await expect(scene(page)).toHaveText(firstScene!);

  // Im Textfeld stehlen Pfeiltasten keine Cursor-Navigation
  await page.locator('#cfg-text').focus();
  await page.keyboard.press('ArrowRight');
  await expect(scene(page)).toHaveText(firstScene!);

  // Touch-Swipe nach links → nächstes Motiv, ohne Pause umzuschalten
  const pausedBefore = await page.locator('#cfg-play').getAttribute('data-paused');
  await page.evaluate(() => {
    const stage = document.querySelector('.cfg-stage')!;
    const r = stage.getBoundingClientRect();
    const y = r.top + r.height * 0.4;
    const mk = (type: string, x: number) => {
      const point = { identifier: 1, target: stage, clientX: x, clientY: y, pageX: x, pageY: y };
      let ev: Event;
      try {
        const touch = new Touch(point);
        ev = new TouchEvent(type, {
          bubbles: true, cancelable: true,
          touches: type === 'touchend' ? [] : [touch],
          changedTouches: [touch],
          targetTouches: type === 'touchend' ? [] : [touch],
        });
      } catch {
        ev = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(ev, 'touches', { value: type === 'touchend' ? [] : [point] });
        Object.defineProperty(ev, 'changedTouches', { value: [point] });
      }
      stage.dispatchEvent(ev);
    };
    mk('touchstart', r.left + r.width * 0.75);
    mk('touchmove', r.left + r.width * 0.45);
    mk('touchmove', r.left + r.width * 0.25);
    mk('touchend', r.left + r.width * 0.25);
  });
  await expect(scene(page)).toHaveText(secondScene!);
  await expect(page.locator('#cfg-play')).toHaveAttribute('data-paused', pausedBefore!);
});

test('Runde 3: Synchronisierung von Formular und Konfigurator mit Persistenz und Großshow-Schutz', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${CFG}#konfigurator`);
  await showsDrones(page, 200);

  // Im Kontaktformular 400 eintragen → Konfigurator zieht mit
  const formDrones = page.locator('#anfrage input[name="drohnen"]');
  // Runde 6: die Drohnenzahl öffnet sich im Formular erst nach Anlass, Ort und Datum
  await page.locator('#f-ort').scrollIntoViewIfNeeded();
  await answerStep1Top(page, { date: 'open' });
  await formDrones.fill('400');
  await formDrones.dispatchEvent('change');
  await showsDrones(page, 400);
  await expect(price(page)).toHaveText(fromText(400));

  // Neuladen behält 400 direkt im Konfigurator (kein Zurückfallen auf 200)
  await page.reload();
  await showsDrones(page, 400);

  // Großshow 2.500 im Formular → Konfigurator kappt lokal auf 1.200, überschreibt 2.500 im Formular/State NICHT
  await page.locator('#f-ort').scrollIntoViewIfNeeded();
  await answerStep1Top(page, { date: 'open' });
  await formDrones.fill('2500');
  await formDrones.dispatchEvent('change');
  await showsDrones(page, 1200);
  await expect(formDrones).toHaveValue('2500');
  await page.reload();
  await formDrones.scrollIntoViewIfNeeded();
  await expect(formDrones).toHaveValue('2500');
  await showsDrones(page, 1200);
});

test('Runde 3: Echte Statia-Day-Showclips (Wal, Delfin & Quallen, Vogelflug) laden sauber ab 800 Drohnen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [motiv, expectText] of [
    ['walfontaene', 'Wal'],
    ['delfinqualle', 'Delfin'],
    ['vogelflug', 'Vögel'],
  ] as const) {
    await page.goto(`${CFG}?anlass=festival&drohnen=800&motiv=${motiv}#konfigurator`);
    await expect(scene(page)).toContainText(expectText);
    await expect(field(page)).toHaveAttribute('data-points', '702');
  }
  expect(errors).toEqual([]);
});

// ---------- Freischalten (23.12.2026): neue Motive zuerst, Leiter auf dem Regler, Minis „Neu“ ----------
test('Regler ziehen, kurz halten, loslassen: das neue Motiv läuft sofort, die Minis zeigen die Warteschlange', async ({ page }) => {
  await page.goto(`${CFG}?anlass=silvester&drohnen=100#konfigurator`);
  await expect.poll(async () => Number(await field(page).getAttribute('data-lit'))).toBeGreaterThan(0);
  const slider = page.locator('#cfg-drones'), minis = page.locator('.cfg-minis'), unlit = page.locator('.cfg-rung:not(.is-lit)');
  await expect(minis).toBeHidden();
  const before = await unlit.count();
  await slider.evaluate((el) => el.scrollIntoView({ block: 'end', behavior: 'instant' }));
  await page.evaluate(() => scrollBy({ top: 120, behavior: 'instant' }));
  const box = (await slider.boundingBox())!, x = (n: number) => box.x + 10 + dronesToSlider(n) * (box.width - 20), y = box.y + box.height / 2;
  await page.mouse.move(x(100), y); await page.mouse.down();
  await page.mouse.move(x(300), y, { steps: 10 });
  await page.waitForTimeout(500); // so lange hält man, bevor man loslässt: das change danach warf die Bühne früher zurück
  await page.mouse.up();
  await expect(page.locator('#cfg-toast')).toHaveText(/\d+ neue Motive freigeschaltet/);
  await expect(minis.locator('button.is-playing')).toHaveAttribute('aria-label', 'Countdown', { timeout: 3000 });
  await expect(minis.locator('b')).toHaveText('Neu');
  const width = page.viewportSize()!.width;
  await expect(minis.locator('button:not(.is-gone)')).toHaveCount(width <= 640 ? 4 : 5); // am Handy eins weniger, aber auch in der Bühne
  await expect(page.locator('.cfg-stage > .cfg-minis')).toHaveCount(1);
  expect(await unlit.count()).toBeLessThan(before);
  // ein Klick springt hin, das gespielte Motiv verlässt die Schlange
  const second = await minis.locator('button').nth(1).getAttribute('aria-label');
  await minis.locator('button').nth(1).click();
  await expect(minis.locator('button.is-playing')).toHaveAttribute('aria-label', second!);
  await expect(minis.locator('button[aria-label="Countdown"]')).toHaveCount(0);
  // zurück auf 100: nichts mehr neu
  await slider.fill('0');
  await expect(minis).toBeHidden();
});

// 23.12.2026: Kam das Bild eines Zwischenhalts (400) an, während der Regler schon auf 600 stand, löschte es das neue Ziel.
test('Zwischenhalt beim Ziehen: die Bühne landet beim Motiv der letzten Drohnenzahl', async ({ page }) => {
  test.setTimeout(90_000);
  for (const wait of [185, 215, 250]) {
    await page.goto('about:blank'); // dieselbe Adresse mit #anker lädt Chromium sonst nicht neu
    await page.goto(`${CFG}?anlass=kultur&drohnen=100#konfigurator`);
    await expect.poll(async () => Number(await field(page).getAttribute('data-lit'))).toBeGreaterThan(0);
    await page.locator('#cfg-drones').evaluate(async (node, { a, b, ms }) => {
      const el = node as HTMLInputElement, set = (f: number) => { el.value = String(Math.round(f * Number(el.max))); el.dispatchEvent(new Event('input', { bubbles: true })); };
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); set(a);
      await new Promise((done) => setTimeout(done, ms));
      set(b); el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    }, { a: dronesToSlider(400), b: dronesToSlider(600), ms: wait });
    await expect(page.locator('.cfg-minis button.is-playing')).toHaveAttribute('aria-label', 'Schallfeld', { timeout: 15_000 });
  }
});

// 24.12.2026: Ein beim Ziehen nur angespieltes Motiv galt als gesehen; der Hinweis meldete sieben, die Minis zeigten fünf.
test('Zwischenhalt beim Ziehen: das angespielte Motiv bleibt unter „Neu“', async ({ page }) => {
  await page.goto(`${CFG}?anlass=silvester&drohnen=100#konfigurator`);
  await expect.poll(async () => Number(await field(page).getAttribute('data-lit'))).toBeGreaterThan(0);
  const slider = page.locator('#cfg-drones'), minis = page.locator('.cfg-minis'), playing = minis.locator('button.is-playing');
  const drag = (type: string, n?: number) => slider.evaluate((node, { type, f }) => {
    const el = node as HTMLInputElement;
    if (f !== null) { el.value = String(Math.round(f * Number(el.max))); el.dispatchEvent(new Event('input', { bubbles: true })); }
    if (type) el.dispatchEvent(new PointerEvent(type, { bubbles: true }));
    if (type === 'pointerup') el.dispatchEvent(new Event('change', { bubbles: true }));
  }, { type, f: n === undefined ? null : dronesToSlider(n) });
  await drag('pointerdown'); await drag('', 260);
  await expect(playing).toHaveCount(1, { timeout: 15_000 });
  const teased = (await playing.getAttribute('aria-label'))!;
  await drag('pointerup', 300);
  const announced = Number((await page.locator('#cfg-toast').textContent())!.match(/\d+/)![0]);
  await expect(playing).toHaveAttribute('aria-label', 'Countdown', { timeout: 15_000 });
  expect(teased).not.toBe('Countdown');
  await expect(minis.locator(`button[aria-label="${teased}"]:not(.is-gone)`)).toHaveCount(1);
  const shown = await minis.locator('button:not(.is-gone)').count(), more = Number((await minis.locator('.cfg-minis-more').textContent())!.replace('+', '') || 0);
  expect(shown + more).toBe(announced);
});
