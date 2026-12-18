<?php
// Monatsbericht der Website als Mail (docs/monatsbericht.md). Läuft auf dem Hetzner-Host per Cron über php-cgi:
//   /usr/local/php84/bin/php-cgi -q /usr/www/users/gbg9jya/_site/current/api/_lib/monthly-report.php [--month=2026-12]
//   [--dry-run=/pfad/bericht.html] [--to=adresse,adresse] [--test]
// Ohne --month der Vormonat (Berlin). Optionen auch als Umgebungsvariable FS_REPORT_ARGS ("--month=2026-12 --test"),
// falls php-cgi keine Argumente durchreicht. Bei einem Fehler geht eine kurze Klartextmail an REPORT_ERROR_TO, Exitcode 1.
// Konfiguration: ~/flyingstars/config/report.php (FS_REPORT_CONFIG) und für SMTP/Absender contact.php (FS_CONTACT_CONFIG).
// Über HTTP nicht aufrufbar (_lib/.htaccess sperrt den Ordner; zusätzlich bricht das Skript in einer Webanfrage ab).
declare(strict_types=1);

namespace FlyingStars\Contact;

if (isset($_SERVER['REQUEST_METHOD']) || isset($_SERVER['GATEWAY_INTERFACE'])) {
    if (!headers_sent()) header('Status: 404 Not Found');
    exit;
}

require_once __DIR__ . '/report.php';
require_once __DIR__ . '/mime.php';
require_once __DIR__ . '/smtp.php';

const DEFAULT_REPORT_CONFIG = '/usr/home/gbg9jya/flyingstars/config/report.php';
const DEFAULT_CONTACT_CONFIG = '/usr/home/gbg9jya/flyingstars/config/contact.php';

function report_args(array $argv, string $env): array
{
    $args = array_slice($argv, 1);
    if (trim($env) !== '') $args = [...$args, ...preg_split('/\s+/', trim($env))];
    $out = ['month' => '', 'dry' => '', 'to' => [], 'test' => false, 'since' => '', 'until' => '', 'note' => ''];
    foreach ($args as $a) {
        if (preg_match('/^--month=(\d{4}-\d{2})$/D', $a, $m)) $out['month'] = $m[1];
        elseif ($a === '--dry-run') $out['dry'] = 'monatsbericht.html';
        elseif (preg_match('/^--dry-run=(.+)$/D', $a, $m)) $out['dry'] = $m[1];
        elseif (preg_match('/^--to=(.+)$/D', $a, $m)) $out['to'] = mailbox_list($m[1]);
        elseif ($a === '--test') $out['test'] = true;
        // Einmalige Teilzeiträume, z. B. Dezember vor dem Relaunch: --since=2026-12-01 --until=2026-12-16 --note=Alte_Website
        elseif (preg_match('/^--since=(\d{4}-\d{2}-\d{2})$/D', $a, $m)) $out['since'] = $m[1];
        elseif (preg_match('/^--until=(\d{4}-\d{2}-\d{2})$/D', $a, $m)) $out['until'] = $m[1];
        elseif (preg_match('/^--note=(.+)$/D', $a, $m)) $out['note'] = str_replace('_', ' ', $m[1]);
        else throw new \InvalidArgumentException("Unbekannte Option: $a");
    }
    return $out;
}

function mailbox_list(string $value): array
{
    return array_values(array_filter(array_map('trim', explode(',', $value)), fn ($a) => is_mailbox($a)));
}

function load_php_config(string $path): array
{
    if (!is_file($path)) return [];
    $config = (static fn () => include $path)();
    return is_array($config) ? $config : [];
}

function cfg(array $config, string $key, string $default = ''): string
{
    $v = $config[$key] ?? '';
    $v = is_scalar($v) ? trim((string) $v) : '';
    return $v !== '' ? $v : $default;
}

