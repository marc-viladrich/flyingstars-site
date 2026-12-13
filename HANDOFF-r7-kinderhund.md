# Übergabe Paket 10 · kinderhund (Runde 7, 13.12.2026)

Branch `hetzner/r7-kinderhund`, Worktree `/home/marc/code/fs-r7-kinderhund`, Ausgangsstand `d7c79c2e`.

## Szene

- Es geht um die Szene „Kinder und Hunde willkommen“ auf der Hochzeitsseite (`scene: chopper-play` in `src/content/pages/*drohnenshow-hochzeit.yaml`).
  - Komponente: `src/components/Chopper.astro`
  - Ablauf und Choreografie: `src/scripts/effects/chopper-moods.js` (`playScene`)
  - Figuren: `src/scripts/effects/chopper-play.js`
  - Renderer: `effects/swarm.js` (2D-Canvas)
  - 709 Drohnen
- **Kein echtes Kundenmotiv.** Die Szene ist eine eigene Zeichnung mit Chopper, dem Bürohund, und stammt nicht aus den Katalog- oder Showdaten von FlyingStars (`catalog-motifs.json` oder `public/media/katalog/` enthalten nichts davon). Deshalb ist sie an Ort und Stelle ersetzt. Das Original liegt in der Git-Historie (`d7c79c2e`).
- Chopper auf der 404-Seite, der Danke-Seite und der Team-Seite (`chopper.js`, Stimmung `happy`) ist **unverändert**.

## Designentscheidungen

- **Neues Kit `src/scripts/effects/rig2d.js`**: das Phönix-/Rentier-Paradigma für den flachen Renderer.
  - **Volumen**: Ellipse, konische Kapsel, Kette und Umrissfläche (`blob`) als Signed Distance. Sie sind glatt vereinigt.
  - **Konturen**:
    - Silhouette per Marching Squares im Schmalband.
    - Ebenen verdecken darunterliegende Linien.
    - Binnenlinien leuchten ruhiger (0,4–0,75 über `sw.wt`). Nur die Augen haben einen hellen Kern (1,3).
  - **Skelett**: Linear Blend Skinning mit höchstens 3 Knochen je Drohne.
- **Kinder**
  - Mädchen mit Bob, Schleife, A-Linien-Kleid, Puffärmeln, Falten und Kragen.
  - Junge mit Wirbel, T-Shirt mit Ärmeln, Shorts mit Bund.
  - Beine mit Knie und Wade.
  - Knochen: Becken, Brust, Kopf, Haarspitzen bzw. Wirbel, Rock, Ober- und Unterarm. Die Beine sind Streckknochen (`reach`) zum stehenden Fuß.
- **Chopper als Dackel**
  - Tiefe Brust, Kruppe, Hals, Schädel mit Schnauze, Schlappohr, Propellermütze, Halsband mit Marke.
  - Abgewandte Läufe und Rute liegen hinter dem Leib.
  - Knochen: Rute in 3 Gliedern, Ohr in 2 Gliedern, 4 Läufe in 2 Gliedern. Gestaucht wird über einem eigenen Bodenknochen.
- **Ablauf** (Grundstruktur bleibt): Wurf, Fang, Ball zurück, Wende als lebendige Wolke, dann Frisbee. Neu:
  - Gewicht verlagern.
  - Wurf mit dem ganzen Körper.
  - Winken mit dem Ellbogen.
  - Hüpfen und Jubel mit beiden Armen.
  - Haare, Rock und Wirbel schwingen verzögert nach (aus der eigenen Bewegung zu einem früheren Zeitpunkt, damit die Schleife nahtlos bleibt).
  - Chopper duckt sich, der Propeller dreht hoch und er hebt ab. In der Luft paddeln die Läufe und die Ohren wehen. Er fängt in der Luft und landet federnd. Die Rute wedelt als Welle.
- Szenen-API (`chopperMood`, `MOOD_COUNT`, `PLAY_SCALE`, `PLAY_BOX`, `playScale`), Drohnenzahl 709 und Index-Reihenfolge (Hund 226, Mädchen 226, Junge 228, Ball 13, Frisbee 16) sind unverändert.
- Das Alt-Label `chopper.playLabel` (DE/EN/NL) lautet jetzt „hebt mit seinem Propeller ab … winkt“. `contact-php-data.mjs` ist gelaufen.
- Das noscript-Standbild `public/media/chopper/play.webp` ist neu aufgenommen: reduzierte Bewegung, `toDataURL`, 1200×675.

