<?php
// Testzugang zum Monatsbericht (scripts/monthly-report.test.mjs): liest einen Auftrag als JSON von stdin.
// op=eval ruft eine Funktion mit JSON-Argumenten auf; op=report baut Modell und Mail aus Fathom-Fixtures statt der API
// (Schlüssel: total|event:<name>|group:<feld>, jeweils mit @<date_from-Tag>), optional mit einer Vorschau-Datei.
declare(strict_types=1);

namespace FlyingStars\Contact;

\define('FS_REPORT_NO_MAIN', true);
require dirname(__DIR__, 2) . '/public/api/_lib/monthly-report.php';

$job = json_decode((string) stream_get_contents(STDIN), true, 64, JSON_THROW_ON_ERROR);
if ($job['op'] === 'eval') {
    // Zeitpunkte als ISO-Text mit „Z“ werden zu DateTimeImmutable (die Funktionen erwarten einen Zeitpunkt)
    $args = array_map(fn ($a) => is_string($a) && preg_match('/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/D', $a) ? new \DateTimeImmutable($a) : $a, $job['args']);
    echo js_json(('FlyingStars\\Contact\\' . $job['fn'])(...$args));
    exit;
}

$fixtures = $job['fathom'] ?? [];
$calls = [];
$get = function (string $path, array $q) use ($fixtures, &$calls): array {
    $key = ($q['entity'] === 'event' ? 'event:' . $q['entity_name'] : (isset($q['field_grouping']) ? 'group:' . $q['field_grouping'] : 'total')) . '@' . substr($q['date_from'], 0, 10);
    $calls[] = ['key' => $key, 'query' => $q];
    return $fixtures[$key] ?? [];
};
$now = new \DateTimeImmutable($job['now']);
$cfg = ['site' => 'ZYLTRKAR', 'hostname' => 'https://flyingstars.art'];
$since = $job['since'] ?? '2026-12-15';
$dir = $job['leadsDir'] ?? null;
$counterSince = $job['counterSince'] ?? ($dir !== null ? leads_since($dir) : '');
$p = report_period($job['month'], $since, $now);
$pp = report_period(previous_month($job['month']), $since, $now);
$serverCur = $dir !== null && $counterSince !== '' && $counterSince <= $p['from'];
$cur = fathom_month($get, $cfg, $p, true, !$serverCur);
$prev = fathom_month($get, $cfg, $pp, false, false);
$model = report_model($p, $pp, $cur, $prev, leads_for($p, $dir, $counterSince, $cur['events']), leads_for($pp, $dir, $counterSince, $prev['events']), $since, $now);
$mail = report_mail($model, $job['prefix'] ?? '');
if (!empty($job['preview'])) {
    $html = $mail['html'];
    foreach (report_images(dirname(__DIR__, 2) . '/public', $mail['images']) ?? [] as $cid => $img) $html = str_replace("cid:$cid", 'data:' . $img['type'] . ';base64,' . base64_encode($img['bytes']), $html);
    file_put_contents($job['preview'], $html);
}
echo js_json(['model' => $model, 'mail' => $mail, 'calls' => $calls]);