/** SMTP-Werte aus contact.php (folgt damit jedem Wechsel des Versandkontos). */
function report_smtp(array $contact): array
{
    $port = (int) cfg($contact, 'SMTP_PORT');
    $smtp = ['host' => cfg($contact, 'SMTP_HOST'), 'port' => $port, 'user' => cfg($contact, 'SMTP_USER'), 'pass' => (string) ($contact['SMTP_PASS'] ?? ''), 'from' => cfg($contact, 'CONTACT_FROM')];
    if ($smtp['host'] === '' || $smtp['user'] === '' || $smtp['pass'] === '' || !is_mailbox($smtp['from']) || ($port !== 465 && $port !== 587)) throw new \RuntimeException('SMTP-Konfiguration in contact.php unvollständig');
    if (cfg($contact, 'SMTP_CAFILE') !== '') $smtp['cafile'] = cfg($contact, 'SMTP_CAFILE');
    return $smtp;
}

/** Eine Nachricht je Empfänger (jede*r sieht sich selbst im To). */
function report_send(array $smtp, string $site, array $mail, array $recipients, ?array $images): void
{
    $message = $images === null ? ['subject' => $mail['subject'], 'text' => $mail['text']] : with_report_images($mail, $images);
    foreach ($recipients as $to) {
        send_smtp([...$smtp, 'recipients' => [$to]], build_mime([...$message, 'from' => ['email' => $smtp['from'], 'name' => $site], 'to' => $to, 'headers' => ['Auto-Submitted: auto-generated']]), 30.0);
    }
}

function with_report_images(array $mail, array $images): array
{
    return ['subject' => $mail['subject'], 'text' => $mail['text'], 'html' => $mail['html'], 'inline' => array_map(fn ($cid) => $images[$cid], $mail['images'])];
}

/** Mailbilder aus dem Release (wie mail_images() im Endpoint); fehlt eins, null = nur Text. */
function report_images(string $root, array $ids): ?array
{
    $out = [];
    foreach ($ids as $cid) {
        $asset = data()['mail']['assets'][$cid] ?? null;
        $file = $asset ? rtrim($root, '/') . $asset['path'] : '';
        $bytes = $file !== '' && is_file($file) ? file_get_contents($file) : false;
        if ($bytes === false) return null;
        $out[$cid] = ['cid' => $cid, 'name' => basename($asset['path']), 'type' => $asset['type'], 'bytes' => $bytes];
    }
    return $out;
}

/** Fehlermeldung ohne Geheimnisse (falls doch eins in einer Ausnahme steckt). */
function scrub(string $text, array $secrets): string
{
    foreach ($secrets as $s) if (is_string($s) && strlen($s) >= 6) $text = str_replace($s, '***', $text);
    return $text;
}

function report_log(string $line): void
{
    $h = @fopen('php://stderr', 'w');
    if ($h) { fwrite($h, date('c') . ' monatsbericht: ' . $line . "\n"); fclose($h); }
}

