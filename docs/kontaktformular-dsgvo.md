# Kontaktformular: Datenschutzprüfung und Entscheidungen

Ursprüngliche Prüfung: 2. November 2026. Versanddokumentation auf SMTP aktualisiert. Geprüft ab Commit `7bd1fbf`, Branch `feat/designsprache-poc`. Arbeitsbranch `codex/kontaktformular-dsgvo`. Dies ist eine technische und datenschutzrechtliche Orientierung, keine Rechtsberatung und keine Freigabe für den Livebetrieb. FlyingStars bleibt verantwortlich; die Datenschutzberatung muss Rechtsgrundlagen, Verträge, Drittlandtransfers und Fristen bestätigen.

## Versand und offene Angaben

Die Cloudflare Pages Function verarbeitet Verbindungsdaten und abgeschickte Inhalte. Bei eingerichtetem Versand sendet sie Kontaktanfragen und Herkunftsantworten über das E-Mail-Postfach von FlyingStars (SMTP). Der Anbieter des Produktionspostfachs, seine Datenstandorte, Verträge und Löschfristen sind vor der Freigabe zu bestätigen. Der Datenschutztext ist ein Entwurf.

## Tatsächlicher Datenfluss

```text
Browser
  GET /kontakt/ oder /?paket=…&show=…#anfrage
  → Cloudflare Pages: IP, URL einschließlich Query, technische HTTP-Metadaten
  ← statische Seite, lokale Fonts/Bilder, Formularskript

Browser, beim Öffnen von Schritt 2 (nur mit Site-Key und JavaScript)
  → Cloudflare Turnstile: IP, Browsermerkmale und Prüfsignale
  ← Token für die Anfrage

Browser, erst nach Absenden
  POST /api/contact: Felder + Honeypot + bei JS Bearbeitungsdauer in ms + ggf. Token
  → Cloudflare Pages Function: Größen-/Feldprüfung, Honeypot, Zeitfalle
      ├─ optional TURNSTILE_SECRET: Tokenprüfung bei Cloudflare Siteverify
      │    nur Secret + Token; kein zusätzliches remoteip aus dem Formularcode
      ├─ kein Mail-Setup: keine Mail / keine eigene dauerhafte Formularablage
      └─ Mail-Setup aktiv: Versand über das E-Mail-Postfach von FlyingStars (SMTP)
           → Textmail mit Reply-To der anfragenden Person, ggf. mit Logoanhängen
           → festes CONTACT_TO-Postfach: Anfrage, Metadaten, Mail-Backups
           → zuständige FlyingStars-Mitarbeitende beantworten/bearbeiten
```

Honeypot-Treffer werden ohne Versand wie Erfolg beantwortet. Ungültige und zu große Anfragen werden nicht per SMTP versendet. Die Zeitfalle prüft die Bearbeitungsdauer von mindestens zwei Sekunden nur, wenn der Browser das Feld mitsendet. Sie speichert keinen absoluten Zeitpunkt und vermeidet Uhrabweichungen zwischen Browser und Server. Sie ist kein belastbarer Botnachweis.

`PUBLIC_FORM_ENDPOINT` kann das Formular an einen anderen Dienst richten. Der geprüfte Fallback ist `/api/contact`. Vor jedem abweichenden Build muss die tatsächlich gerenderte `action` geprüft werden; fremde Endpoints ändern Datenfluss, Vertragspartner, Fehlermeldungen und Spam-Schutz. SMTP-Zugangsdaten gehören ausschließlich in die Serverlaufzeit.

## Daten und Zwecke

Alle Felder sind zusammen mit der Kontaktadresse personenbezogene Daten, auch wenn ein Paketname für sich genommen keine Person bezeichnet.

