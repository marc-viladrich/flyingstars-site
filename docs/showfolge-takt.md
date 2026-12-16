# Showfolge: Takt und Standzeit

Die Showfolge oben in einer Fallstudie (`src/scripts/show-sequence.js`, paced) spielt echte Showausschnitte gerafft. Das
Zeitmodell steht in `src/scripts/show-sequence-time.mjs`. Einzelne Ausschnitte (excerpt) laufen im alten Tempo mit
`holds`. Die [Geschichte darunter](case-formationswechsel.md) nutzt seit dem 16.12.2026 die erkannten Standzeiten
für den Einstieg und überspringt Wolken mit der Lichtwelle des Highlight-Reels.

## Regel (Marc, 09.12.2026)

> „Bei den single post Referenzen fällt mir auf, dass das 1,5 Sekunden pro Motiv … viel zu schnell sind. … Vielleicht
> können wir sagen, dass jedes Motiv etwa 1,5 Sekunden bekommt, nachdem es fertig geformt wurde und nicht mehr in
> Wolken-transition ist.“

- Jeder Ausschnitt wird in Abschnitte geteilt: `dark` (dunkel, gedimmte Wolke, `scene.gaps`), `still` (Motiv steht),
  `move` (Motiv bewegt sich). Höchstdauer in Echtzeit je Abschnitt: 0,8 / 1,3 / 2,2 s (`PACE_CAPS`, seit 07.12.).
- Neu: Ein `still`-Abschnitt trägt eine **Standzeit** `stand: [f, e]`. Ab `f` ist das Motiv fertig geformt (leuchtende
  Drohnen höchstens 0,004 Bildbreiten je Sekunde, Helligkeit mindestens 85 % des Plateaus), ab `e` beginnt das Auflösen
  (Motiv bewegt sich oder wird dunkler als 60 % des Plateaus bzw. der Helligkeit bei `f`). Die Standzeit dauert genau
  **1,5 s** Echtzeit, auch wenn das langsamer ist als das natürliche Tempo. Anflug `[a, f]` und Auflösen `[e, b]` laufen
  im bisherigen Tempo des Abschnitts weiter, ebenso alle `dark`- und `move`-Abschnitte.
- Keine Standzeit bekommen: Ruhepunkte zwischen zwei Bewegungen (Schwingen, Bokkenrijders b14), Abschnitte, in denen das
  Motiv nie zugleich steht und voll leuchtet (pulsierender Schriftzug Böllerciao d13, wehende Flagge E.ON e04), Stücke
  unter 1 Ausschnittsekunde (vor einer Bewegung 2 s). Sie laufen wie bisher.
- Player: Eine Überblendung zur nächsten Szene beginnt nicht vor dem Ende der letzten Standzeit (vorher lag sie bei
  Szenen ohne dunkles Ende 1,1 s über dem stehenden Motiv, z. B. Bokkenrijders b09/b19: 0,02 s sichtbar). Die neue Szene
  läuft während der Überblendung höchstens bis zum Beginn ihrer Standzeit. Ein Bild überspringt nie den Beginn einer
  Standzeit, und in die Standzeit hinein bremst das Tempo ohne Nachlauf (die Drohnen stehen dort schon).

## Einstellungen

| Feld | Wirkung in der Show oben |
|---|---|
| `scene.stand`, `index.stand` (neu, Sekunden) | Standzeit dieser Szene bzw. Show statt 1,5 s. Gesetzt seit Runde 09.12. (siehe unten): Essen f02-2/f04/f05, Böllerciao d03, Hochzeit h10/h10-2/h13. |
| Tempo-Knopf 0,5× / 2× | skaliert auch die Standzeit (3 s / 0,75 s). |
| `index.speed`, `index.gapSpeed`, `scene.speed`, `scene.slow`, `scene.gaps` | unverändert: bestimmen Anflug, Wolke und Bewegung. |
| `scene.lightPace` (neu, 09.12.2026) | Lichtuhr: `[[a, b, skip], …]` in Ausschnittzeit. Im Fenster läuft nur das Licht um (b − a − skip) / (b − a) langsamer, bei b springt es um `skip` (ganze Takte bzw. Pulse, damit das Muster gleich aussieht) und läuft danach wieder mit. Positionen, Abschnitte und Standzeiten bleiben unverändert (paceSegments rechnet mit den Originalfarben). Nur Show oben, nicht Geschichte/Ausschnitt. Gesetzt: Extraschicht u01, Triple Z f07/f07-2 (Blitz-Treffer, siehe unten). |
| `scene.holds` | gelten in einer Standzeit nicht mehr (sie stammen aus dem Tempo der Geschichte). Außerhalb unverändert. |

