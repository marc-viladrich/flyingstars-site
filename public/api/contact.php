<?php
// Kontaktformular auf Hetzner (Apache + PHP 8.4). Apache leitet /api/contact hierher um; Logik in _lib/endpoint.php,
// Konfiguration außerhalb des Webroots (docs/hetzner-kontaktformular.md). Cloudflare nutzt bis zum Umzug
// functions/api/contact.ts; beide antworten gleich (scripts/contact-php.test.mjs).
declare(strict_types=1);

require __DIR__ . '/_lib/endpoint.php';

FlyingStars\Contact\main();
