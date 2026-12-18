import { fileURLToPath } from 'node:url';
// Monatsbericht (public/api/_lib/report.php, monthly-report.php): Monatsgrenzen in Europe/Berlin, Teilmonat ab Launch,
// Vormonatsvergleich, leere Daten, Anfragen aus Serverzählung oder Fathom, Fathom-Antworten als Fixtures.
// Braucht PHP ≥ 8.4 (PHP_BIN), sonst übersprungen. docs/monatsbericht.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PHP = process.env.PHP_BIN || 'php';
const php = spawnSync(PHP, ['-r', 'echo PHP_VERSION;'], { encoding: 'utf8' });
const skip = php.status !== 0 || !/^8\.(?:[4-9]|\d\d)/.test(php.stdout) ? `PHP ≥ 8.4 fehlt (${PHP})` : false;
const harness = fileURLToPath(new URL('./monthly-report/harness.php', import.meta.url));
const FEB = JSON.parse(readFileSync(new URL('./monthly-report/fixtures/fathom-2027-02.json', import.meta.url), 'utf8'));
const run = (job) => {
  const result = spawnSync(PHP, ['-d', 'display_errors=stderr', harness], { input: JSON.stringify(job), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (result.status !== 0) throw Error(`PHP: ${result.stderr}${result.stdout.slice(0, 2000)}`);
  return JSON.parse(result.stdout);
};
const call = (fn, ...args) => run({ op: 'eval', fn, args });
const NB = ' ';

/** Zähler-Ablage mit n Zeilen je Monat (nur feste IDs, wie leads.php sie schreibt). */
const leadsDir = (months, since = '2026-12-19') => {
  const dir = mkdtempSync(join(tmpdir(), 'fs-report-leads-'));
  writeFileSync(join(dir, '.since'), since + '\n');
  for (const [month, rows] of Object.entries(months)) {
    writeFileSync(join(dir, `${month}.csv`), 'zeit,anlass,sprache,drohnen,richtwert\n' + rows.map(([day, occ, bucket]) => `${month}-${day}T12:00:00+01:00,${occ},de,${bucket},0\n`).join(''));
  }
  return dir;
};

test('Monatsgrenzen in Berliner Zeit: Standardmonat, Vormonat, Teilmonat ab Launch, laufender Monat, Schaltjahr', { skip }, () => {
  assert.equal(call('default_month', '2026-12-31T23:30:00Z'), '2026-12', '00:30 am 1.1. in Berlin → Dezember');
  assert.equal(call('default_month', '2026-12-31T22:59:00Z'), '2026-11', '23:59 am 31.12. in Berlin → noch November');
  assert.equal(call('default_month', '2027-03-01T06:00:00Z'), '2027-02');
  assert.equal(call('previous_month', '2027-01'), '2026-12');
  assert.equal(call('previous_month', '2027-03'), '2027-02');

  const dec = call('report_period', '2026-12', '2026-12-15', '2027-01-01T06:00:00Z');
  assert.deepEqual([dec.from, dec.to, dec.lateStart, dec.running, dec.partial, dec.empty], ['2026-12-15', '2026-12-31', true, false, true, false]);
  assert.equal(call('period_range', dec), '15.–31.12.2026');
  assert.equal(call('period_short', dec), 'Dezember (ab 15.12.)');
  const running = call('report_period', '2026-12', '2026-12-15', '2026-12-18T15:00:00Z');
  assert.deepEqual([running.from, running.to, running.running], ['2026-12-15', '2026-12-18', true]);
  assert.equal(call('report_period', '2026-11', '2026-12-15', '2027-01-01T06:00:00Z').empty, true, 'vor dem Launch: kein Zeitraum');
  const feb = call('report_period', '2028-02', '2026-12-15', '2028-03-01T06:00:00Z');
  assert.deepEqual([feb.from, feb.to, feb.partial], ['2028-02-01', '2028-02-29', false]);
  assert.throws(() => call('report_period', '2027-13', '', '2028-01-01T00:00:00Z'));
  // Einmaliger Teilzeitraum (Dezember vor dem Relaunch): abgeschnitten, nicht laufend
  const cut = call('report_period', '2026-12', '2026-12-01', '2026-12-18T15:00:00Z', '2026-12-16');
  assert.deepEqual([cut.from, cut.to, cut.lateStart, cut.running, cut.cut, cut.partial], ['2026-12-01', '2026-12-16', false, false, true, true]);
  assert.equal(call('period_range', cut), '1.–16.12.2026');
});

test('Vergleich: Prozent nur gegen einen vollen Vormonat, gegen einen Teilmonat nur der Wert, ohne Vormonat nichts', { skip }, () => {
  const full = call('report_period', '2027-01', '2026-12-15', '2027-03-01T06:00:00Z');
  const part = call('report_period', '2026-12', '2026-12-15', '2027-02-01T06:00:00Z');
  const none = call('report_period', '2026-11', '2026-12-15', '2027-01-01T06:00:00Z');
  assert.equal(call('compare', 16, 12, full), `Januar: 12 · +33${NB}%`);
  assert.equal(call('compare', 9, 12, full), `Januar: 12 · −25${NB}%`);
  assert.equal(call('compare', 12, 12, full), `Januar: 12 · ±0${NB}%`);
  assert.equal(call('compare', 4, 0, full), 'Januar: 0', 'keine Prozentzahl gegen null');
  assert.equal(call('compare', 1200, 520, part), 'Dezember (ab 15.12.): 520');
  assert.equal(call('compare', 3, 1, none), null);
  assert.equal(call('compare', 3, 1, null), null);
  assert.equal(call('compare', 150, 163, full, 'duration'), `Januar: 2:43${NB}min · −8${NB}%`);
  assert.equal(call('de_pct', 1, 209), `0,5${NB}%`);
  assert.equal(call('de_pct', 1, 0), '–');
  assert.equal(call('de_int', 12345), '12.345');
});

test('Fathom-Abfragen: Zeitraum in Berlin, nur die echte Domain, Ereignisse über site_id und Namen', { skip }, () => {
  const out = run({ op: 'report', month: '2026-12', now: '2027-01-01T06:00:00Z', fathom: {} });
  const total = out.calls.find((c) => c.key === 'total@2026-12-15');
  assert.equal(total.query.date_from, '2026-12-15 00:00:00');
  assert.equal(total.query.date_to, '2026-12-31 23:59:59');
  assert.equal(total.query.timezone, 'Europe/Berlin');
  assert.deepEqual(JSON.parse(total.query.filters), [{ property: 'hostname', operator: 'is', value: 'https://flyingstars.art' }]);
  const lead = out.calls.find((c) => c.key === 'event:lead_sent@2026-12-15');
  assert.deepEqual([lead.query.entity, lead.query.site_id, lead.query.entity_name, lead.query.entity_id], ['event', 'ZYLTRKAR', 'lead_sent', undefined]);
  assert.ok(!out.calls.some((c) => c.key.endsWith('@2026-11-01')), 'November liegt vor dem Launch: keine Abfrage');
  assert.ok(out.calls.length <= 40, `Anzahl Abfragen ${out.calls.length}`);
  assert.deepEqual(call('merge_referrers', [['www.google.com', 5], ['www.google.de', 2], ['android-app://com.google.android.googlequicksearchbox', 1], ['', 9], ['l.instagram.com', 3], ['www.example.org', 1]]),
    [['Google', 8], ['Instagram', 3], ['example.org', 1]]);
});

test('Erster Monat (Dezember 2026): Fathom-Anfragen, kein Vergleich, Teilmonat gekennzeichnet, Serverzählung ab Mitte', { skip }, () => {
  const dir = leadsDir({ '2026-12': [['19', 'privat', '200-399'], ['22', 'unternehmen', '400-699']] }, '2026-12-19');
  try {
    const fathom = { 'total@2026-12-15': [{ visits: '520', pageviews: '1400', avg_duration: '170', bounce_rate: '60' }], 'event:lead_sent@2026-12-15': [{ conversions: '3' }], 'event:lead_occasion_corporate@2026-12-15': [{ conversions: '2' }] };
    const { mail, model } = run({ op: 'report', month: '2026-12', now: '2027-01-01T06:00:00Z', fathom, leadsDir: dir });
    assert.equal(mail.subject, 'FlyingStars · Fathom-Analytics-Monatsbericht Dezember 2026 (ab 15.12.) · 3 Anfragen');
    assert.equal(model.leads.source, 'fathom');
    assert.deepEqual(model.leads.occasions, { unternehmen: 2, ohne: 1 });
    assert.equal(model.leads.serverCount, 2);
    assert.match(mail.text, /^3 Anfragen\nErster Monat, kein Vergleich\nTeilmonat ab dem Launch: 15\.–31\.12\.2026$/m);
    assert.match(mail.text, /Fathom-Wert .*Werbeblocker fehlen\. Serverzählung seit 19\.12\.2026: 2\./);
    assert.ok(model.traffic.every((t) => t[2] === null), 'kein Vergleich mit dem alten WordPress-November');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Voller Monat mit Serverzählung und Vormonatsvergleich (Beispieldaten Februar 2027)', { skip }, () => {
  const rows = (n, occ) => Array.from({ length: n }, (_, i) => [String(1 + (i % 27)).padStart(2, '0'), occ[i % occ.length], ['<200', '200-399', '400-699', '700+', 'offen'][i % 5]]);
  const dir = leadsDir({ '2027-02': rows(17, ['unternehmen', 'privat', 'privat', 'agenturen', '']), '2027-01': rows(14, ['privat']) });
  try {
    const { mail, model } = run({ op: 'report', month: '2027-02', now: '2027-03-01T06:00:00Z', fathom: FEB, leadsDir: dir });
    assert.equal(mail.subject, 'FlyingStars · Fathom-Analytics-Monatsbericht Februar 2027 · 17 Anfragen');
    assert.equal(model.leads.source, 'server');
    assert.equal(model.leads.compare, `Januar: 14 · +21${NB}%`);
    assert.deepEqual(model.leads.occasions, { privat: 7, unternehmen: 4, agenturen: 3, ohne: 3 });
    assert.deepEqual(model.traffic.map((t) => t.slice(1)), [['1.342', `Januar: 1.187 · +13${NB}%`], ['3.518', `Januar: 3.290 · +7${NB}%`], [`2:31${NB}min`, `Januar: 2:43${NB}min · −7${NB}%`]]);
    assert.deepEqual(model.funnel.map((f) => [f.n, f.share]), [[96, ''], [41, `43${NB}%`], [19, `46${NB}%`], [16, `84${NB}%`]]);
    assert.equal(model.leadRate, `1,2${NB}%`);
    assert.deepEqual(model.referrers.slice(0, 2), [['Google', 778], ['hochzeitsportal24.de', 37]]);
    assert.deepEqual(model.config, [['Konfigurator benutzt', 88], ['Vom Konfigurator zur Anfrage', 13]]);
    assert.match(mail.text, /Serverzählung: jede versendete Anfrage\./);
    // Gmail verwirft <style>-Blöcke über 16 KB: der Block mit den Regeln bleibt klein (die Schrift steht in einem eigenen).
    const styles = [...mail.html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1].length);
    assert.equal(styles.length, 2);
    assert.ok(styles[1] < 2000, `Regelblock ${styles[1]} Zeichen`);
    assert.doesNotMatch(mail.html, /<script|@import|position:\s*(absolute|fixed)/);
    assert.match(mail.html, /<body bgcolor="#0f0d0c"/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Leere Daten: null überall, keine Division durch null, verständliche Leerzeilen', { skip }, () => {
  const dir = leadsDir({}, '2026-12-19');
  try {
    const { mail, model } = run({ op: 'report', month: '2027-02', now: '2027-03-01T06:00:00Z', fathom: {}, leadsDir: dir });
    assert.equal(mail.subject, 'FlyingStars · Fathom-Analytics-Monatsbericht Februar 2027 · 0 Anfragen');
    assert.equal(model.leadRate, '–');
    assert.equal(model.leads.compare, 'Januar: 0');
    assert.deepEqual(model.traffic.map((t) => t[1]), ['0', '0', '–']);
    assert.match(mail.text, /Keine Anfragen im Zeitraum\./);
    assert.match(mail.html, /Keine Besuche im Zeitraum\./);
    assert.match(mail.html, /Keine Seitenaufrufe im Zeitraum\./);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Optionen und Geheimnisse', { skip }, () => {
  assert.deepEqual(call('report_args', ['x.php', '--month=2026-12', '--dry-run=/tmp/a.html'], ''), { month: '2026-12', dry: '/tmp/a.html', to: [], test: false, since: '', until: '', note: '' });
  assert.deepEqual(call('report_args', ['x.php'], '--to=hey@example.test,kaputt --test'), { month: '', dry: '', to: ['hey@example.test'], test: true, since: '', until: '', note: '' });
  assert.deepEqual(call('report_args', ['x.php', '--month=2026-12', '--since=2026-12-01', '--until=2026-12-16', '--note=Alte_Website'], ''), { month: '2026-12', dry: '', to: [], test: false, since: '2026-12-01', until: '2026-12-16', note: 'Alte Website' });
  assert.throws(() => call('report_args', ['x.php', '--monat=2026-12'], ''));
  assert.equal(call('scrub', 'Fehler mit geheim123456 drin', ['geheim123456', '']), 'Fehler mit *** drin');
});

if (process.env.MONTHLY_REPORT_PREVIEW) {
  // Vorschau mit Beispieldaten für die Sichtprüfung: MONTHLY_REPORT_PREVIEW=/pfad/beispiel.html node --test …
  test('Vorschau schreiben', { skip }, () => {
    const dir = leadsDir({ '2027-02': Array.from({ length: 17 }, (_, i) => [String(1 + i).padStart(2, '0'), ['unternehmen', 'privat', 'privat', 'agenturen', 'konzerte-festivals'][i % 5], ['200-399', '400-699', '<200', '700+', 'offen', '200-399'][i % 6]]), '2027-01': Array.from({ length: 14 }, () => ['10', 'privat', '200-399']) });
    try {
      mkdirSync(join(process.env.MONTHLY_REPORT_PREVIEW, '..'), { recursive: true });
      run({ op: 'report', month: '2027-02', now: '2027-03-01T06:00:00Z', fathom: FEB, leadsDir: dir, preview: process.env.MONTHLY_REPORT_PREVIEW });
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}
