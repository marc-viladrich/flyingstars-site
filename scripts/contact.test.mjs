import test from 'node:test';
import assert from 'node:assert/strict';
import { SmtpRejection } from '../src/server/smtp.mjs';
import { contactPost, onRequestPost } from '../functions/api/contact.ts';
function request(fields) {
  const data = new FormData();
  for (const [key,value] of Object.entries(fields)) data.set(key,value);
  return new Request('https://example.test/api/contact',{method:'POST',headers:{Accept:'application/json'},body:data});
}
const details = {name:'Marc',email:'marc@example.test',anlass:'unternehmen',datum:'2026-12-01',ort:'Osnabrück',art:'3d',drohnen:'250',budget:'19.900 €',telefon:'01234'};
test('Unconfigured inquiry accepts reference fields and reports that nothing was sent',async()=>{
 const result=await onRequestPost({request:request(details),env:{}});
 assert.equal(result.status,200);assert.deepEqual(await result.json(),{ok:true,state:'not-configured'});
});
test('Every show detail reaches the transactional mail without changing the visitor reply-to',async()=>{
 let mail;
 const post = contactPost(async (config, site, message) => { mail = message; });
 const result=await post({request:request({...details,message:'Unser Produktlaunch'}),env:{SMTP_HOST: 'smtp.example.test', SMTP_PORT: '465', SMTP_USER: 'test-user', SMTP_PASS: 'test-pass', CONTACT_FROM:'sender@example.test',CONTACT_TO:'recipient@example.test'}});
 assert.equal(result.status,200);assert.deepEqual(mail.replyTo,{email:details.email,name:details.name});
 for (const [key,value] of Object.entries(details)) assert.ok(mail.text.includes(value),`${key} missing from actual mail`);
 assert.ok(mail.text.includes('anlass: Unternehmen (unternehmen)'),'Anlass im Postfach mit zentraler Bezeichnung');
 assert.ok(mail.text.includes('art: 3D Show (3d)'),'Art der Show im Postfach lesbar (02.12.)');
 assert.ok(mail.text.includes('budget: 19.900 €'));
 assert.ok(mail.text.includes('Unser Produktlaunch'));
});
test('Unsupported occasions and injected extra headers are rejected at the endpoint',async()=>{
 for(const invalid of [{anlass:'unknown'},{telefon:'123\r\nBcc: attacker@example.test'},{drohnen:'999999'},{art:'4d'},{budget:'x\r\nBcc: attacker@example.test'}]){
  const result=await onRequestPost({request:request({...details,...invalid}),env:{}});assert.equal(result.status,400);
 }
});

test('Only provider acceptance confirms a lead UUID; honeypot, preview and failures cannot', async () => {
 const env = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '465', SMTP_USER: 'test-user', SMTP_PASS: 'test-pass', CONTACT_FROM: 'sender@example.test', CONTACT_TO: 'recipient@example.test' };
 let calls = 0;
 let post = contactPost(async () => { calls++; });
 const honeypot = await post({ request: request({ ...details, website: 'bot' }), env });
 assert.deepEqual(await honeypot.json(), { ok: true, state: 'sent' });
 assert.equal(calls, 0);
 const preview = await post({ request: request(details), env: {} });
 assert.equal((await preview.json()).requestId, undefined);
 const sent = await post({ request: request(details), env });
 const confirmation = await sent.json();
 assert.equal(confirmation.ok, true); assert.equal(confirmation.state, 'sent');
 assert.match(confirmation.requestId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 post = contactPost(async () => { throw new SmtpRejection(550); });
 const failed = await post({ request: request(details), env });
 assert.equal(failed.status, 502); assert.equal((await failed.json()).requestId, undefined);
 post = contactPost(async () => { throw new Error('timeout'); });
 const timeout = await post({ request: request(details), env });
 assert.equal(timeout.status, 503); assert.equal((await timeout.json()).requestId, undefined);
});
test('Pages from before 02.12. (cached) still send a package',async()=>{
 const result=await onRequestPost({request:request({...details,art:'',budget:'',paket:'HORIZON'}),env:{}});assert.equal(result.status,200);
});