Holds, die bisher die Standzeit in der Show oben verkürzt haben und jetzt von den 1,5 s ersetzt werden: Böllerciao d01
`[28,42,1.4]`, d09 `[2,19,1.5]`; Frühlingsfest Essen f01 `[24,35,0.65]`; Ruhrorter Hafenfest r03 `[48,50,0.28]` (Ende der
Beschleunigungsrampe), r04 `[22,36,1.45]`. Böllerciao d13 `[6,14,1.35]` wirkt weiter (keine Standzeit). In der Geschichte
gelten die Holds innerhalb der hellen Passagen. Kurze Einstellungen bleiben dort mindestens drei Sekunden sichtbar.

## Messen

```sh
node tools/showfolge-takt/messen.mjs bokkenrijders eon-hamburg              # je Motiv Aufbau / Steht / Auflösen / Wolke
git show <ref>:src/scripts/show-sequence-time.mjs > /tmp/alt.mjs
node tools/showfolge-takt/vergleich.mjs /tmp/alt.mjs bokkenrijders          # Vorher/Nachher als Markdown-Tabelle
node tools/showfolge-takt/aufnahme.mjs out.webm eon-hamburg 28 http://localhost:4602   # Aufnahme ab Seitenaufruf
```

`messen.mjs` bildet `step()` des Players nach (Glättung, Überblendung, nahtlose Anschlüsse). Eine Gegenprobe im Browser
(Kartenfortschritt `--p` von Bokkenrijders, `aufnahme.mjs` schreibt ihn als `.karten.json`) stimmt auf ±0,2 s mit dem
Modell überein. Die Aufnahme komponiert den WebGL-Canvas jedes Bild auf Schwarz (kein `captureStream` auf dem
WebGL-Canvas, Learned Rule 48 im Hub).

Wo gerechnet wird: Die Abschnitte und Standzeiten (`paceSegments`, `src/scripts/show-sequence-pace.mjs`) berechnet der
Decoder-Worker (`show-clip-worker.js`) beim Entpacken mit `scene.gaps` und liefert sie als `clip.pace` mit; der
Frame-Callback des Players liest sie nur. Vorher lief die Analyse beim ersten Bild jedes Ausschnitts im Frame-Callback
(E.ON bei Chromium 6× CPU bis 80 ms in einem Bild). Ohne Worker rechnet der Ausweichweg im Decoder, ebenfalls vor der
Übergabe. Ruckeln messen: `node tools/showfolge-takt/ruckeln.mjs [--dist <Build>] [--cpu 6] [--engine webkit --headed]`
(LoAF, rAF-Lücken, Median aus 3 Läufen à 30 s), `--profile` ordnet lange Frame-Callbacks Funktionen zu.

Wächter: `src/scripts/show-sequence-time.test.mjs` (jede Standzeit 1,5 s, jedes Motiv steht über die Player-Uhr
≥ 1,4 s ohne Überblendung, Aufbau und Auflösen wie vorher, alle Showfolgen).

## Messung 09.12.2026

| Show | Motive | Steht vorher | Steht nachher | Umlauf vorher → nachher (s) |
|---|---|---|---|---|
| boellerciao | 15 | 0,42–1,32 | 1,50–1,57 | 34,1 → 41,4 |
| bokkenrijders | 13 | 0,00–1,22 | 1,50–1,52 | 31,4 → 45,2 |
| eon-hamburg | 17 | 0,13–1,28 | 1,50–1,60 | 36,5 → 51,5 |
| extraschicht-duisburg | 16 | 0,23–1,37 | 1,50–1,60 | 41,5 → 52,6 |
| fruehlingsfest-essen | 32 | 0,00–1,40 | 1,50–1,60 | 81,2 → 102,0 |
| fruehlingsshow-triple-z | 35 | 0,00–1,30 | 1,50–1,53 | 65,3 → 105,2 |
| heiratsantrag-hugenpoet | 7 | 0,00–0,15 | 1,50–1,52 | 13,9 → 24,3 |
| hochzeit-recklinghausen | 15 | 0,00–0,58 | 1,50–1,52 | 22,0 → 45,0 |
| kein-bock-auf-nazis | 39 | 0,10–1,33 | 1,50–1,58 | 46,1 → 84,4 |
| nfl | 21 | 0,00–1,33 | 1,50–1,57 | 32,1 → 53,6 |
| ruhrorter-hafenfest | 20 | 0,10–1,33 | 1,50–1,60 | 38,5 → 55,9 |
| statia-oranjestad | 18 | 0,00–1,37 | 1,50–1,57 | 41,4 → 52,9 |

