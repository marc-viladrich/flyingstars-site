export const SANTA_COUNT = 1000;

// Anzahl der Lichtzeilen pro Turm von links nach rechts. Jede Zeile
// verbindet die beiden sichtbaren Fassaden über die vordere Kante.
export const FLOORS = [13, 19, 15, 24, 31, 20, 27, 17, 21, 13];
export const FACADE_POINTS = 6;
export const CITY_COUNT = FLOORS.reduce((rows, height) => rows + height, 0) * FACADE_POINTS;
