import {referenceTeaserOf, teaserLabels} from '../../content/reference-teasers.mjs';
import {projectView} from '../../content/project-facts.mjs';
// Gemeinsame Logik für Referenzkarten (ProjectGrid, References): Adresse, Kennzahlen, Filterwerte.
import type { CollectionEntry } from 'astro:content';
import { videos } from '../../lib/videos.ts';
type Project = CollectionEntry<'projects'>;

import {OCCASION_IDS,projectOccasions} from '../../content/occasions.mjs';
export {OCCASION_IDS};
/** Haupt- und weitere Anlässe (Referenzfilter: eine Show erscheint unter jedem ihrer Anlässe). */
export const occasionsOf = (p: Project): string[] => projectOccasions(p.data);
// Drohnenzahl in drei Stufen, angelehnt an die Pakete (SPARK bis 150, darüber HORIZON, ab 300+ ODYSSEY-Größe)
export const DRONE_BANDS = [
  { id: 'bis-150', labelKey: 'references.upTo', test: (n: number) => n <= 150 },
  { id: '151-300', labelKey: 'references.medium', test: (n: number) => n > 150 && n <= 300 },
  { id: 'ueber-300', labelKey: 'references.over', test: (n: number) => n > 300 },
] as const;

/** Fallstudien liegen unter /referenzen/<route>/; andere Referenzen haben keine eigene Seite. */
export const hrefOf = (p: Project) => (p.data.showcase ? `/referenzen/${p.data.showcase.route}/` : undefined);
export const dronesOf = (p: Project) => projectView(p).data.drones ?? projectView(p).data.showcase?.drones;
export const yearOf = (p: Project) => projectView(p).data.date.getUTCFullYear();
export const bandOf = (p: Project) => { const n = dronesOf(p); return n ? DRONE_BANDS.find((b) => b.test(n))?.id : undefined; };
export const kickOf = (p: Project) => p.data.showcase?.category ?? [projectView(p).data.client, projectView(p).data.location].filter(Boolean).join(' · ');
export const sortProjects = (list: Project[]) => list.sort((a, b) => (a.data.showcase?.order ?? 999) - (b.data.showcase?.order ?? 999) || Number(b.data.featured) - Number(a.data.featured) || projectView(b).data.date.valueOf() - projectView(a).data.date.valueOf());

/** Referenz mit registriertem Showvideo (dieselbe Prüfung wie in ProjectCard). */
export const hasVideo = (p: Project) => { const clip = p.data.showcase?.heroVideo; return !!clip && Object.values(videos).some((src) => src === clip); };
/** Derselbe Vorrang für die Karte und ihren separaten Vorschau-Schalter. */
export const cardTeaser = (p: Project) => hasVideo(p) ? null : referenceTeaserOf(p.data.showcase?.sequence?.src);
/** Beschriftung des Vorschau-Knopfs (TeaserToggle) oder null, wenn die Karte weder Film noch Lichtvorschau hat.
 *  Gilt für /referenzen/ und die Referenz-Sections der Startseite; title = der auf der Karte gezeigte Titel. */
export const teaserControl = (p: Project, locale: string, title?: string) => {
  if (!hasVideo(p) && !cardTeaser(p)) return null;
  return teaserLabels(locale, title ?? p.data.showcase?.cardTitle ?? p.data.title);
};
/** Referenzen-Seite (Marc, 31.10.2026): zuerst die Shows mit Video in Fallstudien-Reihenfolge, danach alle anderen chronologisch, neueste zuerst. */
export const sortReferences = (list: Project[]) => list.sort((a, b) =>
  Number(hasVideo(b)) - Number(hasVideo(a))
  || (hasVideo(a) ? (a.data.showcase?.order ?? 999) - (b.data.showcase?.order ?? 999) : 0)
  || projectView(b).data.date.valueOf() - projectView(a).data.date.valueOf());

/** Einzige Karte, die auf /referenzen/ von selbst startet (Marc, 15.12.2026). Alle anderen spielen nur auf Absicht. */
export const autoplaysOnReferences = (p: Project) => p.data.showcase?.heroVideo === videos.bokkenrijders;

/** Referenzen, deren Lichtbild aus den Showdaten auch außerhalb der Referenzen-Seite das Standbild ist
 *  (Böllerciao: der rote durchgestrichene Böller, Marc 15.12.2026). */
const POSTER_STILLS = new Set(['boellerciao']);

export type CardStill = { kind: 'poster'; src: string } | { kind: 'image'; image: NonNullable<Project['data']['cover']> } | null;
/** Lichtbild, das unabhängig von der Seite als Standbild dient (POSTER_STILLS). */
export const posterStillOf = (p: Project) => {
  const slug = referenceTeaserOf(p.data.showcase?.sequence?.src)?.slug;
  return slug && POSTER_STILLS.has(slug) ? slug : undefined;
};
/** Referenzen, die die Startseite zeigt (ihre landingRefs-Sections). Diese Karten tragen auf /referenzen/ dasselbe
 *  Standbild wie auf der Startseite (Marc, 15.12.2026). */
export const homeReferenceIds = (sections: readonly { type: string; projects?: readonly string[] }[]) =>
  new Set(sections.flatMap((s) => s.type === 'landingRefs' ? s.projects ?? [] : []));
/**
 * Standbild jeder Referenzkarte aus einer Quelle, für Startseite, Landingpages und /referenzen/ (Marc, 15.12.2026:
 * „dieselben Standbilder wie auf der Startseite“). Videokarten zeigen ihr Cover; Karten mit Lichtvorschau auf
 * /referenzen/ ihr Lichtbild, außer sie stehen auch auf der Startseite (homeStill): dann das Startseiten-Foto.
 * Böllerciao zeigt überall sein Lichtbild. Die Lichtvorschau beim Zeigen bleibt davon unberührt.
 */
export function cardStill(p: Project, teaser: ReturnType<typeof cardTeaser> = null, homeStill = false): CardStill {
  const poster = posterStillOf(p) ?? (homeStill ? undefined : teaser?.slug);
  if (poster) return { kind: 'poster', src: `/media/referenzen/${poster}.svg` };
  return p.data.cover ? { kind: 'image', image: p.data.cover } : null;
}
