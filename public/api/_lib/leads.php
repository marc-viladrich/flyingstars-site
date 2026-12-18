<?php
// Anfragen-Zähler des Kontaktformulars auf Hetzner (nur PHP, wie das Rate-Limit). Nach jeder versendeten Anfrage eine
// Zeile ohne personenbezogene Daten: Zeitpunkt, Anlass, Sprache, Showgröße als Klasse. Grund: Fathoms `lead_sent` fehlt
// bei Besucher*innen mit Werbeblocker, der Server sieht jede Anfrage. Der Monatsbericht (monthly-report.php) liest die
// Dateien. Ablage außerhalb des Webroots, eine CSV je Monat (Europe/Berlin), flock je Datei, Ordner 700, Dateien 600.
// Fehler beim Schreiben stören den Versand nie. docs/monatsbericht.md
declare(strict_types=1);

namespace FlyingStars\Contact;

const LEADS_HEADER = "zeit,anlass,sprache,drohnen,richtwert\n";
/** Größenklassen der Drohnenzahl, wie in der Event-Planung (bis 199 / 200–399 / 400–699 / ab 700). */
const LEAD_BUCKETS = [[700, '700+'], [400, '400-699'], [200, '200-399'], [0, '<200']];

/** Klasse einer Drohnenzahl; '' (keine Zahl) für „offen“. */
function drone_bucket(string $drones, bool $open = false): string
{
    if ($open || !preg_match('/^\d+$/D', $drones)) return 'offen';
    foreach (LEAD_BUCKETS as [$min, $name]) if ((int) $drones >= $min) return $name;
    return '<200';
}

/**
 * Eine Zeile für eine versendete Anfrage. $lead: at (ms), occasion (Anlass-ID oder ''), locale, bucket, suggested (bool).
 * Gibt true zurück, wenn die Zeile geschrieben ist. Wirft nie.
 */
function lead_record(string $dir, array $lead): bool
{
    try {
        if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) return false;
        $at = (new \DateTimeImmutable('@' . intdiv((int) $lead['at'], 1000)))->setTimezone(new \DateTimeZone('Europe/Berlin'));
        $since = $dir . '/.since';
        if (!is_file($since) && @file_put_contents($since, $at->format('Y-m-d') . "\n", LOCK_EX) !== false) @chmod($since, 0600);
        $file = $dir . '/' . $at->format('Y-m') . '.csv';
        $fresh = !is_file($file);
        $handle = @fopen($file, 'a');
        if ($handle === false) return false;
        try {
            if (!flock($handle, LOCK_EX)) return false;
            if ($fresh) @chmod($file, 0600);
            fseek($handle, 0, SEEK_END);
            // Kopfzeile nur in eine leere Datei (nach dem Lock geprüft, gleichzeitige erste Anfragen schreiben sie einmal).
            $line = (ftell($handle) === 0 ? LEADS_HEADER : '') . implode(',', [
                $at->format('Y-m-d\TH:i:sP'),
                lead_cell((string) ($lead['occasion'] ?? '')),
                lead_cell((string) ($lead['locale'] ?? '')),
                lead_cell((string) ($lead['bucket'] ?? '')),
                !empty($lead['suggested']) ? '1' : '0',
            ]) . "\n";
            $ok = fwrite($handle, $line) === strlen($line);
            fflush($handle);
            return $ok;
        } finally {
            flock($handle, LOCK_UN);
            fclose($handle);
        }
    } catch (\Throwable) {
        return false;
    }
}

/** Nur feste IDs landen in der Datei (Anlass, Sprache, Klasse); alles andere wird leer. */
function lead_cell(string $value): string
{
    return preg_match('/^[a-z0-9<+\-]{0,24}$/D', $value) ? $value : '';
}

/** Ablage aus CONTACT_LEADS_DIR (Standard: <config>/../../leads), 'off' schaltet den Zähler ab. */
function leads_dir(array $config, string $configPath): ?string
{
    $dir = trim((string) ($config['CONTACT_LEADS_DIR'] ?? ''));
    if ($dir === 'off') return null;
    return $dir !== '' ? $dir : dirname($configPath, 2) . '/leads';
}

/** Zähler für main(); auf Previews nie (dort ohnehin Testmodus). */
function lead_recorder(array $config, string $configPath, bool $preview): ?\Closure
{
    $dir = $preview ? null : leads_dir($config, $configPath);
    return $dir === null ? null : fn (array $lead) => lead_record($dir, $lead);
}

/**
 * Zeilen eines Monats ('2026-12') als Listen [zeit, anlass, sprache, drohnen, richtwert], optional ab $fromDay
 * ('2026-12-15'). Fehlt die Datei, eine leere Liste.
 */
function leads_read(string $dir, string $month, string $fromDay = ''): array
{
    $file = $dir . '/' . $month . '.csv';
    if (!is_file($file)) return [];
    $rows = [];
    foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
        $cells = explode(',', $line);
        if (count($cells) < 5 || !preg_match('/^\d{4}-\d{2}-\d{2}T/', $cells[0])) continue;
        if ($fromDay !== '' && substr($cells[0], 0, 10) < $fromDay) continue;
        $rows[] = array_slice($cells, 0, 5);
    }
    return $rows;
}

/** Erster Tag der Serverzählung (.since), oder ''. */
function leads_since(string $dir): string
{
    $value = @file_get_contents($dir . '/.since');
    return is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/D', trim($value)) ? trim($value) : '';
}
