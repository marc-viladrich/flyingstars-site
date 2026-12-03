import { base64, isMailbox } from './smtp.mjs';

const CRLF = '\r\n';
const utf8 = new TextEncoder();

function encodedWords(text) {
  // 45 bytes yield at most 60 Base64 characters, leaving room for the wrapper.
  const chunks = [];
  let chunk = [];
  for (const char of text) {
    const bytes = utf8.encode(char);
    if (chunk.length + bytes.length > 45) {
      chunks.push(chunk);
      chunk = [];
    }
    chunk.push(...bytes);
  }
  chunks.push(chunk);
  return chunks.map((bytes) => `=?UTF-8?B?${base64(Uint8Array.from(bytes))}?=`).join(CRLF + ' ');
}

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
  return name ? `${encodedWords(name)} <${email}>` : `<${email}>`;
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
