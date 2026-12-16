// Schreibt docs/url-struktur.md aus der Slug-Tabelle (src/i18n/url-slugs.mjs) und den Weiterleitungen der Auslieferung
// (scripts/lib/public-delivery.mjs). Begründungen für Abweichungen stehen hier, damit Tabelle und Doku nicht auseinanderlaufen.
//   node scripts/url-structure-doc.mjs
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {LOCALES,routeTable} from '../src/i18n/routing.mjs';
import {PAGE_PATHS,POST_SLUGS,PROJECT_SLUGS,SECTION_SLUGS} from '../src/i18n/url-slugs.mjs';
import {deliveryRedirects,wordpressIdRedirects} from './lib/public-delivery.mjs';
import {readEditorialRecords} from './seo-fallback-report.mjs';
import {publicRouteEntries} from '../src/i18n/public-routes.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));

/** Begründung je Abweichung von der Grundregel (DE: Moritz' Tabelle; EN/NL: alter WordPress-Slug, sonst Übersetzung). */
const WHY={
 '/drohnenshow-preise/':'EN/NL: alte WordPress-Slugs (/en/prices/ 5.142 Aufrufe, /nl/prijzen/).',
 '/drohnenshow-indoor/':'Gruppe /drohnenshow/… (Moritz). EN/NL-Gruppe nach Marc; alte Slugs (/en/indoor-drone-show/, /en/droneshows-indoor/, /nl/droneshows-binnenshuis/) passen nicht in die Gruppe und leiten weiter. NL-Texte nutzen „indoor-droneshow“.',
 '/drohnenshow-hochzeit/':'Gruppe /drohnenshow/… (Moritz). Kein belastbarer alter EN/NL-Slug (/en/wedding-show/ 1 Aufruf); Übersetzung.',
 '/drohnenshow-werbung/':'Moritz: werbung-marketing. EN/NL nach Seitentitel „advertising & marketing“ / „reclame & marketing“; alte Slugs (/en/drone-show-advertising/, /nl/reclame-via-droneshows/) leiten weiter.',
 '/referenzen/':'FlyingStars wollte „Referenzen“ (nicht /projekte/). EN/NL nach Navigationslabel und Seitentitel „Our work“ / „Onze shows“ statt references/referenties; alte /en/projects/ und /nl/projecten/ leiten weiter.',
 '/kontakt/':'EN alter Slug /en/contact/. NL: WordPress hatte /nl/contact-nl/ und /nl/contact-2/ nur, weil „contact“ in derselben Installation schon vergeben war; gewählt der saubere Slug, beide alten leiten weiter.',
 '/danke/':'Alte Slugs /en/thank-you/ und /nl/bedankt/.',
 '/blog/':'Marc: Blog bleibt „blog“; alte /en/blog-en/, /nl/blog-nl/, /nl/blog-2/ leiten weiter.',
 '/ueber-uns/':'Keine alte EN/NL-Seite (/en/why-us/ war „Warum wir“ und führt wie /warum-wir/ zur Startseite).',
 '/impressum/':'Alte Slugs /en/legal-notice/ und /nl/juridische-kennisgeving/ (NL-Seitentitel heute „Colofon“; alter Slug hat Vorrang).',
 '/datenschutz/':'EN alter Slug /en/privacy-policy/ (250 Aufrufe; /en/data-protection-policy/ 2). NL ohne alte Seite: Seitentitel „Privacy“.',
 '/agb/':'Alte WordPress-Pfade in allen Sprachen (Footer, FAQ, Google Ads). Text der WordPress-Seiten wörtlich übernommen (Stand 11. Juni 2025); die alte NL-Seite hatte nur einen niederländischen Titel, der Text war englisch.',
 '/blog/2025-01-14-wie-funktioniert-drohnenshow-drohne/':'DE: Ausnahme laut Moritz (ohne „-drohne“). EN: alter Slug mit den meisten Aufrufen (195; /en/how-does-a-drone-show-work/ 2).',
 '/blog/2025-07-14-niederlande-feuerwerk-verbot/':'EN: /en/netherlands-fireworks-ban/ (legacyPath des Artikels). Die WordPress-Variante „…-2026-new“ (230 Aufrufe) war ein Duplikat, im Repo als Entwurf zusammengelegt; sie leitet weiter.',
 '/blog/2025-05-12-drohnenfuehrerschein-ab-wann-ist-er-pflicht/':'EN: alter WordPress-Slug reserviert; es gibt noch keine EN-Fassung, /en/drone-license-when-do-you-need-one/ bleibt bis dahin 404.',
 '/blog/2026-10-06-testflug-wie-eine-drohnenshow-entsteht/':'Entwurf ohne alte URL; Slug = Content-ID ohne Datum.',
 '/referenzen/puma-bundesliga/':'DE: alter Slug /puma-bundesliga/ (199). EN: /en/puma-bundesliga-2/ (75) ohne das WordPress-Duplikat-Suffix „-2“.',
 '/referenzen/spotify-luciano-apache/':'EN: /en/spotify-luciano-x-apache-207-2/ ohne das WordPress-Duplikat-Suffix „-2“.',
 '/referenzen/nfl-muenchen/':'DE: /nfl-announcement-muenchen/ (394) vor /projekte/nfl-announcement-des-hometeams-in-münchen-/ (230).',
 '/referenzen/westfalen-100/':'DE: /100-jahriges-westfalen-ag/ (111) vor /projekte/100-jähriges-westfalen-ag-/ (59).',
 '/referenzen/loreal-prada-rheinturm/':'DE: /loreal-prada-paradoxe/ (296) vor dem /projekte/-Titelpfad (104).',
 '/referenzen/movie-park-germany/':'DE: /movie-parks-germany-christmas/ (148, Schreibweise wie in WordPress) vor dem /projekte/-Titelpfad (43).',
 '/referenzen/sonnemondsterne/':'DE: /elektrofestival-sonnemondsterne/ (126) vor dem /projekte/-Titelpfad (36).',
 '/referenzen/boellerciao/':'DE: /deutsche-umwelthilfe-kampagne/ (198) vor /projekte/… (44) und dem Titel-Slug (38).',
 '/referenzen/exploring-reinvented-der-neue-ford-explorer/':'DE: alter Slug (100) vor /ford-drohnenshow/ (26). NL: „der neue“ übersetzt.',
};
const NL_REFERENCE_RULE='NL ohne alte WordPress-URL: bisheriger Slug, deutsche Wörter übersetzt (Eigennamen bleiben).';

