import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../src/content/contact.json' with {type:'json'};
import {contactSchema} from '../src/schemas/contact.mjs';
import {projectContact,contactText,legalContactDrift} from '../src/content/contact.mjs';
import {legalDocuments} from './check-contact-drift.mjs';
test('Eine Nummer besitzt Anzeige, Telefonlink und WhatsApp; Mail-Platzhalter und Rechtsdrift folgen derselben Quelle',()=>{
 assert.ok(contactSchema.safeParse(data).success);
 assert.deepEqual(legalContactDrift(legalDocuments()),[]);
 const changed=projectContact(contactSchema.parse({...data,phone:'0209 999 12 34',mobile:'01579 999 12 34',email:'probe@example.org',post:['FlyingStars GmbH','Teststraße 7','45888 Gelsenkirchen']}));
 assert.equal(changed.phone.href,'tel:+492099991234');
 assert.equal(changed.whatsapp.href,'https://wa.me/4915799991234');
 assert.equal(contactText('{{contact.email}} {{contact.phone.label}} {{contact.phone.href}}',changed),'probe@example.org 0209 999 12 34 tel:+492099991234');
 // Internationale Anzeige (Seitenbeschreibungen, Telefonknöpfe) folgt derselben Nummer
 assert.equal(contactText('{{contact.phone.international}}'),'+49 209 88306562');
 assert.equal(contactText('{{contact.phone.international}}',changed),'+49 209 9991234');
 // Rechtstexte tragen Telefon und Mail als {{contact.*}}: sie folgen der Quelle, nur die Anschrift bleibt eigener Text.
 const legal=legalDocuments();
 for(const {file,text} of legal){
  assert.ok(!/88306562|team@flyingstars\.art/.test(text),`${file} enthält noch fest geschriebene Kontaktdaten`);
  assert.ok(text.includes('{{contact.email}}'),`${file}: Mail-Platzhalter fehlt`);
  const resolved=contactText(text,changed);
  assert.ok(resolved.includes('probe@example.org')&&!resolved.includes('team@flyingstars.art'),`${file}: Mail folgt der Quelle`);
  if(file.endsWith('impressum.yaml'))assert.ok(resolved.includes('[+49 209 9991234](tel:+492099991234)'),`${file}: Telefon folgt der Quelle`);
 }
 const drift=legalContactDrift(legal,changed);
 assert.equal(drift.filter(f=>['email','phone.href'].includes(f.fact)).length,0);
 // Echte Drift bleibt sichtbar: geänderte Anschrift, fest eingetragene alte Mail statt Platzhalter
 assert.equal(drift.filter(f=>f.fact==='post.1').length,6);
 const stale=legal.map(d=>({...d,text:d.text.replaceAll('{{contact.email}}','alt@example.org')}));
 assert.equal(legalContactDrift(stale).filter(f=>f.fact==='email').length,6);
 assert.throws(()=>legalContactDrift([{file:'src/content/pages/impressum.yaml',text:'{{contact.fax}}'}]));
 assert.throws(()=>contactText('{{contact.unknown}}'));
 assert.ok(!contactSchema.safeParse({...data,phone:'tel:123'}).success);
});
