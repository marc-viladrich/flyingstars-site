// Motiv-Auswahl für die Konfigurator-Anlässe (Widget `flyingstars/motif-picker`, Schema src/schemas/configurator-playlists.mjs).
// Zeigt das gewählte Motiv als Nachthimmel-Vorschau (/media/motive-previews/<id>.svg, scripts/generate-motif-previews.mjs)
// mit Name, „ab N Drohnen“ und Art, darunter eine durchsuchbare Bildauswahl (Suche, Art, Anlass).
//
// AFE-Vertrag 1.0 (0.4.0 und 0.5.0): Widgets bestehen aus {render, choices, table, layout}. `render` ruft AFE heute für
// Container mit Medien-Angabe auf, `choices` für Auswahllisten. Ein einzelnes Auswahlfeld rendert AFE 0.4/0.5 noch selbst,
// als Liste mit den `choices`-Beschriftungen aus dem Schema („Name · ab N Drohnen · Art“). Sobald AFE Feld-Widgets
// aufruft, übernimmt `render` ohne Änderung am Schema. `listItemSummary` ist für Listenzeilen vorbereitet (AFE Phase 2);
// als Hook ist er noch nicht registrierbar (unbekannte Hook-Namen lehnt der Vertrag ab).
// Nur semantische AFE-Tokens (var(--ui-*)), keine festen Farben.
import {previewPrefix} from './routing.mjs';

export const MOTIFS_RECORD = 'site/motifs';
export const PLAYLISTS_RECORD = 'site/configurator-playlists';
export const KIND_LABELS = {catalog: 'Katalog', procedural: 'Prozedural', showclip: 'Echte Show', showlogo: 'Logo'};
const fold = (text) => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Ein Motiv, wie die Auswahl es zeigt. */
export function motifView(entry, playlists) {
  const occasions = (playlists?.playlists ?? []).filter((p) => p.items.some((i) => i.motifId === entry.id)).map((p) => p.id);
  return {
    id: entry.id,
    name: entry.name?.de || entry.technical?.label || entry.id,
    drones: Math.max(entry.minDrones ?? 0, entry.technical?.minPointsFloor ?? 0),
    kind: entry.technical?.kind ?? 'procedural',
    kindLabel: KIND_LABELS[entry.technical?.kind] ?? 'Motiv',
    preview: entry.technical?.preview ?? `/media/motive-previews/${entry.id}.svg`,
    enabled: entry.enabled !== false,
    occasions,
  };
}
/** Alle Motive der Registry als Auswahl, sortiert nach Name. */
export function motifCatalog(registry, playlists) {
  return (registry?.motifs ?? []).map((m) => motifView(m, playlists)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
}
/** Suche (jedes Wort irgendwo in Name oder ID), Art und Anlass. */
export function filterMotifs(list, {query = '', kind = '', occasion = ''} = {}) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return list.filter((m) => (!kind || m.kind === kind) && (!occasion || m.occasions.includes(occasion))
    && words.every((w) => fold(`${m.name} ${m.id} ${m.kindLabel}`).includes(w)));
}
/** Zeile einer Abfolge: Vorschaubild, Name, „ab N Drohnen“ (für AFE Phase 2, listItemSummary). */
export function listItemSummary(item, registry, playlists) {
  const entry = registry?.motifs?.find((m) => m.id === item?.motifId);
  if (!entry) return {label: item?.motifId ?? 'Motiv', thumb: null, badge: null};
  const view = motifView(entry, playlists), off = item.enabled === false || !view.enabled;
  return {label: `${view.name}${off ? ' (aus)' : ''}`, thumb: thumbUrl(view.preview), badge: `ab ${view.drones} Drohnen · ${view.kindLabel}`};
}
/** Die Vorschauen liegen in public/; im Editor kommen sie über die Vorschau-Route der Seite. */
export const thumbUrl = (preview) => (preview ? `${previewPrefix}${preview}` : null);

const STYLE_ID = 'fs-motif-picker-style';
const CSS = `
.fs-motif{display:grid;gap:.6rem}
.fs-motif-current{display:grid;grid-template-columns:5.5rem 1fr;gap:.75rem;align-items:center;padding:.5rem;border:1px solid var(--ui-line);border-radius:var(--ui-radius);background:var(--ui-surface)}
.fs-motif-thumb{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:calc(var(--ui-radius) * .6);background:var(--ui-canvas-muted)}
.fs-motif-name{font-weight:600;color:var(--ui-ink)}
.fs-motif-badges{display:flex;flex-wrap:wrap;gap:.3rem;margin-top:.25rem}
.fs-motif-badge{font-size:.75em;padding:.1rem .45rem;border-radius:999px;background:var(--ui-tint);color:var(--ui-muted)}
.fs-motif-badge.is-off{background:var(--ui-warning-tint);color:var(--ui-ink)}
.fs-motif-filters{display:grid;grid-template-columns:1fr auto auto;gap:.4rem}
.fs-motif-filters input,.fs-motif-filters select{font:inherit;color:var(--ui-ink);background:var(--ui-field);border:1px solid var(--ui-line);border-radius:var(--ui-radius);padding:.35rem .5rem;min-width:0}
.fs-motif-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(7rem,1fr));gap:.5rem;max-height:22rem;overflow:auto;padding:.1rem}
.fs-motif-option{display:grid;gap:.25rem;text-align:left;font:inherit;font-size:.85em;color:var(--ui-ink);background:var(--ui-surface);border:1px solid var(--ui-line);border-radius:var(--ui-radius);padding:.3rem;cursor:pointer}
.fs-motif-option:hover{background:var(--ui-hover)}
.fs-motif-option:focus-visible{outline:2px solid var(--ui-accent);outline-offset:1px}
.fs-motif-option[aria-pressed="true"]{border-color:var(--ui-accent);box-shadow:0 0 0 1px var(--ui-accent)}
.fs-motif-option small{color:var(--ui-muted)}
.fs-motif-empty{color:var(--ui-muted);font-size:.9em}
`;
function ensureStyle(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID; style.textContent = CSS;
  doc.head.append(style);
}
const recordData = (api, id) => {
  try { return api.record?.(id)?.data ?? null; } catch { return null; }
};

