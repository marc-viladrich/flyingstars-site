import { readFile } from 'node:fs/promises';
import { decodeTeaserFsb, sampleTeaserFrame } from '../scripts/reference-teaser-format.mjs';
import { TEASER_SLUGS } from '../content/reference-teasers.mjs';

// Einstellung und Zeitpunkt im Kurzschnitt, Lichtfarbe der Umgebung, optionaler Bildmittelpunkt.
// Der Build zeichnet die echten LED-Positionen. Kein Video- oder FST-Download fürs Standbild.
const frames = {
  'extraschicht-duisburg': [2, .5, '#126793'],
  'fruehlingsshow-triple-z': [2, .5, '#206e5d', 382, 216],
  'statia-oranjestad': [1, .5, '#105098'],
  'eon-hamburg': [1, .5, '#722842'],
  'ruhrorter-hafenfest': [2, .5, '#963a25'],
  'fruehlingsfest-essen': [1, .5, '#653bb9'],
  'hochzeit-recklinghausen': [0, .5, '#a34753'],
  'heiratsantrag-hugenpoet': [2, .5, '#924228'],
  boellerciao: [3, .5, '#9c2926'],
  'kein-bock-auf-nazis': [3, .5, '#ae5528'],
};

export async function referencePoster(slug) {
  if (!TEASER_SLUGS.includes(slug)) throw new Error('Unbekannte Show');
  const bytes = await readFile('public/media/projekte/'+slug+'/showfolge/teaser.fsb');
  const teaser = decodeTeaserFsb(bytes);
  const [index, time, sky, ox = 400, oy = 193] = frames[slug] ?? [0, .5, '#174476'];
  const shot = teaser.shots[index];
  const out = new Float32Array(teaser.maxTracks * 6);
  const {count} = sampleTeaserFrame(teaser,shot.start+shot.seconds*time,out,false);
  const points = [];
  for (let i=0; i<count*6; i+=6) {
    const [x,y,r,g,b,a] = out.subarray(i,i+6);
    if (a*Math.max(r,g,b) > 24) points.push({x,y,rgb:[r,g,b]});
  }
  if (!points.length) throw new Error('Dunkles Vorschaubild: '+slug);
  // Den Bildausschnitt unabhängig von den Kamerafahrten der Show wählen.
  const xs = points.map(p=>p.x), ys = points.map(p=>p.y);
  const cx = (Math.min(...xs)+Math.max(...xs))/2, cy = (Math.min(...ys)+Math.max(...ys))/2;
  const scale = Math.min(646/(Math.max(...xs)-Math.min(...xs)),306/(Math.max(...ys)-Math.min(...ys)));
  const paths = new Map();
  for (const {x,y,rgb} of points) {
    const peak = Math.max(...rgb);
    const color = rgb.map(c=>Math.round((.14+.86*Math.pow(c/peak,.68))*15).toString(16)).join('');
    const path = 'M'+Math.round(ox+(x-cx)*scale)+' '+Math.round(oy-(y-cy)*scale)+'h0';
    paths.set(color,(paths.get(color)??'')+path);
  }
  const d = [...paths].map(([color,path])=>'<path stroke="#'+color+'" d="'+path+'"/>').join('');
  const width = Math.min(6.6, 79/Math.sqrt(points.length));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">
<defs>
<radialGradient id="sky" cx="50%" cy="48%" r="65%"><stop stop-color="${sky}" stop-opacity=".32"/><stop offset="1" stop-color="${sky}" stop-opacity="0"/></radialGradient>
<linearGradient id="haze" x2="0" y2="1"><stop offset=".6" stop-color="#02030c" stop-opacity="0"/><stop offset="1" stop-color="${sky}" stop-opacity=".23"/></linearGradient>
<filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>
<g id="show" stroke-linecap="round" fill="none">${d}</g>
</defs>
<path fill="#06080f" d="M0 0H800V450H0Z"/><path fill="url(#sky)" d="M0 0H800V450H0Z"/><path fill="url(#haze)" d="M0 0H800V450H0Z"/>
<use href="#show" filter="url(#soft)" stroke-width="${(width*1.9).toFixed(1)}" opacity=".58"/>
<use href="#show" stroke-width="${width.toFixed(1)}"/></svg>`;
}
