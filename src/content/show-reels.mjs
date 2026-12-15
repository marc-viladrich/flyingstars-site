import { reelScenes } from '../scripts/show-sequence-direction.mjs';

// Hero-Schnitte aller Referenzshows. Sekunden in der Originalspur, Länge im Reel, optional Tempobogen.
// Die beiden ersten Fassungen werden weiter aus den bestehenden Pilot-Schnitten abgeleitet.
export const cuts = {
  bokkenrijders: ['Bokkenrijders', null],
  'extraschicht-duisburg': ['ExtraSchicht Duisburg', null],
  'fruehlingsshow-triple-z': ['Frühlingsshow Triple Z', [
    ['f01',5.7,18.3,1.58,.22], ['f05',.4,8.8,1.23], ['f06',.3,9.7,1.31],
    ['f08',5.35,9.85,1.04], ['f09',.6,11.3,1.64], ['f10',4.9,8,1.18,.44],
    ['f11',.9,9.4,1.26], ['f14',3.7,12.6,1.25], ['f15',.4,9.8,1.55],
    ['f17',.2,11.6,1.52], ['f18',.6,8.6,1.52],
  ]],
  nfl: ['NFL Berlin Game', [
    ['n01',18.8,34.4,1.44,.32], ['n02',3.9,24.3,1.68,.46], ['n03',9.4,23.5,1.43,-.1],
    ['n04',6.3,22,1.36], ['n05',2.8,10,1.18,-.16], ['n07',3.5,19.5,1.37],
    ['n08',14.2,29.3,1.97,-.14], ['n09-2',0,6.7,1.94,-.12],
  ]],
  'statia-oranjestad': ['Statia Day · Oranjestad', [
    ['s01',5.5,14,1.14], ['s02',8,37,1.25], ['s04',16,61,1.54], ['s05',12,47,1.45],
    ['s06',7,36,1.22], ['s08',7,26,1.4], ['s10',22,33.6,1.2,.46], ['s11',10,57,1.61],
    ['s13',13.5,41,1.4], ['s16',66,114,1.75,.48], ['s17',1,21,1.84],
  ]],
  'eon-hamburg': ['E.ON Hamburg', [
    ['e01',11,30,1.4], ['e02a',1.8,15.7,1.24,.49], ['e02',.7,6,1.35,.38],
    ['e03a',4.6,11,1.03], ['e03',.6,35,1.57,.35], ['e04',2,18.9,1.05],
    ['e05',5.5,20.2,1.58], ['e06',2,18.8,1.35], ['e07',1.6,19.7,1.43], ['e10',7,30,1.65],
  ]],
  'ruhrorter-hafenfest': ['Ruhrorter Hafenfest', [
    ['r01',8,29,1.33,.16], ['r02',12.4,31,1.96,.5], ['r03',27.7,52,1.8,.42],
    ['r04',11,24.9,1.63], ['r05',7.4,25.9,1.71], ['r06',12.5,27.7,1.53,.39],
    ['r07',15,30,1.39,.4], ['r08',4.3,28,1.84],
  ]],
  'fruehlingsfest-essen': ['Frühlingsfest Essen', [
    ['f01',11,31.56,2,-.12], ['f02',3.94,17.8,1.29], ['f04',4.78,11.5,1.23],
    ['f05',3.78,17,1.04], ['f08',0,21.33,2.7], ['f09',18.8,40.36,1.42],
    ['f09',60,69.8,1.06], ['f11',7,16.17,1.54,.51],
  ]],
  'hochzeit-recklinghausen': ['Hochzeit Recklinghausen', [
    ['h01',0,6,1.49], ['h02',1.1,7,1.52,.52], ['h03',0,20,1.85],
    ['h04',1,15,1.27,.41], ['h05',2,14,1.14], ['h07',0,2,1.27],
    ['h08',0,4,1.21], ['h10',0,4,1.42], ['h12',.5,11,1.83,-.16], ['h13',1.8,4.7,1.35],
  ]],
  'heiratsantrag-hugenpoet': ['Heiratsantrag Schloss Hugenpoet', [
    ['a01',0,6,1.52], ['a02',0,5,1.68], ['a04',0,9,2.17,.23],
    ['a05',0,7,2.55], ['a06',0,6,1.76], ['a07',0,20,2.03],
  ]],
  boellerciao: ['#Böllerciao · Lüneburg', [
    ['d01',14,30,1.44,.43], ['d02',1,17,1.26], ['d04',5.2,13.9,1.82,.38],
    ['d05',24.7,37.7,1.26,.39], ['d06',.6,17,1.21], ['d07',2.9,21,1.21,.38],
    ['d08',.2,15,1.51], ['d09',.7,18.8,1.86], ['d13',3.5,15.3,1.64],
  ]],
  'kein-bock-auf-nazis': ['Kein Bock auf Nazis', [
    ['k01',19,31.9,1.76,.36], ['k02',8.4,23.1,1.8,.3], ['k03',12,50.2,1.52],
    ['k04',5,21,1.54], ['k05',4.3,25.2,1.32,.42], ['k06',13.3,32.4,1.73],
    ['k06',65,82,1.73,.27], ['k07',8.7,17.6,1.74],
  ]],
};

export function selection(slug, index) {
  const [label, shots] = cuts[slug];
  const reel = shots ?? index.teaser.reel.filter(([id]) => slug !== 'extraschicht-duisburg' || id !== 'u01');
  return { label, reel };
}

// Fortsetzungen wie das Field Goal können im Reel allein stehen. Der Titel gehört
// immer zum ursprünglichen Motiv, unabhängig davon, welche Teile wir verwenden.
export function reelCards(index, titles) {
  let card = -1, thumb;
  const labels = new Map();
  for (const scene of index.scenes) {
    if (scene.storyOnly) continue;
    if (!scene.part) { card++; thumb = scene.id; }
    labels.set(scene.id, { thumb, title: titles[card] });
  }
  return reelScenes(index).map(scene => ({ ...scene, ...labels.get(scene.id) }));
}

// Feste Kamera über die gesamte Einstellung, auch im daraus erzeugten Kartenteaser.
// Die lange Show behält ihre eigene Kamera.
const highlightFrames = {
  'fruehlingsfest-essen': {
    f01: [[-.82,-.92],[.47,1.08]], // Kuh am Boden und später Luft über dem UFO
    f08: [[-.57,-.55],[.52,.40]], // auseinanderfliegende Iris
  },
  'fruehlingsshow-triple-z': {
    f09: [[-.85,-.66],[.85,.36]], // Kolibri mit ausgebreiteten Flügeln
  },
};

// Nur die Schnittliste dieser Seite geht ins HTML. Die Szenenliste bleibt für
// die Geschichte und den langen Schnitt vollständig, einschließlich Fortsetzungen.
export function withHeroCut(src, index) {
  const slug = src.split('/').at(-2);
  if (!Object.hasOwn(cuts, slug)) return index;
  const { reel } = selection(slug, index);
  const reelBoxes = highlightFrames[slug];
  return { ...index, teaser: { ...index.teaser, reel, reelBoxes } };
}
