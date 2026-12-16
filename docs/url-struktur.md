# URL-Struktur zum Launch (Dezember 2026)

Maschinenlesbare Quelle: `src/i18n/url-slugs.mjs`. Diese Datei erzeugt `node scripts/url-structure-doc.mjs`; nicht von Hand ändern.
Weiterleitungen: `node scripts/generate-public-delivery.mjs` → `public/.htaccess` und `public/_redirects`; geprüfte Liste: `docs/url-struktur-redirects.csv`.

## Regeln

- **DE** nach Moritz' Tabelle (von Marc bestätigt): Blog ohne Datum, Landingpages unter `/drohnenshow/…`, Referenzen unter `/referenzen/` mit dem alten WordPress-Slug (bei mehreren der mit den meisten Aufrufen), sonst dem bisherigen Slug. `/drohnenshow/`, `/warum-wir/` → `/`; `/projekte/` → `/referenzen/`.
- **EN/NL** (Marc): Präfix `/en/`, `/nl/` bleibt, der Pfad dahinter ist übersetzt. Alter WordPress-Slug, wenn es einen gab; sonst kurze Übersetzung nach dem Seitentitel. Abschnitte: Blog `blog`/`blog`, Referenzen `our-work`/`onze-shows` (Navigationslabel), Landingpages `drone-show/…`/`droneshow/…` (NL-Texte schreiben „droneshow“).
- **Intern** bleibt der bisherige deutsche Pfad die Kennung (`/drohnenshow-indoor/`, `/blog/2025-02-28-drohne-kosten/`, `/referenzen/westfalen-100/`). Inhalte, Navigation und Komponenten schreiben ihn; `localizedHref` gibt die öffentliche URL der Sprache aus. Content-IDs, `showcase.route` und Medienpfade (`/media/projekte/<route>/`) sind unverändert.
- **WordPress-Duplikat-Suffixe** (`-2`, `-nl`, Emoji) übernehmen wir nicht in neue Slugs; die alten URLs leiten weiter.
- **404**: `/404.html`, `/en/404/`, `/nl/404/` bleiben (Statuscode statt Wort, noindex, nur als Fehlerseite ausgeliefert).
- **AGB**: unter den alten WordPress-Pfaden `/agb/`, `/en/general-terms-and-conditions-gtc/`, `/nl/algemene-voorwaarden/` (Text der WordPress-Seiten). Footer und FAQ verlinken intern `/agb/`; `/AGB/`, `/en/agb/`, `/nl/agb/` leiten weiter.
- **Sitemap**: Seiten mit `noindex` (Danke-Seiten, derzeit auch Impressum und Datenschutz) stehen nicht in der Sitemap (`src/i18n/sitemap.mjs` liest `noindex` aus `src/content/pages/`).

## Seiten

