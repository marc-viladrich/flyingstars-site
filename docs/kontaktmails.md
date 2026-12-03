# Kontaktmails

Das Kontaktformular verschickt zwei HTML-Mails im Stil der Seite (Freigabe Marc, 03.12.2026). Vorlagen: `src/server/contact-mails.mjs`, Versand: `functions/api/contact.ts` → `src/server/contact-mail.ts` → `mime.mjs`/`smtp.mjs`.

1. **Benachrichtigung ans Team** (deutsch, an `CONTACT_TO`, Reply-To = anfragende Person): Name, Anlass, Datum, Knöpfe „antworten“/„anrufen“, Eckdaten, Nachricht, Anhänge, Sprache der Anfrage, Formularseite, Anfrage-Nr. (verbindet die spätere Herkunftsantwort).
2. **Eingangsbestätigung** (DE/EN/NL in der Sprache der Anfrage, an die eingetippte Adresse, `Auto-Submitted: auto-replied`): Chopper als GIF, Text der Danke-Seite, Auswahlwerte, Videocall-Link aus `src/content/contact.json`, Referenzen. Scheitert sie, gilt die Anfrage trotzdem als gesendet.

Die Bestätigung gibt keinen Freitext zurück (Nachricht, Ort, Firma, Budget nur als Betrag, Name nur als plausibler Vorname). Sonst ließe sich über FlyingStars' Absender beliebiger Text an fremde Adressen schicken. Zusätzlicher Schutz: Turnstile.

## Darstellung

- Bilder als eingebettete Teile (`cid:`), aus `public/media/mail/` per `env.ASSETS` geladen. Fehlt eines, gehen beide Mails als reiner Text. Auf anderem Hosting (Hetzner) `mailImages()` durch Dateizugriff ersetzen.
- Space Grotesk 500 eingebettet (`src/server/mail-font.mjs`, erzeugt von `scripts/mail-font.py`): Apple Mail, iOS, Outlook für Mac, Thunderbird, Samsung Mail. Gmail und Outlook für Windows laden grundsätzlich keine Webfonts, auch eingebettete nicht; dort Systemschrift.
- Deshalb ist die Schlagzeile der Bestätigung ein Bild je Sprache (`scripts/mail-headlines.mjs` → `public/media/mail/headline-*.png` + `src/server/mail-headlines.json`). Ändert jemand `mail.confirm.headline`, steht bis zum nächsten Skriptlauf automatisch die Textfassung da; ein Unit-Test meldet die Abweichung.
- Die Teammail-Überschrift ist der Name der Person und bleibt Text (Gmail: Systemschrift).
- Chopper-GIF: echte 5-s-Schleife der Danke-Seite (`chopper-moods.js`, happy) mit Salto, Propeller, Wedeln; zusätzlich sanftes Schweben; Salto mit 20 fps, Rest 10 fps; 358 KB. Erstes Bild ruhig (altes Outlook zeigt nur das erste Bild). Aufnahme und Schnitt: Hub-Ordner `freelance/clients/flyingstars/36-kontaktmails-2026-12-03`.

## Zustellbarkeit

SPF von flyingstars.art erlaubt Google und IONOS. DKIM fehlt bei den IONOS-Mails (Stand 03.12.2026). DKIM-Einträge liegen je Selektor unter `<selektor>._domainkey`, mehrere Anbieter (Google Workspace, IONOS) bestehen nebeneinander; nur SPF und DMARC sind je Domain ein einzelner Eintrag. DMARC schickt Berichte an Brevo (`rua=mailto:rua@dmarc.brevo.com`), das FlyingStars nicht nutzt.
