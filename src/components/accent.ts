// Headlines dürfen einzelne Begriffe mit *Sternchen* markieren: sie erscheinen im Logoverlauf (.grad).
// **Doppelsternchen** setzen einen Begriff fett (<strong>).
// ~Tilden~ setzen einen Begriff als Kontur (.o, wie „Kein Rauch.“ in der Nachhaltigkeits-Scrollstory; Marc, 17.12.2026).
// Alle Markierungen lassen sich in einer Zeile mischen; Text ohne Markierung bleibt unverändert.
// plain() liefert denselben Text ohne Markierung für aria-label, caption und alt.
const MARK = /\*\*([^*]+)\*\*|\*([^*]+)\*|~([^~]+)~/g;
export type AccentPart = { t: string; g: boolean; o: boolean; b?: boolean };
export const plain = (text = '') => text.replace(MARK, (_, bold, grad, outline) => bold ?? grad ?? outline);
export const accentParts = (text = ''): AccentPart[] => {
  const parts: AccentPart[] = [];
  let last = 0;
  for (const match of text.matchAll(MARK)) {
    if (match.index > last) parts.push({ t: text.slice(last, match.index), g: false, o: false });
    if (match[1] !== undefined) parts.push({ t: match[1], g: false, o: false, b: true });
    else if (match[2] !== undefined) parts.push({ t: match[2], g: true, o: false });
    else parts.push({ t: match[3], g: false, o: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ t: text.slice(last), g: false, o: false });
  return parts;
};
// Klasse eines Teils für Überschriften: Verlauf (.grad) oder Kontur (.o), sonst keine.
export const accentClass = (part: AccentPart) => part.g ? 'grad' : part.o ? 'o' : undefined;
