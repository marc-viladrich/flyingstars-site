// Runde 7 (Marc, 13.12.2026): „Show mit diesen Extras anfragen“ scrollte mobil nur bis zur Überschrift der Anfrage. Auf dem
// Desktop stehen Überschrift und Formular nebeneinander, dort ist die Section das richtige Ziel. Gestapelt (unter 1000 px,
// InquiryFormStyles.astro → --nav-collapsed) folgen auf die Überschrift erst Gesichter und Kontaktwege, dann das Formular:
// Dort ist das Formular das Ziel. Entschieden wird an der echten Lage (Formular unter dem Kopf), nicht an einer zweiten
// Breakpoint-Zahl. Alle Wege zur Anfrage laufen hierüber: Ankunft mit #anfrage (site.ts, auch von anderen Seiten und mit
// neuen Parametern wie ?extras=), Links auf derselben Seite (site.ts; contact.ts lädt erst nahe am Formular) und die
// Paketkarten (contact.ts).

export const INQUIRY_ID = 'anfrage';

/** Das Element, zu dem ein Sprung zur Anfrage scrollt: gestapelt das Formular, nebeneinander die Section. */
export function inquiryTarget(section: HTMLElement | null = document.getElementById(INQUIRY_ID)): HTMLElement | null {
  if (!section) return null;
  const form = section.querySelector<HTMLElement>('#inquiry-form');
  const intro = section.querySelector<HTMLElement>('.inquiry > .intro');
  if (!form || !intro) return section;
  const stacked = form.getBoundingClientRect().top >= intro.getBoundingClientRect().bottom - 1;
  return stacked ? form : section;
}

/** Zur Anfrage scrollen (Abstand unter der festen Kopfzeile kommt aus scroll-padding-top in global.css). */
export function scrollToInquiry(behavior: ScrollBehavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'): boolean {
  const target = inquiryTarget();
  if (!target) return false;
  target.scrollIntoView({ behavior, block: 'start' });
  // Unterwegs nachladende Inhalte (Bilder, Schwarm, Formular) verschieben das Ziel: steht die Seite still, einmal nachjustieren,
  // solange niemand selbst scrollt
  let user = false, last = -1, tries = 0;
  const mine = () => { user = true; };
  const inputs = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
  inputs.forEach((type) => addEventListener(type, mine, { once: true, passive: true }));
  const settle = () => {
    if (!user && Math.abs(scrollY - last) > 1 && tries++ < 15) { last = scrollY; setTimeout(settle, 200); return; }
    inputs.forEach((type) => removeEventListener(type, mine));
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    if (!user && Math.abs(target.getBoundingClientRect().top - pad) > 8) target.scrollIntoView({ behavior: 'instant', block: 'start' });
  };
  setTimeout(settle, 300);
  return true;
}

/** Links auf #anfrage derselben Seite (gleicher Pfad und gleiche Parameter): eigenes Ziel statt des Browser-Sprungs. */
export function interceptInquiryLinks(): void {
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!link || link.target === '_blank') return;
    const url = new URL(link.href, location.href);
    if (url.hash !== `#${INQUIRY_ID}` || url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search) return;
    const target = inquiryTarget();
    if (!target || target.id === INQUIRY_ID) return; // nebeneinander: Browser-Sprung wie bisher
    event.preventDefault();
    if (location.hash !== url.hash) history.pushState(null, '', url.hash);
    scrollToInquiry();
  });
}
