<?php
// Sprachweiche auf / für Apache (Hetzner), genau wie preferredLocale in functions/index.ts: höchstes q gewinnt, bei
// Gleichstand die frühere Position; nur die Hauptsprache zählt (nl-BE → nl), q=0, ungültige Gewichte, nicht
// unterstützte Sprachen und * fallen weg. Die Release-.htaccess schickt nur die Fälle hierher, die sie nicht selbst
// entscheiden kann (erster Eintrag nicht unterstützt oder gewichtet, en/nl kommt vor); direkter Aufruf antwortet 404.
// Ergebnis de: die Startseite selbst (200), sonst 302 auf /en/ bzw. /nl/ mit der ursprünglichen Query.
// Cache-Control und Vary setzt die .htaccess für alle Antworten auf / (scripts/lib/public-delivery.mjs).
declare(strict_types=1);

const FS_LOCALES = ['de', 'en', 'nl'];

/** Gewicht wie Number(...) in JavaScript für die üblichen Schreibweisen; NaN, wenn keine Zahl. */
function fs_weight(string $value): float
{
    $value = trim($value);
    if ($value === '') return 0.0;
    return is_numeric($value) ? (float) $value : NAN;
}

function fs_preferred_locale(string $header): string
{
    $candidates = [];
    foreach (explode(',', $header) as $index => $entry) {
        $params = explode(';', strtolower(trim($entry)));
        $locale = explode('-', array_shift($params))[0];
        $weight = 1.0;
        foreach ($params as $param) {
            if (str_starts_with(trim($param), 'q=')) { $weight = fs_weight(substr(trim($param), 2)); break; }
        }
        if (in_array($locale, FS_LOCALES, true) && $weight > 0 && $weight <= 1) $candidates[] = [$locale, $weight, $index];
    }
    usort($candidates, fn ($a, $b) => $b[1] <=> $a[1] ?: $a[2] <=> $b[2]);
    return $candidates[0][0] ?? 'de';
}

if (PHP_SAPI !== 'cli') {
    $locale = fs_preferred_locale((string) ($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? ''));
    header_remove('X-Powered-By');
    if ($locale !== 'de') {
        $query = (string) ($_SERVER['QUERY_STRING'] ?? '');
        header('Location: /' . $locale . '/' . ($query !== '' ? '?' . $query : ''), true, 302);
        exit;
    }
    header('Content-Type: text/html; charset=utf-8');
    readfile(dirname(__DIR__) . '/index.html');
}
