// Echte Show-Logos als Motive (15.12.2026, Logo-Modus entfallen): Name und Punktzahl in der Motivliste stimmen mit
// showcase-logos.json überein, jedes Logo spielt ab seiner Punktzahl, Unternehmen führt die Firmenlogos früh, Gemeinden die
// Stadtlogos, und das Bild behält die echten Logofarben samt Kennzeichen für Vignette und Hinweis.
// Aufruf: node --test src/scripts/show-logos.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { OCCASIONS, SHOW_LOGOS, playable } from '../content/show-configurator.js';

const data = JSON.parse(fs.readFileSync(new URL('../../public/media/logo-modus/showcase-logos.json', import.meta.url), 'utf8'));
globalThis.fetch = async () => ({ ok: true, json: async () => data });
const byId = new Map(data.logos.map((l) => [l.id, l]));
const occ = (id) => OCCASIONS.find((o) => o.id === id);
const logosIn = (id) => occ(id).motifs.filter((m) => m.realLogo).map((m) => m.realLogo);

test('Name und Punktzahl je Show-Logo wie in showcase-logos.json, nur echte Show-Logos', () => {
  for (const [id, [label, n]] of Object.entries(SHOW_LOGOS)) {
    const l = byId.get(id);
    assert.ok(l, `${id} fehlt in der Datei`);
    assert.equal(l.category, 'real', `${id}: kein echtes Show-Logo`);
    assert.equal(label, l.label, `${id}: Name`);
    assert.equal(n, l.n, `${id}: Punktzahl`);
  }
});

test('Unternehmen: Firmenlogos in den ersten 60 %; Gemeinden: Stadtlogos; Konzerte & Festivals: FCK AFD und Bokkenrijders; sonst nirgends', () => {
  const launch = occ('launch').motifs;
  assert.deepEqual(logosIn('launch'), ['amazon', 'puma', 'sparkasse', 'eon', 'spotify', 'edeka', 'nfl', 'fckoeln']);
  for (const m of launch.filter((x) => x.realLogo)) assert.ok(launch.indexOf(m) < launch.length * 0.6, `${m.realLogo} zu weit hinten`);
  assert.deepEqual(logosIn('festival'), ['nieheim', 'eisenhuettenstadt']);
  assert.deepEqual(logosIn('kultur'), ['fckafd', 'bokkenrijders']);
  for (const o of OCCASIONS) if (!['launch', 'festival', 'kultur'].includes(o.id)) assert.deepEqual(logosIn(o.id), [], o.id);
});

test('jedes Logo spielt ab seiner Punktzahl (nie mit weniger Drohnen) und danach in jeder größeren Show', () => {
  for (const o of OCCASIONS) for (const m of o.motifs.filter((x) => x.realLogo)) {
    const n = SHOW_LOGOS[m.realLogo][1];
    for (const [pkg, v] of Object.entries(m.tiers)) assert.ok(v.minDrones >= n, `${m.id} ${pkg}: ab ${v.minDrones} < ${n} Punkte`);
    for (const d of [m.minDrones, 400, 800, 1200].filter((x) => x >= m.minDrones)) {
      const pkg = d < 200 ? 'SPARK' : d < 300 ? 'HORIZON' : 'ODYSSEY';
      assert.ok(playable(m, pkg, d), `${m.id} spielt nicht bei ${d}`);
    }
  }
});

test('Szene: echte Punkte und Farben, dunkle Reserve, Kennzeichen realLogo', async () => {
  const { prepareShowLogo } = await import('./scenes/show-logos.js');
  const render = await prepareShowLogo('spotify', 400);
  const { beats: [b] } = render('Spotify');
  assert.equal(b.realLogo, 'Spotify');
  assert.equal(b.pts.length, 400);
  assert.deepEqual(b.pts[0].slice(3), [0x28, 0xe0, 0x66]);
  const o = [0, 0, 0, 1]; b.live(b.pts[399], 399, 0, o); assert.equal(o[3], 0, 'Reserve bleibt dunkel');
});

test('Runde 11: jedes Logo sitzt vertikal mittig im Einpassrahmen (Reserve für den Hinweis oben und unten gleich)', async () => {
  const { prepareShowLogo } = await import('./scenes/show-logos.js');
  for (const id of Object.keys(SHOW_LOGOS)) {
    const { beats: [b] } = (await prepareShowLogo(id, 1200))(id);
    const k = byId.get(id).n, ys = (ps) => ps.map((p) => p[1]), mid = (v) => (Math.min(...v) + Math.max(...v)) / 2;
    const logoYs = b.fitPts.slice(0, -2).map((p) => p[1]);
    assert.ok(Math.abs(mid(ys(b.fitPts)) - mid(logoYs)) < 1e-9, `${id} nicht mittig`);
    assert.ok(Math.min(...ys(b.fitPts)) < Math.min(...logoYs), `${id} ohne Platz unten`);
    assert.ok(k > 0);
  }
});

test('Referenz-Links zeigen auf bestehende Fallstudien', () => {
  for (const [id, [, , ref]] of Object.entries(SHOW_LOGOS)) if (ref) assert.ok(fs.existsSync(new URL(`../content/projects/${ref}.md`, import.meta.url)), `${id}: Referenz ${ref} fehlt`);
  const puma = OCCASIONS.find((o) => o.id === 'launch').motifs.find((m) => m.realLogo === 'puma');
  assert.ok(Object.values(puma.tiers).every((v) => v.ref === 'puma-bundesliga'));
});
