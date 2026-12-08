<?php
// Anfrage und Formulardaten wie in der Pages Function: FormData als geordnete Liste [Name, Wert], Wert = Text oder Datei.
// Mehrfache Felder und die Prüfung „jedes Feld genau einmal“ brauchen den Rohinhalt. application/x-www-form-urlencoded
// (Formular ohne JavaScript) liest der Endpoint immer roh aus php://input. multipart/form-data (Formularskript) hat PHP-FPM
// schon nach $_POST/$_FILES ausgewertet; enable_post_data_reading=0 lässt sich auf Hetzner nicht per .htaccess setzen
// (htscanner greift erst nach dem Einlesen, geprüft 08.12.2026). Dort fallen gleichnamige Felder zusammen; deshalb schickt
// das Formularskript Extras kommagetrennt in einem Feld (src/scripts/form-contract.ts).
declare(strict_types=1);

namespace FlyingStars\Contact;

final class Request
{
    /** @param array<string,string> $headers Namen klein geschrieben */
    public function __construct(
        public readonly string $method,
        public readonly string $url,
        public readonly array $headers,
        /** Rohinhalt; null = schon von PHP ausgewertet (Rückfall), dann $fallback */
        public readonly ?string $body,
        public readonly ?array $fallback = null,
        /** Inhalt war größer als die Obergrenze (nur bis zur Grenze gelesen) */
        public readonly bool $truncated = false,
    ) {}

    public function header(string $name): ?string
    {
        return $this->headers[strtolower($name)] ?? null;
    }

    public function origin(): string
    {
        return origin_of($this->url) ?? '';
    }
}

/** Origin einer absoluten URL (Schema, Host, Port ohne Standardport) oder null. */
function origin_of(string $url): ?string
{
    $p = parse_url($url);
    if (!$p || empty($p['scheme']) || empty($p['host'])) return null;
    $scheme = strtolower($p['scheme']);
    if (!in_array($scheme, ['http', 'https'], true)) return null;
    $port = $p['port'] ?? null;
    $default = $scheme === 'https' ? 443 : 80;
    return $scheme . '://' . strtolower($p['host']) . ($port && $port !== $default ? ":$port" : '');
}

function url_path(string $url): string
{
    $path = parse_url($url, PHP_URL_PATH);
    return is_string($path) && $path !== '' ? $path : '/';
}

/** Erster Wert eines Felds (FormData.get) oder null. */
function form_get(array $form, string $key): mixed
{
    foreach ($form as [$k, $v]) if ($k === $key) return $v;
    return null;
}

/** Alle Werte eines Felds (FormData.getAll). */
function form_all(array $form, string $key): array
{
    $out = [];
    foreach ($form as [$k, $v]) if ($k === $key) $out[] = $v;
    return $out;
}

/** application/x-www-form-urlencoded nach WHATWG URL Standard. */
function parse_urlencoded(string $body): array
{
    $form = [];
    foreach (explode('&', $body) as $pair) {
        if ($pair === '') continue;
        [$name, $value] = array_pad(explode('=', $pair, 2), 2, '');
        $form[] = [utf8(rawurldecode(str_replace('+', ' ', $name))), utf8(rawurldecode(str_replace('+', ' ', $value)))];
    }
    return $form;
}

