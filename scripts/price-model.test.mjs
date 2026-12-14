import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../src/content/price-model.json' with {type:'json'};
import {priceModelSchema} from '../src/schemas/price-model.mjs';
import {listPrice,fromPrice,bookingDay,showQuote,floorDrones,tierSurcharge,TIER_IDS,DRONES_MIN,DRONES_MAX,DRONES_START,snapDrones,clampDrones,dronesToSlider,sliderToDrones,SLIDER_KNEE,dronesForPackage,dateTerms} from '../src/content/price-model.mjs';
import {packageForDrones} from '../src/content/show-packages.ts';

// Preismodell 2027 (Flo, Moritz, Marc, 12.12.2026). Zahlen aus Flos Entwurf (flyingstars-preise-2027.vercel.app).
test('Schema nimmt das Modell an und weist widersprüchliche Änderungen ab', () => {
  assert.ok(priceModelSchema.safeParse(data).success);
  assert.ok(!priceModelSchema.safeParse({...data,drones:{...data.drones,start:95}}).success, 'Startwert außerhalb');
  assert.ok(!priceModelSchema.safeParse({...data,tiers:[data.tiers[1],data.tiers[0],data.tiers[2]]}).success, 'Stufenfolge ist fest');
  assert.ok(!priceModelSchema.safeParse({...data,base:{...data.base,drones:150}}).success, 'Basis-Paket an der Untergrenze');
});

test('Ohne Termin der volle Basispreis (7.900 € = Ab-Preis), jede weitere Drohne und Design linear', () => {
  assert.deepEqual([DRONES_MIN, DRONES_START, DRONES_MAX], [100, 200, 1500]);
  assert.equal(floorDrones(10), 100);
  assert.deepEqual(TIER_IDS.map(tierSurcharge), [0,2900,9900]);
  for (const tier of TIER_IDS) for (let n = 100; n <= 3000; n++) {
    const price = 7900 + (n - 100)*79 + tierSurcharge(tier);
    assert.equal(listPrice(n,tier),price);
    assert.equal(fromPrice(n,tier),price);
    assert.equal(showQuote(n,tier).amount,price);
  }
  assert.equal(fromPrice(40),7900);
  assert.equal(fromPrice(200),15800);
});

// FlyingStars, 14.12.2026: Aufpreise in der Hauptsaison (April–Oktober Mo–Do +400, Fr–So und Silvester +800, November–März 0),
// ein einziger Rabatt: 10 % ab sechs Kalendermonaten Vorlauf, nur ab discounts.early.minDrones (150) Drohnen.
test('Saisonaufpreis nach Monat und Wochentag, Frühbucher ab sechs Kalendermonaten und erst ab 150 Drohnen', () => {
  assert.equal(bookingDay(new Date('2027-01-31T23:30:00Z')).getDate(),1);
  assert.equal(bookingDay(new Date('2027-05-01T22:30:00Z')).getDate(),2);
  assert.deepEqual(data.dates,{weekday:400,peak:800});
  assert.equal(data.discounts.early.minDrones,150);
  const today = new Date(2026,11,13);
  // Saisongrenzen 31.03./01.04., 31.10./01.11., Silvester; Frühbucherfrist ab 13.06.2027
  for(const [date,season,surcharge,early] of [
    ['2027-01-03','off',0,false],['2026-12-31','peak',800,false],['2027-03-31','off',0,false],
    ['2027-04-01','weekday',400,false],['2027-04-02','peak',800,false],['2027-06-12','peak',800,false],
    ['2027-06-13','peak',800,true],['2027-06-14','weekday',400,true],['2027-10-31','peak',800,true],
    ['2027-11-01','off',0,true],['2027-12-30','off',0,true],['2027-12-31','peak',800,true]
  ]) {
    assert.deepEqual(dateTerms(date,today),{dated:true,season,surcharge,early},date);
    for (const [drones,base] of [[100,7900],[140,11060],[149,11771],[150,11850],[200,15800]]) {
      const result = showQuote(drones,'freie-hand',date,today), discount = early && drones >= 150 ? 10 : 0;
      assert.equal(result.list,base+surcharge,`${date} ${drones}`);
      assert.equal(result.discount,discount,`${date} ${drones}`);
      assert.equal(result.amount,(base+surcharge)*(100-discount)/100,`${date} ${drones}`);
    }
  }
  for(const invalid of ['','2027-02-29','2026-12-12','2027-04-31','2027-1-01']) assert.deepEqual(dateTerms(invalid,today),{dated:false,season:null,surcharge:0,early:false});
  assert.equal(dateTerms('2028-02-29',new Date(2027,7,31)).early,true);
  assert.equal(dateTerms('2028-02-28',new Date(2027,7,31)).early,false);
  // Rabatt auf Basis + Drohnen + Design + Saison
  assert.equal(showQuote(200,'gemeinsam','2027-07-03',today).amount,(15800+2900+800)*0.9);
  assert.equal(showQuote(151,'freie-hand','2027-11-01',today).amount,10736.1);
  // Tabelle in docs/preise-termin-und-paket.md
  assert.deepEqual(['2027-02-10','2027-05-04','2027-05-08'].map(d=>showQuote(100,'freie-hand',d,today).amount),[7900,8300,8700]);
  assert.deepEqual(['2027-02-10','2027-05-04','2027-05-08'].map(d=>showQuote(200,'freie-hand',d,today).amount),[15800,16200,16600]);
  assert.deepEqual(['2027-11-10','2027-07-06','2027-07-03'].map(d=>showQuote(200,'freie-hand',d,today).amount),[14220,14580,14940]);
});

