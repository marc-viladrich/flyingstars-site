import assert from 'node:assert/strict';
import test from 'node:test';

async function fixture(t) {
  const requests = [];
  const widgets = [];
  const resets = [];
  const api = {
    render(_container, options) {
      widgets.push(options);
      return String(widgets.length);
    },
    remove() {},
    reset(id) { resets.push(id); },
  };
  Object.defineProperties(globalThis, {
    document: {
      configurable: true,
      value: {
        createElement(tag) {
          assert.equal(tag, 'script');
          return { remove() {} };
        },
        head: { append(script) { requests.push(script); } },
      },
    },
    window: { configurable: true, value: { turnstile: api } },
  });
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
  });
  const { contactTurnstile } = await import('./contact-turnstile.ts?' + t.name);
  return { contactTurnstile, requests, widgets, resets };
}

const container = (sitekey) => {
  const attrs = new Set();
  return { dataset: { turnstile: sitekey }, attrs, toggleAttribute(name, on) { if (on) attrs.add(name); else attrs.delete(name); } };
};
const flushRender = () => new Promise(resolve => setImmediate(resolve));

test('no Turnstile request on initialization or on any step change; the script loads once, on submit', async (t) => {
  const { contactTurnstile, requests, widgets } = await fixture(t);
  const check = contactTurnstile(container('site-key'), 'nl');
  assert.equal(requests.length, 0);
  check.showStep(0);
  check.showStep(1);
  check.showStep(0);
  check.showStep(1);
  // Marc, 03.12.2026: die Prüfung ruckelte beim Schrittwechsel – erst das Absenden lädt und prüft
  assert.equal(requests.length, 0);
  const first = check.getToken();
  assert.deepEqual(requests.map(script => script.src), [
    'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
  ]);
  requests[0].onload();
  await flushRender();
  assert.equal(widgets.length, 1);
  assert.equal(widgets[0].language, 'nl');
  assert.equal(widgets[0].appearance, 'interaction-only');
  widgets[0].callback('first-token');
  assert.equal(await first, 'first-token');
  assert.equal(await check.getToken(), 'first-token');
  widgets[0]['expired-callback']();
  const refreshed = check.getToken();
  widgets[0].callback('fresh-token');
  assert.equal(await refreshed, 'fresh-token');

  check.discard();
  const next = check.getToken();
  await flushRender();
  widgets[1].callback('next-request-token');
  assert.equal(await next, 'next-request-token');
  assert.equal(requests.length, 1);
  assert.equal(contactTurnstile(container(''), 'de'), undefined);
});

test('retry after script load failure and after an incomplete challenge', async (t) => {
  const { contactTurnstile, requests, widgets } = await fixture(t);
  const check = contactTurnstile(container('site-key'), 'de');
  check.showStep(1);
  const loading = check.getToken();
  requests[0].onerror();
  await assert.rejects(loading, /verification unavailable/);

  const challenge = check.getToken();
  requests[1].onload();
  await flushRender();
  widgets[0]['timeout-callback']();
  await assert.rejects(challenge, /verification unavailable/);

  const retry = check.getToken();
  await flushRender();
  widgets[1].callback('confirmed-token');
  assert.equal(await retry, 'confirmed-token');
});

test('back and forward reuse the widget, but back cancels a submission waiting for a token', async (t) => {
  const { contactTurnstile, requests, widgets } = await fixture(t);
  const check = contactTurnstile(container('site-key'), 'de');
  check.showStep(1);
  const first = check.getToken();
  requests[0].onload();
  await flushRender();
  widgets[0].callback('valid-token');
  assert.equal(await first, 'valid-token');

  check.showStep(0);
  await assert.rejects(check.getToken(), /verification unavailable/);
  check.showStep(1);
  assert.equal(await check.getToken(), 'valid-token');
  assert.equal(widgets.length, 1);

  widgets[0]['expired-callback']();
  const waiting = check.getToken();
  await flushRender();
  check.showStep(0);
  await assert.rejects(waiting, /verification unavailable/);
  check.showStep(1);
  await flushRender();
  assert.equal(widgets.length, 1, 'kein neues Widget allein durch den Schrittwechsel');
  const again = check.getToken();
  await flushRender();
  widgets[1].callback('again-token');
  assert.equal(await again, 'again-token');
  assert.equal(requests.length, 1);
});

test('a failed widget retries on submit, not on step changes', async (t) => {
  const { contactTurnstile, requests, widgets } = await fixture(t);
  const check = contactTurnstile(container('site-key'), 'de');
  check.showStep(1);
  const first = check.getToken();
  requests[0].onload();
  await flushRender();
  widgets[0]['error-callback']();
  await assert.rejects(first, /verification unavailable/);
  check.showStep(0);
  check.showStep(1);
  await flushRender();
  assert.equal(widgets.length, 1);

  const retry = check.getToken();
  await flushRender();
  widgets[1].callback('confirmed-token');
  assert.equal(await retry, 'confirmed-token');
});

