/**
 * Flache Katalogmotive, die mit weniger Drohnen gut aussehen, als ihre kleinste Katalogvariante Punkte hat (100: 101–153,
 * 150: Feuerwehr 164, Strandliege und Kuh mit UFO 153):
 * die Linien werden mit weniger Drohnen gezeichnet (scenes/catalog.js flatVariant). Am Kontaktbogen bei 100 geprüft
 * (Runde 10). Nicht dabei: Motive, deren Drohnen an jedem Katalogpunkt verankert sind (Elefant, Palme, Anker, Kind,
 * Drehzahlmesser, Blüten …; bei 100 fehlen dort Teile), die Fahnen (Raster aus 117 Punkten) und die Lotusblume (zu dünn).
 * Wächter: jedes Motiv spielt bei seiner Schwelle ohne abgeschnittene Teile (scripts/show-unlock.test.mjs).
 */
export const SPARK_AB = new Map([...['roboter', 'zahnraeder', 'sportwagen', 'lkw', 'sparschwein', 'smiley', 'handschlag', 'foerderturm', 'autoscooter', 'bierkrug', 'blume', 'unendlich', 'torte', 'fledermaeuse'].map((k) => [k, 100]), ['feuerwehr', 150], ['strandliege', 150], ['kuhufo', 150]]);
