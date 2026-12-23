# Termin und Paket im Anfrageformular

Stand 14. Dezember 2026, 17 Uhr (FlyingStars über Moritz): 7.900 € für 100 Drohnen sind der Basispreis und zugleich der niedrigste Preis. Jede weitere Drohne kostet 79 €. Es gibt nur noch einen Rabatt, den Frühbuchungsrabatt, und der gilt erst ab 150 Drohnen. Statt Rabatten in der Nebensaison gibt es Aufpreise in der Hochsaison. Der Designaufpreis und der Saisonaufpreis gehören zum rabattfähigen Showpreis. Anfahrt und Extras sind separat.

## Termin

| Termin | Aufpreis |
| --- | ---: |
| November bis März | 0 € |
| April bis Oktober, Montag bis Donnerstag | 400 € |
| April bis Oktober, Freitag bis Sonntag | 800 € |
| Silvester | 800 € |

Die Aufpreise (`dates.weekday`, `dates.peak`) stammen aus Moritz' Fassung vom 14.12.2026 (Commit `9c019f3a`) und sind **vorläufig**: FlyingStars hat die Beträge noch nicht bestätigt.

Frühbuchungsrabatt: 10 % bei Buchung mindestens sechs Monate im Voraus, für Shows ab 150 Drohnen (`discounts.early.minDrones`), bei Indoor-Shows unabhängig von der Drohnenzahl (`discounts.early.indoorAlways`, Runde 6 unten). Er gilt auf Basis, Drohnen, Design und Saisonaufpreis. Die Frist richtet sich nach dem Buchungstag in Berlin. Fehlt im Zielmonat der entsprechende Tag, zählt dessen letzter Tag.

| 100 Drohnen, Freie Hand | Unter sechs Monaten | Ab sechs Monaten |
| --- | ---: | ---: |
| November bis März | 7.900 € | 7.900 € |
| April bis Oktober, Mo–Do | 8.300 € | 8.300 € |
| April bis Oktober, Fr–So und Silvester | 8.700 € | 8.700 € |

| 200 Drohnen, Freie Hand | Unter sechs Monaten | Ab sechs Monaten |
| --- | ---: | ---: |
| November bis März | 15.800 € | 14.220 € |
| April bis Oktober, Mo–Do | 16.200 € | 14.580 € |
| April bis Oktober, Fr–So und Silvester | 16.600 € | 14.940 € |

Ohne Datum gilt der volle Basispreis ohne Aufpreis (Ab-Preis, `fromPrice`). Außerhalb des Formulars nennen wir nur „ab 7.900 €“ und den Frühbuchungsrabatt mit seiner Bedingung (Platzhalter `{{price.discount.early}}` und `{{price.discount.earlyMinDrones}}`). Saisonaufpreise bewirbt die Site nicht; einzig die FAQ „Was kostet eine Drohnenshow?“ sagt in einem Satz, dass Termine von April bis Oktober etwas mehr kosten.

Der Kalender im Formular zeigt die Saison, keine Tagespreise (Marc, 14.12.2026): Nebensaison ohne Markierung, „Hochsaison“ (April–Oktober Mo–Do) nur als Kontur, „Hochsaison & Wochenende“ (Fr–So) und „Silvester“ in der mittleren Orangestufe gefüllt (Fläche 0,2, Ring 0,5; der Kalender ist einfarbig, Runde 4). Nicht wählbare Tage (heute: vergangene und zu kurzfristige; Buchungsdaten gibt es noch nicht) stehen ohne Kreis und blass. Eine Kontur bedeutet im Kalender nur „Hochsaison“: heute ist eine fette, unterstrichene Ziffer, der Tastaturfokus ein heller Ring mit Abstand, der nach dem Öffnen mit Maus oder Finger erst ab der ersten Taste erscheint. Der Kalender bleibt nach der Datumswahl offen, damit man Termine ausprobieren kann; er schließt nur bei einem Klick oder Tipp außerhalb, mit Escape oder über den Kalender-Knopf, nicht beim Scrollen (deshalb `click` statt `pointerdown`). Beim Wechsel des Termins steigt die Änderung des Saisonaufpreises über dem gewählten Tag auf (Kassen-Moment, derselbe `floatDelta` wie bei Extras und Stufen: erste Wahl am Wochenende +800 €, Wochenende → Mo–Do −400 €, in der Nebensaison nichts); einen Wechsel des Frühbucherstatus zeigt das Rabattabzeichen am Betrag. Orange Hinweiszeilen lesen sich wie ein Fehler (Marc, Runde 4); seit Runde 6 gilt das auch für den Hinweis am Drohnenfeld (`.note`), Orange bleibt echten Validierungsfehlern vorbehalten (siehe unten). Die Mails führen Saison und Frühbucher als eigene Zeilen. Die Preisquelle ist `src/content/price-model.json`. Nach einer Änderung erzeugt `node scripts/contact-php-data.mjs` die Daten für das Formular-Backend. Die Tests vergleichen Saisongrenzen, die 150er-Grenze und Centbeträge zwischen JavaScript und PHP.

Runde 5 (Marc, 15.12.2026, Screenshots iPhone und Desktop):

