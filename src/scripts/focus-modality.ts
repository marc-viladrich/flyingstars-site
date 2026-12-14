// Runde 8 (Marc, 14.12.2026: „on mobile wenn ich das Hamburger-Menü öffne, zeigt das Logo einen Fokusrahmen. Bitte solche
// automatischen Fokusrahmen ausschalten, wenn man nicht proaktiv Tab auf der Tastatur benutzt“): Safari entscheidet bei
// Fokus per Skript (showModal() fokussiert das erste Element im Dialog, .focus() beim Schließen) selbst, ob :focus-visible
// greift, und zeigt den Rahmen auch nach einem Tipp. Darum merkt sich die Seite, womit zuletzt bedient wurde:
// html[data-input="pointer"] nach Maus/Finger/Stift, "keyboard" nach einer Taste. global.css blendet Fokusrahmen im
// Zeigermodus aus (außer in Textfeldern, dort zeigt der Rahmen, wohin getippt wird). Wer danach Tab drückt, schaltet in
// den Tastaturmodus, bevor der Fokus wandert, und sieht den Rahmen sofort. Wächter: tests/focus-visible.spec.ts.
const IGNORED = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn']);

export function focusModality(): void {
  const root = document.documentElement;
  const set = (mode: 'pointer' | 'keyboard') => { if (root.dataset.input !== mode) root.dataset.input = mode; };
  const pointer = (event: PointerEvent) => {
    const type = event.pointerType === 'mouse' ? 'mouse' : 'touch';
    if (root.dataset.pointerType !== type) root.dataset.pointerType = type;
  };
  document.addEventListener('pointerdown', event => { pointer(event); set('pointer'); }, { capture: true, passive: true });
  // Auf Hybridgeräten schaltet eine tatsächliche Mausbewegung Hover wieder ein.
  document.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' && root.dataset.pointerType === 'touch') pointer(event);
  }, { capture: true, passive: true });
  document.addEventListener('keydown', (event) => {
    // Tastenkürzel (Cmd+R, Strg+F) sind keine Tastaturbedienung der Seite
    if (IGNORED.has(event.key) || event.metaKey || event.ctrlKey) return;
    set('keyboard');
  }, { capture: true });
}
