import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { parse } from 'yaml';
import { teamMail, confirmationMail, sourceMail, firstName, receivedAt, SOURCE_LABEL, MAIL_ASSETS, escapeHtml } from '../server/contact-mails.mjs';
import { bookingTarget, confirmationLinks } from '../content/mail-links.mjs';
import LOGO from '../server/mail-logo.json' with { type: 'json' };
import WORDMARK from '../data/wordmark.json' with { type: 'json' };
import { SOURCE_IDS } from '../content/inquiry-source.mjs';
import { buildMime } from '../server/mime.mjs';
import { createTranslator } from '../i18n/ui.mjs';
import { contact } from '../content/contact.mjs';

const inquiry = { name: 'Anna Becker', email: 'anna@example.test', phone: '0171 2345678', company: 'Becker & Söhne', occasion: 'Hochzeit', date: '2027-06-14', place: 'Schloss <b>Paffendorf</b>', drones: '200', from: '13.400 €', budget: 'ca. 25.000 €', extras: ['Rohmaterial'], message: 'Hallo <script>x</script>\nzweite Zeile', attachments: ['logo.svg'], locale: 'nl', page: 'flyingstars.art/nl/kontakt/', ref: 'a1b2c3d4e5f6', receivedAt: new Date('2026-12-03T13:32:00Z') };

test('Teammail: Eingang lesbar oben, „Anfrage beantworten“ mit Zitat, Sprache, alles maskiert', () => {
  const mail = teamMail(inquiry);
  assert.equal(mail.subject, 'Neue Anfrage · Hochzeit · 14. Juni 2027');
  assert.equal(receivedAt(inquiry.receivedAt), 'Donnerstag, 3. Dezember um 14:32 Uhr');
  assert.match(mail.html, /Neue Anfrage · Donnerstag, 3\. Dezember um&nbsp;14:32&nbsp;Uhr<\/p>/);
  assert.doesNotMatch(mail.html, /Eingegangen am/);
  const href = /href="(mailto:[^"]+)"/.exec(mail.html)[1].replace(/&#38;/g, '&');
  const url = new URL(href);
  assert.equal(url.searchParams.get('subject'), 'Eure Drohnenshow am 14. Juni 2027');
  const body = url.searchParams.get('body');
  assert.match(body, /^Hallo Anna,\r\n/);
  assert.match(body, /Eure Anfrage vom 3\. Dezember 2026:\r\n> Anlass: Hochzeit/);
  assert.match(body, /> Hallo <script>x<\/script>\r\n> zweite Zeile$/);
  assert.match(mail.html, />Anfrage beantworten</);
  assert.match(mail.html, /Sprache<\/td><td[^>]*>Niederländisch/, 'Sprache in den Eckdaten');
  assert.match(mail.html, /Formular<\/td><td[^>]*><a href="https:\/\/flyingstars\.art\/nl\/kontakt\/"/, 'Formular in den Eckdaten');
  assert.match(mail.html, /Montag, 14\. Juni 2027/);
  assert.ok(!mail.html.includes('<script>') && !mail.html.includes('<b>Paffendorf'));
  assert.match(mail.text, /Nachricht:\nHallo <script>x<\/script>/);
  assert.deepEqual(mail.images, ['logo', 'line']);
  // Preismodell 2027: Drohnenzahl und Ab-Preis in einer Zeile statt Art der Show
  assert.match(mail.html, /Show<\/td><td[^>]*>200 Drohnen · ab 13\.400 €/);
  assert.match(teamMail({ ...inquiry, dronesSuggested: true }).html, /200 Drohnen \(Richtwert\) · ab 13\.400 €/);
});

