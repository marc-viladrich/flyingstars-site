<?php
// PHP-Fassung von src/content/logo-attachments.mjs: höchstens zwei Logo-Anhänge (Original, PNG-Vorschau), Prüfung der
// Dateisignatur und Bildmaße, SVG nur als statische Geometrie, SVG und WebP als unkomprimiertes ZIP. Nichts wird gespeichert.
declare(strict_types=1);

namespace FlyingStars\Contact;

const LOGO_TYPES = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp', 'image/svg+xml' => 'svg'];

final class AttachmentError extends \RuntimeException {}

/** Hochgeladene Datei aus dem Formular. */
final class UploadedFile
{
    public function __construct(public readonly string $name, public readonly string $type, public readonly string $bytes) {}
}

function u32(string $b, int $p): int { return unpack('N', substr($b, $p, 4))[1]; }
function u16(string $b, int $p): int { return unpack('n', substr($b, $p, 2))[1]; }
function u16le(string $b, int $p): int { return unpack('v', substr($b, $p, 2))[1]; }
function u32le(string $b, int $p): int { return unpack('V', substr($b, $p, 4))[1]; }

/** @return array{0:string,1:string} Bytes und Endung */
function validate_logo_file(mixed $file, bool $preview, int $limit): array
{
    if (!$file instanceof UploadedFile) throw new AttachmentError('attachment');
    $bytes = $file->bytes;
    $size = strlen($bytes);
    $type = $file->type;
    if (!$size || $size > $limit || !isset(LOGO_TYPES[$type]) || ($preview && $type !== 'image/png')) throw new AttachmentError('attachment');
    $byte = fn (int $i) => $i >= 0 && $i < $size ? ord($bytes[$i]) : null;
    $ascii = fn (int $a, int $b) => substr($bytes, $a, $b - $a);
    $pixels = fn (int $w, int $h) => $w > 0 && $h > 0 && $w * $h <= 16_000_000;
    $valid = false;
    if ($type === 'image/png') {
        $valid = $size >= 33 && $ascii(1, 4) === 'PNG' && $byte(0) === 137 && $ascii(12, 16) === 'IHDR' && $byte(4) === 13 && $byte(5) === 10 && $byte(6) === 26 && $byte(7) === 10;
        if ($valid) {
            $valid = $pixels(u32($bytes, 16), u32($bytes, 20));
            $pos = 8; $data = false; $end = false;
            while ($valid && $pos + 12 <= $size) {
                $length = u32($bytes, $pos); $chunk = $ascii($pos + 4, $pos + 8);
                if ($pos + 12 + $length > $size) { $valid = false; break; }
                if ($chunk === 'IDAT') $data = true;
                $pos += $length + 12;
                if ($chunk === 'IEND') { $end = $length === 0 && $pos === $size; break; }
            }
            $valid = $valid && $data && $end;
        }
    }
    if ($type === 'image/jpeg') {
        $valid = $size > 4 && $byte(0) === 255 && $byte(1) === 216 && $byte(2) === 255 && $byte($size - 2) === 255 && $byte($size - 1) === 217;
        if ($valid) {
            $pos = 2; $frame = false;
            while ($pos + 4 < $size && $byte($pos) === 255) {
                $marker = $byte($pos + 1); if ($marker === 218) break;
                $length = u16($bytes, $pos + 2); if ($length < 2 || $pos + 2 + $length > $size) { $valid = false; break; }
                if (in_array($marker, [192, 193, 194], true)) $frame = $length >= 8 && $pixels(u16($bytes, $pos + 7), u16($bytes, $pos + 5));
                $pos += $length + 2;
            }
            $valid = $valid && $frame;
        }
    }
    if ($type === 'image/webp') {
        $valid = $size >= 30 && $ascii(0, 4) === 'RIFF' && $ascii(8, 12) === 'WEBP' && in_array($ascii(12, 16), ['VP8 ', 'VP8L', 'VP8X'], true);
        if ($valid) {
            $valid = u32le($bytes, 4) + 8 === $size;
            $kind = $ascii(12, 16);
            if ($kind === 'VP8X') $valid = $valid && $pixels(1 + $byte(24) + ($byte(25) << 8) + ($byte(26) << 16), 1 + $byte(27) + ($byte(28) << 8) + ($byte(29) << 16));
            if ($kind === 'VP8 ') $valid = $valid && $byte(23) === 157 && $byte(24) === 1 && $byte(25) === 42 && $pixels(u16le($bytes, 26) & 16383, u16le($bytes, 28) & 16383);
            if ($kind === 'VP8L') $valid = $valid && $byte(20) === 47 && $pixels(1 + (($byte(21) | $byte(22) << 8) & 16383), 1 + (($byte(22) >> 6 | $byte(23) << 2 | $byte(24) << 10) & 16383));
        }
    }
    if ($type === 'image/svg+xml') $valid = valid_svg($bytes);
    if (!$valid) throw new AttachmentError('attachment');
    return [$bytes, LOGO_TYPES[$type]];
}