const md=s=>String(s).replaceAll('|','\\|');
const inventory=JSON.parse(await readFile(path.join(root,'docs/legacy-url-inventory.json'),'utf8'));
const views=new Map(inventory.entries.map(e=>[e.path,e.views]));
const redirects=await deliveryRedirects(root);
const wordpressFor=new Map();
for(const r of redirects.filter(r=>r.origin==='wordpress'))wordpressFor.set(r.to,[...(wordpressFor.get(r.to)??[]),r.from]);
const records=await readEditorialRecords(root);
const entries=prefix=>records.filter(r=>r.id.startsWith(prefix+'/')).map(r=>({id:r.id.slice(prefix.length+1),data:r.data}));
const live=new Set(publicRouteEntries({pages:entries('page'),projects:entries('project'),posts:entries('post')}).map(r=>r.path));
const table=routeTable();
const cell=(key,locale)=>{const p=table.get(key)[locale];return live.has(p)?`\`${p}\``:`\`${p}\` (noch keine Fassung)`;};
const oldOf=key=>LOCALES.flatMap(l=>(wordpressFor.get(table.get(key)[l])??[]).sort((a,b)=>(views.get(b)??0)-(views.get(a)??0)).slice(0,2).map(p=>`\`${p}\``)).join(', ')||'–';
const rows=(keys,why)=>keys.map(key=>`| ${LOCALES.map(l=>cell(key,l)).join(' | ')} | ${oldOf(key)} | ${md(WHY[key]??why?.(key)??'')} |`).join('\n');
const head='| DE | EN | NL | Alte WordPress-URLs (meiste Aufrufe) | Begründung / Abweichung |\n| --- | --- | --- | --- | --- |';
const idTitles=new Map(JSON.parse(await readFile(path.join(root,'docs/legacy-wp-ids.json'),'utf8')).entries.map(e=>[e.query,e.title]));
const ids=wordpressIdRedirects(root);
const idTable=['| Alter Link | Neues Ziel | WordPress-Titel |','| --- | --- | --- |',...ids.map(({query,to})=>`| \`/?${query}\` | \`${to}\` | ${md(idTitles.get(query)??'')} |`)].join('\n');
const byOrigin=Object.entries(Object.groupBy(redirects,r=>r.origin)).map(([o,l])=>`${o}: ${l.length}`).join(', ');

