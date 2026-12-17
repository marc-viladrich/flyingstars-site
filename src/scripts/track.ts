// Anonyme Nutzungsereignisse für Fathom (Stufe A+B, Marc 17.12.2026) und, nach Statistik-Einwilligung, dieselben
// Namen über den GTM-dataLayer an GA4. Bestandsaufnahme und Begründung:
// freelance/clients/flyingstars/49-fathom-events-2026-12-17/README.md im Hub.
//
// Regeln, die die Datenschutzerklärung zusagt: nur feste Namen aus Markup-Kennungen (nie Eingaben, Freitext oder
// Anfrage-IDs), kein localStorage/sessionStorage, keine Kennungen. Doppelte Events verhindert nur der Speicher
// der aktuellen Seite. Fathom-Eventnamen lassen sich nach dem ersten Eingang nicht umbenennen: Namen nicht
// nebenbei ändern, sondern neue Namen einführen.
import { exitEvent, slug } from './track-core.mjs';

type Fathom = { trackEvent(name: string): void };
const w = window as unknown as { fathom?: Fathom; dataLayer?: unknown[]; google_tag_manager?: unknown };
const queue: string[] = [];
const seen = new Set<string>();

// GA4 verwirft Ereignisnamen über 40 Zeichen (z. B. anlass_karte_unternehmen_konzerte_festivals); Fathom bekommt dieselbe Kürzung.
function send(full: string, ga = true) {
  const name = full.slice(0, 40);
  if (w.fathom) w.fathom.trackEvent(name); else queue.push(name);
  // GTM lädt erst nach einer Einwilligung; der GA4-Tag im Container verlangt zusätzlich analytics_storage.
  if (ga && w.google_tag_manager && w.dataLayer) w.dataLayer.push({ event: 'fs_interaction', fs_event: name });
}
const once = (name: string, ga = true) => { if (!seen.has(name)) { seen.add(name); send(name, ga); } };
addEventListener('load', () => { while (w.fathom && queue.length) w.fathom.trackEvent(queue.shift()!); });

// Klicks. Reihenfolge: ausdrückliche Kennung (data-track) vor Linkart vor Komponentenkennung.
const RULES: [string, string][] = [
  ['a[href^="tel:"]', 'kontakt_telefon'],
  ['a[href^="mailto:"]', 'kontakt_mail'],
  ['a[href*="wa.me/"]', 'kontakt_whatsapp'],
  ['a[href*="calendly.com/"]', 'kontakt_videocall'],
  ['a[type="application/pdf"]', 'pdf_datenblatt'],
  ['#cfg-bar-cta', 'cfg_zur_anfrage_leiste'],
  ['#cfg-cta', 'cfg_zur_anfrage'],
  ['.cft-cta, .cft-hit', 'teaser_zum_konfigurator'],
  ['[data-extras-cta]', 'extras_zur_anfrage'],
  ['.tc-links a, .crew-links a', 'team_link'],
  ['.faq-jump a', 'faq_kategorie_sprung'],
  ['.toc-link, .toc-sub', 'blog_toc_sprung'],
];
// Bedienelemente, die je Seitenaufruf nur einmal zählen
const ONCE: [string, string][] = [
  ['[data-yt-play]', 'video_youtube_start'],
  ['[data-teaser-toggle]', 'referenz_teaser_play'],
  ['[data-hero-toggle], [data-lh-toggle]', 'hero_video_toggle'],
  ['[data-seq-card], [data-seq-speed], [data-seq-pause]', 'fallstudie_sequenz'],
  ['[data-replay], [data-formation-pause]', 'fallstudie_formation'],
  ['[data-goto], [data-explode]', 'blog_grafik'],
  ['[data-slide]', 'slider_blaettern'],
  ['.st-hot, [data-pick]', 'standort_grafik'],
  ['[data-menu-open]', 'menu_mobil_offen'],
  ['[data-motion-toggle]', 'bewegung_umschalten'],
  ['[data-consent-open]', 'consent_neu_geoeffnet'],
  ['#cfg-play, #cfg-hit', 'cfg_play_pause'],
  ['#cfg-prev, #cfg-next, [data-rate]', 'cfg_szene_tempo'],
];

