// Reine Logik des Terminkalenders (Runde 5, Marc 15.12.2026), ohne DOM, damit Zeilenzahl, Platz des Saison-Aufpreises,
// Legende, Kalender-Fuß (Runde 7) und die Zeile unter dem Datumsfeld als Unit-Test prüfbar sind (calendar-model.test.mjs). Darstellung:
// date-calendar.ts, Texte: discount-label.ts, Werte: price-model.json.
import { PRICE_MODEL, dateTerms, earlyEligible } from '../content/price-model.mjs';

/** Saison-Stufe eines Tages in Kalender und Legende: Nebensaison, Hochsaison (Mo–Do), Hochsaison & Wochenende, Silvester. */
export type Stage = 'off' | 'weekday' | 'peak' | 'nye';
const STAGE_ORDER: Stage[] = ['off', 'weekday', 'peak', 'nye'];

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;

/** Monatsraster ab Montag (`month` 0–11): leere Zellen vor dem Ersten, Tage, Wochenzeilen, freie Zellen nach dem Letzten. */
export function monthGrid(year: number, month: number) {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const rows = Math.ceil((offset + days) / 7);
  return { offset, days, rows, trailing: rows * 7 - offset - days };
}

/** Stufe eines Termins (Silvester eigens, sonst die Saison aus dateTerms). */
export const stageOf = (iso: string, season: 'off' | 'weekday' | 'peak'): Stage => iso.endsWith('-12-31') ? 'nye' : season;

/** Legende eines Monats. Zeile 1: die Stufen, die unter den wählbaren Tagen vorkommen (Nebensaison-Monat nur „Nebensaison“,
 * April–Oktober die beiden Hochsaison-Stufen, Dezember Nebensaison und Silvester). Zeile 2: Frühbucher, nur wenn der Monat
 * Frühbucher-Tage hat; 'applies' ab discounts.early.minDrones Drohnen, darunter 'fromMin' (die Legende nennt die Grenze, die
 * Punkte bleiben sichtbar). */
export function monthLegend(year: number, month: number, today: Date, drones: number) {
  const seen = new Set<Stage>();
  let early = false;
  for (let day = 1; day <= monthGrid(year, month).days; day++) {
    const iso = isoOf(year, month, day);
    const terms = dateTerms(iso, today);
    if (!terms.dated || !terms.season) continue;
    seen.add(stageOf(iso, terms.season));
    early ||= terms.early;
  }
  const kind: 'applies' | 'fromMin' | null = early ? (earlyEligible(drones) ? 'applies' : 'fromMin') : null;
  return { stages: STAGE_ORDER.filter((stage) => seen.has(stage)), early: kind };
}

/** Zeichen einer Stufe in Legende und Raster (Runde 7, Marc 15.12.2026): jede Stufe hat eines. Nebensaison den gestrichelten
 * Kreis („fehlt/kein Aufschlag“), Hochsaison die Kontur, Hochsaison & Wochenende die Füllung, Silvester wie Hochsaison &
 * Wochenende mit eigenem Namen. `season` ist der Wert für data-season, `nye` setzt data-nye. */
export const stageMark = (stage: Stage): { season: 'off' | 'weekday' | 'peak'; nye: boolean } =>
  ({ season: stage === 'nye' ? 'peak' : stage, nye: stage === 'nye' });

/** Fuß des Kalenders für den gewählten Termin (Runde 7, Marc 15.12.2026): Zeile 1 der Saison-Aufpreis (immer, Nebensaison
 * „+0 €“), Zeile 2 der Frühbucher-Rabatt in Prozent, nur wenn er für den Termin gilt (Frist erfüllt und Drohnen ≥ minDrones
 * oder Indoor), sonst 0 (keine Zeile). `drones` ist die Zahl, die contact.ts dem Kalender gibt (earlyBasis: bei Indoor
 * mindestens minDrones). Ohne gültigen, künftigen Termin: null (kein Fuß). */
export function calendarFoot(terms: { dated: boolean; surcharge: number; early: boolean }, drones: number): { surcharge: number; discount: number } | null {
  if (!terms.dated) return null;
  return { surcharge: terms.surcharge, discount: terms.early && earlyEligible(drones) ? PRICE_MODEL.discounts.early.percent : 0 };
}

/** Zeile unter dem Datumsfeld (Runde 5): kein Dauersatz mehr. Nur wenn der gewählte Termin die Frühbucher-Frist erfüllt:
 * 'applied' (Rabatt gilt, ab minDrones) oder 'upsell' (Frist erfüllt, zu wenige Drohnen); sonst nichts. Seit Runde 7 zeigt
 * die Zeile nur noch 'upsell'; 'applied' steht als Chip am Preis und im Kalender-Fuß (dateHint in discount-label.ts). */
export const dateHintKind = (terms: { dated: boolean; early: boolean; discount?: number }): 'applied' | 'upsell' | null =>
  !terms.dated || !terms.early ? null : terms.discount ? 'applied' : 'upsell';
