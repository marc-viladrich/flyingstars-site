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
  SITE_NAME?: string;
}

export interface ContactMail {
  subject: string;
  text: string;
  replyTo?: { email: string; name: string };
  attachments?: { name: string; type: string; bytes: Uint8Array }[];
}

export function mailConfig(env: MailEnv) {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass, CONTACT_FROM: from, CONTACT_TO: to } = env;
  const port = Number(env.SMTP_PORT);
  const test = env.CONTACT_TEST_MODE === 'true';
  // The unprivileged local TLS sink uses 2465.
  const sink = test && host === '127.0.0.1' && port === 2465;
  if (!host || !user || !pass || !from || !to || (!sink && port !== 465 && port !== 587) || !isMailbox(from) || !isMailbox(to)) return;
  // A test copy is an envelope recipient only. Avoid duplicate RCPT when both addresses are the same.
  const recipients = test && from.toLowerCase() !== to.toLowerCase() ? [to, from] : [to];
  return { host, port, user, pass, from, to, recipients, test };
}

export type Deliver = (config: NonNullable<ReturnType<typeof mailConfig>>, site: string, mail: ContactMail) => Promise<void>;

export const deliver: Deliver = async (config, site, mail) => {
  // @ts-ignore Cloudflare Pages supplies this built-in module at runtime.
  const { connect } = await import('cloudflare:sockets');
  const message = buildMime({
    ...mail,
    subject: config.test ? `[Test FlyingStars-Formular] ${mail.subject}` : mail.subject,
    from: { email: config.from, name: site },
    to: config.to,
  });
  await sendSmtp(connect, config, message);
};