test('prewarm checks once, silently, and the token is ready when the form is sent', async (t) => {
  const { contactTurnstile, requests, widgets } = await fixture(t);
  const slot = container('site-key');
  const check = contactTurnstile(slot, 'de');
  check.prewarm();
  assert.equal(requests.length, 0, 'nicht in Schritt 1');
  check.showStep(1);
  assert.equal(requests.length, 0, 'nicht beim Öffnen von Schritt 2');
  // jeder Tastendruck ruft prewarm: genau ein Skript, genau ein Widget
  check.prewarm(); check.prewarm(); check.prewarm();
  assert.equal(requests.length, 1);
  assert.deepEqual([...slot.attrs].sort(), ['data-quiet', 'inert'], 'der Platz des Widgets bleibt zu');
  requests[0].onload();
  await flushRender();
  check.prewarm();
  assert.equal(widgets.length, 1);
  assert.equal(check.ready, false);
  widgets[0].callback('warm-token');
  assert.equal(check.ready, true);
  assert.equal(await check.getToken(), 'warm-token');
  assert.equal(slot.attrs.size, 0, 'beim Senden darf eine sichtbare Prüfung erscheinen');
  assert.equal(widgets.length, 1);
  // der Token ist einmalig: nach dem Versand beginnt alles neu, auch die Vorab-Prüfung
  check.discard();
  assert.equal(check.ready, false);
  check.prewarm();
  await flushRender();
  assert.equal(widgets.length, 2);
});

test('prewarm survives back and forward: nothing renders in step 1, the next input starts it again', async (t) => {
  const { contactTurnstile, requests, widgets } = await fixture(t);
  const slot = container('site-key');
  const check = contactTurnstile(slot, 'de');
  check.showStep(1);
  check.prewarm();
  check.showStep(0); // zurück, bevor das Skript da ist
  requests[0].onload();
  await flushRender();
  assert.equal(widgets.length, 0);
  assert.equal(slot.attrs.size, 0);
  assert.equal(check.ready, false);
  check.showStep(1);
  check.prewarm();
  await flushRender();
  assert.equal(widgets.length, 1);
  widgets[0].callback('token');
  check.showStep(0);
  assert.equal(check.ready, false, 'in Schritt 1 wird nicht gesendet');
  check.showStep(1);
  assert.equal(check.ready, true, 'das Widget und sein Token bleiben über Zurück und Weiter bestehen');
  check.prewarm();
  assert.equal(widgets.length, 1);
  assert.equal(requests.length, 1);
});

test('a failed or timed-out prewarm does not retry while typing; sending checks again as before', async (t) => {
  const { contactTurnstile, requests, widgets } = await fixture(t);
  const check = contactTurnstile(container('site-key'), 'de');
  check.showStep(1);
  check.prewarm();
  requests[0].onload();
  await flushRender();
  widgets[0]['timeout-callback']();
  check.prewarm(); check.prewarm();
  await flushRender();
  assert.equal(widgets.length, 1);
  assert.equal(check.ready, false);
  const sending = check.getToken();
  await flushRender();
  assert.equal(widgets.length, 2);
  widgets[1].callback('fresh');
  assert.equal(await sending, 'fresh');
});

test('prewarm with an unreachable script tries once; sending loads the script again', async (t) => {
  const { contactTurnstile, requests, widgets } = await fixture(t);
  const slot = container('site-key');
  const check = contactTurnstile(slot, 'de');
  check.showStep(1);
  check.prewarm();
  requests[0].onerror();
  await flushRender();
  assert.equal(slot.attrs.size, 0);
  check.prewarm(); check.prewarm();
  assert.equal(requests.length, 1);
  const retry = check.getToken();
  assert.equal(requests.length, 2);
  requests[1].onload();
  await flushRender();
  widgets[0].callback('online');
  assert.equal(await retry, 'online');
});

test('a token close to its 300 s lifetime is not sent: the widget is reset and checked again', async (t) => {
  const { contactTurnstile, requests, widgets, resets } = await fixture(t);
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const check = contactTurnstile(container('site-key'), 'de');
  check.showStep(1);
  check.prewarm();
  requests[0].onload();
  await flushRender();
  widgets[0].callback('early');
  t.mock.timers.tick(269_000);
  assert.equal(check.ready, true);
  assert.equal(await check.getToken(), 'early');
  t.mock.timers.tick(2_000); // 271 s: weniger als 30 s Rest
  assert.equal(check.ready, false);
  const renewed = check.getToken();
  await flushRender();
  assert.deepEqual(resets, ['1']);
  widgets[0].callback('renewed');
  assert.equal(await renewed, 'renewed');
  assert.equal(widgets.length, 1);
});

test('an interactive challenge is reported to the form', async (t) => {
  const { contactTurnstile, requests, widgets } = await fixture(t);
  const seen = [];
  const check = contactTurnstile(container('site-key'), 'de', { interactive: (open) => seen.push(open) });
  check.showStep(1);
  const sending = check.getToken();
  requests[0].onload();
  await flushRender();
  widgets[0]['before-interactive-callback']();
  widgets[0]['after-interactive-callback']();
  widgets[0].callback('solved');
  assert.equal(await sending, 'solved');
  assert.deepEqual(seen, [true, false]);
});
