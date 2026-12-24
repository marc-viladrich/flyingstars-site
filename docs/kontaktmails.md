# Kontaktmails

Das Kontaktformular verschickt HTML-Mails im Stil der Seite (Freigabe Marc, 03.12.2026; Runde 2 am selben Tag). Vorlagen: `src/server/contact-mails.mjs`, Versand: `functions/api/contact.ts` → `src/server/contact-mail.ts` → `mime.mjs`/`smtp.mjs`.

1. **Benachrichtigung ans Team** (deutsch, an `CONTACT_TO`, Reply-To = anfragende Person): oben Eingang in Worten („Donnerstag, 3. Dezember um 14:32 Uhr“), Name, Anlass/Datum/Ort, Knöpfe „Anfrage beantworten“ (neue Mail mit Betreff, Anrede und der Anfrage als Zitat) und „Anrufen“, Eckdaten, Nachricht, Anhänge, Sprache, Formularseite, Anfrage-Nr. (verbindet die spätere Herkunftsantwort).
2. **Eingangsbestätigung** (DE/EN/NL in der Sprache der Anfrage, an die eingetippte Adresse, `Auto-Submitted: auto-replied`): Chopper als GIF, Text der Danke-Seite, **alles, was geschickt wurde** (Name, E-Mail, Telefon, Firma, Anlass, Datum, Ort, Show, Budget, Extras, Dateinamen, Nachricht), Videocall-Link aus `src/content/contact.json`, Referenzen. Scheitert sie, gilt die Anfrage trotzdem als gesendet.
3. **Herkunftsantwort** der Danke-Seite ans Team (HTML wie die Teammail): Antwort mit den Bezeichnungen aus `danke.yaml` (`SOURCE_LABEL`, Test wacht), Freitext bei „Andere“, Anfrage-Nr.

**Freitext in der Bestätigung (Marc, 03.12.2026):** Sie gibt alles zurück, damit klar ist, dass alles angekommen ist. Da sie an eine eingetippte Adresse geht, lässt sich darüber Text mit FlyingStars als Absender an Dritte schicken. Deshalb vor dem Livegang Turnstile einschalten (`src/turnstile.config.ts` + `TURNSTILE_SECRET`) und ein Rate-Limit für `/api/contact` setzen (Cloudflare WAF, eine Regel im Free-Tarif). Hochgeladene Dateien gehen nicht zurück, nur ihre Namen.

## Darstellung

- Bilder als eingebettete Teile (`cid:`), aus `public/media/mail/` per `env.ASSETS` geladen. Fehlt eines, gehen die Mails als reiner Text. Auf anderem Hosting (Hetzner) `mailImages()` durch Dateizugriff ersetzen.
- Space Grotesk 500 eingebettet (`src/server/mail-font.mjs`, erzeugt von `scripts/mail-font.py`, 11 KB): Apple Mail, iOS, Outlook für Mac, Thunderbird, Samsung Mail. Gmail und Outlook für Windows laden grundsätzlich keine Webfonts, auch eingebettete nicht; dort Systemschrift. Alle Überschriften sind Text (Marc, Runde 2: kein Schlagzeilenbild), das Verlaufswort fällt dort auf Orange zurück.
- Logo als Bild (`scripts/mail-logo.mjs` → `public/media/mail/logo.png` + `src/server/mail-logo.json`): Punktzeichen, darunter der Original-Schriftzug FLYINGSTΛRS. `scripts/wordmark.py` zieht ihn aus dem Original-Logo (`tools/og-brand/logo.svg`) nach `src/data/wordmark.json`; derselbe Pfad steht im Website-Kopf und in der Fußzeile (`Logo.astro`, `.logo .wordmark svg`, Breite wie der frühere Text-Schriftzug). Seit 16.12.2026; vorher Inter 600 mit nachgebautem Λ.
- Chopper-GIF: echte 5-s-Schleife der Danke-Seite (`chopper-moods.js`, happy) mit Salto, Propeller, Wedeln, sanftes Schweben; Salto 20 fps, Rest 10 fps; 420 × 312 (Anzeigegröße), 32 Farben, gifsicle `-O3 --lossy=80`: 283 KB (vorher 480 px, 64 Farben, 358 KB). Weniger Farben (24) oder 10 fps im Salto sparen mehr, zeigen aber Schlieren bzw. ruckeln. Erstes Bild ruhig (altes Outlook zeigt nur das erste Bild). Skript `chopper-gif.py` im Hub-Ordner `freelance/clients/flyingstars/36-kontaktmails-2026-12-03`. Runde 8 (14.12.2026): mit dem neuen geriggten Dackel-Chopper neu erzeugt (420 × 312, 32 Farben, gifsicle `-O3 --lossy=80`: 275 KB).

