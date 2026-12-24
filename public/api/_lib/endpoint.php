<?php
// Kontaktformular auf Hetzner: PHP-Fassung von functions/api/contact.ts mit demselben Antwortvertrag
// (docs/kontaktmails.md, docs/hetzner-kontaktformular.md). Mit `Accept: application/json` immer JSON
// ({ok:true,state:'sent'|'not-configured'} oder {ok:false,detail}); ohne JavaScript 303 auf die Danke-Seite der Sprache,
// bei Fehlern eine lesbare Seite. Die Anwendung speichert keine Anfragen und schreibt keine Versandlogs; auf Hetzner zählt
// leads.php jede versendete Anfrage ohne personenbezogene Daten (Zeitpunkt, Anlass, Sprache, Showgröße) für den Monatsbericht.
declare(strict_types=1);

namespace FlyingStars\Contact;

require_once __DIR__ . '/util.php';
require_once __DIR__ . '/data.php';
require_once __DIR__ . '/mails.php';
require_once __DIR__ . '/mime.php';
require_once __DIR__ . '/smtp.php';
require_once __DIR__ . '/logo.php';
require_once __DIR__ . '/form.php';
require_once __DIR__ . '/ratelimit.php';
require_once __DIR__ . '/leads.php';

// Runde 3 (13.12.2026): Design-Mitsprache (`stufe`) und Anzahl der Feedbackschleifen (`feedbackschleifen`) wie in contact.ts
const EXTRA_FIELDS = ['anlass', 'datum', 'datum-offen', 'ort', 'art', 'drohnen', 'drohnen-offen', 'budget', 'paket', 'stufe', 'feedbackschleifen', 'telefon', 'firma', 'ref'];
const CONTROL = '/[\x{0}-\x{1f}\x{7f}]/u';
const FOLLOW_UP_MAX_AGE = 24 * 60 * 60 * 1000;
const DEFAULT_CONFIG = '/usr/home/gbg9jya/flyingstars/config/contact.php';
/** Hetzner-Vorschauen (docs/deployment.md → Previews). Ihre Releases liegen unter _previews/ in der Webroot. */
const PREVIEW_HOST = 'preview.flyingstars.art';
/** Alte Formulare (Seiten aus dem Cache) schicken noch die Art der Show statt der Drohnenzahl: ihr früheres Paket. */
const ART_PACKAGE = ['2d' => 'SPARK', '3d' => 'HORIZON', 'story' => 'ODYSSEY'];

final class Response
{
    public function __construct(public int $status, public array $headers, public string $body) {}
}

/** Wer antwortet wem: Sprache, Formular und Wunschformat der anfragenden Seite. */
final class Reply
{
    public \Closure $t;
    public function __construct(public Request $request, public string $locale = 'de', public string $kind = 'inquiry')
    {
        $this->t = translator($locale);
    }
    public function setLocale(string $locale): void
    {
        $this->locale = $locale;
        $this->t = translator($locale);
    }
}

/**
 * Laufzeitumgebung des Handlers. Produktion: Konfiguration aus der Datei, SMTP, Turnstile per curl, Uhr. Tests ersetzen
 * send/verify/now.
 */
final class Env
{
    /** @param array<string,string> $config Werte mit den Namen der Cloudflare-Variablen (SMTP_HOST …) */
    public function __construct(
        public array $config,
        /** Dokumentwurzel der Website (Mailbilder unter media/mail/) */
        public string $assetRoot,
        /** fn(array $smtp, string $site, array $mail): void */
        public \Closure $send,
        /** fn(string $secret, string $token): ?array  Antwort von siteverify oder null bei Netzfehler */
        public \Closure $verify,
        /** Millisekunden seit 1970 */
        public \Closure $now,
        /** fn(): bool  Rate-Limit je Besucher (ratelimit.php): true = senden, false = 429. null = kein Limit */
        public ?\Closure $admit = null,
        /** fn(array $lead): bool  Anfragen-Zähler (leads.php), nur Hetzner-Produktion. null = kein Zähler */
        public ?\Closure $record = null,
    ) {}

    public function get(string $key): string
    {
        $v = $this->config[$key] ?? '';
        return is_scalar($v) ? (string) $v : '';
    }
}

function json_response(array $body, int $status = 200): Response
{
    $headers = ['content-type' => 'application/json; charset=utf-8', 'cache-control' => 'no-store', 'x-content-type-options' => 'nosniff', 'referrer-policy' => 'no-referrer'];
    if ($status === 405) $headers['allow'] = 'POST';
    return new Response($status, $headers, js_json($body));
}

function wants_json(Request $r): bool
{
    return str_contains($r->header('accept') ?? '', 'application/json');
}

function site_name(Env $env): string
{
    $name = $env->config['SITE_NAME'] ?? 'FlyingStars';
    return js_slice(preg_replace('/[\x{0}-\x{1f}\x{7f}]/u', '', (string) $name) ?? '', 120);
}

