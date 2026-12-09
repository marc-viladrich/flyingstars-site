import { base64, isMailbox } from './smtp.mjs';

const CRLF = '\r\n';
const utf8 = new TextEncoder();

// Kopfzeilen: reines ASCII bleibt Klartext, sonst Q-Kodierung (RFC 2047). Base64 für überwiegend lesbaren Text gilt bei
// Spamfiltern als Spamzeichen (FROM_EXCESS_BASE64, SUBJ_EXCESS_BASE64); Biohost wies die Testmails damit als Spam ab.
const ASCII = /^[\x20-\x7e]*$/;
function encodedWords(text) {
  if (ASCII.test(text) && !/=\?/.test(text)) return text;
  // Q-Wörter von höchstens 75 Zeichen: Präfix =?UTF-8?Q? und Suffix ?= lassen 63 Zeichen Nutzlast
  const words = [];
  let word = '';
  for (const char of text) {
    const token = /[A-Za-z0-9!*+\-/]/.test(char) ? char : char === ' ' ? '_' : [...utf8.encode(char)].map((b) => '=' + b.toString(16).toUpperCase().padStart(2, '0')).join('');
    if (word.length + token.length > 63) { words.push(word); word = ''; }
    word += token;
  }
  words.push(word);
  return words.map((w) => `=?UTF-8?Q?${w}?=`).join(CRLF + ' ');
}
const quotedName = (name) => (ASCII.test(name) ? `"${name.replace(/["\\]/g, '\\$&')}"` : encodedWords(name));

function quotedPrintable(text) {
  return text.split(/\r\n|\r|\n/).map((line) => {
    const bytes = utf8.encode(line);
    let output = '';
    let width = 0;
    for (const [index, byte] of bytes.entries()) {
      const printable = byte >= 33 && byte <= 126 && byte !== 61;
      const interiorSpace = (byte === 32 || byte === 9) && index < bytes.length - 1;
      const token = printable || interiorSpace ? String.fromCharCode(byte) : '=' + byte.toString(16).toUpperCase().padStart(2, '0');
      if (width + token.length > 75) {
        output += '=' + CRLF;
        width = 0;
      }
      output += token;
      width += token.length;
    }
    return output;
  }).join(CRLF);
}

const wrapBase64 = (bytes) => base64(bytes).match(/.{1,76}/g)?.join(CRLF) ?? '';
function address({ email, name }) {
  if (!isMailbox(email)) throw Error('Invalid mail header address');
  return name ? `${quotedName(name)} <${email}>` : `<${email}>`;
}

const CID = /^[a-z0-9_]{1,40}$/;
const boundaryFor = (kind) => `flyingstars-${kind}-${crypto.randomUUID()}`;
/** Teil mit eigenen Kopfzeilen; `lines` sind die Kopfzeilen, danach Leerzeile und Inhalt. */
const part = (boundary, lines) => [`--${boundary}`, ...lines];
const multipart = (type, boundary, parts) => [`Content-Type: multipart/${type}; boundary="${boundary}"`, '', ...parts.flat(), `--${boundary}--`];

/**
 * Baut die Nachricht. Nur Text: text/plain. Mit `html`: multipart/alternative (Text + HTML), mit `inline` (Bilder,
 * im HTML als cid:<id>) darum multipart/related, mit `attachments` außen multipart/mixed. `headers`: zusätzliche,
 * bereits gültige ASCII-Kopfzeilen (z. B. Auto-Submitted).
 * @param {{ from: any, to: any, replyTo?: any, subject: any, text: any, html?: any, inline?: any[], attachments?: any[], headers?: string[], thread?: any }} message
 */
export function buildMime({ from, to, replyTo, subject, text, html, inline = [], attachments = [], headers: extra = [], thread }) {
  const domain = from.email.split('@')[1];
  // Gesprächskennung: die Team-Mail trägt sie als Message-ID, eine spätere Antwort verweist darauf (Gmail-Verlauf)
  const threadId = thread && /^[a-z0-9-]{1,64}$/.test(thread.id) ? `<anfrage-${thread.id}@${domain}>` : '';
  const headers = [
    `From: ${address(from)}`,
    `To: ${address({ email: to })}`,
    ...(replyTo ? [`Reply-To: ${address(replyTo)}`] : []),
    // „Re: “ bleibt Klartext vor den kodierten Wörtern, damit jedes Mailprogramm die Antwort erkennt
    `Subject: ${/^Re: /.test(subject) ? 'Re: ' + encodedWords(subject.slice(4)) : encodedWords(subject)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: ${threadId && !thread.reply ? threadId : `<${crypto.randomUUID()}@${domain}>`}`,
    ...(threadId && thread.reply ? [`In-Reply-To: ${threadId}`, `References: ${threadId}`] : []),
    'MIME-Version: 1.0',
    ...extra.filter((line) => /^[A-Za-z-]+: [\x20-\x7e]+$/.test(line)),
  ];
  const plain = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: quoted-printable', '', quotedPrintable(text)];
  let body = plain;
  if (html) {
    const alt = boundaryFor('alt');
    body = multipart('alternative', alt, [
      part(alt, plain),
      part(alt, ['Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: quoted-printable', '', quotedPrintable(html)]),
    ]);
    if (inline.length) {
      const rel = boundaryFor('rel');
      body = multipart('related', rel, [
        part(rel, body),
        ...inline.map(({ cid, name, type, bytes }) => {
          if (!CID.test(cid) || !/^image\/(png|gif|jpeg)$/.test(type)) throw Error('Invalid inline image');
          return part(rel, [`Content-Type: ${type}`, `Content-ID: <${cid}>`, `Content-Disposition: inline; filename="${name ?? cid}"`, 'Content-Transfer-Encoding: base64', '', wrapBase64(bytes)]);
        }),
      ]);
    }
  }
  if (!attachments.length) return [...headers, ...body, ''].join(CRLF);

  const mixed = boundaryFor('mixed');
  return [
    ...headers,
    ...multipart('mixed', mixed, [
      part(mixed, body),
      ...attachments.map(({ name, type, bytes }) => part(mixed, [
        `Content-Type: ${type}`, `Content-Disposition: attachment; filename="${name}"`, 'Content-Transfer-Encoding: base64', '', wrapBase64(bytes),
      ])),
    ]),
    '',
  ].join(CRLF);
}
