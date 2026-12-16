// FlyingStars launcher for the astro-frontend-editor runtime. `npm run editor`, `node editor/server.mjs` and the
// project-level `node relaunch/server.mjs` start here. The site supplies its adapter, its legacy names
// (compatibility) and, unless --site-root/AFE_SITE_ROOT says otherwise, its own checkout as the site root.
import {promises as fs} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {startNativeServers as start,runEditor as run,resolveRuntimeOptions as resolve,isMain} from 'astro-frontend-editor/runtime';
import {createFlyingStarsAdapter,compatibility} from './flyingstars-adapter.mjs';
export {builtRoutes} from 'astro-frontend-editor/runtime';

export const siteRoot=fileURLToPath(new URL('../',import.meta.url));
export const site=Object.freeze({createSite:createFlyingStarsAdapter,compatibility,defaults:{siteRoot}});
/** Runtime options with this site's defaults and legacy names. */
export const resolveRuntimeOptions=(input={})=>resolve({...input,compatibility,defaults:{siteRoot,...input.defaults}});
/** startNativeServers with the FlyingStars adapter unless the caller passes another one. */
export const startNativeServers=(input={})=>start({...site,...input});
export const runEditor=(args=process.argv.slice(2))=>run(args,site);

/** Cross-PID-namespace shutdown signal (Hetzner: PHP-FPM deploy hook vs SSH/Cron run in separate PID namespaces,
 * so `kill` cannot reach an editor started in the other namespace). When `AFE_STOP_FILE` appears on disk, run the
 * same graceful `started.shutdown()` as SIGTERM and exit cleanly. */
export function installStopFileWatcher(started,stopFile,{intervalMs=1000,exit=code=>process.exit(code)}={}){
 if(!stopFile||!started?.shutdown)return ()=>{};
 let stopping=false;
 const check=async()=>{
  if(stopping)return;
  try{await fs.stat(stopFile);}catch{return;}
  stopping=true;clearInterval(timer);
  await fs.rm(stopFile,{force:true}).catch(()=>{});
  console.log('Editor wird beendet (Stop-Signal-Datei) …');
  started.shutdown().then(()=>exit(0),error=>{console.error(error.message);exit(1);});
 };
 const timer=setInterval(check,intervalMs);timer.unref?.();
 started.editor?.once?.('close',()=>clearInterval(timer));
 void check();
 return ()=>clearInterval(timer);
}

if(isMain(import.meta.url)){
 try{import.meta.resolve('astro-frontend-editor/astro/markers');}catch{throw Error('Diese Integration benötigt das veröffentlichte AFE-Paket 0.6.0 (package.json). Bitte npm ci mit Zugriff auf GitHub Packages ausführen; siehe docs/editor-designsprache.md.');}
 const started=await runEditor();
 if(started&&process.env.AFE_STOP_FILE)installStopFileWatcher(started,process.env.AFE_STOP_FILE);
}
