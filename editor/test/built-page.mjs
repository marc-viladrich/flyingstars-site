import path from 'node:path';
import {localizedHref} from '../../src/i18n/routing.mjs';
// Gebaute Datei einer Seite: EN/NL tragen seit dem Launch übersetzte Slugs (/en/prices/, /nl/prijzen/), deshalb nie
// den deutschen Pfad mit Sprachpräfix zusammensetzen. route ist der deutsche Quellpfad ('/', '/drohnenshow-preise/').
// locale darf 'de'/'en'/'nl' oder die alte Präfixform ''/'en/'/'nl/' sein.
export function builtPage(site,route,locale){
 const lang=String(locale).replace(/\/$/,'')||'de';
 return path.join(site,localizedHref(route,lang).replace(/^\/+/,''),'index.html');
}
