<?php
// PHP-Fassung der Mailvorlagen aus src/server/contact-mails.mjs (Team-Mail, Eingangsbestätigung, Herkunftsantwort).
// Die Vorlagen sind dort entstanden und dort zu ändern; diese Datei folgt ihnen Zeile für Zeile. Texte, Bezeichnungen,
// Schrift und Logomaße kommen aus contact-data.json. scripts/contact-php.test.mjs vergleicht Betreff, Text und HTML
// beider Fassungen für dieselben Beispielanfragen und schlägt bei jeder Abweichung fehl.
declare(strict_types=1);

namespace FlyingStars\Contact;

const C = ['ground' => '#0f0d0c', 'surface' => '#161311', 'line' => '#26231f', 'head' => '#ede6da', 'text' => '#f6f1e8', 'muted' => '#a89c8b', 'faint' => '#968b7b', 'accent' => '#f5a73c', 'button' => '#47433e'];
const DISPLAY = "'Space Grotesk','Segoe UI',Helvetica,Arial,sans-serif";
const BODY = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
const LOCALE_NAME = ['de' => 'Deutsch', 'en' => 'Englisch', 'nl' => 'Niederländisch'];
const MAILTO_QUOTE = 900;

const NS = '[^' . JS_WS . ']';

/** Gegen einzelne Wörter in der letzten Zeile: die letzten beiden Wörter fest verbinden. */
function keep_last(string $html): string
{
    return preg_replace('/ (' . NS . '+)$/uD', '&nbsp;$1', $html, 1) ?? $html;
}

/** Vorname für Anrede und Knopf, nur wenn der Name wie ein Name aussieht. */
function first_name(mixed $name): string
{
    $parts = preg_split('/[' . JS_WS . ']+/u', js_trim((string) ($name ?? '')));
    $first = $parts[0] ?? '';
    return preg_match("/^\\p{L}[\\p{L}'’-]{0,29}$/uD", $first) ? $first : '';
}

function text_block(string $text): string
{
    return preg_replace('/\r\n|\r|\n/', '<br>', e($text)) ?? '';
}

function head(string $title, string $css = ''): string
{
    $c = C;
    $font = data()['mail']['font'];
    return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
        . '<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>' . e($title) . '</title>'
        . '<style>@font-face{font-family:"Space Grotesk";font-weight:500;font-style:normal;src:url(data:font/woff2;base64,' . $font . ') format("woff2");}</style>'
        . "<style>:root{color-scheme:dark;supported-color-schemes:dark}body{margin:0;padding:0;background:{$c['ground']}}a{color:{$c['accent']}}.num{font-feature-settings:\"zero\" 1}"
        . '@supports (-webkit-background-clip:text){.grad{background-image:linear-gradient(90deg,#ff9e29 0%,#db64e8 50%,#33edf2 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}}'
        . '@media (max-width:620px){.wrap{padding-left:20px!important;padding-right:20px!important}.h1{font-size:30px!important}.hero{width:100%!important;height:auto!important}'
        . ".facts td.k{width:104px!important;padding-left:18px!important;padding-right:8px!important}.facts td.v{padding-right:18px!important}.facts td.cap{padding-left:18px!important;padding-right:18px!important}{$css}}</style></head>";
}

function shell(string $preheader, string $rows): string
{
    $g = C['ground'];
    return "<body bgcolor=\"$g\" style=\"margin:0;padding:0;background:$g;\">"
        . "<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;color:$g;\">" . e($preheader) . '</div>'
        . "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" bgcolor=\"$g\" style=\"background:$g;\"><tr><td align=\"center\" bgcolor=\"$g\" style=\"padding:0;\">"
        . "<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;\">$rows</table></td></tr></table></body></html>";
}

function row(string $pad, string $html, string $attrs = ''): string
{
    return "<tr><td class=\"wrap\"$attrs style=\"padding:$pad;\">$html</td></tr>";
}

function label(string $text, string $extra = ''): string
{
    return '<span style="font:500 12px/1 ' . DISPLAY . ';letter-spacing:0.08em;text-transform:uppercase;color:' . C['faint'] . ";$extra\">" . e($text) . '</span>';
}

