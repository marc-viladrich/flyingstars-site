import {mediaLibrary as catalogue,mediaUsage,mediaUsers,collectionOf} from '../extensions/flyingstars/web/media-usage.mjs';
export {mediaUsage,mediaUsers,collectionOf};
export function library(records){
 const assets=new Map(records.filter(r=>r.type==='media').map(r=>[r.data.src,r]));
 const walk=value=>{if(!value||typeof value!=='object')return;if(typeof value.src==='string'&&'alt'in value&&!assets.has(value.src))assets.set(value.src,{id:'media/source-'+encodeURIComponent(value.src),type:'media',data:{src:value.src,width:value.width,height:value.height,title:value.alt||value.src.split('/').at(-1),defaultAlt:value.alt,mime:'image/jpeg'}});Object.values(value).forEach(walk);};
 records.filter(r=>r.type!=='media').forEach(r=>walk(r.data));return catalogue([...records.filter(r=>r.type!=='media'),...assets.values()]);
}

// A list's template text ("Neuer Inhalt") is never an image description or caption.
const PLACEHOLDER='Neuer Inhalt';
const own=text=>typeof text==='string'&&text.trim()&&text.trim()!==PLACEHOLDER?text:'';
const freshKey=()=>'k_'+Array.from(crypto.getRandomValues(new Uint8Array(10)),byte=>byte.toString(16).padStart(2,'0')).join('');
/** The image object written for a chosen asset. Replacing keeps the contextual alt text, caption and list key of the
 * entry; a new entry (no image yet: an appended gallery item) takes the asset's default alt text, an empty caption
 * when the shape has one, and a key of its own, so several appended copies of one template never share a key. */
export function selectImage(existing={},asset){
 const fresh=!existing?.src;
 const data={...existing,src:asset.data.src,alt:own(existing?.alt)||asset.data.defaultAlt||''};
 if('caption'in data)data.caption=own(data.caption);
 if('_key'in data&&(fresh||!data._key))data._key=freshKey();
 for(const key of ['width','height'])if(key in existing){if(!asset.data[key])throw Error('Für dieses Bild fehlen bestätigte Maße. Bitte zuerst hochladen.');data[key]=asset.data[key];}
 return data;
}
// Text fields edited beside the picture: the alt text always, the caption where the shape has one (project galleries).
const labels={alt:'Alternativtext',caption:'Bildunterschrift'},order=Object.keys(labels);
export function imageControl(item,path,options={},api){
 if(typeof api?.imageCard==='function')return api.imageCard(item,path,options);
 const {title,untitled=false}=options,{el,value,button,openMedia,fieldsFor,fieldControl}=api,image=value(item,path)||{};
 return el('div',{class:'media-field'},untitled?null:el('span',{class:'row-label',text:title||'Bild'}),image.src?el('img',{src:image.src,alt:'',style:'max-width:100%;max-height:180px;object-fit:contain'}):null,button('Bild ersetzen',()=>openMedia({id:item.id,path}),{icon:'image',cls:'inline-button'}),...fieldsFor(item).filter(f=>f.path.length===path.length+1&&path.every((p,i)=>p===f.path[i])&&Object.hasOwn(labels,f.path.at(-1))).sort((a,b)=>order.indexOf(a.path.at(-1))-order.indexOf(b.path.at(-1))).map(f=>fieldControl(item,f,{label:labels[f.path.at(-1)]})));
}

export async function chooseImage(existing,asset){
 if(('width'in existing||'height'in existing)&&(!asset.data.width||!asset.data.height)){
  const image=new Image();image.src=asset.data.src;try{await image.decode();}catch{throw Error('Das Originalbild konnte nicht geladen werden. Bitte erneut versuchen oder die Datei hochladen.');}
  if(!image.naturalWidth||!image.naturalHeight)throw Error('Die Bildmaße konnten nicht bestätigt werden.');
  asset={...asset,data:{...asset.data,width:image.naturalWidth,height:image.naturalHeight}};
 }
 return selectImage(existing,asset);
}
