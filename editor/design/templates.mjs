import {templateFor,schemaDescription} from 'astro-frontend-editor/runtime/extensions';

// Section catalogue is derived from the same discriminated union used by Astro.
// Ein Typ ohne aktuelle Verwendung bekommt seine Vorlage aus dem Schema. Für `comparison` reicht das nicht: die Regel
// „ein Wert je Spalte“ (checkComparisonRows) erfüllt keine generierte Vorlage. Seit Runde 14 (Indoor-Vergleich entfernt)
// dient deshalb die eingebettete Vergleichstabelle (Nachhaltigkeit, gleiches Tabellenschema) als Beispiel.
const embeddedComparison=sections=>{const host=sections.find(s=>s.comparison);return host&&{_key:'k_template_comparison',type:'comparison',headline:host.headline,...host.comparison};};

// Vorlagentitel = deutscher Editor-Name des Abschnitts (x-afe.block.label aus src/schemas/content-schema.mjs), nie der Typname.
const blockTitle=schema=>schema.meta?.()?.['x-afe']?.block?.label;
const blockHelp=schema=>schema.meta?.()?.['x-afe']?.help;

export const SECTION_CATEGORIES=Object.freeze([
 'Einstieg & Hero',
 'Inhalt & Medien',
 'Vertrauen & Belege',
 'Ablauf & Sicherheit',
 'Anlässe & Preise',
 'Kontakt & Abschluss',
]);

// Alle 35 Abschnittstypen mit deutscher Kategorie und kompakter Wireframe-Kennung für den Section Picker.
export const SECTION_PICKER_META=Object.freeze({
 // Einstieg & Hero
 showreelHero:{category:'Einstieg & Hero',wireframe:'hero-showreel'},
 hero:{category:'Einstieg & Hero',wireframe:'hero-split'},
 landingHero:{category:'Einstieg & Hero',wireframe:'hero-video'},
 // Inhalt & Medien
 textMedia:{category:'Inhalt & Medien',wireframe:'text-media'},
 landingBento:{category:'Inhalt & Medien',wireframe:'bento-grid'},
 landingSpotlight:{category:'Inhalt & Medien',wireframe:'spotlight-band'},
 sustainability:{category:'Inhalt & Medien',wireframe:'sustainability-split'},
 metrics:{category:'Inhalt & Medien',wireframe:'metrics-row'},
 comparison:{category:'Inhalt & Medien',wireframe:'comparison-table'},
 timeline:{category:'Inhalt & Medien',wireframe:'timeline-vertical'},
 postList:{category:'Inhalt & Medien',wireframe:'post-grid'},
 // Vertrauen & Belege
 logoBar:{category:'Vertrauen & Belege',wireframe:'logo-marquee'},
 landingRefs:{category:'Vertrauen & Belege',wireframe:'ref-cards'},
 landingStories:{category:'Vertrauen & Belege',wireframe:'story-cards'},
 projectGrid:{category:'Vertrauen & Belege',wireframe:'project-grid'},
 references:{category:'Vertrauen & Belege',wireframe:'references-filter'},
 press:{category:'Vertrauen & Belege',wireframe:'press-timeline'},
 team:{category:'Vertrauen & Belege',wireframe:'team-grid'},
 // Ablauf & Sicherheit
 steps:{category:'Ablauf & Sicherheit',wireframe:'steps-grid'},
 landingFlow:{category:'Ablauf & Sicherheit',wireframe:'flow-timeline'},
 tempo:{category:'Ablauf & Sicherheit',wireframe:'tempo-metro'},
 landingSite:{category:'Ablauf & Sicherheit',wireframe:'safety-diagram'},
 faq:{category:'Ablauf & Sicherheit',wireframe:'faq-accordion'},
 // Anlässe & Preise
 occasions:{category:'Anlässe & Preise',wireframe:'occasions-cards'},
 packages:{category:'Anlässe & Preise',wireframe:'package-cards'},
 pricing:{category:'Anlässe & Preise',wireframe:'pricing-tiers'},
 landingPrice:{category:'Anlässe & Preise',wireframe:'price-receipt'},
 landingTeaser:{category:'Anlässe & Preise',wireframe:'configurator-teaser'},
 configuratorTeaser:{category:'Anlässe & Preise',wireframe:'configurator-slider'},
 // Kontakt & Abschluss
 contactForm:{category:'Kontakt & Abschluss',wireframe:'contact-form'},
 contactDetails:{category:'Kontakt & Abschluss',wireframe:'contact-details'},
 location:{category:'Kontakt & Abschluss',wireframe:'location-map'},
 cta:{category:'Kontakt & Abschluss',wireframe:'cta-box'},
 landingCta:{category:'Kontakt & Abschluss',wireframe:'cta-faces'},
 thanks:{category:'Kontakt & Abschluss',wireframe:'thanks-confirm'},
});

