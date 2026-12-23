# Monatsbericht (Fathom Analytics)

Stand 23.12.2026. Einmal im Monat geht eine Mail mit den wichtigsten Zahlen der Website an Marc und Moritz. Sie ersetzt die einzelnen Anfrage-Mails für Moritz. Gestaltung wie die Anfrage-Mails ([kontaktmails.md](kontaktmails.md)): dunkel, Logo-Plakette, Space Grotesk, Verlaufslinie, Karten. Die Bausteine kommen direkt aus `public/api/_lib/mails.php`.

## Inhalt (Reihenfolge der Mail)

1. **Formularanfragen im Monat**, groß, mit Vormonat. Darunter die Aufteilung nach Anlass und, bei Serverzählung, nach Showgröße (bis 199 / 200–399 / 400–699 / ab 700 / offen).
2. **Besuche:** Besucher*innen, Seitenaufrufe, Ø Besuchsdauer, je mit Vormonat. Fathom liefert über die API keine getrennte Zahl für Besuche: `visits` und `uniques` sind laut Doku dieselbe Zahl.
3. **Weg zur Anfrage:** `form_start` → `form_step_2` → `form_submit` → `lead_sent`, Verhältnisse der Ereigniszahlen und bestätigte Sendungen bezogen auf die Besucherzahl. Mehrfache Ereignisse sind möglich.
4. **Herkunft:** Fathoms Quellenarten (`referrer_source`: Direkt, Suchmaschinen, Anzeigen und Kampagnen …), die fünf häufigsten verweisenden Websites (Google-Länderdomains und die Google-App zusammengefasst) und der Geräteanteil. Markierte Mail-Links gehören ebenfalls zu den Kampagnen. Die Selbstauskunft zur ersten Empfehlung bleibt getrennt.
5. **Meistbesuchte Seiten:** acht Pfade nach Seitenaufrufen, Sprachfassungen getrennt.
6. **Kontaktwege und Konfigurator:** `contact_phone`, `contact_email`, `contact_whatsapp`, `contact_video_call`, `config_start`, `config_to_inquiry` und `config_to_inquiry_bar` getrennt, jeweils Klicks.

**Vergleich mit dem Vormonat:** nur, wenn der Vormonat im Berichtszeitraum liegt (ab `REPORT_SINCE`, dem ersten vollen Tag am 17.12.2026). Sonst steht dort „Erster Monat, kein Vergleich“. Fathom hat vor dem Launch die alte WordPress-Seite gezählt; diese Zahlen werden bewusst nicht verglichen. Ist der Vormonat ein Teilmonat (Dezember 2026 ab 17.12.), steht nur sein Wert da („Dezember (ab 15.12.): 520“), keine Prozentzahl gegen einen halben Monat.

**Teilmonat:** Der Bericht zur neuen Website beginnt am 17.12. Betreff und Kopf sagen das („Monatsbericht Dezember 2026 (ab 15.12.)“, „Teilmonat ab dem Launch: 17.–31.12.2026“). Ein Lauf im laufenden Monat (nur zum Testen) reicht bis heute und ist ebenfalls gekennzeichnet.

Alle Monatsgrenzen gelten in Europe/Berlin. Fathom bekommt `date_from`/`date_to` als Berliner Zeit und `timezone=Europe/Berlin`.

## Anfragen: Serverzählung und Fathom

Fathoms `lead_sent` fehlt bei Besucher*innen mit Werbeblocker. Deshalb zählt der PHP-Endpoint auf Hetzner jede versendete Anfrage selbst (`public/api/_lib/leads.php`):

- Nach dem angenommenen Versand der Team-Mail eine Zeile in `<Ablage>/JJJJ-MM.csv` (Monat nach Berliner Zeit): `zeit,anlass,sprache,drohnen,richtwert`, z. B. `2026-12-19T14:03:00+01:00,privat,de,200-399,1`. Keine Namen, Adressen, Texte, Orte oder Daten. Nur feste IDs kommen in die Datei; alles andere wird leer.
- Nicht gezählt: Herkunftsantworten der Danke-Seite, der Testmodus (`CONTACT_TEST_MODE`, also auch jede Preview), abgelehnter oder abgebrochener Versand.
- Ablage `CONTACT_LEADS_DIR` in `contact.php`, Standard `/usr/home/gbg9jya/flyingstars/leads` (neben `contact-rate`, außerhalb des Webroots), `off` schaltet ab. Ordner 700, Dateien 600, `flock` je Datei. `.since` hält den Tag der ersten gezählten Anfrage.
- Ein Schreibfehler stört den Versand nie (der Zähler wirft nicht, und der Endpoint fängt trotzdem jede Ausnahme ab).

