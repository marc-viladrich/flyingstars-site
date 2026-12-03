# Anfrageformular Runde 8 (Marc, 03.12.2026)

Vorgänger: Runden 5–7 (Commits e2ac37c1, 96cd984c, 1d9c267f). Branch `feat/formular-r8`.

## Schweiz und International getrennt (Option B)

- `schweiz` = Schweiz, Aufpreis 1.900 € (`show-extras.json → schweiz.price`). Steht so in Konfigurator (Chip „Schweiz
  +1.900 €“), Formular-Pill, Raster der Preisseite („Aufpreis 1.900 € (netto)“) und Paketdetails und wird im Richtpreis
  (`showBudget`) mitgerechnet. Preiszeile im Formular: „Inklusive 1.900 € Aufpreis für die Schweiz.“
- `international` (neu) = Flug in Nicht-EU-Ländern, nach Anfrage. Es gibt keinen festen Betrag, darum steht es im Formular in
  der Zeile „Nach Aufwand dazu: …“.
- Migration: Die ID `schweiz` hat ihre Bedeutung behalten (Paketdetails, Preislogik und Mails meinten immer die Schweiz). Nur
  der Konfigurator-Chip hieß bis Runde 7 „International“. Alte Links mit `extras=schweiz` wählen darum die Schweiz.
- Raster der Preisseite: sieben Extras, breit vier Spalten (4 + 3), auf dem Tablet zwei Spalten. Dort läuft die letzte Zelle
  über beide Spalten.
- Offen für `functions/api/contact.ts` (nicht in dieser Runde): `EXTRA_LABEL` kennt `international` noch nicht. Die Mails
  schreiben bis dahin „International“ in allen Sprachen, NL richtig wäre „Internationaal“. Nachtrag:
  `international: 'packageDetails.international'`.

## Rohaufnahmen im Formular

Die Formular-Pill `film` heißt „Rohaufnahmen“ (EN „Raw footage“, NL „Ruwe beelden“) wie in den Mails. Der Konfigurator-Chip
bleibt „Foto & Video“; die beiden Bezeichnungen laufen damit bewusst auseinander. Der Knopf für die Extras lautet „Extras wie
Express oder Indoor-Show“.

## Korrekturhinweis

„Eine 3D+ Show beginnt bei 300 Drohnen.“ Der Nachsatz entfällt. Der Satz gilt für jede Art, beim Eintippen und beim Wechsel der
Art (vorher dort „3D+ ab 300 Drohnen“).

## Hinweis auf den Konfigurator

- `src/scripts/unsure-hint.ts` (DOM) und `unsure-count.mjs` (Zählregel, getestet). Ab 12 echten Änderungen an Art, Drohnenzahl,
  Budget oder Extras erscheint oben im Formular einmal je Sitzung der Hinweis „Noch unsicher? Im Konfigurator könnt ihr eure Show
  zusammenstellen und seht sie gleich am Himmel.“ mit Link auf `/drohnenshow-preise/#konfigurator` und Schließen-Knopf.
- Zählregel: Gezählt wird nur, wenn sich ein Wert wirklich ändert. Jeder Klick auf eine Art oder ein Extra zählt. Eingaben an
  Drohnenzahl oder Budget innerhalb von 1,2 s zählen als eine (gehaltene Pfeiltaste, Tippen). Vorbelegung zählt nicht.
- Nicht gezeigt, wenn die Anfrage aus dem Konfigurator kommt (Adresse mit `show`, angehängtes Logo); das gilt für die ganze
  Sitzung (`sessionStorage flyingstars:formular-unsicher = skip`). Nach „Weiter“ entfällt ein noch wartender Hinweis.
- Er erscheint erst, wenn der Kopf des Formulars ganz im Bild ist. So verschiebt er nichts außer Sicht, und niemand bekommt ihn
  ungesehen „verbraucht“.
- Barrierefreiheit: Der Fokus bleibt, wo er ist. Die Ansage läuft über eine stets vorhandene, höfliche Live-Region. Schließen geht
  per Knopf (Enter) oder Escape, danach kommt der Fokus ins zuletzt benutzte Feld zurück. Bei reduzierter Bewegung erscheint der
  Hinweis ohne Animation.

## Prüfung

Unit: `src/scripts/contact-show.test.mjs`, `src/scripts/unsure-count.test.mjs`, `scripts/himmel-folge-drohnen.test.mjs`.
Browser (Chromium und WebKit, 390/820/1440, Laptop 1366 × 768) mit einem Prüfskript außerhalb des Repos, Turnstile und Versand
per Route-Mock.


## Nachtrag (Marc, 03.12.2026 abends): eine Bezeichnung für `film`

Überall „Foto- & Videomaterial“ (EN „Photo & video footage“, NL „Foto- en videomateriaal“): Formular, Konfigurator, Preisseite, Paketdetails, Hochzeitsseite, Mails. Beschreibung: „Ungeschnittene Aufnahmen …“. Nicht „Aftermovie“ (FlyingStars liefert ungeschnittenes Material) und nicht „Rohaufnahmen“ (Marc: „gar nicht sexy“). Die Abschnitte oben zu „Rohaufnahmen“ sind damit überholt.
