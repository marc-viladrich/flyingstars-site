<?php
// Monatsbericht der Website (docs/monatsbericht.md): Zeitraum, Abruf bei Fathom, Anfragen aus dem Zähler (leads.php),
// Mail in der Gestaltung der Anfrage-Mails (Bausteine aus mails.php). Einstieg: monthly-report.php (Cron, php-cgi -q).
// Reine Funktionen bis auf fathom_client(); Tests: scripts/monthly-report.test.mjs mit Fathom-Antworten als Fixtures.
declare(strict_types=1);

namespace FlyingStars\Contact;

require_once __DIR__ . '/util.php';
require_once __DIR__ . '/data.php';
require_once __DIR__ . '/mails.php';
require_once __DIR__ . '/leads.php';

const REPORT_TZ = 'Europe/Berlin';
const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
/** Schritte zur Anfrage (src/scripts/track.ts) */
const FUNNEL = [['form_start', 'Formular begonnen'], ['form_step_2', 'Schritt 2 erreicht'], ['form_submit', 'Abgeschickt'], ['lead_sent', 'Anfrage bestätigt']];
const CONTACT_EVENTS = [['contact_phone', 'Telefon'], ['contact_email', 'E-Mail'], ['contact_whatsapp', 'WhatsApp'], ['contact_video_call', 'Videocall']];
const CONFIG_EVENTS = [['config_start', 'Konfigurator benutzt'], ['config_to_inquiry', 'Vom Konfigurator zur Anfrage']];
/** Fathom-Eventwert des Anlasses (track.ts OCCASION) → Anlass-ID des Formulars */
const LEAD_OCCASIONS = ['private' => 'privat', 'corporate' => 'unternehmen', 'agency' => 'agenturen', 'municipality' => 'gemeinden', 'concert_festival' => 'konzerte-festivals', 'indoor' => 'indoor', 'other' => 'sonstiges'];
const SOURCE_LABELS = ['Direct' => 'Direkt', 'Organic' => 'Suchmaschinen', 'Paid/campaign' => 'Anzeigen und Kampagnen', 'Referral' => 'Verweise von Websites', 'Social' => 'Soziale Netzwerke', 'AI' => 'KI-Assistenten', 'Email' => 'E-Mail'];
const DEVICE_LABELS = ['Phone' => 'Smartphone', 'Desktop' => 'Desktop', 'Tablet' => 'Tablet'];
const BUCKET_LABELS = ['<200' => 'bis 199 Drohnen', '200-399' => '200–399', '400-699' => '400–699', '700+' => 'ab 700', 'offen' => 'Drohnenzahl offen'];
const NNBSP = "\u{202F}";
/** Ab diesem Tag (Berlin) sendet die Seite Fathom-Events; davor ist der Weg zur Anfrage unvollständig. */
const EVENTS_SINCE = '2026-12-18';

// ---------------------------------------------------------------------------------------------------------------------
// Zeitraum

function berlin_now(?\DateTimeInterface $now = null): \DateTimeImmutable
{
    return \DateTimeImmutable::createFromInterface($now ?? new \DateTimeImmutable())->setTimezone(new \DateTimeZone(REPORT_TZ));
}

/** Standard: der Vormonat nach Berliner Zeit ('2026-12'). */
function default_month(\DateTimeInterface $now): string
{
    return berlin_now($now)->modify('first day of this month')->modify('-1 day')->format('Y-m');
}

function previous_month(string $month): string
{
    return month_start($month)->modify('-1 month')->format('Y-m');
}

function month_start(string $month): \DateTimeImmutable
{
    if (!preg_match('/^(\d{4})-(0[1-9]|1[0-2])$/D', $month)) throw new \InvalidArgumentException("Monat im Format JJJJ-MM erwartet: $month");
    return new \DateTimeImmutable("$month-01 00:00:00", new \DateTimeZone(REPORT_TZ));
}

/**
 * Berichtszeitraum eines Monats: ab $since (Launch, 'JJJJ-MM-TT'), höchstens bis heute (Berlin).
 * from/to als Tage; partial = Teilmonat (später Beginn oder laufender Monat); empty = keine Tage im Zeitraum.
 */
function report_period(string $month, string $since, \DateTimeInterface $now, string $until = ''): array
{
    $start = month_start($month);
    $first = $start->format('Y-m-d');
    $last = $start->modify('last day of this month')->format('Y-m-d');
    $today = berlin_now($now)->format('Y-m-d');
    $from = $since !== '' && $since > $first ? $since : $first;
    $to = min($today, $last, $until !== '' ? $until : $last);
    return [
        'month' => $month, 'first' => $first, 'last' => $last, 'from' => $from, 'to' => $to,
        'lateStart' => $from > $first, 'running' => $to < $last && $to === $today, 'cut' => $to < $last && $to !== $today,
        'partial' => $from > $first || $to < $last, 'empty' => $from > $to,
    ];
}