- **Saison-Aufpreis im Kalender.** Marc hielt „Hochsaison“ und „Hochsaison & Wochenende“ für gleich teuer. Für den gewählten Termin steht jetzt der Aufpreis im Kalender: „Saison-Aufpreis“ und der Betrag als dieselbe Pill wie der aufsteigende Kassen-Betrag, in der Nebensaison „+0 €“. Er steht immer in einer eigenen Zeile unter dem Raster (seit Runde 6 linksbündig) (erste Fassung in den freien Zellen der letzten Wochenzeile; Marc 15.12.2026: zu eng). Der Betrag erscheint nur im Monat des Termins, in einem anderen Monat läse er sich als dessen Preis. Beträge aus `dates.weekday`/`dates.peak`.
- **Legende immer da, zweizeilig.** Zeile 1 die Saison des Monats: „Nebensaison“ (ohne Zeichen, kein Aufpreis) oder die vorkommenden Hochsaison-Stufen, im Dezember Nebensaison und Silvester. Zeile 2 der Frühbucher-Punkt, nur in Monaten mit Frühbucher-Tagen: „−10 % Frühbucher-Rabatt“, unter `discounts.early.minDrones` Drohnen „−10 % Frühbucher-Rabatt ab 150 Drohnen“. **Entscheidung:** Die Punkte stehen jetzt auch unter 150 Drohnen (vorher erst ab 150, mit einer Textzeile ohne Punkt in der Legende). Warum: Die Legende erklärt nur, was zu sehen ist; so sieht man vor der Wahl, welche Termine den Rabatt bringen können, und die Grenze steht direkt am Punkt (Marc: „hättest du mir früher sagen können“). Die Drohnenzahl kommt im Formular ohnehin erst nach dem Datum, ohne Eingabe gilt der Richtwert 200.
- **Zeile unter dem Datumsfeld nur positiv und situativ.** Der Dauersatz „Bucht ihr mindestens sechs Monate im Voraus …“ ist weg (er stand sofort da und störte). Erfüllt der gewählte Termin die Frist: ab 150 Drohnen „−10 % Frühbucher-Rabatt für diesen Termin“ (Textfarbe), darunter „Ab 150 Drohnen gilt für diesen Termin 10 % Frühbucher-Rabatt.“ (grau). Sonst nichts, auch nicht der Saisonaufpreis (der steht im Kalender und im Betrag). Lucide-Icon `info`, nie Orange. Ohne JavaScript gibt es keinen Kalender; dort steht die Bedingung weiter als Satz (`noscript`). Texte in `ui.json` (`contactform.dateDiscount`, `earlyMin`, `earlyLegend`, `earlyLegendMin`, `seasonFeeLabel`, `season.off`), Prozent und Grenze aus dem Preismodell. Das kurze Abzeichen am Betrag hieß „−10 % Frühbucher“ (`priceBadge`); seit Runde 6 „−10 % Frühbucher-Rabatt“.
- **Höhe, Wischen, iOS, Lage:** siehe `docs/DESIGN.md`, Abschnitt Datum. Kurz: die Höhe folgt den Wochen und gleitet, waagrecht wischen wechselt den Monat, ein zweiter Tipp öffnet auf iOS nicht mehr den System-Datumsdialog, der Kalender sitzt auf dem Desktop mittig zum Feld.
- Prüfen: `node --test --test-concurrency=1 src/scripts/calendar-model.test.mjs src/scripts/contact-show.test.mjs`; Playwright `tests/formular-runde-6.spec.ts -g Kalender`, `tests/double-tap-zoom.spec.ts -g Kalender`, `tests/inquiry.spec.ts -g Reihenfolge`.

Runde 6 (Marc, 15.12.2026): Formular Schritt für Schritt, Stepper, Saison-Aufpreis-Feinschliff.

- **Saison-Aufpreis im Kalender linksbündig.** `.cal-fee` mit `justify-content: start`, Luft oben `--space-4`, unten `--space-2` (Marcs DevTools-Werte als Tokens). Ändert eine Wahl den Betrag (erste Wahl, anderer Tag mit anderem Aufpreis), zeigt die Pill denselben Neurechnen-Moment wie der Preis am Feld: sie zählt vom alten Betrag (erste Wahl: von +0 €) und leuchtet kurz auf. **Warum gemeinsam:** eine Wirkung, eine Regel. `recalcPulse` und `counter` (Option `fromZero`, weil „+0 €“ ein echter Ausgangswert ist) in `src/scripts/count-to.js`, die Animation ist eine CSS-Regel für Preis und Pill (`price-recalc`). Monatswechsel zurück zum Termin und derselbe Aufpreis lösen nichts aus; reduzierte oder pausierte Bewegung: nur der neue Wert. Vorgelesen wird nur der Endwert (eigene Live-Region, die Zwischenwerte sind stumm).
- **Info-Icon der Hinweiszeile** sitzt mittig zur ersten Textzeile und bleibt bei Umbruch oben: `align-items: start` und `margin-block-start: calc((1lh − 1.2em) / 2)` an `.hint-info > .ico`, eine Regel für jede Hinweiszeile mit Info-Icon im Formular. Marcs `0.1lh` ist bei Zeilenhöhe 1,5 genau dieser Wert; die Formel gilt für jede Zeilenhöhe.
- **Stepper bei leerem Feld.** Ursache: 200 ist nur Platzhalter. Ein leeres `type=number` zählt der Browser beim Spinbutton von 0 und klemmt auf `min`, hoch wie runter landete es bei 100. Jetzt gilt der Platzhalter als Ausgangswert (`src/scripts/drones-step.mjs`): Spinbutton und Mausrad (Chromium) 200 → 201/199, mit Indoor 20 → 21. Pfeil- und Bild-Tasten behalten ihre Schritte von Runde 3 (10 bzw. 100 auf dem Zehnerraster des Konfigurator-Reglers) und zählen ebenfalls vom Platzhalter (200 → 210). Eigene ±-Knöpfe gibt es nicht. Die Richtung eines Spinbutton-Klicks kommt aus der Klickhöhe (obere/untere Hälfte), der erste Schritt aus dem leeren Feld wird korrigiert, bevor Preis und Zustand ihn sehen.
- **Schritt für Schritt.** Es gab schon ein Aufdecken (`step1-gate.ts`: Drohnenzahl, Design-Mitsprache und Extras nach Anlass, Ort und Datum). Dasselbe Muster läuft jetzt ein zweites Mal innerhalb des Bereichs: zuerst nur „Wie viele Drohnen möchtet ihr?“ mit Preis, Design-Mitsprache, Extras und Logo-Anhang in `[data-step1-rest]` gleiten auf, sobald eine Zahl festgelegt ist. Festgelegt heißt: getippt (nach 450 ms Pause oder beim Verlassen, nicht schon bei der „1“ von 150), per Pfeiltaste oder Spinbutton gestept, mit Enter bestätigt (ein leeres Feld übernimmt dann den Platzhalter, das Formular springt dabei nicht in Schritt 2) oder von außen gekommen (Adresse, gespeicherter Zustand, Konfigurator, Paketkarte, Logo). Der Platzhalter allein zählt nicht; der Startwert aus dem Zustand bleibt Platzhalter, zählt aber als gewählt (`data-drones-chosen`). Steht die Zahl schon, wenn der erste Bereich aufgeht, öffnet der zweite im selben Zug ohne eigene Bewegung. Regel `step1Stages` und `dronesChosen` in `step1-gate.ts`.
  - **Weiter-Knopf:** sichtbar und aktiv wie bisher, mit der bisherigen Pflichtprüfung. **Warum:** Die Drohnenzahl ist keine Pflicht (200 ist Richtwert); wer die Zahl noch nicht weiß, soll nicht zum Tippen gezwungen werden. Design-Mitsprache und Extras sind optional, Freie Hand ist vorgewählt.
  - **Fokus und Bildschirmleser:** Der Fokus bleibt im Feld, die Seite springt nicht. Der nächste Tab-Halt ist die Design-Mitsprache (der Rest ist bis dahin `inert`). Geht der Bereich durch eine Eingabe auf, sagt die vorhandene höfliche Live-Region `[data-step-label]` „Darunter: Design-Mitsprache und Extras.“ (`contactform.restRevealed`, DE/EN/NL); beim sofortigen Öffnen (Zustand, Adresse) gibt es keine Ansage.
  - Ohne JavaScript ist alles sichtbar wie bisher.