document.addEventListener('click', (event) => {
  const target = event.target as Element | null;
  const el = target?.closest?.('a, button, [data-pick]');
  if (!el) return;
  const own = el.closest<HTMLElement>('[data-track]');
  if (own) return send(own.dataset.track!);
  for (const [selector, name] of RULES) if (el.matches(selector)) return send(name);
  for (const [selector, name] of ONCE) if (el.matches(selector)) return once(name);
  const pkg = el.closest<HTMLElement>('[data-pick-paket]');
  if (pkg) return send('paket_' + slug(pkg.dataset.pickPaket));
  const occasion = el.closest<HTMLElement>('[data-anlass]');
  if (occasion) return send('anlass_karte_' + slug(occasion.dataset.anlass));
  const lang = el.closest('[data-language-link]');
  if (lang) return send('sprache_' + slug(lang.getAttribute('hreflang')));
  if (el.matches('.btn.card-main')) return send('cta_box');
  const a = el as HTMLAnchorElement;
  if (a.host && a.host !== location.host && /^https?:$/.test(a.protocol)) return send('extern_' + slug(a.hostname.replace(/^www\./, '')));
  if (el.closest('header.nav nav') && a.pathname) return send('nav_' + slug(a.pathname.split('/').filter(Boolean).pop() || 'start'));
  if (el.closest('footer')) send('footer_klick');
}, { capture: true, passive: true });

document.addEventListener('toggle', (event) => {
  const d = event.target as HTMLDetailsElement;
  if (!d.open) return;
  if (d.dataset?.faq) once('faq_' + slug(d.dataset.faq));
  else if (d.matches?.('.post-toc')) once('blog_toc_offen');
}, true);
document.addEventListener('flyingstars:refs-filtered', () => once('referenzen_filter'));
document.addEventListener('change', (event) => {
  if ((event.target as Element).closest?.('[data-mtabs]')) once('mobile_tabs');
});

// Anfrageformular: Start, Anlass, Schritt 2, Versuch, Turnstile, bestätigte Anfrage, Abbruchschritt
const form = document.getElementById('inquiry-form') as HTMLFormElement | null;
let step = 0;
let sent = false;
if (form) {
  form.addEventListener('focusin', () => { if (!step) { step = 1; send('form_start'); } });
  form.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.name === 'anlass' && input.checked) once('form_anlass_' + slug(input.value));
  });
  new MutationObserver(() => {
    if (form.classList.contains('is-2') && step < 2) { step = 2; send('form_schritt_2'); }
    if (form.dataset.send === 'wait') once('form_turnstile_sichtbar');
  }).observe(form, { attributes: true, attributeFilter: ['class', 'data-send'] });
  form.addEventListener('submit', () => once('form_absenden_versuch'));
}
// GA4 kennt die bestätigte Anfrage schon als generate_lead (GTM-Ereignis fs_lead_confirmed): nur Fathom.
addEventListener('flyingstars:lead-confirmed', (event) => {
  if (!(event as CustomEvent).detail?.requestId || sent) return;
  sent = true;
  send('lead_gesendet', false);
  const occasion = form?.querySelector<HTMLInputElement>('input[name=anlass]:checked');
  if (occasion) send('lead_anlass_' + slug(occasion.value), false);
});

// Konfigurator (nur Preisseite)
const cfg = document.getElementById('cfg');
if (cfg) {
  cfg.addEventListener('input', (event) => {
    once('cfg_start');
    const input = event.target as HTMLInputElement;
    if (input.name === 'occasion') send('cfg_anlass_' + slug(input.value));
    else if (input.id === 'cfg-drones') once('cfg_drohnen_geaendert');
    else if (input.id === 'cfg-text') once('cfg_eigener_text');
  });
  document.getElementById('konfigurator')?.addEventListener('click', () => once('cfg_start'), { passive: true });
}

// Seitenende: tiefste erreichte Section (Section-Seiten) bzw. Scrolltiefe (übrige Seiten), einmal je Aufruf
let reach = 0;
const measure = () => { reach = Math.max(reach, scrollY + innerHeight); };
addEventListener('scroll', measure, { passive: true });
measure();
// Ausstieg beim ersten Verbergen (mobil oft das letzte verlässliche Signal). Kommt jemand zurück und scrollt
// weiter, zählt der erste Stand. Der Formularabbruch zählt erst beim tatsächlichen Verlassen (pagehide), damit
// ein kurzer Tabwechsel (Kalender nachsehen) kein Abbruch ist.
let left = false;
let abandoned = false;
function leave() {
  if (left) return;
  left = true;
  measure();
  send(exitEvent(document, reach), false);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leave(); });
addEventListener('pagehide', () => {
  leave();
  if (step && !sent && !abandoned) { abandoned = true; send('form_abbruch_schritt_' + step, false); }
});