## Zustellbarkeit (Stand 03.12.2026)

- SPF von flyingstars.art erlaubt Google und IONOS. DMARC `p=none`, Berichte an Brevo (`rua=mailto:rua@dmarc.brevo.com`); FlyingStars nutzt Brevo etwa einmal im Jahr für Kundeneinladungen, der Eintrag bleibt.
- DKIM-Einträge liegen je Selektor unter `<selektor>._domainkey` und bestehen nebeneinander: Brevo hat schon `brevo1`/`brevo2`. Es fehlen Google (`google._domainkey`, Schlüssel erzeugt die Google-Admin-Konsole, Eintrag kommt zu IONOS) und IONOS (Formularmails). Ohne eigenen Schlüssel signiert Google mit seiner eigenen Domain; DMARC besteht dann nur über SPF.

## Turnstile und Tests (03.12.2026)

- Widget „FlyingStars Kontaktformular“ im Cloudflare-Konto hey@ (Managed, ohne Pre-Clearance, `interaction-only`, `size: flexible`, `theme: dark`), Hostnamen flyingstars.art, flyingstars-site.pages.dev, localhost. Site-Key in `src/turnstile.config.ts`, Secret in gopass `kunden/flyingstars/turnstile/TURNSTILE_SECRET` und als `TURNSTILE_SECRET` in der Pages-Preview-Umgebung; Produktion bekommt es mit dem Livegang.
- Turnstile hält Playwright auf (Kästchen, auch nach Klick): `scripts/kontakt-e2e.mjs` läuft gegen die Preview nur noch bis zur Spam-Prüfung. Für Mailproben ruft ein Skript `contactPost()` direkt auf und verschickt die so erzeugten MIME-Nachrichten über das IONOS-Konto (Muster: Hub-Ordner 36). Für automatische Browsertests wären die Cloudflare-Testschlüssel nötig (eigene Preview-Umgebung).
- Bestätigung nennt die Logodatei mit dem hochgeladenen Namen; intern heißen die Anhänge `logo-original.*`/`logo-preview.png`.

## Herkunftsantwort im Verlauf, Blindkopie (03.12.2026)

- Statt verzögerter Team-Mail (Analyse: Hub-Ordner 36, `codex-zusammenfuehrung-admin-mail.md`, 18–28 h und Zwischenspeicherung) geht die Herkunftsantwort als Antwort in den Verlauf der Team-Mail: Die Team-Mail trägt `Message-ID: <anfrage-<ref>@flyingstars.art>`, die Antwort `In-Reply-To`/`References` darauf und den Betreff `Re: <Betreff der Team-Mail>`. Den Betreff rekonstruiert der Server aus Anlass und Datum, die das Anfrageformular in `sessionStorage` (`INQUIRY_THREAD_KEY`) ablegt und die Danke-Seite mitschickt. Ohne diese Werte (ohne JavaScript, neue Sitzung) bleibt es eine eigene Mail „Quelle zur Anfrage · …“. Die Anfrage-Nr. steht in beiden Mails; darüber verknüpft auch die Claude-Pipeline.
- `CONTACT_BCC` (auch in Produktion): Blindkopie jeder Mail an ein oder mehrere Postfächer (kommagetrennt), nur Umschlagempfänger. Für die ersten Wochen nach dem Livegang an Marc; zum Abschalten die Variable im Pages-Projekt löschen.

