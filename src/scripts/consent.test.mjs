import test from 'node:test';
import assert from 'node:assert/strict';
import { CONSENT_LIFETIME, DENIED, trackingConfig, consentRevision, readConsent, restoreAction, consentSignals, offeredPurposes, gtmBootstrap, gtmLead, gtmPage } from '../lib/consent.mjs';

test('Tracking configuration rejects malformed IDs and account IDs', () => {
  assert.deepEqual(trackingConfig(), { ga: '', ads: '', label: '', gtm: '' });
  for (const config of [{ ga: '194466424' }, { ads: '281-224-6991' }, { ga: 'https://evil.test' }, { ads: 'G-123' }, { label: 'orphan' }, { ads: 'AW-123', label: '<script>' }, { gtm: 'gtm-abc' }, { gtm: 'GTM-1&x=1' }, { gtm: 'G-123' }, { gtm: 'GTM-ABC', ga: '1' }]) assert.throws(() => trackingConfig(config));
});

test('Library records expire and revisions bind consent to purposes and public targets', () => {
  const config = trackingConfig({ ga: 'G-TEST123', ads: 'AW-123' });
  const now = Date.now();
  const record = { consentId: '12345678-1234-4123-8123-123456789abc', revision: consentRevision(config), categories: ['necessary', 'analytics'], consentTimestamp: new Date(now).toISOString(), lastConsentTimestamp: new Date(now).toISOString(), expirationTime: now + CONSENT_LIFETIME };
  assert.deepEqual(readConsent(JSON.stringify(record), config, now), { analytics: true, marketing: false, expiresAt: record.expirationTime });
  assert.equal(readConsent(JSON.stringify(record), config, now + CONSENT_LIFETIME), null);
  assert.equal(readConsent(JSON.stringify(record), { ...config, ga: 'G-CHANGED' }, now), null);
  assert.equal(readConsent(JSON.stringify(record), { ...config, label: 'CHANGED' }, now), null);
  for (const value of [null, '{', 'null', JSON.stringify({ ...record, revision: 0 }), JSON.stringify({ ...record, consentId: null }), JSON.stringify({ ...record, categories: ['necessary', 'unknown'] }), JSON.stringify({ ...record, expirationTime: Infinity }), JSON.stringify({ ...record, lastConsentTimestamp: new Date(now + 1).toISOString() })]) assert.equal(readConsent(value, config, now), null);
});

