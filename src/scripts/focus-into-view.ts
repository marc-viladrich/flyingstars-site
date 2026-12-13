// Runde 7 (Fokus-Wächter tests/focus-visible.spec.ts): WebKit scrollt eine horizontale Scroll-Spur (Anlass-Slider, Showfolge
// der Fallstudien) beim Tabben nicht mit; der fokussierte Link bleibt rechts außerhalb und sein Fokusrahmen ist nicht zu
// sehen. Liegt das fokussierte Element nicht ganz im sichtbaren Teil seiner Spur, wird es hineingeschoben (nur waagerecht,
// nur bei Tastaturfokus).
export function focusIntoView(): void {
  document.addEventListener('focusin', (event) => {
    const el = event.target as HTMLElement | null;
    if (!el || !el.matches?.(':focus-visible')) return;
    for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
      const style = getComputedStyle(up);
      if (!/(auto|scroll)/.test(style.overflowX) || up.scrollWidth <= up.clientWidth + 1) continue;
      const box = up.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (r.left < box.left || r.right > box.right) {
        // Die Karte bzw. das Element der Spur, das den Fokus enthält, an den Anfang schieben: Ein knapper Schritt („nearest“)
        // schnappt bei scroll-snap-type: x mandatory sofort zur vorigen Karte zurück
        let item: HTMLElement = el;
        while (item.parentElement && item.parentElement !== up) item = item.parentElement;
        const pad = parseFloat(style.scrollPaddingLeft) || 0;
        const left = up.scrollLeft + item.getBoundingClientRect().left - box.left - pad;
        const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
        up.scrollTo({ left: Math.max(0, left), behavior: reduce ? 'auto' : 'smooth' });
      }
      return;
    }
  });
}
