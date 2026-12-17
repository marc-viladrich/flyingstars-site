// Seitenwechsel nach dem Versand wartet auf die Conversion-Meldung (lead-handoff.ts, docs/sende-ablauf.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { confirmLead, whenDelivered, LEAD_EVENT, LEAD_WAIT_MAX } from './lead-handoff.ts';

const id = '12345678-1234-4123-8123-123456789abc';
const elapsed = async (promise) => { const t0 = performance.now(); await promise; return performance.now() - t0; };

/** Zuhörer wie consent.ts im GTM-Zweig: mit Einwilligung genau ein dataLayer-Push, sonst nichts */
function tracking(target, { consent, gtm }) {
  const dataLayer = [];
  const seen = [];
  target.addEventListener(LEAD_EVENT, (event) => {
    seen.push(event.detail.requestId);
    if (!consent) return;
    const entry = { event: 'fs_lead_confirmed', fs_lead_id: event.detail.requestId };
    event.detail.waitUntil(whenDelivered((done) => {
      dataLayer.push({ ...entry, eventCallback: done });
      if (gtm === 'callback') setTimeout(() => dataLayer.at(-1).eventCallback(), 30); // GTM hat die Tags ausgelöst
      // gtm === 'blocked': Container geladen, aber kein Rückruf (Werbeblocker, langsames Netz)
    }));
  });
  return { dataLayer, seen };
}

test('ohne Einwilligung: Ereignis genau einmal, kein Push, Seitenwechsel ohne Wartezeit', async () => {
  const target = new EventTarget();
  const { dataLayer, seen } = tracking(target, { consent: false });
  const ms = await elapsed(confirmLead(target, id));
  assert.deepEqual(seen, [id]);
  assert.equal(dataLayer.length, 0);
  assert.ok(ms < 20, `wartete ${ms} ms`);
});

test('ohne Zuhörer (Consent-Skript nicht geladen): sofort weiter', async () => {
  assert.ok(await elapsed(confirmLead(new EventTarget(), id)) < 20);
});

test('mit Einwilligung: wartet auf eventCallback, nicht länger', async () => {
  const target = new EventTarget();
  const { dataLayer, seen } = tracking(target, { consent: true, gtm: 'callback' });
  const ms = await elapsed(confirmLead(target, id));
  assert.deepEqual(seen, [id]);
  assert.equal(dataLayer.length, 1);
  assert.equal(dataLayer[0].event, 'fs_lead_confirmed');
  assert.equal(dataLayer[0].fs_lead_id, id);
  assert.ok(ms >= 25 && ms < 300, `wartete ${ms} ms`);
});

test('mit Einwilligung, Rückruf bleibt aus: Obergrenze, dann weiter', async () => {
  const target = new EventTarget();
  const { dataLayer } = tracking(target, { consent: true, gtm: 'blocked' });
  const ms = await elapsed(confirmLead(target, id, 150));
  assert.equal(dataLayer.length, 1);
  assert.ok(ms >= 140 && ms < 400, `wartete ${ms} ms`);
});

test('Obergrenze ist 1 s und gilt auch in whenDelivered selbst', async () => {
  assert.equal(LEAD_WAIT_MAX, 1000);
  const ms = await elapsed(whenDelivered(() => {}, 80));
  assert.ok(ms >= 70 && ms < 300, `wartete ${ms} ms`);
});

test('mehrere Tags (gtag-Zweig: conversion + generate_lead): wartet auf beide', async () => {
  const target = new EventTarget();
  target.addEventListener(LEAD_EVENT, (event) => {
    for (const after of [20, 60]) event.detail.waitUntil(whenDelivered((done) => setTimeout(done, after)));
  });
  const ms = await elapsed(confirmLead(target, id));
  assert.ok(ms >= 55 && ms < 300, `wartete ${ms} ms`);
});

test('ein Fehler beim Push hält den Seitenwechsel nicht auf', async () => {
  const target = new EventTarget();
  target.addEventListener(LEAD_EVENT, (event) => event.detail.waitUntil(whenDelivered(() => { throw new Error('kaputt'); })));
  assert.ok(await elapsed(confirmLead(target, id)) < 50);
});

test('Formular: Seitenwechsel erst nach „Gesendet“ und Meldung, keine zweite Leiste, kein Zwischenpanel', () => {
  const src = readFileSync(new URL('./contact.ts', import.meta.url), 'utf8');
  assert.match(src, /await Promise\.all\(\[progress\.done\(\), tracked\]\);\s*location\.assign\(/);
  assert.doesNotMatch(src, /SENT_DELAY|data-sent-next|is-sent/);
  assert.equal(src.match(/confirmLead\(window, result\.requestId\)/g)?.length, 1, 'Meldung genau einmal, nur mit requestId');
  const markup = readFileSync(new URL('../components/sections/ContactForm.astro', import.meta.url), 'utf8');
  assert.doesNotMatch(markup, /sent-next|sent-bar|send-route|data-send-variant/);
  const consent = readFileSync(new URL('./consent.ts', import.meta.url), 'utf8');
  assert.match(consent, /eventCallback: done/);
  assert.match(consent, /event_callback: done/);
});