Der Bericht nimmt die Serverzählung für einen Monat, wenn sie vor dessen Beginn lief (`REPORT_COUNTER_SINCE`, sonst `.since`). Sonst nimmt er Fathom und schreibt das unter die Zahl („Fathom-Wert …; Anfragen von Besucher*innen mit Werbeblocker fehlen. Serverzählung seit 19.12.2026: 2.“). Für Dezember 2026 ist das der Fall, ab Januar 2027 gilt die Serverzählung.

## Dateien

| Datei | Aufgabe |
| --- | --- |
| `public/api/_lib/monthly-report.php` | Einstieg für Cron (`php-cgi -q`): Optionen, Konfiguration, Versand, Fehlermail. Bricht in einer Webanfrage sofort ab; der Ordner ist ohnehin per `.htaccess` gesperrt. |
| `public/api/_lib/report.php` | Zeitraum, Fathom-Abruf, Berichtsmodell, Mail-Vorlage (HTML und Text). |
| `public/api/_lib/leads.php` | Anfragen-Zähler (schreiben im Endpoint, lesen im Bericht). |
| `deploy/hetzner/report.config.example.php` | Vorlage der Konfiguration, ohne Werte. |
| `scripts/monthly-report.test.mjs`, `scripts/contact-leads.test.mjs` | Tests (PHP ≥ 8.4 über `PHP_BIN`). |
| `scripts/monthly-report/fixtures/fathom-2027-02.json` | Ausgedachte Fathom-Antworten für Tests und Vorschau. |
| `scripts/monthly-report/render.mjs` | Vorschau in Playwright WebKit, normal und umgedreht, 600 und 390 px. |

Das Skript liegt im Release (`_site/current/api/_lib/`), damit Vorlage, `contact-data.json` (Anlassnamen) und Mailbilder immer zum aktiven Stand passen.

## Konfiguration

`/usr/home/gbg9jya/flyingstars/config/report.php` (Modus 600, anderer Pfad über `FS_REPORT_CONFIG`), Vorlage `deploy/hetzner/report.config.example.php`:

| Schlüssel | Bedeutung |
| --- | --- |
| `FATHOM_API_TOKEN` | Fathom-Schlüssel nur mit Leserecht für die Site (`read:ZYLTRKAR`) |
| `FATHOM_SITE_ID` | `ZYLTRKAR` |
| `FATHOM_HOSTNAME` | `https://flyingstars.art` (Fathom liefert den Hostnamen mit Schema). Filtert Test-Builds (`example.invalid`), Editor und `pages.dev` heraus. |
| `REPORT_TO` | Empfänger, kommagetrennt; jede*r bekommt eine eigene Mail |
| `REPORT_ERROR_TO` | Empfänger der Fehlermail (Marc) |
| `REPORT_SINCE` | `2026-12-17`, erster voller Tag |
| `REPORT_LEADS_DIR` | leer = wie `CONTACT_LEADS_DIR`; `off` = nur Fathom |
| `REPORT_COUNTER_SINCE` | Tag des Deploys mit Zähler; leer = `.since` |

SMTP-Zugang, Absender und Absendername (`SMTP_*`, `CONTACT_FROM`, `SITE_NAME`) liest der Bericht aus `contact.php` (`FS_CONTACT_CONFIG`). Er folgt damit dem geplanten Wechsel von IONOS auf Google Workspace ohne eigene Änderung. `CONTACT_TO`, `CONTACT_BCC` und der Testmodus des Formulars gelten für den Bericht nicht.

## Aufruf

```sh
PHP=/usr/local/php84/bin/php-cgi
SCRIPT=/usr/www/users/gbg9jya/_site/current/api/_lib/monthly-report.php
$PHP -q $SCRIPT                                   # Vormonat an REPORT_TO
$PHP -q $SCRIPT --month=2026-12                   # bestimmter Monat
$PHP -q $SCRIPT --month=2026-12 --dry-run=/tmp/bericht.html   # nur Datei (Bilder als data:-URI), kein Versand
$PHP -q $SCRIPT --to=hey@marcviladrich.com --test # andere Empfänger, „[Test] “ im Betreff
FS_REPORT_ARGS="--month=2026-12 --test" $PHP -q $SCRIPT   # falls php-cgi keine Argumente durchreicht
```

