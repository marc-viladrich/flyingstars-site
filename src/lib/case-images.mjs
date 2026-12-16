// Zuordnung Quellbild → genau eine Auslieferungsdatei je Fallstudie (Regel: dasselbe Quellbild wird auf einer Seite nie
// in zwei verschiedenen Größen geladen). Das Kopfbild (cover) hat Vorrang: taucht dieselbe Quelle auch in der Geschichte,
// der Galerie oder der Karte „nächstes Projekt“ auf, übernehmen diese Stellen exakt dieselbe Datei ohne abweichendes srcset.

/**
 * @template {{ src: string, width: number, height: number, attributes?: Record<string, string> }} T
 * @param {{ coverSrc?: string, bodySrcs: Iterable<string>, nextSrc?: string }} sources
 * @param {{ resolveHero: (src: string) => Promise<T>, resolveBody: (src: string) => Promise<T> }} resolvers
 */
export async function resolveCaseImages({ coverSrc, bodySrcs, nextSrc }, { resolveHero, resolveBody }) {
  const still = coverSrc ? await resolveHero(coverSrc) : undefined;
  /** @type {Map<string, T & { attributes: Record<string, string> }>} */
  const images = new Map();
  if (coverSrc && still) {
    images.set(coverSrc, { ...still, attributes: still.attributes ?? {} });
  }
  const rest = [...new Set([...bodySrcs, ...(nextSrc ? [nextSrc] : [])])].filter((src) => !images.has(src));
  const resolved = await Promise.all(rest.map(async (src) => /** @type {const} */ ([src, await resolveBody(src)])));
  for (const [src, img] of resolved) {
    images.set(src, { ...img, attributes: img.attributes ?? {} });
  }
  return {
    still,
    images,
    nextImage: nextSrc ? images.get(nextSrc) : undefined,
  };
}
