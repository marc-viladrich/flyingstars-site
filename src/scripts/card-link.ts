// Ganze Karte klickbar (Runde 7): Textblöcke einer Karte mit .clickable-parent liegen über dem Link-Overlay, damit man Text
// markieren kann (global.css → Clickable-Parent). Ein Klick darauf ohne Markierung wirkt wie ein Klick auf den Hauptlink
// (.card-main); mit Strg/Cmd/Umschalt oder der mittleren Maustaste öffnet er ihn in einem neuen Tab wie ein Link.
const OWN = 'a, button, input, select, textarea, summary, label';

function follow(event: MouseEvent): void {
  const at = event.target as Element | null;
  const card = at?.closest?.('.clickable-parent');
  if (!card || at!.closest(OWN)) return; // eigene Ziele, auch das Overlay (gehört zum Hauptlink)
  if (String(getSelection() ?? '').trim()) return; // markierter Text: kein Sprung
  const main = card.querySelector<HTMLAnchorElement>('a.card-main[href]');
  if (!main) return;
  if (event.type === 'auxclick' || event.metaKey || event.ctrlKey || event.shiftKey) { window.open(main.href, '_blank', 'noopener'); return; }
  main.click();
}

export function cardLinks(): void {
  document.addEventListener('click', (event) => { if (event.button === 0 && !event.defaultPrevented) follow(event); });
  document.addEventListener('auxclick', (event) => { if (event.button === 1) follow(event); });
}
