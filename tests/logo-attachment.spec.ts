import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {test,expect} from '@playwright/test';
// 08.12.2026 (Logo-Schaufenster): ein eigenes Logo wird nicht mehr im Browser umgerechnet. Es hängt als Original an der
// Anfrage (ohne Punkt-Vorschau); das Design-Team bereitet die Drohnen-Vorschau fürs Erstgespräch vor.
const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M10 10H90V90H10Z" fill="none" stroke="#ff0000" stroke-width="5"/></svg>';
const other='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="30" fill="none" stroke="#0055ff" stroke-width="4"/></svg>';
test.use({reducedMotion:'reduce'});
test('Schaufenster: Logo mitschicken → Vorschau mit ×, „Show mit Logo anfragen“ → echtes Multipart nur mit dem Original',async({page})=>{
 test.setTimeout(150000);
 const posts:Buffer[]=[]; const contentTypes:string[]=[]; const workers:string[]=[];
 page.on('worker',w=>workers.push(w.url()));
 // A real local mock receives bytes. WebKit's routing API omits file parts
 // from postDataBuffer(), so inspecting intercepted bodies cannot prove upload.
 const server=createServer(async(req,res)=>{
   res.setHeader('Access-Control-Allow-Origin','*');
   const chunks:Buffer[]=[];for await(const chunk of req) chunks.push(Buffer.from(chunk));
   contentTypes.push(req.headers['content-type']!);posts.push(Buffer.concat(chunks));res.setHeader('content-type','application/json');res.statusCode=posts.length===1?503:200;res.end(JSON.stringify(posts.length===1?{ok:false,detail:'mock failure'}:{ok:true,state:'sent',requestId:'test-id'}));
 });
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 const endpoint=`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/contact`;
 // Turnstile kann im Headless-Lauf nicht abschließen (auch auf main nicht); hier interessiert nur der Anhang.
 await page.route('https://challenges.cloudflare.com/**',route=>route.fulfill({contentType:'text/javascript',body:'window.turnstile={render(el,o){setTimeout(()=>o.callback("test-token"),10);return "w"},remove(){}};'}));
 try {
 await page.goto('/drohnenshow-preise/?anlass=logo&drohnen=200#konfigurator');
 await expect(page.locator('#cfg-showcase')).toBeVisible();
 await expect(page.locator('#cfg')).toHaveAttribute('data-showcase','flyingstars');
 await page.locator('#cfg-sc-file').setInputFiles({name:'our-logo.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg)});
 await expect(page.locator('#cfg-sc-attached')).toBeVisible();
 await expect(page.locator('#cfg-sc-filename')).toHaveText('our-logo.svg');
 await expect(page.locator('#cfg-sc-thumb')).toHaveJSProperty('complete',true);
 await expect(page.locator('#cfg-sc-drop')).toBeHidden();
 // das Feld „Euer Logo“ der Show zeigt denselben Anhang
 await expect(page.locator('#cfg-upload')).toHaveClass(/has-logo/);
 // der Himmel zeigt weiter das Schaufenster: nichts wurde umgerechnet
 await expect(page.locator('#cfg')).toHaveAttribute('data-showcase',/.+/);
 expect(workers.filter(url=>/logo-worker/.test(url))).toEqual([]);
 expect(posts).toHaveLength(0);
 await expect(page.locator('#cfg-sc-cta')).toHaveAttribute('href',/anlass=unternehmen/);
 await page.locator('#cfg-sc-cta').click();
 const form=page.locator('#inquiry-form');
 await form.evaluate((el,url)=>(el as HTMLFormElement).action=url,endpoint);
 await expect(form.locator('[data-logo-item=original]')).toContainText('our-logo.svg');
 await expect(form.locator('[data-logo-item=preview]')).toHaveCount(0);
 await expect(form.locator('[name=message]')).toHaveValue(/Eigenes Logo: mit der Anfrage geschickt/);
 await form.locator('[name=drohnen]').fill('');
 expect(posts).toHaveLength(0);
 await form.locator('label:has([name=anlass][value=unternehmen])').click();
 await form.locator('[name=ort]').fill('Osnabrück');await form.locator('[data-date-open]').check();
 await form.locator('[data-next]').click();await form.locator('[name=name]').fill('Logo Test');await form.locator('[name=email]').fill('test@example.test');
 await form.locator('button[type=submit]').click();
 await expect.poll(()=>posts.length).toBe(1);
 const body=posts[0].toString();expect(body).toContain('name="logo-original"; filename="our-logo.svg"');expect(body).toContain(svg);expect(body).not.toContain('name="logo-preview"');
 const received = await new Response(new Uint8Array(posts[0]),{headers:{'content-type':contentTypes[0]}}).formData();
 expect(await (received.get('logo-original') as File).text()).toBe(svg);
 expect(received.get('logo-preview')).toBeNull();
 await expect(form.locator('[data-form-status]')).toContainText('mock failure');
 await expect(form.locator('[data-logo-item=original]')).toContainText('our-logo.svg');
 await form.locator('button[type=submit]').click();
 await expect.poll(()=>posts.length).toBe(2);
 expect(posts[1].toString()).toContain(svg);
 await expect(form.locator('[data-logo-inquiry]')).toBeHidden();
 expect(await page.evaluate(()=>sessionStorage.getItem('flyingstars:logo-inquiry'))).toBeNull();
 } finally {server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
});
test('Show: „Euer Logo“ hängt die Datei an, ohne Umrechnung und ohne die Show zu verlassen; × entfernt sie',async({page})=>{
 const workers:string[]=[]; page.on('worker',w=>workers.push(w.url()));
 await page.goto('/drohnenshow-preise/?drohnen=200#konfigurator');
 await expect(page.locator('#cfg-field')).toHaveAttribute('data-points',/[0-9]+/);
 const occasion=await page.locator('#cfg-occasion input:checked').inputValue();
 await page.locator('#cfg-file').setInputFiles({name:'erstes-logo.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg)});
 await expect(page.locator('#cfg-upload')).toHaveClass(/has-logo/);
 await expect(page.locator('#cfg-upload')).toContainText('erstes-logo.svg');
 await expect(page.locator('#cfg-logo-off')).toBeVisible();
 await expect(page.locator('#cfg-occasion input:checked')).toHaveValue(occasion);
 await expect(page.locator('.cfg:has(#cfg)')).not.toHaveClass(/is-logomode/);
 const saved=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('flyingstars:logo-inquiry')||'null'));
 expect(saved?.original?.name).toBe('erstes-logo.svg');expect(saved?.preview).toBeNull();expect(saved?.drones).toBe(200);
 // ein zweites Logo ersetzt das erste, im Formular steht nur das zweite
 await page.locator('#cfg-file').setInputFiles({name:'zweites-logo.svg',mimeType:'image/svg+xml',buffer:Buffer.from(other)});
 await expect(page.locator('#cfg-upload')).toContainText('zweites-logo.svg');
 const form=page.locator('#inquiry-form');
 await expect(form.locator('[data-logo-item=original]')).toContainText('zweites-logo.svg');
 await expect(form.locator('[data-logo-item]')).toHaveCount(1);
 // ungültige Datei: Hinweis, der gültige Anhang bleibt
 await page.locator('#cfg-file').setInputFiles({name:'kaputt.png',mimeType:'image/png',buffer:Buffer.from('fake')});
 await expect(page.locator('#cfg-logo-status')).not.toBeEmpty();
 await expect(page.locator('#cfg-upload')).toContainText('zweites-logo.svg');
 await page.locator('#cfg-logo-off').click();
 await expect(page.locator('#cfg-upload')).not.toHaveClass(/has-logo/);
 await expect(form.locator('[data-logo-inquiry]')).toBeHidden();
 expect(await page.evaluate(()=>sessionStorage.getItem('flyingstars:logo-inquiry'))).toBeNull();
 expect(workers.filter(url=>/logo-worker/.test(url))).toEqual([]);
});
