'use server';

import { createServiceClient } from '@/lib/supabase/service';
import { getStripe } from '@/lib/stripe';
import { syncSubscription } from '@/lib/subscriptions';
import { sendMail, notifyOperator } from '@/lib/mail';
import { clean, EMAIL_RE, ipHash } from '@/lib/form-guard';
import { BILLING_STATUSES } from '@/lib/plans';
import { getUser } from '@/lib/supabase/server';
import { LEGAL } from '@/lib/legal';

export type WithdrawResult = { name: string; email: string; contract: string; orderedAt: string; receivedAt: string; outcome: string; mailSent: boolean };
export type WithdrawState = { error?: string; done?: WithdrawResult };

const fmt = (d: Date, withTime = true) =>
  d.toLocaleString('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : {}),
  });

/** Ein paar Tage Spielraum über die 14 Tage hinaus: im Zweifel lieber als Widerruf behandeln und von Hand prüfen. */
const WITHDRAWAL_DAYS = 16;

/**
 * Widerrufsfunktion (§ 356a BGB, Art. 11a Verbraucherrechte-Richtlinie): Erklärung speichern, Abo beenden,
 * Eingang sofort mit Inhalt, Datum und Uhrzeit per Mail bestätigen. Die anteilige Erstattung macht der Betreiber in Stripe.
 */
export async function withdrawContract(_prev: WithdrawState, form: FormData): Promise<WithdrawState> {
  if (clean(form.get('website'), 200)) return { error: 'Das hat nicht geklappt. Bitte lade die Seite neu.' };

  const name = clean(form.get('name'), 120);
  const email = clean(form.get('email'), 200).toLowerCase();
  const contract = clean(form.get('contract'), 200) || 'Stellen-Scan Abo';
  const orderedAt = clean(form.get('ordered'), 10);

  if (name.length < 2) return { error: 'Bitte gib deinen Namen an.' };
  if (!EMAIL_RE.test(email)) return { error: 'Bitte gib die E-Mail-Adresse an, mit der du das Abo abgeschlossen hast.' };
  if (orderedAt && (!/^\d{4}-\d{2}-\d{2}$/.test(orderedAt) || Number.isNaN(Date.parse(orderedAt)))) return { error: 'Bitte prüfe das Bestelldatum.' };

  const service = createServiceClient();
  const ip = await ipHash();
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await service.from('contact_messages').select('id', { count: 'exact', head: true }).eq('ip_hash', ip).gte('created_at', since);
  if ((count ?? 0) >= 5) return { error: `Zu viele Versuche in kurzer Zeit. Bitte schick uns den Widerruf per Mail an ${LEGAL.email}.` };

  const received = new Date();
  const statement = [
    'WIDERRUF über die Widerrufsfunktion',
    `Eingang: ${fmt(received)} Uhr`,
    `Name: ${name}`,
    `E-Mail: ${email}`,
    `Vertrag: ${contract}`,
    ...(orderedAt ? [`Bestellt am: ${fmt(new Date(orderedAt), false)}`] : []),
  ].join('\n');

  // Nachweis des Eingangs (gleiche Tabelle wie das Kontaktformular, erkennbar am ersten Satz)
  const { error } = await service.from('contact_messages').insert({ name, email, message: statement, ip_hash: ip });
  if (error) {
    console.error('Widerruf nicht gespeichert', error.message);
    return { error: `Der Widerruf konnte nicht gespeichert werden. Bitte schick ihn uns per Mail an ${LEGAL.email}.` };
  }

  // Abo suchen und beenden
  let outcome = 'Dein Widerruf ist eingegangen. Wir prüfen die Vertragszuordnung und melden uns bei dir.';
  let status = 'manuelle Vertragsprüfung';
  try {
    const { user } = await getUser();
    const userId = user?.email?.toLowerCase() === email ? user.id : null;
    if (userId) {
      const { data: sub, error: subError } = await service
        .from('subscriptions')
        .select('status, stripe_subscription_id, current_period_end')
        .eq('user_id', userId)
        .maybeSingle();
      if (subError) throw subError;
      if (sub && BILLING_STATUSES.includes(sub.status) && sub.stripe_subscription_id && process.env.STRIPE_SECRET_KEY) {
        const stripe = getStripe();
        const current = await stripe.subscriptions.retrieve(sub.stripe_subscription_id);
        const ageDays = (Date.now() - current.start_date * 1000) / 86_400_000;
        if (ageDays <= WITHDRAWAL_DAYS) {
          const ended = await stripe.subscriptions.cancel(current.id);
          await syncSubscription(ended, userId);
          outcome =
            'Dein Abo ist beendet. Den bezahlten Betrag erstatten wir dir innerhalb von 14 Tagen über dasselbe Zahlungsmittel, abzüglich des Anteils für die Tage, an denen das Abo schon lief.';
          status = 'Abo sofort beendet, Erstattung anteilig von Hand';
        } else {
          outcome = 'Wir prüfen deinen Widerruf und melden uns bei dir. Es wurde noch keine automatische Vertragsänderung vorgenommen.';
          status = `Frist prüfen (${Math.round(ageDays)} Tage), keine automatische Änderung`;
        }
      }
    }
  } catch (err) {
    console.error('Widerruf nicht automatisch umgesetzt', err);
    outcome = 'Wir haben deinen Widerruf erhalten und setzen ihn um. Wir melden uns bei dir.';
    status = 'Fehler bei der automatischen Umsetzung, von Hand umsetzen';
  }

  const mailSent = await sendMail({
    to: email,
    subject: 'Eingangsbestätigung deines Widerrufs bei Stellen-Scan',
    replyTo: LEGAL.email || undefined,
    text: `Hallo ${name},\n\nwir haben deinen Widerruf erhalten.\n\n${statement}\n\n${outcome}\n\nFalls du nicht widerrufen hast, antworte bitte auf diese Mail.\n\nViele Grüße\n${LEGAL.owner || 'Stellen-Scan'}\nStellen-Scan`,
  });
  await notifyOperator(`Widerruf eingegangen: ${status}`, `${statement}\n\nStatus: ${status}`, email);

  return { done: { name, email, contract, orderedAt: orderedAt ? fmt(new Date(orderedAt), false) : '', receivedAt: fmt(received), outcome, mailSent } };
}
