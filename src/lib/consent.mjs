// The library owns the only consent record. Revision also binds it to the public targets.
export const CONSENT_VERSION = 4;
export const CONSENT_KEY = 'flyingstars:consent';
export const CONSENT_LIFETIME = 180 * 24 * 60 * 60 * 1000;
export const DENIED = Object.freeze({
  analytics_storage: 'denied', ad_storage: 'denied',
  ad_user_data: 'denied', ad_personalization: 'denied',
});

export const GTM_SITE = 'astro-2026';
export const LEAD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Public build-time identifiers, never account credentials. A GTM container replaces the direct GA4/Ads tags
 * completely (they are configured in the container then), so the direct IDs are validated but dropped.
 */
export function trackingConfig({ ga = '', ads = '', label = '', gtm = '' } = {}) {
  for (const [name, value, pattern] of [
    ['PUBLIC_GA_ID', ga, /^G-[A-Z0-9]+$/],
    ['PUBLIC_GOOGLE_ADS_ID', ads, /^AW-\d+$/],
    ['PUBLIC_GOOGLE_ADS_LABEL', label, /^[A-Za-z0-9_-]+$/],
    ['PUBLIC_GTM_ID', gtm, /^GTM-[A-Z0-9]+$/],
  ]) {
    if (value && !pattern.test(value)) throw new Error(`Invalid ${name}`);
  }
  if (label && !ads) throw new Error('PUBLIC_GOOGLE_ADS_LABEL requires PUBLIC_GOOGLE_ADS_ID');
  if (gtm) return { ga: '', ads: '', label: '', gtm };
  return { ga, ads, label, gtm: '' };
}

/** Which purposes this build offers. Through GTM both are offered; the container decides which tags exist. */
export function offeredPurposes(config) {
  return { analytics: Boolean(config.gtm || config.ga), marketing: Boolean(config.gtm || config.ads) };
}

/** Query parameters GA4 needs for campaign and Google Ads attribution; everything else (form text from the configurator) stays out. */
export const CAMPAIGN_PARAMS = /^(utm_[a-z_]+|gclid|gbraid|wbraid|dclid)$/;

/** Page context shared by the first dataLayer push and the lead event. Origin, path and campaign parameters only, no fragment. */
export function gtmPage(lang, location) {
  const kept = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(location.search ?? '')) {
    if (CAMPAIGN_PARAMS.test(key)) kept.append(key, value);
  }
  const query = kept.toString();
  return { fs_lang: lang, fs_page_location: location.origin + location.pathname + (query ? `?${query}` : '') };
}

/**
 * Everything pushed to the dataLayer before gtm.js loads, in order. gtag commands are arrays here; the browser pushes
 * them as `arguments` like gtag.js expects. Basic consent mode: this runs only after a grant.
 */
export function gtmBootstrap(choices, page, now = Date.now()) {
  return [
    ['consent', 'default', { ...DENIED }],
    ['consent', 'update', consentSignals(choices)],
    ...(choices.marketing ? [] : [['set', 'ads_data_redaction', true]]),
    { fs_site: GTM_SITE, ...page },
    { 'gtm.start': now, event: 'gtm.js' },
  ];
}

export function gtmLead(id, page) {
  return { event: 'fs_lead_confirmed', fs_lead_id: id, ...page };
}

export function consentRevision(config) {
  let hash = 2166136261;
  for (const char of JSON.stringify([CONSENT_VERSION, config.ga, config.ads, config.label, config.gtm ?? ''])) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  return hash >>> 0;
}

/** Validate the library's persistent record at the storage boundary and before events. */
export function readConsent(raw, config, now = Date.now()) {
  try {
    const value = JSON.parse(raw);
    const updated = Date.parse(value?.lastConsentTimestamp);
    const created = Date.parse(value?.consentTimestamp);
    if (value?.revision !== consentRevision(config) || typeof value.consentId !== 'string'
      || !LEAD_ID.test(value.consentId)
      || !Array.isArray(value.categories)
      || !value.categories.includes('necessary')
      || value.categories.some((category) => !['necessary', 'analytics', 'marketing'].includes(category))
      || !Number.isFinite(created) || created > updated || !Number.isFinite(updated) || updated > now
      || !Number.isFinite(value.expirationTime) || value.expirationTime <= now
      || Math.abs(value.expirationTime - updated - CONSENT_LIFETIME) > 1000) return null;
    const offered = offeredPurposes(config);
    return {
      analytics: offered.analytics && value.categories.includes('analytics'),
      marketing: offered.marketing && value.categories.includes('marketing'),
      expiresAt: value.expirationTime,
    };
  } catch { return null; }
}

export function consentSignals(choices) {
  return {
    ...DENIED,
    analytics_storage: choices.analytics ? 'granted' : 'denied',
    ad_storage: choices.marketing ? 'granted' : 'denied',
    ad_user_data: choices.marketing ? 'granted' : 'denied',
    // Remarketing wie auf der alten Seite (Marc, 16.12.2026): die Kategorie Werbung schließt personalisierte Werbung ein.
    ad_personalization: choices.marketing ? 'granted' : 'denied',
  };
}

/**
 * What a document restored from the back/forward cache must do with the consent it applied.
 * applied/stored: readConsent results (null = no valid decision); loaded: Google tags run in this document.
 * keep: unchanged. update: narrower or gone, nothing loaded, adopt it in place. reload: tags must stop, or a new
 * grant has to boot fresh so the library's in-memory choice and the stored record cannot drift apart.
 */
export function restoreAction(applied, stored, loaded) {
  if (!applied && !stored) return 'keep';
  if (applied && stored && applied.analytics === stored.analytics && applied.marketing === stored.marketing) return 'keep';
  if (loaded) return 'reload';
  const widened = stored && ((stored.analytics && !applied?.analytics) || (stored.marketing && !applied?.marketing));
  return widened ? 'reload' : 'update';
}
