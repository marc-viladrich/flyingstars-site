import test from 'node:test';
import assert from 'node:assert/strict';
import { teamMail, confirmationMail, firstName, plainAmount, MAIL_ASSETS } from '../server/contact-mails.mjs';
import HEADLINES from '../server/mail-headlines.json' with { type: 'json' };
import { buildMime } from '../server/mime.mjs';
import { createTranslator } from '../i18n/ui.mjs';
import { contact } from '../content/contact.mjs';
import { existsSync } from 'node:fs';

const inquiry = { name: 'Anna Becker', email: 'anna@example.test', phone: '0171 2345678', occasion: 'Hochzeit', date: '2027-06-14', place: 'Schloss <b>Paffendorf</b>', art: '3D Show', drones: '200', budget: 'ca. 25.000 €', extras: ['Rohmaterial'], message: 'Hallo <script>x</script>', attachments: ['logo.svg'], locale: 'nl', page: '/nl/kontakt/', ref: 'a1b2c3d4e5f6', receivedAt: new Date('2026-12-03T13:32:00Z') };

test('Teammail: Eckdaten, Antworten-Knopf, Sprache, alles maskiert', () => {
  const mail = teamMail(inquiry);
  assert.equal(mail.subject, 'Neue Anfrage · Hochzeit · 14. Juni 2027');
  assert.match(mail.html, /mailto:anna@example\.test\?subject=Eure%20Drohnenshow%20am%2014\.%20Juni%202027/);
  assert.match(mail.html, /Anna antworten/);
  assert.match(mail.html, /Sprache der Anfrage: Niederländisch/);
  assert.match(mail.html, /Montag, 14\. Juni 2027/);
  assert.ok(!mail.html.includes('<script>') && !mail.html.includes('<b>Paffendorf'));
  assert.match(mail.text, /Nachricht:\nHallo <script>x<\/script>/);
  assert.deepEqual(mail.images, ['logo', 'line']);
});

test('Bestätigung je Sprache: Bild-Schlagzeile, kein Freitext, Vorname nur wenn plausibel', () => {
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    const mail = confirmationMail({ ...inquiry, locale, origin: 'https://flyingstars.art', contact, hasMessage: true, hasLogo: true }, t);
    assert.equal(mail.subject, t('mail.confirm.subject'));
    assert.ok(mail.images.includes(`headline_${locale}`), `${locale}: Schlagzeile als Bild`);
    assert.match(mail.html, new RegExp(`alt="${t('mail.confirm.headline').replace(/\*/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
    for (const freeText of ['Paffendorf', 'Hallo &#60;script', 'Hallo <script', '0171']) assert.ok(!mail.html.includes(freeText) && !mail.text.includes(freeText), `${locale}: ${freeText}`);
    assert.match(mail.html, /Anna/);
    assert.match(mail.html, /flyingstars\.art/);
    assert.match(mail.html, new RegExp(locale === 'de' ? 'href="https://flyingstars.art/referenzen/"' : `href="https://flyingstars.art/${locale}/`));
  }
  const t = createTranslator('de');
  const spam = confirmationMail({ ...inquiry, locale: 'de', name: 'Gewinn! https://spam.example', budget: 'jetzt klicken: spam.example', origin: 'https://flyingstars.art', contact }, t);
  assert.ok(!spam.html.includes('spam.example') && !spam.text.includes('spam.example'));
  assert.match(spam.html, /Danke für eure Anfrage!/);
});

test('Schlagzeilenbilder passen zum Text; weicht er ab, steht die Schlagzeile als Text', () => {
  for (const locale of ['de', 'en', 'nl']) {
    assert.equal(HEADLINES[locale].text, createTranslator(locale)('mail.confirm.headline'), `${locale}: node scripts/mail-headlines.mjs neu laufen lassen`);
    assert.ok(existsSync(new URL(`../../public${MAIL_ASSETS[`headline_${locale}`].path}`, import.meta.url)));
  }
  const t = (key, values) => (key === 'mail.confirm.headline' ? 'Neue *Schlagzeile*' : createTranslator('de')(key, values));
  const mail = confirmationMail({ locale: 'de', name: 'Anna', origin: 'https://flyingstars.art', contact }, t);
  assert.ok(!mail.images.some((id) => id.startsWith('headline_')));
  assert.match(mail.html, /<h1[^>]*>Neue <span class="grad"[^>]*>Schlagzeile<\/span><\/h1>/);
});

test('Hilfsregeln für Rückgaben an fremde Adressen', () => {
  assert.equal(firstName('Anna-Lena Becker'), 'Anna-Lena');
  assert.equal(firstName('www.spam.example'), '');
  assert.equal(firstName('Zoë'), 'Zoë');
  assert.equal(plainAmount('ca. 25.000 €'), 'ca. 25.000 €');
  assert.equal(plainAmount('25000'), '25000');
  assert.equal(plainAmount('ruft an: 0800'), '');
});

test('MIME: Text + HTML als alternative, Bilder als related mit Content-ID, Logo als Anhang außen', () => {
  const message = buildMime({
    from: { email: 'team@example.test', name: 'FlyingStars' }, to: 'inbox@example.test', subject: 'Test', text: 'Hallo', html: '<p>Hallo <img src="cid:logo"></p>',
    inline: [{ cid: 'logo', name: 'logo.png', type: 'image/png', bytes: new Uint8Array([1, 2, 3]) }],
    attachments: [{ name: 'kunde.svg', type: 'image/svg+xml', bytes: new Uint8Array([4]) }],
    headers: ['Auto-Submitted: auto-replied', 'Bad: zeile\r\nInjected: x'],
  });
  const order = ['multipart/mixed', 'multipart/related', 'multipart/alternative', 'text/plain', 'text/html', 'Content-ID: <logo>', 'filename="kunde.svg"'].map((s) => message.indexOf(s));
  assert.ok(order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1])), JSON.stringify(order));
  assert.match(message, /^Auto-Submitted: auto-replied\r$/m);
  assert.doesNotMatch(message, /Injected/);
  assert.throws(() => buildMime({ from: { email: 'a@example.test' }, to: 'b@example.test', subject: 's', text: 't', html: 'h', inline: [{ cid: 'x"y', type: 'image/png', bytes: new Uint8Array() }] }));
});
