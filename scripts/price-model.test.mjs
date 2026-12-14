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

test('Günstigster Termin vor Frühbuchung, jede weitere Drohne und Design linear', () => {
  assert.deepEqual([DRONES_MIN, DRONES_START, DRONES_MAX], [100, 200, 1500]);
  assert.equal(floorDrones(10), 100);
  assert.deepEqual(TIER_IDS.map(tierSurcharge), [0,2900,9900]);
  for (const tier of TIER_IDS) for (let n = 100; n <= 3000; n++) {
    const price = 7100 + (n - 100)*79 + tierSurcharge(tier);
    assert.equal(listPrice(n,tier),price);
    assert.equal(fromPrice(n,tier),price);
    assert.equal(showQuote(n,tier).amount,price);
  }
  assert.equal(fromPrice(40),7100);
  assert.equal(fromPrice(200),15000);
});

test('Drei Terminpreise und nur der Frühbucherrabatt, ab sechs Kalendermonaten', () => {
  assert.equal(bookingDay(new Date('2027-01-31T23:30:00Z')).getDate(),1);
  assert.equal(bookingDay(new Date('2027-05-01T22:30:00Z')).getDate(),2);
  const today = new Date(2026,11,13);
  for(const [date, list, discount] of [
    ['2027-01-03',7100,0],['2026-12-31',7900,0],['2027-03-31',7100,0],
    ['2027-04-01',7500,0],['2027-04-02',7900,0],['2027-06-12',7900,0],
    ['2027-06-13',7900,10],['2027-06-14',7500,10],['2027-11-01',7100,10],['2027-12-31',7900,10]
  ]) {
    const result = showQuote(100,'freie-hand', date,today);
    assert.equal(result.list,list,date);
    assert.equal(result.discount,discount,date);
    assert.equal(result.amount,list*(100-discount)/100,date);
    assert.equal(result.dated,true);
  }
  for(const invalid of ['','2027-02-29','2026-12-12','2027-04-31','2027-1-01']) assert.equal(dateTerms(invalid,today).dated,false);
  assert.equal(dateTerms('2028-02-29',new Date(2027,7,31)).discount,10);
  assert.equal(dateTerms('2028-02-28',new Date(2027,7,31)).discount,0);
  assert.equal(showQuote(101,'freie-hand','2027-11-01',today).amount,6461.1);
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
test('Frühbucherrabatt: Geschäftsfakt und Preismodell stimmen überein, Datumsrabatte als Platzhalter',()=>{
 assert.equal(PRICE_MODEL.discounts.early.percent,BUSINESS_FACTS.earlyBookingPercent.value);
 assert.equal(offerTextCore('{{price.discount.early}}','de',{}),'10 %');
 assert.throws(()=>offerTextCore('{{price.discount.winter}}','de',{}),/Unbekannter Preisfakt/);
 assert.throws(()=>offerTextCore('{{price.discount.spring}}','de',{}),/Unbekannter Preisfakt/);
});