function kicker(string $text): string
{
    return '<p style="margin:0 0 10px;font:500 13px/1.4 ' . DISPLAY . ';letter-spacing:0.08em;text-transform:uppercase;color:' . C['accent'] . ';">'
        . (preg_replace('/ (' . NS . '+) (' . NS . '+)$/uD', '&nbsp;$1&nbsp;$2', e($text), 1) ?? '') . '</p>';
}

function logo(string $href = ''): string
{
    $l = data()['mail']['logo'];
    $img = "<img src=\"cid:logo\" width=\"{$l['width']}\" height=\"{$l['height']}\" alt=\"FlyingStars\" style=\"display:block;width:{$l['width']}px;height:{$l['height']}px;border:0;font:500 15px/1 " . DISPLAY . ';letter-spacing:0.2em;color:' . C['head'] . ';">';
    return $href !== '' ? '<a href="' . e($href) . "\" style=\"display:inline-block;text-decoration:none;\">$img</a>" : $img;
}

function h1(string $html): string
{
    return '<h1 class="h1" style="margin:0;font:500 36px/1.12 ' . DISPLAY . ';letter-spacing:-0.02em;color:' . C['head'] . ";\">$html</h1>";
}

function grad_word(string $escaped): string
{
    return preg_replace('/\*([^*]+)\*/', '<span class="grad" style="color:' . C['accent'] . ';">$1</span>', $escaped, 1) ?? $escaped;
}

function quote(string $text): string
{
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
        . '<td width="2" bgcolor="' . C['accent'] . '" style="width:2px;background:' . C['accent'] . ';"></td><td style="padding:2px 0 2px 18px;font:400 16px/1.6 ' . BODY . ';color:' . C['text'] . ';">' . text_block($text) . '</td></tr></table>';
}

function mail_link(string $email): string
{
    return '<a href="mailto:' . e($email) . '" style="color:' . C['text'] . ';text-decoration:underline;text-decoration-color:#5a544d;">' . e($email) . '</a>';
}

function tel_link(string $phone): string
{
    return '<a href="tel:' . e(preg_replace('/[^0-9+]/', '', $phone)) . '" style="color:' . C['text'] . ';text-decoration:none;">' . e($phone) . '</a>';
}

/** Eckdaten-Karte: Zeilen [Label, Wert-HTML]; leere Werte fallen weg. */
function facts(string $caption, array $rows, string $note = ''): string
{
    $filled = array_values(array_filter($rows, fn ($r) => truthy($r[1])));
    $cell = fn ($k, $v, $last) => '<tr><td class="k num" width="120" style="padding:12px 0 ' . ($last ? 22 : 0) . 'px 24px;vertical-align:top;font:400 14px/1.5 ' . BODY . ';color:' . C['faint'] . ';">' . e($k) . '</td>'
        . '<td class="v num" style="padding:12px 24px ' . ($last ? 22 : 0) . 'px 0;vertical-align:top;font:400 16px/1.5 ' . BODY . ';color:' . C['text'] . ";\">$v</td></tr>";
    $out = '<table role="presentation" class="facts" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' . C['surface'] . '" style="background:' . C['surface'] . ';border:1px solid ' . C['line'] . ';border-radius:6px;">'
        . '<tr><td class="cap" colspan="2" style="padding:22px 24px 6px;">' . label($caption) . '</td></tr>';
    foreach ($filled as $i => [$k, $v]) $out .= $cell($k, $v, $note === '' && $i === count($filled) - 1);
    if ($note !== '') $out .= '<tr><td class="cap" colspan="2" style="padding:18px 24px 22px;font:400 14px/1.6 ' . BODY . ';color:' . C['muted'] . ';">' . e($note) . '</td></tr>';
    return $out . '</table>';
}

/** Betreff der Team-Mail; die Herkunftsantwort braucht denselben Betreff, damit Gmail sie in den Verlauf hängt. */
function team_subject(string $occasion, string $date): string
{
    return implode(' · ', filled(['Neue Anfrage', $occasion, $date !== '' ? short_date($date) : '']));
}

function source_box(string $text): string
{
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 0;"><tr>'
        . '<td style="padding:14px 18px;border:1px solid ' . C['accent'] . ';border-radius:6px;font:400 16px/1.5 ' . BODY . ';color:' . C['text'] . ';">'
        . '<span style="font:500 12px/1 ' . DISPLAY . ';letter-spacing:0.08em;text-transform:uppercase;color:' . C['accent'] . ';">Ergänzt · Wo habt ihr von uns gehört?</span><br>'
        . '<span style="display:inline-block;margin-top:8px;">' . e($text) . '</span></td></tr></table>';
}

