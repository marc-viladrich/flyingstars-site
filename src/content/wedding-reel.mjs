/**
 * Ablauf im Seitenkopf der Hochzeitsseite (Runde 14, 21.11.2026; Herleitung in src/scripts/show-teaser.js bei REELS). Eigene
 * Datei, damit der Seitenkopf die Liste nutzt, ohne den Teaser und den ganzen Konfigurator-Inhalt zu laden.
 * tier: Fassung unabhängig von der Drohnenzahl. beats: welche Bilder einer Geschichte (Index, negativ vom Ende).
 */
export const WEDDING_DOVE = { occasion: 'hochzeit', motif: 'taube', build: 'showclip:wh-taube:brightness=1.18', drones: [100], arts: ['2d'] };

export const WEDDING_HERO = [
  { occasion: 'hochzeit', motif: 'herz', drones: [100, 200] }, // Herz in 2D → Herztunnel
  WEDDING_DOVE,
  { occasion: 'hochzeit', motif: 'antrag', drones: [300], beats: [-2, -1] }, // der Ring findet den Ringfinger, „Ja“
  { occasion: 'silvester', motif: 'sekt', drones: [300] }, // Sektflasche, der Korken knallt (3D+)
  { occasion: 'hochzeit', motif: 'torte', drones: [100, 200] }, // Hochzeitstorte 2D → 3D
  { occasion: 'hochzeit', motif: 'pralinen', drones: [400], beats: [1, -1] }, // der Deckel hebt sich, die Pralinen werden ein Herz (3D+)
  { occasion: 'hochzeit', motif: 'erstertanz', drones: [300], tier: 'HORIZON' }, // erster Tanz (3D)
  { occasion: 'hochzeit', motif: 'glaeser', drones: [100, 200] }, // anstoßende Gläser 2D → Sektgläser 3D mit Perlen
  { occasion: 'hochzeit', motif: 'lotus', drones: [400], beats: [-1] }, // Lichtkugel aus verdrillten Bändern mit goldenem Herz
];