/** Ein POST auf /api/contact. */
function handle(Request $request, Env $env): Response
{
    if ($request->method !== 'POST') return json_response(['ok' => false, 'detail' => translator('de')('contactAPI.post')], 405);
    $d = data();
    $limits = $d['limits'];
    $reply = new Reply($request);
    $pagePath = '';
    $referer = $request->header('referer');
    $pageOrigin = origin_of($referer ?? $request->url);
    if ($pageOrigin !== null && $pageOrigin === $request->origin()) {
        $pagePath = url_path($referer ?? $request->url);
        $reply->setLocale(locale_from_path($pagePath));
        $reply->kind = $pagePath === localized_path('/danke/', $reply->locale) ? 'source' : 'inquiry';
    }
    $fail = fn (int $status, string $key) => problem($reply, $status, ($reply->t)($key));
    // Keine fremden Websites als Browser-Mailrelay. Kein Ersatz für ein Rate-Limit.
    $origin = $request->header('origin');
    if ($origin !== null && $origin !== '' && $origin !== $request->origin()) return $fail(403, 'contactAPI.origin');
    $ct = $request->header('content-type') ?? '';
    if (!preg_match('/^(application\/x-www-form-urlencoded|multipart\/form-data)(;|$)/i', $ct)) return $fail(415, 'contactAPI.formData');
    $urlencoded = (bool) preg_match('/^application\/x-www-form-urlencoded/i', $ct);
    $length = $request->header('content-length');
    if ($length !== null && is_numeric(trim($length)) && (float) trim($length) > ($urlencoded ? $limits['body'] : $limits['logoBody'])) return $fail(413, 'contactAPI.bodySize');
    if ($request->truncated) return $fail(413, 'contactAPI.bodySize');
    try {
        if ($request->body === null) {
            $form = $request->fallback ?? [];
            $bodySize = (int) ($length ?? 0);
        } else {
            if (strlen($request->body) > $limits['logoBody']) return $fail(413, 'contactAPI.bodySize');
            $bodySize = strlen($request->body);
            $form = $urlencoded ? parse_urlencoded($request->body) : parse_multipart($request->body, $ct);
        }
    } catch (\Throwable) {
        return $fail(400, 'contactAPI.unreadable');
    }

    // Nur die beiden benannten Anhänge, jeder höchstens einmal; jedes andere Feld außer extras genau einmal.
    $counts = [];
    foreach ($form as [$k]) $counts[$k] = ($counts[$k] ?? 0) + 1;
    foreach ($form as [$k, $v]) {
        if ((!is_string($v) && !in_array($k, ['logo-original', 'logo-preview'], true)) || ($k !== 'extras' && $counts[$k] !== 1)) return $fail(400, 'contactAPI.invalidForm');
    }
    if (count($form) > $limits['fields']) return $fail(400, 'contactAPI.invalidForm');
    $hasFile = (bool) array_filter($form, fn ($e) => !is_string($e[1]));
    if (!$hasFile && $bodySize > $limits['body']) return $fail(413, 'contactAPI.bodySize');
    $locale = form_get($form, 'locale');
    $reply->setLocale(is_string($locale) && in_array($locale, $d['locales'], true) ? $locale : 'de');
    $get = fn (string $key) => js_trim(field_text(form_get($form, $key)));
    $reply->kind = $get('kind') === 'quelle' ? 'source' : 'inquiry';
    // Honeypot: bewusst Erfolg vortäuschen, ohne Versand.
    if ($get('website') !== '') return confirmed($reply);
    if ($reply->kind === 'source') return source($reply, $env, $form);
    // Ergänzende, umgehbare Zeitfalle. Kein Tracking, keine Sperre für No-JS.
    $duration = $get('form-duration');
    if ($duration !== '' && (!preg_match('/^\d{1,12}$/D', $duration) || (int) $duration < 2000)) return $fail(400, 'contactAPI.wait');

    $name = $get('name'); $email = $get('email'); $message = $get('message');
    $extra = [];
    foreach (EXTRA_FIELDS as $key) $extra[$key] = $get($key);
    // Wiederholtes Feld (ohne JavaScript) oder kommagetrennt (Formularskript; PHP behält bei multipart nur den letzten Wert).
    $extras = [];
    foreach (form_all($form, 'extras') as $v) foreach (explode(',', field_text($v)) as $part) $extras[] = js_trim($part);
    $extras = array_values(array_filter($extras, fn ($v) => $v !== ''));
    if (count($extras) > $limits['extras']) return $fail(400, 'contactAPI.extras');
    foreach ($extras as $value) if (!preg_match('/^[a-z]+(-[a-z]+)*$/D', $value) || js_len($value) > $limits['extraId']) return $fail(400, 'contactAPI.extras');
    if ($name === '' || $email === '' || ($message === '' && $extra['anlass'] === '')) return $fail(400, 'contactAPI.required');
    foreach ($extra as $value) if (js_len($value) > $limits['extra'] || preg_match(CONTROL, $value)) return $fail(400, 'contactAPI.additional');
    if ($extra['anlass'] !== '' && !in_array($extra['anlass'], occasion_ids(), true)) return $fail(400, 'contactAPI.occasion');
    if ($extra['paket'] !== '' && !in_array($extra['paket'], $d['packages'], true)) return $fail(400, 'contactAPI.package');
    if ($extra['art'] !== '' && !in_array($extra['art'], $d['arts'], true)) return $fail(400, 'contactAPI.additional');
    if ($extra['stufe'] !== '' && !array_key_exists($extra['stufe'], $d['price']['tiers'])) return $fail(400, 'contactAPI.additional');
    if ($extra['feedbackschleifen'] !== '' && (!preg_match('/^\d$/D', $extra['feedbackschleifen']) || (int) $extra['feedbackschleifen'] > $d['price']['feedbackMax'])) return $fail(400, 'contactAPI.additional');
    if ($extra['ref'] !== '' && !preg_match('/' . $d['sources']['ref'] . '/D', $extra['ref'])) return $fail(400, 'contactAPI.additional');
    if ($extra['datum-offen'] !== '' && $extra['datum-offen'] !== 'ja') return $fail(400, 'contactAPI.openDate');
    if ($extra['drohnen-offen'] !== '' && $extra['drohnen-offen'] !== 'ja') return $fail(400, 'contactAPI.additional');
    // „Noch nicht festgelegt“ (Runde 7): offen schlägt eine Zahl, die ohne JavaScript im Feld stehen geblieben ist
    if ($extra['drohnen-offen'] !== '') $extra['drohnen'] = '';
    if ($extra['datum'] !== '' && (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $extra['datum'], $dm) || !valid_day((int) $dm[1], (int) $dm[2], (int) $dm[3]))) return $fail(400, 'contactAPI.date');
    // Runde 5 (Marc, 15.12.2026): mit Indoor gilt dessen Spanne (dronesValid in inquiry.mjs), sonst ab dronesMin
    $indoor = in_array('indoor', $extras, true);
    [$dronesMin, $dronesMax] = $indoor ? [$d['price']['indoor']['min'], $d['price']['indoor']['max']] : [$limits['dronesMin'], $limits['dronesMax']];
    if ($extra['drohnen'] !== '' && (!preg_match('/^\d+$/D', $extra['drohnen']) || (float) $extra['drohnen'] < $dronesMin || (float) $extra['drohnen'] > $dronesMax)) return $fail(400, 'contactAPI.drones');
    if (js_len($name) > $limits['name'] || js_len($email) > $limits['email'] || js_len($message) > $limits['message']) return $fail(400, 'contactAPI.length');
    if (!is_mailbox($email)) return $fail(400, 'contactAPI.email');
    if (preg_match(CONTROL, $name) || preg_match(CONTROL, $email) || preg_match('/[\x{0}-\x{8}\x{b}\x{c}\x{e}-\x{1f}\x{7f}]/u', $message)) return $fail(400, 'contactAPI.characters');
    if ($extra['datum-offen'] !== '') $extra['datum'] = '';
    $extraIds = array_values(array_unique($extras));
    try {
        $attachment = logo_attachments($form, $limits['logoFile']);
    } catch (\Throwable) {
        return $fail(400, 'logoInquiry.invalid');
    }

    $secret = $env->get('TURNSTILE_SECRET');
    if ($secret !== '') {
        $token = $get('cf-turnstile-response');
        if ($token === '' || js_len($token) > 2048) return $fail(403, 'contactAPI.spam');
        $result = ($env->verify)($secret, $token);
        if ($result === null) return $fail(503, 'contactAPI.spamUnavailable');
        if (($result['success'] ?? null) !== true || ($result['hostname'] ?? null) !== parse_url($request->url, PHP_URL_HOST)) return $fail(403, 'contactAPI.spam');
    }

    $de = translator('de');
    $t = $reply->t;
    $extraLabels = $d['extraLabels'];
    // Feedbackschleifen mit Anzahl; ohne Anzahl (ohne JavaScript) ist es eine
    $feedbackRounds = (int) $extra['feedbackschleifen'] ?: 1;
    $extrasFor = fn (\Closure $tr) => array_map(fn ($id) => $id === 'feedback' ? $tr('mail.confirm.feedbackRounds', ['n' => $feedbackRounds]) : (isset($extraLabels[$id]) ? $tr($extraLabels[$id]) : strtoupper($id[0]) . substr($id, 1)), $extraIds);
    // Design-Mitsprache mit Aufpreis; der Ab-Preis rechnet ihn ein wie Formular und Preistabelle
    $tier = $extra['stufe'];
    $tierFor = fn (\Closure $tr, string $locale) => $tier !== '' ? $tr("preise.tier.$tier.name") . ($d['price']['tiers'][$tier] ? ' (+' . money($d['price']['tiers'][$tier], $locale) . ')' : '') : '';
    // Ein leeres Drohnenfeld zeigt das Formular mit dem Platzhalter 200; die Mails nennen denselben Wert als Richtwert, bei
    // alten Formularen die Zahl des früheren Pakets. Dazu der Ab-Preis wie im Formular (from_price, price-model.mjs).
    // Drohnenzahl offen (Runde 7): keine Zahl, der Ab-Preis gilt für die kleinste Zahl der Auswahl (dronesRange)
    $dronesOpen = $extra['drohnen-offen'] !== '';
    $dronesSuggested = !$dronesOpen && $extra['drohnen'] === '';
    // Indoor ohne Zahl: die kleinste Indoor-Zahl als Richtwert (suggestedDrones); Indoor-Preis = Einstieg, individuell (Runde 7)
    $drones = $dronesOpen ? '' : ($extra['drohnen'] !== '' ? $extra['drohnen'] : (string) ($indoor ? $d['price']['indoor']['min'] : package_drones($extra['paket'] !== '' ? $extra['paket'] : (ART_PACKAGE[$extra['art']] ?? ''))));
    $siteOrigin = $request->origin();
    $host = substr($siteOrigin, strpos($siteOrigin, '://') + 3);
    $now = ($env->now)();
    $receivedAt = date_from_ms($now);
    $quote = show_quote($dronesOpen ? ($indoor ? $d['price']['indoor']['min'] : $limits['dronesMin']) : (int) $drones, $tier, $extra['datum'], $receivedAt->setTimezone(new \DateTimeZone('Europe/Berlin'))->format('Y-m-d'), $indoor);
    $extraTotal = 0;
    // Wie inquiryEstimate: feste Extras erst nach dem Rabatt auf die Show addieren.
    // Indoor bleibt individuell. Enthaltene und variable Extras haben keinen Einzelpreis.
    if (!$indoor) {
        $prices = $limits['extraUnitPrices'][$tier ?: 'freie-hand'];
        foreach ($extraIds as $id) {
            $extraTotal += ($prices[$id] ?? 0) * ($id === 'feedback' ? $feedbackRounds : 1);
        }
    }
    $priceFor = static function (\Closure $tr, string $locale) use ($quote, $extraTotal): string {
        $total = money($quote['amount'] + $extraTotal, $locale);
        if (!$extraTotal) return $total;
        $parts = $tr('mail.confirm.priceParts', [
            'base' => money($quote['amount'], $locale), 'extras' => money($extraTotal, $locale),
        ]);
        return $total . ' (' . $parts . ')';
    };
    // Saisonaufpreis und Frühbuchungsrabatt als eigene Zeilen (im Ab-Preis schon eingerechnet), leer, wenn sie nicht gelten
    $season = fn (string $locale) => $quote['surcharge'] ? '+' . money($quote['surcharge'], $locale) : '';
    $early = fn (string $locale) => $quote['discount'] ? '−' . percent_text($quote['discount'], $locale) : '';
    // Reihenfolge der Schlüssel wie im Objekt der Pages Function (die signierten Daten sind JSON-Text).
    $teamInput = [
        'occasion' => $extra['anlass'] !== '' ? occasion_label($extra['anlass'], 'de') : '', 'date' => $extra['datum'], 'dateOpen' => $extra['datum-offen'] !== '',
        'drones' => $drones, 'dronesSuggested' => $dronesSuggested, 'dronesOpen' => $dronesOpen, 'from' => $priceFor($de, 'de'), 'individual' => $quote['individual'], 'season' => $season('de'), 'early' => $early('de'), 'tier' => $tierFor($de, 'de'),
        'budget' => $extra['budget'], 'name' => $name, 'email' => $email, 'message' => $message, 'site' => site_name($env), 'locale' => $reply->locale,
        'page' => $pagePath !== '' ? $host . $pagePath : '', 'ref' => $extra['ref'], 'extras' => $extrasFor($de),
        'phone' => $extra['telefon'], 'company' => $extra['firma'], 'place' => $extra['ort'],
        'attachments' => array_map(fn ($f) => $f['name'], $attachment), 'receivedAt' => $receivedAt,
    ];
    $team = team_mail($teamInput);
    // Die Bestätigung gibt alles zurück, was geschickt wurde (Marc, 03.12.2026); Dateien nur als Namen.
    $confirmation = confirmation_mail([
        'occasion' => $extra['anlass'] !== '' ? occasion_label($extra['anlass'], $reply->locale) : '', 'date' => $extra['datum'], 'dateOpen' => $extra['datum-offen'] !== '',
        'drones' => $drones, 'dronesSuggested' => $dronesSuggested, 'dronesOpen' => $dronesOpen, 'from' => $priceFor($t, $reply->locale), 'individual' => $quote['individual'], 'season' => $season($reply->locale), 'early' => $early($reply->locale), 'tier' => $tierFor($t, $reply->locale),
        'budget' => $extra['budget'], 'name' => $name, 'email' => $email, 'message' => $message, 'locale' => $reply->locale, 'origin' => $siteOrigin, 'contact' => $d['contact'],
        'extras' => $extrasFor($t), 'phone' => $extra['telefon'], 'company' => $extra['firma'], 'place' => $extra['ort'],
        'attachments' => $attachment ? uploaded_logo_name($form) : [],
    ], $t);
    $images = mail_images($env, array_values(array_unique([...$team['images'], ...$confirmation['images']])));

    $teamMessage = with_images($team, $images) + ['replyTo' => ['email' => $email, 'name' => $name], 'attachments' => $attachment];
    if ($extra['ref'] !== '') $teamMessage['thread'] = ['id' => $extra['ref']];
    $confirmMessage = with_images($confirmation, $images) + [
        'to' => $email,
        // Eingangsbestätigung: Antworten landen beim Team, automatische Abwesenheitsnotizen bleiben aus (RFC 3834).
        'headers' => ['Auto-Submitted: auto-replied', 'X-Auto-Response-Suppress: All'],
    ];
    // Für den Anfragen-Zähler nur feste IDs, keine Eingaben der Person (Name, Mail, Text, Ort, Datum).
    $lead = ['at' => $now, 'occasion' => $extra['anlass'], 'locale' => $reply->locale, 'bucket' => drone_bucket($drones, $dronesOpen), 'suggested' => $dronesSuggested];
    return deliver_reply($reply, $env, $teamMessage, $confirmMessage, follow_up_for($env, $extra['ref'], $teamInput, $now), $lead);
}