function month_name(string $month): string
{
    return MONTHS_DE[(int) substr($month, 5, 2) - 1] . ' ' . substr($month, 0, 4);
}

/** „15.–31.12.2026“, „1.–31.12.2026“ */
function period_range(array $p): string
{
    [$fy, $fm, $fd] = array_map('intval', explode('-', $p['from']));
    [$ty, $tm, $td] = array_map('intval', explode('-', $p['to']));
    if ($fy === $ty && $fm === $tm) return sprintf('%d.–%d.%d.%d', $fd, $td, $tm, $ty);
    return sprintf('%d.%d.%d–%d.%d.%d', $fd, $fm, $fy, $td, $tm, $ty);
}

/** Kurzform für den Vergleich: „Dezember“, „Dezember (ab 15.12.)“ */
function period_short(array $p): string
{
    $name = MONTHS_DE[(int) substr($p['month'], 5, 2) - 1];
    if ($p['lateStart']) return $name . ' (ab ' . (int) substr($p['from'], 8, 2) . '.' . (int) substr($p['from'], 5, 2) . '.)';
    if ($p['running'] || $p['cut']) return $name . ' (bis ' . (int) substr($p['to'], 8, 2) . '.' . (int) substr($p['to'], 5, 2) . '.)';
    return $name;
}

// ---------------------------------------------------------------------------------------------------------------------
// Fathom

/**
 * Abruf bei Fathom: fn(string $path, array $query): array. Zeitlimit je Anfrage, bis zu drei Versuche bei 429/5xx/Netz.
 * Fehlermeldungen nennen nur Pfad und Status, nie Schlüssel oder Antworttext.
 */
function fathom_client(string $token, int $timeout = 20, ?\Closure $sleep = null): \Closure
{
    $sleep ??= fn (int $s) => sleep($s);
    return function (string $path, array $query) use ($token, $timeout, $sleep): array {
        $url = 'https://api.usefathom.com/v1' . $path . ($query ? '?' . http_build_query($query, '', '&', PHP_QUERY_RFC3986) : '');
        $problem = '';
        for ($attempt = 1; $attempt <= 3; $attempt++) {
            if ($attempt > 1) $sleep(3 * ($attempt - 1));
            $curl = curl_init($url);
            curl_setopt_array($curl, [
                CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => $timeout, CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $token, 'Accept: application/json'], CURLOPT_USERAGENT => 'FlyingStars-Monatsbericht',
            ]);
            $body = curl_exec($curl);
            $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
            $errno = curl_errno($curl);
            unset($curl);
            if ($body === false || $errno !== 0) { $problem = "keine Antwort (curl $errno)"; continue; }
            if ($status === 429 || $status >= 500) { $problem = "HTTP $status"; continue; }
            if ($status !== 200) throw new \RuntimeException("Fathom antwortet mit HTTP $status ($path)");
            $data = json_decode((string) $body, true);
            if (!is_array($data)) throw new \RuntimeException("Fathom liefert kein JSON ($path)");
            return $data;
        }
        throw new \RuntimeException("Fathom nicht erreichbar nach 3 Versuchen: $problem ($path)");
    };
}

/** Gemeinsame Abfrageparameter: Zeitraum (Berlin) und nur die echte Domain (Test-Builds und Editor zählen sonst mit). */
function fathom_range(array $cfg, array $p): array
{
    return [
        'date_from' => $p['from'] . ' 00:00:00', 'date_to' => $p['to'] . ' 23:59:59', 'timezone' => REPORT_TZ,
        'filters' => json_encode([['property' => 'hostname', 'operator' => 'is', 'value' => $cfg['hostname']]]),
    ];
}

function num(mixed $v): float
{
    return is_numeric($v) ? (float) $v : 0.0;
}

function fathom_totals(\Closure $get, array $cfg, array $p): array
{
    $rows = $get('/aggregations', ['entity' => 'pageview', 'entity_id' => $cfg['site'], 'aggregates' => 'visits,pageviews,avg_duration,bounce_rate'] + fathom_range($cfg, $p));
    $r = $rows[0] ?? [];
    return ['visitors' => (int) num($r['visits'] ?? 0), 'pageviews' => (int) num($r['pageviews'] ?? 0),
        'duration' => is_numeric($r['avg_duration'] ?? null) ? (float) $r['avg_duration'] : null, 'bounce' => is_numeric($r['bounce_rate'] ?? null) ? (float) $r['bounce_rate'] : null];
}

