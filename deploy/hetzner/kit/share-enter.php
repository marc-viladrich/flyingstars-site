<?php
// FlyingStars Share-Einstieg: prüft Token für geteilte statische Momentaufnahmen unter _previews/_shares/<sha256>/,
// setzt das HttpOnly-Cookie fss=<sha256> für die verbleibende Gültigkeit und leitet auf den Zielpfad weiter.
// Installiert von deploy/hetzner/kit/remote-setup.sh unter _previews/_share/enter.php; von außen nur über den
// internen Rewrite von /__share/<token>/<pfad> (oder abgelaufenes fss-Cookie) in previews.htaccess erreichbar.
declare(strict_types=1);

header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');

function fs_share_base_path(): string {
    $env = getenv('FLYINGSTARS_SHARE_BASE');
    if (!is_string($env) || trim($env) === '') {
        return '/';
    }
    $base = trim($env);
    if ($base[0] !== '/') {
        $base = '/' . $base;
    }
    if (!str_ends_with($base, '/')) {
        $base .= '/';
    }
    if (str_contains($base, '..') || preg_match('#^/(?:[A-Za-z0-9._-]+/)*$#', $base) !== 1) {
        return '/';
    }
    return $base;
}

function fs_shares_root(): string {
    $env = getenv('FLYINGSTARS_SHARES_ROOT');
    if (is_string($env) && trim($env) !== '') {
        return rtrim(trim($env), '/');
    }
    return dirname(__DIR__) . '/_shares';
}

