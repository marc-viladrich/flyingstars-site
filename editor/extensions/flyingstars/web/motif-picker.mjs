// Drohnenmotive im Editor (AFE 0.6.0, Browser-Vertrag 1.0): wie Motive in Listen und in der Motiv-Auswahl erscheinen.
//
// - listItemSummary (Hook): jede Zeile in „Konfigurator-Anlässe“ (site/configurator-playlists) und „Drohnenmotive“
//   (site/motifs) zeigt die Nachthimmel-Vorschau (/media/motive-previews/<id>.svg, scripts/generate-motif-previews.mjs),
//   den Namen, „ab N Drohnen“ und die Art; abgeschaltete oder gesperrte Motive erscheinen gedämpft.
// - Widget `flyingstars/motif-picker` (Schema src/schemas/configurator-playlists.mjs, Feld motifId): `choices` ergänzt die
//   Optionen der nativen AFE-Auswahl um preview, group (Echte Show / Katalog / Prozedural / Logo), badge („ab N Drohnen“)
//   und meta (2D/3D). Die Auswahl selbst (Suche, Gruppen) zeichnet AFE (web/grouped-select.mjs).
//   Vorschau in der Auswahl: vorerst aus. AFE 0.6.0 (choicePresentation) zeigt jede Optionsmenge mit preview als
//   Kachelraster ohne Suche, bei 192 Motiven eine 7.100 px hohe Wand (Browser-Nachweis 16.12.2026). Ohne preview
//   wählt AFE die durchsuchbare, gruppierte Liste. Sobald AFE Kacheln auf kleine Mengen begrenzt (die Liste zeigt
//   preview bereits je Zeile und im Auslöser), PICKER_PREVIEWS auf true setzen.
// Die Daten kommen aus den Editor-Datensätzen (helpers.record(id).data), nie aus einer zweiten Liste im Browser.
import {previewPrefix} from './routing.mjs';

export const MOTIFS_RECORD = 'site/motifs';
export const PLAYLISTS_RECORD = 'site/configurator-playlists';
export const KIND_LABELS = {showclip: 'Echte Show', catalog: 'Katalog', procedural: 'Prozedural', showlogo: 'Logo'};

/** Die Vorschauen liegen in public/; im Editor kommen sie über die Vorschau-Route der Seite. */
export const thumbUrl = (preview) => (preview ? `${previewPrefix}${preview}` : null);

/** Ein Motiv, wie Listen und Auswahl es zeigen. */
export function motifView(entry) {
  const technical = entry?.technical ?? {};
  return {
    id: entry.id,
    name: entry.name?.de || technical.label || entry.id,
    drones: Math.max(entry.minDrones ?? 0, technical.minPointsFloor ?? 0),
    kind: technical.kind ?? 'procedural',
    group: KIND_LABELS[technical.kind] ?? 'Motiv',
    art: technical.stufe ?? '',
    preview: thumbUrl(technical.preview ?? `/media/motive-previews/${entry.id}.svg`),
    enabled: entry.enabled !== false,
  };
}

const dataOf = (helpers, id, current) => {
  if (current?.id === id) return current.data ?? null;
  try { return helpers?.record?.(id)?.data ?? null; } catch { return null; }
};
const motifsById = (registry) => new Map((registry?.motifs ?? []).map((m) => [m.id, m]));
const isIndex = (value) => Number.isInteger(value) && value >= 0;

/**
 * Browser-Hook listItemSummary(record, path, entry, index, helpers) → {title, subtitle, thumb, badge, muted} oder null.
 * Zuständig nur für die drei Listen der Motiv-Datensätze; alles andere beschreibt AFE selbst.
 */
export function listItemSummary(record, path, entry, _index, helpers) {
  if (!record || !Array.isArray(path) || !entry || typeof entry !== 'object') return null;
  if (record.id === MOTIFS_RECORD && path.length === 2 && path[0] === 'motifs' && isIndex(path[1])) {
    const view = motifView(entry);
    return {title: view.name, subtitle: [view.group, view.art].filter(Boolean).join(' · '), thumb: view.preview, badge: `ab ${view.drones} Drohnen`, muted: !view.enabled};
  }
  if (record.id !== PLAYLISTS_RECORD || path[0] !== 'playlists' || !isIndex(path[1])) return null;
  const registry = motifsById(dataOf(helpers, MOTIFS_RECORD, record));
  // Eine Zeile der Abfolge: das Motiv, mit der höheren Schwelle dieses Anlasses, falls gesetzt
  if (path.length === 4 && path[2] === 'items' && isIndex(path[3]) && typeof entry.motifId === 'string') {
    const motif = registry.get(entry.motifId);
    if (!motif) return {title: entry.motifId, subtitle: 'Unbekanntes Motiv', badge: null, muted: true};
    const view = motifView(motif), drones = Math.max(view.drones, entry.minDronesOverride ?? 0), off = entry.enabled === false || !view.enabled;
    const notes = [view.group, view.art, entry.enabled === false ? 'aus' : null, !view.enabled ? 'gesperrt' : null];
    return {title: view.name, subtitle: notes.filter(Boolean).join(' · '), thumb: view.preview, badge: `ab ${drones} Drohnen`, muted: off};
  }
  // Ein Anlass: Name, Zahl der spielenden Motive, Vorschau des ersten
  if (path.length === 2 && Array.isArray(entry.items)) {
    const playing = entry.items.filter((i) => i.enabled !== false && registry.get(i.motifId)?.enabled !== false);
    const first = playing.map((i) => registry.get(i.motifId)).find(Boolean);
    const title = typeof entry.id === 'string' && entry.id ? entry.id[0].toUpperCase() + entry.id.slice(1) : 'Anlass';
    return {title, subtitle: `${playing.length} von ${entry.items.length} Motiven spielen`, thumb: first ? motifView(first).preview : undefined};
  }
  return null;
}

/** Optionen der Motiv-Auswahl in Registry-Reihenfolge (AFE gruppiert nach group, sucht in Name, ID, group, badge, meta). */
export function motifOptions(registry) {
  return (registry?.motifs ?? []).map((m) => {
    const view = motifView(m);
    return {value: m.id, key: m.id, label: view.name, preview: view.preview, group: view.group, badge: `ab ${view.drones} Drohnen`,
      meta: [view.art, view.enabled ? null : 'gesperrt'].filter(Boolean).join(' · ')};
  });
}

export const PICKER_PREVIEWS = false;

/** Widget-Hook choices(item, field, api): Metadaten für die Optionen des Enum-Felds motifId. */
function choices(item, _field, api) {
  const registry = dataOf(api, MOTIFS_RECORD, item);
  return {
    noun: 'Motiv',
    empty: 'Noch kein Motiv ausgewählt.',
    create: null,
    options: motifOptions(registry).map(({preview, ...option}) => ({
      ...option,
      ...(PICKER_PREVIEWS ? {preview} : {}),
      open: api?.pushView ? () => api.pushView({id: MOTIFS_RECORD, path: []}, 'record') : undefined,
      openLabel: 'Drohnenmotive öffnen',
    })),
  };
}

export const motifPicker = {choices};
