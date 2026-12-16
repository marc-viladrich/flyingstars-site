/**
 * Öffentliche URL-Struktur je Sprache (Launch Dezember 2026). Eine Quelle für Seiten, Artikel und Referenzen; lesbare
 * Fassung mit Begründung je Abweichung: docs/url-struktur.md (node scripts/url-structure-doc.mjs).
 *
 * Interne Kennung jeder Route bleibt der bisherige deutsche Pfad (Quellschlüssel), z. B. `/drohnenshow-indoor/`,
 * `/blog/2025-02-28-drohne-kosten/`, `/referenzen/westfalen-100/`. Inhalte, Navigation und Komponenten schreiben ihn,
 * `localizedHref` (routing.mjs) setzt beim Ausgeben den öffentlichen Pfad der Seitensprache ein. Content-IDs,
 * `showcase.route` und Medienpfade (/media/projekte/<route>/) ändern sich dadurch nicht.
 *
 * Nur Daten, keine Seiteneffekte: Browser-Bundles, die localizedHref nicht nutzen, lassen die Tabelle weg.
 */

/** Abschnittsnamen je Sprache (erstes Pfadsegment unter dem Sprachpräfix). */
export const SECTION_SLUGS = {
  blog: { de: 'blog', en: 'blog', nl: 'blog' },
  // EN/NL nach Navigationslabel und Seitentitel („Our work“, „Onze shows“), nicht „references“/„referenties“.
  referenzen: { de: 'referenzen', en: 'our-work', nl: 'onze-shows' },
  // Landingpage-Gruppe; NL schreibt auf der Seite „droneshow“ zusammen.
  drohnenshow: { de: 'drohnenshow', en: 'drone-show', nl: 'droneshow' },
};

/** Seiten (Collection `pages`) und Systemrouten: Quellschlüssel → öffentlicher Pfad je Sprache. */
export const PAGE_PATHS = {
  '/': { de: '/', en: '/en/', nl: '/nl/' },
  '/drohnenshow-preise/': { de: '/drohnenshow-preise/', en: '/en/prices/', nl: '/nl/prijzen/' },
  '/drohnenshow-indoor/': { de: '/drohnenshow/indoor/', en: '/en/drone-show/indoor/', nl: '/nl/droneshow/indoor/' },
  '/drohnenshow-hochzeit/': { de: '/drohnenshow/hochzeit/', en: '/en/drone-show/wedding/', nl: '/nl/droneshow/bruiloft/' },
  '/drohnenshow-werbung/': { de: '/drohnenshow/werbung-marketing/', en: '/en/drone-show/advertising-marketing/', nl: '/nl/droneshow/reclame-marketing/' },
  '/referenzen/': { de: '/referenzen/', en: '/en/our-work/', nl: '/nl/onze-shows/' },
  '/blog/': { de: '/blog/', en: '/en/blog/', nl: '/nl/blog/' },
  '/kontakt/': { de: '/kontakt/', en: '/en/contact/', nl: '/nl/contact/' },
  '/danke/': { de: '/danke/', en: '/en/thank-you/', nl: '/nl/bedankt/' },
  '/faq/': { de: '/faq/', en: '/en/faq/', nl: '/nl/faq/' },
  '/ueber-uns/': { de: '/ueber-uns/', en: '/en/about-us/', nl: '/nl/over-ons/' },
  '/presse/': { de: '/presse/', en: '/en/press/', nl: '/nl/pers/' },
  '/nachhaltigkeit/': { de: '/nachhaltigkeit/', en: '/en/sustainability/', nl: '/nl/duurzaamheid/' },
  '/impressum/': { de: '/impressum/', en: '/en/legal-notice/', nl: '/nl/juridische-kennisgeving/' },
  '/datenschutz/': { de: '/datenschutz/', en: '/en/privacy-policy/', nl: '/nl/privacy/' },
  // Alte WordPress-Pfade der AGB (Footer- und Ads-Ziel, 333 + 136 Aufrufe); Text der WordPress-Seite übernommen.
  '/agb/': { de: '/agb/', en: '/en/general-terms-and-conditions-gtc/', nl: '/nl/algemene-voorwaarden/' },
};

/** Blogartikel: Content-ID ohne Sprachordner → Slug je Sprache (unter /blog/). Auch für Sprachen ohne Fassung
 *  festgelegt, damit eine spätere Übersetzung sofort ihre endgültige URL hat. */