const svgWrap=body=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 72" fill="none" aria-hidden="true">${body}</svg>`;
const WIREFRAME_SVGS=Object.freeze({
 'hero-showreel':svgWrap('<rect x="4" y="4" width="112" height="64" rx="5" fill="currentColor" opacity=".12"/><rect x="12" y="16" width="54" height="7" rx="2" fill="currentColor" opacity=".75"/><rect x="12" y="27" width="42" height="4" rx="1.5" fill="currentColor" opacity=".4"/><rect x="12" y="38" width="24" height="8" rx="4" fill="currentColor" opacity=".85"/><rect x="40" y="38" width="22" height="8" rx="4" stroke="currentColor" opacity=".5"/><circle cx="92" cy="36" r="12" stroke="currentColor" opacity=".45"/><polygon points="89,31 98,36 89,41" fill="currentColor" opacity=".7"/>'),
 'hero-split':svgWrap('<rect x="8" y="14" width="48" height="7" rx="2" fill="currentColor" opacity=".75"/><rect x="8" y="26" width="42" height="4" rx="1.5" fill="currentColor" opacity=".4"/><rect x="8" y="34" width="36" height="4" rx="1.5" fill="currentColor" opacity=".3"/><rect x="8" y="46" width="24" height="8" rx="4" fill="currentColor" opacity=".85"/><rect x="64" y="12" width="48" height="48" rx="5" fill="currentColor" opacity=".18"/>'),
 'hero-video':svgWrap('<rect x="8" y="12" width="46" height="6" rx="2" fill="currentColor" opacity=".75"/><rect x="8" y="22" width="40" height="4" rx="1.5" fill="currentColor" opacity=".4"/><rect x="8" y="32" width="22" height="7" rx="3.5" fill="currentColor" opacity=".85"/><rect x="62" y="10" width="50" height="36" rx="5" fill="currentColor" opacity=".18"/><polygon points="84,23 93,28 84,33" fill="currentColor" opacity=".7"/><rect x="8" y="54" width="28" height="8" rx="2" fill="currentColor" opacity=".2"/><rect x="42" y="54" width="28" height="8" rx="2" fill="currentColor" opacity=".2"/><rect x="76" y="54" width="28" height="8" rx="2" fill="currentColor" opacity=".2"/>'),
 'text-media':svgWrap('<rect x="8" y="14" width="46" height="6" rx="2" fill="currentColor" opacity=".75"/><rect x="8" y="25" width="48" height="4" rx="1.5" fill="currentColor" opacity=".35"/><rect x="8" y="33" width="44" height="4" rx="1.5" fill="currentColor" opacity=".35"/><rect x="8" y="41" width="38" height="4" rx="1.5" fill="currentColor" opacity=".35"/><rect x="64" y="12" width="48" height="48" rx="5" fill="currentColor" opacity=".2"/>'),
 'bento-grid':svgWrap('<rect x="8" y="10" width="48" height="52" rx="4" fill="currentColor" opacity=".24"/><rect x="62" y="10" width="23" height="24" rx="4" fill="currentColor" opacity=".16"/><rect x="89" y="10" width="23" height="24" rx="4" fill="currentColor" opacity=".16"/><rect x="62" y="38" width="23" height="24" rx="4" fill="currentColor" opacity=".16"/><rect x="89" y="38" width="23" height="24" rx="4" fill="currentColor" opacity=".16"/>'),
 'spotlight-band':svgWrap('<rect x="8" y="8" width="104" height="30" rx="4" fill="currentColor" opacity=".2"/><circle cx="34" cy="22" r="3" fill="currentColor" opacity=".85"/><circle cx="64" cy="18" r="3" fill="currentColor" opacity=".85"/><circle cx="88" cy="26" r="3" fill="currentColor" opacity=".85"/><rect x="8" y="44" width="32" height="18" rx="3" fill="currentColor" opacity=".14"/><rect x="44" y="44" width="32" height="18" rx="3" fill="currentColor" opacity=".14"/><rect x="80" y="44" width="32" height="18" rx="3" fill="currentColor" opacity=".14"/>'),
 'sustainability-split':svgWrap('<rect x="8" y="12" width="52" height="6" rx="2" fill="currentColor" opacity=".75"/><rect x="8" y="23" width="46" height="4" rx="1.5" fill="currentColor" opacity=".35"/><rect x="8" y="34" width="24" height="12" rx="3" fill="currentColor" opacity=".18"/><rect x="36" y="34" width="24" height="12" rx="3" fill="currentColor" opacity=".18"/><circle cx="88" cy="36" r="20" fill="currentColor" opacity=".16"/><circle cx="88" cy="36" r="8" fill="currentColor" opacity=".55"/>'),
 'metrics-row':svgWrap('<rect x="8" y="12" width="42" height="5" rx="2" fill="currentColor" opacity=".6"/><rect x="8" y="26" width="30" height="32" rx="4" fill="currentColor" opacity=".16"/><rect x="45" y="26" width="30" height="32" rx="4" fill="currentColor" opacity=".16"/><rect x="82" y="26" width="30" height="32" rx="4" fill="currentColor" opacity=".16"/><rect x="14" y="34" width="16" height="7" rx="2" fill="currentColor" opacity=".75"/><rect x="51" y="34" width="16" height="7" rx="2" fill="currentColor" opacity=".75"/><rect x="88" y="34" width="16" height="7" rx="2" fill="currentColor" opacity=".75"/>'),
 'comparison-table':svgWrap('<rect x="8" y="10" width="104" height="10" rx="2" fill="currentColor" opacity=".26"/><rect x="8" y="24" width="104" height="9" rx="2" fill="currentColor" opacity=".12"/><rect x="8" y="37" width="104" height="9" rx="2" fill="currentColor" opacity=".18"/><rect x="8" y="50" width="104" height="9" rx="2" fill="currentColor" opacity=".12"/><line x1="48" y1="10" x2="48" y2="59" stroke="currentColor" opacity=".35"/><line x1="80" y1="10" x2="80" y2="59" stroke="currentColor" opacity=".35"/>'),
 'timeline-vertical':svgWrap('<line x1="26" y1="10" x2="26" y2="62" stroke="currentColor" opacity=".4" stroke-width="2"/><circle cx="26" cy="18" r="4" fill="currentColor" opacity=".8"/><circle cx="26" cy="36" r="4" fill="currentColor" opacity=".8"/><circle cx="26" cy="54" r="4" fill="currentColor" opacity=".8"/><rect x="38" y="14" width="66" height="8" rx="2" fill="currentColor" opacity=".24"/><rect x="38" y="32" width="58" height="8" rx="2" fill="currentColor" opacity=".24"/><rect x="38" y="50" width="62" height="8" rx="2" fill="currentColor" opacity=".24"/>'),
 'post-grid':svgWrap('<rect x="8" y="10" width="36" height="5" rx="2" fill="currentColor" opacity=".6"/><rect x="8" y="20" width="31" height="42" rx="4" fill="currentColor" opacity=".15"/><rect x="44" y="20" width="31" height="42" rx="4" fill="currentColor" opacity=".15"/><rect x="80" y="20" width="31" height="42" rx="4" fill="currentColor" opacity=".15"/><rect x="11" y="23" width="25" height="18" rx="2" fill="currentColor" opacity=".25"/><rect x="47" y="23" width="25" height="18" rx="2" fill="currentColor" opacity=".25"/><rect x="83" y="23" width="25" height="18" rx="2" fill="currentColor" opacity=".25"/>'),
 'logo-marquee':svgWrap('<rect x="42" y="12" width="36" height="4" rx="2" fill="currentColor" opacity=".45"/><rect x="8" y="26" width="18" height="12" rx="3" fill="currentColor" opacity=".3"/><rect x="30" y="26" width="18" height="12" rx="3" fill="currentColor" opacity=".3"/><rect x="52" y="26" width="18" height="12" rx="3" fill="currentColor" opacity=".3"/><rect x="74" y="26" width="18" height="12" rx="3" fill="currentColor" opacity=".3"/><rect x="96" y="26" width="16" height="12" rx="3" fill="currentColor" opacity=".3"/><rect x="20" y="48" width="80" height="8" rx="2" fill="currentColor" opacity=".14"/>'),
 'ref-cards':svgWrap('<rect x="8" y="10" width="44" height="5" rx="2" fill="currentColor" opacity=".65"/><rect x="8" y="20" width="31" height="42" rx="4" fill="currentColor" opacity=".2"/><rect x="44" y="20" width="31" height="42" rx="4" fill="currentColor" opacity=".2"/><rect x="80" y="20" width="31" height="42" rx="4" fill="currentColor" opacity=".2"/><polygon points="21,34 28,38 21,42" fill="currentColor" opacity=".7"/><polygon points="57,34 64,38 57,42" fill="currentColor" opacity=".7"/><polygon points="93,34 100,38 93,42" fill="currentColor" opacity=".7"/>'),
 'story-cards':svgWrap('<rect x="8" y="10" width="52" height="24" rx="4" fill="currentColor" opacity=".22"/><rect x="66" y="14" width="44" height="6" rx="2" fill="currentColor" opacity=".65"/><rect x="66" y="24" width="36" height="4" rx="1.5" fill="currentColor" opacity=".35"/><rect x="60" y="40" width="52" height="24" rx="4" fill="currentColor" opacity=".22"/><rect x="8" y="44" width="44" height="6" rx="2" fill="currentColor" opacity=".65"/><rect x="8" y="54" width="36" height="4" rx="1.5" fill="currentColor" opacity=".35"/>'),
 'project-grid':svgWrap('<rect x="8" y="10" width="31" height="24" rx="4" fill="currentColor" opacity=".2"/><rect x="44" y="10" width="31" height="24" rx="4" fill="currentColor" opacity=".2"/><rect x="80" y="10" width="31" height="24" rx="4" fill="currentColor" opacity=".2"/><rect x="8" y="39" width="31" height="24" rx="4" fill="currentColor" opacity=".16"/><rect x="44" y="39" width="31" height="24" rx="4" fill="currentColor" opacity=".16"/><rect x="80" y="39" width="31" height="24" rx="4" fill="currentColor" opacity=".16"/>'),
 'references-filter':svgWrap('<rect x="8" y="10" width="22" height="7" rx="3.5" fill="currentColor" opacity=".75"/><rect x="34" y="10" width="22" height="7" rx="3.5" fill="currentColor" opacity=".22"/><rect x="60" y="10" width="22" height="7" rx="3.5" fill="currentColor" opacity=".22"/><rect x="8" y="24" width="31" height="38" rx="4" fill="currentColor" opacity=".18"/><rect x="44" y="24" width="31" height="38" rx="4" fill="currentColor" opacity=".18"/><rect x="80" y="24" width="31" height="38" rx="4" fill="currentColor" opacity=".18"/>'),
 'press-timeline':svgWrap('<rect x="8" y="10" width="22" height="10" rx="2" fill="currentColor" opacity=".3"/><rect x="36" y="10" width="76" height="10" rx="2" fill="currentColor" opacity=".16"/><rect x="8" y="28" width="22" height="10" rx="2" fill="currentColor" opacity=".3"/><rect x="36" y="28" width="76" height="10" rx="2" fill="currentColor" opacity=".16"/><rect x="8" y="46" width="22" height="10" rx="2" fill="currentColor" opacity=".3"/><rect x="36" y="46" width="76" height="10" rx="2" fill="currentColor" opacity=".16"/>'),
 'team-grid':svgWrap('<circle cx="26" cy="28" r="12" fill="currentColor" opacity=".25"/><circle cx="60" cy="28" r="12" fill="currentColor" opacity=".25"/><circle cx="94" cy="28" r="12" fill="currentColor" opacity=".25"/><rect x="14" y="46" width="24" height="5" rx="2" fill="currentColor" opacity=".6"/><rect x="48" y="46" width="24" height="5" rx="2" fill="currentColor" opacity=".6"/><rect x="82" y="46" width="24" height="5" rx="2" fill="currentColor" opacity=".6"/>'),
 'steps-grid':svgWrap('<rect x="8" y="16" width="23" height="40" rx="4" fill="currentColor" opacity=".16"/><rect x="35" y="16" width="23" height="40" rx="4" fill="currentColor" opacity=".16"/><rect x="62" y="16" width="23" height="40" rx="4" fill="currentColor" opacity=".16"/><rect x="89" y="16" width="23" height="40" rx="4" fill="currentColor" opacity=".16"/><circle cx="19" cy="26" r="4" fill="currentColor" opacity=".7"/><circle cx="46" cy="26" r="4" fill="currentColor" opacity=".7"/><circle cx="73" cy="26" r="4" fill="currentColor" opacity=".7"/><circle cx="100" cy="26" r="4" fill="currentColor" opacity=".7"/>'),
 'flow-timeline':svgWrap('<rect x="8" y="14" width="34" height="7" rx="2" fill="currentColor" opacity=".7"/><line x1="56" y1="12" x2="56" y2="60" stroke="currentColor" opacity=".45" stroke-width="2"/><circle cx="56" cy="18" r="3.5" fill="currentColor" opacity=".7"/><circle cx="56" cy="36" r="4.5" fill="currentColor" opacity=".95"/><circle cx="56" cy="54" r="3.5" fill="currentColor" opacity=".7"/><rect x="66" y="14" width="44" height="8" rx="2" fill="currentColor" opacity=".18"/><rect x="66" y="31" width="44" height="10" rx="2" fill="currentColor" opacity=".32"/><rect x="66" y="50" width="44" height="8" rx="2" fill="currentColor" opacity=".18"/>'),
 'tempo-metro':svgWrap('<line x1="14" y1="28" x2="106" y2="28" stroke="currentColor" opacity=".55" stroke-width="2.5"/><circle cx="20" cy="28" r="5" fill="currentColor" opacity=".85"/><circle cx="47" cy="28" r="5" fill="currentColor" opacity=".85"/><circle cx="74" cy="28" r="5" fill="currentColor" opacity=".85"/><circle cx="100" cy="28" r="5" fill="currentColor" opacity=".85"/><rect x="14" y="44" width="26" height="14" rx="3" fill="currentColor" opacity=".16"/><rect x="47" y="44" width="26" height="14" rx="3" fill="currentColor" opacity=".16"/><rect x="80" y="44" width="26" height="14" rx="3" fill="currentColor" opacity=".16"/>'),
 'safety-diagram':svgWrap('<rect x="8" y="10" width="52" height="52" rx="5" fill="currentColor" opacity=".16"/><circle cx="34" cy="36" r="14" stroke="currentColor" stroke-dasharray="3 2" opacity=".6"/><circle cx="34" cy="36" r="5" fill="currentColor" opacity=".75"/><rect x="66" y="12" width="46" height="10" rx="2" fill="currentColor" opacity=".24"/><rect x="66" y="27" width="46" height="10" rx="2" fill="currentColor" opacity=".18"/><rect x="66" y="42" width="46" height="10" rx="2" fill="currentColor" opacity=".18"/>'),
 'faq-accordion':svgWrap('<rect x="8" y="10" width="38" height="5" rx="2" fill="currentColor" opacity=".65"/><rect x="8" y="20" width="104" height="12" rx="3" fill="currentColor" opacity=".22"/><rect x="8" y="36" width="104" height="10" rx="3" fill="currentColor" opacity=".14"/><rect x="8" y="50" width="104" height="10" rx="3" fill="currentColor" opacity=".14"/>'),
 'occasions-cards':svgWrap('<rect x="8" y="12" width="24" height="48" rx="4" fill="currentColor" opacity=".2"/><rect x="36" y="12" width="24" height="48" rx="4" fill="currentColor" opacity=".2"/><rect x="64" y="12" width="24" height="48" rx="4" fill="currentColor" opacity=".2"/><rect x="92" y="12" width="20" height="48" rx="4" fill="currentColor" opacity=".14"/>'),
 'package-cards':svgWrap('<rect x="8" y="14" width="31" height="46" rx="4" fill="currentColor" opacity=".16"/><rect x="44" y="10" width="31" height="52" rx="4" fill="currentColor" opacity=".3"/><rect x="80" y="14" width="31" height="46" rx="4" fill="currentColor" opacity=".16"/>'),
 'pricing-tiers':svgWrap('<rect x="8" y="12" width="31" height="48" rx="4" fill="currentColor" opacity=".16"/><rect x="44" y="12" width="31" height="48" rx="4" fill="currentColor" opacity=".26"/><rect x="80" y="12" width="31" height="48" rx="4" fill="currentColor" opacity=".16"/><rect x="14" y="20" width="18" height="6" rx="2" fill="currentColor" opacity=".7"/><rect x="50" y="20" width="18" height="6" rx="2" fill="currentColor" opacity=".8"/><rect x="86" y="20" width="18" height="6" rx="2" fill="currentColor" opacity=".7"/>'),
 'price-receipt':svgWrap('<rect x="8" y="10" width="44" height="52" rx="4" fill="currentColor" opacity=".24"/><rect x="14" y="22" width="30" height="10" rx="2" fill="currentColor" opacity=".8"/><rect x="58" y="10" width="54" height="14" rx="3" fill="currentColor" opacity=".16"/><rect x="58" y="28" width="54" height="14" rx="3" fill="currentColor" opacity=".16"/><rect x="58" y="46" width="54" height="16" rx="3" fill="currentColor" opacity=".16"/>'),
 'configurator-teaser':svgWrap('<rect x="8" y="10" width="104" height="32" rx="5" fill="currentColor" opacity=".22"/><circle cx="38" cy="24" r="2" fill="currentColor" opacity=".8"/><circle cx="48" cy="20" r="2" fill="currentColor" opacity=".8"/><circle cx="60" cy="26" r="2" fill="currentColor" opacity=".8"/><circle cx="72" cy="22" r="2" fill="currentColor" opacity=".8"/><circle cx="82" cy="27" r="2" fill="currentColor" opacity=".8"/><rect x="8" y="48" width="32" height="14" rx="3" fill="currentColor" opacity=".16"/><rect x="44" y="48" width="32" height="14" rx="3" fill="currentColor" opacity=".16"/><rect x="80" y="48" width="32" height="14" rx="3" fill="currentColor" opacity=".16"/>'),
 'configurator-slider':svgWrap('<rect x="8" y="12" width="22" height="8" rx="4" fill="currentColor" opacity=".75"/><rect x="34" y="12" width="22" height="8" rx="4" fill="currentColor" opacity=".22"/><rect x="60" y="12" width="22" height="8" rx="4" fill="currentColor" opacity=".22"/><line x1="10" y1="36" x2="110" y2="36" stroke="currentColor" opacity=".35" stroke-width="3" stroke-linecap="round"/><circle cx="54" cy="36" r="6" fill="currentColor" opacity=".85"/><rect x="40" y="50" width="40" height="10" rx="5" fill="currentColor" opacity=".75"/>'),
 'contact-form':svgWrap('<rect x="8" y="10" width="38" height="7" rx="2" fill="currentColor" opacity=".7"/><circle cx="16" cy="32" r="7" fill="currentColor" opacity=".3"/><circle cx="30" cy="32" r="7" fill="currentColor" opacity=".3"/><rect x="54" y="10" width="58" height="11" rx="3" fill="currentColor" opacity=".16"/><rect x="54" y="25" width="58" height="11" rx="3" fill="currentColor" opacity=".16"/><rect x="54" y="40" width="58" height="11" rx="3" fill="currentColor" opacity=".16"/><rect x="54" y="55" width="28" height="8" rx="4" fill="currentColor" opacity=".8"/>'),
 'contact-details':svgWrap('<rect x="8" y="12" width="50" height="12" rx="3" fill="currentColor" opacity=".18"/><rect x="8" y="28" width="50" height="12" rx="3" fill="currentColor" opacity=".18"/><rect x="8" y="44" width="50" height="16" rx="3" fill="currentColor" opacity=".18"/><rect x="64" y="12" width="48" height="48" rx="5" fill="currentColor" opacity=".22"/>'),
 'location-map':svgWrap('<rect x="8" y="10" width="60" height="52" rx="5" fill="currentColor" opacity=".14"/><circle cx="32" cy="32" r="4" fill="currentColor" opacity=".85"/><circle cx="48" cy="44" r="4" fill="currentColor" opacity=".85"/><rect x="74" y="16" width="38" height="14" rx="3" fill="currentColor" opacity=".2"/><rect x="74" y="36" width="38" height="14" rx="3" fill="currentColor" opacity=".2"/>'),
 'cta-box':svgWrap('<rect x="12" y="10" width="96" height="52" rx="6" fill="currentColor" opacity=".16"/><rect x="30" y="20" width="60" height="7" rx="2" fill="currentColor" opacity=".75"/><rect x="36" y="31" width="48" height="4" rx="1.5" fill="currentColor" opacity=".35"/><rect x="44" y="42" width="32" height="10" rx="5" fill="currentColor" opacity=".85"/>'),
 'cta-faces':svgWrap('<rect x="10" y="10" width="100" height="52" rx="6" fill="currentColor" opacity=".16"/><circle cx="28" cy="36" r="8" fill="currentColor" opacity=".35"/><circle cx="42" cy="36" r="8" fill="currentColor" opacity=".35"/><rect x="58" y="22" width="42" height="6" rx="2" fill="currentColor" opacity=".75"/><rect x="58" y="32" width="34" height="4" rx="1.5" fill="currentColor" opacity=".35"/><rect x="58" y="42" width="28" height="9" rx="4.5" fill="currentColor" opacity=".85"/>'),
 'thanks-confirm':svgWrap('<circle cx="60" cy="22" r="10" fill="currentColor" opacity=".25"/><path d="M55 22l3.5 3.5L66 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><rect x="32" y="38" width="56" height="6" rx="2" fill="currentColor" opacity=".7"/><rect x="24" y="50" width="72" height="10" rx="3" fill="currentColor" opacity=".16"/>'),
});