## Vollständige Ergänzungsmail, Vorschlagswerte, Eckdaten (03.12.2026 abends)

- Mit `CONTACT_SIGNING_KEY` (gopass `kunden/flyingstars/kontaktformular/CONTACT_SIGNING_KEY`, Preview gesetzt) gibt der Endpoint bei einer angenommenen Anfrage `followUp: {data, at, sig}` zurück: die Daten der Team-Mail als JSON und eine HMAC-SHA-256-Signatur über `ref.at.data`. Das Formular legt sie in `sessionStorage` (`INQUIRY_FOLLOWUP_KEY`), die Danke-Seite schickt sie mit der Herkunftsantwort zurück. Ist die Signatur gültig, höchstens 24 h alt und der Bezug gleich, geht die **vollständige Team-Mail** noch einmal raus, als „Re: …“ im selben Verlauf, mit Zeile „Herkunft“ und der Antwort in einem Kasten ganz oben (Mailprogramme blenden im Verlauf wiederholten Text unter „See More“ aus; was oben steht und neu ist, bleibt sichtbar); Dateien hängen nur an der ersten Mail. Sonst die kurze Herkunftsmail. Server speichert nichts; die Signatur verhindert veränderte Angaben und Versand an Turnstile vorbei. Datenschutztext DE/EN/NL nennt den Sitzungsspeicher.
- Preismodell 2027 (23.12.2026) · Die Zeile „Show“ nennt den Ab-Preis aus `inquiryEstimate`. Auf den Showpreis mit Design-Stufe und Saison fällt ggf. der Frühbucherrabatt an. Erst dann kommen die festen Extras hinzu, jede Auswahl einmal, Feedback je zusätzlicher Runde. Beispiel für den 14.08.2027, angefragt am 23.12.2026, mit Film und Luftfahrt bei Freie Hand „200 Drohnen · ab 17.330 € (Show ab 14.940 € + 2.390 € für Extras)“. Die Bestätigung ergänzt „netto zzgl. Anfahrt“. Im Paket enthaltene und variable Leistungen erhöhen die Summe nicht. Indoor bleibt individuell. PHP erhält die abrechenbaren Einzelpreise je Stufe über `node scripts/contact-php-data.mjs`. Ein leeres Drohnenfeld zählt als Platzhalter 200 (alte Formulare: Drohnenzahl des früheren Pakets aus `art`/`paket`), gekennzeichnet „(Richtwert)“ (EN „indicative“, NL „indicatief“). Das Budget steht nur, wenn es jemand eingetragen hat; die Art der Show gibt es nicht mehr.
- Team-Mail: Sprache und Formularseite (als Link) stehen in den Eckdaten, nicht mehr im Fuß. Extra `film` heißt „Foto & Video“ wie im Konfigurator.


**03.12.2026 abends:** Turnstile lädt und prüft erst beim Absenden (`getToken`), nicht mehr beim Öffnen von Schritt 2. Grund: Die Prüfung blockierte in WebKit/Safari den Hauptthread bis zu 1,45 s, der Himmel über dem Formular ruckelte genau beim Schrittwechsel (gemessen ohne Turnstile: längster Frame 39 ms). Datenschutztext DE/EN/NL angepasst.

**Runde 7 (15.12.2026):** Mit „Noch nicht festgelegt“ (`drohnen-offen=ja`) steht in der Zeile „Show“ „Drohnenzahl offen · ab …“
(Einstieg für die kleinste Zahl der Auswahl, ohne „Richtwert“), in der Bestätigung `mail.confirm.dronesOpen` (DE/EN/NL).
Indoor: „ab 15.000 € (individuelle Kalkulation)“ (`mail.confirm.individual`), unabhängig von Drohnenzahl, Paket und Saison.
In den signierten Folgedaten stehen `dronesOpen` (nach `dronesSuggested`) und `individual` (nach `from`); die Reihenfolge ist in
TypeScript und PHP gleich.

## Klicks aus der Bestätigung (21.12.2026)

