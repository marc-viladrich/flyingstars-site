// Editor-Marker eines Seitenabschnitts (astro-frontend-editor/markers), adressiert über die Herkunft, die der
// Marker-Compiler des Editor-Builds an jeden Abschnitt hängt (Props.__afe.__root = pages/<id> → sections[i]).
// Ein Abschnitt markiert damit Listen (blocks), Einträge (item: Ziehen, Hinzufügen, Entfernen) und Felder direkt am
// gerendierten Element, statt sich auf die automatische Ableitung zu verlassen, die berechnete Werte (factText,
// Promise.all, filter) nicht verfolgen kann.
// Außerhalb des Editor-Builds (AFE_MODE ≠ editor) gibt es kein __afe, und jeder Helfer liefert {}: das öffentliche HTML
// bleibt unverändert.
import { blocks, editorBuild, field, item, media } from 'astro-frontend-editor/markers';
import { factFormatOf, isBusinessRef, isProjectRef } from '../content/fact-format.mjs';
import { projectFactPath } from '../content/project-facts.mjs';

export type Attrs = Readonly<Record<string, string>>;
type Key = string | number;
type Owner = { collection: string; id: string };
type Address = { owner: Owner; part: 'data' | 'body'; path: Key[] };

// Immer ein frisches leeres Objekt, nie ein geteiltes: Astros spreadAttributes() schreibt die Scoping-Klasse in das
// verteilte Objekt, ein geteiltes {} sammelte sie über alle Elemente hinweg ein.
const none = (): Attrs => ({});
const present = (value: unknown) => value !== undefined && value !== null && value !== '';
/** Die Adresse verweist auf die Rohvorlage im Entwurf, auch bei aufgelösten Fakten. */
export const inlineText = (value: unknown) => typeof value === 'string';

/** Die Abschnittsadresse aus den Props, nur im Editor-Build und nur für einen echten Listeneintrag (sections[i]). */
function sectionAddress(props: object): Address | undefined {
  if (!editorBuild()) return undefined;
  const root = (props as { __afe?: { __root?: Partial<Address> } }).__afe?.__root;
  if (!root?.owner || !Array.isArray(root.path) || typeof root.path.at(-1) !== 'number') return undefined;
  return { owner: { collection: root.owner.collection, id: root.owner.id }, part: root.part === 'body' ? 'body' : 'data', path: [...root.path] };
}

/**
 * Marker für die Felder eines Abschnitts. `props` sind die Props der Abschnittskomponente (die Rohwerte aus dem YAML);
 * jeder Pfad ist relativ zum Abschnitt (`['cards', 2, 'title']`). Fehlt der Wert, bleibt das Element unmarkiert.
 */
export function sectionMarks(props: object) {
  const base = sectionAddress(props);
  const at = (path: readonly Key[]): Address => ({ owner: base!.owner, part: base!.part, path: [...base!.path, ...path] });
  const valueAt = (path: readonly Key[]): unknown => path.reduce<any>((value, key) => value?.[key], props);
  return {
    /** Marker an? (Editor-Build und Abschnitt einer Seite) */
    on: Boolean(base),
    /** Der Abschnitt selbst als Block der Seitenliste (Wurzelelement, wenn der Compiler es nicht erreicht). */
    root: (): Attrs => base ? blocks(base) : none(),
    /** Eine Liste des Abschnitts: Einträge ziehen, hinzufügen, entfernen. */
    list: (path: readonly Key[]): Attrs => base && Array.isArray(valueAt(path)) ? blocks(at(path)) : none(),
    /** Ein Listeneintrag (Mitgliedschaft in der Liste des Abschnitts). `rendered`: der Datensatz, den der Eintrag zeigt,
     *  wenn die Liste nur auf ihn verweist (Referenzen nach ID); sonst die Seite selbst. */
    item: (path: readonly Key[], rendered?: Owner): Attrs => base && valueAt(path) !== undefined
      ? item(rendered ? { collection: rendered.collection, id: rendered.id } : base.owner, { entry: at(path), occurrence: `${base.owner.collection}/${base.owner.id}#${[...base.path, ...path].join('.')}` })
      : none(),
    /** Der Eintrag gehört zur Standardliste oder zur Auswahl dieser Seite. Der Klick zeigt den referenzierten Datensatz. */
    sharedItem: (key: string, placement: { list: string; override?: string[] }, index: number, rendered: Owner): Attrs => {
      if (!base) return none();
      const entry: Address = placement.override !== undefined
        ? at([key, 'override', index])
        : { owner: { collection: 'shared-lists', id: placement.list }, part: 'data', path: ['items', index] };
      return item(rendered, { entry, occurrence: `${base.owner.collection}/${base.owner.id}#${[...base.path, key, index].join('.')}` });
    },
    /** Direkt adressierter Text, einschließlich Markdown und Platzhaltern. */
    text: (path: readonly Key[], options: { format?: 'plain' | 'inline' | 'markdown' } = {}): Attrs => {
      const value = valueAt(path);
      return base && present(value) ? field(at(path), { mode: inlineText(value) ? 'inline' : 'panel', ...options }) : none();
    },
    /** Ein Feld, das nur im Panel bearbeitet wird (Auswahl, Link, Zahl, Datei). */
    panel: (path: readonly Key[], options: { optional?: boolean } = {}): Attrs =>
      base && (options.optional || present(valueAt(path))) ? field(at(path), { mode: 'panel' }) : none(),
    /** Ein Bild ({src, alt, …}). */
    media: (path: readonly Key[]): Attrs => base && valueAt(path) && typeof valueAt(path) === 'object' ? media(at(path)) : none(),
  };
}
export type SectionMarks = ReturnType<typeof sectionMarks>;

