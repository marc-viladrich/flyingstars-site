<?php
// Testzugang zum PHP-Endpoint für scripts/contact-php.test.mjs: liest einen Auftrag als JSON von stdin, ruft
// FlyingStars\Contact\handle() mit Ersatz für Versand, Turnstile und Uhr auf und gibt Antwort und Mails als JSON aus.
// Kein Netz, kein SMTP.
declare(strict_types=1);

namespace FlyingStars\Contact;

require dirname(__DIR__, 2) . '/public/api/_lib/endpoint.php';

$job = json_decode((string) stream_get_contents(STDIN), true, 64, JSON_THROW_ON_ERROR);
$bin = fn (string $bytes) => ['length' => strlen($bytes), 'sha256' => hash('sha256', $bytes)];

if ($job['op'] === 'mime') {
    $m = $job['mail'];
    foreach (['inline', 'attachments'] as $k) foreach ($m[$k] ?? [] as $i => $part) $m[$k][$i]['bytes'] = base64_decode($part['bytes']);
    $n = 0;
    echo build_mime($m, date_from_ms($job['now']), function () use (&$n) { return sprintf('00000000-0000-4000-8000-%012d', ++$n); });
    exit;
}
if ($job['op'] === 'smtp') {
    // Versand gegen einen lokalen TLS-Testserver (Zertifikat über cafile), Mitschrift ohne Zugangsdaten
    $log = [];
    try {
        send_smtp($job['config'], $job['message'], 5.0, function (string $line) use (&$log) { $log[] = $line; });
        echo js_json(['ok' => true, 'log' => $log]);
    } catch (\Throwable $error) {
        echo js_json(['ok' => false, 'error' => get_class($error), 'code' => $error instanceof SmtpRejection ? $error->smtpCode : null, 'log' => $log]);
    }
    exit;
}
if ($job['op'] === 'map') {
    // Eine Hilfsfunktion über viele Argumentlisten (ein PHP-Aufruf statt hunderter)
    echo js_json(array_map(fn ($args) => ('FlyingStars\\Contact\\' . $job['fn'])(...$args), $job['args']));
    exit;
}
if ($job['op'] === 'eval') {
    // Einzelne Hilfsfunktionen (Daten, Formate) mit JSON-Argumenten
    echo js_json(('FlyingStars\\Contact\\' . $job['fn'])(...$job['args']));
    exit;
}

$r = $job['request'];
$body = base64_decode($r['body'] ?? '');
$request = new Request($r['method'], $r['url'], $r['headers'], $body);
if (($job['mode'] ?? 'raw') === 'fallback' && preg_match('/^multipart\/form-data/i', $r['headers']['content-type'] ?? '')) {
    // Wie PHP-FPM mit enable_post_data_reading=1: $_POST/$_FILES, gleichnamige Felder fallen auf den letzten Wert zusammen.
    $post = []; $files = []; $tmp = [];
    foreach (parse_multipart($body, $r['headers']['content-type']) as [$k, $v]) {
        if (is_string($v)) { $post[$k] = $v; continue; }
        $path = tempnam(sys_get_temp_dir(), 'fs-upload-');
        file_put_contents($path, $v->bytes);
        $tmp[] = $path;
        $files[$k] = ['name' => $v->name, 'type' => $v->type, 'tmp_name' => $path, 'error' => UPLOAD_ERR_OK, 'size' => strlen($v->bytes)];
    }
    $request = new Request($r['method'], $r['url'], $r['headers'], null, form_from_globals($post, $files));
}

$mails = [];
$leads = [];
$sendFail = $job['sendFail'] ?? [];
$env = new Env(
    $job['config'],
    dirname(__DIR__, 2) . '/public',
    function (array $smtp, string $site, array $mail) use (&$mails, $sendFail, $bin) {
        $index = count($mails);
        foreach (['inline', 'attachments'] as $k) if (isset($mail[$k])) $mail[$k] = array_map(fn ($p) => [...$p, 'bytes' => $bin($p['bytes'])], $mail[$k]);
        $mails[] = ['config' => $smtp, 'site' => $site, 'mail' => $mail];
        $fail = $sendFail[$index] ?? null;
        if ($fail === 'reject') throw new SmtpRejection(550);
        if ($fail === 'error') throw new \RuntimeException('SMTP timed out');
    },
    function (string $secret, string $token) use ($job) {
        $t = $job['turnstile'] ?? null;
        if ($t === 'error') return null;
        return $t;
    },
    fn () => (float) $job['now'],
    // Rate-Limit: Liste der Antworten je Versandversuch (true = senden), fehlt = kein Limit
    isset($job['admit']) ? function () use (&$job) { return (bool) array_shift($job['admit']); } : null,
    // Anfragen-Zähler: 'capture' sammelt die Zeilendaten, 'throw' prüft, dass ein Fehler den Versand nicht stört
    isset($job['record']) ? function (array $lead) use (&$leads, $job) { if ($job['record'] === 'throw') throw new \RuntimeException('Platte voll'); $leads[] = $lead; return true; } : null,
);
$response = handle($request, $env);
foreach ($tmp ?? [] as $path) @unlink($path);
echo js_json(['status' => $response->status, 'headers' => $response->headers, 'body' => $response->body, 'mails' => $mails] + (isset($job['record']) ? ['leads' => $leads] : []));
