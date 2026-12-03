const CRLF = '\r\n';
const encoder = new TextEncoder();

export class SmtpRejection extends Error {
  constructor(code) {
    super(`SMTP rejected the command (${code})`);
    this.code = code;
  }
}

export function base64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

const encodeText = (text) => base64(encoder.encode(text));

// SMTP envelope and MIME address headers require single, ASCII mailbox addresses.
export const isMailbox = (value) => typeof value === 'string'
  && value.length <= 254
  && /^[a-z\d!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z\d!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(value);

function session(socket) {
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  const decoder = new TextDecoder();
  let buffer = '';

  async function line() {
    while (!buffer.includes(CRLF)) {
      const { done, value } = await reader.read();
      if (done) throw Error('SMTP connection closed');
      buffer += decoder.decode(value, { stream: true });
      if (buffer.length > 64 * 1024) throw Error('SMTP reply too large');
    }
    const end = buffer.indexOf(CRLF);
    const result = buffer.slice(0, end);
    buffer = buffer.slice(end + CRLF.length);
    return result;
  }

  async function reply(...expected) {
    const lines = [];
    let code;
    for (let i = 0; i < 128; i++) {
      const match = /^(\d{3})([- ])?(.*)$/.exec(await line());
      if (!match || (!match[2] && match[3]) || (code && Number(match[1]) !== code)) throw Error('Invalid SMTP reply');
      code = Number(match[1]);
      lines.push(match[3]);
      if (match[2] !== '-') {
        if (code >= 400 && code <= 599) throw new SmtpRejection(code);
        if (!expected.includes(code)) throw Error('Unexpected SMTP reply');
        return lines;
      }
    }
    throw Error('SMTP reply has too many lines');
  }

  return {
    reply,
    async command(command, ...codes) {
      await writer.write(encoder.encode(command + CRLF));
      return reply(...codes);
    },
    release() {
      reader.releaseLock();
      writer.releaseLock();
    },
  };
}

export async function sendSmtp(connect, config, message, timeoutMs = 10_000) {
  const { host, port, user, pass, from, recipients } = config;
  if (![from, ...recipients].every(isMailbox) || !recipients.length) throw Error('Invalid SMTP envelope');

  let socket;
  let smtp;
  let accepted = false;
  const operation = async () => {
    socket = connect({ hostname: host, port }, { secureTransport: port === 587 ? 'starttls' : 'on' });
    void socket.closed.catch(() => {});
    smtp = session(socket);
    await smtp.reply(220);
    let capabilities = await smtp.command('EHLO flyingstars.art', 250);
    if (port === 587) {
      if (!capabilities.some((line) => /^STARTTLS(?:\s|$)/i.test(line))) throw Error('SMTP requires STARTTLS');
      await smtp.command('STARTTLS', 220);
      smtp.release();
      smtp = undefined;
      socket = socket.startTls();
      void socket.closed.catch(() => {});
      smtp = session(socket);
      capabilities = await smtp.command('EHLO flyingstars.art', 250);
    }
    const auth = capabilities.flatMap((line) => /^AUTH[ =](.+)$/i.exec(line)?.[1].toUpperCase().split(/\s+/) ?? []);
    if (auth.includes('PLAIN')) {
      await smtp.command('AUTH PLAIN', 334);
      await smtp.command(encodeText(`\0${user}\0${pass}`), 235);
    } else if (auth.includes('LOGIN')) {
      await smtp.command('AUTH LOGIN', 334);
      await smtp.command(encodeText(user), 334);
      await smtp.command(encodeText(pass), 235);
    } else {
      throw Error('SMTP server offers no supported authentication');
    }
    await smtp.command(`MAIL FROM:<${from}>`, 250);
    for (const to of recipients) await smtp.command(`RCPT TO:<${to}>`, 250, 251);
    await smtp.command('DATA', 354);
    const data = message.replace(/\r\n|\r|\n/g, CRLF).replace(/^\./gm, '..').replace(/\r\n$/, '');
    await smtp.command(data + CRLF + '.', 250);
    accepted = true;
    await smtp.command('QUIT', 221);
  };

  let timer;
  try {
    await Promise.race([
      operation(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error('SMTP timed out')), timeoutMs); }),
    ]);
  } catch (error) {
    // A missing QUIT reply cannot undo an accepted message.
    if (!accepted) throw error;
  } finally {
    clearTimeout(timer);
    smtp?.release();
    if (socket) void socket.close().catch(() => {});
  }
}
