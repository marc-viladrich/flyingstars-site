// Laufzeit-Sections (Canvas, Video, Formular) und ihre Attribute beim Live-Abgleich der Vorschau. Die Bewegung im Rahmen
// steuert die Seite selbst: src/scripts/editor-motion.js (nur im Editor-Build) pausiert sie beim Bearbeiten und lässt sie in
// der Vorschau laufen; AFE markiert die Vorschau mit html.native-editor-preview.
const runtimeTypes = new Set(["showreelHero", "pricing", "sustainability", "logoBar", "team", "contactForm"]);
const runtimeSelector = "canvas,video,form,[data-scrolly],[data-rotate]";
const videoRuntimeAttrs = new Set(["src", "preload", "data-reel-live"]);
const videoSourceAttrs = new Set(["data-src", "data-src-small", "data-reel-sources", "data-case-reel-sources", "data-av1", "data-av1-small"]);

export const isRuntime=node=>runtimeTypes.has(node.dataset?.editorBlockType)||!!node.querySelector?.(runtimeSelector)||!!node.matches?.(runtimeSelector);

export function attributePolicy(node,name){
  if(node.tagName==='CANVAS'){
    if(!(name.startsWith('data-')||['width','height','style'].includes(name)))return undefined;
    if(!name.startsWith('data-'))return 'skip';
    if(name==='data-canvas-live'||!node.hasAttribute('data-canvas-live'))return 'unsafe';
    return undefined;
  }
  if(node.tagName==='VIDEO'){
    if(videoRuntimeAttrs.has(name))return 'skip';
    if(videoSourceAttrs.has(name))return node.hasAttribute('data-reel-live')?undefined:'unsafe';
  }
  return undefined;
}

// The frame and inspector run in separate realms. Read the actual server
// verdict from the active frame, including 0.10 where no hook is dispatched.
export function logoStatus(src,doc=globalThis.document){
  const view=doc?.getElementById?.('site-frame')?.contentDocument??doc;
  for(const node of view?.querySelectorAll?.('[data-logo-status]')??[]){
    for(const entry of [].concat(JSON.parse(node.dataset.logoStatus))){
      if(entry.src===src && entry.display!=='text')return {display:entry.display,reason:entry.reason};
    }
  }
}
// The Astro document owns the bundled scene code. No scene engine or server
// modules enter the editor shell's browser graph.
export async function presentPreview({document,mode,signal,snapshotId}){
  if(signal?.aborted)return 'document';
  const hosts=document.querySelectorAll('[data-scene-poster]');
  if(mode==='preview'||!hosts.length)return 'ready';
  const present=document.defaultView?.flyingStarsPosters;
  if(!present)return 'document';
  await present({signal,snapshotId});
  return signal?.aborted?'document':'ready';
}
