import assert from 'node:assert/strict';
import test from 'node:test';

async function fixture(t) {
  const requests = [];
  const widgets = [];
  const api = {
    render(_container, options) {
      widgets.push(options);
      return String(widgets.length);
    },
    remove() {},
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
  return { contactTurnstile, requests, widgets };
}

const container = (sitekey) => ({ dataset: { turnstile: sitekey } });
const flushRender = () => new Promise(resolve => setImmediate(resolve));

test('no Turnstile request on initialization or step 1, exactly one request in step 2', async (t) => {
  const { contactTurnstile, requests, widgets } = await fixture(t);
  const check = contactTurnstile(container('site-key'), 'nl');
  assert.equal(requests.length, 0);
  check.showStep(0);
  assert.equal(requests.length, 0);
  check.showStep(1);
  check.showStep(1);
  assert.deepEqual(requests.map(script => script.src), [
    'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
  ]);
  requests[0].onload();
  await flushRender();
  assert.equal(widgets.length, 1);
  assert.equal(widgets[0].language, 'nl');
  assert.equal(widgets[0].appearance, 'interaction-only');

  widgets[0].callback('first-token');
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
