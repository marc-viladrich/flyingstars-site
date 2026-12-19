// Pure shot-ID list matching Object.keys(HOME_REEL) in src/scripts/himmel/home-reel.js (guarded by editor/scene-poster.test.mjs)
// so schemas and browser controls never pull scene-rendering code into the editor bundle.
export const HOME_SHOT_IDS = Object.freeze([
  'feuerwerk','logo','phoenix','gt','fledermaeuse','bokkenrijders','astronaut','satellit',
  'galaxie','sprung','delfin','krake','wal','elphi','schall','display','auge','biene',
  'hund','torte','konfetti','weinglas','dampflok','schloss','augen','drache','taube',
  'rentier','kuppel','countdown',
]);
export const MEDIA_MODES = /** @type {const} */ (['none','image','gallery','reel']);
export function sectionMedia(section) {
  const mode = section.mediaMode ?? (section.gallery ? 'gallery' : section.image ? 'image' : 'none');
  return {
    mode, side:section.mediaSide ?? 'right',
    image:mode==='image' ? section.image : undefined,
    gallery:mode==='gallery' ? section.gallery : undefined,
    order:mode==='reel' ? section.reel?.order ?? HOME_SHOT_IDS : undefined,
  };
}