/** FormData-Wert als Text wie String(form.get(key) ?? ''). */
function field_text(mixed $value): string
{
    return $value === null ? '' : (is_string($value) ? $value : '[object File]');
}

function date_from_ms(float $ms): \DateTimeImmutable
{
    $seconds = (int) floor($ms / 1000);
    $millis = (int) ($ms - $seconds * 1000);
    return (new \DateTimeImmutable('@' . $seconds))->modify('+' . $millis . ' milliseconds')->setTimezone(new \DateTimeZone('UTC'));
}

function iso_ms(\DateTimeInterface $date): string
{
    return \DateTimeImmutable::createFromInterface($date)->setTimezone(new \DateTimeZone('UTC'))->format('Y-m-d\TH:i:s.v\Z');
}

function b64url(string $bytes): string
{
    return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
}

// Vollständige Ergänzungsmail (Marc, 03.12.2026): der Server signiert die Daten der Team-Mail, der Browser schickt sie
// mit der Herkunftsantwort zurück. HMAC-SHA-256 über „ref.at.data“, wie in der Pages Function.
function follow_up_for(Env $env, string $ref, array $input, float $now): ?array
{
    $key = $env->get('CONTACT_SIGNING_KEY');
    if ($key === '' || $ref === '') return null;
    $data = js_json(array_replace($input, ['receivedAt' => iso_ms($input['receivedAt'])]));
    $at = sprintf('%.0f', $now);
    return ['followUp' => ['data' => $data, 'at' => $at, 'sig' => b64url(hash_hmac('sha256', "$ref.$at.$data", $key, true))]];
}