export const POST_SLUGS = {
  '2025-01-14-wie-funktioniert-drohnenshow-drohne': { de: 'wie-funktioniert-drohnenshow', en: 'how-do-they-do-the-drone-light-show', nl: 'hoe-werkt-een-droneshow' },
  '2025-02-28-drohne-kosten': { de: 'drohne-kosten', en: 'drone-cost', nl: 'wat-kost-een-drone' },
  '2025-03-31-drohnen-aufbau-funktionsweise': { de: 'drohnen-aufbau-funktionsweise', en: 'how-does-a-drone-work', nl: 'hoe-werkt-een-drone' },
  '2025-03-31-drohnen-feuerwerk-als-alternative': { de: 'drohnen-feuerwerk-als-alternative', en: 'drones-as-an-alternative-to-fireworks', nl: 'drones-als-alternatief-voor-vuurwerk' },
  '2025-03-31-drohnen-fliegen-nachts-dunkel': { de: 'drohnen-fliegen-nachts-dunkel', en: 'flying-drones-in-the-dark', nl: 'drones-vliegen-in-het-donker' },
  '2025-05-08-drohne-fliegen-in-deutschland': { de: 'drohne-fliegen-in-deutschland', en: 'flying-drones-in-germany', nl: 'drone-vliegen-in-duitsland' },
  '2025-05-12-drohnenfuehrerschein-ab-wann-ist-er-pflicht': { de: 'drohnenfuehrerschein-ab-wann-ist-er-pflicht', en: 'drone-license-when-do-you-need-one', nl: 'drone-rijbewijs-wanneer-verplicht' },
  '2025-06-12-wie-programmiert-man-eine-drohnenshow': { de: 'wie-programmiert-man-eine-drohnenshow', en: 'how-do-you-program-a-drone-show', nl: 'hoe-wordt-een-droneshow-geprogrammeerd' },
  '2025-07-14-niederlande-feuerwerk-verbot': { de: 'niederlande-feuerwerk-verbot', en: 'netherlands-fireworks-ban', nl: 'vuurwerkverbod-nederland' },
  '2025-09-23-alternative-zu-feuerwerk': { de: 'alternative-zu-feuerwerk', en: 'alternatives-to-fireworks', nl: 'alternatieven-voor-vuurwerk' },
  '2025-11-01-was-kostet-drohnen-versicherung': { de: 'was-kostet-drohnen-versicherung', en: 'how-much-does-drone-insurance-cost', nl: 'wat-kost-een-droneverzekering' },
  '2025-12-18-drohne-spanien': { de: 'drohne-spanien', en: 'drones-in-spain', nl: 'drone-in-spanje' },
  '2026-01-19-drohnenshow-berlin': { de: 'drohnenshow-berlin', en: 'drone-show-berlin', nl: 'droneshow-berlijn' },
  '2026-05-04-drohnenshow-leipzig': { de: 'drohnenshow-leipzig', en: 'drone-show-leipzig', nl: 'droneshow-leipzig' },
  '2026-05-04-drohnenshow-oberhausen': { de: 'drohnenshow-oberhausen', en: 'drone-show-oberhausen', nl: 'droneshow-oberhausen' },
  '2026-06-30-drohnenshow-china-weltrekorde-technik': { de: 'drohnenshow-china-weltrekorde-technik', en: 'drone-show-china', nl: 'droneshow-china' },
  '2026-07-05-drohnen-kennzeichen': { de: 'drohnen-kennzeichen', en: 'drone-identification-label', nl: 'drone-registratielabel' },
  '2026-10-06-testflug-wie-eine-drohnenshow-entsteht': { de: 'testflug-wie-eine-drohnenshow-entsteht', en: 'test-flight-how-a-drone-show-takes-shape', nl: 'testvlucht-hoe-een-droneshow-ontstaat' },
  '2026-10-07-drohnenshow-stuttgart': { de: 'drohnenshow-stuttgart', en: 'drone-show-stuttgart', nl: 'droneshow-stuttgart' },
};