// Deterministische Schlüssel für Seiten-Vorlagen (gültiges _key-Format [a-zA-Z0-9_-]{8,80}, kein Zufall pro state()-Aufruf).
function stampTemplateKeys(value,prefix){
 let counter=0;
 const walk=node=>{
  if(Array.isArray(node))return node.map(walk);
  if(node&&typeof node==='object'){
   const out={};
   for(const [key,child]of Object.entries(node)){
    out[key]=key==='_key'?`${prefix}_${++counter}`:walk(child);
   }
   return out;
  }
  return node;
 };
 return walk(value);
}

const PAGE_TEMPLATE_SPECS=[
 {
  id:'anlass-landingpage',
  label:'Anlass-Landingpage',
  description:'Vollständige Anlass-Seite mit Video-Hero, Kundenlogos, Vorteilen, Referenzen, Konfigurator-Teaser, Preis-Übersicht, FAQ und Anfrageformular.',
  sectionTypes:['landingHero','logoBar','landingBento','landingRefs','landingTeaser','landingPrice','faq','contactForm'],
 },
 {
  id:'leistungsseite',
  label:'Leistungsseite',
  description:'Strukturierte Leistungsseite mit Video-Hero, Text & Medien, Sicherheit & Technik, Ablauf, Referenzen und Anfrageformular.',
  sectionTypes:['landingHero','textMedia','landingSite','tempo','landingRefs','contactForm'],
 },
 {
  id:'kampagnen-landingpage',
  label:'Kampagnen-Landingpage',
  description:'Kampagnen-Einstieg mit Showreel-Hero (FlightHero), Kundenlogos, Anlässen, Nachhaltigkeit und Anfrageformular.',
  sectionTypes:['showreelHero','logoBar','occasions','sustainability','contactForm'],
 },
 {
  id:'leere-seite',
  label:'Leere Seite',
  description:'Schlanker Start mit einem einzelnen Kopfbereich zum freien Aufbau.',
  sectionTypes:['hero'],
 },
];

