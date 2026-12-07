'use server';

import { createServiceClient } from '@/lib/supabase/service';
import { notifyOperator } from '@/lib/mail';
import { clean, EMAIL_RE, ipHash } from '@/lib/form-guard';
import { LEGAL } from '@/lib/legal';

export type ContactState = { error?: string; ok?: boolean };

export async function sendContact(_prev: ContactState, form: FormData): Promise<ContactState> {
  if (clean(form.get('website'), 200)) return { ok: true };
  const name = clean(form.get('name'), 120);
  const email = clean(form.get('email'), 200);
  const message = clean(form.get('message'), 5000);
  if (name.length < 2) return { error: 'Bitte gib deinen Namen an.' };
  if (!EMAIL_RE.test(email)) return { error: 'Bitte gib eine gültige E-Mail-Adresse an, damit wir antworten können.' };
  if (message.length < 10) return { error: 'Bitte schreib uns ein paar Worte mehr.' };

  const service = createServiceClient();
  const ip = await ipHash();
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await service.from('contact_messages').select('id', { count: 'exact', head: true }).eq('ip_hash', ip).gte('created_at', since);
  if ((count ?? 0) >= 5) return { error: 'Zu viele Nachrichten in kurzer Zeit. Bitte versuche es später noch einmal.' };

  const { error } = await service.from('contact_messages').insert({ name, email, message, ip_hash: ip });
  if (error) {
    console.error('Kontakt nicht gespeichert', error.message);
    return { error: `Das hat nicht geklappt. Bitte schreib uns direkt an ${LEGAL.email}.` };
  }
  await notifyOperator(`Kontaktformular: ${name}`, `Von: ${name} <${email}>\n\n${message}`, email);
  return { ok: true };
}