function team_header(string $tag): string
{
    return row('32px 40px 0', '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="vertical-align:middle;">' . logo() . '</td>'
        . '<td align="right" style="vertical-align:middle;">' . label($tag) . '</td></tr></table>')
        . '<tr><td style="padding:20px 0 0;"><img src="cid:line" width="600" height="2" alt="" style="display:block;width:100%;height:2px;border:0;"></td></tr>';
}

function team_footer(array $lines): string
{
    return row('40px 40px 36px', '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="num" style="border-top:1px solid ' . C['line'] . ';padding-top:18px;font:400 13px/1.7 ' . BODY . ';color:' . C['faint'] . ';">'
        . implode('<br>', filled($lines)) . '</td></tr></table>');
}

/** Wert eines Eingabefelds als Text ('' für fehlend), wie `q.x` in den Vorlagen. */
function s(array $q, string $key): string
{
    $v = $q[$key] ?? '';
    return is_string($v) ? $v : (is_scalar($v) ? (string) $v : '');
}

/**
 * Benachrichtigung ans Team (teamMail). $q: name, email, phone, company, occasion, date, dateOpen, place, drones,
 * dronesSuggested, dronesOpen (Runde 7), from (Ab-Preis, formatiert), individual (Indoor, Runde 7), season (Saisonaufpreis, leer ohne), early (Frühbuchungsrabatt, leer ohne), tier (Design-Mitsprache, formatiert), budget, extras[]; ältere signierte Daten noch mit art und budgetSuggested,, message, attachments[], locale, page, ref, receivedAt (DateTime),
 * site, source? {answer, text}
 */
/** isLargeLead aus src/server/contact-mails.mjs: ab LARGE_LEAD_DRONES (700, inquiry.mjs → contact-data.json largeLead). */
function is_large_lead(mixed $drones): bool
{
    return is_string($drones) && preg_match('/^\d+$/D', $drones) === 1 && (int) $drones >= large_lead_drones();
}

function large_lead_badge(): string
{
    return translator('de')('contactMail.largeLeadBadge');
}

/** largeBox aus src/server/contact-mails.mjs */
function large_box(string $drones): string
{
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 0;"><tr>'
        . '<td class="num" bgcolor="' . C['surface'] . '" style="padding:14px 18px;border:1px solid ' . C['accent'] . ';border-radius:6px;background:' . C['surface'] . ';font:500 18px/1.4 ' . DISPLAY . ';color:' . C['text'] . ';">'
        . '<span style="font:500 12px/1 ' . DISPLAY . ';letter-spacing:0.08em;text-transform:uppercase;color:' . C['accent'] . ';">' . e(large_lead_badge()) . '</span><br>'
        . '<span style="display:inline-block;margin-top:8px;">' . e($drones) . ' Drohnen</span></td></tr></table>';
}