## Stand

Fertig sind Umsetzung, 4 Iterationen mit Kontaktbogen, ein neuer Wächter, Doku (`docs/chopper-spielszene.md`) und das Standbild.

## Prüfungen

| Prüfung | Ergebnis |
|---|---|
| `node --test scripts/chopper-play.test.mjs src/scripts/effects/*.test.mjs` | 34/34 grün. Der bestehende Test `chopper-play.test.mjs` ist **unverändert**. Neu ist `src/scripts/effects/chopper-rig.test.mjs` (4 Tests). |
| `npm run check` | 0 Fehler, 0 Warnungen |
| `npm run build` | 150 Seiten, Complete |
| `scripts/show-counts.test.mjs` | 7/7 grün |
| `scripts/show-clouds.test.mjs` | 5/5 grün |
| `scripts/show-finte.test.mjs` | **nicht grün, ungeklärt**: Abbruch nach 1313 s ohne einzelnen fehlgeschlagenen Test (pass 0 / fail 0), bei Host-Last 29–36. Die Show-Engine (`show-*.js`, `scenes/`, `content/`) importiert weder `chopper*` noch `rig2d`, das Paket berührt sie also nicht. Ich vermute Last bzw. Timeout. **Auf dem Mac einmal laufen lassen.** |
| Browser Chromium und WebKit auf `/drohnenshow-hochzeit/` (390, 820, 1280, 1440, 1920 px) | Szene läuft, keine Seitenfehler. Nur GL-Treiber- und Preload-Hinweise, die nicht aus diesem Paket kommen. |
| Playwright-Specs | **Nicht gelaufen**: Für die Spielszene gibt es keine Spec. `browser-ui.spec.ts` (404-Chopper) ist nicht betroffen und nicht gelaufen. |

## Prüfbefehle

```sh
node --test src/scripts/effects/chopper-rig.test.mjs scripts/chopper-play.test.mjs
node --test scripts/show-finte.test.mjs   # auf dem Mac nachholen
```

## Kontaktbögen und Skripte (hatch-vps, `/home/marc/scratch/r7-kinderhund/`)

- Vorher: `vorher.png` (12 Zeitpunkte), `vorher-gleiche-zeiten.png`
- Nachher: `nachher.png`, `nachher-mobil.png` (358×268)
- Nebeneinander: `vergleich-vorher-nachher.png`
- Iterationen: `it1.png` … `it4.png`, `it4-mobil.png`
- Browser: `browser/hochzeit-{390,820,1280,1440,1920}.png`, `browser/breiten.png`, `browser/play-still-check.png`
- Skripte: `tools/sheet.mjs <moods-modul> <out.png> [w h] [zeiten…]` rendert wie `Swarm.draw` zu PNG. `tools/browser.mjs <chromium|webkit> [still]`: Seite und Standbild. `tools/check.mjs`: Rahmen und Mindestabstände.
- Vorher-Quellstand zum Rendern: `before/src/scripts/…`

## Offen / bekannte Punkte

1. `show-finte` auf dem Mac prüfen (siehe oben).
2. Bauzeit der Figuren: einige 10 ms je Figur, wenn der JIT warm ist; kalt im Browser grob 150–250 ms. Sie ist auf drei Aufgaben verteilt (`idle()` zwischen den Figuren). Vorher waren es gut 10 ms. Falls das stört: Rig-Daten beim Build vorberechnen.
3. Frage an Marc: Soll Chopper auch auf der 404-Seite, der Danke-Seite und der Team-Seite den neuen Dackel bekommen?
4. Die Wende des Hundes bleibt die lebendige Wolke (bestehender Ablauf). Marc fand die Wolke beim Logo-Übergang schwach; hier wurde sie bewusst nicht geändert.
5. Feinschliff, falls gewünscht: Der Winkarm des Mädchens kommt in der Spitze nah an ihre Haare heran. Der Wächter verlangt mindestens 0,15 Kopfeinheiten Abstand und ist grün.
