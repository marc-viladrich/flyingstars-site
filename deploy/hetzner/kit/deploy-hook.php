<?php
// FlyingStars Deploy-Hook: startet deploy-kit/tick.sh nach einem signierten Signal aus GitHub Actions.
// Liegt fest unter _previews/_hook/deploy.php (eigener Ordner, unabhängig von jedem Release), verwaltet von
// deploy/hetzner/setup-host.sh. Erreichbar als http(s)://preview.flyingstars.art/_hook/deploy.php.
//
// Sicherheit: Der Hook nimmt keinerlei Eingaben entgegen. Der Body dient nur der Signaturprüfung (HMAC-SHA256 wie
// GitHubs X-Hub-Signature-256, Geheimnis in ~/flyingstars/config/deploy-hook-secret) und trägt einen Zeitstempel
// gegen Wiederholung alter Anfragen (±300 s). Was gebaut wird, entscheidet tick.sh allein aus dem Stand auf GitHub.
// Ein geleaktes Geheimnis erlaubt also nur, einen Abgleich mit GitHub anzustoßen; höchstens ein Start je 10 s,
// weitere Signale in dieser Zeit hinterlassen nur die Markierung, die der laufende Abgleich abarbeitet.
declare(strict_types=1);

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');

function respond(int $status, string $text): never {
    http_response_code($status);
    echo $text, "\n";
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, 'Nur POST.');
}

$home = getenv('FLYINGSTARS_HOME') ?: ((getenv('HOME') ?: (posix_getpwuid(posix_geteuid())['dir'] ?? '')) . '/flyingstars');
$secret = trim((string) @file_get_contents($home . '/config/deploy-hook-secret'));
if (strlen($secret) < 32) {
    respond(503, 'Hook nicht eingerichtet.');
}

$body = (string) file_get_contents('php://input', false, null, 0, 1024);
$signature = (string) ($_SERVER['HTTP_X_HUB_SIGNATURE_256'] ?? '');
if (!hash_equals('sha256=' . hash_hmac('sha256', $body, $secret), $signature)) {
    respond(401, 'Signatur ungültig.');
}
$data = json_decode($body, true);
$timestamp = is_array($data) && is_int($data['ts'] ?? null) ? $data['ts'] : 0;
if (abs(time() - $timestamp) > 300) {
    respond(401, 'Signal veraltet.');
}

$run = $home . '/run';
if (!is_dir($run) && !@mkdir($run, 0775, true) && !is_dir($run)) {
    respond(500, 'Laufordner fehlt.');
}
// Markierung wie tick.sh selbst: Ein laufender Abgleich macht danach noch einen Durchgang.
@touch($run . '/pending');

// Höchstens ein Start je 10 s (unter Sperre, damit gleichzeitige Signale nicht beide starten).
$lock = fopen($run . '/hook.lock', 'c+');
if ($lock === false || !flock($lock, LOCK_EX)) {
    respond(500, 'Sperre nicht verfügbar.');
}
$last = (int) trim((string) stream_get_contents($lock));
if (time() - $last < 10) {
    respond(202, 'Abgleich läuft bereits oder wurde eben gestartet.');
}
ftruncate($lock, 0);
rewind($lock);
fwrite($lock, (string) time());
fflush($lock);
flock($lock, LOCK_UN);

$tick = getenv('FLYINGSTARS_TICK') ?: $home . '/deploy-kit/tick.sh';
// Eigene Sitzung, damit der Abgleich das Ende dieser Anfrage überlebt (setsid fehlt nur außerhalb von Linux).
$detach = is_executable('/usr/bin/setsid') ? 'setsid ' : '';
exec($detach . 'nohup /bin/sh ' . escapeshellarg($tick) . ' >/dev/null 2>&1 < /dev/null &');
respond(202, 'Abgleich gestartet.');