function fs_is_https_request(): bool {
    $https = strtolower((string) ($_SERVER['HTTPS'] ?? ''));
    if ($https !== '' && $https !== 'off' && $https !== '0') {
        return true;
    }
    $forwarded = strtolower(trim((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')));
    if ($forwarded !== '') {
        $first = trim(explode(',', $forwarded)[0]);
        if ($first === 'https') {
            return true;
        }
    }
    return ((string) ($_SERVER['SERVER_PORT'] ?? '')) === '443';
}

function fs_cookie_host_domain(): ?string {
    $host = strtolower(trim((string) ($_SERVER['HTTP_HOST'] ?? '')));
    if ($host === '') {
        return null;
    }
    $host = preg_replace('/:\d+$/', '', $host) ?? '';
    // Nur echte Domainnamen (wie preview.flyingstars.art), keine IPs oder localhost.
    if (preg_match('/^(?=[a-z0-9.-]*[a-z])[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/', $host) !== 1) {
        return null;
    }
    return $host;
}

function fs_send_cookie(string $name, string $value, int $maxAge, string $path, bool $secure, ?string $domain = null): void {
    $parts = [$name . '=' . $value];
    if ($domain !== null) {
        $parts[] = 'Domain=' . $domain;
    }
    $parts[] = 'Path=' . $path;
    $parts[] = 'Max-Age=' . $maxAge;
    $parts[] = 'HttpOnly';
    $parts[] = 'SameSite=Lax';
    if ($secure) {
        $parts[] = 'Secure';
    }
    header('Set-Cookie: ' . implode('; ', $parts), false);
}

function fs_clear_fss_cookie(string $base, bool $secure): void {
    fs_send_cookie('fss', '', 0, $base, $secure);
}

function fs_clear_fsb_cookie(string $base, bool $secure): void {
    fs_send_cookie('fsb', 'none', 0, $base, $secure);
    $domain = fs_cookie_host_domain();
    if ($domain !== null) {
        // previews.htaccess setzt fsb via CO= mit Domain=%{HTTP_HOST}; beides abräumen.
        fs_send_cookie('fsb', 'none', 0, $base, $secure, $domain);
    }
}

/**
 * Liest t, p und übrige sichere Query-Parameter. Bei vorhandenem QUERY_STRING gewinnen die ersten t/p-Werte
 * (vom internen Rewrite vor QSA), sodass angehängte ?t=…&p=… den Pfad-Token nicht überschreiben.
 *
 * @return array{t: string, p: string, extraQuery: string}
 */
function fs_read_query_params(): array {
    $rawQuery = $_SERVER['QUERY_STRING'] ?? null;
    if (is_string($rawQuery) && $rawQuery !== '') {
        $token = null;
        $path = null;
        $extraPairs = [];
        foreach (explode('&', $rawQuery) as $pair) {
            if ($pair === '') {
                continue;
            }
            $eqPos = strpos($pair, '=');
            if ($eqPos === false) {
                $key = urldecode($pair);
                $val = null;
            } else {
                $key = urldecode(substr($pair, 0, $eqPos));
                $val = urldecode(substr($pair, $eqPos + 1));
            }
            if ($key === 't') {
                if ($token === null && $val !== null) {
                    $token = $val;
                }
                continue;
            }
            if ($key === 'p') {
                if ($path === null && $val !== null) {
                    $path = $val;
                }
                continue;
            }
            if ($key === '' || preg_match('/[\x00-\x1f\x7f]/', $key) === 1) {
                continue;
            }
            if ($val !== null && preg_match('/[\x00-\x1f\x7f]/', $val) === 1) {
                continue;
            }
            $extraPairs[] = $val === null
                ? rawurlencode($key)
                : rawurlencode($key) . '=' . rawurlencode($val);
        }
        return [
            't' => $token ?? '',
            'p' => $path ?? '',
            'extraQuery' => implode('&', $extraPairs),
        ];
    }

    $token = is_string($_GET['t'] ?? null) ? $_GET['t'] : '';
    $path = is_string($_GET['p'] ?? null) ? $_GET['p'] : '';
    $extra = [];
    foreach ($_GET as $key => $val) {
        if (!is_string($key) || $key === 't' || $key === 'p' || $key === '') {
            continue;
        }
        if (!is_string($val)) {
            continue;
        }
        if (preg_match('/[\x00-\x1f\x7f]/', $key) === 1 || preg_match('/[\x00-\x1f\x7f]/', $val) === 1) {
            continue;
        }
        $extra[$key] = $val;
    }
    return [
        't' => $token,
        'p' => $path,
        'extraQuery' => $extra === [] ? '' : http_build_query($extra, '', '&', PHP_QUERY_RFC3986),
    ];
}

function fs_sanitize_relative_path(string $path): string {
    if ($path === '') {
        return '';
    }
    if ($path[0] === '/' || $path[0] === '\\') {
        return '';
    }
    if (str_contains($path, '\\') || str_contains($path, '..') || str_contains($path, '//')) {
        return '';
    }
    if (preg_match('/[\x00-\x1f\x7f]/', $path) === 1) {
        return '';
    }
    // Kein URI-Schema vor dem ersten Slash (z. B. https:, javascript:).
    if (preg_match('#^[^/]*:#', $path) === 1) {
        return '';
    }
    return implode('/', array_map('rawurlencode', explode('/', $path)));
}

/** @return array<string, mixed>|null */
function fs_read_share_meta(string $sharesRoot, string $hash): ?array {
    $metaDir = realpath($sharesRoot . '/.meta');
    $metaFile = realpath($sharesRoot . '/.meta/' . $hash . '.json');
    if ($metaDir === false || $metaFile === false || !is_file($metaFile)) {
        return null;
    }
    if (!str_starts_with($metaFile, $metaDir . DIRECTORY_SEPARATOR)) {
        return null;
    }
    $raw = @file_get_contents($metaFile);
    if (!is_string($raw)) {
        return null;
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : null;
}

function fs_has_share_snapshot(string $sharesRoot, string $hash): bool {
    $realRoot = realpath($sharesRoot);
    $realIndex = realpath($sharesRoot . '/' . $hash . '/index.html');
    if ($realRoot === false || $realIndex === false || !is_file($realIndex)) {
        return false;
    }
    return str_starts_with($realIndex, $realRoot . DIRECTORY_SEPARATOR);
}

/** @param array<string, mixed> $meta */
function fs_parse_expires_at(array $meta): ?int {
    $raw = $meta['expiresAt'] ?? null;
    if (!is_string($raw) || trim($raw) === '') {
        return null;
    }
    $ts = strtotime($raw);
    return $ts === false ? null : $ts;
}

function fs_render_invalid(int $status, string $base, bool $secure): never {
    fs_clear_fss_cookie($base, $secure);
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') {
        echo <<<'HTML'
<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<link rel="icon" href="data:,">
<title>Vorschau-Link ungültig · FlyingStars</title>
<style>
:root{color-scheme:light dark;--bg:#f8f9fb;--fg:#111827;--muted:#4b5563;--card:#ffffff;--border:#e5e7eb}
@media (prefers-color-scheme:dark){:root{--bg:#0b0f17;--fg:#f3f4f6;--muted:#9ca3af;--card:#111827;--border:#1f2937}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1.5rem;font:16px/1.6 system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--fg)}
main{max-width:34rem;width:100%;padding:2rem;border-radius:1rem;background:var(--card);border:1px solid var(--border)}
h1{margin:0 0 .75rem;font-size:1.35rem;line-height:1.3}
p{margin:0;color:var(--muted)}
</style>
</head>
<body>
<main>
<h1>Dieser Vorschau-Link ist nicht mehr gültig</h1>
<p>Die Momentaufnahme ist abgelaufen oder wurde deaktiviert. Bitte einen neuen Vorschau-Link anfordern.</p>
</main>
</body>
</html>

HTML;
    }
    exit;
}

$base = fs_share_base_path();
$secure = fs_is_https_request();
$sharesRoot = fs_shares_root();
['t' => $token, 'p' => $rawPath, 'extraQuery' => $extraQuery] = fs_read_query_params();

if ($token === '') {
    $cookieFss = is_string($_COOKIE['fss'] ?? null) ? $_COOKIE['fss'] : '';
    if (preg_match('/^[a-f0-9]{64}$/', $cookieFss) === 1) {
        $meta = fs_read_share_meta($sharesRoot, $cookieFss);
        if ($meta !== null) {
            $expiresAt = fs_parse_expires_at($meta);
            if ($expiresAt !== null && $expiresAt <= time()) {
                fs_render_invalid(410, $base, $secure);
            }
        }
    }
    fs_render_invalid(404, $base, $secure);
}

if (preg_match('/^[A-Za-z0-9_-]{20,128}$/', $token) !== 1) {
    fs_render_invalid(404, $base, $secure);
}

$hash = hash('sha256', $token);
$meta = fs_read_share_meta($sharesRoot, $hash);
if ($meta === null) {
    fs_render_invalid(404, $base, $secure);
}

if (($meta['revoked'] ?? false) === true || !empty($meta['revokedAt'])) {
    fs_render_invalid(404, $base, $secure);
}

$expiresAt = fs_parse_expires_at($meta);
$now = time();
if ($expiresAt === null) {
    fs_render_invalid(404, $base, $secure);
}
if ($expiresAt <= $now) {
    fs_render_invalid(410, $base, $secure);
}

if (!fs_has_share_snapshot($sharesRoot, $hash)) {
    fs_render_invalid(404, $base, $secure);
}

$safePath = fs_sanitize_relative_path($rawPath);
$maxAge = max(1, $expiresAt - $now);
fs_send_cookie('fss', $hash, $maxAge, $base, $secure);
fs_clear_fsb_cookie($base, $secure);

$location = $base . $safePath . ($extraQuery !== '' ? '?' . $extraQuery : '');
http_response_code(302);
header('Location: ' . $location);
exit;
