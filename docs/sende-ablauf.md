# Sende-Ablauf des Anfrageformulars (Marc, 17.12.2026)

Branch `ux/sende-ablauf`. Stand: Prototypen zur Auswahl, nichts davon ist gemergt.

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

## Zustände und Varianten

`send-progress.ts` setzt an der Formular-Box `data-send = check | wait | send | done`, die Beschriftung des Knopfs und die
Ansage für Bildschirmleser (`[data-send-live]`, höflich). Aussehen je `data-send-variant` in `InquiryFormStyles.astro`:

- **a Füllung:** Der weiße Knopf füllt sich von links mit dem Logoverlauf, ein Lichtstreif läuft darüber.
- **b Kontur:** Der Knopf wird dunkel, ein Lichtpunkt läuft seine Kontur entlang und zieht den Logoverlauf hinter sich her.
- **c Flugroute:** Der Knopf nennt nur die Phase; an der Stelle des Datenschutz-Satzes fliegt ein Lichtpunkt die Stationen
  Prüfung, Versand, Bestätigung ab.

Gemeinsam:

- Der Fortschritt ist ehrlich unbestimmt: schnell anlaufend, dann immer langsamer, die Antwort schließt ihn. Prüfung bis
  etwa ein Drittel, Versand bis kurz vor das Ziel.
- Kein Layoutsprung: Die Beschriftungen der Phasen halten über unsichtbare Platzhalter die Breite, beim Senden wird die
  Breite des Knopfs zusätzlich festgehalten (WebKit verteilte die Knopfzeile am Handy sonst kurz neu, 7 px).
- Nach der Antwort steht der fertige Zustand 420 ms („Gesendet“, Verlauf geschlossen), dann löst die Bestätigung das
  Formular ab. Die Zeit geht von den 2,4 s bis zur Danke-Seite ab, der Ablauf wird nicht länger.
- Reduzierte Bewegung und Pause: keine laufenden Animationen, der Fortschritt springt je Phase auf seinen Stand, die
  Beschriftung wechselt ohne Bewegung.
- Tracking unverändert: `flyingstars:lead-confirmed` (und damit `generate_lead`) feuert weiter nur nach bestätigtem
  Versand, zum selben Zeitpunkt wie vorher (direkt mit der Antwort).

Welche Variante ein Build zeigt, steht in `ContactForm.astro` (`sendVariant`). Nach Marcs Wahl entfallen die anderen
beiden samt ihrer Styles.

## Labor (nur Dev-Server)

- `/labor/sende/vergleich/`: alle drei nebeneinander, Zeiten und Ausgang einstellbar, ohne Versand und ohne Turnstile.
- Echtes Formular mit Schaltern in der Adresse (`contact.ts`, im Build entfernt):
  `?variante=a|b|c`, `?ts=ok|klick|fehler` (Cloudflares Testschlüssel), `?mock=<ms>[,fehler]` (Attrappe statt Versand,
  ohne `requestId`, also ohne Conversion-Meldung), `?vorab=aus|sofort|<ms>`.
