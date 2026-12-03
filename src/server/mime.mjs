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

export function buildMime({ from, to, replyTo, subject, text, attachments = [] }) {
  const headers = [
    `From: ${address(from)}`,
    `To: ${address({ email: to })}`,
    ...(replyTo ? [`Reply-To: ${address(replyTo)}`] : []),
    `Subject: ${encodedWords(subject)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@${from.email.split('@')[1]}>`,
    'MIME-Version: 1.0',
  ];
  const body = [
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    quotedPrintable(text),
  ];
  if (!attachments.length) return [...headers, ...body, ''].join(CRLF);

  const boundary = `flyingstars-${crypto.randomUUID()}`;
  return [
    ...headers, `Content-Type: multipart/mixed; boundary="${boundary}"`, '',
    `--${boundary}`, ...body,
    ...attachments.flatMap(({ name, type, bytes }) => [
      `--${boundary}`, `Content-Type: ${type}`,
      `Content-Disposition: attachment; filename="${name}"`,
      'Content-Transfer-Encoding: base64', '', wrapBase64(bytes),
    ]),
    `--${boundary}--`, '',
  ].join(CRLF);
}