„Steht“ = Echtzeit, in der das fertig geformte Motiv ohne Überblendung zu sehen ist. 0,00 heißt: Die Überblendung lag
über der ganzen Standzeit. Einzeltabellen für vier Shows (Aufbau, Steht, Auflösen, Wolke je Motiv; „–“ = vorher nie
ohne Überblendung sichtbar):

### bokkenrijders

Umlauf (erstes Motiv bis erstes Motiv): **31,38 s → 45,18 s**

| Szene | Stand (Ausschnitt-s) | Aufbau vorher → nachher | Steht vorher → nachher | Auflösen vorher → nachher | Wolke/Überblendung vorher → nachher |
|---|---|---|---|---|---|
| b01 | 16–26.4 | 0,25 → 0,25 | 1,00 → 1,50 | 0,67 → 0,77 | 0,00 → 0,00 |
| b01 | 30.4–31.8 | 0,67 → 0,77 | 0,27 → 1,52 | 0,00 → 0,00 | 0,85 → 0,90 |
| b01 | 39.4–43.4 | 0,43 → 0,45 | 0,90 → 1,52 | 0,22 → 0,27 | 0,32 → 0,32 |
| b02 | 17.2–23.7 | – → 0,52 | – → 1,50 | – → 0,00 | – → 1,12 |
| b04 | 0.4–8.6 | 0,00 → 0,00 | 0,20 → 1,50 | 0,00 → 0,00 | 0,00 → 0,00 |
| b04 | 8.6–16.2 | 0,00 → 0,00 | 1,22 → 1,50 | 0,07 → 0,08 | 0,00 → 0,00 |
| b04 | 16.6–19 | 0,07 → 0,08 | 0,78 → 1,50 | 0,13 → 0,17 | 0,00 → 0,00 |
| b04 | 19.4–23.6 | 0,13 → 0,17 | 1,10 → 1,50 | 0,10 → 0,13 | 1,23 → 1,23 |
| b07 | 7.6–22 | 0,00 → 0,00 | 0,63 → 1,50 | 0,00 → 0,02 | 1,12 → 1,12 |
| b09 | 9–25 | 0,00 → 0,00 | 0,02 → 1,52 | 0,00 → 0,00 | 1,12 → 1,12 |
| b09-2 | 6.4–9 | 0,00 → 0,00 | 0,02 → 1,52 | 0,00 → 0,10 | 1,12 → 1,13 |
| b13 | 12.2–14.8 | 0,25 → 0,25 | 0,50 → 1,52 | 0,22 → 0,30 | 1,08 → 1,08 |
| b19 | 0.2–7.2 | 0,00 → 0,00 | 0,02 → 1,52 | 0,00 → 0,00 | 1,12 → 1,12 |

### eon-hamburg

Umlauf (erstes Motiv bis erstes Motiv): **36,48 s → 51,55 s**

