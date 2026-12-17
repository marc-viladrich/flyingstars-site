// Conversion-Meldung vor dem Seitenwechsel (Marc, 17.12.2026; docs/sende-ablauf.md). Das Formular meldet einen bestätigten
// Versand mit `flyingstars:lead-confirmed` und geht danach sofort zur Danke-Seite. Damit die Tags dabei nicht abreißen,
// darf ein Zuhörer (consent.ts) im Ereignis `detail.waitUntil(promise)` angeben; das Formular wartet darauf, höchstens
// LEAD_WAIT_MAX. Ohne Einwilligung gibt niemand etwas an, dann geht es ohne Wartezeit weiter. Ereignis und `requestId`
// bleiben, wie sie waren; `waitUntil` kommt nur dazu.

export const LEAD_EVENT = 'flyingstars:lead-confirmed';
/** Obergrenze, die der Seitenwechsel auf die Tags wartet (GTM `eventCallback`, gtag `event_callback`). */
export const LEAD_WAIT_MAX = 1000;

export type LeadDetail = { requestId: string; waitUntil?: (pending: Promise<unknown>) => void };

/** Formular: Ereignis auslösen; erfüllt, wenn alle angemeldeten Zusagen erledigt sind, spätestens nach `max`. */
export function confirmLead(target: EventTarget, requestId: string, max = LEAD_WAIT_MAX): Promise<void> {
  const pending: Promise<unknown>[] = [];
  const detail: LeadDetail = { requestId, waitUntil: (promise) => { pending.push(Promise.resolve(promise).catch(() => {})); } };
  target.dispatchEvent(new CustomEvent(LEAD_EVENT, { detail }));
  if (!pending.length) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, max);
    void Promise.all(pending).then(() => { clearTimeout(timer); resolve(); });
  });
}

/** Tracking: `send` bekommt einen Rückruf für „verarbeitet“; erfüllt beim ersten Rückruf, spätestens nach `max` (GTM oder
 *  gtag.js blockiert oder noch nicht geladen: dann kommt nie ein Rückruf). */
export function whenDelivered(send: (done: () => void) => void, max = LEAD_WAIT_MAX): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, max);
    const done = () => { clearTimeout(timer); resolve(); };
    try { send(done); } catch (error) { clearTimeout(timer); reject(error); }
  });
}
