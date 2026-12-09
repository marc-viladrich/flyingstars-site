// Anfrageformular Runde 8 (Marc, 03.12.2026): Wer im Formular viel herumprobiert, bekommt einmal je Sitzung einen kleinen
// Hinweis auf den Konfigurator (unsure-hint.ts). Hier nur die Zählregel, ohne DOM, damit sie testbar ist
// (src/scripts/unsure-count.test.mjs).
//
// Gezählt werden echte Änderungen an Art der Show, Drohnenzahl, Budget und Extras:
// - nur, wenn sich der Wert des Felds wirklich ändert (Pfeiltaste hoch und wieder runter sind zwei Änderungen, das
//   change-Ereignis beim Verlassen des Felds danach keine dritte);
// - Änderungen an Drohnenzahl oder Budget kurz hintereinander (gedrückt gehaltene Pfeiltaste, Tippen) zählen als eine;
//   jeder Klick auf eine Art oder ein Extra zählt einzeln (schnelles Durchklicken ist genau das Herumprobieren);
// - die Vorbelegung (Adresse, Logo aus dem Konfigurator) ist der Ausgangswert und zählt nicht.

/** Ab so vielen Änderungen erscheint der Hinweis (Vorgabe: 10–15). */
export const UNSURE_AFTER = 12;
/** Änderungen an demselben Zahlenfeld innerhalb dieser Zeit (ms) zählen als eine. */
export const UNSURE_MERGE_MS = 1200;
/** Felder, deren Eingaben zusammengefasst werden (Tasten, Tippen); Pills zählen je Klick. */
export const UNSURE_MERGED = ['drohnen', 'budget'];

/**
 * @param {{ after?: number, merge?: number, merged?: string[], now?: () => number }} [opts]
 * @returns {{ seed(field: string, value: string): void, note(field: string, value: string): boolean, readonly count: number }}
 */
export function unsureCounter({ after = UNSURE_AFTER, merge = UNSURE_MERGE_MS, merged = UNSURE_MERGED, now = () => Date.now() } = {}) {
  const values = new Map();
  let count = 0, lastField = '', lastAt = -Infinity;
  return {
    /** Ausgangswert eines Felds (Vorbelegung), zählt nicht. */
    seed(field, value) { values.set(field, value); },
    /** Eine Eingabe; true, sobald die Schwelle erreicht ist. */
    note(field, value) {
      if (values.get(field) === value) return count >= after;
      values.set(field, value);
      const t = now();
      if (field !== lastField || t - lastAt > merge || !merged.includes(field)) count++;
      lastField = field; lastAt = t;
      return count >= after;
    },
    get count() { return count; },
  };
}
