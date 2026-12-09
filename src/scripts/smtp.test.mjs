import test from 'node:test';
import assert from 'node:assert/strict';
import { sendSmtp } from '../server/smtp.mjs';
import { buildMime } from '../server/mime.mjs';
import { contactPost } from '../../functions/api/contact.ts';

const config = {
  host: 'smtp.example.test', port: 465, user: 'test-user', pass: 'test-pass',
  from: 'sender@example.test', recipients: ['recipient@example.test', 'sender@example.test'],
};

function scriptedSocket(steps, greeting, upgrade) {
  const commands = [];
  let receive;
  const encoder = new TextEncoder();
  const readable = new ReadableStream({ start(controller) { receive = controller; } });
  const reply = (value) => {
    for (const fragment of Array.isArray(value) ? value : [value]) receive.enqueue(encoder.encode(fragment));
  };
  if (greeting) reply(greeting);
  const writable = new WritableStream({
    write(bytes) {
      const command = new TextDecoder().decode(bytes);
      commands.push(command);
      const step = steps[commands.length - 1];
      assert.ok(step, 'unexpected extra command');
      assert.match(command, step[0]);
      if (step[1]) reply(step[1]);
    },
  });
  return {
    commands, readable, writable, closed: Promise.resolve(), async close() {},
    startTls() { assert.ok(upgrade); return upgrade; },
  };
}

const envelope = [
  [/^MAIL FROM:<sender@example\.test>\r\n$/, '250 OK\r\n'],
  [/^RCPT TO:<recipient@example\.test>\r\n$/, '250 OK\r\n'],
  [/^RCPT TO:<sender@example\.test>\r\n$/, '251 OK\r\n'],
  [/^DATA\r\n$/, '354 Send data\r\n'],
  [/^Hello\r\n\.\.line\r\n\.\.\r\n\.\r\n$/, '250 Accepted\r\n'],
  [/^QUIT\r\n$/, '221 Bye\r\n'],
];

test('implicit TLS, fragmented multiline replies, PLAIN, envelope Bcc and dot stuffing', async () => {
  const steps = [
    [/^EHLO /, ['250-test\r', '\n250-SIZE 9999999\r\n250 AUTH PLAIN LOGIN\r\n']],
    [/^AUTH PLAIN\r\n$/, '334 \r\n'],
    [/^AHRlc3QtdXNlcgB0ZXN0LXBhc3M=\r\n$/, '235 OK\r\n'],
    ...envelope,
  ];
  const socket = scriptedSocket(steps, '220-test\r\n220 ready\r\n');
  await sendSmtp((address, options) => {
    assert.deepEqual(address, { hostname: config.host, port: 465 });
    assert.equal(options.secureTransport, 'on');
    return socket;
  }, config, 'Hello\n.line\r.\r\n');
  assert.equal(socket.commands.length, steps.length);
});

test('STARTTLS repeats EHLO and authenticates with LOGIN only on the upgraded socket', async () => {
  const secured = scriptedSocket([
    [/^EHLO /, '250-test\r\n250 AUTH LOGIN\r\n'],
    [/^AUTH LOGIN\r\n$/, '334 VXNlcm5hbWU6\r\n'],
    [/^dGVzdC11c2Vy\r\n$/, '334 UGFzc3dvcmQ6\r\n'],
    [/^dGVzdC1wYXNz\r\n$/, '235 OK\r\n'],
    ...envelope,
  ]);
  const plain = scriptedSocket([
    [/^EHLO /, '250-test\r\n250 STARTTLS\r\n'],
    [/^STARTTLS\r\n$/, '220 Go ahead\r\n'],
  ], '220 Ready\r\n', secured);
  await sendSmtp((_, options) => {
    assert.equal(options.secureTransport, 'starttls');
    return plain;
  }, { ...config, port: 587 }, 'Hello\n.line\n.');
  assert.equal(plain.commands.length, 2);
  assert.equal(secured.commands.length, 10);
});

test('SMTP 550 becomes the form delivery error and SMTP response text stays private', async () => {
  const socket = scriptedSocket([
    [/^EHLO /, '250-test\r\n250 AUTH PLAIN\r\n'],
    [/^AUTH PLAIN/, '334 \r\n'],
    [/^AHR/, '235 OK\r\n'],
    [/^MAIL FROM:/, '250 OK\r\n'],
    [/^RCPT TO:/, '550 Private data\r\n'],
  ], '220 Ready\r\n');
  const post = contactPost(() => sendSmtp(() => socket, config, 'Hello'));
  const request = new Request('https://example.test/api/contact', {
    method: 'POST', headers: { accept: 'application/json' },
    body: new URLSearchParams({ name: 'Test', email: 'test@example.test', message: 'Test' }),
  });
  const response = await post({ request, env: {
    SMTP_HOST: config.host, SMTP_PORT: '465', SMTP_USER: config.user, SMTP_PASS: config.pass,
    CONTACT_FROM: config.from, CONTACT_TO: config.recipients[0],
  } });
  assert.equal(response.status, 502);
  const result = await response.json();
  assert.equal(result.ok, false);
  assert.doesNotMatch(result.detail, /Private data/);
});

test('reine ASCII-Kopfzeilen bleiben Klartext', () => {
  const message = buildMime({ from: { email: config.from, name: 'FlyingStars' }, to: config.recipients[0], subject: 'Quelle zur Anfrage (abc123)', text: 'x' });
  assert.match(message, /^Subject: Quelle zur Anfrage \(abc123\)\r$/m);
  assert.match(message, /^From: "FlyingStars" </m);
});

test('UTF-8 MIME subject and Reply-To, folded text and typed attachment', () => {
  const subject = 'Anfrage über die größte Bühne 🎆 '.repeat(4);
  const message = buildMime({
    from: { email: config.from }, to: config.recipients[0],
    replyTo: { email: 'visitor@example.test', name: 'Jörg' },
    subject, text: 'Grüße\nZweite Zeile',
    attachments: [{ name: 'logo-preview.png', type: 'image/png', bytes: Uint8Array.of(137, 80, 78, 71) }],
  });
  const subjectHeader = /^Subject: (.*(?:\r\n .*)*)/m.exec(message)[1];
  // Q-Kodierung (RFC 2047): _ = Leerzeichen, =XX = Byte; Base64 für lesbaren Text gilt als Spamzeichen (Biohost: 550)
  const decodeQ = (w) => Buffer.from(w.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8');
  assert.equal([...subjectHeader.matchAll(/=\?UTF-8\?Q\?([^?]+)\?=/g)].map(([, word]) => decodeQ(word)).join(''), subject);
  assert.doesNotMatch(message, /\?B\?/, 'keine Base64-Kopfzeilen');
  assert.match(message, /^Reply-To: =\?UTF-8\?Q\?J=C3=B6rg\?= <visitor@example\.test>/m);
  assert.match(message, /Content-Type: text\/plain; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nGr=C3=BC=C3=9Fe\r\nZweite Zeile/);
  assert.match(message, /Content-Type: image\/png\r\nContent-Disposition: attachment; filename="logo-preview.png"\r\nContent-Transfer-Encoding: base64\r\n\r\niVBORw==/);
  assert.doesNotMatch(message, /^Bcc:/mi);
});
