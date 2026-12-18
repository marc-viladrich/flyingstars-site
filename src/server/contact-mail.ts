import { buildMime } from './mime.mjs';
import { isMailbox, sendSmtp } from './smtp.mjs';

export interface MailEnv {
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  CONTACT_FROM?: string;
  CONTACT_TO?: string;
  CONTACT_TEST_MODE?: string;
  /** Nur im Testmodus: zusätzliche Kopie jeder Mail (Umschlagempfänger), z. B. ein per IMAP prüfbares Postfach. */
  CONTACT_TEST_COPY?: string;
  /** Auch in Produktion: Blindkopie jeder Mail (nur Umschlagempfänger), z. B. Marc in den ersten Wochen nach dem
   * Livegang. Zum Abschalten die Variable löschen. */
  CONTACT_BCC?: string;
  SITE_NAME?: string;
}

export interface ContactMail {
  subject: string;
  text: string;
  html?: string;
  inline?: { cid: string; name: string; type: string; bytes: Uint8Array }[];
  replyTo?: { email: string; name: string };
  attachments?: { name: string; type: string; bytes: Uint8Array }[];
  /** Empfänger statt CONTACT_TO (Eingangsbestätigung an die anfragende Person). */
  to?: string;
  headers?: string[];
  /** Kennung des Gesprächs (Anfrage-Ref): die Team-Mail ist der Anfang, die Herkunftsantwort hängt sich als Antwort an. */
  thread?: { id: string; reply?: boolean };
}

export function mailConfig(env: MailEnv) {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass, CONTACT_FROM: from, CONTACT_TO: to } = env;
  const port = Number(env.SMTP_PORT);
  const test = env.CONTACT_TEST_MODE === 'true';
  // The unprivileged local TLS sink uses 2465.
  const sink = test && host === '127.0.0.1' && port === 2465;
  if (!host || !user || !pass || !from || !to || (!sink && port !== 465 && port !== 587) || !isMailbox(from) || !isMailbox(to)) return;
  // Testkopie nur an ein ausdrücklich genanntes Postfach (nie an den Absender: das ist in Produktion FlyingStars' eigenes
  // Postfach). Nur Umschlagempfänger, kein doppeltes RCPT.
  const copy = test && isMailbox(env.CONTACT_TEST_COPY) ? env.CONTACT_TEST_COPY! : '';
  // Blindkopie an ein oder mehrere Postfächer, kommagetrennt; ungültige Einträge fallen weg.
  const bcc = (env.CONTACT_BCC ?? '').split(',').map((a) => a.trim()).filter((a) => isMailbox(a));
  const copies = [copy, ...bcc].filter(Boolean);
  return { host, port, user, pass, from, to, copy, copies, recipients: uniqueMailboxes([to, ...copies]), test };
}

const uniqueMailboxes = (list: string[]) => list.filter((a, i) => list.findIndex((b) => b.toLowerCase() === a.toLowerCase()) === i);
/** Testmodus-Kennzeichen vor den Betreff, aber hinter ein „Re: “, damit Gmail Antworten im selben Verlauf hält. */
export function testSubject(subject: string) {
  const [, re = '', rest] = /^(Re: )?([\s\S]*)$/.exec(subject)!;
  return `${re}[Test FlyingStars-Formular] ${rest}`;
}

export type Deliver = (config: NonNullable<ReturnType<typeof mailConfig>>, site: string, mail: ContactMail) => Promise<void>;

export const deliver: Deliver = async (config, site, mail) => {
  // @ts-ignore Cloudflare Pages supplies this built-in module at runtime.
  const { connect } = await import('cloudflare:sockets');
  // Testmodus: auch die Bestätigung geht an CONTACT_TO, nie an eine eingetippte Adresse (die Preview ist öffentlich).
  const to = config.test ? config.to : (mail.to ?? config.to);
  const recipients = uniqueMailboxes([to, ...config.copies]);
  const message = buildMime({
    ...mail,
    subject: config.test ? testSubject(mail.subject) : mail.subject,
    from: { email: config.from, name: site },
    to,
  });
  await sendSmtp(connect, { ...config, recipients }, message);
};
