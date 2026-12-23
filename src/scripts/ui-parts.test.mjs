import test from 'node:test';
import assert from 'node:assert/strict';
import { withTexts } from '../i18n/ui-parts.mjs';

test('withTexts: ohne Teile sofort, sonst erst der Text, dann das Modul; ein Fehler gibt den nächsten Versuch frei', async () => {
  assert.equal(await withTexts('ui:szenen', async () => 1), 1);
  const added = [];
  globalThis.__FS_UI_PARTS__ = { szenen: '/media/i18n/de.szenen.js' };
  globalThis.document = { createElement: () => ({ remove() {} }), head: { append: (script) => added.push(script) } };
  try {
    let ran = 0;
    const load = async () => ++ran;
    const failed = withTexts('ui:szenen', load);
    added[0].onerror();
    await assert.rejects(failed, /szenen/);
    assert.equal(ran, 0);
    const first = withTexts('ui:szenen', load), second = withTexts('ui:szenen+konfigurator', load);
    assert.equal(added.length, 2, 'gleichzeitige Aufrufe teilen einen Download');
    assert.equal(ran, 0);
    added[1].onload();
    await Promise.all([first, second]);
    assert.equal(ran, 2);
  } finally { delete globalThis.__FS_UI_PARTS__; delete globalThis.document; }
});
