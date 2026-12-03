# Ladezeit der FlyingStars-Fallstudien

Verglichen mit `838789a` auf `feat/showfolgen`. Gemessen am 3. Dezember 2026 auf demselben Mac, mit Node aus `/opt/homebrew/bin`, Lighthouse 12.6.1 (wie in der CI mit `@lhci/cli@0.15.1`) und Playwright Chromium 153. Der statische Build lief in Astro Preview mit gzip. Die Messung verwendet Loopback und HTTP/1.1.

## Messung wiederholen

Im Worktree für jeden Stand einen neuen Build und Preview starten. Puma Bundesliga ist die Fallstudie ohne Showfolge.

```bash
export PATH=/opt/homebrew/bin:$PATH
npm run build
npm run preview -- --host 127.0.0.1 --port 4617
```

In einem zweiten Terminal. Das mobile Lighthouse-Profil nutzt die Standarddrosselung. Desktop nutzt das eingebaute Desktop-Profil. Die Durchläufe laufen sequenziell, jeweils mit der standardmäßigen Rücksetzung des Browser-Speichers. Die Startseite bekommt Deutsch als Browsersprache, damit ihre Spracherkennung auf `/` bleibt.

```bash
export PATH=/opt/homebrew/bin:$PATH
export CHROME_PATH="$(node -p "require('/Users/marcviladrich/Freelance/zzdev/flyingstars-himmel/node_modules/playwright').chromium.executablePath()")"
out=.astro/perf/stand
mkdir -p "$out"

for run in 1 2 3; do
  for slug in musikalischer-teaser-bokkenrijders fruehlingsshow-triple-z fruehlingsfest-essen eon-hamburg puma-bundesliga home; do
    path="/"
    chrome_flags="--headless=new"
    if [[ "$slug" == home ]]; then
      chrome_flags+=" --lang=de-DE --accept-lang=de-DE,de"
    else
      path="/$slug/"
    fi
    for device in mobile desktop; do
      options=()
      if [[ "$device" == desktop ]]; then options+=(--preset=desktop); fi
      nice -n 5 npx --yes lighthouse@12.6.1 "http://127.0.0.1:4617$path" "${options[@]}" \
        --quiet --only-categories=performance --chrome-flags="$chrome_flags" \
        --output=json --output-path="$out/$slug-$device-$run.json"
    done
  done
done
```

Median pro Kennzahl aus drei Läufen. Der Score entspricht `categories.performance.score × 100`. LCP, TBT, CLS und Speed Index stammen aus den jeweiligen Lighthouse-Audits. JS-Bytes sind die Summe von `transferSize` aller Einträge mit `resourceType == 'Script'` in `network-requests`. Inline-Skripte gehören zum HTML-Transfer. FSB-Daten werden separat als Fetch bzw. Preload übertragen.

## Ausgangsstand

| Seite | Profil | Score | LCP (s) | TBT (ms) | CLS | Speed Index (s) | JS-Bytes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| musikalischer-teaser-bokkenrijders | mobile | 99 | 2.035 | 17 | 0.000 | 1.292 | 30434 |
| musikalischer-teaser-bokkenrijders | desktop | 100 | 0.537 | 0 | 0.000 | 0.342 | 30434 |
| fruehlingsshow-triple-z | mobile | 96 | 2.708 | 18 | 0.000 | 1.287 | 30434 |
| fruehlingsshow-triple-z | desktop | 100 | 0.553 | 0 | 0.000 | 0.323 | 30434 |
| fruehlingsfest-essen | mobile | 99 | 2.108 | 0 | 0.000 | 1.289 | 30434 |
| fruehlingsfest-essen | desktop | 100 | 0.510 | 0 | 0.000 | 0.339 | 30434 |
| eon-hamburg | mobile | 98 | 2.411 | 12 | 0.000 | 1.293 | 30434 |
| eon-hamburg | desktop | 100 | 0.533 | 0 | 0.000 | 0.343 | 30434 |
| puma-bundesliga | mobile | 99 | 2.109 | 0 | 0.000 | 1.290 | 24277 |
| puma-bundesliga | desktop | 100 | 0.472 | 0 | 0.000 | 0.336 | 24277 |
| home | mobile | 97 | 2.527 | 0 | 0.000 | 1.530 | 77620 |
| home | desktop | 100 | 0.625 | 0 | 0.000 | 0.702 | 74293 |

