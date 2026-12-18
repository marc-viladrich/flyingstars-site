# Kontaktformular auf Hetzner (PHP)

Stand 08.12.2026. Launch auf Hetzner Webhosting L am 15.12.2026; bis dahin bleibt Cloudflare mit `functions/api/contact.ts` live. Beide Endpoints haben denselben Antwortvertrag und erzeugen dieselben Mails ([kontaktmails.md](kontaktmails.md)).

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `public/api/contact.php` | Einstieg. Apache schreibt `/api/contact` intern hierher um (Regel in der `.htaccess`, Branch `hetzner/pipeline`); das Formular postet weiter auf `/api/contact`. |
| `public/api/_lib/*.php` | Logik: `endpoint.php` (Ablauf wie `contact.ts`), `ratelimit.php` (Rate-Limit, nur Hetzner), `leads.php` (Anfragen-Zähler für den [Monatsbericht](monatsbericht.md), nur Hetzner), `mails.php` (Vorlagen wie `src/server/contact-mails.mjs`), `mime.php`, `smtp.php` (PHP-Streams, 587 STARTTLS / 465 TLS, Zertifikatsprüfung), `logo.php` (Logo-Anhänge), `form.php` (Anfrage, Formulardaten), `data.php`, `util.php` (JavaScript-Semantik: Längen in UTF-16, `trim`, Wahrheitswerte). |
| `public/api/_lib/.htaccess` | `Require all denied`: die Bibliotheken sind nicht direkt aufrufbar. |
| `public/api/_lib/contact-data.json` | Übersetzungen, Grenzen, Anlässe, Kontaktdaten, Parameter des Ab-Preises, Datumsformate, Mailschrift. Erzeugt von `scripts/contact-php-data.mjs` aus denselben Modulen wie die Pages Function; beim Build schreibt `scripts/contact-php-build.mjs` sie frisch nach `dist/`. Nie von Hand ändern. |
| `deploy/hetzner/contact.config.example.php` | Vorlage der Konfiguration, ohne Werte. |

Die Mailbilder (`media/mail/*.png|gif`) liest der Endpoint aus dem ausgelieferten Release (Dokumentwurzel = zwei Ebenen über `_lib/`), statt wie Cloudflare über `env.ASSETS`. Fehlt ein Bild, gehen die Mails als reiner Text (wie bisher).

**Eine Quelle:** Texte, Bezeichnungen, Preise und Formate kommen ausschließlich aus dem Generator. Die Vorlagen- und Ablauflogik ist in PHP nachgebaut; `scripts/contact-php.test.mjs` schickt dieselben Anfragen an beide Endpoints und vergleicht Status, Kopfzeilen, JSON/HTML, Betreff, Text und HTML jeder Mail, Bilder, Anhänge und die HMAC-Signatur der Ergänzungsmail Byte für Byte, dazu den MIME-Aufbau und den SMTP-Ablauf gegen einen lokalen TLS-Server. **Wer `contact.ts` oder `contact-mails.mjs` ändert, ändert die PHP-Fassung mit;** der Test schlägt sonst fehl. Er braucht PHP ≥ 8.4 (`PHP_BIN`), ohne PHP wird er übersprungen.

## Konfiguration