/** Geprüfte Anfragedaten aus der Herkunftsantwort, oder null (fehlt, verändert, zu alt, anderer Bezug). */
function verified_inquiry(Env $env, string $ref, string $data, string $at, string $sig): ?array
{
    $key = $env->get('CONTACT_SIGNING_KEY');
    if ($key === '' || $ref === '' || $data === '' || !preg_match('/^\d{10,14}$/D', $at) || !preg_match('/^[A-Za-z0-9_-]{43}$/D', $sig)) return null;
    $age = ($env->now)() - (float) $at;
    if ($age < -60_000 || $age > FOLLOW_UP_MAX_AGE) return null;
    if (!hash_equals(b64url(hash_hmac('sha256', "$ref.$at.$data", $key, true)), $sig)) return null;
    try {
        $inquiry = json_decode($data, true, 32, JSON_THROW_ON_ERROR);
        if (!is_array($inquiry) || ($inquiry['ref'] ?? null) !== $ref) return null;
        $inquiry['receivedAt'] = new \DateTimeImmutable((string) ($inquiry['receivedAt'] ?? 'now'));
        return $inquiry;
    } catch (\Throwable) {
        return null;
    }
}

/** HTML-Fassung mit ihren Bildern, oder nur Text, wenn ein Bild fehlt (kein Bild mit kaputtem Verweis). */
function with_images(array $mail, ?array $images): array
{
    if ($images === null) return ['subject' => $mail['subject'], 'text' => $mail['text']];
    return ['subject' => $mail['subject'], 'text' => $mail['text'], 'html' => $mail['html'], 'inline' => array_map(fn ($cid) => $images[$cid], $mail['images'])];
}