- **Design-Mitsprache mit Erklärung.** Unter den Stufen steht der Satz der gewählten Stufe, derselbe wie auf der Paketkarte der Preisseite (`preise.tier.<id>.tag`, PackageCard.astro), keine Kopie im Formular-Wörterbuch, EN/NL inklusive. Alle drei Sätze liegen übereinander in einer Rasterzelle, die längste bestimmt die Höhe: ein Wechsel verschiebt nichts darunter. Sichtbar per `:has` an der gewählten Stufe (auch ohne JavaScript), weiches Einblenden, ohne Bewegung sofort; Hinweisfarbe wie die übrigen Hinweise, kein Orange; die Stufe ist per `aria-describedby` mit ihrem Satz beschrieben. Die Pill „Freie Hand · Inklusive“ bleibt.
- Prüfen: `node --test --test-concurrency=1 src/scripts/formular-r6.test.mjs` (Stepper, Sichtbarkeitsregel, Markup, gleiche Textquelle); Playwright `tests/formular-runde-6.spec.ts -g "Runde 6b"` in allen vier Projekten (Aufdecken ohne Verschiebung bei 390 und 1440, Enter, gespeicherter Zustand ohne zweite Bewegung, Spinbutton, Stufen-Erklärung, Kalender-Pill mit Zählen/Leuchten, reduzierte Bewegung, Info-Icon ein- und zweizeilig ≤ 1 px).

Runde 7 (Marc, 15.12.2026): Kalender-Feinschliff.

- **Nebensaison sichtbar.** In der Legende stand „Nebensaison“ ohne Zeichen neben „○ Silvester“, das las sich wie ein Fehler. Jetzt hat jede Stufe ein Zeichen; Nebensaison ist ein gestrichelter Kreis (Marc: gestrichelt = „fehlt/kein Aufschlag“), und die wählbaren Nebensaison-Tage im Raster tragen denselben Kreis. Gleiche Linienstärke wie die Hochsaison-Kontur (1 px, innen), aber einfarbig in Textfarbe mit Deckkraft 0,4 (Striche 3,5:1 gegen den Grund, die Kontur 3,2:1): kein Aufpreis, also kein Orange. Gezeichnet als Strichkranz (`repeating-conic-gradient` mit 1-px-Ringmaske, `::before` am Tag), damit Chromium und WebKit gleich viele Striche zeigen. Nicht wählbare Tage bleiben blass ohne Kreis, der gewählte Tag ohne Kranz; Heute-Markierung, Fokusring und Frühbucher-Punkt unverändert. `stageMark` in `calendar-model.ts`.
- **Frühbucher-Rabatt im Kalender-Fuß.** Unter „Saison-Aufpreis [+800 €]“ steht in einer zweiten Zeile „Frühbucher-Rabatt [−10 %]“, nur wenn der Rabatt für den gewählten Termin gilt (Frist erfüllt und mindestens `discounts.early.minDrones` Drohnen oder Indoor; `calendarFoot` in `calendar-model.ts`, dieselbe Regel wie die Preisschätzung). Die Pill ist `.price-delta is-static is-down`, also dieselbe Klasse wie der aufsteigende Rabatt-Betrag; erscheint oder ändert sie sich nach einer Wahl, zählt sie von 0 und leuchtet (derselbe `counter` + `recalcPulse`). **Entscheidung: zweispaltiges Raster** (Label | Pill) statt zwei Flex-Zeilen, damit die beiden Pills auf einer Kante untereinander stehen; die Label-Spalte ist so breit wie das längere Label. Der Kalender wächst um die Zeile unterhalb des Tipps und gleitend (`resize`). Vorgelesen als ein Satz („Saison-Aufpreis +800 €, Frühbucher-Rabatt −10 %“). Text `contactform.earlyFeeLabel`, Prozent aus dem Preismodell.
- **Keine doppelte Rabattanzeige.** „−10 % Frühbucher-Rabatt für diesen Termin“ unter dem Datumsfeld wiederholte den Chip am Preis; der Satz ist weg (`dateHint` liefert für den angewandten Fall nichts, der Schlüssel `contactform.dateDiscount` ist gelöscht). Unter dem Feld steht nur noch der Satz zur Grenze („Ab 150 Drohnen gilt für diesen Termin 10 % Frühbucher-Rabatt.“), wenn der Termin die Frist bei zu wenigen Drohnen erfüllt.
- Prüfen: `node --test --test-concurrency=1 src/scripts/calendar-model.test.mjs src/scripts/contact-show.test.mjs`; Playwright `tests/formular-runde-6.spec.ts -g Kalender` (neu: „Kalender-Fuß“ bei 390 und 1440 px).

