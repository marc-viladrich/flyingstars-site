<?php
// Vorlage für die Konfiguration des Monatsberichts (public/api/_lib/monthly-report.php, docs/monatsbericht.md).
// Echte Datei: /usr/home/gbg9jya/flyingstars/config/report.php (außerhalb des Webroots, Modus 600), anderer Pfad über
// die Umgebungsvariable FS_REPORT_CONFIG. SMTP-Zugang und Absender kommen aus contact.php (FS_CONTACT_CONFIG), damit der
// Bericht jedem Wechsel des Versandkontos folgt. Keine echten Werte in dieses Repo; Quelle ist gopass.
return [
    // Fathom-API-Schlüssel nur mit Leserecht für die Site (gopass, Eintrag hinter `hub-credentials fathom-flyingstars-read`)
    'FATHOM_API_TOKEN' => '',
    'FATHOM_SITE_ID' => 'ZYLTRKAR',
    // Nur Aufrufe dieser Domain zählen (Test-Builds, Editor und pages.dev landen sonst mit in denselben Zahlen).
    // Fathom liefert den Hostnamen mit Schema.
    'FATHOM_HOSTNAME' => 'https://flyingstars.art',
    // Empfänger des Berichts, kommagetrennt (jede*r bekommt eine eigene Mail)
    'REPORT_TO' => 'hey@marcviladrich.com,moritz@unwashed.co',
    // Kurze Klartextmail, wenn der Bericht scheitert (Fathom nicht erreichbar, SMTP)
    'REPORT_ERROR_TO' => 'hey@marcviladrich.com',
    // Launch der neuen Website: davor gibt es keinen Bericht und keinen Vergleich (Fathom zählte vorher die alte Seite)
    'REPORT_SINCE' => '2026-12-15',
    // Ablage des Anfragen-Zählers; leer = dieselbe wie im Kontaktformular (CONTACT_LEADS_DIR, Standard
    // /usr/home/gbg9jya/flyingstars/leads), 'off' = nur Fathom
    'REPORT_LEADS_DIR' => '',
    // Erster Tag mit Serverzählung (Tag des Deploys, JJJJ-MM-TT); leer = aus <Ablage>/.since (erste gezählte Anfrage)
    'REPORT_COUNTER_SINCE' => '',
];
