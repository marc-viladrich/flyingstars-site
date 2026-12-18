<?php
// Vorlage für die Konfiguration des Kontaktformulars auf Hetzner (public/api/contact.php).
// Echte Datei: /usr/home/gbg9jya/flyingstars/config/contact.php (außerhalb des Webroots, Modus 600), anderer Pfad über die
// Umgebungsvariable FS_CONTACT_CONFIG. Werte und Bedeutung wie die Variablen der Cloudflare-Pages-Function
// (docs/hetzner-kontaktformular.md). Keine echten Werte in dieses Repo; Quelle ist gopass.
return [
    // Versandkonto. Heute FlyingStars' IONOS-Postfach (gopass kunden/flyingstars/ionos-smtp/wordpress-bestand/*):
    // smtp.ionos.de, 587, STARTTLS. Nach der IONOS-Kündigung auf Google Workspace umstellen (smtp.gmail.com, 587,
    // App-Passwort oder SMTP-Relay), nur diese Werte ändern.
    'SMTP_HOST' => 'smtp.example.com',
    'SMTP_PORT' => '587', // 587 = STARTTLS, 465 = TLS von Anfang an
    'SMTP_USER' => 'team@flyingstars.art',
    'SMTP_PASS' => '',
    // Absender (muss zum Versandkonto passen) und Empfänger der Team-Mails
    'CONTACT_FROM' => 'team@flyingstars.art',
    'CONTACT_TO' => 'team@flyingstars.art',
    // Optional: Blindkopie jeder Mail, mehrere Postfächer kommagetrennt (z. B. Marc und Moritz); leer = aus
    'CONTACT_BCC' => '',
    // Optional: Testmodus. 'true' schickt auch die Eingangsbestätigung an CONTACT_TO und setzt „[Test …]“ vor den Betreff
    'CONTACT_TEST_MODE' => 'false',
    'CONTACT_TEST_COPY' => '',
    'SITE_NAME' => 'FlyingStars',
    // Turnstile-Secret (gopass kunden/flyingstars/turnstile/TURNSTILE_SECRET); leer = keine Spamprüfung.
    // Hostname-Liste des Widgets im Cloudflare-Dashboard muss den Hetzner-Host enthalten.
    'TURNSTILE_SECRET' => '',
    // Signiert die Anfragedaten für die vollständige Ergänzungsmail der Danke-Seite
    // (gopass kunden/flyingstars/kontaktformular/CONTACT_SIGNING_KEY); leer = kurze Herkunftsmail
    'CONTACT_SIGNING_KEY' => '',
    // Nur zur Fehlersuche: SMTP-Mitschrift ohne Zugangsdaten und Nachrichteninhalt, aber mit Umschlagadressen, an diese
    // Datei anhängen (außerhalb des Webroots). Danach wieder leeren und die Datei löschen.
    'SMTP_TRANSCRIPT' => '',
    // Rate-Limit (5 Versände in 10 Minuten, 20 am Tag je Besucher): Ablage außerhalb des Webroots; leer = Standard
    // /usr/home/gbg9jya/flyingstars/contact-rate, 'off' = abgeschaltet
    'CONTACT_RATE_DIR' => '',
    // Anfragen-Zähler für den Monatsbericht (eine CSV-Zeile je versendeter Anfrage, ohne personenbezogene Daten):
    // Ablage außerhalb des Webroots; leer = Standard /usr/home/gbg9jya/flyingstars/leads, 'off' = abgeschaltet
    'CONTACT_LEADS_DIR' => '',
    // Nur hinter einem eigenen Proxy: dessen IPs (kommagetrennt); dann zählt der letzte X-Forwarded-For-Eintrag.
    // Auf Hetzner leer lassen, REMOTE_ADDR ist dort schon die Besucher-IP.
    'CONTACT_TRUSTED_PROXIES' => '',
];