Weitere Regeln aus Runde 4 (Marc, 14.12.2026):

- **Indoor** zeigt beim Auswählen den Hinweis „Ab 15.000 €, maximal 50 Drohnen“ (seit Runde 5, siehe unten; EN „From …, up to … drones“, NL „Vanaf …, maximaal … drones“), im selben Muster wie die Hinweise der variablen Extras (Tippen öffnet und schließt, Escape schließt, per Tastatur erreichbar, `aria-describedby`). Der Betrag kommt aus `show-extras.json` (`indoor.price.amount`, Höchstzahl `indoor.drones.max`), der Text aus `ui.json` (`contactform.extraTip.indoor`); Screenreader hören ihn zusätzlich immer im Label.
- **Keine Auswahl verschiebt die Seite.** Auf der Preisseite ändert eine Paketstufe im Formular über den gemeinsamen Zustand die Paketreiter oberhalb. Deren Karten waren je Stufe verschieden hoch (28–63 px); Chromium gleicht das per Scroll-Anchoring aus, Safari nicht. Behoben an der Wurzel: `data-mtabs-stack` am Reiterbereich (PriceExamples.astro) legt alle Karten per `grid-area: 1 / 1` in dieselbe Zelle, die inaktiven sind `visibility: hidden` (keine Klicks, kein Vorlesen, kein Fokus). Der Bereich ist damit so hoch wie die höchste Karte, in DE/EN/NL von 320 bis 700 px gemessen; kürzere Karten zeigen Luft über dem Knopf (bis ~150 px bei Freie Hand). Zweite Ursache im Formular selbst: Die Preis-Hinweiszeile wird mit zwei Extras nach Aufwand zweizeilig; sie hält auf dem Handy deshalb immer zwei Zeilen Platz (`min-height: 2lh`). Eine Positionshaltung per Skript gibt es nicht mehr. Wächter: „Keine Auswahl im Formular verschiebt die Seite (Handy)“ in `tests/formular-runde-6.spec.ts` (Chromium-Handy ohne Anchoring, WebKit-iPhone) und „Paketreiter gleich hoch bei jeder Stufe“ in `tests/pricing.spec.ts`.

## Paketwechsel

Der Zähler und das Feld `feedbackschleifen` enthalten ausschließlich bestellte Zusatzrunden. Das Paket deckt zunächst 2, 3 bzw. mindestens 4 Runden ab. Ein Wechsel zu mehr Inklusivrunden reduziert die Zusatzbestellung. Ein Wechsel zurück löst keine Bestellung aus. Die Auswahl merkt sich, welche Paketstufe schon angerechnet wurde, bis der Zähler bewusst verändert wird.

Beispiel mit zwei zusätzlichen Runden für Freie Hand. Bei Gemeinsam bleibt eine übrig. Nach einem Wechsel zu Bis ins Detail sind beide abgedeckt und das Formular sendet keine Zusatzrunde. Ab Gemeinsam bleiben Grundstücksfreigabe und komplexe Luftfahrtgenehmigung als angefragte Leistungen erhalten und kosten gemäß `includedFrom` nichts extra. Wie das Formular enthaltene Extras zeigt, steht unten unter „Runde 5“.

## Darstellung auf der Preisseite

Die vier Preisbestandteile stehen ohne Icons nebeneinander. Der kurze Upgrade-Hinweis verlinkt auf `#zusaetze`. Die drei Pakete zeigen ihre Leistungen in sechs, sechs und acht Zeilen mit Häkchen. Freie Hand nennt beide Feedbackschritte einzeln. Gemeinsam und Bis ins Detail beziehen die Anzahl für ihren letzten Listenpunkt aus `feedbackLoops`. Vor-Ort-Termin, feste Ansprechperson und Timecode-Sync vor Ort stehen jeweils separat. Der Verlauf der empfohlenen Karte liegt auf der gesamten Rahmenfläche, damit die Unterkante auch bei gebrochenen Kartenhöhen durchgehend bleibt.

Im Logo-Konfigurator unterscheiden sich Herkunft und Motivtyp. Eisenhüttenstadt und Stadt Nieheim stammen aus Shows und sind auch im Städtefilter auffindbar. Die übrigen veröffentlichten Wappen gehören unter „Beispiele · Städte & Länder“. Die Anzeigegruppe bestimmt die Überschrift und Reihenfolge, der Filter nur die Auswahl.

Die Gruppierung und Preise lassen sich mit `node --test --test-concurrency=1 src/scripts/logo-showcase.test.mjs src/scripts/contact-show.test.mjs scripts/price-model.test.mjs` prüfen. Die zugehörigen Darstellungsprüfungen stehen in `tests/pricing.spec.ts` und `tests/show-configurator.spec.ts`.

## Runde 5 (Marc, 15.12.2026): Indoor-Grenzen und enthaltene Extras

### Indoor begrenzt die Drohnenzahl