| Feld / Datum | Erforderlichkeit und Zweck | Weitergabe / Grenze im Code |
| --- | --- | --- |
| `name` | Pflicht für persönliche Ansprache/Zuordnung; vollen amtlichen Namen nicht verlangen | Reply-To und Mailtext, 120 Zeichen; Name nicht mehr im Betreff |
| `email` | Pflicht für Antwort | Reply-To und Mailtext, 200 Zeichen, Format-/Steuerzeichenprüfung |
| `anlass` | Im Showformular Pflicht für erste Einordnung | Feste Auswahl; API erlaubt alternativ eine Nachricht für allgemeine Kontaktanfragen |
| `ort` | Im Showformular Pflicht, Machbarkeit und Anfahrt | Ort/PLZ reicht, keine Privatadresse verlangen; höchstens 200 Zeichen |
| `datum`, `datum-offen` | Im JS-Formular Datum oder offener Termin; ohne JS Datum freiwillig | Datum geprüft; bei „offen“ wird kein Datum mitgemailt |
| `paket`, `drohnen` | Freiwillige Vorbelegung/Angebotsumfang | Paket-Allowlist; 100–1000 Drohnen, keine Tracking-ID |
| `extras` | Freiwillige Mehrfachauswahl vom Preisbereich | Höchstens 10 Werte mit je 30 Zeichen; Syntaxprüfung, dedupliziert |
| `telefon` | Freiwillig für Rückruf | Mailtext, höchstens 200 Zeichen |
| `firma` | Freiwillig zur geschäftlichen Zuordnung | Mailtext, höchstens 200 Zeichen |
| `quelle` | Freiwillige Herkunftsangabe zur Bewertung der Kontaktwege | Mailtext, höchstens 200 Zeichen; eigener Zweck, keine automatische Werbeeinwilligung |
| `message` | Freiwillige Idee/Zusatzinformationen; kann Show-Zusammenfassung und eigenen Text enthalten | Mailtext, höchstens 5000 Zeichen; keine besonderen Daten nach Art. 9 verlangen |
| Logo-Original und Punktebild | Optionale Anhänge für die Planung der Show | Jeweils höchstens 2 MiB, Versand mit der Anfrage |
| `website` | Versteckter Honeypot, soll leer bleiben | Nur lokale Prüfung in der Function, kein Mailfeld |
| `form-duration` | Bei JS kurze Missbrauchsprüfung | Nur Dauer in ms, kein Cookie/Storage, kein Mailfeld; ohne JS nicht nötig |
| `cf-turnstile-response` | Nur bei eingerichtetem Turnstile | Token zur Siteverify-API, nicht in die Mail; maximal 2048 Zeichen |
| IP, User-Agent, URL, Zeitpunkt und HTTP-Metadaten | Hosting, Zustellung, Sicherheit; technische Erhebung schon vor Submit | Cloudflare sieht sie; der Anwendungscode speichert/loggt sie nicht und reicht Besucher-IP/UA nicht an den SMTP-Server weiter |
| E-Mail-Metadaten und Bearbeitungsdaten | Transport, Antwort und Nachverfolgung der Anfrage | SMTP- und Empfängerpostfachanbieter und intern; keine Besucherstammdatenliste wird angelegt |

Ein Request ohne Anhänge ist auf 64 KiB begrenzt. Das Anfrageformular kann das Logo-Original und ein Punkte-PNG mit jeweils höchstens 2 MiB übermitteln. Die Function prüft Format und Größe. Namen von hochgeladenen Dateien werden durch feste Anhangsnamen ersetzt. Unbekannte Textfelder werden nicht per Mail weitergereicht.

## Rechtsgrundlagen und Checkbox