Datei `/usr/home/gbg9jya/flyingstars/config/contact.php` (Modus 600, außerhalb des Webroots; anderer Pfad über die Umgebungsvariable `FS_CONTACT_CONFIG`). Sie gibt ein Array mit denselben Namen wie die Variablen im Pages-Projekt zurück: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CONTACT_FROM`, `CONTACT_TO`, `CONTACT_BCC`, `CONTACT_TEST_MODE`, `CONTACT_TEST_COPY`, `SITE_NAME`, `TURNSTILE_SECRET`, `CONTACT_SIGNING_KEY`, dazu optional `SMTP_TRANSCRIPT` (Mitschrift zur Fehlersuche, siehe Vorlage), `CONTACT_RATE_DIR` und `CONTACT_TRUSTED_PROXIES` (Rate-Limit, unten) sowie `CONTACT_LEADS_DIR` (Anfragen-Zähler, Standard `/usr/home/gbg9jya/flyingstars/leads`, `off` schaltet ab; [monatsbericht.md](monatsbericht.md)). Fehlt die Datei oder ein Pflichtwert, antwortet der Endpoint wie auf Cloudflare mit `state: 'not-configured'`.

**Produktion und Previews getrennt (seit 08.12.2026):** Previews lesen `/usr/home/gbg9jya/flyingstars/config/contact.preview.php` (gleicher Ordner und Aufbau, Modus 600; bei `FS_CONTACT_CONFIG` entsprechend `<name>.preview.php`). Preview heißt: Host `preview.flyingstars.art` oder das Release liegt unter `_previews/` (`is_preview()` in `endpoint.php`). Previews laufen immer im Testmodus (`CONTACT_TEST_MODE` wird dort auf `true` gesetzt, Bestätigungen gehen an `CONTACT_TO` der Preview-Datei, nie an eine eingetippte Adresse). Fehlt `contact.preview.php`, antwortet das Formular der Preview mit `state: 'not-configured'` und verschickt nichts; die Produktionsdatei liest eine Preview nie. Das Rate-Limit teilen sich beide (`contact-rate`). Test: `scripts/contact-config.test.mjs`.

Werte aus gopass, nie über die Kommandozeile ausgeben:

- SMTP heute: FlyingStars' IONOS-Postfach `kunden/flyingstars/ionos-smtp/wordpress-bestand/*` (smtp.ionos.de, 587).
- **Nach der IONOS-Kündigung** auf Google Workspace umstellen: nur `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS` (z. B. smtp.gmail.com, 587, App-Passwort eines Workspace-Kontos, oder smtp-relay.gmail.com). SPF erlaubt Google bereits; DKIM für Google fehlt noch ([kontaktmails.md](kontaktmails.md), Zustellbarkeit).
- Turnstile: `kunden/flyingstars/turnstile/TURNSTILE_SECRET`. Die Hostname-Liste des Widgets muss `flyingstars.art` enthalten (ist eingetragen) und jede Hetzner-Vorschau-Subdomain, auf der das Formular getestet wird.
- Signatur: `kunden/flyingstars/kontaktformular/CONTACT_SIGNING_KEY`.

## Abweichungen von Cloudflare

- **Extras kommagetrennt:** PHP-FPM wertet `multipart/form-data` selbst aus und behält von einem wiederholten Feld nur den letzten Wert; `enable_post_data_reading=0` lässt sich auf Hetzner nicht per `.htaccess` setzen (htscanner setzt den Wert erst nach dem Einlesen, geprüft am 08.12.2026). Das Formularskript (`src/scripts/form-contract.ts`) schickt mehrere Extras deshalb als ein Feld `extras=film,schweiz`; beide Endpoints nehmen beide Formen an. Ohne JavaScript sendet der Browser `application/x-www-form-urlencoded`, das der Endpoint roh aus `php://input` liest, also exakt wie Cloudflare.
- Bei `multipart/form-data` (Formularskript) prüft PHP doppelte Felder nur noch eingeschränkt (zusammengefallene Felder sind nicht erkennbar) und die Gesamtgröße über `Content-Length`. Datei- und Feldgrenzen gelten unverändert.
- Turnstile per curl mit 10 s Zeitlimit statt `fetch`; HMAC mit `hash_hmac` statt WebCrypto (gleiche Signatur, Test wacht).
- Unerwartete Fehler (Ausnahme im PHP-Code) antworten mit 500 und JSON `contactAPI.unconfirmed`; auf Cloudflare liefert die Plattform dann eine eigene 500-Seite.
- **Rate-Limit** (nur Hetzner; auf Cloudflare war es als WAF-Regel geplant): je Besucher höchstens 5 Versände in 10 Minuten und 20 in 24 Stunden, Anfragen und Herkunftsantworten der Danke-Seite zusammen (die Herkunftsantwort hat kein Turnstile). Gezählt wird erst direkt vor dem Versand, nach allen Prüfungen und nach Turnstile; abgelehnte Versuche zählen nicht. Darüber antwortet der Endpoint mit 429 und `contactAPI.tooMany` im üblichen Fehlerformat (JSON `{ok:false,detail}` oder lesbare Seite), ohne Mail.
  - Besucher = `REMOTE_ADDR`. Auf Hetzner setzt `mod_remoteip` sie schon auf die echte Besucher-IP (geprüft am 08.12.2026 mit einer Probedatei: `X-Forwarded-For` kommt nicht an, `X-Real-IP` reicht der Proxy ungeprüft vom Browser durch und wird deshalb nie gelesen). Nur wenn `REMOTE_ADDR` in `CONTACT_TRUSTED_PROXIES` steht (kommagetrennt, Standard leer), zählt der letzte Eintrag von `X-Forwarded-For`. IPv6 zählt je /64.
  - Ablage `CONTACT_RATE_DIR`, Standard `/usr/home/gbg9jya/flyingstars/contact-rate` (zwei Ebenen über der Konfigurationsdatei, außerhalb des Webroots, wird mit Modus 700 angelegt); `off` schaltet das Limit ab. Eine Datei je Besucher mit den Zeitpunkten der letzten 24 Stunden, Name = HMAC-SHA-256 der IP mit einem zufälligen Schlüssel (`.key`, Modus 600), also keine IP im Klartext; `flock` je Datei, verwaiste Dateien räumt der Endpoint gelegentlich selbst weg. Ist die Ablage nicht beschreibbar, bleibt das Formular offen.
  - Test: `scripts/contact-ratelimit.test.mjs`. Die Pages Function hat kein Gegenstück; der Paritätstest läuft ohne Limit.

## Prüfen

```sh
node scripts/contact-php-data.mjs           # Daten neu erzeugen (nach Änderungen an Texten, Preisen, Anlässen)
node --test scripts/contact-php.test.mjs    # PHP gegen Pages Function
node --test scripts/contact-ratelimit.test.mjs  # Rate-Limit
node --test scripts/contact-leads.test.mjs      # Anfragen-Zähler
for f in public/api/contact.php public/api/_lib/*.php; do php -l "$f"; done
```

Echter Versand auf dem Host am 08.12.2026: Endpoint, Bibliotheken und Mailbilder in `~/public_html/_probe-contact/`, angesprochen über `/usr/local/php84/bin/php-cgi` mit CGI-Umgebung und multipart-Body wie vom Formularskript (mit SVG-Logo und kommagetrennten Extras). Per HTTP ging es nicht mehr, weil der Front-Controller seit 15:04 jede Anfrage an flyingstars.art in `_site/current` leitet. Konfiguration aus gopass, Testmodus, Empfänger Marc, Cloudflares Turnstile-Testschlüssel `1x0000000000000000000000000000000AA`.

- Host `flyingstars.art`: 403 `contactAPI.spam`, kein SMTP. Der Testschlüssel meldet `hostname: example.com`; die Hostname-Bindung greift.
- Host `example.com`: 200 `state: sent`, Team- und Bestätigungsmail (53 KB / 450 KB) über smtp.ionos.de:587, STARTTLS mit TLS 1.3, AUTH PLAIN, beide mit 250 angenommen.

Der erste echte HTTP-Aufruf folgt mit dem ersten Release, das `api/contact.php` enthält (Umschreibung `/api/contact` → `/api/contact.php` in der Release-`.htaccess`).

**Stand der Host-Konfiguration (08.12.2026, abends):** `contact.php`: Testmodus, `CONTACT_TO` = Marc, Turnstile-Testschlüssel. `contact.preview.php`: Testmodus, `CONTACT_TO` = Marc, **echtes** Turnstile-Secret aus gopass. Der Testschlüssel meldet `hostname: example.com` und scheitert deshalb an der Hostname-Bindung (403 `contactAPI.spam`); das Widget „FlyingStars Kontaktformular“ (Modus managed, `appearance: interaction-only`) erlaubt `flyingstars.art` samt Subdomains, also auch `preview.`. Automatisierte Browser bekommen die Checkbox zu sehen; ein echter Versand auf der Preview lässt sich deshalb nur von Hand prüfen.

**Zum Launch nur in `contact.php` ändern** (Werte aus gopass, nie auf der Kommandozeile ausgeben):

| Schlüssel | heute | Launch |
| --- | --- | --- |
| `CONTACT_TEST_MODE` | `'true'` | `'false'` |
| `CONTACT_TO` | Marc | Anfrage-Postfach von FlyingStars |
| `TURNSTILE_SECRET` | Testschlüssel `1x0000000000000000000000000000000AA` | `kunden/flyingstars/turnstile/TURNSTILE_SECRET` |
| `CONTACT_TEST_COPY` | ggf. gesetzt | leeren (wirkt nur im Testmodus) |
| `CONTACT_BCC` | prüfen | gewünschte Blindkopie(n), kommagetrennt, oder leer |

`SMTP_*`, `CONTACT_FROM`, `SITE_NAME` und `CONTACT_SIGNING_KEY` bleiben. Danach eine echte Anfrage auf `flyingstars.art` und eine auf der Preview schicken: Produktion ohne `[Test FlyingStars-Formular]` im Betreff an FlyingStars, Preview mit Kennzeichen an Marc.
