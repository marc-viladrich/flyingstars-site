<?php
// Rate-Limit des Kontaktformulars auf Hetzner (nur PHP; auf Cloudflare war es als WAF-Regel geplant).
// Je Besucher höchstens 5 versendete Anfragen in 10 Minuten und 20 an einem Tag, Anfragen und Herkunftsantworten
// zusammen. Gezählt wird erst unmittelbar vor dem Versand, also nach allen Prüfungen und nach Turnstile.
// Ablage: eine Datei je Besucher außerhalb des Webroots, Name = HMAC der IP mit einem zufälligen Schlüssel der Ablage
// (keine IP im Klartext), Inhalt = Zeitpunkte der letzten 24 Stunden; flock je Datei. Ist die Ablage nicht
// beschreibbar, bleibt das Formular offen (lieber eine Mail zu viel als eine verlorene Anfrage).
declare(strict_types=1);

namespace FlyingStars\Contact;

/** [Fenster in Sekunden, höchstens erlaubte Versände] */
const RATE_WINDOWS = [[600, 5], [86400, 20]];

/**
 * Besucher-IP. Auf Hetzner setzt mod_remoteip REMOTE_ADDR schon auf die echte Besucher-IP (geprüft am 08.12.2026:
 * X-Forwarded-For kommt gar nicht an, X-Real-IP reicht der Proxy ungeprüft vom Browser durch). Weitergeleitete
 * Kopfzeilen zählen deshalb nur, wenn REMOTE_ADDR in $trusted steht (CONTACT_TRUSTED_PROXIES), und dann nur der
 * letzte Eintrag von X-Forwarded-For.
 */
function client_ip(array $server, array $trusted = []): string
{
    $remote = trim((string) ($server['REMOTE_ADDR'] ?? ''));
    if ($remote !== '' && in_array($remote, $trusted, true)) {
        $hops = array_values(array_filter(array_map('trim', explode(',', (string) ($server['HTTP_X_FORWARDED_FOR'] ?? ''))), fn ($v) => $v !== ''));
        $last = end($hops);
        if (is_string($last) && filter_var($last, FILTER_VALIDATE_IP)) return $last;
    }
    return $remote;
}

/** Schlüssel eines Besuchers: IPv4 einzeln, IPv6 je /64 (sonst wechselt ein Anschluss beliebig die Adresse). */
function client_key(string $ip): string
{
    $bin = @inet_pton($ip);
    if ($bin === false) return 'unknown';
    return strlen($bin) === 16 ? bin2hex(substr($bin, 0, 8)) . '::/64' : $ip;
}

/**
 * Zählt einen Versand für $ip, wenn das Limit es erlaubt. true = senden, false = zu viele (429).
 * $now in Sekunden; $windows wie RATE_WINDOWS.
 */
function rate_admit(string $dir, string $ip, float $now, array $windows = RATE_WINDOWS): bool
{
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) return true;
    $secret = rate_secret($dir);
    if ($secret === null) return true;
    $file = $dir . '/' . hash_hmac('sha256', client_key($ip), $secret) . '.json';
    $handle = @fopen($file, 'c+');
    if ($handle === false) return true;
    try {
        if (!flock($handle, LOCK_EX)) return true;
        $longest = max(array_map(fn ($w) => $w[0], $windows));
        $times = json_decode((string) stream_get_contents($handle), true);
        $times = array_values(array_filter(is_array($times) ? $times : [], fn ($t) => is_numeric($t) && $t > $now - $longest && $t <= $now + 60));
        foreach ($windows as [$seconds, $max]) {
            if (count(array_filter($times, fn ($t) => $t > $now - $seconds)) >= $max) return false;
        }
        $times[] = $now;
        ftruncate($handle, 0);
        rewind($handle);
        fwrite($handle, json_encode($times));
        fflush($handle);
        return true;
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
        if (random_int(1, 50) === 1) rate_prune($dir, (float) time(), max(array_map(fn ($w) => $w[0], $windows)));
    }
}

/** Zufälliger HMAC-Schlüssel der Ablage (einmal angelegt, Modus 600). */
function rate_secret(string $dir): ?string
{
    $path = $dir . '/.key';
    $key = @file_get_contents($path);
    if (is_string($key) && strlen($key) === 64) return $key;
    $key = bin2hex(random_bytes(32));
    $tmp = $path . '.' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $key) !== 64) return null;
    @chmod($tmp, 0600);
    // Gleichzeitige erste Aufrufe: link() gewinnt nur einmal, alle lesen danach denselben Schlüssel.
    @\link($tmp, $path); // global: endpoint.php hat eine eigene link()
    @unlink($tmp);
    $stored = @file_get_contents($path);
    return is_string($stored) && strlen($stored) === 64 ? $stored : null;
}

/** Dateien von Besuchern, die seit dem längsten Fenster nichts geschickt haben (Dateizeit gegen die echte Uhr). */
function rate_prune(string $dir, float $now, int $longest): void
{
    foreach (glob($dir . '/*.json') ?: [] as $file) {
        $mtime = @filemtime($file);
        if ($mtime !== false && $mtime < $now - $longest) @unlink($file);
    }
}

/** Limit für main(): Ablage aus CONTACT_RATE_DIR (Standard: <config>/../../contact-rate), 'off' schaltet es ab. */
function rate_limiter(array $config, string $configPath, array $server): ?\Closure
{
    $dir = trim((string) ($config['CONTACT_RATE_DIR'] ?? ''));
    if ($dir === 'off') return null;
    if ($dir === '') $dir = dirname($configPath, 2) . '/contact-rate';
    $trusted = array_values(array_filter(array_map('trim', explode(',', (string) ($config['CONTACT_TRUSTED_PROXIES'] ?? ''))), fn ($v) => $v !== ''));
    $ip = client_ip($server, $trusted);
    return fn () => rate_admit($dir, $ip, microtime(true));
}
