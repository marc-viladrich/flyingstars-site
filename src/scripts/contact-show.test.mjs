// Anfrageformular Runde 5 (03.12.2026): Art der Show, Drohnenzahl und Richtpreis folgen derselben Logik wie der
// Konfigurator, und der Endpoint prüft die Mindestzahl je Art. node --experimental-strip-types --test src/scripts/contact-show.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOW_ARTS, artMin, dronesAfterArtChange, commitDrones, showBudget, droneStops, DRONES_MAX, TWO_D_LIMIT } from '../content/show-packages.ts';
import { INQUIRY_ART_MIN } from '../content/inquiry.mjs';
import { contactPost } from '../../functions/api/contact.ts';

test('Mindestzahl je Art: Endpoint und Formular nutzen dieselben Werte (2D 100, 3D 200, 3D+ 300)', () => {
  assert.deepEqual(Object.fromEntries(SHOW_ARTS.map((a) => [a, artMin(a)])), { '2d': 100, '3d': 200, story: 300 });
  for (const art of SHOW_ARTS) assert.equal(INQUIRY_ART_MIN[art], artMin(art), art);
});

test('Wechsel der Art wie im Konfigurator: größere Art hebt an, kleinere schlägt ihre Einstiegszahl vor, 2D unter 400', () => {
  assert.deepEqual(dronesAfterArtChange('2d', 'story', 150), { drones: 300, note: 'floor' });
  assert.deepEqual(dronesAfterArtChange('story', '3d', 100), { drones: 200, note: 'floor' });
  assert.deepEqual(dronesAfterArtChange('story', '3d', 500), { drones: 200, note: 'floor' });
  assert.deepEqual(dronesAfterArtChange('3d', 'story', 450), { drones: 500, note: null }); // 3D+ in 100er-Stufen
  assert.deepEqual(dronesAfterArtChange('3d', '2d', 250), { drones: 100, note: 'floor' });
  assert.deepEqual(dronesAfterArtChange('story', '2d', 800, 450), { drones: droneStops('2d').filter((s) => s < TWO_D_LIMIT).at(-1), note: 'twoDMax' });
  assert.deepEqual(dronesAfterArtChange(undefined, '3d', 120), { drones: 200, note: 'floor' });
  for (const from of SHOW_ARTS) for (const to of SHOW_ARTS) for (let n = 100; n <= DRONES_MAX; n += 10) {
    const { drones } = dronesAfterArtChange(from, to, n);
    assert.ok(drones >= artMin(to) && droneStops(to).includes(drones), `${from}→${to} ${n}: ${drones}`);
  }
});

test('Getippte Drohnenzahl: unter der Mindestzahl angehoben, über 1000 gekappt, 2D ab 400 wird 3D, sonst unverändert', () => {
  assert.deepEqual(commitDrones('story', 100), { art: 'story', drones: 300, note: 'floor' });
  assert.deepEqual(commitDrones('3d', 199), { art: '3d', drones: 200, note: 'floor' });
  assert.deepEqual(commitDrones('3d', 230), { art: '3d', drones: 230, note: null });
  assert.deepEqual(commitDrones('2d', 450), { art: '3d', drones: 450, note: 'twoDMax' });
  assert.deepEqual(commitDrones('3d', 1500), { art: '3d', drones: DRONES_MAX, note: 'max' });
});

test('Richtpreis folgt Art und Drohnenzahl (dieselbe Funktion wie die Preisbox des Konfigurators)', () => {
  assert.equal(showBudget('2d', 100), 7900);
  assert.equal(showBudget('3d', 200), 15900);
  assert.equal(showBudget('story', 300), 34900);
  assert.ok(showBudget('story', 400) > showBudget('story', 300));
  assert.ok(showBudget('3d', 300) > showBudget('3d', 200));
  assert.notEqual(showBudget('3d', 300), showBudget('story', 300));
});

const env = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASS: 'p', CONTACT_FROM: 'form@example.test', CONTACT_TO: 'inbox@example.test', SITE_NAME: 'FlyingStars' };
const fields = { name: 'Testperson', email: 'test@example.test', anlass: 'unternehmen', ort: 'Essen', 'datum-offen': 'ja' };
const post = (values) => contactPost(async () => {})({ request: new Request('https://site.example.test/api/contact', { method: 'POST', body: new URLSearchParams({ ...fields, ...values }), headers: { accept: 'application/json' } }), env });

test('Endpoint prüft die Mindestzahl je Art auch ohne JavaScript', async () => {
  const low = await post({ art: 'story', drohnen: '100' });
  assert.equal(low.status, 400);
  assert.match((await low.json()).detail, /3D\+ Show braucht mindestens 300 Drohnen/);
  for (const [art, drohnen] of [['3d', '200'], ['story', '300'], ['2d', '100'], ['offen', '100']]) assert.equal((await post({ art, drohnen })).status, 200, `${art} ${drohnen}`);
});
