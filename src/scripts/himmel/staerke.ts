// Schriftstärke der Verlaufsworte (docs/DESIGN.md → Himmel; Runde 9): Der Begriff (.grad) steht dünn (300) und füllt sich, wenn
// er über 58 % der Fensterhöhe steht, in einem Schwung zur Stärke der Überschrift. Jedes Wort steht in einer Hülle (.st-w) mit
// unsichtbarer Kopie in Endstärke (::before, data-t), die allein die Breite bestimmt: kein Versatz, kein anderer Umbruch. Jedes
// Wort malt den Verlauf selbst, am ganzen Begriff ausgerichtet (WebKit malt background-clip: text nicht in inline-blocks).
// Begründungen und Maße: himmel.css; Wächter: scripts/staerke-glow.test.mjs. Im Editor-Build (data-afe) wird nichts umgebaut.

const SEL = ':is(h1, h2, h3) .grad';
// Runde 16 (Marc: „sobald der erste Pixel des Headings sichtbar ist“): kein Rand, kein Schwellenwert
const LATE = '0% 0% 0% 0%';

function stack(el: HTMLElement, weight: string): void {
  if (el.classList.contains('st-bereit')) return;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent) texts.push(n as Text);
  for (const text of texts) {
    const frag = document.createDocumentFragment();
    // nur an umbrechbarem Leerraum teilen; geschützte Leerzeichen („Kein&nbsp;Müll.“) bleiben im Wort
    for (const part of text.textContent!.split(/([ \t\n\r\f]+|\u00AD)/)) {
      if (!part) continue;
      if (/^([ \t\n\r\f]+|\u00AD)$/.test(part)) { frag.append(part); continue; }
      const w = document.createElement('span'); w.className = 'st-w'; w.dataset.t = part;
      const v = document.createElement('span'); v.className = 'st-v'; v.textContent = part;
      w.append(v); frag.append(w);
    }
    text.replaceWith(frag);
  }
  // Satzzeichen direkt danach („Feuerwerk, …“) in die letzte Hülle, in Farbe und Stärke der Überschrift: nach einem
  // inline-block bricht Chromium sonst vor dem Komma um
  const next = el.nextSibling, last = [...el.querySelectorAll<HTMLElement>('.st-w')].pop();
  const m = next?.nodeType === 3 && last && el.lastChild === last ? /^[,.;:!?)»“…]+/.exec(next.textContent ?? '') : null;
  if (m && next && last) {
    next.textContent = next.textContent!.slice(m[0].length);
    // Farbe malt der Hintergrund des Worts (himmel.css): eine eigene Füllfarbe malte Safari schwarz
    const p = document.createElement('span'); p.className = 'st-p'; p.textContent = m[0];
    p.style.fontWeight = weight;
    last.firstElementChild!.append(p); last.dataset.t += m[0];
  }
  el.classList.add('st-bereit');
}

const PAD = 0.3; // em, Malfläche des Worts über seine Hülle hinaus (himmel.css .grad .st-v)
function verlauf(el: HTMLElement): (() => void) | undefined {
  const frags = [...el.getClientRects()]; if (!frags.length) return;
  const fs = parseFloat(getComputedStyle(el).fontSize) || 16;
  const ink = getComputedStyle(el.parentElement ?? el).color;
  const total = frags.reduce((n, q) => n + q.width, 0) - [...el.querySelectorAll('.st-p')].reduce((n, p) => n + p.getBoundingClientRect().width, 0);
  const writes = [] as (() => void)[];
  for (const w of el.querySelectorAll<HTMLElement>('.st-w')) {
    const q = w.getBoundingClientRect(), mid = q.top + q.height / 2;
    let i = frags.findIndex((f) => mid >= f.top && mid <= f.bottom); if (i < 0) i = 0;
    const offset = frags.slice(0, i).reduce((n, f) => n + f.width, 0) + (q.left - frags[i].left);
    const v = w.firstElementChild as HTMLElement;
    const punct = v.querySelector('.st-p');
    writes.push(() => {
      v.style.setProperty('--st-bw', `${(total / fs).toFixed(4)}em`);
      v.style.setProperty('--st-bx', `${(PAD - offset / fs).toFixed(4)}em`);
      if (punct) v.style.setProperty('--st-ink', ink);
    });
  }
  return () => { for (const write of writes) write(); };
}

const live = () => document.documentElement.classList.contains('reveal') && 'IntersectionObserver' in window;
// Hüllen sofort beim Import (vor dem ersten Bild); staerke() startet nur die Auslöser
const words = [...document.querySelectorAll<HTMLElement>(SEL)];
const enabled = live();
const weights = words.map((el) => el.closest('[data-afe]') || !enabled ? null : getComputedStyle(el.parentElement ?? el).fontWeight);
for (const [i, el] of words.entries()) {
  const weight = weights[i];
  if (weight === null) el.classList.add('st-an');
  else stack(el, weight);
}
const stacked = words.filter((el) => el.classList.contains('st-bereit'));
// Erster Abschnitt sofort, jedes weitere Wort eine Bildschirmhöhe vorher: alle auf einmal kosteten rund 200 ms Layout.
const opening = document.querySelector('main')?.firstElementChild;
const near = new Set(stacked.filter((el) => opening?.contains(el)));
const ausrichten = (els: Iterable<HTMLElement> = near) => { for (const write of [...els].map(verlauf)) write?.(); };
if (stacked.length) {
  ausrichten();
  const io = new IntersectionObserver((entries) => {
    const els = entries.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement);
    for (const el of els) { io.unobserve(el); near.add(el); }
    ausrichten(els);
  }, { rootMargin: '100% 0px' });
  for (const el of stacked) if (!near.has(el)) io.observe(el);
  (document.fonts?.ready ?? Promise.resolve()).then(() => ausrichten());
  let raf = 0; addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => ausrichten()); }, { passive: true });
}

export function staerke(): void {
  const pending = words.filter((el) => !el.classList.contains('st-an'));
  if (!pending.length) return;
  const enter = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      target.classList.add('st-an');
      enter.unobserve(target);
    }
  }, { rootMargin: LATE, threshold: 0 });
  for (const el of pending) enter.observe(el);
}
