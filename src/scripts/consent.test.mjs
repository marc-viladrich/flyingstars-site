import test from 'node:test';
import assert from 'node:assert/strict';
import { CONSENT_LIFETIME, DENIED, trackingConfig, consentRevision, readConsent, restoreAction, consentSignals } from '../lib/consent.mjs';

test('Tracking configuration rejects malformed IDs and account IDs', () => {
  assert.deepEqual(trackingConfig(), { ga: '', ads: '', label: '' });
  for (const config of [{ ga: '194466424' }, { ads: '281-224-6991' }, { ga: 'https://evil.test' }, { ads: 'G-123' }, { label: 'orphan' }, { ads: 'AW-123', label: '<script>' }]) assert.throws(() => trackingConfig(config));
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

test('Separate purposes grant only their signals; personalization stays denied', () => {
  assert.deepEqual(consentSignals({ analytics: false, marketing: false }), DENIED);
  assert.deepEqual(consentSignals({ analytics: true, marketing: false }), { ...DENIED, analytics_storage: 'granted' });
  assert.deepEqual(consentSignals({ analytics: false, marketing: true }), { ...DENIED, ad_storage: 'granted', ad_user_data: 'granted' });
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
