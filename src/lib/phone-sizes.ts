/**
 * sizes-Regeln für ein Bild, das auf dem Handy `width` breit steht. Displays mit dreifacher Pixeldichte bekommen rund die
 * doppelte: der Unterschied ist auf der Armlänge nicht zu sehen, die Datei etwa halb so groß. 52/92 ≈ 1,7 ÷ 3.
 */
export const phoneSizes = (width: string) => `(max-width: 45em) and (min-resolution: 2.5dppx) 52vw, (max-width: 45em) ${width}`;