/** Bildteile der Mails aus dem ausgelieferten Release (statt env.ASSETS auf Cloudflare). */
function mail_images(Env $env, array $ids): ?array
{
    $assets = data()['mail']['assets'];
    $out = [];
    foreach ($ids as $cid) {
        $asset = $assets[$cid] ?? null;
        if (!$asset) return null;
        $file = rtrim($env->assetRoot, '/') . $asset['path'];
        $bytes = is_file($file) ? file_get_contents($file) : false;
        if ($bytes === false) return null;
        $out[$cid] = ['cid' => $cid, 'name' => basename($asset['path']), 'type' => $asset['type'], 'bytes' => $bytes];
    }
    return $out;
}

/** Name der Logodatei, wie die Person sie hochgeladen hat. */
function uploaded_logo_name(array $form): array
{
    $file = form_get($form, 'logo-original');
    $name = $file instanceof UploadedFile ? js_slice(js_trim(preg_replace('/[\x{0}-\x{1f}\x{7f}]/u', '', $file->name) ?? ''), 120) : '';
    return $name !== '' ? [$name] : [];
}

function source(Reply $reply, Env $env, array $form): Response
{
    $d = data();
    $fail = fn (int $status, string $key) => problem($reply, $status, ($reply->t)($key));
    $get = fn (string $key) => js_trim(field_text(form_get($form, $key)));
    $allowed = ['kind', 'locale', 'ref', 'quelle', 'quelle-text', 'website', 'anlass', 'datum', 'anfrage', 'anfrage-zeit', 'anfrage-sig'];
    foreach ($form as [$k]) if (!in_array($k, $allowed, true)) return $fail(400, 'contactAPI.invalidForm');
    $value = $get('quelle');
    $ref = $get('ref');
    if (!in_array($value, $d['sources']['ids'], true)) return $fail(400, 'thanks.pleaseChooseAnAnswer');
    // Freitext gehört nur zu „Andere“; ein Rest aus einer vorherigen Wahl wird verworfen.
    $text = $value === $d['sources']['other'] ? $get('quelle-text') : '';
    if (js_len($text) > $d['sources']['textMax'] || preg_match(CONTROL, $text)) return $fail(400, 'contactAPI.additional');
    if ($ref !== '' && !preg_match('/' . $d['sources']['ref'] . '/D', $ref)) return $fail(400, 'contactAPI.additional');
    $inquiry = verified_inquiry($env, $ref, $get('anfrage'), $get('anfrage-zeit'), $get('anfrage-sig'));
    if ($inquiry) {
        $full = team_mail([...$inquiry, 'source' => ['answer' => $d['sources']['labels'][$value] ?? $value, 'text' => $text]]);
        return deliver_reply($reply, $env, with_images($full, mail_images($env, $full['images'])) + ['replyTo' => ['email' => (string) ($inquiry['email'] ?? ''), 'name' => (string) ($inquiry['name'] ?? '')], 'thread' => ['id' => $ref, 'reply' => true]]);
    }
    $anlass = $get('anlass');
    $datum = $get('datum');
    $threaded = $ref !== '' && ($anlass === '' || in_array($anlass, occasion_ids(), true)) && ($datum === '' || preg_match('/^\d{4}-\d{2}-\d{2}$/D', $datum));
    $mail = source_mail(['value' => $value, 'text' => $text, 'ref' => $ref, 'locale' => $reply->locale, 'receivedAt' => date_from_ms(($env->now)()), 'site' => site_name($env),
        'replyTo' => $threaded ? team_subject($anlass !== '' ? occasion_label($anlass, 'de') : '', $datum) : null]);
    $message = with_images($mail, mail_images($env, $mail['images']));
    if ($threaded) $message['thread'] = ['id' => $ref, 'reply' => true];
    return deliver_reply($reply, $env, $message);
}

