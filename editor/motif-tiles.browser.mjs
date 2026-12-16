// Browser-Nachweis AFE 0.6.0 (Chromium): echter Editor-Server auf einer isolierten Fixture mit eigenem State-Verzeichnis.
// Prüft den schlanken Editor-Zustand, die Seitenstruktur (Alt+Shift+O), die Motivzeilen in „Konfigurator-Anlässe“ und
// „Drohnenmotive“ (listItemSummary mit geladenen Nachthimmel-Vorschauen) und die Motiv-Auswahl eines Listeneintrags.
// Aufruf: node editor/motif-tiles.browser.mjs   (Screenshots nach AFE_EVIDENCE_DIR, Standard os.tmpdir()/fs-motif-tiles)
import {chromium,expect} from '@playwright/test';
import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {mkdir} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import {readFile} from 'node:fs/promises';import {fileURLToPath} from 'node:url';
import {startNativeServers,resolveRuntimeOptions} from './server.mjs';
import {i18nFixture} from './i18n-test-fixture.mjs';

const run=promisify(execFile),fixture=await i18nFixture(),stateDir=path.join(fixture.root,'state'),port=4773,origin=`http://127.0.0.1:${port}`;
const evidence=process.env.AFE_EVIDENCE_DIR||path.join(os.tmpdir(),'fs-motif-tiles');await mkdir(evidence,{recursive:true});
const username='proof-motifs-'+Date.now(),password='Temporary motif proof 2026!';
await run(process.execPath,[fileURLToPath(new URL('./manage-accounts.mjs',import.meta.url)),'add',username,'--name','Motif proof','--email',username+'@example.invalid','--state-dir',stateDir],{env:{PATH:process.env.PATH,HOME:process.env.HOME,EDITOR_NEW_PASSWORD:password},maxBuffer:1000000});
const options=resolveRuntimeOptions({env:{PATH:process.env.PATH},values:{siteRoot:fixture.source,stateDir,port,publicPort:port+1,preview:'static',auth:'on',remote:false,offlineMedia:'1',translationProvider:'fake'}});
const app=await startNativeServers({options,initialize:false});await app.builder.init();fixture.store.sync.close();
const report={};const errors=[];const api=[];let browser,page;
try{
 browser=await chromium.launch({headless:true});
 page=await (await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'})).newPage();page.setDefaultTimeout(45000);
 page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text());});page.on('pageerror',e=>errors.push('pageerror: '+e.message));
 page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/editor/api/session'))errors.push(r.status()+' '+r.url());});
 let stateResponse=null;page.on('response',r=>{const u=new URL(r.url());if(u.pathname.startsWith('/editor/api/')){api.push(r.request().method()+' '+u.pathname+' '+r.status());if(u.pathname==='/editor/api/state'&&r.status()===200)stateResponse=r;}});
 await page.goto(origin+'/editor/');
 await page.getByLabel('Benutzername',{exact:true}).fill(username);await page.getByLabel('Passwort',{exact:true}).fill(password);
 await page.getByRole('button',{name:'Anmelden'}).click();
 await expect(page.frameLocator('iframe').getByRole('textbox',{name:/^headline ·/i}).first()).toBeVisible({timeout:180000});
 await expect.poll(()=>stateResponse,{timeout:180000}).not.toBeNull();report.api=api;const state=stateResponse,body=await state.json();
 report.version=JSON.parse(await readFile(new URL('../node_modules/astro-frontend-editor/package.json',import.meta.url),'utf8')).version;
 report.state={bytes:(await state.body()).length,schemas:Object.keys(body.schemas||{}).length,records:body.records.length,recordsWithFields:body.records.filter(r=>'fields' in r||'containers' in r).length};
 expect(report.state.schemas).toBeGreaterThan(0);expect(report.state.recordsWithFields).toBe(0);

 // Seitenstruktur per Tastatur
 await page.keyboard.press('Alt+Shift+O');const outline=page.getByRole('complementary',{name:'Seitenstruktur'}).or(page.locator('[aria-label="Seitenstruktur"]'));
 await expect(outline.first()).toBeVisible();report.outlineItems=await outline.first().locator('li').count();expect(report.outlineItems).toBeGreaterThan(3);
 await page.screenshot({path:path.join(evidence,'1-seitenstruktur.png')});await page.keyboard.press('Alt+Shift+O');

 const openRecord=async(query,name)=>{
  await page.locator('#more').click();await page.getByRole('menuitem',{name:'Inhalte verwalten'}).click();
  const nav=page.getByRole('dialog');await nav.getByRole('searchbox',{name:'Inhalte durchsuchen'}).fill(query);
  await nav.getByRole('button',{name}).first().click();
 };
 const dialog=page.locator('body');
 // AFE 0.6: Listeneinträge mit Objekten sind .entry-toggle (Vorschau .entry-thumb, Name, Badge, Meta)
 const rows=async(scope)=>scope.locator('.entry-toggle').evaluateAll(list=>list.map(t=>({label:t.querySelector('.entry-label')?.textContent,badge:t.querySelector('.choice-badge')?.textContent??null,meta:t.querySelector('.entry-meta')?.textContent??null,src:t.querySelector('img.entry-thumb')?.getAttribute('src')??null,ok:!!t.querySelector('img.entry-thumb')&&t.querySelector('img.entry-thumb').complete&&t.querySelector('img.entry-thumb').naturalWidth>0})));
 const settle=async(scope)=>{for(const img of await scope.locator('img.entry-thumb').all())await img.scrollIntoViewIfNeeded().catch(()=>{});await page.waitForTimeout(500);};

 // Konfigurator-Anlässe: Anlass-Zeilen, dann die Motive eines Anlasses
 await openRecord('Anl',/Konfigurator-Anl/);await expect(dialog.locator('.entry-toggle').first()).toBeVisible();
 await settle(dialog);report.playlistRows=await rows(dialog);await page.screenshot({path:path.join(evidence,'2-anlaesse.png')});
 const first=dialog.locator('.entry').first();await first.locator('.entry-toggle').first().click();
 const items=first.locator('.entry-body .entry-toggle');await expect(items.first()).toBeVisible();
 await settle(first);report.itemRows=await rows(first.locator('.entry-body'));
 await items.first().scrollIntoViewIfNeeded();await page.screenshot({path:path.join(evidence,'3-anlass-motive.png')});
 // ein Motiv der Abfolge aufklappen: die Motiv-Auswahl
 await items.first().click();const itemBody=first.locator('.entry-body .entry').first().locator('.entry-body');
 const tiles=itemBody.locator('.choice-tiles .choice-tile'),trigger=itemBody.locator('.grouped-select-trigger');
 await expect(tiles.first().or(trigger.first())).toBeVisible();
 report.picker={tiles:await tiles.count(),select:await trigger.count(),current:await trigger.first().textContent()};
 expect(report.picker.tiles).toBe(0);
 await trigger.first().click();const pop=page.locator('.grouped-select-pop').filter({visible:true});await expect(pop).toBeVisible();
 report.picker.groups=await pop.locator('.grouped-select-heading').allTextContents();report.picker.options=await pop.locator('[role="option"]').count();
 report.picker.popHeight=Math.round((await pop.boundingBox()).height);
 await pop.locator('.grouped-select-search').fill('bagger');await expect(pop.locator('[role="option"]')).toHaveCount(1);
 report.picker.search=await pop.locator('[role="option"]').first().evaluate(o=>({name:o.querySelector('.choice-name')?.textContent,badge:o.querySelector('.choice-badge')?.textContent,meta:o.querySelector('.choice-meta')?.textContent}));
 await page.screenshot({path:path.join(evidence,'4-motiv-auswahl.png')});
 await pop.locator('[role="option"]').first().click();await expect(trigger.first()).toContainText('Bagger');
 report.picker.chosen=await trigger.first().textContent();report.picker.rowAfter=await items.first().locator('.entry-label').textContent();
 await page.screenshot({path:path.join(evidence,'4b-motiv-gewaehlt.png')});
 // Drohnenmotive
 await page.keyboard.press('Escape');await openRecord('Drohnenmotiv',/Drohnenmotive/);await expect(dialog.locator('.entry-toggle').first()).toBeVisible();
 await page.waitForTimeout(800);report.motifRows=await rows(dialog);
 await page.screenshot({path:path.join(evidence,'5-drohnenmotive.png')});
 report.errors=errors;
}catch(error){report.failure=String(error?.message||error).slice(0,600);report.api=api;report.errors=[...errors];report.url=page?.url();errors.push('failure');await page?.screenshot({path:path.join(evidence,'failure.png')}).catch(()=>{});}
finally{await browser?.close();app.store.sync.close();await new Promise(r=>app.editor.close(r));await new Promise(r=>app.publicServer.close(r));}
const summary={...report,playlistRows:report.playlistRows&&{count:report.playlistRows.length,loaded:report.playlistRows.filter(r=>r.ok).length,sample:report.playlistRows[0]},itemRows:report.itemRows&&{count:report.itemRows.length,loaded:report.itemRows.filter(r=>r.ok).length,sample:report.itemRows.slice(0,3)},motifRows:report.motifRows&&{count:report.motifRows.length,loaded:report.motifRows.filter(r=>r.ok).length,sample:report.motifRows[0]}};
console.log(JSON.stringify(summary,null,1));console.log('EVIDENCE',evidence);
process.exit(errors.length?1:0);