/** Referenzen: `showcase.route` (= Content-ID, Medienordner) → Slug je Sprache (unter dem Referenzen-Abschnitt). */
export const PROJECT_SLUGS = {
  'airpower24': { de: 'aussergewoehnlicher-einsatz-bei-der-airpower24', en: 'exceptional-deployment-at-airpower24', nl: 'airpower24' },
  'boellerciao': { de: 'deutsche-umwelthilfe-kampagne', en: 'german-environmental-campaign', nl: 'boellerciao' },
  'eisenhuettenstadt-75': { de: '75-jahre-eisenhuttenstadt-jubilaumsshows-beim-stadtfest', en: '75-years-of-eisenhuettenstadt-anniversary-shows-at-the-city-festival', nl: 'eisenhuettenstadt-75' },
  'eon-hamburg': { de: 'eon-hamburg', en: 'eon-hamburg', nl: 'eon-hamburg' },
  'exploring-reinvented-der-neue-ford-explorer': { de: 'exploring-reinvented-der-neue-ford-explorer', en: 'exploring-reinvented-the-new-ford-explorer', nl: 'exploring-reinvented-de-nieuwe-ford-explorer' },
  'extraschicht-duisburg': { de: 'extraschicht-duisburg', en: 'extra-shift-duisburg', nl: 'extraschicht-duisburg' },
  'fruehlingsfest-essen': { de: 'fruehlingsfest-special', en: 'spring-festival-special', nl: 'voorjaarsfeest-special' },
  'fruehlingsshow-triple-z': { de: 'fruehlingsshow-triple-z', en: 'spring-show-triple-z', nl: 'lenteshow-triple-z' },
  'heiratsantrag-hugenpoet': { de: 'heiratsantrag-sie-hat-ja-gesagt', en: 'marriage-proposal-she-said-yes', nl: 'huwelijksaanzoek-hugenpoet' },
  'hochzeit-recklinghausen': { de: 'besondere-hochzeitsueberraschung-fuer-brautpaar-und-gaestinnen', en: 'special-wedding-surprise-for-the-bride-groom-and-all-their-guests', nl: 'bruiloftsverrassing-recklinghausen' },
  'kein-bock-auf-nazis': { de: 'kein-bock-auf-nazis', en: 'kein-bock-auf-nazis', nl: 'kein-bock-auf-nazis' },
  'loreal-prada-rheinturm': { de: 'loreal-prada-paradoxe', en: 'loreal-perfume-prada-paradoxe', nl: 'loreal-prada-rheinturm' },
  'movie-park-germany': { de: 'movie-parks-germany-christmas', en: 'movie-park-germany-christmas', nl: 'movie-park-germany' },
  'musikalischer-teaser-bokkenrijders': { de: 'musikalischer-teaser-bokkenrijders', en: 'musical-teaser-bokkenrijders', nl: 'muzikale-teaser-bokkenrijders' },
  'nfl-berlin-game': { de: 'nfl-berlin-game', en: 'nfl-berlin-game', nl: 'nfl-berlin-game' },
  'nfl-muenchen': { de: 'nfl-announcement-muenchen', en: 'nfl-announcement-munich', nl: 'nfl-muenchen' },
  'puma-bundesliga': { de: 'puma-bundesliga', en: 'puma-bundesliga', nl: 'puma-bundesliga' },
  'ruhrorter-hafenfest': { de: 'ruhrorter-hafenfest', en: 'ruhrort-harbour-festival', nl: 'havenfeest-ruhrort' },
  'siemens-mobility': { de: 'powerpoint-im-jahr-2024-drohnenshow-zur-ansprache-des-ceos-von-siemens-mobility', en: 'powerpoint-in-the-year-2024-drone-show-for-the-speech-by-the-ceo-of-siemens-mobility', nl: 'siemens-mobility' },
  'sonnemondsterne': { de: 'elektrofestival-sonnemondsterne', en: 'sonnemondsterne-electro-festival', nl: 'sonnemondsterne' },
  'spotify-luciano-apache': { de: 'spotify-luciano-x-apache-207', en: 'spotify-luciano-x-apache-207', nl: 'spotify-luciano-apache' },
  'statia-oranjestad': { de: 'statia-oranjestad', en: 'statia-oranjestad', nl: 'statia-oranjestad' },
  'vw-50-golf': { de: '50-jahre-golf-an-der-scalaria-am-wolfgangsee', en: '50-years-of-golf-at-the-scalaria-on-lake-wolfgang-austria', nl: 'vw-50-golf' },
  'westfalen-100': { de: '100-jahriges-westfalen-ag', en: '100th-anniversary-of-westfalen-ag', nl: 'westfalen-100' },
};
