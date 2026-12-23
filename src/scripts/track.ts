// Anonyme Nutzungsereignisse für Fathom (Stufe A+B, Marc 17.12.2026; Namen englisch und ohne Diagnose-Events, Runde 2) und, nach Statistik-Einwilligung, dieselben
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

// GA4 verwirft Ereignisnamen über 40 Zeichen (Sicherung für lange Werte); Fathom bekommt dieselbe Kürzung.
function send(full: string, ga = true) {
  const name = full.slice(0, 40);
  if (w.fathom) w.fathom.trackEvent(name); else queue.push(name);
  // GTM lädt erst nach einer Einwilligung; der GA4-Tag im Container verlangt zusätzlich analytics_storage.
  if (ga && w.google_tag_manager && w.dataLayer) w.dataLayer.push({ event: 'fs_interaction', fs_event: name });
}
const once = (name: string, ga = true) => { if (!seen.has(name)) { seen.add(name); send(name, ga); } };
addEventListener('load', () => { while (w.fathom && queue.length) w.fathom.trackEvent(queue.shift()!); });

// Namensregel (Marc, 17.12.2026): englisch, klein, Unterstriche, Bereich vorn: <bereich>_<handlung>[_<wert>].
// Werte aus dem Inhalt (Anlass, Paket) werden übersetzt; FAQ-IDs bleiben die festen IDs der FAQ-Einträge.
const OCCASION: Record<string, string> = {
  privat: 'private', unternehmen: 'corporate', agenturen: 'agency', gemeinden: 'municipality',
  'konzerte-festivals': 'concert_festival', indoor: 'indoor', sonstiges: 'other',
  hochzeit: 'wedding', jubilaeum: 'anniversary', silvester: 'new_year', festival: 'festival', kultur: 'culture', launch: 'launch',
};
const occ = (value?: string | null) => OCCASION[String(value ?? '').split(' ')[0]] ?? slug(value);
const PAGE: Record<string, string> = {
  '#anlaesse': 'occasions', 'drohnenshow-preise': 'prices', referenzen: 'references', 'ueber-uns': 'about', nachhaltigkeit: 'sustainability',
  presse: 'press', kontakt: 'contact', impressum: 'legal_notice', datenschutz: 'privacy', agb: 'terms',
  'drohnenshow-hochzeit': 'wedding', 'drohnenshow-indoor': 'indoor', 'drohnenshow-werbung': 'advertising',
};
const pathName = (href?: string | null) => { const last = String(href ?? '').split(/[?#]/, 1)[0].split('/').filter(Boolean).pop() || 'home'; return PAGE[last] ?? slug(last); };

// Klicks. Reihenfolge: ausdrückliche Kennung (data-track) vor Linkart vor Komponentenkennung.
const RULES: [string, string][] = [
  ['a[href^="tel:"]', 'contact_phone'],
  ['a[href^="mailto:"]', 'contact_email'],
  ['a[href*="wa.me/"]', 'contact_whatsapp'],
  ['a[href*="calendly.com/"]', 'contact_video_call'],
  ['a[type="application/pdf"]', 'pdf_download'],
  ['#cfg-bar-cta', 'config_to_inquiry_bar'],
  ['#cfg-cta', 'config_to_inquiry'],
  ['.cft-cta, .cft-hit', 'teaser_to_config'],
  ['[data-extras-cta]', 'extras_to_inquiry'],
  ['.tc-links a, .crew-links a', 'team_link'],
  ['.faq-jump a', 'faq_category_jump'],
  ['.toc-link, .toc-sub', 'blog_toc_jump'],
];
// Bedienelemente, die je Seitenaufruf nur einmal zählen
const ONCE: [string, string][] = [
  ['[data-yt-play]', 'video_youtube_play'],
  ['[data-teaser-toggle]', 'reference_teaser_play'],
  ['[data-hero-toggle], [data-lh-toggle]', 'hero_video_toggle'],
  ['[data-seq-card], [data-seq-speed], [data-seq-pause]', 'case_show_sequence'],
  ['[data-replay], [data-formation-pause]', 'case_formation'],
  ['[data-goto], [data-explode]', 'blog_graphic'],
  ['[data-slide]', 'slider_browse'],
  ['.st-hot, [data-pick]', 'location_map'],
  ['[data-menu-open]', 'menu_mobile_open'],
  ['[data-motion-toggle]', 'motion_toggle'],
  ['#cfg-play, #cfg-hit', 'config_play_pause'],
  ['#cfg-prev, #cfg-next, [data-rate]', 'config_scene_speed'],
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
  if (pkg) return send('package_' + slug(pkg.dataset.pickPaket));
  // Referenzkarten tragen Anlass und Jahr, Anlasskarten nur den Anlass
  if (el.closest('[data-jahr]')) return send('reference_open');
  const occasion = el.closest<HTMLElement>('[data-anlass]');
  if (occasion) return send('occasion_card_' + occ(occasion.dataset.anlass));
  const lang = el.closest('[data-language-link]');
  if (lang) return send('language_' + slug(lang.getAttribute('hreflang')));
  if (el.matches('.btn.card-main')) return send('cta_box');
  const a = el as HTMLAnchorElement;
  if (a.host && a.host !== location.host && /^https?:$/.test(a.protocol)) return send('external_' + slug(a.hostname.replace(/^www\./, '')));
  // Navigation über die deutsche Pfad-ID (data-nav), damit DE/EN/NL unter demselben Namen zählen
  const nav = el.closest<HTMLElement>('[data-nav]');
  if (el.closest('footer')) return send('footer_' + (nav ? pathName(nav.dataset.nav) : 'link'));
  if (nav) send('nav_' + pathName(nav.dataset.nav));
}, { capture: true, passive: true });

document.addEventListener('toggle', (event) => {
  const d = event.target as HTMLDetailsElement;
  if (!d.open) return;
  if (d.dataset?.faq) once('faq_' + slug(d.dataset.faq));
  else if (d.matches?.('.post-toc')) once('blog_toc_open');
}, true);
document.addEventListener('flyingstars:refs-filtered', () => once('references_filter'));
document.addEventListener('change', (event) => {
  if ((event.target as Element).closest?.('[data-mtabs]')) once('mobile_tabs');
});

// Anfrageformular: Start, Anlass, Schritt 2, Absenden, bestätigte Anfrage, Abbruchschritt
const form = document.getElementById('inquiry-form') as HTMLFormElement | null;
let step = 0;
let sent = false;
if (form) {
  form.addEventListener('focusin', () => { if (!step) { step = 1; send('form_start'); } });
  form.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.name === 'anlass' && input.checked) once('form_occasion_' + occ(input.value));
  });
  new MutationObserver(() => {
    if (form.classList.contains('is-2') && step < 2) { step = 2; send('form_step_2'); }
  }).observe(form, { attributes: true, attributeFilter: ['class'] });
  form.addEventListener('submit', () => once('form_submit'));
}
// GA4 kennt die bestätigte Anfrage schon als generate_lead (GTM-Ereignis fs_lead_confirmed): nur Fathom.
addEventListener('flyingstars:lead-confirmed', (event) => {
  if (!(event as CustomEvent).detail?.requestId || sent) return;
  sent = true;
  send('lead_sent', false);
  const occasion = form?.querySelector<HTMLInputElement>('input[name=anlass]:checked');
  if (occasion) send('lead_occasion_' + occ(occasion.value), false);
});

// Konfigurator (nur Preisseite)
const cfg = document.getElementById('cfg');
if (cfg) {
  cfg.addEventListener('input', (event) => {
    once('config_start');
    const input = event.target as HTMLInputElement;
    if (input.name === 'occasion') send('config_occasion_' + occ(input.value));
    else if (input.id === 'cfg-drones') once('config_drones_changed');
    else if (input.id === 'cfg-text') once('config_custom_text');
  });
  document.getElementById('konfigurator')?.addEventListener('click', () => once('config_start'), { passive: true });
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
  if (step && !sent && !abandoned) { abandoned = true; send('form_abandon_step_' + step, false); }
});