## Runde 1

Der FSB-Preload bleibt im HTML und erhält niedrige Priorität. Ein gemeinsamer Worker entpackt die Szenen abseits des Hauptthreads. Der Player wartet mit dem Start bis nach dem ersten Paint. Reel und Einzelformation werden nur auf Seiten mit den jeweiligen Elementen geladen. Die RAF-Schleife startet erst mit einer entpackten Szene.

| Seite | Profil | Score | LCP (s) | TBT (ms) | CLS | Speed Index (s) | JS-Bytes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| musikalischer-teaser-bokkenrijders | mobile | 99 | 2.034 | 0 | 0.000 | 1.365 | 21713 |
| musikalischer-teaser-bokkenrijders | desktop | 100 | 0.450 | 0 | 0.000 | 0.322 | 21713 |
| fruehlingsshow-triple-z | mobile | 98 | 2.427 | 0 | 0.000 | 1.213 | 21713 |
| fruehlingsshow-triple-z | desktop | 100 | 0.601 | 0 | 0.000 | 0.348 | 21713 |
| fruehlingsfest-essen | mobile | 99 | 2.033 | 0 | 0.000 | 1.364 | 21713 |
| fruehlingsfest-essen | desktop | 100 | 0.476 | 0 | 0.000 | 0.321 | 21713 |
| eon-hamburg | mobile | 98 | 2.356 | 0 | 0.000 | 1.215 | 21713 |
| eon-hamburg | desktop | 100 | 0.590 | 0 | 0.000 | 0.348 | 21713 |
| puma-bundesliga | mobile | 99 | 2.111 | 0 | 0.000 | 1.295 | 24878 |
| puma-bundesliga | desktop | 100 | 0.461 | 0 | 0.000 | 0.336 | 24878 |
| home | mobile | 97 | 2.539 | 0 | 0.000 | 1.542 | 77645 |
| home | desktop | 100 | 0.635 | 0 | 0.000 | 0.672 | 74318 |

## Runde 2

Ein Einstiegsskript bündelt die Fallstudien-Funktionen. Der Player-Import beginnt nach dem ersten Paint. Kartenbilder bleiben lazy und erhalten ebenso wie die Inter-Schrift auf Showseiten eine niedrige Ladepriorität. Die zweite Leinwand lädt erst 150 Pixel vor dem Viewport.

| Seite | Profil | Score | LCP (s) | TBT (ms) | CLS | Speed Index (s) | JS-Bytes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| musikalischer-teaser-bokkenrijders | mobile | 99 | 1.895 | 0 | 0.000 | 1.135 | 20275 |
| musikalischer-teaser-bokkenrijders | desktop | 100 | 0.461 | 0 | 0.000 | 0.293 | 20275 |
| fruehlingsshow-triple-z | mobile | 98 | 2.271 | 0 | 0.000 | 1.210 | 20275 |
| fruehlingsshow-triple-z | desktop | 100 | 0.536 | 0 | 0.000 | 0.302 | 20275 |
| fruehlingsfest-essen | mobile | 99 | 2.043 | 0 | 0.000 | 1.209 | 20275 |
| fruehlingsfest-essen | desktop | 100 | 0.492 | 0 | 0.000 | 0.326 | 20275 |
| eon-hamburg | mobile | 98 | 2.351 | 0 | 0.000 | 1.138 | 20275 |
| eon-hamburg | desktop | 100 | 0.558 | 0 | 0.000 | 0.325 | 20275 |
| puma-bundesliga | mobile | 99 | 2.108 | 0 | 0.000 | 1.287 | 23440 |
| puma-bundesliga | desktop | 100 | 0.472 | 0 | 0.000 | 0.326 | 23440 |
| home | mobile | 97 | 2.532 | 0 | 0.000 | 1.614 | 77645 |
| home | desktop | 100 | 0.636 | 0 | 0.000 | 0.669 | 74318 |