| Szene | Stand (Ausschnitt-s) | Aufbau vorher → nachher | Steht vorher → nachher | Auflösen vorher → nachher | Wolke/Überblendung vorher → nachher |
|---|---|---|---|---|---|
| e01 | 11.4–31 | 0,03 → 0,03 | 1,27 → 1,52 | 0,02 → 0,00 | 0,00 → 0,00 |
| e01 | 31.2–33.2 | 0,02 → 0,00 | 0,22 → 1,50 | 0,10 → 0,22 | 0,92 → 0,92 |
| e02a | 5–16 | 0,20 → 0,20 | 0,83 → 1,52 | 0,00 → 0,00 | 0,20 → 0,32 |
| e02 | 9.6–12.6 | 2,62 → 2,67 | 0,85 → 1,52 | 0,00 → 0,00 | 0,00 → 0,00 |
| e02 | 12.6–14.4 | 0,00 → 0,00 | 0,65 → 1,52 | 0,25 → 0,28 | 1,05 → 1,05 |
| e03 | 19.2–40.6 | 3,92 → 3,93 | 0,87 → 1,50 | 0,02 → 0,02 | 0,73 → 0,82 |
| e04 | 19.2–21 | 1,30 → 1,28 | 0,25 → 1,52 | 0,25 → 0,37 | 1,43 → 1,43 |
| e05 | 19.8–21 | 4,38 → 4,40 | 0,40 → 1,52 | 0,63 → 0,70 | 1,00 → 1,00 |
| e06 | 2.8–19 | 0,03 → 0,05 | 1,22 → 1,52 | 0,02 → 0,02 | 0,00 → 0,00 |
| e06 | 19.2–20.8 | 0,02 → 0,02 | 0,27 → 1,52 | 0,27 → 0,38 | 0,90 → 0,90 |
| e07 | 1.4–20.6 | 0,07 → 0,07 | 1,18 → 1,50 | 0,02 → 0,03 | 0,00 → 0,00 |
| e07 | 20.8–22.2 | 0,02 → 0,03 | 0,15 → 1,52 | 0,10 → 0,22 | 0,93 → 0,93 |
| e08 | 1.8–7 | 0,00 → 0,02 | 0,13 → 1,50 | 0,00 → 0,00 | 0,00 → 0,00 |
| e08 | 7–33.4 | 0,00 → 0,00 | 1,27 → 1,60 | 0,05 → 0,05 | 0,00 → 0,00 |
| e08 | 34.2–37.8 | 0,05 → 0,05 | 0,60 → 1,52 | 0,20 → 0,23 | 1,13 → 1,15 |
| e09 | 4–37 | 0,08 → 0,08 | 1,28 → 1,53 | 0,02 → 0,02 | 0,85 → 0,87 |
| e10 | 0–53 | 0,00 → 0,00 | 0,25 → 1,52 | 0,00 → 0,00 | 1,12 → 1,12 |

### fruehlingsfest-essen

Umlauf (erstes Motiv bis erstes Motiv): **81,23 s → 102,00 s**