/**
 * Der Wert für `data-afe={afe(…)}` am Element, oder undefined (dann schreibt Astro gar kein Attribut).
 * Marker kommen als benanntes Attribut ans Element, nie als `{...attrs}`: Ein verteiltes Objekt bekommt in einer Komponente
 * mit eigenen Styles die Scoping-Klasse (spreadAttributes), das öffentliche HTML bekäme dann ein zweites class-Attribut.
 */
export const afe = (attrs: Readonly<Record<string, unknown>> | undefined): string | undefined => {
  const value = attrs?.['data-afe'];
  return typeof value === 'string' ? value : undefined;
};

/**
 * Marker einer Prop aus der Herkunft, die der Aufrufer mitgibt (Props.__afe[key]); für gemeinsame Bausteine
 * (MediaCard, IconFeature, SectionHead), deren Aufrufer keine eigenen Marker setzen. Berechnete Werte (factText, t())
 * bleiben im Panel, ein schlichter Absatz ist direkt bearbeitbar.
 * Wer so markiert, gibt den Text mit `<Fragment set:text={…} />` aus statt als `{…}`: Ein einzelner `{prop}` als Inhalt
 * bekäme vom Compiler ein zweites data-afe vor dem eigenen, und der Browser liest nur das erste.
 */
type Binding = Partial<Address> & { mode?: 'inline' | 'panel' };
export function boundField(props: object, key: string, value: unknown, options: { format?: 'plain' | 'inline' | 'markdown' } = {}): Attrs {
  if (!editorBuild() || !present(value)) return none();
  const binding = (props as { __afe?: Record<string, Binding | undefined> }).__afe?.[key];
  if (!binding?.owner || !Array.isArray(binding.path)) return none();
  return field(
    { owner: { collection: binding.owner.collection, id: binding.owner.id }, part: binding.part === 'body' ? 'body' : 'data', path: [...binding.path] },
    { mode: binding.mode || (inlineText(value) ? 'inline' : 'panel'), ...options },
  );
}

/**
 * Ein berechnetes Fakten-Vorkommen (AFE decision-002 B3): der Marker, das Format (data-afe-format) und die Rohreferenz
 * (data-afe-source) für ein Element, dessen Text die Seite aus einer Faktenreferenz formatiert. Eine Referenz gehört ihrem
 * Fakten-Datensatz (Geschäftsfakten {fact} bzw. Projektfakten {project, field}) und wird im Panel bearbeitet; der Rahmen
 * projiziert den Text mit demselben Formatierer aus dem Entwurf (src/content/fact-format.mjs). Ohne Referenz gilt
 * `fallback` (der Marker des Aufrufers); mit `format` stempelt auch ein eigener Wert (Kennzahl, Eckdatum) das Format.
 * Außerhalb des Editor-Builds sind alle drei undefined (kein Attribut im öffentlichen HTML). Als benannte Attribute setzen:
 * `data-afe={s.afe} data-afe-format={s.format} data-afe-source={s.source}`.
 */
export type FactStamp = { afe?: string; format?: string; source?: string };
export function factStamp(ref: unknown, options: { format?: string; fallback?: Readonly<Record<string, unknown>> } = {}): FactStamp {
  if (!editorBuild()) return {};
  const own = isBusinessRef(ref)
    ? field({ collection: 'businessFacts', id: 'configuration' }, [(ref as { fact: string }).fact, 'value'], { mode: 'panel' })
    : isProjectRef(ref)
      ? field({ collection: 'projectFacts', id: 'configuration' }, projectFactPath(ref as { project: string; field: string }), { mode: 'panel' })
      : undefined;
  if (own) return { afe: afe(own), format: options.format ?? factFormatOf(ref), source: JSON.stringify(ref) };
  const mark = afe(options.fallback);
  return options.format && mark ? { afe: mark, format: options.format } : { afe: mark };
}

/**
 * Die Herkunft, die der Marker-Compiler als Prop `__afe` an jede Komponente hängt, gehört nicht ins HTML: Komponenten,
 * die ihre übrigen Props auf ein Element verteilen, nehmen sie vorher heraus (sonst steht dort __afe="[object Object]").
 */
export function withoutProvenance<T extends Record<string, unknown>>(props: T): Omit<T, '__afe'> {
  const { __afe: _provenance, ...rest } = props;
  return rest;
}
/** Für Komponenten, die ihre Props an eine fremde Komponente weiterreichen (astro:assets <Image>): __afe ausblenden. */
export const NO_PROVENANCE = { __afe: undefined } as const;