/** mailConfig(env) aus src/server/contact-mail.ts */
function mail_config(Env $env): ?array
{
    $host = $env->get('SMTP_HOST'); $user = $env->get('SMTP_USER'); $pass = $env->get('SMTP_PASS'); $from = $env->get('CONTACT_FROM'); $to = $env->get('CONTACT_TO');
    $port = (int) $env->get('SMTP_PORT');
    $test = $env->get('CONTACT_TEST_MODE') === 'true';
    $sink = $test && $host === '127.0.0.1' && $port === 2465;
    if ($host === '' || $user === '' || $pass === '' || $from === '' || $to === '' || (!$sink && $port !== 465 && $port !== 587) || !is_mailbox($from) || !is_mailbox($to)) return null;
    $copy = $test && is_mailbox($env->get('CONTACT_TEST_COPY')) ? $env->get('CONTACT_TEST_COPY') : '';
    // Blindkopie an ein oder mehrere Postfächer, kommagetrennt; ungültige Einträge fallen weg.
    $bcc = array_values(array_filter(array_map(fn ($a) => js_trim($a), explode(',', $env->get('CONTACT_BCC'))), fn ($a) => is_mailbox($a)));
    $copies = filled([$copy, ...$bcc]);
    $config = ['host' => $host, 'port' => $port, 'user' => $user, 'pass' => $pass, 'from' => $from, 'to' => $to, 'copy' => $copy, 'copies' => $copies, 'recipients' => unique_mailboxes([$to, ...$copies]), 'test' => $test];
    if ($env->get('SMTP_CAFILE') !== '') $config['cafile'] = $env->get('SMTP_CAFILE');
    return $config;
}

function unique_mailboxes(array $list): array
{
    $out = [];
    foreach ($list as $a) if (!in_array(strtolower($a), array_map('strtolower', $out), true)) $out[] = $a;
    return $out;
}

/** Testmodus-Kennzeichen vor den Betreff, aber hinter ein „Re: “. */
function test_subject(string $subject): string
{
    return str_starts_with($subject, 'Re: ') ? 'Re: [Test FlyingStars-Formular] ' . substr($subject, 4) : '[Test FlyingStars-Formular] ' . $subject;
}