/** Gewähltes Motiv + Bildauswahl. Signatur wie die übrigen AFE-Widgets: (item, path, options, api). */
function render(item, path, options = {}, api) {
  const {el, value, changed, rerender} = api;
  const doc = globalThis.document;
  ensureStyle(doc);
  const registry = recordData(api, MOTIFS_RECORD), playlists = recordData(api, PLAYLISTS_RECORD);
  const all = motifCatalog(registry, playlists);
  const selected = value(item, path);
  const current = all.find((m) => m.id === selected);
  const badges = (m) => el('div', {class: 'fs-motif-badges'},
    el('span', {class: 'fs-motif-badge', text: `ab ${m.drones} Drohnen`}),
    el('span', {class: 'fs-motif-badge', text: m.kindLabel}),
    m.enabled ? null : el('span', {class: 'fs-motif-badge is-off', text: 'gesperrt'}));
  const thumb = (m) => el('img', {class: 'fs-motif-thumb', src: thumbUrl(m.preview), alt: '', loading: 'lazy', decoding: 'async'});
  const head = current
    ? el('div', {class: 'fs-motif-current'}, thumb(current), el('div', {}, el('div', {class: 'fs-motif-name', text: current.name}), badges(current)))
    : el('div', {class: 'fs-motif-empty', text: selected ? `Unbekanntes Motiv: ${selected}` : 'Noch kein Motiv gewählt.'});
  const state = {query: '', kind: '', occasion: ''};
  const search = el('input', {type: 'search', placeholder: 'Motiv suchen', 'aria-label': 'Motiv suchen'});
  const kind = el('select', {'aria-label': 'Art'}, el('option', {value: '', text: 'Alle Arten'}),
    ...Object.entries(KIND_LABELS).map(([k, label]) => el('option', {value: k, text: label})));
  const occasion = el('select', {'aria-label': 'Anlass'}, el('option', {value: '', text: 'Alle Anlässe'}),
    ...(playlists?.playlists ?? []).map((p) => el('option', {value: p.id, text: p.id})));
  const grid = el('div', {class: 'fs-motif-grid', role: 'group', 'aria-label': options.title || 'Motive'});
  const draw = () => {
    const found = filterMotifs(all, state);
    grid.replaceChildren(...(found.length ? found.map((m) => {
      const b = el('button', {type: 'button', class: 'fs-motif-option', 'aria-pressed': String(m.id === selected), title: `${m.name} (${m.id})`},
        thumb(m), el('span', {text: m.name}), el('small', {text: `ab ${m.drones} · ${m.kindLabel}`}));
      b.addEventListener('click', () => { changed(item.id, path, m.id); rerender?.(); });
      return b;
    }) : [el('p', {class: 'fs-motif-empty', text: 'Kein Motiv passt zur Suche.'})]));
  };
  search.addEventListener('input', () => { state.query = search.value; draw(); });
  kind.addEventListener('change', () => { state.kind = kind.value; draw(); });
  occasion.addEventListener('change', () => { state.occasion = occasion.value; draw(); });
  draw();
  return el('div', {class: 'fs-motif'}, options.untitled ? null : el('span', {class: 'row-label', text: options.title || 'Motiv'}),
    head, el('div', {class: 'fs-motif-filters'}, search, kind, occasion), grid);
}

/** Auswahlliste (AFE choiceSource): alle Motive der Registry mit sprechender Beschriftung. */
function choices(_item, _container, api) {
  const registry = recordData(api, MOTIFS_RECORD), playlists = recordData(api, PLAYLISTS_RECORD);
  return {
    noun: 'Motiv',
    empty: 'Noch kein Motiv ausgewählt.',
    create: null,
    options: motifCatalog(registry, playlists).map((m) => ({
      key: m.id,
      label: `${m.name} · ab ${m.drones} Drohnen · ${m.kindLabel}${m.enabled ? '' : ' · gesperrt'}`,
      open: api.pushView ? () => api.pushView({id: MOTIFS_RECORD, path: []}, 'record') : undefined,
      openLabel: 'Drohnenmotive öffnen',
    })),
  };
}

export const motifPicker = {render, choices};