test('Drohnenzahl: Bereich, Schritt und alte Paket-Links', () => {
  assert.equal(snapDrones(204), 200); assert.equal(snapDrones(5), 100); assert.equal(snapDrones(4000), 1500);
  assert.equal(clampDrones(4000), 1500);
  assert.equal(clampDrones(137), 137); assert.equal(clampDrones(99), 100); assert.equal(clampDrones(NaN), 200);
  assert.deepEqual(['SPARK', 'horizon', 'ODYSSEY', 'offen', null].map(dronesForPackage), [100, 200, 300, undefined, undefined]);
  // die alten Paket-Links öffnen die Vorschau in derselben Fassung wie früher
  assert.deepEqual([100, 200, 300].map(packageForDrones), ['SPARK', 'HORIZON', 'ODYSSEY']);
});

test('Regler: 100–300 Drohnen auf zwei Dritteln der Spur, 300–1.500 auf dem letzten Drittel (Flo)', () => {
  assert.equal(dronesToSlider(100), 0); assert.equal(dronesToSlider(DRONES_MAX), 1);
  assert.ok(Math.abs(dronesToSlider(SLIDER_KNEE.drones) - 2 / 3) < 1e-12);
  assert.ok(Math.abs(dronesToSlider(200) - 1 / 3) < 1e-12);
  for (let n = DRONES_MIN; n <= DRONES_MAX; n += 10) assert.equal(sliderToDrones(dronesToSlider(n)), n, `${n} hin und zurück`);
  let last = 0;
  for (let u = 0; u <= 1; u += 0.001) { const n = sliderToDrones(u); assert.ok(n >= last && n % 10 === 0); last = n; }
  // im unteren Teil ist eine Zehnerstufe deutlich breiter als oben
  assert.ok(dronesToSlider(110) - dronesToSlider(100) > 3 * (dronesToSlider(DRONES_MAX) - dronesToSlider(DRONES_MAX - 10)));
  // die Preistabelle stellt den Regler (1.000 Positionen) auf ihre Zeilen: jede Zehnerzahl hat eine eigene Position
  for (let n = DRONES_MIN; n <= DRONES_MAX; n += 10) assert.equal(sliderToDrones(Math.round(dronesToSlider(n) * 1000) / 1000), n, `${n} über ganzzahlige Reglerposition`);
});

// Der Frühbucherrabatt steht als Geschäftsfakt (Prosa-Wächter check-business-drift) und im Preismodell (Rechner): beide gleich.
import {PRICE_MODEL} from "../src/content/price-model.mjs";
import {BUSINESS_FACTS} from '../src/content/business-facts.mjs';
import {offerTextCore} from '../src/content/offer-core.mjs';
test('Frühbucherrabatt: Geschäftsfakt und Preismodell stimmen überein, Rabatt und Drohnen-Grenze als Platzhalter',()=>{
 assert.equal(PRICE_MODEL.discounts.early.percent,BUSINESS_FACTS.earlyBookingPercent.value);
 assert.equal(offerTextCore('{{price.discount.early}}','de',{}),'10 %');
 assert.equal(offerTextCore('{{price.discount.earlyMinDrones}}','de',{}),'150');
 assert.equal(offerTextCore('{{price.from}}','de',{}),'7.900 €');
 assert.throws(()=>offerTextCore('{{price.discount.weekday}}','de',{}),/Unbekannter Preisfakt/);
 assert.throws(()=>offerTextCore('{{price.discount.winter}}','de',{}),/Unbekannter Preisfakt/);
 assert.throws(()=>offerTextCore('{{price.discount.spring}}','de',{}),/Unbekannter Preisfakt/);
});