- **Entscheidung:** Wer im Formular das Extra Indoor wählt, bekommt 20 Drohnen eingetragen (kleinste Indoor-Zahl), und Feld,
  Pfeiltasten und Übernahme beim Verlassen halten die Zahl zwischen 20 und 50 (`show-extras.json` `indoor.drones`, wie die
  Indoor-Seite). Wird Indoor abgewählt, kommt die Zahl von vorher zurück (auch ein leeres Feld), danach gelten wieder die
  normalen Grenzen (ab 100, nach oben offen). Kam Indoor vorbelegt (Adresse, gespeicherter Zustand), gilt beim Abwählen die
  Zahl aus dem gemeinsamen Zustand. Eine getippte Zahl außerhalb holt das Feld in die Spanne, mit dem Hinweis „Eine
  Indoor-Show fliegt mit 20 bis 50 Drohnen.“ Paketwahl oder Konfigurator ändern die Zahl nicht, solange Indoor gewählt ist;
  ihre Zahl gilt nach dem Abwählen.
- **Warum:** Indoor ist eine eigene Showform mit kleiner Flotte. Die Regel steht einmal in `src/content/inquiry.mjs`
  (`INDOOR_DRONES`, `dronesRange`, `fitDrones`, `indoorSwitch`, `dronesValid`, `suggestedDrones`); `contact.ts` verdrahtet sie.
- **Server:** Pages Function und PHP prüfen dieselbe Spanne (`dronesValid`, PHP liest `price.indoor` aus `contact-data.json`).
  Außerhalb antworten beide mit „Drohnenanzahl ungültig.“ Ohne Zahl gilt 20 als Richtwert, und der Ab-Preis der Mails beginnt
  bei Indoor beim Indoor-Einstieg (vorher „ab 7.900 €“ für eine Indoor-Show).
- **Preis: seit Runde 6 entschieden (siehe unten).** Bis dahin galt: Das Preismodell kennt für Indoor keinen Preis je Drohne und keine Staffel, nur den Einstieg „ab ca.
  15.000 € netto für 20 Drohnen“ (`indoor.price`, `qualifier: from-approx`). Deshalb bleibt die Schätzung für 20 bis 50
  Drohnen „ab 15.000 €“. Marcs Wunsch „wenn man mehr Drohnen hinzufügt, soll sich der Preis entsprechend ändern“ braucht eine
  Zahl von FlyingStars (z. B. Aufpreis je weitere Drohne oder je 10 Drohnen); sie gehört dann als Feld in
  `show-extras.json` `indoor` und in `inquiryEstimate`. Der Test „Indoor-Preis“ in `src/scripts/formular-r5.test.mjs` schlägt
  an, sobald dort eine Staffel auftaucht.

### Im Paket enthaltene Extras statt „inklusive“

- **Entscheidung:** Was die gewählte Design-Stufe enthält, ist bei den Extras angehakt, gesperrt und in der Farbe des Pakets
  gefüllt, wie der gewählte Paket-Chip darüber. Heute sind das ab Gemeinsam „Genehmigung Grundstück“ und
  „Luftfahrt-Genehmigung“ (`price-model.json` `extras.*.includedFrom`) und in jeder Stufe die Feedbackschleifen
  (`feedbackLoops`). Selbst gewählte Extras bleiben weiß. Wechselt die Stufe, wechselt die Farbe; enthält die neue Stufe das
  Extra nicht, ist es wieder aus, außer es war selbst gewählt, dann steht es weiß gewählt da und kostet wieder.
- **Feedbackschleifen:** Der Chip nennt die Schleifen der Stufe („2 Feedbackschleifen“, „3 …“, „4+ …“) in der Paketfarbe.
  Jeder Klick zählt wie bisher eine Zusatzrunde dazu (bis 4, dann wieder aus, × setzt zurück); die Zusatzrunden stehen als
  weißes „+1“ … „+4“ im Chip. Die Zeile „3 Feedbackschleifen inklusive“ unter den Stufen entfällt.
- **Barrierefreiheit:** Gesperrte Chips tragen `aria-disabled="true"` und für Bildschirmleser „(im Paket Gemeinsam
  enthalten)“; ein Klick, Tipp oder die Leertaste schalten nichts um. Der Feedback-Chip heißt für Bildschirmleser „3
  Feedbackschleifen im Paket Gemeinsam, zusätzlich 1“, ohne Zusatzrunde „3 Feedbackschleifen (im Paket Gemeinsam enthalten)“.
- **Eigene Gruppe (Nachtrag Marc):** Die enthaltenen Chips stehen oben in einer eigenen Gruppe unter der gedämpften
  Trennzeile „Im Paket Gemeinsam enthalten“, darunter „Weitere Extras“ (EN „Included in …“ / „More extras“, NL „Inbegrepen
  in …“ / „Meer extra's“). Die Trennzeile ist das Muster aus dem Logo-Schaufenster des Konfigurators (kurze Linie,
  Versalien in `--faint`, lange Linie); die Grundregel steht jetzt einmal in `global.css` als
  `:is(.cfg-sc-divider, .chips-divider)`, Abstände setzt jede Komponente selbst. Weil jede Stufe Feedbackschleifen enthält,
  gibt es die Gruppe immer, auch bei Freie Hand (dann nur mit den Feedbackschleifen); leer ist sie nie. Die Trennzeilen sind
  `aria-hidden`, jeder Chip nennt „im Paket … enthalten“ selbst.
- **Umordnen statt Flugbahn:** Nur der Paketwechsel ordnet um, und die Pakete stehen über den Extras: Höhenänderungen
  passieren unter dem Tipp-Punkt, die Seite bleibt stehen (gemessen: Scroll und Lage des Paket-Chips Δ 0 in Chromium und
  WebKit, 390 und 1440). Chips, die die Gruppe wechseln, blenden kurz auf (`is-regrouped`, 0,45 s Deckkraft), ohne sich
  über den Bildschirm zu bewegen. Eine FLIP-Animation über umbrechende Chipreihen mit wechselnder Gruppenhöhe hätte das
  Auge unter den Tipp-Punkt gezogen und die Reihen sichtbar springen lassen. Bei reduzierter Bewegung und globaler Pause
  gibt es kein Aufblenden.