const text=`# URL-Struktur zum Launch (Dezember 2026)

Maschinenlesbare Quelle: \`src/i18n/url-slugs.mjs\`. Diese Datei erzeugt \`node scripts/url-structure-doc.mjs\`; nicht von Hand ändern.
Weiterleitungen: \`node scripts/generate-public-delivery.mjs\` → \`public/.htaccess\` und \`public/_redirects\`; geprüfte Liste: \`docs/url-struktur-redirects.csv\`.

## Regeln

- **DE** nach Moritz' Tabelle (von Marc bestätigt): Blog ohne Datum, Landingpages unter \`/drohnenshow/…\`, Referenzen unter \`/referenzen/\` mit dem alten WordPress-Slug (bei mehreren der mit den meisten Aufrufen), sonst dem bisherigen Slug. \`/drohnenshow/\`, \`/warum-wir/\` → \`/\`; \`/projekte/\` → \`/referenzen/\`.
- **EN/NL** (Marc): Präfix \`/en/\`, \`/nl/\` bleibt, der Pfad dahinter ist übersetzt. Alter WordPress-Slug, wenn es einen gab; sonst kurze Übersetzung nach dem Seitentitel. Abschnitte: Blog \`${SECTION_SLUGS.blog.en}\`/\`${SECTION_SLUGS.blog.nl}\`, Referenzen \`${SECTION_SLUGS.referenzen.en}\`/\`${SECTION_SLUGS.referenzen.nl}\` (Navigationslabel), Landingpages \`${SECTION_SLUGS.drohnenshow.en}/…\`/\`${SECTION_SLUGS.drohnenshow.nl}/…\` (NL-Texte schreiben „droneshow“).
- **Intern** bleibt der bisherige deutsche Pfad die Kennung (\`/drohnenshow-indoor/\`, \`/blog/2025-02-28-drohne-kosten/\`, \`/referenzen/westfalen-100/\`). Inhalte, Navigation und Komponenten schreiben ihn; \`localizedHref\` gibt die öffentliche URL der Sprache aus. Content-IDs, \`showcase.route\` und Medienpfade (\`/media/projekte/<route>/\`) sind unverändert.
- **WordPress-Duplikat-Suffixe** (\`-2\`, \`-nl\`, Emoji) übernehmen wir nicht in neue Slugs; die alten URLs leiten weiter.
- **404**: \`/404.html\`, \`/en/404/\`, \`/nl/404/\` bleiben (Statuscode statt Wort, noindex, nur als Fehlerseite ausgeliefert).
- **AGB**: unter den alten WordPress-Pfaden \`/agb/\`, \`/en/general-terms-and-conditions-gtc/\`, \`/nl/algemene-voorwaarden/\` (Text der WordPress-Seiten). Footer und FAQ verlinken intern \`/agb/\`; \`/AGB/\`, \`/en/agb/\`, \`/nl/agb/\` leiten weiter.
- **Sitemap**: Seiten mit \`noindex\` (Danke-Seiten, derzeit auch Impressum und Datenschutz) stehen nicht in der Sitemap (\`src/i18n/sitemap.mjs\` liest \`noindex\` aus \`src/content/pages/\`).

## Seiten

${head}
${rows(Object.keys(PAGE_PATHS))}

## Blog

${head}
${rows(Object.keys(POST_SLUGS).map(id=>`/blog/${id}/`),()=> 'DE: alter WordPress-Slug ohne Datum. EN: alter Slug, sonst Übersetzung des Titels. NL: Übersetzung des Titels.')}

## Referenzen

${head}
${rows(Object.keys(PROJECT_SLUGS).map(route=>`/referenzen/${route}/`),key=>wordpressFor.has(table.get(key).de)?`Alte WordPress-Slugs mit den meisten Aufrufen. ${NL_REFERENCE_RULE}`:`Keine alte WordPress-URL: bisheriger Slug. ${NL_REFERENCE_RULE}`)}

## Weiterleitungen

${redirects.length} Quellen, jede mit einem einzigen 301 auf eine Route des Builds (${byOrigin}). Jede Regel greift mit und ohne Schrägstrich am Ende und behält die Query (gclid, utm_*). Herkunft:

- \`wordpress\`: alte WordPress-URLs aus \`docs/legacy-url-inventory.json\` und \`docs/legacy-url-additions.json\` (Tippfehler, Duplikate, alte \`/projekte/<titel>/\`-Pfade),
- \`bisherige-url\`: jede bisherige URL der neuen Seite (\`/blog/<datum>-…\`, \`/referenzen/<kurz>/\`, \`/drohnenshow-*\`, \`/en/…\` und \`/nl/…\` mit deutschen Slugs),
- \`abschnitt\`: \`/projekte/\`, \`/leistungen/\`, \`/warum-wir/\`, \`/show-konfigurator/\`, \`/drohnenshow/\` je Sprache,
- \`zusammengelegt\`: der doppelte EN-Artikel zum Feuerwerksverbot,
- \`datei\`: alte WordPress-Uploads (\`/wp-content/uploads/…\`), deren Datei byte-gleich auf der neuen Seite liegt (\`docs/wordpress-media-migration.json\`, sha256) → diese Datei. Dateiquellen greifen nur exakt (ohne Schrägstrich). Die zwei Preislisten-PDFs der Wix-Vorgängerseite (\`/_files/ugd/…pdf\`) führen unter \`wordpress\` zur Preisseite.

**WordPress-ID-Links** (\`docs/legacy-wp-ids.json\`, ${ids.length} IDs): \`/?p=<ID>\` und \`/?page_id=<ID>\` mit inhaltlich gleichem Ziel (WP-GUID und Titel aus der WordPress-Datenbank, Ziel gleich dem 301 des alten WordPress-Pfads). Eigene Regel je ID in der Release-\`.htaccess\` vor der Sprachwahl auf \`/\`: \`RewriteCond %{QUERY_STRING} ^p=1378(?:&(.*))?$\` → Ziel ohne den ID-Parameter, weitere Parameter bleiben (\`/?p=1378&utm_source=x\` → \`…/?utm_source=x\`). Unbekannte IDs und alle anderen Aufrufe von \`/\` (\`/?gclid=…\`, \`/?utm_source=…\`) bleiben unberührt. Die Cloudflare-\`_redirects\` kennt keine Query-Regeln; dort fehlen die ID-Links.

${idTable}

Ohne Ziel bleiben (404): Tag-/Kategorie-/Autorenarchive, Test- und Spamseiten, \`/en/drone-license-when-do-you-need-one/\` (keine EN-Fassung), alte Uploads ohne byte-gleiche neue Datei (Logos, Favicons, WhatsApp-QR, verkleinerte Varianten), alte WordPress-Skripte und -Stylesheets, unbekannte WordPress-IDs sowie die Testseiten \`?page_id=7612\` und \`?page_id=7640\`.

Der Hetzner-Front-Controller (\`deploy/hetzner/kit/front.htaccess\`) und der Preview-Router hängen den Schrägstrich nur noch an Ordner mit \`index.html\`. Sonst bekäme \`/drohnenshow\` (Ordner ohne Seite) erst einen Schrägstrich und dann die Weiterleitung: zwei Sprünge. **Auf dem Host einmal \`setup-host.sh\` ausführen**, damit die neue \`front.htaccess\` aktiv wird.
`;
await writeFile(path.join(root,'docs/url-struktur.md'),text);
console.log('docs/url-struktur.md geschrieben');
