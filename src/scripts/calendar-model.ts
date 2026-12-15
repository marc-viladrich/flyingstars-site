// Reine Logik des Terminkalenders (Runde 5, Marc 15.12.2026), ohne DOM, damit Zeilenzahl, Platz des Saison-Aufpreises,
// Legende und die Zeile unter dem Datumsfeld als Unit-Test prüfbar sind (calendar-model.test.mjs). Darstellung:
// date-calendar.ts, Texte: discount-label.ts, Werte: price-model.json.
import { dateTerms, earlyEligible } from '../content/price-model.mjs';

/** Saison-Stufe eines Tages in Kalender und Legende: Nebensaison, Hochsaison (Mo–Do), Hochsaison & Wochenende, Silvester. */
export type Stage = 'off' | 'weekday' | 'peak' | 'nye';
const STAGE_ORDER: Stage[] = ['off', 'weekday', 'peak', 'nye'];

/** So viele freie Zellen braucht der Saison-Aufpreis in der letzten Wochenzeile: Label und Betrags-Pill (bzw. die ruhige Pill
 * „Kein Saison-Aufpreis“) nebeneinander, mittig zur Zahlenreihe. Gemessen 15.12.2026 bei 390 px: mit drei Zellen (138 px) ragt
 * „Kein Saison-Aufpreis“ 26 px in die Tage hinein, mit vier (184 px) passt es in DE/EN/NL. */
export const FEE_CELLS = 4;

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;

/** Monatsraster ab Montag (`month` 0–11): leere Zellen vor dem Ersten, Tage, Wochenzeilen, freie Zellen nach dem Letzten. */
export function monthGrid(year: number, month: number) {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const rows = Math.ceil((offset + days) / 7);
  return { offset, days, rows, trailing: rows * 7 - offset - days };
}

/** Lage des Saison-Aufpreises: in den freien Zellen der letzten Wochenzeile ('row'). Ist sie voll oder fast voll (Februar
 * 2027, Oktober 2027 enden am Sonntag), rechtsbündig in einer eigenen Zeile direkt unter dem Raster ('below'). Die Lage hängt
 * nur am Monat, ein anderer Tag im selben Monat ändert die Höhe also nie. */
export const feeSlot = (year: number, month: number): 'row' | 'below' => monthGrid(year, month).trailing >= FEE_CELLS ? 'row' : 'below';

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

/** Zeile unter dem Datumsfeld (Runde 5): kein Dauersatz mehr. Nur wenn der gewählte Termin die Frühbucher-Frist erfüllt:
 * 'applied' (Rabatt gilt, ab minDrones) oder 'upsell' (Frist erfüllt, zu wenige Drohnen); sonst nichts. */
export const dateHintKind = (terms: { dated: boolean; early: boolean; discount?: number }): 'applied' | 'upsell' | null =>
  !terms.dated || !terms.early ? null : terms.discount ? 'applied' : 'upsell';