## Runde 3

Himmel lädt auf Showseiten, wenn im HTML eine Bühne für den Schwarm oder ein Verlaufskopf vorkommt. Die vier gemessenen Showseiten brauchen dieses Skript beim Start nicht.

| Seite | Profil | Score | LCP (s) | TBT (ms) | CLS | Speed Index (s) | JS-Bytes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| musikalischer-teaser-bokkenrijders | mobile | 99 | 1.888 | 0 | 0.000 | 1.134 | 18208 |
| musikalischer-teaser-bokkenrijders | desktop | 100 | 0.456 | 0 | 0.000 | 0.337 | 18208 |
| fruehlingsshow-triple-z | mobile | 98 | 2.271 | 0 | 0.000 | 1.135 | 18208 |
| fruehlingsshow-triple-z | desktop | 100 | 0.532 | 0 | 0.000 | 0.337 | 18208 |
| fruehlingsfest-essen | mobile | 99 | 2.039 | 0 | 0.000 | 1.136 | 18208 |
| fruehlingsfest-essen | desktop | 100 | 0.483 | 0 | 0.000 | 0.338 | 18208 |
| eon-hamburg | mobile | 98 | 2.417 | 0 | 0.000 | 1.137 | 18208 |
| eon-hamburg | desktop | 100 | 0.553 | 0 | 0.000 | 0.292 | 18208 |
| puma-bundesliga | mobile | 99 | 2.110 | 0 | 0.000 | 1.291 | 24055 |
| puma-bundesliga | desktop | 100 | 0.504 | 0 | 0.000 | 0.341 | 24055 |
| home | mobile | 97 | 2.530 | 3 | 0.000 | 1.532 | 78092 |
| home | desktop | 100 | 0.633 | 0 | 0.000 | 0.700 | 74765 |

## Ergebnis

Alle vier Showseiten erreichen in jeder der drei Verbesserungsrunden mobil mindestens 98 und auf dem Desktop 100. Der niedrigste mobile Score stieg von 96 auf 98 und blieb dort. Die JS-Übertragung pro Showseite sank von 30.434 auf 18.208 Bytes, rund 40 %. In der letzten Runde liegen alle TBT- und CLS-Mediane der Showseiten bei null.

Der mobile LCP der Überschrift begrenzt den Score. Die Lighthouse-Berichte weisen den Großteil der LCP-Zeit als Renderverzögerung aus. Sie führen das gemeinsame Basis-CSS und das Fallstudien-CSS als renderblockierend auf. Triple Z und E.ON liegen im Endstand bei 2,27 s und 2,42 s. Der mobile Referenzwert der Startseite liegt in diesem Aufbau bei 97.

Als Startmarke im ungedrosselten Desktop-Trace dient die Anfrage für den Folgeclip. Der Player löst sie direkt vor dem Zeichnen des ersten Frames aus. Im Median verschob sich diese Marke um 10 bis 14 ms. Die beiden Preloads und die Berechnung des Startpunkts kurz vor dem ersten Motiv bleiben aktiv. Die RAF-Schleife prüft die Sichtbarkeit vor jedem Frame und startet erst mit einer entpackten Szene.

`npm run build` und alle fünf Tests aus `node --test scripts/show-data.test.mjs` liefen erfolgreich. Die beiden gesichteten Screenshots von `/musikalischer-teaser-bokkenrijders/` entstanden bei einem 1.440 × 900 CSS-Pixel großen Viewport mit rund zwei Sekunden Abstand. Auf der Leinwand wechselt der Totenkopf mit Zylinder von weißen zu rot-gelben Drohnenlichtern.

Die Lighthouse-JSON-Berichte und die Screenshots liegen im Worktree unter `.astro/perf/`.
