import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../src/content/price-model.json' with {type:'json'};
import {priceModelSchema} from '../src/schemas/price-model.mjs';
import {listPrice,fromPrice,fromAmount,discountedAmount,discountedPrice,floorDrones,tierSurcharge,TIER_IDS,DRONES_MIN,DRONES_MAX,DRONES_START,MAX_DISCOUNT,FROM_ROUNDING,snapDrones,clampDrones,dronesToSlider,sliderToDrones,SLIDER_KNEE,dronesForPackage,discountsFor} from '../src/content/price-model.mjs';
import {packageForDrones} from '../src/content/show-packages.ts';

// Preismodell 2027 (Flo, Moritz, Marc, 12.12.2026). Zahlen aus Flos Entwurf (flyingstars-preise-2027.vercel.app).
test('Schema nimmt das Modell an und weist widersprüchliche Änderungen ab', () => {
  assert.ok(priceModelSchema.safeParse(data).success);
  assert.ok(!priceModelSchema.safeParse({...data,drones:{...data.drones,start:95}}).success, 'Startwert außerhalb');
  assert.ok(!priceModelSchema.safeParse({...data,tiers:[data.tiers[1],data.tiers[0],data.tiers[2]]}).success, 'Stufenfolge ist fest');
  assert.ok(!priceModelSchema.safeParse({...data,base:{...data.base,drones:150}}).success, 'Basis-Paket an der Untergrenze');
});

test('Listenpreis: 7.900 € für 100 Drohnen, 79 € je weitere, ohne Staffel', () => {
  assert.deepEqual([DRONES_MIN, DRONES_MAX, DRONES_START], [100, 1500, 200]);
  assert.deepEqual(data.examples, [100, 150, 200, 300, 500, 1000, 1500], 'Beispielzeilen der Preisseite bis zur Obergrenze');
  assert.equal(data.examples.at(-1), DRONES_MAX);
  assert.equal(listPrice(100), 7900);
  assert.equal(listPrice(101), 7979);
  assert.equal(listPrice(200), 15800);
  assert.equal(listPrice(1000), 79000);
  // Flos Beispieltabelle: Gesamtpreise je Design-Stufe (vor Rabatten)
  const flo = { 100: [7900, 10800, 17800], 150: [11850, 14750, 21750], 200: [15800, 18700, 25700], 300: [23700, 26600, 33600], 500: [39500, 42400, 49400], 1000: [79000, 81900, 88900], 1500: [118500, 121400, 128400] };
  for (const [n, row] of Object.entries(flo)) assert.deepEqual(TIER_IDS.map((tier) => listPrice(Number(n), tier)), row, `${n} Drohnen`);
  assert.deepEqual(TIER_IDS.map((id) => tierSurcharge(id)), [0, 2900, 9900]);
  // linear: jede Drohne kostet gleich viel, über den ganzen Bereich
  for (let n = DRONES_MIN; n < DRONES_MAX; n++) assert.equal(listPrice(n + 1) - listPrice(n), 79);
});

test('Listen- und Ab-Preis ohne Obergrenze (Großanfragen), Untergrenze bleibt', () => {
  assert.equal(listPrice(2500), 7900 + 2400 * 79);
  assert.equal(listPrice(2500, 'detail'), 7900 + 2400 * 79 + 9900);
  assert.equal(fromPrice(2500), Math.floor((listPrice(2500) * 0.85) / 50) * 50);
  assert.ok(listPrice(DRONES_MAX + 1) > listPrice(DRONES_MAX), 'über DRONES_MAX weiter linear');
  assert.equal(listPrice(40), listPrice(DRONES_MIN), 'unter der Untergrenze gilt das Basis-Paket');
  assert.deepEqual([floorDrones(40), floorDrones(2500), floorDrones(490.4), floorDrones(NaN)], [100, 2500, 490, DRONES_START]);
});