function team_mail(array $q): array
{
    $who = s($q, 'name');
    $date = s($q, 'date');
    $when = $date !== '' ? short_date($date) : '';
    $lead = implode(' ', filled([s($q, 'occasion'), $when !== '' ? "am $when" : '', s($q, 'place') !== '' ? 'in ' . s($q, 'place') : '']));
    $source = $q['source'] ?? null;
    $large = !truthy($q['dronesSuggested'] ?? null) && is_large_lead(s($q, 'drones'));
    $subject = ($source ? 'Re: ' : '') . ($large ? '[' . large_lead_badge() . '] ' : '') . team_subject(s($q, 'occasion'), $date);
    $receivedDate = $q['receivedAt'] ?? new \DateTimeImmutable();
    $received = received_at($receivedDate);
    $drones = s($q, 'drones');
    $show = implode(' · ', filled([s($q, 'art'), truthy($q['dronesOpen'] ?? null) ? 'Drohnenzahl offen' : ($drones !== '' ? "$drones Drohnen" . (truthy($q['dronesSuggested'] ?? null) ? ' (Richtwert)' : '') : ''),
        s($q, 'from') !== '' ? 'ab ' . s($q, 'from') . (truthy($q['individual'] ?? null) ? ' (individuelle Kalkulation)' : '') : '']));
    $budget = s($q, 'budget') !== '' ? (truthy($q['budgetSuggested'] ?? null) ? s($q, 'budget') . ' (Richtwert)' : s($q, 'budget')) : '';
    $sourceText = $source ? implode(': ', filled([(string) ($source['answer'] ?? ''), (string) ($source['text'] ?? '')])) : '';
    $locale = s($q, 'locale');
    $language = LOCALE_NAME[$locale] ?? $locale;
    $page = s($q, 'page');
    $pageUrl = $page !== '' ? "https://$page" : '';
    $dateText = $date !== '' ? format_date($date, 'de') : (truthy($q['dateOpen'] ?? null) ? 'noch offen' : '');
    $extras = is_array($q['extras'] ?? null) ? $q['extras'] : [];
    $attachments = is_array($q['attachments'] ?? null) ? $q['attachments'] : [];
    $factList = [['Anlass', s($q, 'occasion')], ['Anliegen', !empty($q['comparison']) ? 'Angebotsvergleich' : ''], ['Datum', $dateText], ['Ort', s($q, 'place')], ['Show', $show], ['Hochsaison', s($q, 'season')], ['Frühbucher', s($q, 'early')], ['Design-Mitsprache', s($q, 'tier')], ['Budget', $budget], ['Extras', implode(', ', $extras)], ['Firma', s($q, 'company')]];
    $phone = s($q, 'phone');
    $message = s($q, 'message');
    $email = s($q, 'email');

    $first = first_name($who);
    $reSubject = $date !== '' ? "Eure Drohnenshow am $when" : 'Eure Anfrage bei FlyingStars';
    $quoted = $message !== '' && js_len($message) > MAILTO_QUOTE ? js_slice($message, MAILTO_QUOTE) . ' […]' : $message;
    $body = [$first !== '' ? "Hallo $first," : 'Hallo,', '', '', '', 'Eure Anfrage vom ' . day_berlin($receivedDate) . ':'];
    foreach ($factList as [$k, $v]) if (truthy($v)) $body[] = "> $k: $v";
    if ($quoted !== '') {
        $body[] = '>';
        foreach (preg_split('/\r\n|\r|\n/', $quoted) as $l) $body[] = "> $l";
    }
    $replyHref = "mailto:$email?subject=" . encode_uri_component($reSubject) . '&body=' . encode_uri_component(implode("\r\n", $body));

    $button = fn ($href, $text, $primary) => $primary
        ? '<a href="' . e($href) . '" style="display:inline-block;padding:15px 22px;border-radius:4px;background:' . C['text'] . ';color:' . C['ground'] . ';font:500 15px/1 ' . BODY . ';text-decoration:none;">' . e($text) . '</a>'
        : '<a href="' . e($href) . '" class="num" style="display:inline-block;padding:14px 21px;border-radius:4px;border:1px solid ' . C['button'] . ';color:' . C['text'] . ';font:500 15px/1 ' . BODY . ';text-decoration:none;">' . e($text) . '</a>';
    $buttons = '<table role="presentation" class="btns" cellpadding="0" cellspacing="0" border="0"><tr>'
        . '<td class="btn-cell" style="padding:0 10px 0 0;">' . $button($replyHref, 'Anfrage beantworten', true) . '</td>'
        . ($phone !== '' ? '<td class="btn-cell" style="padding:0;">' . $button('tel:' . preg_replace('/[^0-9+]/', '', $phone), "Anrufen: $phone", false) . '</td>' : '')
        . '</tr></table>';

    $factRows = array_map(fn ($r) => [$r[0], truthy($r[1]) ? e($r[1]) : $r[1]], $factList);
    $factRows[] = ['Kontakt', implode('<br>', filled([mail_link($email), $phone !== '' ? tel_link($phone) : '']))];
    $factRows[] = ['Sprache', e($language)];
    $factRows[] = ['Formular', $pageUrl !== '' ? '<a href="' . e($pageUrl) . '" style="color:' . C['text'] . ';text-decoration:underline;text-decoration-color:#5a544d;word-break:break-all;">' . e($page) . '</a>' : ''];
    $factRows[] = ['Herkunft', $sourceText !== '' ? e($sourceText) : ''];
    $ref = s($q, 'ref');

    $rows = implode('', [
        team_header('Website-Anfrage'),
        row('36px 40px 0', kicker(($large ? large_lead_badge() . ' · ' : '') . "Neue Anfrage · $received") . h1(e($who))
            . ($lead !== '' ? '<p class="num" style="margin:12px 0 0;font:400 17px/1.55 ' . BODY . ';color:' . C['muted'] . ';">' . keep_last(e($lead)) . '</p>' : '')
            . ($large ? large_box($drones) : '')
            . ($source ? source_box($sourceText) : '')),
        row('28px 40px 0', $buttons),
        row('32px 40px 0', facts('Eckdaten', $factRows)),
        $message !== '' ? row('32px 40px 0', '<p style="margin:0 0 12px;">' . label('Nachricht') . '</p>' . quote($message)) : '',
        $attachments ? row('28px 40px 0', '<p style="margin:0;font:400 14px/1.6 ' . BODY . ';color:' . C['muted'] . ';"><span style="color:' . C['faint'] . ';">Anhang' . ($source ? ' (an der ersten Mail)' : '') . '</span><br>' . implode('<br>', array_map(fn ($a) => e($a), $attachments)) . '</p>') : '',
        team_footer([
            $ref !== '' ? 'Anfrage-Nr.&nbsp;' . e($ref) : '',
            '„Anfrage beantworten“ und „Antworten“ gehen direkt an ' . keep_last(e($who)) . '.',
        ]),
    ]);

    $text = [($large ? '[' . large_lead_badge() . '] ' : '') . 'Neue Anfrage über ' . (($q['site'] ?? null) ?? 'FlyingStars') . " · $received", '', $who, $lead, ''];
    if ($source) array_push($text, "Ergänzt · Wo habt ihr von uns gehört? $sourceText", '');
    foreach ([...$factList, ['E-Mail', $email], ['Telefon', $phone], ['Sprache', $language], ['Formular', $pageUrl], ['Herkunft', $sourceText]] as [$k, $v]) if (truthy($v)) $text[] = "$k: $v";
    if ($message !== '') array_push($text, '', 'Nachricht:', $message);
    if ($attachments) array_push($text, '', 'Anhang' . ($source ? ' (an der ersten Mail)' : '') . ': ' . implode(', ', $attachments));
    array_push($text, '', $ref !== '' ? "Anfrage-Nr. $ref" : '', '');
    $css = '.btn-cell{display:block!important;padding:0 0 10px!important}.btn-cell a{display:block!important;text-align:center}.btns{width:100%!important}';
    return ['subject' => $subject, 'text' => implode("\n", $text), 'html' => head($subject, $css) . shell(implode(' · ', filled([$lead, $show])) . " · Antworten geht direkt an $who", $rows), 'images' => ['logo', 'line']];
}

