<?php
// SMTP-Versand mit PHP-Streams (Ablauf wie src/server/smtp.mjs): 465 mit TLS von Anfang an, 587 mit STARTTLS,
// AUTH PLAIN oder LOGIN, Umschlagempfänger einzeln, Punkt-Stuffing, Gesamtzeitlimit. Zertifikate werden geprüft.
declare(strict_types=1);

namespace FlyingStars\Contact;

/** Der Server hat einen Befehl mit 4xx/5xx abgelehnt (nichts angenommen). */
final class SmtpRejection extends \RuntimeException
{
    public function __construct(public readonly int $smtpCode)
    {
        parent::__construct("SMTP rejected the command ($smtpCode)");
    }
}

final class SmtpSession
{
    private string $buffer = '';

    /** @param ?\Closure $log Mitschrift ohne Zugangsdaten und ohne Nachrichteninhalt (nur zur Fehlersuche). */
    public function __construct(private $socket, private float $deadline, private ?\Closure $log = null) {}

    private function remaining(): float
    {
        $left = $this->deadline - microtime(true);
        if ($left <= 0) throw new \RuntimeException('SMTP timed out');
        return $left;
    }

    private function line(): string
    {
        while (!str_contains($this->buffer, "\r\n")) {
            $left = $this->remaining();
            stream_set_timeout($this->socket, (int) floor($left), (int) (($left - floor($left)) * 1e6));
            $chunk = fread($this->socket, 8192);
            if ($chunk === false || $chunk === '') {
                if (stream_get_meta_data($this->socket)['timed_out'] ?? false) throw new \RuntimeException('SMTP timed out');
                if (feof($this->socket)) throw new \RuntimeException('SMTP connection closed');
                continue;
            }
            $this->buffer .= $chunk;
            if (strlen($this->buffer) > 64 * 1024) throw new \RuntimeException('SMTP reply too large');
        }
        $end = strpos($this->buffer, "\r\n");
        $line = substr($this->buffer, 0, $end);
        $this->buffer = substr($this->buffer, $end + 2);
        if ($this->log) ($this->log)('S: ' . $line);
        return $line;
    }

    /** @return string[] Zeilentexte der Antwort */
    public function reply(int ...$expected): array
    {
        $lines = [];
        $code = null;
        for ($i = 0; $i < 128; $i++) {
            if (!preg_match('/^(\d{3})([- ])?(.*)$/sD', $this->line(), $m) || (($m[2] ?? '') === '' && ($m[3] ?? '') !== '') || ($code !== null && (int) $m[1] !== $code)) throw new \RuntimeException('Invalid SMTP reply');
            $code = (int) $m[1];
            $lines[] = $m[3] ?? '';
            if (($m[2] ?? '') !== '-') {
                if ($code >= 400 && $code <= 599) throw new SmtpRejection($code);
                if (!in_array($code, $expected, true)) throw new \RuntimeException('Unexpected SMTP reply');
                return $lines;
            }
        }
        throw new \RuntimeException('SMTP reply has too many lines');
    }

    public function command(string $command, array $codes, ?string $logAs = null): array
    {
        if ($this->log) ($this->log)('C: ' . ($logAs ?? $command));
        $this->write($command . "\r\n");
        return $this->reply(...$codes);
    }

    public function write(string $data): void
    {
        for ($written = 0, $n = strlen($data); $written < $n;) {
            $this->remaining();
            $count = fwrite($this->socket, substr($data, $written));
            if ($count === false || $count === 0) throw new \RuntimeException('SMTP write failed');
            $written += $count;
        }
    }

    public function startTls(string $host): void
    {
        if ($this->buffer !== '') throw new \RuntimeException('SMTP data before TLS');
        stream_context_set_option($this->socket, 'ssl', 'peer_name', $host);
        stream_set_blocking($this->socket, true);
        $ok = @stream_socket_enable_crypto($this->socket, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT);
        if ($ok !== true) throw new \RuntimeException('SMTP STARTTLS failed');
        if ($this->log) ($this->log)('-- TLS ' . (stream_get_meta_data($this->socket)['crypto']['protocol'] ?? '?'));
    }
}

/**
 * Sendet eine fertige MIME-Nachricht (sendSmtp). $config: host, port, user, pass, from, recipients[], optional cafile
 * (nur Tests mit eigenem Zertifikat). Nach angenommenem DATA ändert ein fehlendes QUIT nichts mehr.
 */
function send_smtp(array $config, string $message, float $timeout = 10.0, ?\Closure $log = null): void
{
    ['host' => $host, 'port' => $port, 'user' => $user, 'pass' => $pass, 'from' => $from, 'recipients' => $recipients] = $config;
    foreach ([$from, ...$recipients] as $mailbox) if (!is_mailbox($mailbox)) throw new \RuntimeException('Invalid SMTP envelope');
    if (!$recipients) throw new \RuntimeException('Invalid SMTP envelope');
    $deadline = microtime(true) + $timeout;
    $ssl = ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $host, 'SNI_enabled' => true];
    if (!empty($config['cafile'])) $ssl['cafile'] = $config['cafile'];
    $context = stream_context_create(['ssl' => $ssl]);
    $implicit = $port !== 587;
    $errno = 0;
    $error = '';
    $socket = @stream_socket_client(($implicit ? 'tls' : 'tcp') . "://$host:$port", $errno, $error, $timeout, STREAM_CLIENT_CONNECT, $context);
    if (!$socket) throw new \RuntimeException("SMTP connect failed ($errno)");
    $accepted = false;
    try {
        $smtp = new SmtpSession($socket, $deadline, $log);
        $smtp->reply(220);
        $capabilities = $smtp->command('EHLO flyingstars.art', [250]);
        if (!$implicit) {
            if (!array_filter($capabilities, fn ($l) => preg_match('/^STARTTLS(?:\s|$)/iD', $l))) throw new \RuntimeException('SMTP requires STARTTLS');
            $smtp->command('STARTTLS', [220]);
            $smtp->startTls($host);
            $capabilities = $smtp->command('EHLO flyingstars.art', [250]);
        }
        $auth = [];
        foreach ($capabilities as $l) if (preg_match('/^AUTH[ =](.+)$/iD', $l, $m)) array_push($auth, ...preg_split('/\s+/', strtoupper($m[1])));
        if (in_array('PLAIN', $auth, true)) {
            $smtp->command('AUTH PLAIN', [334]);
            $smtp->command(base64_encode("\0$user\0$pass"), [235], '<Zugangsdaten>');
        } elseif (in_array('LOGIN', $auth, true)) {
            $smtp->command('AUTH LOGIN', [334]);
            $smtp->command(base64_encode($user), [334], '<Benutzer>');
            $smtp->command(base64_encode($pass), [235], '<Passwort>');
        } else {
            throw new \RuntimeException('SMTP server offers no supported authentication');
        }
        $smtp->command("MAIL FROM:<$from>", [250]);
        foreach ($recipients as $to) $smtp->command("RCPT TO:<$to>", [250, 251]);
        $smtp->command('DATA', [354]);
        $data = preg_replace('/\r\n|\r|\n/', "\r\n", $message);
        $data = preg_replace('/^\./m', '..', $data);
        $data = preg_replace('/\r\n$/D', '', $data);
        $smtp->command($data . "\r\n.", [250], '<Nachricht, ' . strlen($data) . ' Bytes>');
        $accepted = true;
        $smtp->command('QUIT', [221]);
    } catch (\Throwable $error) {
        if (!$accepted) throw $error;
    } finally {
        @fclose($socket);
    }
}
