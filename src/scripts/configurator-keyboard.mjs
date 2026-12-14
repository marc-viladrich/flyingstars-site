// Runde 4b (Marc, 14.12.2026, iPhone): Ein Tipp in „Euer Text“ öffnete die Bildschirmtastatur, die klebende Bühne nahm
// dann fast die ganze sichtbare Höhe ein (bzw. wurde im Querformat-Layout rechts zusammengequetscht). Jetzt weicht die Bühne
// nach oben aus wie die Kopfzeile (Klasse stage-away an der Section, show-configurator.css), solange ein Textfeld der
// Bedienung fokussiert ist und die Tastatur offen ist. Sie kommt zurück, wenn das Feld den Fokus verliert, die Tastatur
// ohne Blur schließt (Android-Zurück) oder jemand selbst nach oben wischt. Nur im gestapelten Handy-Layout (die Bühne steht
// dort über der Bedienung, CSS order 0); am Desktop und quer nebeneinander bleibt alles stehen.

/** Mindestabstand zwischen höchster gemessener und aktueller Sichthöhe, ab dem eine Tastatur als offen gilt (px) */
export const KEYBOARD_MIN = 120;
/** Hochwischen um so viele px holt die Bühne zurück */
export const REVEAL_UP = 48;

const TEXT_FIELD = 'textarea, [contenteditable=""], [contenteditable="true"], input:not([type]), input:is([type="text"], [type="search"], [type="email"], [type="tel"], [type="url"], [type="number"], [type="password"])';

/** Ist das Element ein Feld, das am Handy die Bildschirmtastatur öffnet? */
export const isTextField = (el) => !!el && typeof el.matches === 'function' && el.matches(TEXT_FIELD) && !el.disabled && !el.readOnly;

/** Gilt die Tastatur als offen? tallest = größte Sichthöhe, solange kein Textfeld fokussiert war */
export const keyboardOpen = (height, tallest) => tallest - height >= KEYBOARD_MIN;

/**
 * Reine Entscheidung je Ereignis (Unit-Test: configurator-keyboard.test.mjs).
 * state: { away, keyboardSeen, revealed }
 * event: { type: 'focus' | 'blur' | 'resize' | 'scroll-up', stacked, coarse, text, open }
 */
export function stageStep(state, event) {
  const next = { ...state };
  if (!event.stacked) return { ...next, away: false };
  switch (event.type) {
    case 'focus':
      next.revealed = false;
      next.keyboardSeen = event.open;
      // Touch-Geräte: die Tastatur kommt mit dem Fokus, die Bühne weicht sofort aus (sonst erst beim Resize, z. B. Desktop-Test)
      next.away = event.text && (event.coarse || event.open);
      return next;
    case 'resize':
      if (!event.text) return { ...next, away: false, keyboardSeen: false };
      if (event.open) { next.keyboardSeen = true; next.away = !next.revealed; return next; }
      // Tastatur zu, Feld noch fokussiert (Android-Zurück, iPad-Tastatur weg): Bühne zurück
      if (next.keyboardSeen) { next.away = false; next.keyboardSeen = false; }
      return next;
    case 'blur':
      return { away: false, keyboardSeen: false, revealed: false };
    case 'scroll-up':
      if (next.away) { next.away = false; next.revealed = true; }
      return next;
    default:
      return next;
  }
}

/** Verdrahtung im Browser: section = .cfg, stage = .cfg-stage, form = .cfg-panel */
export function stageMakesWay(section, stage, form) {
  const vv = window.visualViewport;
  const height = () => vv?.height ?? innerHeight;
  let tallest = height();
  let state = { away: false, keyboardSeen: false, revealed: false };
  let lastY = scrollY, quietUntil = 0, gestureUntil = -Infinity;
  const stacked = () => getComputedStyle(stage).order === '0' && getComputedStyle(stage).position === 'sticky';
  const coarse = () => matchMedia('(pointer: coarse)').matches || document.documentElement.dataset.pointerType === 'touch';
  const focused = () => (form.contains(document.activeElement) && isTextField(document.activeElement) ? document.activeElement : null);
  const apply = (event) => {
    const before = state.away;
    state = stageStep(state, { stacked: stacked(), coarse: coarse(), text: !!focused(), open: keyboardOpen(height(), tallest), ...event });
    section.toggleAttribute('data-keyboard', state.keyboardSeen); // Zustand zum Nachsehen (Test, Devtools)
    if (state.away !== before) {
      section.classList.toggle('stage-away', state.away);
      // Safari scrollt das Feld beim Öffnen der Tastatur nach; die Bewegung darf nicht als Hochwischen zählen
      quietUntil = performance.now() + 700;
      lastY = scrollY;
    }
  };
  form.addEventListener('focusin', (e) => { if (isTextField(e.target)) apply({ type: 'focus', text: true }); });
  form.addEventListener('focusout', () => setTimeout(() => { if (!focused()) apply({ type: 'blur' }); }, 0));
  const onResize = () => {
    if (!focused()) tallest = height(); else tallest = Math.max(tallest, height());
    quietUntil = performance.now() + 400;
    apply({ type: 'resize' });
  };
  // Tastatur: visualViewport meldet die Sichthöhe (iOS ändert innerHeight nicht); window-resize zusätzlich für Browser, die
  // stattdessen das Layout-Fenster verkleinern
  vv?.addEventListener('resize', onResize);
  addEventListener('resize', onResize);
  const arm = () => { gestureUntil = performance.now() + 250; };
  addEventListener('touchmove', arm, { passive: true });
  addEventListener('wheel', arm, { passive: true });
  addEventListener('scroll', () => {
    const y = scrollY;
    if (!state.away || performance.now() < quietUntil || performance.now() > gestureUntil) { lastY = y; return; }
    if (lastY - y >= REVEAL_UP) { apply({ type: 'scroll-up' }); lastY = y; }
    else if (y > lastY) lastY = y;
  }, { passive: true });
}