Für eine konkrete Show-/Angebotsanfrage einer Person, die selbst Vertragspartner werden soll, kommt Art. 6 Abs. 1 Buchst. b DSGVO infrage: erforderliche vorvertragliche Schritte auf ihren Wunsch. Ein späterer Vertragsschluss ist dafür nicht Voraussetzung. Eine bloß nützliche Information ist noch nicht objektiv erforderlich. Bei geschäftlichen Kontaktpersonen, die für ihre Organisation handeln, und allgemeinen Anliegen ist Buchstabe b nicht automatisch tragfähig. Hier Art. 6 Abs. 1 Buchst. f einschließlich konkretem Interesse, Erforderlichkeit und Abwägung dokumentieren. Spam-Abwehr und sicheres Hosting getrennt unter f prüfen. [DSGVO Art. 5–6](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:02016R0679-20160504), [EDPB 2/2019, insbesondere Rn. 45–47](https://www.edpb.europa.eu/system/files/documents/files/file1/edpb_guidelines-art_6-1-b-adopted_after_public_consultation_en.pdf)

Für die freiwillige `quelle`-Angabe muss FlyingStars den zusätzlichen Zweck rechtfertigen oder sie entfernen. Die jetzige freiwillige Selbstauskunft ist kein Cookie-Tracking, aber auch keine notwendige Angebotsangabe. Telefon und Firma bleiben freiwillig. Prüfen, ob überhaupt ein Name erforderlich sein muss oder eine Ansprache/Pseudonym genügt. Das bestehende UI verlangt keinen vollständigen Namen.

**Keine Pflichtcheckbox „Ich stimme der Datenschutzerklärung zu“.** Für die unter b/f begründete Bearbeitung ist keine zusätzliche Einwilligung nötig. Datenschutzinformationen sind eine Information, kein zustimmungspflichtiger Vertrag. Das ist eine Ableitung aus den Anforderungen an passende Rechtsgrundlagen und freiwillige Einwilligung, keine pauschale Behördenfreigabe jedes Formulars. Der kurze Hinweis unter dem Button und die verlinkte Erklärung erfüllen die Transparenzfunktion nur gemeinsam mit vollständigen, richtigen Informationen. Ein zusätzlicher Newsletter wäre ein eigener Zweck mit gesonderter, freiwilliger Prüfung und Einwilligung. [DSK Kurzpapier 20](https://www.datenschutzkonferenz-online.de/media/kp/dsk_kpnr_20.pdf), [EDPB 05/2020, Rn. 26–31](https://www.edpb.europa.eu/system/files/documents/files/file1/edpb_guidelines_202005_consent_en.pdf)

## Anbieter, Länder und Verträge

### Cloudflare als Hosting und Function

Cloudflare, Inc. ist ein US-Unternehmen. Pages Functions baut auf Workers auf und läuft standardmäßig im globalen Netzwerk. Ein deutscher Websitebesucher oder eine `pages.dev`-Domain garantiert keinen EU-Verarbeitungsort. Regional Services/Data Localization ist gesondert einzurichten; die Pages-Dokumentation beschränkt die Wirkung auf entsprechend konfigurierte Custom Domains. Das ist kein belegter Bestandteil dieses Prototyps. [Functions](https://developers.cloudflare.com/pages/functions/), [Pages Data Localization](https://developers.cloudflare.com/data-localization/how-to/pages/)

Vor Betrieb das anwendbare Cloudflare-DPA nach Art. 28 dokumentieren, einschließlich Unterauftragsverarbeitern, Sicherheitsmaßnahmen und Weiterübermittlungen. Das veröffentlichte DPA enthält SCC und DPF-Regelungen. Das amtliche Register führt Cloudflare am Recherchetag als aktiv zertifiziert; für erfasste Transfers kann Art. 45 einschlägig sein. DPF ist keine EU-Lokalisierung und ersetzt weder Rechtsgrundlage noch AVV oder Transparenz. Bei SCC die erforderliche Transferprüfung und ergänzende Maßnahmen anhand des tatsächlichen Datenflusses bewerten. Zertifizierung und Rechtslage vor Livegang erneut prüfen. [Cloudflare DPA](https://www.cloudflare.com/cloudflare-customer-dpa/), [DPF-Register Cloudflare](https://www.dataprivacyframework.gov/participant/5666), [EU-Kommission zu US-Transfers](https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/eu-us-data-transfers_en), [DSGVO Kapitel V](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:02016R0679-20160504)

### Versand über das E-Mail-Postfach von FlyingStars (SMTP)

Die Function überträgt Name, E-Mail-Adresse, Anlass und weitere ausgefüllte Formulardaten sowie optionale Logoanhänge über TLS an das Postfach. Die E-Mail-Adresse der anfragenden Person ist die Antwortadresse. Die freiwillige Herkunftsantwort wird als eigene Textmail versendet. Vorschautests können eine Blindkopie an das Test-Absenderpostfach senden.

Vor der Produktionsfreigabe den SMTP- und Postfachanbieter, seine Unterauftragnehmer, Speicherorte und Löschfristen für Mailinhalte, Versandprotokolle und Backups dokumentieren. Im Fall eines Timeouts kann der SMTP-Server die Nachricht bereits angenommen haben. Die Function wiederholt den Versand nicht automatisch. Die SMTP-Annahme bestätigt den Transport bis zum Server. Der Eingang im Zielpostfach wird separat geprüft.

### Empfängerpostfach

`CONTACT_TO` ist fest im Server konfiguriert, nicht vom Besucher wählbar. Anbieter, Speicherland, AVV, Berechtigungen, Weiterleitungen, Mobilgeräte und Backups sind im Repo nicht nachgewiesen. Diese Stufe muss FlyingStars benennen und mitprüfen. Kein Verteiler an beliebige Mitarbeitende; nur zuständiges Team, MFA und gepflegte Zugriffsrechte. TLS schützt die Transportwege, ist keine Ende-zu-Ende-Verschlüsselung. Besonders sensible Unterlagen deshalb nicht über dieses Formular anfordern. [DSGVO Art. 28 und 32](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:02016R0679-20160504)

## Löschung und Protokollierung

Keine eigene Datenbank bedeutet keine automatische Löschung der gesamten Kette. Der Anwendungscode schreibt keine Inhalte, IPs, Tokens oder Providerfehler in Logs. Die Antwort enthält `Cache-Control: no-store`; das unterbindet keine plattformeigene Protokollierung. Anfragen und FormData existieren während der Verarbeitung im Arbeitsspeicher. Cloudflare-Einstellungen zu Observability, Requestlogs, Logpush, WAF, Sampling, Aufbewahrung und Vollzugriff müssen separat geprüft werden. Keine Roh-Requests für Debugging loggen; für Betriebszahlen genügen aggregierte Status-/Fehlerklassen ohne Inhalt und Identifikatoren.

Als zu beschließende Arbeitsregel: nicht weiterverfolgte Anfragen drei Monate nach Abschluss löschen, einschließlich lokaler Kopien und Papierkorb, sofern keine dokumentierte Erforderlichkeit entgegensteht. Bei Verträgen oder aufbewahrungspflichtiger Geschäftskorrespondenz nach Dokumentenart gesonderte gesetzliche Fristen bestimmen; keine pauschale Mehrjahresfrist für jede Kontaktanfrage. Backups mit festem Ablauf, eingeschränktem Zugriff und geregelter Wiederherstellung/Löschung erfassen. Die Dreimonatsregel ist ein Vorschlag, im Code nicht automatisiert umgesetzt. Für Art. 13 eine beschlossene konkrete Frist oder überprüfbare Kriterien veröffentlichen. [DSGVO Art. 5 Abs. 1 e, Art. 13 Abs. 2 a und Art. 17](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:02016R0679-20160504)

## Dateien, Spam-Schutz und Fehlermeldungen

Der Logo-Selektor auf der Preisseite verarbeitet Bilder im Browser. Erst beim Absenden der Anfrage werden ausgewählte Anhänge an die Pages Function übertragen. Die Function prüft beide Anhänge und versendet sie mit der Anfrage.

Honeypot und Zeitfalle sind ein datensparsamer Einstieg. Beide sind leicht umgehbar und kein Rate-Limit. **Empfohlen vor offenem Produktivbetrieb:** wirksames plattformseitiges Rate-Limit für POST auf diesen Pfad und ein kleines Versandbudget/Alarmierung. Keine IP-Sperrliste als improvisierte Prozessvariable in global verteilten Functions. Wenn IP-basierte Limits nötig werden, Zweck, kurze TTL, Zugriff und Rechtsgrundlage festlegen. Ein IP-Hash ist grundsätzlich keine sichere Anonymisierung; auch Cloudflare-WAF verarbeitet IPs. Keine neuen Trackingdienste allein zur Spam-Abwehr einführen.

### Cloudflare Turnstile

Mit öffentlichem Site-Key lädt das Anfrageformular Turnstile beim Öffnen von Schritt 2. Der Managed-Modus mit `interaction-only` zeigt das Widget nur bei erforderlicher Interaktion. Cloudflare dokumentiert das explizite Rendern für dynamische Formulare. Die Erkennung im Produktivbetrieb wurde mit diesem Ladezeitpunkt noch nicht gemessen. Ein Token gilt 300 Sekunden und ist nur einmal verwendbar. Die Function prüft den zurückgegebenen Hostnamen und sendet kein optionales `remoteip`. Das Widget verarbeitet selbst technische Browserdaten und die IP-Adresse. Cloudflare beschreibt im Turnstile Privacy Addendum auch eigene Verantwortlichkeit für Teile der Verbesserung der Bot-Erkennung. Pre-clearance bleibt deaktiviert. [Client-Rendering](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/), [Serverprüfung](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/), [Turnstile Privacy Addendum](https://www.cloudflare.com/turnstile-privacy-policy/)

Ohne JavaScript bleiben die Formularfelder sichtbar. Sobald das serverseitige Secret gesetzt ist, führt ein gültiger Formular-POST ohne Token zur lokalisierten Fehlerseite mit E-Mail-Adresse, Telefonnummer und Rückweg zum Formular. Bei einem Lade- oder Prüffehler im Browser bleiben die Eingaben stehen und der Formularstatus bietet einen erneuten Versuch und den E-Mail-Weg an. Logo-Anhänge gehen über dasselbe Anfrageformular. Für die freiwillige Herkunftsfrage auf der Danke-Seite prüft die Function keinen Turnstile-Token.

**Freigabe vor Aktivierung:** FlyingStars bzw. die Datenschutzberatung muss die neue Passage in DE, EN und NL freigeben, einschließlich Interessenabwägung, Rollenverteilung, Endgerätezugriff und einschlägiger Garantien für Drittlandtransfers. [Turnstile Privacy Addendum](https://www.cloudflare.com/turnstile-privacy-policy/)

Friendly Captcha bietet als EU-Alternative einen dedizierten EU-Endpunkt für Widget und Verifikation an. [Friendly Captcha](https://developer.friendlycaptcha.com/docs/v2/guides/eu-endpoint)

#### Einrichtung und Hosting

1. Im Cloudflare-Dashboard **Turnstile → Add widget** wählen. Name `FlyingStars Kontaktformular`, Modus **Managed**, Hostnamen `flyingstars.art`, `flyingstars-site.pages.dev` (deckt `manual-preview.flyingstars-site.pages.dev` mit ab) und `localhost`. Pre-clearance deaktiviert lassen. [Hostname-Verwaltung](https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/)
2. Den öffentlichen Site-Key in `src/turnstile.config.ts` eintragen. Das Secret in der privaten Laufzeitkonfiguration als `TURNSTILE_SECRET` setzen, sobald der zugehörige Client auf derselben Umgebung bereitsteht. Für lokale Tests die offiziellen Testschlüssel getrennt verwenden. Die Testantwort meldet `example.com` als Hostname. Der bestehende Abgleich lehnt sie für `localhost` erwartungsgemäß ab. [Testschlüssel](https://developers.cloudflare.com/turnstile/troubleshooting/testing/)
3. Turnstile funktioniert auf Hetzner mit derselben Browserintegration. Ein Webhosting-Tarif mit rein statischer Auslieferung braucht einen separaten Backend-Dienst für `POST /api/contact`. Bei einem Node-Betrieb kann ein HTTP-Adapter den bestehenden Handler mit der privaten Laufzeitkonfiguration und einer Web-Request aufrufen. Den Versand muss der Adapter separat anbinden, da der bisherige SMTP-Transport `cloudflare:sockets` nutzt. Der Server benötigt ausgehendes HTTPS zu `challenges.cloudflare.com` für Siteverify per `fetch`. Die öffentliche URL am Adapter muss dem tatsächlichen Host entsprechen, auch hinter einem Reverse Proxy. Für einen neuen öffentlichen Host den Hostnamen am Widget ergänzen. Falls der Hoster eine CSP setzt, `challenges.cloudflare.com` für Script und Frame freigeben. [Hostingunabhängigkeit](https://developers.cloudflare.com/turnstile/get-started/), [CSP](https://developers.cloudflare.com/turnstile/reference/content-security-policy/)


reCAPTCHA wäre ein weiterer Google-Datenfluss und setzt laut eigener Dokumentation `_GRECAPTCHA`. Auch die seit April 2026 beschriebene Auftragsverarbeiterrolle ist kein pauschaler Rechtmäßigkeitsnachweis. Für beide Produkte DSGVO und Endgerätezugriffe nach § 25 TDDDG getrennt bewerten; „Art. 6 f, deshalb kein Consent nötig“ reicht dafür nicht. Bei geringem Spamaufkommen bleiben die lokalen Mechanismen mit Rate-Limit die bevorzugte Lösung. [Google FAQ](https://docs.cloud.google.com/recaptcha/docs/faq), [DSK Orientierungshilfe digitale Dienste](https://www.datenschutzkonferenz-online.de/media/oh/OH_Digitale_Dienste.pdf), [§ 25 TDDDG](https://www.gesetze-im-internet.de/ttdsg/__25.html)

Fehlertexte benennen Eingabeprobleme, fehlende Einrichtung und Versandfehler. SMTP-Rohantworten und Zugangsdaten kommen nicht in die Formularantwort.

## Drittressourcen und Consent auf der Seite

Build-Ausgabe, Quellcode und Netzwerkprüfung unterscheiden zwischen geladenen Ressourcen, bloßen Links und Metadaten. Geprüfter Build ohne `PUBLIC_FORM_ENDPOINT`-Override:

- Inter und Space Grotesk werden aus `/fonts/` geladen. Bilder werden beim Build aus freigegebenen Quellen optimiert und als `/_astro/` oder lokale Medien ausgeliefert. Dieser Build-Abruf ist kein Drittrequest vom Besucherbrowser.
- Videos laufen im Produktionsbuild über `/api/media?asset=…`. Die Function ruft feste Quellen auf `flyingstars.art` und `flyingstars-relaunch.vercel.app` ab und reicht nur Range weiter, keine Besucher-IP, Cookies oder Referer. Die Upstream-Stufe ist dennoch Teil der Medieninfrastruktur. Einige Videos starten im Hero oder bei Sichtbarkeit automatisch. Im Dev-Modus werden Quellen direkt geladen; lokale Dev-Netzwerke sind daher kein Beleg für die Production-Datenflüsse.
- Keine externen Font-, Analytics-, Maps-, reCAPTCHA- oder Turnstile-Scripts, keine YouTube-/Calendly-/WhatsApp-Iframes im geprüften Build. Calendly, WhatsApp, Instagram, YouTube, TikTok und Facebook sind Links und erzeugen allein beim Rendern keinen automatischen Ressourcenabruf. Nach Klick entstehen eigenständige Datenflüsse; Dienste vor tatsächlicher Termin-/Messenger-Nutzung prüfen.
- `sessionStorage['flyingstars:motion']` merkt die ausdrückliche Bewegungswahl für die Sitzung. Kein Anfrageentwurf in persistentem Browser-Speicher. Notwendigkeit als gewünschte Komfort-/Barrierefreiheitsfunktion nach § 25 Abs. 2 TDDDG bewerten und beschreiben. Nicht pauschal „keine Speicherung im Browser“ versprechen.

Aus diesem Stand folgt kein Bedarf für ein pauschales Analyse-Cookiebanner. Das ist keine Freigabe für zusätzliche Dienste: Bei Cloudflare Web Analytics, Zaraz, Browser Insights, Challenge-Seiten oder künftigem Embed/Widget erneut tatsächliche Requests und Endgerätezugriffe prüfen. Diese Accountfunktionen wurden hier nicht kontrolliert.

## Was vor Livegang erforderlich ist

1. Verantwortliche FlyingStars GmbH, Kontaktdaten und gegebenenfalls Datenschutzbeauftragten bestätigen; finale Erklärung nach Art. 13 freigeben. Zwecke, b/f-Zuordnung und konkrete Interessen dokumentieren, Pflicht-/freiwillige Felder und Folgen fehlender Angaben erklären. Automatisierte Spam-Aussortierung transparent beschreiben; keine erhebliche Art.-22-Entscheidung im Prototyp erkennbar.
2. AVV/DPA-Kette Cloudflare, Postfachanbieter und einschlägige Unterauftragnehmer dokumentieren; Drittlandgarantien konkret benennen und zugänglich machen. DPF-Status/Transferprüfung erneut kontrollieren. „EU-only“ für diesen Stack nicht zusagen.
3. Beschlossene Löschfristen und reale Einstellungen für Hostinglogs, SMTP-Versandprotokolle, Postfach, Backups und spätere CRM-Kopien festlegen. Betroffenenrechte, Widerspruch nach Art. 21, Beschwerderecht und Aufsicht ergänzen. Technische und organisatorische Maßnahmen mit Zugriffsrechten/MFA/TLS prüfen. [Art. 13/28/32 DSGVO](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:02016R0679-20160504)
4. Build-Endpoint, Domain und aktive Accountdienste kontrollieren. Absende-/Fehler-/Danke-Zustände auf aktivierten Versand abstimmen. Mit freigegebenem Testpostfach SMTP-Annahme, Eingang und Antwort testen.

## Empfohlen

- Datensparsame lokale Spam-Prüfung beibehalten, wirksames Rate-Limit und Versandbudget ergänzen, bevor der Endpoint offen beworben wird.
- Zugriffe auf die benötigten Mitarbeiterpostfächer begrenzen. Aufbewahrung und Löschung von Versandprotokollen und Mailkopien beim Postfachanbieter prüfen.
- Freitext künftig ohne URL-Query übergeben. Bis dahin keine personenbezogenen Namen oder sensiblen Inhalte im Konfigurator anfordern. Hoster-Logs mit Querystrings gesondert minimieren.
- `quelle` entfernen, wenn niemand sie auswertet. Formularhinweis schlank halten und finalen Datenschutztext leicht erreichbar machen. Weitere Pflichtdaten erst bei konkreter Notwendigkeit erheben.
- Finale Quelle und Betriebsstandort für Medien konsolidieren. Keine Nachhaltigkeitsaussage allein aus „statisch“ oder „EU“ ableiten.

## Prüfprotokoll der ursprünglichen Datenschutzprüfung

Keine produktiven Requests, Kontozugriffe oder Zustelltests, keine Secrets gelesen, kein Push oder Deployment.

Abschließende lokale Prüfung:

- `npx astro check`: 0 Fehler, 0 Warnungen, 227 bestehende Hinweise.
- `npm run build`: erfolgreich, 23 Astro-Seiten, 31 HTML-Dateien einschließlich Weiterleitungen. Der erste Basisbuild scheiterte beim externen Abruf eines Referenzbilds; Wiederholung auf unverändertem `7bd1fbf` erfolgreich.
- `node --test 'scripts/*.test.mjs' 'src/scripts/effects/*.test.mjs'`: 71 bestanden.
- Zusätzlicher dauerhafter Endpoint-Guard `node --experimental-strip-types --test src/scripts/contact.test.mjs`: 6 bestanden. Prüft Größen-/Feldgrenzen, Dateien, Mehrfachfelder, Origin, Zeitfalle/No-JS, Honeypot, Mail-Payload, Providerfehler und Turnstile ohne IP-Weitergabe. Provideraufrufe sind ausschließlich lokal gemockt.
- Nur `tests/inquiry.spec.ts`, Desktop/Mobil: auf unverändertem Basiscommit und Arbeitsbranch jeweils 6 bestanden, dieselben 4 fehlgeschlagen. Ursachen: veraltetes Label „Was soll am Himmel passieren?“ und Erwartung „Blog“ anstelle von „Wie Drohnenshows entstehen.“. Die Tests wurden nicht geändert. Nach Korrektur des ersten Labels muss auch dessen inzwischen bewusst präzisierte Status-Erwartung aktualisiert werden.
- Arbeitsbranch-Specs verwenden eine temporäre Konfiguration mit unverändertem Testinhalt und separatem Preview-Port 4415, damit andere Worker nicht betroffen sind. Dev wurde auf 4414 gestartet. Zusätzlicher Build-Browsercheck auf 4416 mit Desktop 1440 px und Mobil 390 px: tatsächliche FormData vom Browser durch die importierte Function ohne Versandkonfiguration; Vorbelegung, Entfernung von `text`/`show`, Datenschutzlink, Eingabeerhalt und fehlender horizontaler Überlauf geprüft. Screenshots des Hinweises in beiden Größen angesehen. Ohne JS bleiben beide Formularschritte sichtbar, das Dauerfeld fehlt. Keine E-Mail und kein Aufruf eines externen Versanddienstes.
- Scan der 31 HTML-Dateien: keine externen Ressourcenattribute, keine Iframes; Form-Action `/api/contact`, daneben das rein lokale Konfiguratorformular ohne Action. JS/CSS-Scan: einzige HTTP-Zeichenfolge ist der SVG-Namensraum, keine externe Asset-URL. Beim zusätzlichen Browsercheck von Kontakt und Datenschutz in beiden Größen 0 externe Requests. Serverseitige Video-Upstreams wurden anhand der festen Registry geprüft; Cloudflare-Production-Accountfunktionen bleiben ungeprüft.
- `git diff --check`: ohne Fehler. Keine Abhängigkeiten oder fremden Seiten geändert.

Lokale Belege liegen unter `/private/tmp/fs-dsgvo/` und `/tmp/fs-dsgvo-*.log`, insbesondere `form-1440.png`, `form-390.png`, `ui-proof.mjs`, Basis-/Arbeitsbranch-Testlogs und Function-Testlog. Temporäre Belege sind kein dauerhaftes Archiv.


**03.12.2026 abends:** Turnstile lädt und prüft erst beim Absenden (`getToken`), nicht mehr beim Öffnen von Schritt 2. Grund: Die Prüfung blockierte in WebKit/Safari den Hauptthread bis zu 1,45 s, der Himmel über dem Formular ruckelte genau beim Schrittwechsel (gemessen ohne Turnstile: längster Frame 39 ms). Datenschutztext DE/EN/NL angepasst.
