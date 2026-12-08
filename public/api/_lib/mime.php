<?php
// PHP-Fassung von src/server/mime.mjs: Kopfzeilen mit Q-Kodierung (RFC 2047), quoted-printable für Text und HTML,
// multipart/alternative → related (Inline-Bilder) → mixed (Anhänge), Gesprächskennung für den Gmail-Verlauf.
declare(strict_types=1);

namespace FlyingStars\Contact;

const CRLF = "\r\n";

function encoded_words(string $text): string
{
    if (preg_match('/^[\x20-\x7e]*$/D', $text) && !str_contains($text, '=?')) return $text;
    $words = [];
    $word = '';
    foreach (mb_str_split($text, 1, 'UTF-8') as $char) {
        $token = preg_match('/^[A-Za-z0-9!*+\-\/]$/D', $char) ? $char : ($char === ' ' ? '_' : implode('', array_map(fn ($b) => sprintf('=%02X', ord($b)), str_split($char))));
        if (strlen($word) + strlen($token) > 63) { $words[] = $word; $word = ''; }
        $word .= $token;
    }
    $words[] = $word;
    return implode(CRLF . ' ', array_map(fn ($w) => "=?UTF-8?Q?$w?=", $words));
}

function quoted_name(string $name): string
{
    return preg_match('/^[\x20-\x7e]*$/D', $name) ? '"' . preg_replace('/["\\\\]/', '\\\\$0', $name) . '"' : encoded_words($name);
}

function quoted_printable(string $text): string
{
    $lines = preg_split('/\r\n|\r|\n/', $text);
    $out = [];
    foreach ($lines as $line) {
        $output = '';
        $width = 0;
        $n = strlen($line);
        for ($i = 0; $i < $n; $i++) {
            $byte = ord($line[$i]);
            $printable = $byte >= 33 && $byte <= 126 && $byte !== 61;
            $interiorSpace = ($byte === 32 || $byte === 9) && $i < $n - 1;
            $token = $printable || $interiorSpace ? $line[$i] : sprintf('=%02X', $byte);
            if ($width + strlen($token) > 75) { $output .= '=' . CRLF; $width = 0; }
            $output .= $token;
            $width += strlen($token);
        }
        $out[] = $output;
    }
    return implode(CRLF, $out);
}

function wrap_base64(string $bytes): string
{
    return implode(CRLF, str_split(base64_encode($bytes), 76) ?: ['']);
}

function address(array $a): string
{
    if (!is_mailbox($a['email'] ?? null)) throw new \InvalidArgumentException('Invalid mail header address');
    $name = (string) ($a['name'] ?? '');
    return $name !== '' ? quoted_name($name) . " <{$a['email']}>" : "<{$a['email']}>";
}

/**
 * Baut die Nachricht (buildMime). $m: from {email,name}, to, replyTo?, subject, text, html?, inline? [{cid,name,type,bytes}],
 * attachments? [{name,type,bytes}], headers? [string], thread? {id, reply?}. $now und $id nur für Tests.
 */
function build_mime(array $m, ?\DateTimeInterface $now = null, ?\Closure $id = null): string
{
    $id ??= fn () => uuid();
    $domain = explode('@', $m['from']['email'])[1];
    $thread = $m['thread'] ?? null;
    $threadId = $thread && preg_match('/^[a-z0-9-]{1,64}$/D', (string) $thread['id']) ? "<anfrage-{$thread['id']}@$domain>" : '';
    $reply = $thread && !empty($thread['reply']);
    $subject = (string) $m['subject'];
    $headers = ['From: ' . address($m['from']), 'To: ' . address(['email' => $m['to']])];
    if (!empty($m['replyTo'])) $headers[] = 'Reply-To: ' . address($m['replyTo']);
    $headers[] = 'Subject: ' . (str_starts_with($subject, 'Re: ') ? 'Re: ' . encoded_words(substr($subject, 4)) : encoded_words($subject));
    $headers[] = 'Date: ' . gmdate('D, d M Y H:i:s', ($now ?? new \DateTimeImmutable())->getTimestamp()) . ' +0000';
    $headers[] = 'Message-ID: ' . ($threadId !== '' && !$reply ? $threadId : '<' . $id() . "@$domain>");
    if ($threadId !== '' && $reply) array_push($headers, "In-Reply-To: $threadId", "References: $threadId");
    $headers[] = 'MIME-Version: 1.0';
    foreach ($m['headers'] ?? [] as $line) if (preg_match('/^[A-Za-z-]+: [\x20-\x7e]+$/D', $line)) $headers[] = $line;

    $boundary = fn ($kind) => "flyingstars-$kind-" . $id();
    $multipart = fn ($type, $b, $parts) => ["Content-Type: multipart/$type; boundary=\"$b\"", '', ...array_merge(...$parts), "--$b--"];
    $plain = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: quoted-printable', '', quoted_printable((string) $m['text'])];
    $body = $plain;
    if (!empty($m['html'])) {
        $alt = $boundary('alt');
        $body = $multipart('alternative', $alt, [
            ["--$alt", ...$plain],
            ["--$alt", 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: quoted-printable', '', quoted_printable((string) $m['html'])],
        ]);
        $inline = $m['inline'] ?? [];
        if ($inline) {
            $rel = $boundary('rel');
            $parts = [["--$rel", ...$body]];
            foreach ($inline as $img) {
                if (!preg_match('/^[a-z0-9_]{1,40}$/D', $img['cid']) || !preg_match('/^image\/(png|gif|jpeg)$/D', $img['type'])) throw new \InvalidArgumentException('Invalid inline image');
                $parts[] = ["--$rel", "Content-Type: {$img['type']}", "Content-ID: <{$img['cid']}>", 'Content-Disposition: inline; filename="' . ($img['name'] ?? $img['cid']) . '"', 'Content-Transfer-Encoding: base64', '', wrap_base64($img['bytes'])];
            }
            $body = $multipart('related', $rel, $parts);
        }
    }
    $attachments = $m['attachments'] ?? [];
    if (!$attachments) return implode(CRLF, [...$headers, ...$body, '']);
    $mixed = $boundary('mixed');
    $parts = [["--$mixed", ...$body]];
    foreach ($attachments as $a) $parts[] = ["--$mixed", "Content-Type: {$a['type']}", "Content-Disposition: attachment; filename=\"{$a['name']}\"", 'Content-Transfer-Encoding: base64', '', wrap_base64($a['bytes'])];
    return implode(CRLF, [...$headers, ...$multipart('mixed', $mixed, $parts), '']);
}