/** Herkunftsantwort der Danke-Seite ans Team (sourceMail). $q: value, text, ref, locale, receivedAt, site, replyTo? */
function source_mail(array $q): array
{
    $labels = data()['sources']['labels'];
    $value = s($q, 'value');
    $answer = $labels[$value] ?? $value;
    $text = s($q, 'text');
    $ref = s($q, 'ref');
    $headline = $text !== '' ? "$answer: $text" : $answer;
    $subject = ($q['replyTo'] ?? null) !== null ? 'Re: ' . $q['replyTo'] : implode(' · ', filled(['Quelle zur Anfrage', $answer, $ref !== '' ? "Nr. $ref" : '']));
    $received = received_at($q['receivedAt'] ?? new \DateTimeImmutable());
    $locale = s($q, 'locale');
    $rows = implode('', [
        team_header('Herkunft'),
        row('36px 40px 0', kicker("Quelle zur Anfrage · $received") . h1(e($headline))
            . '<p style="margin:12px 0 0;font:400 17px/1.55 ' . BODY . ';color:' . C['muted'] . ';">' . keep_last(e('Antwort auf der Danke-Seite: „Wo habt ihr das erste Mal von uns gehört?“')) . '</p>'),
        row('32px 40px 0', facts('Antwort', [
            ['Auswahl', e($answer)],
            ['Wo genau', $text !== '' ? e($text) : ''],
            ['Zur Anfrage', $ref !== '' ? 'Nr.&nbsp;' . e($ref) : 'ohne Bezug'],
        ], $ref !== '' ? 'Dieselbe Nummer steht unten in der Mail zur Anfrage.' : 'Die Seite wurde direkt aufgerufen, ohne JavaScript oder in einer neuen Sitzung; die Antwort lässt sich keiner Anfrage zuordnen.')),
        team_footer(['Sprache: ' . e(LOCALE_NAME[$locale] ?? $locale)]),
    ]);
    $lines = ['Quelle zur Anfrage über ' . (($q['site'] ?? null) ?? 'FlyingStars') . " · $received", '', 'Wo habt ihr das erste Mal von uns gehört?', "Antwort: $answer"];
    if ($text !== '') $lines[] = "Wo genau: $text";
    $lines[] = 'Anfrage-Nr.: ' . ($ref !== '' ? $ref : 'ohne Bezug (direkter Aufruf, ohne JavaScript oder neue Sitzung)');
    $lines[] = '';
    return ['subject' => $subject, 'text' => implode("\n", $lines), 'html' => head($subject) . shell("$headline · Anfrage-Nr. " . ($ref !== '' ? $ref : 'ohne Bezug'), $rows), 'images' => ['logo', 'line']];
}