| Szene | Stand (Ausschnitt-s) | Aufbau vorher → nachher | Steht vorher → nachher | Auflösen vorher → nachher | Wolke/Überblendung vorher → nachher |
|---|---|---|---|---|---|
| f01 | 9.2–14 | 0,05 → 0,05 | 1,03 → 1,52 | 2,47 → 2,48 | 0,00 → 0,00 |
| f01 | 26.6–35.4 | 2,47 → 2,48 | 0,53 → 1,50 | 0,03 → 0,07 | 0,98 → 1,27 |
| f02 | 20–22.6 | 0,00 → 0,00 | 0,83 → 1,50 | 0,00 → 0,00 | 0,00 → 0,00 |
| f02 | 22.6–25.4 | 0,00 → 0,00 | 0,88 → 1,52 | 0,00 → 0,00 | 0,00 → 0,00 |
| f02 | 25.4–27.6 | 0,00 → 0,00 | 0,77 → 1,50 | 0,00 → 0,00 | 0,00 → 0,00 |
| f02 | 27.6–28.8 | 0,00 → 0,00 | 0,77 → 1,52 | 1,67 → 1,70 | 0,00 → 0,00 |
| f02 | 33–39.6 | 1,67 → 1,70 | 1,02 → 1,52 | 0,03 → 0,03 | 0,00 → 0,00 |
| f02 | 39.8–48 | 0,03 → 0,03 | 1,30 → 1,52 | 0,00 → 0,00 | 0,38 → 0,43 |
| f02 | 49.4–61.6 | 0,00 → 0,00 | 1,38 → 1,58 | 4,45 → 4,52 | 1,43 → 1,43 |
| f03 | 5.2–19.2 | 0,03 → 0,02 | 1,32 → 1,53 | 0,00 → 0,00 | 0,88 → 0,98 |
| f03b | 4–6.4 | 0,10 → 0,10 | 0,88 → 1,52 | 3,07 → 3,12 | 0,82 → 0,82 |
| f03b | 13–14 | 0,12 → 0,12 | 0,67 → 1,52 | 0,40 → 0,47 | 0,00 → 0,00 |
| f03b | 14.6–16 | 0,40 → 0,47 | 0,93 → 1,50 | 3,07 → 3,12 | 0,00 → 0,00 |
| f03b | 20.6–23 | 3,07 → 3,12 | 1,32 → 1,52 | 0,00 → 0,00 | 0,00 → 0,00 |
| f03b | 23–25.8 | 0,00 → 0,00 | 1,23 → 1,52 | 0,10 → 0,10 | 1,25 → 1,25 |
| f04 | 3–16.6 | 0,00 → 0,00 | 0,95 → 1,50 | 0,05 → 0,05 | 0,00 → 0,00 |
| f04 | 17–19 | 0,05 → 0,05 | 0,43 → 1,52 | 0,43 → 0,47 | 0,00 → 0,00 |
| f04 | 21–26.2 | 0,43 → 0,47 | 0,47 → 1,52 | 0,78 → 0,87 | 0,00 → 0,00 |
| f05 | 0.8–4.6 | 0,78 → 0,87 | 0,88 → 1,50 | 0,10 → 0,13 | 0,00 → 0,00 |
| f05 | 5–10 | 0,10 → 0,13 | 1,30 → 1,52 | 3,45 → 3,45 | 1,17 → 1,17 |
| f08 | 0–1.6 | – → 0,00 | – → 1,52 | – → 0,28 | – → 0,00 |
| f08 | 2–3.6 | 0,22 → 0,28 | 0,95 → 1,50 | 0,23 → 0,28 | 0,00 → 0,00 |
| f08 | 4–6.8 | 0,23 → 0,28 | 1,18 → 1,52 | 0,35 → 0,40 | 0,00 → 0,00 |
| f08 | 7.6–8.8 | 0,35 → 0,40 | 0,77 → 1,50 | 0,40 → 0,45 | 0,00 → 0,00 |
| f08 | 9.4–10.4 | 0,40 → 0,45 | 0,67 → 1,52 | 0,00 → 0,00 | 0,00 → 0,00 |
| f08 | 10.4–11.4 | 0,00 → 0,00 | 0,67 → 1,52 | 0,00 → 0,00 | 0,00 → 0,00 |
| f08 | 11.4–16 | 0,00 → 0,00 | 1,37 → 1,60 | 3,03 → 3,07 | 1,75 → 1,75 |
| f09 | 11.6–16.6 | 0,20 → 0,20 | 0,92 → 1,50 | 9,87 → 9,90 | 1,13 → 1,13 |
| f11 | 10.2–11.6 | 0,57 → 0,57 | 0,40 → 1,50 | 0,00 → 0,00 | 0,00 → 0,00 |
| f11 | 11.6–13.6 | 0,00 → 0,00 | 1,15 → 1,55 | 0,00 → 0,00 | 0,00 → 0,00 |
| f11 | 13.6–23.4 | 0,00 → 0,00 | 1,40 → 1,60 | 0,00 → 0,00 | 0,00 → 0,00 |
| f11 | 23.4–36 | 0,00 → 0,00 | 0,73 → 1,53 | 0,00 → 0,00 | 1,12 → 1,12 |

### boellerciao

Umlauf (erstes Motiv bis erstes Motiv): **34,13 s → 41,40 s**

