// Reine Hilfen für src/scripts/track.ts (Fathom-Events). Ohne Abhängigkeiten, damit sie Node-Unit-Tests erreichen.

/** Eventnamen-Bestandteil: klein, ASCII, Unterstriche, höchstens 40 Zeichen. */
export function slug(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'leer';
}

/** Scrolltiefe in Klassen: Anteil der Dokumenthöhe, der bis `reach` (unterste je sichtbare Pixelzeile) gesehen wurde. */
export function depthBucket(reach, height) {
  const pct = height > 0 ? (reach / height) * 100 : 100;
  return pct >= 98 ? '100' : pct >= 75 ? '75' : pct >= 50 ? '50' : pct >= 25 ? '25' : '0';
}

/** camelCase-Sectiontyp als Eventteil: landingHero → landing_hero */
export const snake = (type) => slug(String(type).replace(/([a-z0-9])([A-Z])/g, '$1_$2'));

export const SECTION_MARK = /^\s*fs-section:([A-Za-z0-9]+)\s*$/;

/** Abschnitte aus den Kommentarmarken des SectionRenderers: [{type, top, height}] in Dokumentkoordinaten. */
export function sectionBoxes(doc, scrollTop = 0) {
  const boxes = [];
  const walker = doc.createTreeWalker(doc.body, 128 /* NodeFilter.SHOW_COMMENT */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const match = SECTION_MARK.exec(node.data);
    if (!match) continue;
    // Erstes sichtbares Element nach der Marke, vor der nächsten Marke
    for (let el = node.nextSibling; el; el = el.nextSibling) {
      if (el.nodeType === 8 && SECTION_MARK.test(el.data)) break;
      if (el.nodeType !== 1 || /^(SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName)) continue;
      const rect = el.getBoundingClientRect();
      if (!rect.height) continue;
      boxes.push({ type: match[1], top: rect.top + scrollTop, height: rect.height });
      break;
    }
  }
  return boxes;
}

/** Als erreicht gilt eine Section, wenn ihr oberes Drittel (höchstens 200 px) gesehen wurde. */
export function deepestSection(boxes, reach) {
  let deepest = '';
  for (const box of boxes) if (box.top + Math.min(box.height * 0.3, 200) <= reach) deepest = box.type;
  return deepest;
}

/** Ein Ausstiegsevent je Seitenaufruf: Section-Seiten `exit_<typ>` bzw. `exit_footer`, sonst `scroll_<n>`. */
export function exitEvent(doc, reach) {
  const win = doc.defaultView;
  const scrollTop = win ? win.scrollY : 0;
  const boxes = sectionBoxes(doc, scrollTop);
  if (!boxes.length) return 'scroll_' + depthBucket(reach, doc.documentElement.scrollHeight);
  const footer = doc.querySelector('body > footer');
  if (footer && footer.getBoundingClientRect().top + scrollTop + 40 <= reach) return 'exit_footer';
  const deepest = deepestSection(boxes, reach);
  return 'exit_' + snake(deepest || boxes[0].type);
}