/** Eingangsbestätigung (confirmationMail). $t = Übersetzer der Anfragesprache. */
function confirmation_mail(array $q, \Closure $t): array
{
    $L = s($q, 'locale');
    $origin = s($q, 'origin');
    $site = parse_url($origin, PHP_URL_HOST) . (parse_url($origin, PHP_URL_PORT) ? ':' . parse_url($origin, PHP_URL_PORT) : '');
    $link = fn ($path) => $origin . $path;
    // Videogespräch über /termin/, beide mit Kampagnenparametern für Fathom (src/content/mail-links.mjs → contact-data.json)
    $links = data()['mailLinks'][$L];
    $headline = $t('mail.confirm.headline');
    $name = first_name($q['name'] ?? '');
    $greeting = $name !== '' ? $t('mail.confirm.greeting', ['name' => $name]) : $t('mail.confirm.greetingNoName');
    $intro = $greeting . ' ' . $t('mail.confirm.text');
    $drones = s($q, 'drones');
    $guide = $t('mail.confirm.guideValue');
    $show = implode(' · ', filled([truthy($q['dronesOpen'] ?? null) ? $t('mail.confirm.dronesOpen') : ($drones !== '' ? $t('mail.confirm.drones', ['n' => $drones]) . (truthy($q['dronesSuggested'] ?? null) ? " ($guide)" : '') : ''),
        s($q, 'from') !== '' ? $t('mail.confirm.fromPrice', ['price' => s($q, 'from')]) . (truthy($q['individual'] ?? null) ? ' (' . $t('mail.confirm.individual') . ')' : '') : '']));
    $budget = s($q, 'budget');
    $extras = is_array($q['extras'] ?? null) ? $q['extras'] : [];
    $attachments = is_array($q['attachments'] ?? null) ? $q['attachments'] : [];
    $date = s($q, 'date');
    $logoLabel = $t('mail.confirm.logo');
    $factList = [
        [$t('mail.confirm.name'), s($q, 'name')], [$t('mail.confirm.email'), s($q, 'email')], [$t('mail.confirm.phone'), s($q, 'phone')], [$t('mail.confirm.company'), s($q, 'company')],
        [$t('mail.confirm.occasion'), s($q, 'occasion')], [$t('mail.confirm.date'), $date !== '' ? format_date($date, $L) : (truthy($q['dateOpen'] ?? null) ? $t('mail.confirm.dateOpen') : '')],
        [$t('mail.confirm.place'), s($q, 'place')], [$t('mail.confirm.show'), $show], [$t('mail.confirm.season'), s($q, 'season')], [$t('mail.confirm.early'), s($q, 'early')],
        [$t('mail.confirm.tier'), s($q, 'tier')], [$t('mail.confirm.budget'), $budget],
        [$t('mail.confirm.extras'), implode(', ', $extras)], [$logoLabel, implode(', ', $attachments)],
    ];
    $linkRow = fn ($q1, $href, $text, $last = false) => '<tr><td style="padding:12px 0;' . ($last ? '' : 'border-bottom:1px solid ' . C['line'] . ';') . 'font:400 16px/1.5 ' . BODY . ';color:' . C['text'] . ';">' . e($q1) . '<br><a href="' . e($href) . '" style="color:' . C['accent'] . ';text-decoration:none;">' . keep_last(e($text)) . '&nbsp;→</a></td></tr>';
    $contact = $q['contact'];
    $phone = $contact['phone'];
    $post = $contact['post'];
    $message = s($q, 'message');

    $rows = implode('', [
        '<tr><td align="center" style="padding:32px 40px 0;">' . logo($link(localized_path('/', $L))) . '</td></tr>',
        '<tr><td align="center" style="padding:16px 0 0;"><img class="hero" src="cid:chopper" width="420" height="312" alt="' . e($t('mail.confirm.chopperAlt')) . '" style="display:block;width:420px;height:312px;border:0;border-radius:6px;margin:0 auto;"></td></tr>',
        row('16px 40px 0', kicker($t('mail.confirm.kicker')) . h1(grad_word(e($headline)))
            . '<p style="margin:18px 0 0;font:400 17px/1.6 ' . BODY . ';color:' . C['muted'] . ';">' . keep_last(e($intro)) . '</p>'),
        row('32px 40px 0', facts($t('mail.confirm.summary'), array_map(fn ($r) => [$r[0], $r[0] === $logoLabel ? implode('<br>', array_map(fn ($a) => e($a), $attachments)) : (truthy($r[1]) ? e($r[1]) : $r[1])], $factList))),
        $message !== '' ? row('32px 40px 0', '<p style="margin:0 0 12px;">' . label($t('mail.confirm.message')) . '</p>' . quote($message)) : '',
        row('36px 40px 0', '<p style="margin:0 0 6px;">' . label($t('mail.confirm.until')) . '</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
            . $linkRow($t('mail.confirm.callQ'), $link($links['booking']), $t('mail.confirm.callLink'))
            . $linkRow($t('mail.confirm.refsQ'), $link($links['references']), $t('mail.confirm.refsLink'), true)
            . '</table><p class="num" style="margin:24px 0 0;font:400 16px/1.6 ' . BODY . ';color:' . C['muted'] . ';">' . e($t('mail.confirm.questions')) . ' <a href="' . e($phone['href']) . '" style="color:' . C['text'] . ';text-decoration:none;white-space:nowrap;">' . e($phone['international']) . '</a></p>'),
        '<tr><td style="padding:40px 0 0;"><img src="cid:line" width="600" height="2" alt="" style="display:block;width:100%;height:2px;border:0;opacity:0.6;"></td></tr>',
        row('20px 40px 40px', '<span style="font:400 13px/1.7 ' . BODY . ';color:' . C['faint'] . ';">' . e($post[0]) . '<br>' . keep_last(e(implode(', ', array_slice($post, 1)))) . '<br>'
            . '<a href="' . e($link(localized_path('/impressum/', $L))) . '" style="color:' . C['faint'] . ';">' . e($t('mail.confirm.imprint')) . '</a> · <a href="' . e($link(localized_path('/datenschutz/', $L))) . '" style="color:' . C['faint'] . ';">' . e($t('mail.confirm.privacy')) . '</a><br><br>'
            . keep_last(e($t('mail.confirm.why', ['site' => $site]))) . '</span>'),
    ]);

    $text = [str_replace('*', '', $headline), '', $intro, '', $t('mail.confirm.summary') . ':'];
    foreach ($factList as [$k, $v]) if (truthy($v)) $text[] = "$k: $v";
    if ($message !== '') array_push($text, '', $t('mail.confirm.message') . ':', $message);
    array_push($text, '',
        $t('mail.confirm.callQ') . ' ' . $t('mail.confirm.callLink') . ': ' . $link($links['booking']),
        $t('mail.confirm.refsQ') . ' ' . $t('mail.confirm.refsLink') . ': ' . $link($links['references']),
        $t('mail.confirm.questions') . ' ' . $phone['international'], '',
        implode(', ', $post), $t('mail.confirm.why', ['site' => $site]), '');
    $subject = $t('mail.confirm.subject');
    return ['subject' => $subject, 'text' => implode("\n", $text), 'html' => head($subject) . shell($t('mail.confirm.preheader'), $rows), 'images' => ['logo', 'line', 'chopper']];
}
