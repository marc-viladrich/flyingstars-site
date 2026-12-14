/** Ein Klick, Zeigen mit der Maus und Escape teilen sich denselben Zustand.
 * Insbesondere darf ein nach dem Tippen erhaltenes :focus-within die Liste
 * nicht erneut einblenden. Ohne JS bleiben die CSS-Regeln für Fokus nutzbar. */
export function navigationDrops(root: Document) {
  const drops = [...root.querySelectorAll<HTMLElement>('.nav .nav-drop, .language-switch')].flatMap(drop => {
    const toggle = drop.querySelector<HTMLButtonElement>('.nav-drop-toggle, .lang-btn');
    const list = drop.querySelector<HTMLElement>(':scope > ul, :scope > .lang-pop');
    return toggle && list ? [{drop, toggle, list, hover: false}] : [];
  });
  type Drop = typeof drops[number];
  const visible = (d: Drop) => d.drop.classList.contains('is-open') ||
    (d.hover && !d.drop.classList.contains('is-dismissed'));
  const sync = (d: Drop) => {
    const open = visible(d);
    d.toggle.setAttribute('aria-expanded', String(open));
    d.list.inert = !open;
  };
  const close = (d: Drop) => {
    d.drop.classList.remove('is-open');
    d.drop.classList.toggle('is-dismissed', d.hover);
    sync(d);
  };
  const reset = () => drops.forEach(d => { d.hover = false; close(d); });
  drops.forEach(d => {
    d.drop.classList.add('is-ready');
    sync(d);
    d.toggle.addEventListener('click', () => {
      // Ein per Maus angezeigter Sprachwähler lässt sich mit dem ersten Klick fixieren.
      if (visible(d) && (!d.toggle.classList.contains('lang-btn') || d.drop.classList.contains('is-open'))) {
        close(d);
        return;
      }
      drops.forEach(other => { if (other !== d) close(other); });
      d.drop.classList.remove('is-dismissed');
      d.drop.classList.add('is-open');
      sync(d);
    });
    d.drop.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return;
      drops.forEach(other => { if (other !== d && !other.list.contains(root.activeElement)) close(other); });
      d.hover = true;
      sync(d);
    });
    d.drop.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'mouse') return;
      d.hover = false;
      d.drop.classList.remove('is-dismissed');
      if (d.list.contains(root.activeElement)) d.drop.classList.add('is-open');
      sync(d);
    });
    d.drop.addEventListener('focusout', event => {
      if (event.relatedTarget instanceof Node && !d.drop.contains(event.relatedTarget)) close(d);
    });
  });
  root.addEventListener('pointerdown', event => {
    for (const d of drops) {
      if (!d.hover && !visible(d)) continue;
      if (event.pointerType !== 'mouse') d.hover = false;
      if (!(event.target instanceof Node) || !d.drop.contains(event.target)) close(d);
      else sync(d);
    }
  });
  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    for (const d of drops) {
      if (!visible(d)) continue;
      event.preventDefault(); // Erst die Sprachliste schließen, der Dialog bleibt offen.
      const inside = d.drop.contains(root.activeElement);
      close(d);
      if (inside) d.toggle.focus({preventScroll:true});
    }
  });
  root.defaultView?.addEventListener('pageshow', reset);
  return reset;
}

/** Dialog im obersten Layer belassen, bis sein eigener Ausblender beendet ist.
 * Bei Pause, reduzierter Bewegung oder ohne Transition schließt er unmittelbar. */
export function dismissMenu(menu: HTMLDialogElement) {
  if (!menu.open || menu.classList.contains('is-closing')) return;
  menu.classList.add('is-closing');
  const fade = menu.getAnimations?.().find(a => 'transitionProperty' in a && a.transitionProperty === 'opacity');
  const finish = () => { if (menu.open && menu.classList.contains('is-closing')) menu.close(); };
  if (fade) void fade.finished.then(finish, finish);
  else finish();
}