| DE | EN | NL | Alte WordPress-URLs (meiste Aufrufe) | Begründung / Abweichung |
| --- | --- | --- | --- | --- |
| `/` | `/en/` | `/nl/` | `/de/`, `/en/home/`, `/en/why-us/`, `/nl/waarom-wij/` |  |
| `/drohnenshow-preise/` | `/en/prices/` | `/nl/prijzen/` | `/preise/`, `/preise3/`, `/en/preise3/`, `/en/preise/` | EN/NL: alte WordPress-Slugs (/en/prices/ 5.142 Aufrufe, /nl/prijzen/). |
| `/drohnenshow/indoor/` | `/en/drone-show/indoor/` | `/nl/droneshow/indoor/` | `/indoor-drohnenshows/`, `/en/indoor-drone-show/`, `/en/droneshows-indoor/`, `/nl/droneshows-binnenshuis/` | Gruppe /drohnenshow/… (Moritz). EN/NL-Gruppe nach Marc; alte Slugs (/en/indoor-drone-show/, /en/droneshows-indoor/, /nl/droneshows-binnenshuis/) passen nicht in die Gruppe und leiten weiter. NL-Texte nutzen „indoor-droneshow“. |
| `/drohnenshow/hochzeit/` | `/en/drone-show/wedding/` | `/nl/droneshow/bruiloft/` | `/landingpage-hochzeit/`, `/hochzeitsshow/`, `/en/wedding-show/` | Gruppe /drohnenshow/… (Moritz). Kein belastbarer alter EN/NL-Slug (/en/wedding-show/ 1 Aufruf); Übersetzung. |
| `/drohnenshow/werbung-marketing/` | `/en/drone-show/advertising-marketing/` | `/nl/droneshow/reclame-marketing/` | `/landingpage-marketing/`, `/werbung/`, `/en/drone-show-advertising/`, `/nl/reclame-via-droneshows/` | Moritz: werbung-marketing. EN/NL nach Seitentitel „advertising & marketing“ / „reclame & marketing“; alte Slugs (/en/drone-show-advertising/, /nl/reclame-via-droneshows/) leiten weiter. |
| `/referenzen/` | `/en/our-work/` | `/nl/onze-shows/` | `/impressionen/`, `/projects/`, `/en/projects/`, `/en/impressionen/`, `/nl/projecten/` | FlyingStars wollte „Referenzen“ (nicht /projekte/). EN/NL nach Navigationslabel und Seitentitel „Our work“ / „Onze shows“ statt references/referenties; alte /en/projects/ und /nl/projecten/ leiten weiter. |
| `/blog/` | `/en/blog/` | `/nl/blog/` | `/blog grundlagen/`, `/en/blog-en/`, `/nl/blog-nl/`, `/nl/blog-2/` | Marc: Blog bleibt „blog“; alte /en/blog-en/, /nl/blog-nl/, /nl/blog-2/ leiten weiter. |
| `/kontakt/` | `/en/contact/` | `/nl/contact/` | `/drohnenshow-buchen/`, `/contact/`, `/drone-show-booking/`, `/nl/contact-nl/`, `/nl/contact-2/` | EN alter Slug /en/contact/. NL: WordPress hatte /nl/contact-nl/ und /nl/contact-2/ nur, weil „contact“ in derselben Installation schon vergeben war; gewählt der saubere Slug, beide alten leiten weiter. |
| `/danke/` | `/en/thank-you/` | `/nl/bedankt/` | – | Alte Slugs /en/thank-you/ und /nl/bedankt/. |
| `/faq/` | `/en/faq/` | `/nl/faq/` | – |  |
| `/ueber-uns/` | `/en/about-us/` | `/nl/over-ons/` | `/team/` | Keine alte EN/NL-Seite (/en/why-us/ war „Warum wir“ und führt wie /warum-wir/ zur Startseite). |
| `/presse/` | `/en/press/` | `/nl/pers/` | – |  |
| `/nachhaltigkeit/` | `/en/sustainability/` | `/nl/duurzaamheid/` | – |  |
| `/impressum/` | `/en/legal-notice/` | `/nl/juridische-kennisgeving/` | `/en/impressum/` | Alte Slugs /en/legal-notice/ und /nl/juridische-kennisgeving/ (NL-Seitentitel heute „Colofon“; alter Slug hat Vorrang). |
| `/datenschutz/` | `/en/privacy-policy/` | `/nl/privacy/` | `/en/datenschutz/`, `/en/data-protection-policy/` | EN alter Slug /en/privacy-policy/ (250 Aufrufe; /en/data-protection-policy/ 2). NL ohne alte Seite: Seitentitel „Privacy“. |
| `/agb/` | `/en/general-terms-and-conditions-gtc/` | `/nl/algemene-voorwaarden/` | `/AGB/` | Alte WordPress-Pfade in allen Sprachen (Footer, FAQ, Google Ads). Text der WordPress-Seiten wörtlich übernommen (Stand 11. Juni 2025); die alte NL-Seite hatte nur einen niederländischen Titel, der Text war englisch. |

## Blog