- **Kosten und Versand:** Preis, gemeinsamer Zustand und Anfrage gehen nur von der eigenen Auswahl aus. Enthaltenes kostet
  nichts (`includedExtra`), und die Anfrage schickt nur, was jemand selbst gewählt hat; ein Paketinhalt ist keine Anforderung.
  Die Zahl am Knopf „Extras anzeigen (n)“ zählt ebenfalls nur die eigene Auswahl. Wird das Paket gewechselt, bleiben
  zugeklappte Extras zu, damit sich darunter nichts verschiebt.
- **Regel im Code:** `tierIncludes` und `extraState` in `src/content/inquiry.mjs` (aus `EXTRA_IDS` und dem Preismodell
  abgeleitet, keine Handliste), Darstellung in `contact.ts` (`renderExtras`, `renderFeedback`), Farbe als `--tier-c` am
  Extras-Feld, Stil in `InquiryFormStyles.astro` (`.is-included`).

### Prüfen

- Unit: `node --test --test-concurrency=1 src/scripts/formular-r5.test.mjs src/scripts/contact-show.test.mjs scripts/price-model.test.mjs scripts/contact-php.test.mjs`
  (Indoor-Spanne, Rückweg, Paket × Extra aus den Daten, Kosten, Texte DE/EN/NL, Pages Function und PHP gleich).
- Browser: `tests/formular-runde-6.spec.ts` („Keine Auswahl im Formular verschiebt die Seite“, „ohne JavaScript“),
  `tests/inquiry.spec.ts`, `tests/double-tap-zoom.spec.ts`; Sichtprüfung Paketwechsel Freie Hand → Gemeinsam → Bis ins Detail
  und Indoor an/aus bei 390 × 844 und 1440 × 900 in Chromium und WebKit.

### Extras ohne JavaScript

Die Extras sind ein natives `<details data-disclosure>` mit derselben Mechanik wie die FAQ (`details-disclosure.ts`). Ohne
JavaScript stehen sie zugeklappt im HTML, der Knopf klappt sie nativ auf, und das Formular schickt die Auswahl mit. Der Test
„ohne JavaScript“ in `tests/formular-runde-6.spec.ts` prüft deshalb nicht mehr „sofort sichtbar“, sondern: Felder vorhanden,
per Aufklappen erreichbar, Formular absendbar (`extras=film` im POST).

## Runde 6 (Marc, 15.12.2026): Indoor-Preis, Frühbucher bei Indoor, Anlass → Extra, Hinweisfarben

### Indoor-Preis

- **Überholt durch Runde 7 (unten):** Indoor zeigt nur noch „ab 15.000 €*“, ohne Rechnung je Drohne; `INDOOR_BASE` gibt es
  nicht mehr.
- **Entscheidung:** Bei Indoor ersetzt die Indoor-Basis (15.000 €) die Outdoor-Basis (7.900 €). Sie gilt für die kleinste
  Indoor-Zahl (20 Drohnen); jede weitere Drohne kostet `perDrone` (79 €) wie outdoor, der Paket-Aufpreis kommt obendrauf,
  Saison-Aufpreise wie sonst. Beispiel: 30 Drohnen Gemeinsam = 15.000 + 10 × 79 + 2.900 = 18.690 €. Indoor ist damit keine
  Zusatzposition mehr (vorher: Untergrenze „mindestens 15.000 €“ über einer Outdoor-Rechnung für 100 Drohnen).
- **Eine Quelle:** Betrag und Bezugsgröße stehen schon in `show-extras.json` (`indoor.price.amount`, `indoor.drones.min`);
  dort lesen auch FAQ, Indoor-Seite, Preisseite und Editor. `price-model.mjs` leitet daraus `INDOOR_BASE` ab, statt eine
  zweite Kopie in `price-model.json` zu führen: Inhalte gehen ohne CI online (Rule 23), zwei Kopien hätten unbemerkt
  auseinanderlaufen können. Die neue Regel selbst (Frühbucher) steht als Datum im Preismodell.
- **Rechnung:** `listPrice(n, tier, {indoor})` und `showQuote(n, tier, date, today, {indoor})` in `price-model.mjs`;
  `inquiryEstimate` übergibt `indoor` aus den Extras. Pages Function (`functions/api/contact.ts`) und PHP (`show_quote(…,
  $indoor)` in `public/api/_lib/data.php`, Daten `price.indoor.{price,drones}` in `contact-data.json`) rechnen gleich; der
  Ab-Preis der Mails ist derselbe Betrag.
- **Qualifier:** `indoor.price.qualifier` ist jetzt `from` („ab 15.000 € netto für 20 Drohnen“) statt `from-approx` („ab
  ca.“): die Basis ist ein fester Betrag wie 7.900 € für 100. Der Hinweis am Chip „Ab 15.000 €, maximal 50 Drohnen“ bleibt
  richtig (15.000 € ist der kleinste Indoor-Preis).

### Frühbucher bei Indoor immer

- **Entscheidung:** 10 % Frühbucher-Rabatt (≥ 6 Monate Vorlauf) gilt bei Indoor unabhängig von der Drohnenzahl (Anreiz für
  mehr Indoor-Shows); outdoor weiter ab 150. Datum: `discounts.early.indoorAlways: true` (Schema `src/schemas/price-model.mjs`).
- **Überall gleich:** `earlyEligible(n, {indoor})`; Formular-Schätzung, Zeile unter dem Datum (bei Indoor nie der
  Upsell-Satz, `dateHintKind` sieht den angewandten Rabatt), Kalender-Legende und Tages-Label (ohne „ab 150 Drohnen“: contact.ts
  liefert dem Kalender `earlyBasis(n, {indoor})`, date-calendar.ts bleibt unverändert), Pages Function, PHP und Mails.