function fathom_event(\Closure $get, array $cfg, array $p, string $name): int
{
    $rows = $get('/aggregations', ['entity' => 'event', 'site_id' => $cfg['site'], 'entity_name' => $name, 'aggregates' => 'conversions'] + fathom_range($cfg, $p));
    return (int) num($rows[0]['conversions'] ?? 0);
}

/** [[Wert der Gruppe, Zahl], …] absteigend */
function fathom_grouped(\Closure $get, array $cfg, array $p, string $field, string $aggregate, int $limit): array
{
    $rows = $get('/aggregations', ['entity' => 'pageview', 'entity_id' => $cfg['site'], 'aggregates' => $aggregate, 'field_grouping' => $field, 'sort_by' => "$aggregate:desc", 'limit' => $limit] + fathom_range($cfg, $p));
    $out = [];
    foreach ($rows as $r) if (is_array($r)) $out[] = [(string) ($r[$field] ?? ''), (int) num($r[$aggregate] ?? 0)];
    usort($out, fn ($a, $b) => $b[1] <=> $a[1]);
    return $out;
}

/** Alles für den Berichtsmonat ($full) bzw. nur die Vergleichswerte für den Vormonat. Leerer Zeitraum: keine Abfrage. */
function fathom_month(\Closure $get, array $cfg, array $p, bool $full, bool $leadEvents): array
{
    $events = [];
    if ($p['empty']) return ['visitors' => 0, 'pageviews' => 0, 'duration' => null, 'bounce' => null, 'events' => [], 'sources' => [], 'referrers' => [], 'devices' => [], 'pages' => []];
    $out = fathom_totals($get, $cfg, $p);
    $names = $full ? [...array_column(FUNNEL, 0), ...array_column(CONTACT_EVENTS, 0), 'config_start', 'config_to_inquiry', 'config_to_inquiry_bar'] : ['lead_sent'];
    if ($leadEvents) foreach (array_keys(LEAD_OCCASIONS) as $o) $names[] = "lead_occasion_$o";
    foreach (array_unique($names) as $name) $events[$name] = fathom_event($get, $cfg, $p, $name);
    $out['events'] = $events;
    $out['sources'] = $full ? fathom_grouped($get, $cfg, $p, 'referrer_source', 'visits', 20) : [];
    $out['referrers'] = $full ? merge_referrers(fathom_grouped($get, $cfg, $p, 'referrer_hostname', 'visits', 50)) : [];
    $out['devices'] = $full ? fathom_grouped($get, $cfg, $p, 'device_type', 'visits', 10) : [];
    $out['pages'] = $full ? array_slice(merge_paths(fathom_grouped($get, $cfg, $p, 'pathname', 'pageviews', 30)), 0, 8) : [];
    return $out;
}

/** Pfade mit und ohne Schrägstrich am Ende zusammenfassen (/drohnenshow-preise = /drohnenshow-preise/). */
function merge_paths(array $rows): array
{
    $sum = [];
    foreach ($rows as [$path, $n]) {
        $key = ($path !== '' && !str_ends_with($path, '/') && !preg_match('/\.[a-z0-9]+$/i', $path)) ? "$path/" : $path;
        $sum[$key] = ($sum[$key] ?? 0) + $n;
    }
    arsort($sum);
    return array_map(fn ($k, $n) => [(string) $k, $n], array_keys($sum), array_values($sum));
}

