import {HOME_REEL,buildShot} from './home-reel.js';

// Sample the actual cut clock. Some shows start with all LEDs off.
export function firstLitTime(cut) {
  const out=[];
  for(let frame=0;frame/60<cut.hold;frame++) {
    for(let i=0;i<cut.pts.length;i++){
      cut.live(cut.pts[i],i,frame/60,out);
      if(out[3]>0.01 && (out[4]>0||out[5]>0||out[6]>0))return frame/60;
    }
  }
  throw Error('Das Motiv enthält kein sichtbares Bild.');
}

export async function openingCut(id) {
  if(!Object.hasOwn(HOME_REEL,id))throw Error('Unbekanntes Motiv: '+id);
  const cut=await buildShot(HOME_REEL[id],{fade:false});
  cut.stillAt=firstLitTime(cut);
  return cut;
}

// One paused field per document. Reuse its real camera, fitted bounds and
// light renderer without registering listeners for every replacement host.
let field, surface;
async function reelPoster(id) {
  const [cut,{createField}]=await Promise.all([openingCut(id),import('../show-field.js')]);
  return canvas=>{
    const {width:w,height:h,left}=canvas.getBoundingClientRect();
    if(!w||!h)throw Error('Die Bühne hat keine sichtbare Größe.');
    const mx=Math.max(0,Math.min(80,left,document.documentElement.clientWidth-left-w));
    if(!field){
      surface=document.createElement('canvas');
      surface.style.cssText='position:fixed;left:0;top:0;visibility:hidden;pointer-events:none';
      document.body.append(surface);
      field=createField(surface,{balanceLights:true,fitProjected:true,playFromStart:true});
      field.setPaused(true);
    }
    const margin=Math.min(240,Math.round(h*0.6)), H=Math.round(h+2*margin), W=Math.round(w+2*mx);
    surface.style.width=W+'px';surface.style.height=H+'px';
    field.relayout();
    const S=Math.min(W*0.36,H*(W<600?0.38:0.6)), top=(1-0.95*h/H)/2;
    const beat={...cut,area:{top,bottom:1-top,width:0.95*w/W,maxZoom:2}};
    field.show({beats:[beat]},300,Math.min(w/(2.3*S),h/(1.5*S)),{instant:true});
    canvas.width=Math.round(surface.width*w/W);
    canvas.height=Math.round(surface.height*h/H);
    canvas.getContext('2d').drawImage(surface,(canvas.width-surface.width)/2,(canvas.height-surface.height)/2);
  };
}

const cache=new Map(), rendered=new WeakMap(), pending=new WeakMap();
export async function paintPosters(doc,{signal,snapshotId}={}) {
  for(const canvas of doc.querySelectorAll('[data-scene-poster]')){
    if(signal?.aborted)return;
    const host=canvas.closest('section'), kind=canvas.dataset.scenePoster;
    const source=kind==='figure'?host.dataset.himmelFigure??'statia-oranjestad':host.dataset.reelOrder;
    const key=JSON.stringify([kind,source,host.classList.contains('media-left'),snapshotId,canvas.clientWidth,canvas.clientHeight]);
    if(rendered.get(canvas)===key)continue;
    const ticket={};pending.set(canvas,ticket);
    const current=()=>!signal?.aborted&&pending.get(canvas)===ticket&&canvas.isConnected;
    const ctx=canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    rendered.delete(canvas);
    if(!source||source==='none')continue;
    try{
      const id=source.split(',')[0];
      const identity=JSON.stringify([kind,id,snapshotId]);
      if(!cache.has(identity)){
        if(cache.size>=6)cache.delete(cache.keys().next().value);
        const load=kind==='figure'?import('./schwarm').then(m=>m.figurePoster(id)):reelPoster(id);
        cache.set(identity,load);
        load.catch(()=>cache.delete(identity));
      }
      const draw=await cache.get(identity);
      if(!current())continue;
      draw(canvas);
      rendered.set(canvas,key);
    }catch(error){
      if(!current())continue;
      ctx.fillStyle='#f6f1e8';ctx.font='14px sans-serif';ctx.fillText('Standbild nicht verfügbar',10,24);
      throw error;
    }
  }
}
