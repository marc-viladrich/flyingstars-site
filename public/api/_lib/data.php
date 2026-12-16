<?php
// Zugriff auf contact-data.json (erzeugt von scripts/contact-php-data.mjs aus denselben Modulen wie die Pages Function):
// Übersetzungen, Anlässe, Richtpreise, Datumsformate, Kontaktdaten. Hier steht keine zweite Liste.
declare(strict_types=1);

namespace FlyingStars\Contact;

function data(): array
{
    static $data = null;
    if ($data === null) {
        $data = json_decode((string) file_get_contents(__DIR__ . '/contact-data.json'), true, 64, JSON_THROW_ON_ERROR);
    }
    return $data;
}

/** createTranslator(locale): Schlüssel → Text, {name}-Platzhalter wie src/i18n/ui-core.mjs. */
function translator(string $locale): \Closure
{
    return function (string $key, array $values = []) use ($locale): string {
        $message = data()['messages'][$key][$locale] ?? null;
        if (!is_string($message)) throw new \RuntimeException("Missing $locale UI message: $key");
        return preg_replace_callback('/\{([A-Za-z0-9_]+)\}/', function ($m) use ($values, $key) {
            if (!array_key_exists($m[1], $values)) throw new \RuntimeException("Missing {$m[1]} in UI message $key");
            return (string) $values[$m[1]];
        }, $message) ?? $message;
    };
}

function occasion_label(string $id, string $locale = 'de'): string
{
    $labels = data()['occasions'][$id] ?? throw new \RuntimeException('Unbekannter Anlass: ' . $id);
    return $labels[$locale] ?? $labels['de'];
}

function occasion_ids(): array
{
    return array_keys(data()['occasions']);
}

/** LARGE_LEAD_DRONES aus src/content/inquiry.mjs (Marc, 12.12.2026: ab 700 Drohnen): ab dieser Zahl ist eine Anfrage in
 *  der Team-Mail eine Großanfrage. Fehlt der Wert (veraltete Datei), bricht der Versand ab statt still falsch zu markieren. */
function large_lead_drones(): int
{
    $n = data()['largeLead'] ?? null;
    if (!is_int($n) || $n < 1) throw new \RuntimeException('contact-data.json ohne largeLead: node scripts/contact-php-data.mjs');
    return $n;
}

/** localizedHref für Seitenpfade (/danke/, /kontakt/ …) und Sprachpfade; Assets und API bleiben, wie sie sind.
 *  Erwartet deutsche Quellpfade (/danke/, /kontakt/, /referenzen/ …) wie src/i18n/routing.mjs. */
function localized_path(string $path, string $locale): string
{
    $source = preg_replace('#^/(en|nl)(?=/|[?\#]|$)#', '', $path) ?: '/';
    if (preg_match('#^/(?:api|_astro|brand|fonts|media)(?:/|[?\#]|$)|\.[a-z0-9]+(?:[?\#]|$)#i', $source)) return $path;
    // Übersetzte Seitenpfade aus src/i18n/url-slugs.mjs (contact-data.json → paths): /danke/ → /en/thank-you/ usw.
    $paths = data()['paths'] ?? null;
    if (!is_array($paths)) throw new \RuntimeException('contact-data.json ohne paths: node scripts/contact-php-data.mjs');
    [$base, $suffix] = array_pad(preg_split('/(?=[?#])/', $source, 2), 2, '');
    if (isset($paths[$base][$locale])) return $paths[$base][$locale] . $suffix;
    return $locale === 'de' ? $source : '/' . $locale . $source;
}

function locale_from_path(string $path): string
{
    return preg_match('#^/(en|nl)(?:/|$)#', $path, $m) ? $m[1] : 'de';
}

/** money() aus src/lib/price-core.mjs: Ganzzahl mit Tausendertrennzeichen der Sprache; Deutsch nach Duden erst ab fünf
 *  Stellen (7900 €, 15.000 €), groupFrom kommt aus formatNumber() in src/i18n/routing.mjs. */
function money(float $amount, string $locale): string
{
    $fmt = data()['money'][$locale] ?? [];
    $group = abs($amount) >= ($fmt['groupFrom'] ?? 1000) ? ($fmt['group'] ?? '.') : '';
    $cents = (int) round($amount * 100);
    $digits = $cents % 10 ? 2 : ($cents % 100 ? 1 : 0);
    $number = number_format($amount, $digits, $locale === 'en' ? '.' : ',', $group);
    return $locale === 'de' ? "$number €" : ($locale === 'en' ? "€$number" : "€ $number");
}

/** percent() aus src/content/offer-core.mjs: Deutsch mit Leerzeichen (10 %), Englisch und Niederländisch ohne (10%). */
function percent_text(int $n, string $locale): string
{
    return $locale === 'de' ? "$n %" : "$n%";
}

/* Gleiche Saisonaufpreise, Monatsgrenze und Frühbucher-Grenze wie showQuote() in price-model.mjs: Basis + Drohnen + Design
 * + Saisonaufpreis (April–Oktober Mo–Do weekday, Fr–So und Silvester peak, November–März 0), darauf der Frühbuchungsrabatt
 * ab early.minDrones Drohnen. Ohne gültiges, künftiges Datum der volle Basispreis ohne Aufpreis. Indoor (Runde 7): der
 * Einstieg indoor.price, unabhängig von Drohnenzahl, Paket und Saison, individuell kalkuliert; der Frühbucher-Rabatt gilt
 * mit early.indoorAlways für den Termin (discount), abgezogen wird er erst in der Kalkulation. */
