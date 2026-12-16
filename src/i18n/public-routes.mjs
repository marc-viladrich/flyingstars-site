import {LOCALES,entryPath,localizedHref,localeOfId,sourceId} from './routing.mjs';
/** File identity and rendering kind determine the same route in Astro, AFE and delivery. */
export function contentRoute(collection,id,data={}){
 if(collection==='pages')return entryPath(id);
 if(collection==='posts')return localizedHref(`/blog/${sourceId(id)}/`,localeOfId(id));
 if(collection==='projects'&&data.showcase)return localizedHref(`/referenzen/${data.showcase.route}/`,localeOfId(id));
 return null;
}
export const SYSTEM_ROUTES=[{kind:'pricing',path:'/drohnenshow-preise/'},{kind:'blog',path:'/blog/'}];
export function publicRouteEntries({pages,projects,posts}){
 const routes=[
  ...pages.map(page=>({path:contentRoute('pages',page.id,page.data),kind:'page',page})),
  ...projects.filter(p=>!p.data.draft&&p.data.showcase).map(project=>({path:contentRoute('projects',project.id,project.data),kind:'case',project})),
  ...posts.filter(p=>!p.data.draft).map(post=>({path:contentRoute('posts',post.id,post.data),kind:'post',post})),
  ...LOCALES.flatMap(locale=>SYSTEM_ROUTES.map(({kind,path})=>({path:localizedHref(path,locale),kind}))),
  ...LOCALES.filter(locale=>locale!=='de').map(locale=>({path:localizedHref('/404/',locale),kind:'404'})),
 ];
 const seen=new Set();for(const route of routes){if(seen.has(route.path))throw Error('Doppelte öffentliche Route: '+route.path);seen.add(route.path);}
 return routes;
}
/** Bisherige öffentliche URL einer Route vor der URL-Umstellung (Dezember 2026): deutscher Quellpfad mit Sprachpräfix. */
export const previousPublicPath=(key,locale)=>locale==='de'?key:`/${locale}${key}`;
/** Abschnittsaliase der Vorgängerseite und früherer Stufen; Ziele als Quellschlüssel, jede Sprache eigens. Nur als
 * 301 in der Auslieferung (scripts/lib/public-delivery.mjs): Astro-Weiterleitungsseiten legten dafür Ordner an, und
 * der Hetzner-Front-Controller hängte an deren slashlose Form erst einen Schrägstrich an (zwei Sprünge). */
export const LEGACY_SECTION_ALIASES={
 '/projekte/':'/referenzen/',
 '/leistungen/':'/drohnenshow-preise/',
 // Moritz (URL-Tabelle Dezember 2026): /warum-wir/ hat keine eigene Seite mehr und führt zur Startseite.
 '/warum-wir/':'/',
 '/show-konfigurator/':'/drohnenshow-preise/#konfigurator',
 // Die Landingpage-Gruppe /drohnenshow/… hat keine eigene Übersichtsseite.
 '/drohnenshow/':'/',
};
/** Zusammengelegte Artikel: frühere Pfade → Quellschlüssel des verbleibenden Artikels. */
export const CONSOLIDATED_POST_ALIASES={
 '/en/blog/2025-08-05-netherlands-fireworks-ban-impact-on-new-years-celebrations-2026-new/':'/blog/2025-07-14-niederlande-feuerwerk-verbot/',
 '/en/netherlands-fireworks-ban-impact-on-new-years-celebrations-2026-new/':'/blog/2025-07-14-niederlande-feuerwerk-verbot/',
};
export const projectAliases=()=>[];