function report_main(array $argv): int
{
    date_default_timezone_set(REPORT_TZ);
    @set_time_limit(300);
    $report = load_php_config(getenv('FS_REPORT_CONFIG') ?: DEFAULT_REPORT_CONFIG);
    $contact = load_php_config(getenv('FS_CONTACT_CONFIG') ?: DEFAULT_CONTACT_CONFIG);
    $token = cfg($report, 'FATHOM_API_TOKEN');
    $secrets = [$token, (string) ($contact['SMTP_PASS'] ?? '')];
    $errorTo = mailbox_list(cfg($report, 'REPORT_ERROR_TO'));
    $site = cfg($contact, 'SITE_NAME', 'FlyingStars');
    $month = '';
    try {
        $opt = report_args($argv, (string) getenv('FS_REPORT_ARGS'));
        $now = new \DateTimeImmutable();
        $month = $opt['month'] !== '' ? $opt['month'] : default_month($now);
        if ($token === '') throw new \RuntimeException('FATHOM_API_TOKEN fehlt in report.php');
        $recipients = $opt['to'] ?: mailbox_list(cfg($report, 'REPORT_TO'));
        if (!$recipients && $opt['dry'] === '') throw new \RuntimeException('Keine Empfänger (REPORT_TO)');
        $since = $opt['since'] !== '' ? $opt['since'] : cfg($report, 'REPORT_SINCE', '2026-12-15');
        $fathom = ['site' => cfg($report, 'FATHOM_SITE_ID', 'ZYLTRKAR'), 'hostname' => cfg($report, 'FATHOM_HOSTNAME', 'https://flyingstars.art')];
        $leadsDir = cfg($report, 'REPORT_LEADS_DIR') === 'off' ? null : (cfg($report, 'REPORT_LEADS_DIR') ?: leads_dir($contact, getenv('FS_CONTACT_CONFIG') ?: DEFAULT_CONTACT_CONFIG));
        $counterSince = cfg($report, 'REPORT_COUNTER_SINCE') ?: ($leadsDir !== null ? leads_since($leadsDir) : '');

        $get = fathom_client($token);
        $p = report_period($month, $since, $now, $opt['until']);
        $pp = report_period(previous_month($month), $since, $now);
        $serverCur = $leadsDir !== null && $counterSince !== '' && $counterSince <= $p['from'];
        $serverPrev = $leadsDir !== null && $counterSince !== '' && $counterSince <= $pp['from'];
        $cur = fathom_month($get, $fathom, $p, true, !$serverCur);
        $prev = fathom_month($get, $fathom, $pp, false, false);
        $model = report_model($p, $pp, $cur, $prev, leads_for($p, $leadsDir, $counterSince, $cur['events']), leads_for($pp, $leadsDir, $counterSince, $prev['events']), $since, $now);
        $model['note'] = $opt['note'];
        $mail = report_mail($model, $opt['test'] ? '[Test] ' : '');

        if ($opt['dry'] !== '') {
            // Vorschau als eigenständige Datei: Bilder als data:-URI statt cid:
            $html = $mail['html'];
            foreach (report_images(dirname(__DIR__, 2), $mail['images']) ?? [] as $cid => $img) $html = str_replace("cid:$cid", 'data:' . $img['type'] . ';base64,' . base64_encode($img['bytes']), $html);
            if (file_put_contents($opt['dry'], $html) === false) throw new \RuntimeException('Datei nicht schreibbar: ' . $opt['dry']);
            echo $mail['subject'], "\n", $opt['dry'], "\n";
            return 0;
        }
        report_send(report_smtp($contact), $site, $mail, $recipients, report_images(dirname(__DIR__, 2), $mail['images']));
        report_log("$month gesendet an " . count($recipients) . ' Empfänger');
        return 0;
    } catch (\Throwable $error) {
        $reason = scrub(($error instanceof SmtpRejection ? 'SMTP lehnt ab (' . $error->smtpCode . ')' : $error->getMessage()), $secrets);
        report_log("FEHLER $month: $reason");
        if ($errorTo) {
            try {
                $text = "Der Monatsbericht der Website für " . ($month !== '' ? month_name($month) : 'den Vormonat') . " wurde nicht verschickt.\n\nGrund: $reason\n\n"
                    . "Erneut ausführen auf dem Host:\n/usr/local/php84/bin/php-cgi -q " . __FILE__ . ($month !== '' ? " --month=$month" : '') . "\n\ndocs/monatsbericht.md\n";
                report_send(report_smtp($contact), $site, ['subject' => 'Monatsbericht FlyingStars fehlgeschlagen', 'text' => $text], $errorTo, null);
            } catch (\Throwable $mailError) {
                report_log('auch die Fehlermail scheiterte: ' . scrub($mailError->getMessage(), $secrets));
            }
        }
        return 1;
    }
}

// Tests laden die Funktionen ohne Lauf (scripts/monthly-report/harness.php).
if (!defined('FS_REPORT_NO_MAIN')) exit(report_main($_SERVER['argv'] ?? $argv ?? []));