/** Verweisende Websites zusammengefasst (Google in allen Länderdomains und als App, Bing …), ohne „direkt“. */
function merge_referrers(array $rows): array
{
    $sum = [];
    foreach ($rows as [$host, $n]) {
        $h = strtolower(trim($host));
        if ($h === '') continue;
        $name = match (true) {
            (bool) preg_match('/(^|\.)google\.[a-z.]+$|googlequicksearchbox/', $h) => 'Google',
            (bool) preg_match('/(^|\.)bing\.com$/', $h) => 'Bing',
            (bool) preg_match('/(^|\.)duckduckgo\.com$/', $h) => 'DuckDuckGo',
            (bool) preg_match('/(^|\.)ecosia\.org$/', $h) => 'Ecosia',
            (bool) preg_match('/(^|\.)(instagram|facebook|linkedin)\.com$/', $h, $m) => ucfirst($m[2]),
            default => preg_replace('/^(www\.|m\.)/', '', preg_replace('#^[a-z-]+://#', '', $h)),
        };
        $sum[$name] = ($sum[$name] ?? 0) + $n;
    }
    arsort($sum);
    $out = [];
    foreach ($sum as $k => $v) $out[] = [(string) $k, $v];
    return $out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Anfragen

/**
 * Anfragen eines Zeitraums. Serverzählung, wenn sie vor Beginn des Zeitraums lief, sonst Fathom (lead_sent, ohne
 * Werbeblocker) mit dem Teil der Serverzählung, falls sie im Zeitraum begann.
 */
function leads_for(array $p, ?string $dir, string $counterSince, array $events): array
{
    if ($p['empty']) return ['count' => 0, 'source' => 'none', 'occasions' => [], 'buckets' => []];
    $server = $dir !== null && $counterSince !== '' && $counterSince <= $p['from'];
    if ($server) {
        $occasions = [];
        $buckets = [];
        $count = 0;
        foreach (leads_read($dir, $p['month'], $p['from']) as [$at, $occasion, , $bucket]) {
            if (substr($at, 0, 10) > $p['to']) continue;
            $count++;
            $occasions[$occasion !== '' ? $occasion : 'ohne'] = ($occasions[$occasion !== '' ? $occasion : 'ohne'] ?? 0) + 1;
            if ($bucket !== '') $buckets[$bucket] = ($buckets[$bucket] ?? 0) + 1;
        }
        arsort($occasions);
        return ['count' => $count, 'source' => 'server', 'occasions' => $occasions, 'buckets' => $buckets];
    }
    // Vor dem Event-Start (alte Website bzw. Launch-Tag) gibt es weder Serverzählung noch Fathom-Ereignisse.
    if ($p['to'] < EVENTS_SINCE) return ['count' => 0, 'source' => 'untracked', 'occasions' => [], 'buckets' => []];
    $occasions = [];
    foreach (LEAD_OCCASIONS as $event => $id) if (($events["lead_occasion_$event"] ?? 0) > 0) $occasions[$id] = $events["lead_occasion_$event"];
    $count = (int) ($events['lead_sent'] ?? 0);
    $named = array_sum($occasions);
    if ($count > $named) $occasions['ohne'] = $count - $named;
    arsort($occasions);
    $out = ['count' => $count, 'source' => 'fathom', 'occasions' => $occasions, 'buckets' => []];
    if ($dir !== null && $counterSince !== '' && $counterSince <= $p['to']) {
        $out['serverSince'] = $counterSince;
        $out['serverCount'] = count(array_filter(leads_read($dir, $p['month'], $counterSince), fn ($r) => substr($r[0], 0, 10) <= $p['to']));
    }
    return $out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Zahlen und Vergleich

function de_int(int|float $n): string
{
    return number_format((float) $n, 0, ',', '.');
}

/** Anteil in Prozent: ganze Zahlen, unter 10 eine Nachkommastelle. */
function de_pct(float $part, float $whole): string
{
    if ($whole <= 0) return '–';
    $v = $part / $whole * 100;
    return ($v > 0 && $v < 10 ? number_format($v, 1, ',', '.') : number_format($v, 0, ',', '.')) . NNBSP . '%';
}

function de_duration(?float $seconds): string
{
    if ($seconds === null) return '–';
    $s = (int) round($seconds);
    return sprintf('%d:%02d', intdiv($s, 60), $s % 60) . NNBSP . 'min';
}

/**
 * Vergleich mit dem Vormonat: null ohne Vormonat (vor dem Launch), sonst Text. Ist der Vormonat ein Teilmonat, nur der
 * Wert (eine Prozentzahl gegen einen halben Monat wäre irreführend).
 */
function compare(float $current, float $previous, ?array $prevPeriod, string $format = 'int'): ?string
{
    if ($prevPeriod === null || $prevPeriod['empty']) return null;
    $value = $format === 'duration' ? de_duration($previous) : de_int($previous);
    $label = period_short($prevPeriod);
    if ($prevPeriod['partial']) return "$label: $value";
    if ($previous <= 0) return "$label: $value";
    $delta = (int) round(($current - $previous) / $previous * 100);
    $sign = $delta > 0 ? '+' : ($delta < 0 ? '−' : '±');
    return "$label: $value · $sign" . abs($delta) . NNBSP . '%';
}

/**
 * Berichtsmodell aus den Rohdaten. $cur/$prev: fathom_month(); $leads/$prevLeads: leads_for(); $p/$pp: report_period().
 */
function report_model(array $p, array $pp, array $cur, array $prev, array $leads, array $prevLeads, string $since, \DateTimeInterface $now): array
{
    $prevPeriod = $pp['empty'] ? null : $pp;
    $ev = $cur['events'];
    $funnel = [];
    $before = null;
    foreach (FUNNEL as [$name, $label]) {
        $n = (int) ($ev[$name] ?? 0);
        $funnel[] = ['label' => $label, 'n' => $n, 'share' => $before === null ? '' : de_pct($n, $before)];
        $before = $n;
    }
    $visits = array_sum(array_column($cur['sources'], 1)) ?: $cur['visitors'];
    $devicesTotal = array_sum(array_column($cur['devices'], 1));
    return [
        'month' => $p['month'], 'title' => month_name($p['month']), 'range' => period_range($p), 'period' => $p,
        'since' => $since, 'firstMonth' => $prevPeriod === null, 'created' => berlin_now($now)->format('d.m.Y'),
        'leads' => $leads + ['compare' => compare($leads['count'], $prevLeads['count'], in_array($prevLeads['source'], ['none', 'untracked'], true) ? null : $prevPeriod)],
        'traffic' => [
            ['Besucher*innen', de_int($cur['visitors']), compare($cur['visitors'], $prev['visitors'], $prevPeriod)],
            ['Seitenaufrufe', de_int($cur['pageviews']), compare($cur['pageviews'], $prev['pageviews'], $prevPeriod)],
            ['Ø Besuchsdauer', de_duration($cur['duration']), $prev['duration'] === null ? null : compare($cur['duration'] ?? 0, $prev['duration'], $prevPeriod, 'duration')],
        ],
        'funnel' => $funnel,
        'leadRate' => $cur['visitors'] > 0 ? de_pct((float) ($ev['lead_sent'] ?? 0), $cur['visitors']) : '–',
        'sources' => array_map(fn ($r) => [SOURCE_LABELS[$r[0]] ?? ($r[0] !== '' ? $r[0] : 'Unbekannt'), $r[1], de_pct($r[1], $visits)], $cur['sources']),
        'referrers' => array_slice($cur['referrers'], 0, 5),
        'devices' => array_map(fn ($r) => [DEVICE_LABELS[$r[0]] ?? ($r[0] !== '' ? $r[0] : 'Unbekannt'), $r[1], de_pct($r[1], $devicesTotal)], $cur['devices']),
        'pages' => array_map(fn ($r) => [$r[0] === '/' ? '/ (Startseite)' : $r[0], $r[1]], $cur['pages']),
        'contact' => array_map(fn ($e) => [$e[1], (int) ($ev[$e[0]] ?? 0)], CONTACT_EVENTS),
        'configButtons' => [
            ['Klicks im Konfigurator', (int) ($ev['config_to_inquiry'] ?? 0)],
            ['Klicks in der festen Leiste', (int) ($ev['config_to_inquiry_bar'] ?? 0)],
        ],
        'config' => [
            ['Konfigurator benutzt', (int) ($ev['config_start'] ?? 0)],
            ['Vom Konfigurator zur Anfrage', (int) ($ev['config_to_inquiry'] ?? 0) + (int) ($ev['config_to_inquiry_bar'] ?? 0)],
        ],
    ];
}

// ---------------------------------------------------------------------------------------------------------------------
// Mail

function report_occasion_label(string $id): string
{
    if ($id === 'ohne') return 'ohne Anlass';
    try { return occasion_label($id, 'de'); } catch (\Throwable) { return $id; }
}

/** Karte wie die Eckdaten der Anfrage-Mails, mit freiem Inhalt. */
function report_card(string $caption, string $inner, string $note = ''): string
{
    return '<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' . C['surface'] . '" style="background:' . C['surface'] . ';border:1px solid ' . C['line'] . ';border-radius:6px;">'
        . '<tr><td class="cap" style="padding:22px 24px 4px;">' . label($caption) . '</td></tr>'
        . '<tr><td class="cap" style="padding:0 24px ' . ($note === '' ? 18 : 0) . 'px;">' . $inner . '</td></tr>'
        . ($note !== '' ? '<tr><td class="cap" style="padding:10px 24px 20px;font:400 13px/1.6 ' . BODY . ';color:' . C['faint'] . ';">' . $note . '</td></tr>' : '')
        . '</table>';
}

/** Zeilen [Bezeichnung, Zahl, Zusatz?, Balken-Anteil 0..1?] mit Trennlinie, Zahl rechtsbündig. */
function report_rows(array $rows): string
{
    $out = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">';
    $last = count($rows) - 1;
    foreach (array_values($rows) as $i => $r) {
        [$label, $value] = $r;
        $extra = $r[2] ?? '';
        $bar = $r[3] ?? null;
        $border = $i < $last ? 'border-bottom:1px solid ' . C['line'] . ';' : '';
        $barHtml = $bar === null ? '' : '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:7px;"><tr>'
            . ($bar > 0 ? '<td width="' . max(1, (int) round($bar * 100)) . '%" height="3" bgcolor="' . C['accent'] . '" style="height:3px;background:' . C['accent'] . ';font-size:0;line-height:0;">&nbsp;</td>' : '')
            . ($bar < 1 ? '<td height="3" bgcolor="' . C['line'] . '" style="height:3px;background:' . C['line'] . ';font-size:0;line-height:0;">&nbsp;</td>' : '') . '</tr></table>';
        $out .= '<tr><td class="num" style="padding:11px 12px 11px 0;' . $border . 'vertical-align:top;font:400 15px/1.45 ' . BODY . ';color:' . C['text'] . ';">' . $label . $barHtml . '</td>'
            . '<td class="num" align="right" style="padding:11px 0;' . $border . 'vertical-align:top;white-space:nowrap;font:500 16px/1.4 ' . DISPLAY . ';color:' . C['head'] . ';">' . e($value)
            . ($extra !== '' ? '<span style="display:inline-block;min-width:52px;font:400 14px/1.4 ' . BODY . ';color:' . C['muted'] . ';">&nbsp;' . e($extra) . '</span>' : '') . '</td></tr>';
    }
    return $out . '</table>';
}

function report_empty(string $text): string
{
    return '<p style="margin:8px 0 0;font:400 15px/1.5 ' . BODY . ';color:' . C['muted'] . ';">' . e($text) . '</p>';
}

/** Kennzahlen nebeneinander (auf schmalen Bildschirmen untereinander). */
function report_tiles(array $tiles): string
{
    $cells = '';
    $w = (int) floor(100 / max(1, count($tiles)));
    foreach ($tiles as $i => [$label, $value, $compare]) {
        $cells .= '<td class="tile" width="' . $w . '%" style="padding:10px ' . ($i < count($tiles) - 1 ? 12 : 0) . 'px 4px 0;vertical-align:top;">'
            . '<p style="margin:0;font:400 13px/1.4 ' . BODY . ';color:' . C['faint'] . ';">' . e($label) . '</p>'
            . '<p class="num" style="margin:6px 0 0;font:500 28px/1.1 ' . DISPLAY . ';letter-spacing:-0.01em;color:' . C['head'] . ';">' . e($value) . '</p>'
            . '<p class="num" style="margin:6px 0 0;font:400 13px/1.45 ' . BODY . ';color:' . C['muted'] . ';">' . e($compare ?? '') . '</p></td>';
    }
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' . $cells . '</tr></table>';
}

function short_day(string $iso): string
{
    return (int) substr($iso, 8, 2) . '.' . (int) substr($iso, 5, 2) . '.' . substr($iso, 0, 4);
}

/** Mail des Monatsberichts: subject, text, html, images (cid). $prefix z. B. „[Test] “. */
function report_mail(array $m, string $prefix = ''): array
{
    $p = $m['period'];
    $leads = $m['leads'];
    $count = (int) $leads['count'];
    $legacy = $leads['source'] === 'untracked';
    $partialNote = match (true) {
        ($m['note'] ?? '') !== '' => $m['note'] . ': ' . $m['range'],
        $p['cut'] => 'Teilzeitraum: ' . $m['range'],
        $p['lateStart'] && $p['running'] => 'Teilmonat ab dem Launch, laufend: ' . $m['range'],
        $p['lateStart'] => 'Teilmonat ab dem Launch: ' . $m['range'],
        $p['running'] => 'Laufender Monat: ' . $m['range'],
        default => '',
    };
    $dm = fn (string $iso) => (int) substr($iso, 8, 2) . '.' . (int) substr($iso, 5, 2) . '.';
    $titleSuffix = match (true) {
        ($p['lateStart'] && $p['running']) || $p['cut'] => ' (' . $dm($p['from']) . '–' . $dm($p['to']) . ')',
        $p['lateStart'] => ' (ab ' . $dm($p['from']) . ')',
        $p['running'] => ' (bis ' . $dm($p['to']) . ')',
        default => '',
    };
    $leadWord = $count === 1 ? 'Anfrage' : 'Anfragen';
    // Alte Website (vor dem Event-Start): keine Anfragenzählung, Hauptzahl sind die Besucher*innen.
    $heroNumber = $legacy ? $m['traffic'][0][1] : de_int($count);
    $heroWord = $legacy ? 'Besucher*innen' : $leadWord;
    $subject = $prefix . 'FlyingStars · Fathom-Analytics-Monatsbericht ' . $m['title'] . $titleSuffix . ' · ' . $heroNumber . ' ' . $heroWord;
    $compareLead = $leads['compare'] ?? null;
    $firstLine = match (true) {
        $legacy => 'Ohne Vergleichszeitraum',
        $m['firstMonth'] => 'Erster Monat, kein Vergleich',
        default => $compareLead ?? 'Vormonat ohne Zählung',
    };

    // Anfragen nach Anlass und Showgröße
    $occRows = [];
    foreach ($leads['occasions'] as $id => $n) $occRows[] = [e(report_occasion_label((string) $id)), de_int($n), '', $count > 0 ? $n / $count : 0];
    $bucketRows = [];
    foreach (array_keys(BUCKET_LABELS) as $b) if (($leads['buckets'][$b] ?? 0) > 0) $bucketRows[] = [e(BUCKET_LABELS[$b]), de_int($leads['buckets'][$b]), '', $leads['buckets'][$b] / max(1, $count)];
    $leadNote = $leads['source'] === 'server'
        ? 'Serverzählung: jede versendete Anfrage.'
        : 'Fathom-Wert (Ereignis „Anfrage bestätigt“); Anfragen von Besucher*innen mit Werbeblocker fehlen.'
            . (isset($leads['serverSince']) ? ' Serverzählung seit ' . short_day($leads['serverSince']) . ': ' . de_int($leads['serverCount']) . '.' : '');
    $leadNote .= ' Gezählt werden Formularsendungen. Direkte E-Mails und Anrufe fehlen.';
    $leadCard = $legacy
        ? report_card('Anfragen', report_empty('Die alte Website hat Anfragen nicht gezählt.'))
        : ($count > 0
        ? report_card('Anfragen nach Anlass', report_rows($occRows) . ($bucketRows ? '<p style="margin:18px 0 0;">' . label('Showgröße') . '</p>' . report_rows($bucketRows) : ''), e($leadNote))
        : report_card('Anfragen nach Anlass', report_empty('Keine Anfragen im Zeitraum.'), e($leadNote)));

    $funnelRows = array_map(fn ($f) => [e($f['label']), de_int($f['n']), $f['share']], $m['funnel']);
    $visits = max(1, array_sum(array_column($m['sources'], 1)));
    $sources = array_map(fn ($r) => [e($r[0]), de_int($r[1]), $r[2], $r[1] / $visits], $m['sources']);
    $refs = array_map(fn ($r) => [e($r[0]), de_int($r[1])], $m['referrers']);
    $devices = array_map(fn ($r) => [e($r[0]), $r[2]], $m['devices']);
    $pages = array_map(fn ($r) => ['<span style="word-break:break-all;">' . e($r[0]) . '</span>', de_int($r[1])], $m['pages']);
    $contactRows = [...$m['contact'], $m['config'][0], ...$m['configButtons']];
    $contactNote = 'Kontaktklicks belegen kein Gespräch. Die beiden Knöpfe führen zur Anfrage. Ein Klick belegt keinen Versand.';
    $sourceNote = 'Anzeigen und Kampagnen enthalten auch Aufrufe über markierte Links in Bestätigungsmails. Die Quelle beschreibt den Besuch und kann von der ersten Empfehlung abweichen.';
    $funnelNote = 'Die Prozentwerte vergleichen Ereignisse mit dem vorherigen Schritt. Eine Person kann mehrfach zählen. Verhältnis von bestätigten Formularsendungen zur Besucherzahl (Fathom): ' . $m['leadRate'] . '.'
        . ($m['period']['from'] < EVENTS_SINCE ? ' Die Ereignisse werden erst seit dem Abend des 17.12.2026 erfasst.' : '');
    $clicks = array_map(fn ($r) => [e($r[0]), de_int($r[1])], $contactRows);

    $hero = kicker('Fathom-Analytics-Monatsbericht · ' . $m['title'])
        . '<p class="num big" style="margin:6px 0 0;font:500 76px/1 ' . DISPLAY . ';letter-spacing:-0.03em;color:' . C['head'] . ';">' . $heroNumber . '</p>'
        . '<p style="margin:10px 0 0;font:500 22px/1.25 ' . DISPLAY . ';color:' . C['head'] . ';">' . $heroWord . '</p>'
        . '<p class="num" style="margin:12px 0 0;font:400 16px/1.55 ' . BODY . ';color:' . C['muted'] . ';">' . e($firstLine) . '</p>'
        . ($partialNote !== '' ? '<p class="num" style="margin:4px 0 0;font:400 16px/1.55 ' . BODY . ';color:' . C['muted'] . ';">' . str_replace(e($m['range']), '<span style="white-space:nowrap;">' . e($m['range']) . '</span>', e($partialNote)) . '</p>' : '');

    $rows = implode('', [
        team_header('Fathom Analytics'),
        row('36px 40px 0', $hero),
        row('28px 40px 0', $leadCard),
        row('20px 40px 0', report_card('Besuche', report_tiles($m['traffic']))),
        $legacy ? '' : row('20px 40px 0', report_card('Weg zur Anfrage', report_rows($funnelRows), e($funnelNote))),
        row('20px 40px 0', report_card('Herkunft der Besuche', ($sources ? report_rows($sources) : report_empty('Keine Besuche im Zeitraum.'))
            . ($refs ? '<p style="margin:18px 0 0;">' . label('Verweisende Websites') . '</p>' . report_rows($refs) : '')
            . ($devices ? '<p style="margin:18px 0 0;">' . label('Geräte') . '</p>' . report_rows($devices) : ''), e(($refs ? 'Verweisende Websites können auch Anzeigen enthalten. ' : '') . ($legacy ? '' : $sourceNote)))),
        row('20px 40px 0', report_card('Meistbesuchte Seiten', $pages ? report_rows($pages) : report_empty('Keine Seitenaufrufe im Zeitraum.'), 'Seitenaufrufe je Pfad, Sprachfassungen getrennt.')),
        $legacy ? '' : row('20px 40px 0', report_card('Kontaktwege und Konfigurator', report_rows($clicks), e($contactNote))),
        team_footer([
            'Zeitraum <span style="white-space:nowrap;">' . e($m['range']) . '</span> (Berliner Zeit)',
            'Besuche und Klicks: Fathom, ohne Besucher*innen mit Werbeblocker.',
            'Automatisch erstellt am ' . e($m['created']) . '.',
        ]),
    ]);

    $text = ['FlyingStars · Fathom-Analytics-Monatsbericht ' . $m['title'], '', "$heroNumber $heroWord", $firstLine];
    if ($partialNote !== '') $text[] = $partialNote;
    $section = function (string $title, array $lines) use (&$text) { array_push($text, '', strtoupper($title), ...$lines); };
    if ($legacy) $section('Anfragen', ['Die alte Website hat Anfragen nicht gezählt.']);
    else $section('Anfragen nach Anlass', $count > 0 ? array_map(fn ($id, $n) => report_occasion_label((string) $id) . ': ' . de_int($n), array_keys($leads['occasions']), $leads['occasions']) : ['Keine Anfragen im Zeitraum.']);
    if ($bucketRows) $section('Showgröße', array_map(fn ($b) => BUCKET_LABELS[$b] . ': ' . de_int($leads['buckets'][$b]), array_keys(array_filter($leads['buckets']))));
    if (!$legacy) $text[] = $leadNote;
    $section('Besuche', array_map(fn ($t) => $t[0] . ': ' . $t[1] . ($t[2] ? ' (' . $t[2] . ')' : ''), $m['traffic']));
    if (!$legacy) $section('Weg zur Anfrage', [...array_map(fn ($f) => $f['label'] . ': ' . de_int($f['n']) . ($f['share'] !== '' ? ' (' . $f['share'] . ')' : ''), $m['funnel']), $funnelNote]);
    $section('Herkunft der Besuche', [...array_map(fn ($r) => "$r[0]: " . de_int($r[1]) . " ($r[2])", $m['sources']), ...array_map(fn ($r) => "Verweis $r[0]: " . de_int($r[1]), $m['referrers']), ...array_map(fn ($r) => "Gerät $r[0]: $r[2]", $m['devices'])]);
    if (!$legacy) $text[] = $sourceNote;
    $section('Meistbesuchte Seiten', array_map(fn ($r) => "$r[0]: " . de_int($r[1]), $m['pages']));
    if (!$legacy) $section('Kontaktwege und Konfigurator', [...array_map(fn ($r) => "$r[0]: " . de_int($r[1]), $contactRows), $contactNote]);
    array_push($text, '', 'Zeitraum ' . $m['range'] . ' (Berliner Zeit). Besuche und Klicks: Fathom, ohne Besucher*innen mit Werbeblocker.', '');

    // head() setzt $css in die Regel für ≤ 620 px; die Kennzahlen stapeln sich erst unter 480 px (zweite Regel).
    $css = '.card td.cap{padding-left:18px!important;padding-right:18px!important}.big{font-size:64px!important}}'
        . '@media (max-width:480px){.tile{display:block!important;width:100%!important;padding:10px 0 6px!important}';
    $preheader = implode(' · ', $legacy ? [$m['traffic'][0][1] . ' Besucher*innen', $m['traffic'][1][1] . ' Seitenaufrufe'] : [de_int($count) . " $leadWord", $m['traffic'][0][1] . ' Besucher*innen', $m['traffic'][1][1] . ' Seitenaufrufe']);
    return ['subject' => $subject, 'text' => implode("\n", $text), 'html' => head($subject, $css) . shell($preheader, $rows), 'images' => ['logo', 'line']];
}