/** deliver aus src/server/contact-mail.ts: Empfänger, Testmodus, MIME, SMTP. */
function deliver(array $config, string $site, array $mail, ?\Closure $log = null): void
{
    // Testmodus: auch die Bestätigung geht an CONTACT_TO, nie an eine eingetippte Adresse.
    $to = $config['test'] ? $config['to'] : ($mail['to'] ?? $config['to']);
    $message = build_mime([...$mail, 'subject' => $config['test'] ? test_subject($mail['subject']) : $mail['subject'], 'from' => ['email' => $config['from'], 'name' => $site], 'to' => $to]);
    send_smtp([...$config, 'recipients' => unique_mailboxes([$to, ...$config['copies']])], $message, 10.0, $log);
}

function deliver_reply(Reply $reply, Env $env, array $mail, ?array $confirmation = null, ?array $answer = null, ?array $lead = null): Response
{
    $config = mail_config($env);
    if (!$config) return not_configured($reply);
    // Zählt Anfragen und Herkunftsantworten (die kein Turnstile haben) erst hier, nach allen Prüfungen.
    if ($env->admit !== null && !($env->admit)()) return problem($reply, 429, ($reply->t)('contactAPI.tooMany'));
    try {
        ($env->send)($config, site_name($env), $mail);
    } catch (SmtpRejection) {
        // Keine SMTP-Antworten ausgeben.
        return problem($reply, 502, ($reply->t)('contactAPI.delivery'));
    } catch (\Throwable) {
        // Nach einem Timeout kann die Mail bereits angenommen sein.
        return problem($reply, 503, ($reply->t)('contactAPI.unconfirmed'));
    }
    // Die Anfrage ist beim Team: zählen (nicht im Testmodus, nicht für Herkunftsantworten). Ein Fehler hier ändert nichts am Versand.
    if ($lead !== null && $env->record !== null && !$config['test']) {
        try { ($env->record)($lead); } catch (\Throwable) { /* bewusst still */ }
    }
    // Eine gescheiterte Bestätigung ändert daran nichts.
    if ($confirmation) {
        try { ($env->send)($config, site_name($env), $confirmation); } catch (\Throwable) { /* bewusst still: kein Versandlog */ }
    }
    return confirmed($reply, $reply->kind === 'inquiry' ? uuid() : null, $answer);
}

function confirmed(Reply $reply, ?string $requestId = null, ?array $answer = null): Response
{
    if (wants_json($reply->request)) return json_response(['ok' => true, 'state' => 'sent'] + ($requestId !== null ? ['requestId' => $requestId] : []) + ($answer ?? []));
    $t = $reply->t;
    if ($reply->kind === 'source') return page($reply, 200, $t('thanks.answerReceived'), $t('thanks.answerThanks'), [link(localized_path('/', $reply->locale), $t('contactAPI.toHome'))]);
    $location = $reply->request->origin() . localized_path('/danke/', $reply->locale);
    return new Response(303, ['location' => $location, 'cache-control' => 'no-store', 'referrer-policy' => 'no-referrer'], '');
}

function not_configured(Reply $reply): Response
{
    if (wants_json($reply->request)) return json_response(['ok' => true, 'state' => 'not-configured']);
    $message = $reply->kind === 'source' ? ($reply->t)('thanks.answerNotConfigured') : ($reply->t)('contact.formDeliveryHasNotBeenSetUpYetNothingWas', ['email' => data()['contact']['email']]);
    return not_sent($reply, 503, $message);
}

function problem(Reply $reply, int $status, string $detail): Response
{
    return wants_json($reply->request) ? json_response(['ok' => false, 'detail' => $detail], $status) : not_sent($reply, $status, $detail);
}

/** Zurück zum Formular, von dem die Meldung kam (nur gleicher Ursprung, ohne Query mit privatem Entwurfstext). */
function form_href(Reply $reply): string
{
    $referer = $reply->request->header('referer') ?? '';
    $same = origin_of($referer) !== null && origin_of($referer) === $reply->request->origin();
    if ($reply->kind === 'source') return localized_path('/danke/', $reply->locale) . '#danke';
    if ($same) return url_path($referer) . '#anfrage';
    return localized_path('/kontakt/', $reply->locale) . '#anfrage';
}

function link(string $href, string $label): string
{
    return '<a href="' . e($href) . '">' . e($label) . '</a>';
}

function not_sent(Reply $reply, int $status, string $message): Response
{
    $t = $reply->t;
    $c = data()['contact'];
    $headline = $reply->kind === 'source' ? $t('thanks.answerNotSent') : $t('contact.yourEnquiryCouldNotBeSent');
    return page($reply, $status, $headline, $message, [
        e($t('contactAPI.keepEntries')) . ' ' . link(form_href($reply), $t('contactAPI.backToForm')),
        e($t('contactAPI.otherWays')) . ' <a href="mailto:' . e($c['email']) . '">' . e($c['email']) . '</a> · ' . link($c['phone']['href'], $c['phone']['label']),
    ]);
}

