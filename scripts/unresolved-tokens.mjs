import {readdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// Redaktionelle Platzhalter ({{price.*}}, {{duration.*}}, {{contact.*}} …) werden beim Rendern aufgelöst. Bleibt einer
// stehen, weil eine Komponente ein Feld ohne factText ausgibt, sehen Besucher*innen „{{duration.outdoor.min}}“ (live am
// 17.12.2026 in den Ablaufschritten Werbung/Hochzeit, alle Sprachen). Diese Prüfung liest das fertige HTML, also genau
// das, was ausgeliefert wird, und lässt den Build scheitern; der Host schaltet dann nicht um (deploy/hetzner/kit/tick.sh).
export const TOKEN=/\{\{\s*[A-Za-z][\w-]*(?:\.[\w-]+)+\s*\}\}/g;

/** Alle unaufgelösten Platzhalter im gebauten HTML, je Datei. */
export function findUnresolvedTokens(dist){
  const root=dist instanceof URL?fileURLToPath(dist):dist,hits=[];
  for(const file of readdirSync(root,{recursive:true}))if(String(file).endsWith('.html')){
    const found=[...new Set(readFileSync(`${root}/${file}`,'utf8').match(TOKEN)??[])];
    if(found.length)hits.push({file:String(file),tokens:found});
  }
  return hits;
}

export function unresolvedTokens(){
  return {name:'flyingstars:unresolved-tokens',hooks:{'astro:build:done':({dir})=>{
    const hits=findUnresolvedTokens(dir);
    if(hits.length)throw Error(`Unaufgelöste Platzhalter im ausgelieferten HTML:\n${hits.map((h)=>`  ${h.file}: ${h.tokens.join(', ')}`).join('\n')}`);
  }}};
}
