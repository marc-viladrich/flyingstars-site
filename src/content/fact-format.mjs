// Berechnete Fakten-Vorkommen (AFE decision-002 B3): Ein Wert, den die Seite aus einer Faktenreferenz formatiert
// ({fact, display} → „150+“, {project, field, display} → „29. Juni 2024“), steht im Editor-Build mit
// data-afe-format="<id>" und der Rohreferenz in data-afe-source am Element. Der Rahmen des Editors projiziert ihn mit
// demselben Formatierer aus dem Entwurf, ohne Server-Render (editor/extensions/flyingstars/web/formatters.mjs).
// Dieses Modul ist browser-tauglich (nur JSON und reine Funktionen) und die einzige Formatierung für Astro und Rahmen:
// FactList, CaseStudy und LandingPrice geben genau formatFact(...) aus, darum ist die lokale Ausgabe gleich der Astro-Ausgabe.
import {BUSINESS_FACTS,businessValue} from './business-facts.mjs';
import {PROJECT_FACTS,projectValue,readableDate} from './project-facts.mjs';
import {formatNumber,localeFormat} from '../i18n/routing.mjs';

export const FACT_FORMATS=Object.freeze({
 /** {fact, display} → businessValue */
 business:'flyingstars/business-fact',
 /** {project, field, display} → projectValue */
 project:'flyingstars/project-fact',
 /** Eckdaten einer Fallstudie: readableDate, dann projectValue (Datum ausgeschrieben) */
 credit:'flyingstars/project-credit',
 /** Kennzahl einer Fallstudie: projectValue, dann formatNumber */
 number:'flyingstars/project-number',
});
export const FACT_FORMAT_IDS=Object.freeze(Object.values(FACT_FORMATS));

export const isBusinessRef=value=>!!value&&typeof value==='object'&&typeof value.fact==='string';
export const isProjectRef=value=>!!value&&typeof value==='object'&&typeof value.project==='string'&&typeof value.field==='string';
export const isFactRef=value=>isBusinessRef(value)||isProjectRef(value);
/** Das Standardformat einer Referenz, wie FactList sie ausgibt. */
export const factFormatOf=value=>isBusinessRef(value)?FACT_FORMATS.business:isProjectRef(value)?FACT_FORMATS.project:undefined;

/**
 * Der sichtbare Text einer Faktenreferenz in einem Format. `businessFacts`/`projectFacts` sind die Daten (Standard: die
 * gebauten JSON-Dateien); der Rahmen gibt den Entwurf mit. Wirft wie die Seite bei unbekannten Fakten.
 */
export function formatFact(id,ref,locale='de',{businessFacts=BUSINESS_FACTS,projectFacts=PROJECT_FACTS}={}){
 if(id===FACT_FORMATS.business){if(!isBusinessRef(ref))throw Error('Keine Geschäftsfaktenreferenz');return String(businessValue(ref,locale,businessFacts));}
 if(!isProjectRef(ref)){
  // Ein eigener Wert statt Referenz: Zahl wie die Seite formatiert, Text ohne Platzhalter unverändert. Text mit
  // Platzhaltern löst nur factText vollständig auf (serverseitig): null = der Rahmen wartet auf den Server-Render.
  if(typeof ref==='number')return id===FACT_FORMATS.number?formatNumber(ref,localeFormat(locale)):String(ref);
  return typeof ref==='string'&&!ref.includes('{{')?ref:null;
 }
 if(id===FACT_FORMATS.project)return String(projectValue(ref,locale,projectFacts));
 if(id===FACT_FORMATS.credit)return String(projectValue(readableDate(ref,projectFacts),locale,projectFacts));
 if(id===FACT_FORMATS.number)return formatNumber(projectValue(ref,locale,projectFacts),localeFormat(locale));
 throw Error('Unbekanntes Faktenformat: '+id);
}