Beide Links unter „Bis wir uns melden“ tragen feste Kampagnenparameter (`src/content/mail-links.mjs`, PHP liest dieselben Werte als `mailLinks` aus `contact-data.json`):

| Link | Ziel | Parameter |
| --- | --- | --- |
| „Termin für ein Videogespräch wählen“ | `/termin/` (EN `/en/termin/`, NL `/nl/termin/`) → Calendly | `utm_source=inquiry_confirmation&utm_medium=email&utm_content=video_call` |
| „Shows ansehen, die wir schon geflogen sind“ | `/referenzen/` in der Sprache der Anfrage | `utm_source=inquiry_confirmation&utm_medium=email&utm_content=references` |

- Werte englisch mit Unterstrich wie die Fathom-Ereignisse (`contact_video_call`, `nav_references`). Nach dem ersten Eingang nicht mehr ändern, sonst zerfallen die Zahlen in Fathom.
- Keine Anfrage-Nr., kein Name, keine Adresse in der URL: Alle bekommen dieselben Links, ein Klick lässt sich keiner Anfrage zuordnen. Kein Zählpixel, keine Öffnungsmessung.
- **Warum `/termin/`:** Auf Calendly sieht Fathom nichts. Die Zwischenseite (`src/components/BookingRedirect.astro`, ohne `Base.astro`, keine Schriften) lädt nur das Fathom-Skript, wartet, bis Fathom den Seitenaufruf abgeschickt hat (Fathom entfernt sein Zählbild nach dem Laden), und leitet dann mit `location.replace` weiter. Gemessen mit nachgestelltem Fathom in Chromium und WebKit: 170–310 ms bis Calendly. Fathom blockiert: sofort weiter; spätestens nach 1,5 s; ohne JavaScript per meta refresh nach 2 s, der Link auf der Seite funktioniert immer. Das Ziel ist die feste Buchungsadresse aus `src/content/contact.json` (mit denselben Parametern, Calendly zeigt sie in der Buchung); Parameter der Adresse ändern es nie, also kein offener Redirect. `noindex`, nicht in der Sitemap, einzige meta-refresh-Seiten im Build (`tests/projects.spec.ts`).
- Verworfen: direkter Calendly-Link mit Parametern (zählt nur Calendly, nicht Fathom), serverseitige Weiterleitung per PHP (Fathom zählt nur im Browser; ein Server-Aufruf von Fathoms Zähladresse ist nicht vorgesehen und käme mit Server-IP und -Land an).
- Fathom wertet `utm_*` aus `location.search` beim Seitenaufruf aus. Kein Skript der Seite entfernt sie vorher: Referenzfilter, Konfigurator und Formular schreiben die Adresse erst bei Bedienung um und lassen fremde Parameter stehen (geprüft 21.12.2026, Startseite mit Parametern in Chromium und WebKit: Fathom bekam alle drei).

**In Fathom finden:** Zeitraum wählen, Filter „UTM Source“ = `inquiry_confirmation` (gilt fürs ganze Dashboard). Im UTM-Bereich, Reiter „Content“, stehen dann `video_call` (Klicks auf den Termin-Link) und `references` (Klicks auf die Referenzen) mit Besucher*innen und Seitenaufrufen. Gegenprobe ohne Filter: Seiten `/termin/`, `/en/termin/`, `/nl/termin/` im Seitenbereich. Was diese Besucher*innen danach tun (z. B. `lead_sent`), zeigt das Events-Panel mit demselben Filter, solange es am selben Tag (UTC) passiert. Gebuchte Termine aus der Mail zeigt Calendly über die UTM-Werte der Buchung.

Im [Monatsbericht](monatsbericht.md) stehen die zwei Zahlen noch nicht. Vorschlag: eine Abfrage `entity=pageview`, `aggregates=visits`, `field_grouping=utm_content`, Filter `utm_source is inquiry_confirmation` (zusätzlich zum Hostnamen), als Zeile „Aus der Bestätigungsmail: Termin-Link n · Referenzen n“ unter den Kontaktwegen.