test('Bestätigung je Sprache: Schlagzeile als Text, gibt alles zurück, was geschickt wurde', () => {
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    const mail = confirmationMail({ ...inquiry, locale, origin: 'https://flyingstars.art', contact }, t);
    assert.equal(mail.subject, t('mail.confirm.subject'));
    assert.deepEqual(mail.images, ['logo', 'line', 'chopper']);
    assert.match(mail.html, /<h1 class="h1"[^>]*>[^<]+<span class="grad"[^>]*>[^<]+<\/span>/, `${locale}: Verlaufswort im Text`);
    for (const sent of ['Anna Becker', 'anna@example.test', '0171 2345678', 'Becker &#38; Söhne', 'Schloss &#60;b&#62;Paffendorf', 'ca. 25.000 €', 'Hallo &#60;script&#62;x&#60;/script&#62;<br>zweite Zeile', 'logo.svg']) {
      assert.ok(mail.html.includes(sent), `${locale}: ${sent}`);
    }
    assert.ok(mail.html.includes(`${t('mail.confirm.drones', { n: '200' })} · ${t('mail.confirm.fromPrice', { price: '13.400 €' })}`), `${locale}: Drohnen und Ab-Preis`);
    assert.ok(!mail.html.includes('<script>') && !mail.html.includes('<b>Paffendorf'));
    assert.match(mail.text, new RegExp(`${t('mail.confirm.message')}:\\nHallo <script>x</script>`));
    // Klicks aus der Bestätigung (src/content/mail-links.mjs): Referenzen und Zwischenseite /termin/, mit Kampagnenparametern
    const prefix = locale === 'de' ? '' : `/${locale}`;
    const refs = { de: '/referenzen/', en: '/en/our-work/', nl: '/nl/onze-shows/' }[locale];
    const utm = (content) => `?utm_source=inquiry_confirmation&utm_medium=email&utm_content=${content}`;
    for (const url of [`https://flyingstars.art${prefix}/termin/${utm('video_call')}`, `https://flyingstars.art${refs}${utm('references')}`]) {
      assert.ok(mail.html.includes(`href="${escapeHtml(url)}"`), `${locale}: Link ${url}`);
      assert.ok(mail.text.includes(`: ${url}`), `${locale}: Textfassung ${url}`);
    }
    assert.ok(!mail.html.includes('calendly.com') && !mail.text.includes('calendly.com'), `${locale}: Buchung nur über /termin/`);
    assert.ok(!/utm_[^"\s]*(anna|becker|a1b2c3d4e5f6)/i.test(mail.html + mail.text), `${locale}: keine Personendaten in den Kampagnenparametern`);
    assert.match(mail.html, new RegExp(`src="cid:logo" width="${LOGO.width}" height="${LOGO.height}" alt="FlyingStars"`));
  }
  const t = createTranslator('de');
  const odd = confirmationMail({ ...inquiry, locale: 'de', name: 'www.spam.example', origin: 'https://flyingstars.art', contact }, t);
  assert.match(odd.html, /Danke für eure Anfrage!/); // Anrede ohne Vornamen, wenn der Name keiner ist
});

test('Zwischenseite /termin/ leitet fest an die Buchungsseite aus contact.json weiter, mit denselben Parametern', () => {
  assert.equal(bookingTarget(), `${contact.video.href}?utm_source=inquiry_confirmation&utm_medium=email&utm_content=video_call`);
  assert.equal(bookingTarget({ video: { href: 'https://example.test/x?a=1#b' } }), 'https://example.test/x?a=1&utm_source=inquiry_confirmation&utm_medium=email&utm_content=video_call#b');
  for (const locale of ['de', 'en', 'nl']) assert.match(confirmationLinks(locale).booking, /^\/(?:(?:en|nl)\/)?termin\/\?/);
});

test('Herkunftsantwort als HTML-Mail mit den Bezeichnungen der Danke-Seite', () => {
  const labels = parse(readFileSync(new URL('../content/pages/danke.yaml', import.meta.url), 'utf8')).sections[0].options;
  assert.deepEqual(Object.keys(SOURCE_LABEL), SOURCE_IDS);
  for (const { value, label } of labels) assert.equal(SOURCE_LABEL[value], label, value);
  const mail = sourceMail({ value: 'andere', text: 'Messe <i>Köln</i>', ref: 'a1b2c3d4e5f6', locale: 'de', receivedAt: inquiry.receivedAt });
  assert.equal(mail.subject, 'Quelle zur Anfrage · Andere · Nr. a1b2c3d4e5f6');
  assert.match(mail.html, /<h1[^>]*>Andere: Messe &#60;i&#62;Köln/);
  assert.match(mail.html, /Nr\.&nbsp;a1b2c3d4e5f6/);
  assert.match(mail.text, /Wo genau: Messe <i>Köln<\/i>/);
  assert.deepEqual(mail.images, ['logo', 'line']);
});

test('Logo: Bild vorhanden, Website und Mail nutzen den Original-Schriftzug', () => {
  for (const asset of Object.values(MAIL_ASSETS)) assert.ok(existsSync(new URL(`../../public${asset.path}`, import.meta.url)), asset.path);
  assert.ok(WORDMARK.width / WORDMARK.cap > 11 && WORDMARK.width / WORDMARK.cap < 11.5, 'scripts/wordmark.py neu laufen lassen');
  const css = readFileSync(new URL('../styles/global.css', import.meta.url), 'utf8');
  assert.match(css, /\.logo \.wordmark svg \{[^}]*width: calc\(6\.92em \+ 10 \* var\(--logo-track\)\)/);
  const logo = readFileSync(new URL('../components/Logo.astro', import.meta.url), 'utf8');
  assert.match(logo, /<span class="wordmark"><svg viewBox=\{`0 0 \$\{wordmark\.width\} \$\{wordmark\.height\}`\}/);
  assert.doesNotMatch(logo, /FLYINGST/);
  assert.match(readFileSync(new URL('../../scripts/mail-logo.mjs', import.meta.url), 'utf8'), /src\/data\/wordmark\.json/);
});

test('Vorname nur, wenn der Name wie einer aussieht', () => {
  assert.equal(firstName('Anna-Lena Becker'), 'Anna-Lena');
  assert.equal(firstName('www.spam.example'), '');
  assert.equal(firstName('Zoë'), 'Zoë');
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

test('MIME-Verlauf, Testbetreff hinter „Re: “ und Blindkopie auch in Produktion', async () => {
  const { mailConfig, testSubject } = await import('../server/contact-mail.ts');
  const from = { email: 'team@example.test', name: 'FlyingStars' };
  const root = buildMime({ from, to: 'a@example.test', subject: 's', text: 't', thread: { id: 'a1b2c3d4e5f6' } });
  assert.match(root, /^Message-ID: <anfrage-a1b2c3d4e5f6@example\.test>\r$/m);
  assert.doesNotMatch(root, /^In-Reply-To:/m);
  const answer = buildMime({ from, to: 'a@example.test', subject: 'Re: s', text: 't', thread: { id: 'a1b2c3d4e5f6', reply: true } });
  assert.match(answer, /^In-Reply-To: <anfrage-a1b2c3d4e5f6@example\.test>\r$/m);
  assert.match(answer, /^References: <anfrage-a1b2c3d4e5f6@example\.test>\r$/m);
  assert.doesNotMatch(answer, /^Message-ID: <anfrage-/m);
  assert.doesNotMatch(buildMime({ from, to: 'a@example.test', subject: 's', text: 't', thread: { id: 'x>\r\nBcc: y' } }), /Bcc|anfrage-/);
  assert.equal(testSubject('Re: Neue Anfrage'), 'Re: [Test FlyingStars-Formular] Neue Anfrage');
  assert.equal(testSubject('Neue Anfrage'), '[Test FlyingStars-Formular] Neue Anfrage');
  const base = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587', SMTP_USER: 'u', SMTP_PASS: 'p', CONTACT_FROM: 'team@example.test', CONTACT_TO: 'team@example.test' };
  assert.deepEqual(mailConfig({ ...base, CONTACT_BCC: 'marc@example.test' }).recipients, ['team@example.test', 'marc@example.test']);
  assert.deepEqual(mailConfig({ ...base, CONTACT_BCC: 'kein-postfach' }).recipients, ['team@example.test']);
  assert.deepEqual(mailConfig({ ...base, CONTACT_BCC: 'marc@example.test, moritz@example.test,kein-postfach' }).recipients, ['team@example.test', 'marc@example.test', 'moritz@example.test']);
  assert.deepEqual(mailConfig({ ...base, CONTACT_TEST_COPY: 'kopie@example.test' }).recipients, ['team@example.test'], 'Testkopie nur im Testmodus');
});

test('„Re: “ steht im Betreff als Klartext vor den kodierten Wörtern', () => {
  const m = buildMime({ from: { email: 'team@example.test' }, to: 'a@example.test', subject: 'Re: Neue Anfrage · Privat', text: 't' });
  assert.match(m, /^Subject: Re: =\?UTF-8\?Q\?Neue_Anfrage/m);
});
