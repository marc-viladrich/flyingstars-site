import { createPlayer } from '../../../src/scripts/show-sequence.js';
import { highlightReel } from '../../../src/scripts/show-sequence-direction.mjs';
import { createSweep } from './licht.mjs';

const { assets, shows } = JSON.parse(document.getElementById('data').textContent);
window.fetch = async path => {
  if (!Object.hasOwn(assets,path)) throw Error('Showspur fehlt: ' + path);
  const bytes = Uint8Array.from(atob(assets[path]), c=>c.charCodeAt(0));
  return new Response(new Response(bytes).body.pipeThrough(new DecompressionStream('gzip')));
};
const $ = id => document.getElementById(id);
const show = $('show'), scene = $('scene'), speed = $('speed'), toggle = $('toggle'), seek = $('seek');
const controls = document.querySelectorAll('button,select,input');
let player, paused = matchMedia('(prefers-reduced-motion: reduce)').matches, short = true;
const seconds = t => t.toFixed(1).replace('.',',');
shows.forEach((s,i) => show.add(new Option(s.label,i)));
function pause(value) {
  paused = value;
  toggle.textContent = value ? 'Abspielen' : 'Pause';
  player.setPaused(value);
}
async function pick(highlights) {
  short = highlights;
  for (const c of controls) c.disabled = true;
  $('busy').hidden = false;
  $('error').textContent = '';
  try {
    player?.dispose();
    const s = shows[+show.value], canvas = document.createElement('canvas');
    $('stage').replaceChildren(canvas);
    const plan = {frames: [], cuts: {}, ...s.index.teaser, reel:s.reel};
    const titles = short ? s.scenes.map(x=>x.title) : s.titles;
    canvas.index = short ? {...s.index, scenes:s.scenes, teaser:plan, maxCachedClips:0} : s.index;
    const reel = highlightReel(plan,s.scenes);
    const sweep = createSweep(reel,s.index.tracks);
    canvas.output = (lit,t,view,room) => {
      if (!highlights) return lit;
      seek.value = t;
      $('time').textContent = seconds(t) + ' / ' + seconds(s.duration) + ' s';
      return sweep(lit,t,view,room);
    };
    $('fast').setAttribute('aria-pressed',String(short));
    $('full').setAttribute('aria-pressed',String(!short));
    $('scrub').hidden = !short;
    seek.max = s.duration - .001;
    scene.replaceChildren(...titles.map((title,i) => new Option(String(i+1).padStart(2,'0')+'  '+title,i)));
    $('meta').textContent = titles.length+' Motive · '+s.index.tracks+' Drohnen';
    $('position').textContent = (+show.value+1)+' / '+shows.length;
    player = await createPlayer({ canvas, highlights:short, src:s.src,
      room: r=>({x:0,y:0,w:r.width,h:r.height}), onScene: i=>{scene.value=i;} });
    player.setPaused(true);
    player.setSpeed(+speed.value);
    if (short) player.seek(paused ? reel.shots[0].seconds*.57 : .2);
    else if (paused) await player.go(0);
    $('busy').hidden = true;
    await player.prepare();
    pause(paused);
  } catch (e) {
    $('error').textContent = e.message;
    throw e;
  } finally {
    $('busy').hidden = true;
    for (const c of controls) c.disabled = false;
  }
}
$('prev').onclick = () => { show.value=(+show.value+shows.length-1)%shows.length; return pick(short); };
$('next').onclick = () => { show.value=(+show.value+1)%shows.length; return pick(short); };
show.onchange = () => pick(short);
$('fast').onclick = () => pick(true);
$('full').onclick = () => pick(false);
speed.onchange = () => player.setSpeed(+speed.value);
toggle.onclick = () => pause(!paused);
seek.oninput = () => { pause(true); player.seek(+seek.value); };
scene.onchange = () => player.go(player.cardOf.indexOf(+scene.value),{restart:true});
pick(true);