function show_quote(int $drones, string $tier = 'freie-hand', string $date = '', string $today = '', bool $indoor = false): array
{
    $p = data()['price'];
    $n = max($p['min'], $drones);
    $list = $indoor ? $p['indoor']['price'] : $p['base'] + ($n - $p['baseDrones']) * $p['perDrone'] + ($p['tiers'][$tier] ?? 0);
    $show = \DateTimeImmutable::createFromFormat('!Y-m-d', $date);
    if (!$show || $show->format('Y-m-d') !== $date || $date < $today) return ['surcharge' => 0, 'discount' => 0, 'amount' => $list, 'individual' => $indoor];
    $month = (int) $show->format('n');
    $surcharge = $indoor ? 0 : ($show->format('m-d') === '12-31' ? $p['dates']['peak']
        : ($month >= 4 && $month <= 10 ? $p['dates'][(int) $show->format('N') <= 4 ? 'weekday' : 'peak'] : 0));
    $base = new \DateTimeImmutable($today);
    $target = $base->modify('first day of this month')->modify('+' . $p['early']['months'] . ' months');
    $cutoff = $target->format('Y-m-') . sprintf('%02d', min((int) $base->format('j'), (int) $target->format('t')));
    $eligible = ($indoor && $p['early']['indoorAlways']) || $n >= $p['early']['minDrones'];
    $discount = $date >= $cutoff && $eligible ? $p['early']['percent'] : 0;
    $amount = $indoor ? $list : ($list + $surcharge) * (100 - $discount) / 100;
    return ['surcharge' => $surcharge, 'discount' => $discount, 'amount' => $amount, 'individual' => $indoor];
}

/* Betrag aus show_quote() (Ab-Preis der Mails und Tests). */
function from_price(int $drones, string $tier = 'freie-hand', string $date = '', string $today = '', bool $indoor = false): float
{
    return show_quote($drones, $tier, $date, $today, $indoor)['amount'];
}

/** dronesForPackage(name) für alte Paket-Links, sonst der Startwert des Formulars (Platzhalter 200). */
function package_drones(string $name): int
{
    $p = data()['price'];
    return $p['packageDrones'][$name] ?? $p['start'];
}

/** Intl.DateTimeFormat über die erzeugte Teilefolge (formatToParts), ohne intl-Erweiterung. */
function format_parts(array $parts, \DateTimeInterface $date, string $locale): string
{
    $names = data()['dates']['names'][$locale];
    $out = '';
    foreach ($parts as $part) {
        $out .= match ($part[0]) {
            'literal' => $part[1],
            'weekday' => $names['weekdays'][(int) $date->format('w')],
            'month' => $names['months'][(int) $date->format('n') - 1],
            'day' => $date->format('j'),
            'year' => $date->format('Y'),
            'hour' => $date->format('H'),
            'minute' => $date->format('i'),
            default => throw new \RuntimeException('Datumsteil ' . $part[0]),
        };
    }
    return $out;
}

/** ISO-Datum (YYYY-MM-DD) als Datum um 0 Uhr UTC; ungültig → Ausnahme wie RangeError in Intl. */
function iso_day(string $iso): \DateTimeImmutable
{
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $iso, $m) || !valid_day((int) $m[1], (int) $m[2], (int) $m[3])) throw new \RangeError('Invalid time value');
    return new \DateTimeImmutable("{$iso}T00:00:00Z");
}

/** Kalendertag im proleptischen gregorianischen Kalender (wie Date.parse + toISOString in contact.ts). */
function valid_day(int $y, int $m, int $d): bool
{
    if ($m < 1 || $m > 12 || $d < 1) return false;
    $leap = ($y % 4 === 0 && $y % 100 !== 0) || $y % 400 === 0;
    return $d <= [31, $leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][$m - 1];
}

/** formatDate(iso, locale) */
function format_date(string $iso, string $locale): string
{
    return $iso === '' ? '' : format_parts(data()['dates']['long'][$locale] ?? data()['dates']['long']['de'], iso_day($iso), array_key_exists($locale, data()['dates']['long']) ? $locale : 'de');
}

function berlin(\DateTimeInterface $date): \DateTimeImmutable
{
    return \DateTimeImmutable::createFromInterface($date)->setTimezone(new \DateTimeZone('Europe/Berlin'));
}

/** receivedAt(date): „Donnerstag, 3. Dezember um 14:32 Uhr“ */
function received_at(\DateTimeInterface $date): string
{
    return format_parts(data()['dates']['received'], berlin($date), 'de') . ' Uhr';
}

/** DAY: „3. Dezember 2026“ (Berlin) */
function day_berlin(\DateTimeInterface $date): string
{
    return format_parts(data()['dates']['day'], berlin($date), 'de');
}

/** shortDate(iso): „3. Dezember 2026“ (UTC) */
function short_date(string $iso): string
{
    return $iso === '' ? '' : format_parts(data()['dates']['day'], iso_day($iso), 'de');
}

/** isMailbox aus src/server/smtp.mjs */
function is_mailbox(mixed $value): bool
{
    return is_string($value) && strlen($value) <= 254
        && preg_match("/^[a-z\\d!#$%&'*+\\/=?^_`{|}~-]+(?:\\.[a-z\\d!#$%&'*+\\/=?^_`{|}~-]+)*@(?:[a-z\\d](?:[a-z\\d-]*[a-z\\d])?\\.)+[a-z\\d](?:[a-z\\d-]*[a-z\\d])?$/iD", $value) === 1;
}