- **Texte:** Wo die 150er-Grenze steht, steht jetzt die Indoor-Ausnahme: FAQ `fruehbucher`, `preise-fruehbucher`,
  `vorlauf`, Hochzeitsseite (Bonus), Preisseite (`preise.formula.discount.text`, `preise.promise3`,
  `preise.metaDescription`), `contactform.earlyHint` (ohne JavaScript), jeweils DE/EN/NL; Übersetzungsnachweise neu
  gestempelt (`tools/stamp-fingerprints-yaml.mjs --reviewed`). Ein Test sucht jede Zeile mit `earlyMinDrones` in diesen
  Dateien und verlangt die Indoor-Ausnahme. Ausnahme seit 23.12.2026: Die kurze Kopfzeile `preise.factDiscount` nennt nur
  „Frühbucher ab 150 Drohnen“.

### Anlass → Extra (nur in eine Richtung)

- **Entscheidung:** Anlass „Indoor“ wählt das Extra Indoor mit allen Folgen (20–50 Drohnen, Startwert 20, Indoor-Preis).
  Ein Extra ändert nie den Anlass. Wechselt der Anlass weg von Indoor, geht das Extra nur, wenn der Anlass es gesetzt hat;
  selbst gewählt bleibt es.
- **Gesperrt, solange der Anlass Indoor gilt:** Der Chip bleibt weiß gewählt (er kostet, er ist kein Paket-Inhalt), trägt
  `aria-disabled="true"` und für Bildschirmleser „(gehört zum Anlass Indoor)“; ein Tipp darauf zeigt den Hinweis „Gehört zum Anlass
  Indoor“ (einzeilig wie alle Extra-Hinweise). Warum: ein Indoor-Anlass mit Outdoor-Preis und 100+ Drohnen wäre eine
  widersprüchliche Anfrage; wer Outdoor will, wählt einen anderen Anlass, dann ist das Extra wieder frei.
- **Laden und Seitenwechsel:** Welche Extras der Anlass gesetzt hat, merkt der gemeinsame Zustand (`autoExtras` in
  `show-state.mjs`, Teilmenge von `extras`, fehlt wenn leer). Auf der Indoor-Seite (Anlass vorgewählt) wird das Extra beim
  Laden gesetzt; nach Neuladen weiß das Formular weiter, dass es vom Anlass kommt. Ohne gewählten Anlass (z. B. /kontakt/)
  ändert sich nichts. `?extras=indoor` aus der Preisseite ist eine ausdrückliche Wahl und zählt nicht als automatisch.
  Entfernt der Konfigurator Indoor, während der Anlass Indoor gilt, setzt das Formular es wieder.
- **Regel im Code:** `OCCASION_EXTRAS` und `occasionExtras` in `src/content/inquiry.mjs`, verdrahtet in `contact.ts`
  (`applyOccasion`).

### Abzeichen am Preis

`priceBadge` „−10 % Frühbucher-Rabatt“ (EN „−10% Early booking discount“, NL unverändert „Vroegboekkorting“). Bei 390 px
bricht das Abzeichen nicht um (`white-space: nowrap`), Sichtprüfung siehe Bericht der Runde.

### Hinweisfarben

Der Hinweis am Drohnenfeld (`#f-drohnen-note`: Mindestzahl angehoben, Großshow, Indoor-Spanne) stand in Orange
(`--accent`) und ist jetzt ruhig wie die Zeile unter dem Datum (`.hint.hint-info` mit Lucide-Icon `info`). Orange bleibt
für Validierungsfehler (`.err`, `[aria-invalid]`, `--bad`). Bewusst orange bleiben, weil sie keine Hinweise sind: der Preis
(`.drones-price b`), das Rabattabzeichen, der aufsteigende Kassen-Betrag, der Stern „*“ für Extras nach Aufwand, der
Feedback-Zähler, die Saison-Tönung im Kalender. Der Rahmen des Extra-Hinweises (`.extra-tip`) ist orange getönt, der Text
nicht; unverändert (offen für Marc).

### Prüfen

- Unit: `node --test --test-concurrency=1 src/scripts/formular-r6-preis.test.mjs src/scripts/formular-r5.test.mjs
  src/scripts/calendar-model.test.mjs src/scripts/contact-show.test.mjs scripts/price-model.test.mjs scripts/contact-php.test.mjs`
  (Indoor × 20/30/50 × alle Pakete, Saison und Frühbucher, Kalender-Legende, Anlass → Extra mit Rückweg, gemeinsamer Zustand,
  Texte DE/EN/NL, PHP `show_quote` mit `$indoor` gleich `showQuote`).
- Browser: `tests/formular-r6-preis.spec.ts` (Anlass Indoor koppelt und löst, Neuladen, Seite verschiebt sich nicht,
  Abzeichen bei 390 px einzeilig), dazu `tests/formular-runde-6.spec.ts -g "Keine Auswahl"` und `tests/double-tap-zoom.spec.ts`.

## Runde 7 (Marc, 15.12.2026): Drohnenfeld, Weiter, Labels, Indoor-Festpreis

### Weiter erst mit festgelegter Drohnenzahl

- **Regel:** Weiter gibt erst frei, wenn die Drohnenzahl festgelegt ist. Das ist dieselbe Regel wie für das Aufdecken von
  Design-Mitsprache und Extras (`dronesChosen(value, marked, open)` in `src/scripts/step1-gate.ts`): getippt, gestept, mit Enter
  bestätigt, von außen übernommen (gespeicherter Zustand, Konfigurator, Paketwahl, Indoor-Seite) oder „Noch nicht festgelegt“
  angekreuzt. Mit gespeicherter Zahl ist der Knopf beim Laden sofort frei.