export function templates(store,records,pool){
 const allPageSections=records.filter(r=>r.type==='page').flatMap(r=>r.data.sections);
 const sections=store.site.sectionSchema.options.map(schema=>{
  const type=schema.shape.type.value;
  const sample=allPageSections.find(s=>s.type===type)??(type==='comparison'?embeddedComparison(allPageSections):undefined);
  const data=templateFor(schema,sample,pool);
  // Neue Abschnitte erben beide Standards, auch wenn das erste Beispiel eine eigene Auswahl hat.
  if(type==='logoBar'){
   for(const field of ['customerList','pressList'])data[field]=schema.shape[field].parse({});
   for(const field of ['customers','pressItems','logos'])delete data[field];
  }
  const title=blockTitle(schema);
  if(!title)throw Error(`Abschnittstyp ohne deutschen Editor-Namen: ${type}`);
  const picker=SECTION_PICKER_META[type];
  if(!picker)throw Error(`Abschnittstyp ohne Kategorie/Wireframe in SECTION_PICKER_META: ${type}`);
  const wireframeSvg=WIREFRAME_SVGS[picker.wireframe]??null;
  const description=blockHelp(schema);
  return {
   type,
   title,
   category:picker.category,
   wireframe:picker.wireframe,
   ...(wireframeSvg?{wireframeSvg}:{}),
   ...(description?{description}:{}),
   data,
   schema:schemaDescription(schema,pool),
  };
 });
 const byType=new Map(sections.map(entry=>[entry.type,entry]));
 const pageTemplates=PAGE_TEMPLATE_SPECS.map(spec=>({
  id:spec.id,
  label:spec.label,
  description:spec.description,
  sectionTypes:spec.sectionTypes,
  sections:spec.sectionTypes.map((type,index)=>{
   const template=byType.get(type);
   if(!template)throw Error(`Seiten-Vorlage ${spec.id} verweist auf unbekannten Abschnittstyp: ${type}`);
   return stampTemplateKeys(structuredClone(template.data),`k_tpl_${spec.id.replace(/[^a-z0-9]/g,'')}_${index}`);
  }),
 }));
 const customerSample=records.find(r=>r.type==='customer');
 const customerSource=store.sourceFor?.('customer/vorlage')??store.site?.sourceFor?.('customer/vorlage')??null;
 const collections=customerSource?[{
  prefix:'customer/',
  title:'Kunde',
  data:{
   name:'',
   logo:{src:customerSample?.data?.logo?.src??'/brand/logos/kunde-eon-weiss.svg',alt:''},
   detail:false,
   order:records.filter(r=>r.type==='customer').length+1,
  },
  schema:schemaDescription(customerSource.schema,pool),
 }]:[];
 const pressSource=store.sourceFor?.('press/vorlage')??store.site?.sourceFor?.('press/vorlage');
 if(pressSource)collections.push({
  prefix:'press/',
  title:'Pressemedium',
  data:{name:'',cleared:false,knock:false,note:{de:'',en:'',nl:''}},
  schema:schemaDescription(pressSource.schema,pool),
 });
 return {collections,sections,pageTemplates};
}