| Szene | Stand (Ausschnitt-s) | Aufbau vorher → nachher | Steht vorher → nachher | Auflösen vorher → nachher | Wolke/Überblendung vorher → nachher |
|---|---|---|---|---|---|
| d01 | 15.6–31.4 | 0,08 → 0,08 | 1,17 → 1,52 | 0,00 → 0,00 | 0,00 → 0,00 |
| d01 | 31.4–41.8 | 0,00 → 0,00 | 1,00 → 1,52 | 0,07 → 0,07 | 0,92 → 0,95 |
| d02 | 1.8–18.2 | 0,07 → 0,07 | 1,20 → 1,50 | 0,03 → 0,05 | 1,53 → 1,53 |
| d03 | 8.4–29.4 | 0,15 → 0,15 | 1,20 → 1,50 | 0,02 → 0,02 | 1,17 → 1,18 |
| d04 | 6.2–22 | 0,25 → 0,27 | 1,27 → 1,52 | 0,10 → 0,13 | 0,00 → 0,00 |
| d04 | 23–24.6 | 0,10 → 0,13 | 0,42 → 1,52 | 0,22 → 0,28 | 1,22 → 1,23 |
| d05 | 26–38 | 0,10 → 0,08 | 0,98 → 1,52 | 0,00 → 0,00 | 0,00 → 0,00 |
| d06 | 0–18.4 | 0,00 → 0,00 | 1,32 → 1,55 | 0,02 → 0,02 | 1,13 → 1,18 |
| d07 | 4.4–22 | 0,25 → 0,25 | 1,12 → 1,52 | 0,00 → 0,00 | 0,82 → 0,83 |
| d08 | 1.6–17 | 0,08 → 0,10 | 1,17 → 1,50 | 0,00 → 0,00 | 0,87 → 0,88 |
| d09 | 1.6–7.4 | 0,07 → 0,07 | 0,42 → 1,50 | 0,00 → 0,00 | 0,00 → 0,00 |
| d09 | 7.4–20 | 0,00 → 0,00 | 1,12 → 1,57 | 0,05 → 0,07 | 1,62 → 1,63 |
| d10 | 15.6–35.6 | 0,27 → 0,27 | 1,07 → 1,52 | 0,00 → 0,00 | 0,80 → 0,83 |
| d11 | 0.8–19.4 | 0,03 → 0,05 | 1,22 → 1,50 | 0,02 → 0,03 | 0,82 → 0,83 |
| d12 | 1.4–39 | 0,07 → 0,07 | 1,28 → 1,52 | 0,00 → 0,00 | 1,17 → 1,22 |

## Runde 09.12.2026: Lichtanimationen in stehenden Motiven, Blitz-Wächter

Ursache aller drei Rückmeldungen (Marc): Eine Standzeit presst jede Lichtanimation eines stehenden Motivs in 1,5 s.
Lange Lichtfolgen (Laufschrift 14 s, Farbwechsel, Pyramide 14 s, Turmstrahl 21 s) liefen dadurch 9- bis 14-mal so
schnell wie in der Show. Bewegte Motive ohne Standzeit (Hochzeitsringe, 7 s Drehung) begrenzt der Takt auf 2,2 s je
Bewegung; die Ringe waren deshalb nur in den Überblendungen zu sehen.

Behoben wird das in den Daten und im Index, nicht im Player:

- **Schnitt** (`cutOut` im Archivplan, Hub `38-showarchiv-showfolgen/archiv-export.py`): Wiederholungen einer
  Lichtfolge fallen heraus. Nur dort, wo alle leuchtenden Drohnen stehen, sonst springen sie an der Naht (geprüft mit
  `41-showfolgen-feedback-2026-12-09/b/analyse/stillstand.py` und `naehte.py`). `boxFrom` behält den Motivrahmen des
  ungeschnittenen Fensters, damit Kamera und Motivgröße gleich bleiben.
- **Lichtfenster** (`lightWindow`): Böllerciao-Turm, der Strahl leuchtet einmal je Richtung (links, Mitte, rechts, je
  0,25 s im Original), danach steht der Turm ohne Strahl; alle übrigen Lichter wie im Original.
- **`colFps`**: Farbrate eines Ausschnitts (Laufschrift Essen f03: 24 statt 8 Bilder je s, eine LED-Spalte je Bild; die
  Szene ist seit dem Abend des 09.12. entfernt, siehe unten).
- **`scene.stand`**: die Standzeit dieser Szene in Sekunden, so dass die Lichtfolge ruhig läuft (Laufschrift ×0,6,
  Pyramide und Feuerring ×1,1–2,1).