test('Separate purposes grant only their signals; personalization follows advertising (remarketing)', () => {
  assert.deepEqual(consentSignals({ analytics: false, marketing: false }), DENIED);
  assert.deepEqual(consentSignals({ analytics: true, marketing: false }), { ...DENIED, analytics_storage: 'granted' });
  assert.deepEqual(consentSignals({ analytics: false, marketing: true }), { ...DENIED, ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' });
  assert.deepEqual(consentSignals({ analytics: true, marketing: true }), { analytics_storage: 'granted', ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' });
});

test('Back/forward cache restore keeps the page unless the stored decision changed', () => {
  const none = { analytics: false, marketing: false, expiresAt: 1 };
  const ga = { analytics: true, marketing: false, expiresAt: 1 };
  const all = { analytics: true, marketing: true, expiresAt: 1 };
  // 1. Unchanged and valid: keep (also a re-saved record with a later expiry, and no decision on either side).
  assert.equal(restoreAction(none, { ...none, expiresAt: 2 }, false), 'keep');
  assert.equal(restoreAction(ga, { ...ga, expiresAt: 2 }, true), 'keep');
  assert.equal(restoreAction(null, null, false), 'keep');
  // 2. Revoked, narrowed, expired or unreadable while tags run: reload without tags.
  assert.equal(restoreAction(ga, null, true), 'reload');
  assert.equal(restoreAction(ga, none, true), 'reload');
  assert.equal(restoreAction(all, ga, true), 'reload');
  // 3. Revoked or expired with nothing loaded: update in place.
  assert.equal(restoreAction(none, null, false), 'update');
  assert.equal(restoreAction(null, none, false), 'update');
  // 4. Newly granted or widened elsewhere: never adopted in place; a fresh document applies it.
  assert.equal(restoreAction(null, ga, false), 'reload');
  assert.equal(restoreAction(none, all, false), 'reload');
  assert.equal(restoreAction(ga, all, true), 'reload');
});

test('Restore decision uses the fail-closed reader: an expired or foreign record counts as no consent', () => {
  const config = trackingConfig({ ga: 'G-TEST123' });
  const now = Date.now();
  const record = { consentId: '12345678-1234-4123-8123-123456789abc', revision: consentRevision(config), categories: ['necessary', 'analytics'], consentTimestamp: new Date(now).toISOString(), lastConsentTimestamp: new Date(now).toISOString(), expirationTime: now + CONSENT_LIFETIME };
  const applied = readConsent(JSON.stringify(record), config, now);
  assert.equal(restoreAction(applied, readConsent(JSON.stringify(record), config, now + CONSENT_LIFETIME), true), 'reload');
  assert.equal(restoreAction(applied, readConsent('{', config, now), true), 'reload');
  assert.equal(restoreAction(applied, readConsent(JSON.stringify(record), config, now + 1000), true), 'keep');
});

test('A GTM container replaces the direct tags completely and offers both purposes', () => {
  const config = trackingConfig({ ga: 'G-TEST123', ads: 'AW-123', label: 'L', gtm: 'GTM-TEST123' });
  assert.deepEqual(config, { ga: '', ads: '', label: '', gtm: 'GTM-TEST123' });
  assert.deepEqual(offeredPurposes(config), { analytics: true, marketing: true });
  assert.deepEqual(offeredPurposes(trackingConfig({ ga: 'G-TEST123' })), { analytics: true, marketing: false });
  // The container ID binds the record: switching to or between containers asks again.
  const now = Date.now();
  const record = { consentId: '12345678-1234-4123-8123-123456789abc', revision: consentRevision(config), categories: ['necessary', 'marketing'], consentTimestamp: new Date(now).toISOString(), lastConsentTimestamp: new Date(now).toISOString(), expirationTime: now + CONSENT_LIFETIME };
  assert.deepEqual(readConsent(JSON.stringify(record), config, now), { analytics: false, marketing: true, expiresAt: record.expirationTime });
  assert.equal(readConsent(JSON.stringify(record), { ...config, gtm: 'GTM-OTHER' }, now), null);
  assert.equal(readConsent(JSON.stringify(record), trackingConfig({ ads: 'AW-123' }), now), null);
});

test('GTM bootstrap: consent default, update, redaction and page context precede the gtm.js event', () => {
  const page = gtmPage('nl', { origin: 'https://flyingstars.art', pathname: '/nl/kontakt/', search: '?mail=x', hash: '#y' });
  assert.deepEqual(page, { fs_lang: 'nl', fs_page_location: 'https://flyingstars.art/nl/kontakt/' });
  const campaign = gtmPage('de', { origin: 'https://flyingstars.art', pathname: '/kontakt/', search: '?text=Anna+%26+Ben&utm_source=google&utm_campaign=hochzeit&gclid=Cj0abc&logo=1', hash: '' });
  assert.equal(campaign.fs_page_location, 'https://flyingstars.art/kontakt/?utm_source=google&utm_campaign=hochzeit&gclid=Cj0abc');
  for (const [choices, redaction] of [[{ analytics: true, marketing: false }, true], [{ analytics: false, marketing: true }, false], [{ analytics: true, marketing: true }, false]]) {
    const queue = gtmBootstrap(choices, page, 5);
    assert.deepEqual(queue, [
      ['consent', 'default', DENIED],
      ['consent', 'update', consentSignals(choices)],
      ...(redaction ? [['set', 'ads_data_redaction', true]] : []),
      { fs_site: 'astro-2026', fs_lang: 'nl', fs_page_location: 'https://flyingstars.art/nl/kontakt/' },
      { 'gtm.start': 5, event: 'gtm.js' },
    ]);
    assert.equal(queue[1][2].ad_personalization, choices.marketing ? 'granted' : 'denied');
  }
  assert.deepEqual(gtmLead('12345678-1234-4123-8123-123456789abc', page), { event: 'fs_lead_confirmed', fs_lead_id: '12345678-1234-4123-8123-123456789abc', fs_lang: 'nl', fs_page_location: 'https://flyingstars.art/nl/kontakt/' });
});