/** Lesbare Antwort ohne JavaScript. Systemschrift, kein Skript, keine externen Ressourcen. */
function page(Reply $reply, int $status, string $headline, string $message, array $lines): Response
{
    $body = '<!doctype html><html lang="' . $reply->locale . '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>' . e($headline) . '</title>'
        . '<style>:root{color-scheme:light dark;font:1.0625rem/1.6 system-ui,sans-serif}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1.5rem;box-sizing:border-box}main{max-width:36rem}h1{font-size:1.75rem;line-height:1.2;margin:0 0 1rem;text-wrap:balance}p{margin:0 0 1rem}a{color:inherit;text-underline-offset:.2em}</style></head>'
        . '<body><main><h1>' . e($headline) . "</h1><p data-status=\"$status\">" . e($message) . '</p>' . implode('', array_map(fn ($l) => "<p>$l</p>", $lines)) . '</main></body></html>';
    return new Response($status, ['content-type' => 'text/html; charset=utf-8', 'cache-control' => 'no-store', 'x-content-type-options' => 'nosniff', 'referrer-policy' => 'no-referrer', 'content-security-policy' => "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"], $body);
}

/** Turnstile-Prüfung per curl; die Besucher-IP wird nicht weitergereicht. null = Dienst nicht erreichbar. */
function turnstile_verify(string $secret, string $token): ?array
{
    $ch = curl_init('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    curl_setopt_array($ch, [
        CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_HTTPHEADER => ['content-type: application/json'], CURLOPT_POSTFIELDS => js_json(['secret' => $secret, 'response' => $token]),
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
    ]);
    $body = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    if (!is_string($body)) return null;
    $result = json_decode($body, true);
    if (!is_array($result)) return null;
    return $status >= 200 && $status < 300 ? $result : ['success' => false];
}

/**
 * Konfiguration außerhalb des Webroots: PHP-Datei, die ein Array mit den Namen der Cloudflare-Variablen zurückgibt.
 * Previews (Host preview.flyingstars.art oder ein Release unter _previews/) lesen eine eigene Datei daneben
 * (contact.php → contact.preview.php), nie die der Produktion. docs/hetzner-kontaktformular.md → Konfiguration.
 * $server/$root nur für Tests; sonst die laufende Anfrage und die Dokumentwurzel dieses Releases.
 */
function config_path(?array $server = null, ?string $root = null): string
{
    $path = getenv('FS_CONTACT_CONFIG') ?: DEFAULT_CONFIG;
    return is_preview($server ?? $_SERVER, $root ?? dirname(__DIR__, 2)) ? preview_config_path($path) : $path;
}

function preview_config_path(string $path): string
{
    return (str_ends_with($path, '.php') ? substr($path, 0, -4) : $path) . '.preview.php';
}

/** Vorschau, wenn der Host die Preview-Domain ist oder dieses Release unter _previews/ liegt (__DIR__ ist ohne Symlinks). */
function is_preview(array $server, string $root): bool
{
    $host = strtolower(trim((string) ($server['HTTP_HOST'] ?? $server['SERVER_NAME'] ?? '')));
    $host = rtrim((string) preg_replace('/:\d+$/', '', $host), '.');
    return $host === PREVIEW_HOST || str_contains(str_replace('\\', '/', $root) . '/', '/_previews/');
}

/**
 * Previews laufen immer im Testmodus: Bestätigungen gehen an CONTACT_TO der Preview-Datei, nie an eine eingetippte
 * Adresse. Fehlt die Preview-Datei, bleibt das Formular dort unkonfiguriert (state: not-configured), es geht keine Mail raus.
 */
function load_config(?array $server = null, ?string $root = null): array
{
    $server ??= $_SERVER;
    $root ??= dirname(__DIR__, 2);
    $path = config_path($server, $root);
    if (!is_file($path)) return [];
    $config = (static fn () => include $path)();
    if (!is_array($config)) return [];
    if (is_preview($server, $root)) $config['CONTACT_TEST_MODE'] = 'true';
    return $config;
}

/** Optionale SMTP-Mitschrift zur Fehlersuche (SMTP_TRANSCRIPT = Datei außerhalb des Webroots). Ohne Zugangsdaten und
 * Nachrichteninhalt, aber mit Umschlagadressen: nur vorübergehend einschalten. */
function transcript(array $config): ?\Closure
{
    $file = (string) ($config['SMTP_TRANSCRIPT'] ?? '');
    if ($file === '') return null;
    return function (string $line) use ($file) { @file_put_contents($file, gmdate('c') . ' ' . $line . "\n", FILE_APPEND | LOCK_EX); };
}

function emit(Response $response): void
{
    http_response_code($response->status);
    header_remove('X-Powered-By');
    foreach ($response->headers as $name => $value) header("$name: $value");
    echo $response->body;
}

/** Einstieg aus public/api/contact.php */
function main(): void
{
    try {
        $config = load_config();
        $log = transcript($config);
        $env = new Env(
            $config,
            dirname(__DIR__, 2),
            function (array $smtp, string $site, array $mail) use ($log) { deliver($smtp, $site, $mail, $log); },
            fn (string $secret, string $token) => turnstile_verify($secret, $token),
            fn () => floor(microtime(true) * 1000),
            rate_limiter($config, config_path(), $_SERVER),
            lead_recorder($config, config_path(), is_preview($_SERVER, dirname(__DIR__, 2))),
        );
        emit(handle(request_from_globals(data()['limits']['logoBody']), $env));
    } catch (\Throwable) {
        emit(json_response(['ok' => false, 'detail' => translator('de')('contactAPI.unconfirmed')], 500));
    }
}
