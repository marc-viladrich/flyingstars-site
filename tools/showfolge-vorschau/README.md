# Showfolgen-Zusammenschnitte für Referenzkarten

Karten ohne Showvideo spielen einen Zusammenschnitt aus drei Highlights der Showfolge (Feedback 07.12.2026, D04).
Registriert in `src/lib/videos.ts` (`showfolgePreviews`), Header in `public/_headers`, Budget in `src/scripts/videos.test.mjs`.

1. `npx astro build`, dann `dist/` lokal ausliefern (`python3 -m http.server 4591` im Ordner `dist`).
2. Je Referenz aufnehmen: `node tools/showfolge-vorschau/aufnahme.mjs <ordner> <route> <karte,karte,karte> 3.5`
   (Kartenindex ab 0 in der Kartenleiste der Fallstudie; 3,5 s je Motiv plus Übergang über die Wolke).
3. Zuschneiden und kodieren: `python3 -I tools/showfolge-vorschau/zuschnitt.py <ordner>/<route>.webm public/media/video/showfolge-<route>-preview-v1.mp4 34 768`
4. `Content-Length` in `public/_headers` aktualisieren, `node --test src/scripts/videos.test.mjs`.

Wichtig: Die Aufnahme komponiert den WebGL-Canvas jedes Bild auf Schwarz und nimmt diese Kopie auf. `captureStream`
direkt auf dem WebGL-Canvas hebt die Vormultiplikation der Transparenz auf; die Halos werden dann deckend und die
Punkte wirken dick und hell („plastic fantastic“, Marc 07.12.2026).

Auswahl vom 07.12.2026:

| Route | Karten | Motive |
| --- | --- | --- |
| boellerciao | 3,7,12 | #Böllerciao, Durchgestrichene Rakete, Grünes Herz |
| eon-hamburg | 0,7,11 | Moin, Udo Lindenberg, E.ON-Logo |
| extraschicht-duisburg | 1,3,8 | Duisburg ist echt, Tiger & Turtle, Containerschiff |
| fruehlingsfest-essen | 0,1,6 | Kuh und UFO, Ringauge, Auge mit wandernder Pupille |
| fruehlingsshow-triple-z | 0,7,14 | Drache, Kolibri, Revolver mit Rose |
| kein-bock-auf-nazis | 0,4,5 | No Fascism, Regenbogen, Kein Herz für Nazis |
| ruhrorter-hafenfest | 1,4,5 | 30. Ruhrorter Hafenfest, Raddampfer, Schimanski |
| statia-oranjestad | 3,4,10 | Delfin mit Qualle, Wal mit Fontäne, Segelschiff |