/** multipart/form-data (RFC 7578) aus dem Rohinhalt. Ausnahme bei unlesbarem Inhalt. */
function parse_multipart(string $body, string $contentType): array
{
    if (!preg_match('/;\s*boundary=(?:"([^"]+)"|([^;\s]+))/i', $contentType, $m)) throw new \UnexpectedValueException('boundary');
    $boundary = $m[1] !== '' ? $m[1] : $m[2];
    $delimiter = "--$boundary";
    $start = strpos($body, $delimiter);
    if ($start === false) throw new \UnexpectedValueException('delimiter');
    $form = [];
    $pos = $start + strlen($delimiter);
    while (true) {
        if (substr($body, $pos, 2) === '--') return $form;
        if (substr($body, $pos, 2) !== "\r\n") throw new \UnexpectedValueException('part');
        $pos += 2;
        $headEnd = strpos($body, "\r\n\r\n", $pos);
        if ($headEnd === false) throw new \UnexpectedValueException('headers');
        $headers = [];
        foreach (explode("\r\n", substr($body, $pos, $headEnd - $pos)) as $line) {
            if (!str_contains($line, ':')) throw new \UnexpectedValueException('header');
            [$k, $v] = explode(':', $line, 2);
            $headers[strtolower(trim($k))] = trim($v);
        }
        $next = strpos($body, "\r\n$delimiter", $headEnd + 4);
        if ($next === false) throw new \UnexpectedValueException('end');
        $content = substr($body, $headEnd + 4, $next - $headEnd - 4);
        $pos = $next + 2 + strlen($delimiter);
        $disposition = $headers['content-disposition'] ?? '';
        if (!preg_match('/^form-data(?:;|$)/i', $disposition) || !preg_match('/;\s*name="((?:[^"\\\\]|\\\\.)*)"/i', $disposition, $n)) throw new \UnexpectedValueException('disposition');
        $name = utf8(multipart_unescape($n[1]));
        if (preg_match('/;\s*filename="((?:[^"\\\\]|\\\\.)*)"/i', $disposition, $f)) {
            $form[] = [$name, new UploadedFile(utf8(multipart_unescape($f[1])), $headers['content-type'] ?? 'application/octet-stream', $content)];
        } else {
            $form[] = [$name, utf8($content)];
        }
    }
}

/** Browser maskieren " und Zeilenumbrüche in Namen als %22/%0D/%0A. */
function multipart_unescape(string $value): string
{
    return str_replace(['%22', '%0D', '%0A', '\\"', '\\\\'], ['"', "\r", "\n", '"', '\\'], $value);
}

/** Formulardaten aus $_POST/$_FILES, falls PHP den Inhalt schon ausgewertet hat (enable_post_data_reading=1).
 * Mehrfache gleichnamige Felder sind dann schon zusammengefallen. */
function form_from_globals(array $post, array $files): array
{
    $form = [];
    foreach ($post as $k => $v) {
        foreach (is_array($v) ? $v : [$v] as $item) if (is_string($item)) $form[] = [utf8((string) $k), utf8($item)];
    }
    foreach ($files as $k => $f) {
        if (!is_array($f) || is_array($f['name'] ?? null) || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) continue;
        $form[] = [utf8((string) $k), new UploadedFile(utf8((string) $f['name']), (string) ($f['type'] ?? ''), (string) file_get_contents($f['tmp_name']))];
    }
    return $form;
}

/** Anfrage aus der PHP-Laufzeit (FPM hinter Hetzners Proxy). */
function request_from_globals(int $limit): Request
{
    $headers = [];
    foreach ($_SERVER as $k => $v) {
        if (str_starts_with($k, 'HTTP_')) $headers[strtolower(str_replace('_', '-', substr($k, 5)))] = (string) $v;
    }
    if (isset($_SERVER['CONTENT_TYPE'])) $headers['content-type'] = (string) $_SERVER['CONTENT_TYPE'];
    if (isset($_SERVER['CONTENT_LENGTH'])) $headers['content-length'] = (string) $_SERVER['CONTENT_LENGTH'];
    $https = (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off')
        || strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https'
        || strtolower((string) ($_SERVER['REQUEST_SCHEME'] ?? '')) === 'https';
    $host = (string) ($_SERVER['HTTP_HOST'] ?? $_SERVER['SERVER_NAME'] ?? 'localhost');
    if (!preg_match('/^[A-Za-z0-9.-]+(?::\d{1,5})?$/D', $host)) $host = 'localhost';
    $uri = (string) ($_SERVER['REQUEST_URI'] ?? '/api/contact');
    $url = ($https ? 'https' : 'http') . "://$host" . ($uri[0] === '/' ? $uri : '/');
    $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    if ($method !== 'POST') return new Request($method, $url, $headers, '');
    $input = fopen('php://input', 'rb');
    $body = $input ? (string) stream_get_contents($input, $limit + 1) : '';
    if ($input) fclose($input);
    $truncated = strlen($body) > $limit;
    if ($body === '' && ($_POST || $_FILES)) return new Request($method, $url, $headers, null, form_from_globals($_POST, $_FILES));
    return new Request($method, $url, $headers, $truncated ? substr($body, 0, $limit) : $body, null, $truncated);
}