| DE | EN | NL | Alte WordPress-URLs (meiste Aufrufe) | Begründung / Abweichung |
| --- | --- | --- | --- | --- |
| `/blog/wie-funktioniert-drohnenshow/` | `/en/blog/how-do-they-do-the-drone-light-show/` | `/nl/blog/hoe-werkt-een-droneshow/` | `/wie-funktioniert-drohnenshow-drohne/`, `/wie-fundiert-eine-drohnenshow-drohne/`, `/en/how-do-they-do-the-drone-light-show/`, `/en/how-does-a-drone-show-work/` | DE: Ausnahme laut Moritz (ohne „-drohne“). EN: alter Slug mit den meisten Aufrufen (195; /en/how-does-a-drone-show-work/ 2). |
| `/blog/drohne-kosten/` | `/en/blog/drone-cost/` | `/nl/blog/wat-kost-een-drone/` (noch keine Fassung) | `/drohne-kosten/`, `/en/drone-cost/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/drohnen-aufbau-funktionsweise/` | `/en/blog/how-does-a-drone-work/` | `/nl/blog/hoe-werkt-een-drone/` (noch keine Fassung) | `/drohnen-aufbau-funktionsweise/`, `/drohnen-aufbau-funktionswei-se/`, `/en/how-does-a-drone-work/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/drohnen-feuerwerk-als-alternative/` | `/en/blog/drones-as-an-alternative-to-fireworks/` | `/nl/blog/drones-als-alternatief-voor-vuurwerk/` | `/drohnen-feuerwerk-als-alternative/`, `/drohnen-feuerwerk-als-alternative-2/`, `/en/drones-as-an-alternative-to-fireworks/`, `/en/blog/drones-as-an-alternative-to-fireworks-eco-friendly-light-show/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/drohnen-fliegen-nachts-dunkel/` | `/en/blog/flying-drones-in-the-dark/` | `/nl/blog/drones-vliegen-in-het-donker/` (noch keine Fassung) | `/drohnen-fliegen-nachts-dunkel/`, `/drohnen-im-dunkeln-fliegen-was-du-wissen-musst/`, `/en/flying-drones-in-the-dark/`, `/en/flying-drones-in-the-dark-what-you-need-to-know/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/drohne-fliegen-in-deutschland/` | `/en/blog/flying-drones-in-germany/` (noch keine Fassung) | `/nl/blog/drone-vliegen-in-duitsland/` (noch keine Fassung) | `/drohne-fliegen-in-deutschland/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/drohnenfuehrerschein-ab-wann-ist-er-pflicht/` | `/en/blog/drone-license-when-do-you-need-one/` (noch keine Fassung) | `/nl/blog/drone-rijbewijs-wanneer-verplicht/` (noch keine Fassung) | `/drohnenfuehrerschein-ab-wann-ist-er-pflicht/`, `/ab-wann-braucht-man-einen-drohnenfuhrerschein/` | EN: alter WordPress-Slug reserviert; es gibt noch keine EN-Fassung, /en/drone-license-when-do-you-need-one/ bleibt bis dahin 404. |
| `/blog/wie-programmiert-man-eine-drohnenshow/` | `/en/blog/how-do-you-program-a-drone-show/` | `/nl/blog/hoe-wordt-een-droneshow-geprogrammeerd/` | `/wie-programmiert-man-eine-drohnenshow/`, `/wie-programmiert-man-drohnenshow/`, `/en/how-do-you-program-a-drone-show/`, `/en/blog/articles/how-to-program-a-drone-show-process-and-costs/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/niederlande-feuerwerk-verbot/` | `/en/blog/netherlands-fireworks-ban/` | `/nl/blog/vuurwerkverbod-nederland/` (noch keine Fassung) | `/niederlande-feuerwerk-verbot/`, `/niederlande-feuerwerk-verbot-auswirkungen-auf-silvesterfeiern-2026/`, `/en/netherlands-fireworks-ban-impact-on-new-years-celebrations-2026-new/`, `/en/netherlands-fireworks-ban/` | EN: /en/netherlands-fireworks-ban/ (legacyPath des Artikels). Die WordPress-Variante „…-2026-new“ (230 Aufrufe) war ein Duplikat, im Repo als Entwurf zusammengelegt; sie leitet weiter. |
| `/blog/alternative-zu-feuerwerk/` | `/en/blog/alternatives-to-fireworks/` (noch keine Fassung) | `/nl/blog/alternatieven-voor-vuurwerk/` (noch keine Fassung) | `/alternative-zu-feuerwerk/`, `/alternative-zu-feuerwer/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/was-kostet-drohnen-versicherung/` | `/en/blog/how-much-does-drone-insurance-cost/` | `/nl/blog/wat-kost-een-droneverzekering/` (noch keine Fassung) | `/was-kostet-drohnen-versicherung/`, `/drohnen-versicherung/`, `/en/how-much-does-drone-insurance-cost/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/drohne-spanien/` | `/en/blog/drones-in-spain/` (noch keine Fassung) | `/nl/blog/drone-in-spanje/` (noch keine Fassung) | `/drohne-spanien/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/drohnenshow-berlin/` | `/en/blog/drone-show-berlin/` (noch keine Fassung) | `/nl/blog/droneshow-berlijn/` (noch keine Fassung) | `/drohnenshow-berlin/`, `/drohenshow berlin/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/drohnenshow-leipzig/` | `/en/blog/drone-show-leipzig/` (noch keine Fassung) | `/nl/blog/droneshow-leipzig/` (noch keine Fassung) | `/drohnenshow-leipzig/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/drohnenshow-oberhausen/` | `/en/blog/drone-show-oberhausen/` (noch keine Fassung) | `/nl/blog/droneshow-oberhausen/` (noch keine Fassung) | `/drohnenshow-oberhausen/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/drohnenshow-china-weltrekorde-technik/` | `/en/blog/drone-show-china/` | `/nl/blog/droneshow-china/` (noch keine Fassung) | `/drohnenshow-china-weltrekorde-technik/`, `/drohnenshow-china-weltrekorde-technik-magische-lichtshows/`, `/en/drone-show-china/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/drohnen-kennzeichen/` | `/en/blog/drone-identification-label/` (noch keine Fassung) | `/nl/blog/drone-registratielabel/` (noch keine Fassung) | `/drohnen-kennzeichen/`, `/drohnen-kennzeichen-2/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |
| `/blog/testflug-wie-eine-drohnenshow-entsteht/` (noch keine Fassung) | `/en/blog/test-flight-how-a-drone-show-takes-shape/` (noch keine Fassung) | `/nl/blog/testvlucht-hoe-een-droneshow-ontstaat/` (noch keine Fassung) | – | Entwurf ohne alte URL; Slug = Content-ID ohne Datum. |
| `/blog/drohnenshow-stuttgart/` | `/en/blog/drone-show-stuttgart/` (noch keine Fassung) | `/nl/blog/droneshow-stuttgart/` (noch keine Fassung) | `/drohnenshow-stuttgart/` | DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels. |

## Referenzen

| DE | EN | NL | Alte WordPress-URLs (meiste Aufrufe) | Begründung / Abweichung |
| --- | --- | --- | --- | --- |
| `/referenzen/aussergewoehnlicher-einsatz-bei-der-airpower24/` | `/en/our-work/exceptional-deployment-at-airpower24/` | `/nl/onze-shows/airpower24/` | `/aussergewoehnlicher-einsatz-bei-der-airpower24/`, `/airpower-drohnenshow/`, `/en/exceptional-deployment-at-airpower24/`, `/en/airpower-droneshow/` | Alte WordPress-Slugs mit den meisten Aufrufen. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/deutsche-umwelthilfe-kampagne/` | `/en/our-work/german-environmental-campaign/` | `/nl/onze-shows/boellerciao/` | `/deutsche-umwelthilfe-kampagne/`, `/deutsche-umwelthilfe-fur-die-kampagne-bollerciao-in-berlin/`, `/en/german-environmental-campaign/`, `/en/german-environmental-aid-for-the-bollerciao-campaign-in-berlin/` | DE: /deutsche-umwelthilfe-kampagne/ (198) vor /projekte/… (44) und dem Titel-Slug (38). |
| `/referenzen/75-jahre-eisenhuttenstadt-jubilaumsshows-beim-stadtfest/` | `/en/our-work/75-years-of-eisenhuettenstadt-anniversary-shows-at-the-city-festival/` | `/nl/onze-shows/eisenhuettenstadt-75/` | `/75-jahre-eisenhuttenstadt-jubilaumsshows-beim-stadtfest/`, `/75-jahre-eisenhuettenstadt-jubilaumsshows-beim-stadtfest/`, `/en/75-years-of-eisenhuettenstadt-anniversary-shows-at-the-city-festival/` | Alte WordPress-Slugs mit den meisten Aufrufen. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/eon-hamburg/` | `/en/our-work/eon-hamburg/` | `/nl/onze-shows/eon-hamburg/` | – | Keine alte WordPress-URL: bisheriger Slug. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/exploring-reinvented-der-neue-ford-explorer/` | `/en/our-work/exploring-reinvented-the-new-ford-explorer/` | `/nl/onze-shows/exploring-reinvented-de-nieuwe-ford-explorer/` | `/exploring-reinvented-der-neue-ford-explorer/`, `/ford-drohnenshow/`, `/en/exploring-reinvented-the-new-ford-explorer/`, `/en/ford-droneshow/` | DE: alter Slug (100) vor /ford-drohnenshow/ (26). NL: „der neue“ übersetzt. |
| `/referenzen/extraschicht-duisburg/` | `/en/our-work/extra-shift-duisburg/` | `/nl/onze-shows/extraschicht-duisburg/` | `/extraschicht-duisburg/`, `/en/extra-shift-duisburg/` | Alte WordPress-Slugs mit den meisten Aufrufen. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/fruehlingsfest-special/` | `/en/our-work/spring-festival-special/` | `/nl/onze-shows/voorjaarsfeest-special/` | `/fruehlingsfest-special/`, `/en/spring-festival-special/` | Alte WordPress-Slugs mit den meisten Aufrufen. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/fruehlingsshow-triple-z/` | `/en/our-work/spring-show-triple-z/` | `/nl/onze-shows/lenteshow-triple-z/` | – | Keine alte WordPress-URL: bisheriger Slug. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/heiratsantrag-sie-hat-ja-gesagt/` | `/en/our-work/marriage-proposal-she-said-yes/` | `/nl/onze-shows/huwelijksaanzoek-hugenpoet/` | `/heiratsantrag-sie-hat-ja-gesagt/`, `/heiratsantrag-sie-hat-ja-gesagt-🤍/`, `/en/marriage-proposal-she-said-yes/`, `/en/marriage-proposal-she-said-yes-🤍/` | Alte WordPress-Slugs mit den meisten Aufrufen. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/besondere-hochzeitsueberraschung-fuer-brautpaar-und-gaestinnen/` | `/en/our-work/special-wedding-surprise-for-the-bride-groom-and-all-their-guests/` | `/nl/onze-shows/bruiloftsverrassing-recklinghausen/` | `/besondere-hochzeitsueberraschung-fuer-brautpaar-und-gaestinnen/`, `/en/special-wedding-surprise-for-the-bride-groom-and-all-their-guests/` | Alte WordPress-Slugs mit den meisten Aufrufen. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/kein-bock-auf-nazis/` | `/en/our-work/kein-bock-auf-nazis/` | `/nl/onze-shows/kein-bock-auf-nazis/` | – | Keine alte WordPress-URL: bisheriger Slug. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/loreal-prada-paradoxe/` | `/en/our-work/loreal-perfume-prada-paradoxe/` | `/nl/onze-shows/loreal-prada-rheinturm/` | `/loreal-prada-paradoxe/`, `/projekte/influencer-event-von-l’oréal-für-das-parfüm-prada-paradoxe-mitten-in-düsseldorf/`, `/en/loreal-perfume-prada-paradoxe/`, `/en/projekte/influencer-event-von-l’oréal-für-das-parfüm-prada-paradoxe-mitten-in-düsseldorf/` | DE: /loreal-prada-paradoxe/ (296) vor dem /projekte/-Titelpfad (104). |
| `/referenzen/movie-parks-germany-christmas/` | `/en/our-work/movie-park-germany-christmas/` | `/nl/onze-shows/movie-park-germany/` | `/movie-parks-germany-christmas/`, `/projekte/abschluss-highlight-des-movie-parks-germany-zum-hollywood-christmas/`, `/en/movie-park-germany-christmas/`, `/en/final-highlight-of-movie-park-germany-at-hollywood-christmas/` | DE: /movie-parks-germany-christmas/ (148, Schreibweise wie in WordPress) vor dem /projekte/-Titelpfad (43). |
| `/referenzen/musikalischer-teaser-bokkenrijders/` | `/en/our-work/musical-teaser-bokkenrijders/` | `/nl/onze-shows/muzikale-teaser-bokkenrijders/` | `/musikalischer-teaser-bokkenrijders/`, `/en/musical-teaser-bokkenrijders/` | Alte WordPress-Slugs mit den meisten Aufrufen. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/nfl-berlin-game/` | `/en/our-work/nfl-berlin-game/` | `/nl/onze-shows/nfl-berlin-game/` | – | Keine alte WordPress-URL: bisheriger Slug. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/nfl-announcement-muenchen/` | `/en/our-work/nfl-announcement-munich/` | `/nl/onze-shows/nfl-muenchen/` | `/nfl-announcement-muenchen/`, `/projekte/nfl-announcement-des-hometeams-in-münchen-/`, `/en/nfl-announcement-munich/`, `/en/nfl-announcement-of-the-home-team-in-munich/` | DE: /nfl-announcement-muenchen/ (394) vor /projekte/nfl-announcement-des-hometeams-in-münchen-/ (230). |
| `/referenzen/puma-bundesliga/` | `/en/our-work/puma-bundesliga/` | `/nl/onze-shows/puma-bundesliga/` | `/puma-bundesliga/`, `/projekte/100-drohnen-für-puma-zum-anstoß-eines-bundesliga-derbys/`, `/en/puma-bundesliga-2/`, `/en/100-drones-for-puma-at-the-start-of-a-bundesliga-derby/` | DE: alter Slug /puma-bundesliga/ (199). EN: /en/puma-bundesliga-2/ (75) ohne das WordPress-Duplikat-Suffix „-2“. |
| `/referenzen/ruhrorter-hafenfest/` | `/en/our-work/ruhrort-harbour-festival/` | `/nl/onze-shows/havenfeest-ruhrort/` | – | Keine alte WordPress-URL: bisheriger Slug. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/powerpoint-im-jahr-2024-drohnenshow-zur-ansprache-des-ceos-von-siemens-mobility/` | `/en/our-work/powerpoint-in-the-year-2024-drone-show-for-the-speech-by-the-ceo-of-siemens-mobility/` | `/nl/onze-shows/siemens-mobility/` | `/powerpoint-im-jahr-2024-drohnenshow-zur-ansprache-des-ceos-von-siemens-mobility/`, `/siemens-mobility/`, `/en/powerpoint-in-the-year-2024-drone-show-for-the-speech-by-the-ceo-of-siemens-mobility/`, `/en/siemens-mobility-2/` | Alte WordPress-Slugs mit den meisten Aufrufen. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/elektrofestival-sonnemondsterne/` | `/en/our-work/sonnemondsterne-electro-festival/` | `/nl/onze-shows/sonnemondsterne/` | `/elektrofestival-sonnemondsterne/`, `/projekte/erste-drohnen-show-auf-dem-elektrofestival-sonnemondsterne/`, `/en/sonnemondsterne-electro-festival/`, `/en/first-drone-show-at-the-sonnemondsterne-electro-festival/` | DE: /elektrofestival-sonnemondsterne/ (126) vor dem /projekte/-Titelpfad (36). |
| `/referenzen/spotify-luciano-x-apache-207/` | `/en/our-work/spotify-luciano-x-apache-207/` | `/nl/onze-shows/spotify-luciano-apache/` | `/spotify-luciano-x-apache-207/`, `/en/spotify-luciano-x-apache-207-2/` | EN: /en/spotify-luciano-x-apache-207-2/ ohne das WordPress-Duplikat-Suffix „-2“. |
| `/referenzen/statia-oranjestad/` | `/en/our-work/statia-oranjestad/` | `/nl/onze-shows/statia-oranjestad/` | – | Keine alte WordPress-URL: bisheriger Slug. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/50-jahre-golf-an-der-scalaria-am-wolfgangsee/` | `/en/our-work/50-years-of-golf-at-the-scalaria-on-lake-wolfgang-austria/` | `/nl/onze-shows/vw-50-golf/` | `/50-jahre-golf-an-der-scalaria-am-wolfgangsee/`, `/50-jahre-vw-golf/`, `/en/50-years-of-golf-at-the-scalaria-on-lake-wolfgang-austria/`, `/en/50-years-vw-golf/` | Alte WordPress-Slugs mit den meisten Aufrufen. NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben). |
| `/referenzen/100-jahriges-westfalen-ag/` | `/en/our-work/100th-anniversary-of-westfalen-ag/` | `/nl/onze-shows/westfalen-100/` | `/100-jahriges-westfalen-ag/`, `/projekte/100-jähriges-westfalen-ag-/`, `/en/100th-anniversary-of-westfalen-ag/`, `/en/projekte/100-jähriges-westfalen-ag-/` | DE: /100-jahriges-westfalen-ag/ (111) vor /projekte/100-jähriges-westfalen-ag-/ (59). |

## Weiterleitungen

384 Quellen, jede mit einem einzigen 301 auf eine Route des Builds (wordpress: 176, bisherige-url: 119, abschnitt: 16, zusammengelegt: 1, datei: 72). Jede Regel greift mit und ohne Schrägstrich am Ende und behält die Query (gclid, utm_*). Herkunft:

- `wordpress`: alte WordPress-URLs aus `docs/legacy-url-inventory.json` und `docs/legacy-url-additions.json` (Tippfehler, Duplikate, alte `/projekte/<titel>/`-Pfade),
- `bisherige-url`: jede bisherige URL der neuen Seite (`/blog/<datum>-…`, `/referenzen/<kurz>/`, `/drohnenshow-*`, `/en/…` und `/nl/…` mit deutschen Slugs),
- `abschnitt`: `/projekte/`, `/leistungen/`, `/warum-wir/`, `/show-konfigurator/`, `/drohnenshow/` je Sprache,
- `zusammengelegt`: der doppelte EN-Artikel zum Feuerwerksverbot,
- `datei`: alte WordPress-Uploads (`/wp-content/uploads/…`), deren Datei byte-gleich auf der neuen Seite liegt (`docs/wordpress-media-migration.json`, sha256) → diese Datei. Dateiquellen greifen nur exakt (ohne Schrägstrich). Die zwei Preislisten-PDFs der Wix-Vorgängerseite (`/_files/ugd/…pdf`) führen unter `wordpress` zur Preisseite.

**WordPress-ID-Links** (`docs/legacy-wp-ids.json`, 100 IDs): `/?p=<ID>` und `/?page_id=<ID>` mit inhaltlich gleichem Ziel (WP-GUID und Titel aus der WordPress-Datenbank, Ziel gleich dem 301 des alten WordPress-Pfads). Eigene Regel je ID in der Release-`.htaccess` vor der Sprachwahl auf `/`: `RewriteCond %{QUERY_STRING} ^p=1378(?:&(.*))?$` → Ziel ohne den ID-Parameter, weitere Parameter bleiben (`/?p=1378&utm_source=x` → `…/?utm_source=x`). Unbekannte IDs und alle anderen Aufrufe von `/` (`/?gclid=…`, `/?utm_source=…`) bleiben unberührt. Die Cloudflare-`_redirects` kennt keine Query-Regeln; dort fehlen die ID-Links.

| Alter Link | Neues Ziel | WordPress-Titel |
| --- | --- | --- |
| `/?p=1378` | `/referenzen/nfl-announcement-muenchen/` | NFL-Announcement des Hometeams in München |
| `/?p=1498` | `/referenzen/loreal-prada-paradoxe/` | Influencer Event von L’Oréal für das Parfüm Prada Paradoxe mitten in Düsseldorf |
| `/?p=1531` | `/referenzen/deutsche-umwelthilfe-kampagne/` | Deutsche Umwelthilfe für die Kampagne #Böllerciao in Berlin |
| `/?p=1541` | `/referenzen/movie-parks-germany-christmas/` | Abschluss Highlight des Movie Parks Germany zum Hollywood Christmas |
| `/?p=1551` | `/referenzen/elektrofestival-sonnemondsterne/` | Erste Drohnen-Show auf dem Elektrofestival Sonnemondsterne |
| `/?p=1557` | `/referenzen/puma-bundesliga/` | 100 Drohnen für PUMA zum Anstoß eines Bundesliga Derbys |
| `/?p=1584` | `/referenzen/100-jahriges-westfalen-ag/` | 100-jähriges Westfalen AG |
| `/?p=3011` | `/en/our-work/nfl-announcement-munich/` | NFL announcement of the home team in Munich |
| `/?p=3016` | `/en/our-work/100th-anniversary-of-westfalen-ag/` | 100th anniversary of Westfalen AG |
| `/?p=3021` | `/en/our-work/sonnemondsterne-electro-festival/` | First drone show at the Sonnemondsterne electro festival |
| `/?p=3032` | `/en/our-work/movie-park-germany-christmas/` | Final highlight of Movie Park Germany at Hollywood Christmas |
| `/?p=3038` | `/en/our-work/puma-bundesliga/` | 100 drones for PUMA at the start of a Bundesliga derby |
| `/?p=3045` | `/en/our-work/german-environmental-campaign/` | German Environmental Aid for the #Böllerciao Campaign in Berlin |
| `/?p=3383` | `/referenzen/exploring-reinvented-der-neue-ford-explorer/` | Exploring Reinvented: der neue Ford Explorer |
| `/?p=3400` | `/referenzen/50-jahre-golf-an-der-scalaria-am-wolfgangsee/` | 50 Jahre Golf an der Scalaria am Wolfgangsee |
| `/?p=3411` | `/referenzen/besondere-hochzeitsueberraschung-fuer-brautpaar-und-gaestinnen/` | Eine ganz besondere Hochzeitsüberraschung für Brautpaar und Gäst*innen! |
| `/?p=3418` | `/referenzen/aussergewoehnlicher-einsatz-bei-der-airpower24/` | Außergewöhnlicher Einsatz bei der AIRPOWER24 |
| `/?p=3430` | `/referenzen/powerpoint-im-jahr-2024-drohnenshow-zur-ansprache-des-ceos-von-siemens-mobility/` | PowerPoint im Jahr 2024: Drohnenshow zur Ansprache des CEOs von Siemens Mobility |
| `/?p=3442` | `/en/our-work/loreal-perfume-prada-paradoxe/` | Influencer event by L'Oréal for the perfume Prada Paradoxe in the middle of Düsseldorf |
| `/?p=3447` | `/en/our-work/exploring-reinvented-the-new-ford-explorer/` | Exploring Reinvented: the new Ford Explorer |
| `/?p=3460` | `/en/our-work/special-wedding-surprise-for-the-bride-groom-and-all-their-guests/` | A very special wedding surprise for the bride & groom and all their guests! |
| `/?p=3466` | `/en/our-work/50-years-of-golf-at-the-scalaria-on-lake-wolfgang-austria/` | 50 years of golf at the Scalaria on Lake Wolfgang, Austria |
| `/?p=3474` | `/en/our-work/powerpoint-in-the-year-2024-drone-show-for-the-speech-by-the-ceo-of-siemens-mobility/` | PowerPoint in the year 2024: Drone show for the speech by the CEO of Siemens Mobility |
| `/?p=3487` | `/en/our-work/exceptional-deployment-at-airpower24/` | Exceptional deployment at AIRPOWER24 |
| `/?p=3599` | `/blog/wie-funktioniert-drohnenshow/` | Wie funktioniert eine Drohnenshow? |
| `/?p=3637` | `/en/blog/how-do-they-do-the-drone-light-show/` | How does a drone show work? |
| `/?p=4124` | `/blog/drohne-kosten/` | Was kostet eine Drohne? |
| `/?p=4126` | `/en/blog/drone-cost/` | How much do drones cost? |
| `/?p=4320` | `/blog/drohnen-fliegen-nachts-dunkel/` | Drohnen im Dunkeln fliegen – Was du wissen musst |
| `/?p=4328` | `/blog/drohnen-feuerwerk-als-alternative/` | Drohnen als Alternative zum Feuerwerk: Ein umweltschonendes Lichtspektakel |
| `/?p=4337` | `/blog/drohnen-aufbau-funktionsweise/` | Drohnen Aufbau: Wie funktioniert eine Drohne? |
| `/?p=4342` | `/en/blog/flying-drones-in-the-dark/` | Flying Drones in the Dark – What You Need to Know |
| `/?p=4347` | `/en/blog/drones-as-an-alternative-to-fireworks/` | Drones As An Alternative To Fireworks: An Eco-Friendly Light Spectacle |
| `/?p=4352` | `/en/blog/how-does-a-drone-work/` | Drone Anatomy: How Does a Drone Work? |
| `/?p=4865` | `/blog/drohne-fliegen-in-deutschland/` | Wo darf man Drohnen fliegen? |
| `/?p=4957` | `/blog/wie-programmiert-man-eine-drohnenshow/` | Wie programmiert man eine Drohnenshow? |
| `/?p=4971` | `/en/blog/how-do-you-program-a-drone-show/` | How do you program a drone show? |
| `/?p=4980` | `/blog/drohnenfuehrerschein-ab-wann-ist-er-pflicht/` | Drohnenführerschein – Ab wann ist er Pflicht? |
| `/?p=5084` | `/en/our-work/spotify-luciano-x-apache-207/` | Spotify – Luciano x Apache 207 |
| `/?p=5140` | `/referenzen/spotify-luciano-x-apache-207/` | Spotify – Luciano x Apache 207 |
| `/?p=5145` | `/referenzen/fruehlingsfest-special/` | Frühlingsfest Special |
| `/?p=5153` | `/en/our-work/spring-festival-special/` | Spring Festival Special |
| `/?p=5159` | `/en/our-work/marriage-proposal-she-said-yes/` | Marriage proposal: She said “YES” 🤍 |
| `/?p=5164` | `/referenzen/heiratsantrag-sie-hat-ja-gesagt/` | Heiratsantrag: Sie hat “JA” gesagt 🤍 |
| `/?p=5195` | `/blog/niederlande-feuerwerk-verbot/` | Niederlande Feuerwerk Verbot: Auswirkungen auf Silvester 2026 |
| `/?p=5207` | `/en/blog/netherlands-fireworks-ban/` | Netherlands Fireworks Ban: Impact on New Year’s Celebrations 2026 |
| `/?p=5500` | `/en/blog/netherlands-fireworks-ban/` | Netherlands Fireworks Ban: Impact on New Year’s Celebrations 2026 |
| `/?p=5754` | `/en/blog/how-much-does-drone-insurance-cost/` | How much does drone insurance cost |
| `/?p=6103` | `/blog/alternative-zu-feuerwerk/` | Alternative zum Silvester-Feuerwerk: 6 nachhaltige Optionen |
| `/?p=6177` | `/blog/was-kostet-drohnen-versicherung/` | Was kostet die Drohnen-Versicherung: Ein Überblick |
| `/?p=6405` | `/blog/drohnenshow-china-weltrekorde-technik/` | Drohnenshow China: Weltrekorde, Technik & magische Lichtshows |
| `/?p=6440` | `/en/blog/drone-show-china/` | Drone Show China: World Records & Magical Light Shows |
| `/?p=6444` | `/referenzen/extraschicht-duisburg/` | Extraschicht Duisburg |
| `/?p=6460` | `/en/our-work/extra-shift-duisburg/` | Extra Shift Duisburg |
| `/?p=6466` | `/referenzen/musikalischer-teaser-bokkenrijders/` | Musical Teaser: Bokkenrijders |
| `/?p=6477` | `/en/our-work/musical-teaser-bokkenrijders/` | Musical Teaser: Bokkenrijders |
| `/?p=6486` | `/referenzen/75-jahre-eisenhuttenstadt-jubilaumsshows-beim-stadtfest/` | 75 Jahre Eisenhüttenstadt – Jubiläumsshows beim Stadtfest |
| `/?p=6493` | `/en/our-work/75-years-of-eisenhuettenstadt-anniversary-shows-at-the-city-festival/` | 75 years of Eisenhüttenstadt – anniversary shows at the city festival |
| `/?p=6607` | `/blog/drohnen-kennzeichen/` | Drohnenkennzeichen: Regeln, Kennzeichnungspflicht & eID |
| `/?p=6893` | `/blog/drohne-spanien/` | Drohne in Spanien – Drohnenregeln verstehen und sicher anwenden |
| `/?p=6917` | `/blog/drohnenshow-berlin/` | Drohnenshow Berlin: Spektakuläre Lichtshows über der Hauptstadt |
| `/?p=7244` | `/blog/drohnenshow-oberhausen/` | Drohnenshow Oberhausen: Spektakuläre Lichtmomente im Ruhrgebiet |
| `/?p=7264` | `/blog/drohnenshow-leipzig/` | Drohnenshow in Leipzig: Spektakuläre Lichtshows über der Stadt |
| `/?p=7397` | `/blog/drohnenshow-stuttgart/` | Drohnenshow Stuttgart: Moderne Lichtinszenierung beim Stuttgarter Lichterfest |
| `/?page_id=952` | `/drohnenshow-preise/` | Preise |
| `/?page_id=1177` | `/kontakt/` | Kontakt |
| `/?page_id=1328` | `/referenzen/` | Projekte |
| `/?page_id=2029` | `/impressum/` | Impressum |
| `/?page_id=2034` | `/datenschutz/` | Datenschutz |
| `/?page_id=2043` | `/agb/` | AGB |
| `/?page_id=2819` | `/en/` | Home |
| `/?page_id=2845` | `/en/prices/` | Prices |
| `/?page_id=2952` | `/en/general-terms-and-conditions-gtc/` | General Terms and Conditions (GTC) |
| `/?page_id=2960` | `/en/privacy-policy/` | Privacy Policy |
| `/?page_id=2966` | `/en/legal-notice/` | Legal Notice |
| `/?page_id=2979` | `/en/contact/` | Contact |
| `/?page_id=3054` | `/en/our-work/` | Projects |
| `/?page_id=3541` | `/en/blog/` | Blog |
| `/?page_id=3585` | `/blog/` | Blog |
| `/?page_id=3790` | `/drohnenshow/hochzeit/` | Landingpage Hochzeit |
| `/?page_id=4619` | `/drohnenshow/indoor/` | Indoor-Drohnenshows |
| `/?page_id=4730` | `/en/drone-show/indoor/` | Indoor Drone Shows |
| `/?page_id=5096` | `/en/thank-you/` | Thank you |
| `/?page_id=5104` | `/danke/` | Danke |
| `/?page_id=5383` | `/drohnenshow/werbung-marketing/` | Drohnenshow Werbung |
| `/?page_id=5517` | `/` | Warum wir? |
| `/?page_id=5892` | `/en/` | Why us? |
| `/?page_id=6323` | `/en/drone-show/advertising-marketing/` | Drone show advertising |
| `/?page_id=7032` | `/kontakt/` | Drohnenshow buchen |
| `/?page_id=7889` | `/nl/contact/` | Contact |
| `/?page_id=7903` | `/nl/` | Home |
| `/?page_id=7926` | `/nl/droneshow/reclame-marketing/` | Reclame via droneshows |
| `/?page_id=7928` | `/nl/prijzen/` | Prijzen |
| `/?page_id=7951` | `/nl/blog/` | Blog |
| `/?page_id=7959` | `/nl/droneshow/indoor/` | Droneshows binnenshuis |
| `/?page_id=7964` | `/nl/onze-shows/` | Projecten |
| `/?page_id=7979` | `/nl/juridische-kennisgeving/` | Juridische kennisgeving |
| `/?page_id=7981` | `/nl/algemene-voorwaarden/` | Algemene voorwaarden |
| `/?page_id=7983` | `/nl/bedankt/` | Bedankt |
| `/?page_id=8004` | `/nl/` | Waarom wij? |

Ohne Ziel bleiben (404): Tag-/Kategorie-/Autorenarchive, Test- und Spamseiten, `/en/drone-license-when-do-you-need-one/` (keine EN-Fassung), alte Uploads ohne byte-gleiche neue Datei (Logos, Favicons, WhatsApp-QR, verkleinerte Varianten), alte WordPress-Skripte und -Stylesheets, unbekannte WordPress-IDs sowie die Testseiten `?page_id=7612` und `?page_id=7640`.

Der Hetzner-Front-Controller (`deploy/hetzner/kit/front.htaccess`) und der Preview-Router hängen den Schrägstrich nur noch an Ordner mit `index.html`. Sonst bekäme `/drohnenshow` (Ordner ohne Seite) erst einen Schrägstrich und dann die Weiterleitung: zwei Sprünge. **Auf dem Host einmal `setup-host.sh` ausführen**, damit die neue `front.htaccess` aktiv wird.
