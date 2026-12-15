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

Frühbuchungsrabatt: 10 % bei Buchung mindestens sechs Monate im Voraus, für Shows ab 150 Drohnen (`discounts.early.minDrones`). Er gilt auf Basis, Drohnen, Design und Saisonaufpreis. Die Frist richtet sich nach dem Buchungstag in Berlin. Fehlt im Zielmonat der entsprechende Tag, zählt dessen letzter Tag.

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

Der Kalender im Formular zeigt die Saison, keine Tagespreise (Marc, 14.12.2026): Nebensaison ohne Markierung, „Hochsaison“ (April–Oktober Mo–Do) nur als Kontur, „Hochsaison & Wochenende“ (Fr–So) und „Silvester“ in der mittleren Orangestufe gefüllt (Fläche 0,2, Ring 0,5; der Kalender ist einfarbig, Runde 4). Nicht wählbare Tage (heute: vergangene und zu kurzfristige; Buchungsdaten gibt es noch nicht) stehen ohne Kreis und blass. Eine Kontur bedeutet im Kalender nur „Hochsaison“: heute ist eine fette, unterstrichene Ziffer, der Tastaturfokus ein heller Ring mit Abstand, der nach dem Öffnen mit Maus oder Finger erst ab der ersten Taste erscheint. Der Kalender bleibt nach der Datumswahl offen, damit man Termine ausprobieren kann; er schließt nur bei einem Klick oder Tipp außerhalb, mit Escape oder über den Kalender-Knopf, nicht beim Scrollen (deshalb `click` statt `pointerdown`). Beim Wechsel des Termins steigt die Änderung des Saisonaufpreises über dem gewählten Tag auf (Kassen-Moment, derselbe `floatDelta` wie bei Extras und Stufen: erste Wahl am Wochenende +800 €, Wochenende → Mo–Do −400 €, in der Nebensaison nichts); einen Wechsel des Frühbucherstatus zeigt das Rabattabzeichen am Betrag. Orange Hinweiszeilen lesen sich wie ein Fehler (Marc, Runde 4); Orange bleibt den Korrekturhinweisen (`.note`, z. B. Drohnenminimum) vorbehalten. Die Mails führen Saison und Frühbucher als eigene Zeilen. Die Preisquelle ist `src/content/price-model.json`. Nach einer Änderung erzeugt `node scripts/contact-php-data.mjs` die Daten für das Formular-Backend. Die Tests vergleichen Saisongrenzen, die 150er-Grenze und Centbeträge zwischen JavaScript und PHP.

Runde 5 (Marc, 15.12.2026, Screenshots iPhone und Desktop):

- **Saison-Aufpreis im Kalender.** Marc hielt „Hochsaison“ und „Hochsaison & Wochenende“ für gleich teuer. Für den gewählten Termin steht jetzt der Aufpreis im Kalender („Saison-Aufpreis“ und der Betrag „+400 €“ als dieselbe Pill wie der aufsteigende Kassen-Betrag; Nebensaison eine ruhige Pill „Kein Saison-Aufpreis“), rechtsbündig in den freien Zellen der letzten Wochenzeile, über der Trennlinie. Seine Annahme, die letzte Zeile sei nie voll, stimmt nicht (Februar und Oktober 2027 enden am Sonntag): Bei weniger als vier freien Zellen steht der Betrag in einer eigenen Zeile direkt unter dem Raster. Die Lage hängt nur am Monat, ein anderer Tag im selben Monat ändert die Höhe nicht. Der Betrag erscheint nur im Monat des Termins, in einem anderen Monat läse er sich als dessen Preis. Beträge aus `dates.weekday`/`dates.peak`.
- **Legende immer da, zweizeilig.** Zeile 1 die Saison des Monats: „Nebensaison“ (ohne Zeichen, kein Aufpreis) oder die vorkommenden Hochsaison-Stufen, im Dezember Nebensaison und Silvester. Zeile 2 der Frühbucher-Punkt, nur in Monaten mit Frühbucher-Tagen: „−10 % Frühbucher-Rabatt“, unter `discounts.early.minDrones` Drohnen „−10 % Frühbucher-Rabatt ab 150 Drohnen“. **Entscheidung:** Die Punkte stehen jetzt auch unter 150 Drohnen (vorher erst ab 150, mit einer Textzeile ohne Punkt in der Legende). Warum: Die Legende erklärt nur, was zu sehen ist; so sieht man vor der Wahl, welche Termine den Rabatt bringen können, und die Grenze steht direkt am Punkt (Marc: „hättest du mir früher sagen können“). Die Drohnenzahl kommt im Formular ohnehin erst nach dem Datum, ohne Eingabe gilt der Richtwert 200.
- **Zeile unter dem Datumsfeld nur positiv und situativ.** Der Dauersatz „Bucht ihr mindestens sechs Monate im Voraus …“ ist weg (er stand sofort da und störte). Erfüllt der gewählte Termin die Frist: ab 150 Drohnen „−10 % Frühbucher-Rabatt für diesen Termin“ (Textfarbe), darunter „Ab 150 Drohnen gilt für diesen Termin 10 % Frühbucher-Rabatt.“ (grau). Sonst nichts, auch nicht der Saisonaufpreis (der steht im Kalender und im Betrag). Lucide-Icon `info`, nie Orange. Ohne JavaScript gibt es keinen Kalender; dort steht die Bedingung weiter als Satz (`noscript`). Texte in `ui.json` (`contactform.dateDiscount`, `earlyMin`, `earlyLegend`, `earlyLegendMin`, `seasonFee`, `noSeasonFee`, `season.off`), Prozent und Grenze aus dem Preismodell. Das kurze Abzeichen am Betrag bleibt „−10 % Frühbucher“ (`priceBadge`).
- **Höhe, Wischen, iOS, Lage:** siehe `docs/DESIGN.md`, Abschnitt Datum. Kurz: die Höhe folgt den Wochen und gleitet, waagrecht wischen wechselt den Monat, ein zweiter Tipp öffnet auf iOS nicht mehr den System-Datumsdialog, der Kalender sitzt auf dem Desktop mittig zum Feld.
- Prüfen: `node --test --test-concurrency=1 src/scripts/calendar-model.test.mjs src/scripts/contact-show.test.mjs`; Playwright `tests/formular-runde-6.spec.ts -g Kalender`, `tests/double-tap-zoom.spec.ts -g Kalender`, `tests/inquiry.spec.ts -g Reihenfolge`.

