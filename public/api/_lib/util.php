<?php
// Hilfsfunktionen, die JavaScript-Semantik nachbilden, wo der PHP-Endpoint dieselben Ergebnisse liefern muss wie
// functions/api/contact.ts (Längen in UTF-16-Einheiten, trim/\s nach ECMAScript, Wahrheitswerte, encodeURIComponent).
declare(strict_types=1);

namespace FlyingStars\Contact;

/** ECMAScript-Leerraum (WhiteSpace + LineTerminator), für Zeichenklassen in /u-Mustern. */
const JS_WS = '\x{9}\x{A}\x{B}\x{C}\x{D}\x{20}\x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}';

/** String.prototype.trim() */
function js_trim(string $text): string
{
    return preg_replace('/^[' . JS_WS . ']+|[' . JS_WS . ']+$/uD', '', $text) ?? $text;
}

/** String.prototype.length (UTF-16-Codeeinheiten) */
function js_len(string $text): int
{
    return intdiv(strlen(mb_convert_encoding($text, 'UTF-16LE', 'UTF-8')), 2);
}

/** String.prototype.slice(0, n) in UTF-16-Codeeinheiten; ein halbiertes Ersatzpaar wird verworfen. */
function js_slice(string $text, int $units): string
{
    $utf16 = mb_convert_encoding($text, 'UTF-16LE', 'UTF-8');
    if (strlen($utf16) <= 2 * $units) return $text;
    $cut = substr($utf16, 0, 2 * $units);
    $last = unpack('v', substr($cut, -2))[1];
    if ($last >= 0xD800 && $last <= 0xDBFF) $cut = substr($cut, 0, -2);
    return mb_convert_encoding($cut, 'UTF-8', 'UTF-16LE');
}

/** Wahrheitswert wie in JavaScript ('0' ist wahr, '' falsch). */
function truthy(mixed $value): bool
{
    return !($value === null || $value === false || $value === '' || $value === 0 || $value === 0.0);
}

/** [..].filter(Boolean) */
function filled(array $values): array
{
    return array_values(array_filter($values, fn ($v) => truthy($v)));
}

/** Maskierung wie escapeHtml in src/server/contact-mails.mjs: &<>"' als numerische Referenz. */
function e(mixed $text): string
{
    return preg_replace_callback('/[&<>"\']/', fn ($m) => '&#' . ord($m[0]) . ';', (string) $text) ?? '';
}

/** encodeURIComponent */
function encode_uri_component(string $text): string
{
    return strtr(rawurlencode($text), ['%21' => '!', '%2A' => '*', '%27' => "'", '%28' => '(', '%29' => ')']);
}

/** crypto.randomUUID() */
function uuid(): string
{
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
}

/** Gültiges UTF-8; ungültige Bytes werden wie in TextDecoder zu U+FFFD. */
function utf8(string $bytes): string
{
    if (mb_check_encoding($bytes, 'UTF-8')) return $bytes;
    $previous = mb_substitute_character();
    mb_substitute_character(0xFFFD);
    $clean = mb_scrub($bytes, 'UTF-8');
    mb_substitute_character($previous);
    return $clean;
}

/** JSON.stringify für Daten ohne undefined: gleiche Escapes wie JavaScript. */
function js_json(mixed $value): string
{
    return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_LINE_TERMINATORS | JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION);
}