- **Barrierearm:** `aria-disabled="true"` statt `disabled`. Der Knopf bleibt im Tab-Ablauf, ist halb deckend und hat keinen
  Hover-Effekt. Ein Tipp prüft zuerst Anlass, Ort und Datum (deren Fehler wie bisher). Stimmen die, erscheint darunter ruhig
  „Bitte zuerst die Drohnenzahl festlegen“ (`contactform.nextNeedsDrones`, Hinweisfarbe mit Info-Icon, kein Fehler, nie Orange),
  verbunden über `aria-describedby`. Tastaturfokus zeigt denselben Satz. Ein stummes `disabled` fiele für Tastatur und
  Bildschirmleser einfach weg. Ohne JavaScript gibt es weder Weiter noch Sperre, das Formular bleibt ganz absendbar.

### „Noch nicht festgelegt“ und Hinweis unter dem Preis

- „netto zzgl. Anfahrt · * Express nach Aufwand“ steht jetzt unter dem Preis (rechte Spalte). Unter dem Feld steht die Checkbox
  „Noch nicht festgelegt“ in der Komponente des Datums (`label.hint.check`, `name="drohnen-offen"`, `value="ja"`).
- Angekreuzt: Das Feld ist deaktiviert, leer und ohne Platzhalter. Die getippte Zahl wird gemerkt und kommt beim Abwählen
  zurück. Der Preis zeigt den Einstieg für die kleinste Zahl der Auswahl (`inquiryEstimate(…, {open: true})` rechnet mit
  `dronesRange(extras).min`, also 100, bei Indoor 20), mit Paket, Extras und Saison, immer als „ab“. Eine Zahl tippen
  oder steppen oder eine Zahl von außen hebt das Kreuz auf. Das Kreuz zählt als bewusste Wahl für Weiter und für das Aufdecken
  des restlichen Schritts 1.
- Server und Mails: Die Pages Function und PHP nehmen `drohnen-offen=ja` an (andere Werte: Fehler 400) und ignorieren dann
  eine mitgeschickte Zahl. Team-Mail „Drohnenzahl offen · ab …“, Bestätigung `mail.confirm.dronesOpen` (DE/EN/NL); der
  „(Richtwert)“-Zusatz entfällt.
- **Layout:** Feld | Preis oben, Checkbox | Hinweis darunter (Grid `.drones-row`). Der Hinweis reserviert zwei Zeilen
  (`min-height: 2lh`), damit die Fußnote (Express oder Indoor) nichts verschiebt. Unter 24rem Containerbreite
  (`@container price-row`, bis etwa 430 px Fenster) stapelt alles: Feld, Checkbox, Preis, Hinweis. Nebeneinander passte das
  Frühbucher-Abzeichen bei 390 px nicht in die Spalte, und die Fußnote brach auf vier Zeilen.

### Labels in Größe M

`.lbl` (alle Feldüberschriften beider Schritte, auch Danke-Seite) nutzt `--text-md` (1,125rem) statt `--text-sm`. Das ist die
nächste Stufe der Skala. Die Optionsbeschriftungen (Chips, Checkboxen) bleiben kleiner, damit die Frage über ihren Antworten
steht.

### Stepper in Zehnern

Pfeiltasten (schon seit Runde 3) und jetzt auch Spinbutton und Mausrad gehen in Zehnerschritten: 200 → 210/190, Indoor 20 → 30.
Das Feld behält `step="1"`, damit getippte Zahlen wie 205 ohne JavaScript gültig bleiben. Den Browserschritt ersetzt
`spinStep(before, placeholder, dir, 10)` aus `src/scripts/drones-step.mjs` (auf dem Zehnerraster: 205 → 210/200).

### Indoor-Festpreis

- **Entscheidung:** Indoor zeigt im Formular nur „ab 15.000 €*“ (`INDOOR_FROM` = `show-extras.json` `indoor.price.amount`),
  unabhängig von Drohnenzahl, Paket, Extras und Saison. Stern-Fußnote „* Wir kalkulieren jedes Paket individuell“
  (`contactform.priceNoteIndividual`). Sie ersetzt bei Indoor den Express-Hinweis, weil die individuelle Kalkulation Express
  einschließt. Kein Kassen-Moment, der Betrag ändert sich ja nicht.
- `showQuote` gibt bei Indoor `{list: amount: INDOOR_FROM, surcharge: 0, individual: true}` zurück; `listPrice` rechnet nur
  noch outdoor. `INDOOR_BASE` und die Rechnung Basis + 79 € je Drohne sind entfernt.
- **Frühbucher-Abzeichen bleibt** (`indoorAlways`): Es kündigt den Rabatt auf die individuelle Kalkulation an. Der Betrag
  bleibt der Einstieg, „ab“ macht ihn nicht falsch.
- Mails und Server: „ab 15.000 € (individuelle Kalkulation)“ (`mail.confirm.individual`, DE/EN/NL); Pages Function und PHP
  (`show_quote`) gleich, `contact-data.json` führt `price.indoor.price`.
- Preisseite, FAQ und Indoor-Seite nennen keinen Preis je Indoor-Drohne (geprüft per grep). Die FAQ sagt „beginnen bei
  {{offer.indoor.priceAmount}}“. Die Grenzen 20–50 bleiben.

### Prüfen

- Unit: `node --test --test-concurrency=1 src/scripts/formular-r7.test.mjs src/scripts/formular-r6.test.mjs
  src/scripts/formular-r6-preis.test.mjs src/scripts/formular-r5.test.mjs src/scripts/contact-show.test.mjs
  scripts/contact-php.test.mjs scripts/price-model.test.mjs`
- Browser: `tests/formular-r7-drohnen.spec.ts` (Weiter gesperrt und Hinweis, Enter, Tastaturfokus, gespeicherter Zustand,
  offen absenden mit Rückweg, Indoor-Fußnote, Layout 320/390/768/1440, Labels, keine Verschiebung), dazu
  `tests/formular-runde-6.spec.ts` und `tests/formular-r6-preis.spec.ts`.