/** Nur statische Geometrie; SVG wird nie ausgewertet oder als HTML eingebettet. */
function valid_svg(string $bytes): bool
{
    if (!mb_check_encoding($bytes, 'UTF-8')) return false;
    if (str_starts_with($bytes, "\xEF\xBB\xBF")) $bytes = substr($bytes, 3); // TextDecoder entfernt die BOM
    $svg = js_trim($bytes);
    $svg = preg_replace('/^<\?xml[^?]*\?>[' . JS_WS . ']*/u', '', $svg, 1);
    $svg = preg_replace('/<!--[\s\S]*?-->/u', '', $svg);
    $s = '[' . JS_WS . ']';
    $allowed = array_flip(explode(' ', 'svg g path rect circle ellipse line polyline polygon title desc defs linearGradient radialGradient stop clipPath'));
    $attrs = array_flip(explode(' ', 'xmlns viewBox width height x y x1 x2 y1 y2 cx cy r rx ry d points fill stroke stroke-width stroke-linecap stroke-linejoin fill-rule clip-rule opacity fill-opacity stroke-opacity transform id offset stop-color stop-opacity gradientUnits gradientTransform'));
    $count = 0; $stack = [];
    $valid = preg_match("/^<svg[" . JS_WS . ">]/u", $svg) && preg_match('/<\/svg>$/D', $svg) && !str_contains($svg, '&');
    $text = preg_replace_callback("/<\\/?([a-zA-Z][A-Za-z0-9_:-]*)([^<>]*?){$s}*\\/?{$s}*>/u", function ($m) use (&$count, &$stack, &$valid, $allowed, $attrs, $s) {
        [$tag, $name, $raw] = $m;
        $count++;
        if (str_starts_with($tag, '</')) { if (array_pop($stack) !== $name || js_trim($raw) !== '') $valid = false; }
        elseif (!str_ends_with($tag, '/>')) $stack[] = $name;
        if (!isset($allowed[$name])) $valid = false;
        $rest = preg_replace_callback("/{$s}+([A-Za-z0-9_:-]+){$s}*={$s}*(\"[^\"]*\"|'[^']*')/u", function ($a) use (&$valid, $attrs, $s) {
            $value = substr($a[2], 1, -1);
            if (!isset($attrs[$a[1]]) || preg_match('/url' . $s . '*\\(|[<>\\\\]/iu', $value) || ($a[1] === 'xmlns' && $value !== 'http://www.w3.org/2000/svg')) $valid = false;
            return '';
        }, $raw);
        if (js_trim((string) $rest) !== '') $valid = false;
        return '';
    }, $svg);
    if ($text === null || !$count || $stack || preg_match('/[<>]/', $text)) return false;
    return (bool) $valid;
}

/** Einzelne Datei im unkomprimierten ZIP (wie zip() in logo-attachments.mjs). */
function zip_single(string $bytes, string $filename): string
{
    $crc = crc32($bytes);
    $len = strlen($bytes);
    $nl = strlen($filename);
    $local = pack('VvvvvvVVVvv', 0x04034b50, 20, 0, 0, 0, 0, $crc, $len, $len, $nl, 0) . $filename . $bytes;
    $central = pack('VvvvvvvVVVvvvvvVV', 0x02014b50, 20, 20, 0, 0, 0, 0, $crc, $len, $len, $nl, 0, 0, 0, 0, 0, 0) . $filename;
    $offset = strlen($local);
    $end = pack('VvvvvVVv', 0x06054b50, 0, 0, 1, 1, 46 + $nl, $offset, 0);
    return $local . $central . $end;
}

/** @param list<array{0:string,1:mixed}> $form @return list<array{name:string,type:string,bytes:string}> */
function logo_attachments(array $form, int $limit): array
{
    $result = [];
    foreach (['logo-original', 'logo-preview'] as $field) {
        $file = form_get($form, $field);
        if ($file === null) continue;
        [$bytes, $extension] = validate_logo_file($file, $field === 'logo-preview', $limit);
        $name = "$field.$extension";
        $result[] = $extension === 'svg' || $extension === 'webp'
            ? ['name' => "$name.zip", 'type' => 'application/zip', 'bytes' => zip_single($bytes, $name)]
            : ['name' => $name, 'type' => $file->type, 'bytes' => $bytes];
    }
    return $result;
}