- **Teilstücke** (`part: true`, `from` = `to` des Vorgängers): ein Motiv als direkt anschließende Ausschnitte. Jeder hat
  eigene Abschnitte und eigene Standzeit (Ringauge Essen f02 → f02/f02-2, Tauben und Feuerwerk der Hochzeit) bzw. läuft
  in Bewegungen ≤ 2,2 s im Originaltempo (Ringe, Solitär, Blüten). Katalog-Exporter: `parts: [[von, bis, {Indexfelder}]]`
  in `scripts/showfolge-katalog.mjs`; Rahmen, Verstärkung und Spuren kommen aus einem gemeinsamen Ausschnitt, die Naht
  ist unsichtbar. Archivplan: zwei Szenen mit `boxFrom` auf das ungeteilte Fenster. Nebenwirkung: Das gepackte Format
  (v2) wählt seine Farbpalette je Ausschnitt; im ersten Teil des Ringauges teilen sich dadurch drei Standzeiten feiner
  (f02 20–28,6 s: 1,05/0,67/1,16-fach statt 1,7–1,9-fach).
- **`mirror`** (Katalog-Exporter): gespiegelte Kopie eines Archivausschnitts mit eigenen Spuren und demselben
  Lichttakt (zwei Tauben, Schnabel zu Schnabel; im Archiv gibt es nur eine).

Alle neuen Felder sind optional; ohne sie erzeugen beide Exporter bytegleiche Dateien wie vorher (geprüft an Hochzeit
Recklinghausen, Heiratsantrag Hugenpoet, Essen f01/f05, Böllerciao d02/d03).

### Blitz-Wächter

`tools/showfolge-takt/blitz.mjs` (Test: `src/scripts/show-sequence-flash.test.mjs`) spielt jede Showfolge über die
Player-Uhr ab und zählt Blitze nach WCAG 2.3.1: Das Motiv wird in 2 × 2 Felder geteilt. Ein Wechsel ist eine Änderung
der Leuchtdichte eines Felds um mindestens 40 % seines hellsten Zustands in dieser Szene (gegenläufig zum vorigen) oder
ein großer Farbwechsel. Treffer: Felder mit mehr als der Hälfte des Lichts haben in einer Sekunde mehr als drei Blitze.
Laufschrift, Drehung und Funkeln einzelner Drohnen sind keine Blitze. Im Originaltempo hat keine Show einen Treffer;
alle Treffer entstehen durch die Raffung.

```sh
node tools/showfolge-takt/blitz.mjs                    # alle Showfolgen
node tools/showfolge-takt/blitz.mjs fruehlingsfest-essen
```

Stand 09.12.2026 ohne Treffer bis auf `extraschicht-duisburg` u01 und `fruehlingsshow-triple-z` f07, f07-2 (nicht Teil
dieser Runde, Entscheidung bei Marc). Der Test lässt nur diese bekannten Treffer zu; jeder neue lässt ihn scheitern.
Der Tempo-Knopf 2× verdoppelt alle Blitzraten und wird nicht geprüft.

## Runde 09.12.2026 abends

**Essen ohne Laufschrift.** Marc: „Ne fuck it, dann lass uns die Szene einfach komplett rausnehmen, lohnt sich nicht.“
Szene f03 ist aus `showfolge.json`, den Daten (`f03.fsb`, `.fsb.br`, `.webp`), der Setlist (DE/EN/NL, Übersetzungsnachweise
neu gestempelt) und dem Archivplan entfernt (Hub `41-showfolgen-feedback-2026-12-09/b/plaene/bauen.py`: `"f03": {"drop":
true}`; der gemeinsame Rahmen `frameWindows` behält ihr Fenster, damit die übrigen Ausschnitte bytegleich bleiben). f02-2
und f03b schließen nicht mehr aneinander an und werden wie andere nicht benachbarte Szenen über die Wolke überblendet
(1,1 s, f02-2 erlischt in seiner dunklen Lücke, f03b blendet aus dem Dunkel auf). Alle übrigen Motive messen gleich,
Umlauf 143,2 → 117,2 s.

**Blitz-Treffer Extraschicht u01, Triple Z f07/f07-2: noch offen.** Marc: „nur das Blinken verlangsamen, die Bewegung der
Drohnen bleibt gleich“. Beide sind Lichtpulse im Takt der Musik (u01 128 BPM, ein Takt = 15 Farbbilder; f07 etwa 2 Hz),
die Standzeit rafft sie 2,5- bis 5,5-fach. Ein langsameres Licht nur in den Daten (Farbbilder gestreckt, Sprung um ganze
Takte, Positionen bytegleich) beseitigt alle Treffer, ändert aber den Takt: `paceSegments` leitet Abschnitte und
Standzeiten aus denselben Farbdaten ab (Helligkeit je 0,2 s, Farbsprünge, welche Drohnen leuchten), u01 zerfiel in 12
Abschnitte. Das braucht eine Änderung im Player (Lichtuhr je Szene neben der Ausschnittzeit); Prototyp und Befund im Hub
unter `41-showfolgen-feedback-2026-12-09/c/`. Bis dahin bleiben die beiden Shows in der Ausnahmeliste des Blitz-Tests.


