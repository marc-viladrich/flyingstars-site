import { LOGO_FILE_LIMIT, validateLogoFile } from '../content/logo-attachments.mjs';
let selection = null;
let preparedAt = 0;
const storageKey = 'flyingstars:logo-inquiry';
/** 02.12. (Marc): die Punkte des Logos für den Himmel über dem Formular (himmel/schwarm.ts), getrennt vom Anhang, damit
 * der Schwarm auf jeder Seite nur diese kleine Liste liest und nie die Dateien. */
export const SKY_KEY = 'flyingstars:logo-sky';
const forgetSky = () => { try { sessionStorage.removeItem(SKY_KEY); } catch { /* ohne Speicher kein Logo am Himmel */ } };
const forgetStore = () => { try { sessionStorage.removeItem(storageKey); } catch { /* Storage may be blocked; ordinary enquiries still work. */ } forgetSky(); };
export const logoInquiryReady = (async () => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    if (!saved || Date.now() - saved.at > 30 * 60 * 1000) { forgetStore(); return; }
    const restore = value => value ? new File([Uint8Array.from(atob(value.data), c => c.charCodeAt(0))], value.name, { type:value.type }) : null;
    preparedAt = saved.at;
    selection = { original:restore(saved.original), preview:restore(saved.preview), drones:saved.drones, art:saved.art };
    for (const key of ['original','preview']) if (selection[key]) await validateLogoFile(selection[key], key === 'preview');
  } catch { selection = null; forgetStore(); }
})();
const notify = () => window.dispatchEvent(new Event('flyingstars:logo-inquiry'));
/** Zeitpunkt des aktuellen Anhangs: ändert sich nur mit einem neuen Logo, nicht beim Entfernen einer Kachel. */
export const logoInquiryVersion = () => (selection ? preparedAt : 0);
export const getLogoInquiry = () => {
  if (selection && Date.now()-preparedAt > 30*60*1000) { selection=null; forgetStore(); }
  return selection;
};
export function clearLogoInquiry() { selection = null; forgetStore(); notify(); }
export function removeLogoInquiry(key) { if (selection) { selection = { ...selection, [key]: null };
  if (key === 'preview') forgetSky(); // die Punkte-Vorschau ist das Bild am Himmel
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    if (saved) { saved[key] = null; sessionStorage.setItem(storageKey, JSON.stringify(saved)); }
  } catch { forgetStore(); }
  notify(); } }
const encode = async f => {
  let binary = ''; const bytes = new Uint8Array(await f.arrayBuffer());
  for (let i=0;i<bytes.length;i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
  return { name:f.name, type:f.type, data:btoa(binary) };
};
/** 08.12. (Logo-Schaufenster): ein eigenes Logo geht nur noch als Original mit der Anfrage, ohne Umrechnung in Punkte und
 * ohne Punkt-Vorschau (die bereitet das Design-Team fürs Erstgespräch vor). drones/art: die Show, die gerade eingestellt ist. */
export async function attachLogoFile(file, drones, art) {
  await validateLogoFile(file);
  const saved = { at:Date.now(), original:await encode(file), preview:null, drones, art };
  // Tab-scoped, expires after 30 minutes; a full quota fails visibly (the caller shows it) instead of dropping the file.
  sessionStorage.setItem(storageKey, JSON.stringify(saved));
  forgetSky(); // ohne Punkte kein eigenes Logo am Himmel über dem Formular
  preparedAt = saved.at; selection = { original:file, preview:null, drones, art };
  notify();
}
export async function prepareLogoInquiry(file, points, drones, art) {
  await validateLogoFile(file);
  const canvas = document.createElement('canvas'); canvas.width = 1000; canvas.height = 1000;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#071024'; ctx.fillRect(0,0,1000,1000);
  const xs=points.map(p=>p.x), ys=points.map(p=>p.y);
  const minX=Math.min(...xs), minY=Math.min(...ys), w=Math.max(...xs)-minX, h=Math.max(...ys)-minY;
  const scale=880/Math.max(w,h,0.01);
  for (const p of points) { ctx.fillStyle=`rgb(${p.c.join(',')})`; ctx.beginPath(); ctx.arc(500+(p.x-minX-w/2)*scale,500+(p.y-minY-h/2)*scale,3,0,Math.PI*2); ctx.fill(); }
  const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
  if (!blob || blob.size > LOGO_FILE_LIMIT) throw Error('attachment');
  const next = { original: file, preview: new File([blob], 'logo-preview.png', {type:'image/png'}), drones, art };
  // Tab-scoped, expires after 30 minutes, cleared on confirmed send/removal.
  // A full quota fails preparation visibly rather than silently dropping the attachment.
  const saved = { at:Date.now(), original:await encode(file), preview:await encode(next.preview), drones, art };
  sessionStorage.setItem(storageKey, JSON.stringify(saved));
  // Bildlage wie die Punkte-Vorschau (y nach unten), Farben 0–255; der Himmel dünnt selbst auf seinen Schwarm aus
  const r3 = (v) => Math.round(v * 1000) / 1000;
  try { sessionStorage.setItem(SKY_KEY, JSON.stringify({ at:saved.at, pts:points.map((p) => [r3(p.x), r3(p.y), ...p.c.map(Math.round)]) })); } catch { forgetSky(); }
  preparedAt = saved.at; selection = next;
  notify();
}
