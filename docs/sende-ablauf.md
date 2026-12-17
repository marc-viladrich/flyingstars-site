# Sende-Ablauf des Anfrageformulars (Marc, 17.12.2026)

Branch `ux/sende-ablauf`. Stand 17.12.2026: Variante b gewählt, eine Fortschrittsanzeige, nicht gemergt.

## Worum es geht

Zwischen dem Tipp auf „Anfrage senden“ und der Danke-Seite liegen drei Phasen: Spam-Prüfung (Cloudflare Turnstile),
Versand, Bestätigung. Die ersten beiden waren nur Text (eine Zeile unter den Knöpfen, dann eine andere Beschriftung im
Knopf). Jetzt zeigt der Knopf selbst den Vorgang, und die Prüfung läuft möglichst schon vorher.

## Stille Vorab-Prüfung

- Start: sobald in Schritt 2 das erste Feld ausgefüllt ist, also beim Verlassen des Felds (`change`) oder nach 700 ms
  Tipp-Pause (`input`). Nicht beim Öffnen von Schritt 2 (dort ruckelte die Prüfung den Himmel, 03.12.2026) und nicht mitten
  in einem Tastendruck.
- Ohne Rückmeldung: Der Platz des Widgets bleibt unsichtbar (`data-quiet`, `inert`), auch wenn Cloudflare eine sichtbare
  Prüfung verlangt. Die läuft dann in ihr Zeitlimit, und das Senden prüft wie bisher sichtbar neu.
  Wichtig: Der Platz darf nicht auf Höhe 0 zusammenfallen. Turnstile arbeitet erst, wenn das Widget echte Fläche hat;
  mit `height: 0` kam der Token erst nach dem Tipp auf Senden (gemessen). Darum unsichtbar und aus dem Fluss genommen
  (`position: absolute; opacity: 0`), nicht zusammengeklappt.
- Beim Senden: Liegt ein gültiger Token vor (`turnstile.ready`), entfällt die Prüfphase, es bleibt der Versand.
- Randfälle (`src/scripts/contact-turnstile.test.mjs`):
  - Mehrfaches Tippen startet genau eine Prüfung (ein Skript, ein Widget).
  - Token gelten 300 s und einmal. Mit weniger als 30 s Rest wird vor dem Senden neu geprüft (`reset`); nach jedem
    Versandversuch ist der Token verbraucht und alles beginnt neu.
  - Fehler oder Zeitlimit der Vorab-Prüfung: kein zweiter stiller Versuch, das Senden prüft wie bisher.
  - Zurück zu Schritt 1, bevor das Skript da ist: nichts wird gerendert, die nächste Eingabe in Schritt 2 stößt neu an.
    Ein schon vorhandenes Widget und sein Token bleiben über Zurück und Weiter bestehen.
  - Verlangt Cloudflare beim Senden eine sichtbare Bestätigung, bleibt der Fortschritt stehen und unter den Knöpfen steht
    „Bitte bestätigt kurz die Sicherheitsprüfung über dem Knopf.“

## Zustände

`send-progress.ts` setzt an der Formular-Box `data-send = check | wait | send | done`, die Beschriftung des Knopfs und die
Ansage für Bildschirmleser (`[data-send-live]`, höflich). Aussehen in `InquiryFormStyles.astro`:

- **Kontur (Variante b, Marcs Wahl am 17.12.2026):** Der Knopf wird dunkel, ein Lichtpunkt läuft seine Kontur entlang und
  zieht den Logoverlauf hinter sich her. Die Varianten a (Füllung) und c (Flugroute) und das Labor `/labor/sende/` sind
  entfernt.
- Der Fortschritt ist ehrlich unbestimmt: schnell anlaufend, dann immer langsamer, die Antwort schließt ihn. Prüfung bis
  etwa ein Drittel, Versand bis kurz vor das Ziel.
- Kein Layoutsprung: Die Beschriftungen der Phasen halten über unsichtbare Platzhalter die Breite, beim Senden wird die
  Breite des Knopfs zusätzlich festgehalten (WebKit verteilte die Knopfzeile am Handy sonst kurz neu, 7 px).
- Reduzierte Bewegung und Pause: keine laufenden Animationen, der Fortschritt springt je Phase auf seinen Stand, die
  Beschriftung wechselt ohne Bewegung.

## Nach der Antwort: direkt zur Danke-Seite

Marc, 17.12.2026: „Mich nervt es, dass wir da zwei Progress Bars haben.“ Es gibt nur noch die Anzeige am Knopf.

- Der Knopf steht 420 ms auf „Gesendet“ (Verlauf geschlossen; ohne Bewegung entfällt die Pause), dann `location.assign`
  zur Danke-Seite. Keine Zwischenbestätigung, keine zweite Leiste, keine künstliche Wartezeit (vorher 2,4 s).
- Bis zum Seitenwechsel bleibt das Formular, wie es war, der Knopf gesperrt. Gemeinsamer Zustand und Logo werden beim
  Verlassen (`pagehide`) vergessen; wer aus dem Verlauf zurückkommt (bfcache), bekommt ein leeres Formular.
- Conversion-Meldung (`lead-handoff.ts`): `flyingstars:lead-confirmed` feuert wie bisher genau einmal, direkt mit der
  Antwort und nur mit `requestId`. Neu im `detail` ist `waitUntil(promise)`: consent.ts meldet damit an, dass der
  Seitenwechsel warten soll, bis GTM die Meldung verarbeitet hat (`eventCallback` im dataLayer-Push) bzw. gtag.js je
  Ereignis (`event_callback`). Navigiert wird, wenn „Gesendet“ fertig ist und die Meldung verarbeitet, höchstens 1 s nach
  der Antwort (`LEAD_WAIT_MAX`). Ohne Einwilligung meldet niemand etwas an: sofort weiter. Ereignis, Parameter,
  `generate_lead`, Transaktions-ID und Consent-Bedingungen sind unverändert.
- Himmel-Gruß „DANKE <VORNAME>“ entfällt: Die Danke-Seite hat keine Schwarm-Bühne (`buehnen.ts`), eine neue wurde nicht
  gebaut. Ursache des Fehlers, dass der Gruß klein oben links stand: Die Bestätigung blendete alles außer der Meldung aus,
  auch das Himmelsfenster `.hm-own-form`; dessen Box maß 0 × 0 an der oberen linken Ecke des Fensters, und der Schwarm
  setzte das Wort dort hinein.

## Labor (nur Dev-Server)

Schalter in der Adresse des echten Formulars (`contact.ts`, im Build entfernt): `?ts=ok|klick|fehler` (Cloudflares
Testschlüssel), `?mock=<ms>[,fehler]` (Attrappe statt Versand, ohne `requestId`, also ohne Conversion-Meldung),
`?vorab=aus|sofort|<ms>`.
