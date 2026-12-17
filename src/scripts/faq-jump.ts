// Sprung zu einer FAQ-Kategorie ohne Fragment-Navigation des Browsers (Marc, 17.12.2026: am iPhone tat ein Tipp nichts).

const still = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('motion-paused');

/** Scrollt zur Kategorie mit dieser #id, setzt die Adresse und gibt den Fokus weiter. false, wenn es das Ziel nicht gibt. */
export function jumpTo(hash: string): boolean {
  const id = decodeURIComponent(hash.replace(/^#/, ''));
  const target = id ? document.getElementById(id) : null;
  if (!target) return false;
  target.scrollIntoView({ behavior: still() ? 'instant' : 'smooth', block: 'start' });
  if (location.hash !== `#${id}`) history.pushState(null, '', `#${id}`);
  // Wie beim echten Ankersprung: Tab geht ab der Kategorie weiter. Fokus ohne eigenen Scroll, Rahmen nur im Tastaturmodus.
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
  return true;
}