test('Rabattierter Preis: 0 % exakt, sonst auf volle 50 € abgerundet, höchstens 15 %', () => {
  assert.equal(discountedAmount(15800, 0), 15800, '0 % lässt den Betrag unverändert');
  assert.equal(discountedAmount(38710, 0), 38710, 'auch wenn er nicht auf 50 € endet (490 Drohnen)');
  assert.equal(discountedAmount(15800, 5), 15000);
  assert.equal(discountedAmount(15800, 10), 14200);
  assert.equal(discountedAmount(15800, 15), 13400);
  assert.equal(discountedAmount(15800, 20), discountedAmount(15800, 15), 'gedeckelt auf discounts.max');
  assert.equal(discountedAmount(15800, -5), 15800, 'kein negativer Rabatt');
  assert.equal(discountedPrice(490, 'freie-hand', 0), listPrice(490));
  assert.equal(discountedPrice(490, 'gemeinsam', 10), Math.floor((listPrice(490, 'gemeinsam') * 0.9) / 50) * 50);
  for (const n of data.examples) for (const tier of TIER_IDS) {
    assert.equal(discountedPrice(n, tier, MAX_DISCOUNT), fromPrice(n, tier), `${n} ${tier}: höchster Rabatt = Ab-Preis`);
    let last = Infinity;
    for (const pct of [0, 5, 10, 15]) { const v = discountedPrice(n, tier, pct); assert.ok(v <= last, `${n} ${tier} ${pct} %: fällt mit dem Rabatt`); last = v; }
  }
});

test('Ab-Preis: Listenpreis − 15 %, abgerundet auf volle 50 € (100 Drohnen ab 6.700 €, 200 ab 13.400 €)', () => {
  assert.equal(MAX_DISCOUNT, 15); assert.equal(FROM_ROUNDING, 50);
  assert.equal(fromPrice(100), 6700);
  assert.equal(fromPrice(200), 13400);
  assert.equal(fromAmount(10000), 8500);
  for (let n = DRONES_MIN; n <= DRONES_MAX; n++) for (const tier of TIER_IDS) {
    const list = listPrice(n, tier), from = fromPrice(n, tier);
    assert.equal(from % 50, 0, `${n} ${tier}: volle 50 €`);
    assert.ok(from <= list * 0.85 && from > list * 0.85 - 50, `${n} ${tier}: ${from} ≈ ${list} − 15 %`);
    if (n > DRONES_MIN) assert.ok(from >= fromPrice(n - 1, tier), `${n} ${tier}: fällt nie mit mehr Drohnen`);
  }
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

test('Rabatte nach Datum: Frühbucher, Winter ohne Silvester, Mo–Do April bis Oktober, zusammen höchstens 15 %', () => {
  const today = new Date(2026, 11, 12); // Samstag, 12.12.2026
  const ids = (iso) => discountsFor(iso, today).discounts.map((d) => d.id);
  assert.deepEqual(ids('2027-06-12'), ['early'], 'Samstag im Juni, genau sechs Monate');
  assert.deepEqual(ids('2027-06-11'), [], 'einen Tag zu früh, Freitag');
  assert.deepEqual(ids('2027-06-10'), ['weekday'], 'Donnerstag im Juni');
  assert.deepEqual(ids('2027-01-15'), ['winter']);
  assert.deepEqual(ids('2026-12-31'), [], 'Silvester');
  assert.deepEqual(ids('2027-11-20'), ['early', 'winter']);
  assert.equal(discountsFor('2027-11-20', today).total, 15, '10 + 10 gedeckelt');
  assert.equal(discountsFor('2027-07-14', today).total, 15, 'Frühbucher + Mittwoch');
  assert.deepEqual(discountsFor('kein Datum', today), { discounts: [], total: 0 });
});

// Der Frühbucherrabatt steht als Geschäftsfakt (Prosa-Wächter check-business-drift) und im Preismodell (Rechner): beide gleich.
import {PRICE_MODEL} from "../src/content/price-model.mjs";
import {BUSINESS_FACTS} from '../src/content/business-facts.mjs';
import {offerTextCore} from '../src/content/offer-core.mjs';
test('Frühbucherrabatt: Geschäftsfakt und Preismodell stimmen überein, Datumsrabatte als Platzhalter',()=>{
 assert.equal(PRICE_MODEL.discounts.early.percent,BUSINESS_FACTS.earlyBookingPercent.value);
 assert.equal(offerTextCore('{{price.discount.winter}} / {{price.discount.weekday}} / {{price.discount.early}}','de',{}),`${PRICE_MODEL.discounts.winter.percent} % / ${PRICE_MODEL.discounts.weekday.percent} % / ${PRICE_MODEL.discounts.early.percent} %`);
 assert.throws(()=>offerTextCore('{{price.discount.spring}}','de',{}),/Unbekannter Preisfakt/);
});
