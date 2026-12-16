import {attributePolicy} from '../extensions/flyingstars/web/preview.mjs';
import {inlineCodec} from './inline.mjs';
import {imageControl,chooseImage,library,mediaUsage,mediaUsers,collectionOf} from './media-browser.mjs';
import {reviewLocales,uniqueSection,keyedListChange} from './locale-review.mjs';
import {routeTools} from '../extensions/flyingstars/web/routing.mjs';
import {motifPicker,listItemSummary} from '../extensions/flyingstars/web/motif-picker.mjs';
const kinds={'package/':['Show-Pakete (alt)','package','Show-Pakete (alt)'],'person/':['Person','user','Team'],'media/':['Bild','image','Mediathek'],'page/':['Seite','file-text','Seiten'],'post/':['Blogartikel','newspaper','Blog'],'project/':['Projekt','folder-open','Projekte'],'site/':['Website-Daten','settings','Website-Daten'],'motif/':['Drohnenmotiv','layout-grid','Drohnenmotive'],'playlist/':['Konfigurator-Anlass','list-ordered','Konfigurator-Anlässe'],'faq/':['Frage','circle-help','FAQ']};
const name=record=>`${record.title} · ${/^\w+\/(en|nl)\//.exec(record.id)?.[1]?.toUpperCase()||'DE'}`;
const group=id=>id.split('/')[0];
export default [{name:'flyingstars/design',contractVersion:'1.0',hooks:{
 attributePolicy,isRuntime:node=>!!node.querySelector?.('canvas,video,form,[data-rotate]')||!!node.matches?.('canvas,video,form,[data-rotate]'),routeTools:()=>routeTools,recordKinds:()=>kinds,navigatorOrder:()=>['page','post','project','faq','person','media','motif','playlist','site','package'],
 languages:()=>({source:'de',locales:{}}),localeNames:()=>({de:'Deutsch',en:'English',nl:'Nederlands'}),
 pageChoices:records=>records.filter(r=>r.route).map(r=>({value:r.route,label:name(r),group:r.type==='post'?'Blog':r.type==='project'?'Projekte':'Seiten'})),
 pageGroups:()=>['Seiten','Projekte','Blog'],currentPage:(records,slug)=>records.find(r=>r.id==='page/'+slug)||records.find(r=>r.route===slug),navigatorName:name,
 navigation:records=>records.filter(r=>r.route).map(r=>({value:r.route,label:name(r)})),
 changeKinds:()=>Object.entries(kinds).map(([key,value])=>({test:id=>id.startsWith(key),title:value[2],icon:value[1]})),recordGroup:group,
 mediaLibrary:library,mediaUsage,mediaUsers,mediaCollection:collectionOf,isMedia:r=>r.type==='media',mediaSource:v=>v?.src,imageSummary:v=>({label:v?.caption?.trim()||v?.alt?.trim()||v?.src?.split('/').at(-1)||'Bild',thumb:v?.src}),mediaRecordFor:(records,id)=>records.find(r=>r.id===id)||null,mediaSelection:(v,assets=[])=>assets.find(a=>a.data.src===v?.src)?.id||null,selectedMedia:chooseImage,uploadedMediaId:uploaded=>uploaded.assetId,mediaUsageKeys:()=>['src','alt','width','height'],
 resolveReference:(records,value,reference)=>records.find(r=>r.address?.collection===reference?.collection&&r.address.id===value),referencePrefix:reference=>reference?.collection==='projects'?'project/':reference?.collection==='people'?'person/':null,referencedRecords:(records,reference)=>records.filter(r=>r.address?.collection===reference?.collection),mediaAssetSearch:asset=>[asset.data.title,asset.data.defaultAlt,asset.data.src],mediaSearchText:r=>r.data?.defaultAlt,
 beforeSave:reviewLocales,uniqueSection,siteChange:keyedListChange,optionalFieldAllowed:()=>true,canDelete:()=>false,isPage:item=>item.type==='page',
 omitRecordField:(_item,_data,path)=>['translationSourceHash','translationContractVersion','translationEvidence','translationReview','legacyPath'].includes(path[0])||path.at(-1)==='_key',inlineCodec:()=>'flyingstars/design-plain',
 // Drohnenmotive und Konfigurator-Anlässe: Zeilen mit Nachthimmel-Vorschau, Name, „ab N Drohnen“ (AFE 0.6)
 listItemSummary,
},widgets:{'flyingstars/image':{render:imageControl},'flyingstars/motif-picker':motifPicker},codecs:{'flyingstars/design-plain':inlineCodec}}];
