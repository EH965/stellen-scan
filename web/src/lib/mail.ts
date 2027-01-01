import 'server-only';
import { LEGAL } from '@/lib/legal';

type Mail = { to: string; subject: string; text: string; replyTo?: string; idempotencyKey?: string };

/** Mail über Resend verschicken. Gibt false zurück, wenn kein Schlüssel da ist oder der Versand scheitert. */
export async function sendMail({ to, subject, text, replyTo, idempotencyKey }: Mail): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.SAAS_MAIL_FROM;
  if (!key || !from) {
    console.warn('Mail nicht verschickt: RESEND_API_KEY oder SAAS_MAIL_FROM fehlt');
    return false;
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
      body: JSON.stringify({ from, to: [to], subject, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error('Resend', res.status, (await res.text()).slice(0, 300));
    return res.ok;
  } catch (err) {
    console.error('Mailversand fehlgeschlagen', err);
    return false;
  }
}

/** Mail an den Betreiber: an OPERATOR_EMAIL (private Adresse, nirgends sichtbar), sonst an die Adresse im Impressum. */
export function notifyOperator(subject: string, text: string, replyTo?: string) {
  const to = process.env.OPERATOR_EMAIL || LEGAL.email;
  if (!to) return Promise.resolve(false);
  return sendMail({ to, subject, text, replyTo });
}