Weitere Regeln aus Runde 4 (Marc, 14.12.2026):

- **Indoor** zeigt beim Auswählen den Hinweis „Ab 15.000 € möglich“ (EN „Possible from …“, NL „Mogelijk vanaf …“), im selben Muster wie die Hinweise der variablen Extras (Tippen öffnet und schließt, Escape schließt, per Tastatur erreichbar, `aria-describedby`). Der Betrag kommt aus `show-extras.json` (`indoor.price.amount`), der Text aus `ui.json` (`contactform.extraTip.indoor`); Screenreader hören ihn zusätzlich immer im Label.
- **Keine Auswahl verschiebt die Seite.** Auf der Preisseite ändert eine Paketstufe im Formular über den gemeinsamen Zustand die Paketreiter oberhalb. Deren Karten waren je Stufe verschieden hoch (28–63 px); Chromium gleicht das per Scroll-Anchoring aus, Safari nicht. Behoben an der Wurzel: `data-mtabs-stack` am Reiterbereich (PriceExamples.astro) legt alle Karten per `grid-area: 1 / 1` in dieselbe Zelle, die inaktiven sind `visibility: hidden` (keine Klicks, kein Vorlesen, kein Fokus). Der Bereich ist damit so hoch wie die höchste Karte, in DE/EN/NL von 320 bis 700 px gemessen; kürzere Karten zeigen Luft über dem Knopf (bis ~150 px bei Freie Hand). Zweite Ursache im Formular selbst: Die Preis-Hinweiszeile wird mit zwei Extras nach Aufwand zweizeilig; sie hält auf dem Handy deshalb immer zwei Zeilen Platz (`min-height: 2lh`). Eine Positionshaltung per Skript gibt es nicht mehr. Wächter: „Keine Auswahl im Formular verschiebt die Seite (Handy)“ in `tests/formular-runde-6.spec.ts` (Chromium-Handy ohne Anchoring, WebKit-iPhone) und „Paketreiter gleich hoch bei jeder Stufe“ in `tests/pricing.spec.ts`.

## Paketwechsel

Der Zähler und das Feld `feedbackschleifen` enthalten ausschließlich bestellte Zusatzrunden. Das Paket deckt zunächst 2, 3 bzw. mindestens 4 Runden ab. Ein Wechsel zu mehr Inklusivrunden reduziert die Zusatzbestellung. Ein Wechsel zurück löst keine Bestellung aus. Die Auswahl merkt sich, welche Paketstufe schon angerechnet wurde, bis der Zähler bewusst verändert wird.

Beispiel mit zwei zusätzlichen Runden für Freie Hand. Bei Gemeinsam bleibt eine übrig. Nach einem Wechsel zu Bis ins Detail sind beide abgedeckt und das Formular sendet keine Zusatzrunde. Ab Gemeinsam bleiben Grundstücksfreigabe und komplexe Luftfahrtgenehmigung als angefragte Leistungen erhalten und kosten gemäß `includedFrom` nichts extra.

## Darstellung auf der Preisseite

Die vier Preisbestandteile stehen ohne Icons nebeneinander. Der kurze Upgrade-Hinweis verlinkt auf `#zusaetze`. Die drei Pakete zeigen ihre Leistungen in sechs, sechs und acht Zeilen mit Häkchen. Freie Hand nennt beide Feedbackschritte einzeln. Gemeinsam und Bis ins Detail beziehen die Anzahl für ihren letzten Listenpunkt aus `feedbackLoops`. Vor-Ort-Termin, feste Ansprechperson und Timecode-Sync vor Ort stehen jeweils separat. Der Verlauf der empfohlenen Karte liegt auf der gesamten Rahmenfläche, damit die Unterkante auch bei gebrochenen Kartenhöhen durchgehend bleibt.

Im Logo-Konfigurator unterscheiden sich Herkunft und Motivtyp. Eisenhüttenstadt und Stadt Nieheim stammen aus Shows und sind auch im Städtefilter auffindbar. Die übrigen veröffentlichten Wappen gehören unter „Beispiele · Städte & Länder“. Die Anzeigegruppe bestimmt die Überschrift und Reihenfolge, der Filter nur die Auswahl.

Die Gruppierung und Preise lassen sich mit `node --test --test-concurrency=1 src/scripts/logo-showcase.test.mjs src/scripts/contact-show.test.mjs scripts/price-model.test.mjs` prüfen. Die zugehörigen Darstellungsprüfungen stehen in `tests/pricing.spec.ts` und `tests/show-configurator.spec.ts`.