## Lichtuhr (09.12.2026)

Marc zu Extraschicht u01 und Triple Z f07/f07-2: „nur das Blinken verlangsamen, die Bewegung der Drohnen bleibt gleich“.
In den Daten lässt sich das Licht nicht verlangsamen, ohne den Takt zu ändern: paceSegments liest Abschnitte und
Standzeiten aus denselben Farbdaten (gestrecktes Licht = neue Motive mit eigener Standzeit, u01 4 → 15 Abschnitte). Deshalb
hat der Player eine zweite Uhr fürs Licht: `createTrackSampler(...)(t, j, out, gain, soft, tc)` nimmt die Farben aus `tc`,
die Positionen aus `t`; `tc = lightAt(scene.lightPace, t)` (`show-sequence-time.mjs`), auch in `tools/showfolge-takt/blitz.mjs`.

| Szene | lightPace | Licht im Fenster | Blitz vorher → nachher |
|---|---|---|---|
| u01 | `[[3.25,5.375,1],[5.625,13.75,7],[16.875,29.25,11.25]]` | 0,53× / 0,14× / 0,09× der Ausschnittzeit | 84 % / 12 je s → 0 % / 3 je s |
| f07 | `[[3.75,9.25,4]]` | 0,27× | 100 % / 5 je s → 27 % / 3 je s |
| f07-2 | `[[0,3.75,2.5]]` | 0,33× | 53 % / 5 je s → 0 % / 2 je s |

Prüfung: Fensterenden springen höchstens so stark wie ein gewöhnlicher Bildschritt der Szene (Farbdifferenz je Drohne
unter dem 95-%-Wert); das vorgeschlagene Zusatzfenster u01 `[5.375,5.625,0.25]` ist entfallen, es hielt das Licht
4 Bilder an und sprang dann zu Beginn der zweiten Standzeit stärker als jeder Schritt im Original. `messen.mjs` ist für
alle Shows bytegleich, die Positionen je Player-Bild sind gleich (Differenz 0). Wächter: `show-sequence-flash.test.mjs`
ohne Ausnahmeliste, `show-sequence-time.test.mjs` (Lichtuhr ändert den Takt nicht), `scripts/show-data.test.mjs`.
Exportpläne im Hub: `38-showarchiv…/duisburg/szenen.json` (u01), `31-…/showfolge-export.py` (`light_pace`).

## Bildausschnitte der Kurzfassungen am 15.12.2026

Die Kamerarahmen der vollständigen Show lassen in zwei Ausschnitten zu wenig Platz am oberen Bildrand.
Für den Kolibri bei Triple Z (`f09`) und die Kuh mit UFO beim Frühlingsfest Essen (`f01`) setzt
`highlightFrames` in `src/content/show-reels.mjs` einen festen Rahmen über die gesamte Einstellung.
Dabei muss die Kuh schon vor dem Abheben vollständig sichtbar sein. Die lange Show bleibt unverändert.
Nach einer Kameraänderung die betroffenen `teaser.fsb` und `teaser.fsb.br` über
`buildShowTeaser(slug)` in `tools/referenzen-teaser/generate.mjs` neu erzeugen.

Das SVG-Standbild rahmt den gewählten Moment separat über `src/lib/reference-poster.mjs`.
Im Konfigurator verschiebt `buildSequence` nur den Rahmen (`fitPts`) des einzelnen Kolibris.
Die Geschichte mit der Blüte hat einen eigenen Bildaufbau.

```sh
FLYINGSTARS_UNIT_CONCURRENCY=1 taskpolicy -b /opt/homebrew/bin/node --test --test-concurrency=1 src/scripts/reference-teaser-framing.test.mjs src/scripts/scenes/show-references.test.mjs
```