Exitcode 0 bei Erfolg, 1 bei Fehler. Eine Zeile je Lauf geht nach stderr (Cron-Log).

**Cron (Vorschlag):** am 1. jedes Monats um 07:00 für den Vormonat. Der Host läuft in CET/CEST.

```cron
0 7 1 * * /usr/local/php84/bin/php-cgi -q /usr/www/users/gbg9jya/_site/current/api/_lib/monthly-report.php >> $HOME/flyingstars/logs/monatsbericht.log 2>&1
```

`php-cgi` hat ein Zeitlimit von 30 s; das Skript setzt es auf 300 s. Ein Lauf braucht etwa 25 Fathom-Abfragen und lokal rund 8 s (Limit der Fathom-API: 600 Anfragen je Stunde und 5 gleichzeitig, Abfragen hier nacheinander). Jede Abfrage hat 20 s Zeitlimit und bis zu drei Versuche bei 429, 5xx oder Netzfehler.

## Dezember 2026: vor und nach dem Relaunch

Marc (18.12.2026): Dezember erscheint in zwei Berichten. `REPORT_SINCE` steht deshalb auf `2026-12-17`; der Cronlauf am 01.01.2027 berichtet über den 17.–31.12. (neue Website, Serverzählung mit den drei vor dem Deploy von Hand nachgetragenen Anfragen vom 17./18.12.).

Der Teil davor ist ein einmaliger Lauf:

```sh
php-cgi -q …/monthly-report.php --month=2026-12 --since=2026-12-01 --until=2026-12-16 --note=Alte_Website_vor_dem_Relaunch --to=hey@marcviladrich.com --test
```

`--since`/`--until` setzen einen Teilzeitraum, `--note` ersetzt den Hinweis unter der Hauptzahl (Unterstrich = Leerzeichen). Endet der Zeitraum vor `EVENTS_SINCE` (18.12.2026, Beginn der Fathom-Ereignisse), zeigt die Mail die Besucher*innen als Hauptzahl und lässt Anfragen nach Anlass, Weg zur Anfrage und Kontaktwege weg: Die alte Website hat diese Zahlen nicht erfasst.

## Fehler

Scheitert der Bericht (Fathom antwortet nicht oder mit einem Fehler, SMTP lehnt ab, Konfiguration fehlt), geht eine kurze Klartextmail an `REPORT_ERROR_TO` mit Grund und dem Befehl zum erneuten Ausführen. Die Meldungen nennen nur Pfad und HTTP-Status bzw. SMTP-Code, nie Schlüssel, Passwort oder Antworttext; vorsichtshalber werden Schlüssel und Passwort zusätzlich aus jeder Meldung entfernt. Scheitert auch die Fehlermail (SMTP selbst kaputt), steht der Fehler nur im Cron-Log.

## Grenzen

- Die Serverzählung beginnt mit dem Deploy dieses Stands. Für die Zeit davor (Dezember 2026) zeigt der Bericht Fathom-Werte und kennzeichnet sie.
- Alle anderen Zahlen kommen aus Fathom und fehlen für Besucher*innen mit Werbeblocker; die Fußzeile sagt das.
- Fathom verknüpft Besuche nicht über Mitternacht UTC hinweg (Event-Bestandsaufnahme im Hub, Ordner `49-fathom-events-2026-12-17`). „Besucher*innen“ im Monat sind deshalb keine eindeutig gezählten Personen.
- Die Ereignisse laufen seit dem 17.12.2026 abends. Für Dezember fehlen die Tage davor im Weg zur Anfrage und bei den Klicks.
- Fathoms Gesamtzahl der Seitenaufrufe mit Hostnamen-Filter (615 am 18.12.) weicht von der Summe der nach Hostname gruppierten Zeilen ab (513). Der Bericht nimmt die gefilterte Gesamtzahl; die Ursache liegt bei Fathom.

## Prüfen

```sh
PHP_BIN=/opt/homebrew/bin/php node --test scripts/contact-leads.test.mjs scripts/monthly-report.test.mjs
MONTHLY_REPORT_PREVIEW=/tmp/beispiel.html PHP_BIN=/opt/homebrew/bin/php node --test --test-name-pattern=Vorschau scripts/monthly-report.test.mjs
node scripts/monthly-report/render.mjs /tmp/beispiel.html /tmp/bericht-shots beispiel
```
