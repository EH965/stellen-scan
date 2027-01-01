'use server';

import { createServiceClient } from '@/lib/supabase/service';
import { getStripe } from '@/lib/stripe';
import { syncSubscription } from '@/lib/subscriptions';
import { sendMail, notifyOperator } from '@/lib/mail';
import { clean, EMAIL_RE, ipHash } from '@/lib/form-guard';
import { BILLING_STATUSES } from '@/lib/plans';
import { getUser } from '@/lib/supabase/server';
import { LEGAL } from '@/lib/legal';

export type CancelResult = {
  name: string;
  email: string;
  kind: 'ordentlich' | 'ausserordentlich';
  reason: string;
  when: string;
  details: string;
  receivedAt: string;
  outcome: string;
  mailSent: boolean;
};
export type CancelState = { error?: string; done?: CancelResult };

const fmt = (iso: string, withTime = true) =>
  new Date(iso).toLocaleString('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : {}),
  });

/** Kündigung über die Kündigungsschaltfläche (§ 312k BGB): speichern, wenn möglich umsetzen, sofort bestätigen. */
export async function cancelContract(_prev: CancelState, form: FormData): Promise<CancelState> {
  if (clean(form.get('website'), 200)) return { error: 'Das hat nicht geklappt. Bitte lade die Seite neu.' };

  const name = clean(form.get('name'), 120);
  const email = clean(form.get('email'), 200).toLowerCase();
  const kind = form.get('kind') === 'ausserordentlich' ? 'ausserordentlich' : 'ordentlich';
  const reason = clean(form.get('reason'), 2000);
  const details = clean(form.get('details'), 1000);
  const whenMode = form.get('when') === 'date' ? 'date' : 'next';
  const dateRaw = clean(form.get('date'), 10);

  if (name.length < 2) return { error: 'Bitte gib deinen Namen an.' };
  if (!EMAIL_RE.test(email)) return { error: 'Bitte gib die E-Mail-Adresse an, mit der du registriert bist.' };
  if (kind === 'ausserordentlich' && reason.length < 3) return { error: 'Bitte nenne bei einer außerordentlichen Kündigung den Grund.' };
  let wantedDate: string | null = null;
  if (whenMode === 'date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateRaw) || Number.isNaN(Date.parse(dateRaw))) return { error: 'Bitte wähle das Datum, zu dem du kündigen möchtest.' };
    wantedDate = dateRaw;
  }

  const service = createServiceClient();
  const ip = await ipHash();
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await service.from('cancellations').select('id', { count: 'exact', head: true }).eq('ip_hash', ip).gte('received_at', since);
  if ((count ?? 0) >= 5) return { error: 'Zu viele Versuche in kurzer Zeit. Bitte versuche es später noch einmal oder schreib uns eine Mail.' };

  const { data: row, error } = await service
    .from('cancellations')
    .insert({ name, email, kind, reason: reason || null, wanted_date: wantedDate, details: details || null, ip_hash: ip })
    .select('id, received_at')
    .single();
  if (error || !row) {
    console.error('Kündigung nicht gespeichert', error?.message);
    return { error: `Die Kündigung konnte nicht gespeichert werden. Bitte schick sie uns per Mail an ${LEGAL.email}.` };
  }

  // Vertrag suchen und, wenn möglich, zum Ende des bezahlten Zeitraums beenden
  let status: 'applied' | 'no_contract' | 'manual' | 'error' = 'manual';
  let effectiveAt: string | null = null;
  let userId: string | null = null;
  try {
    const { user } = await getUser();
    // Öffentliche Kündigungen bleiben möglich und werden gespeichert. Nur ein verifiziertes eigenes Konto
    // darf automatisch den zugehörigen Vertrag verändern; andere Eingänge prüft der Betreiber.
    userId = user?.email?.toLowerCase() === email ? user.id : null;
    if (userId) {
      const { data: sub, error: subError } = await service
        .from('subscriptions')
        .select('status, comp, stripe_subscription_id, current_period_end')
        .eq('user_id', userId)
        .maybeSingle();
      if (subError) throw subError;
      if (sub && BILLING_STATUSES.includes(sub.status) && kind === 'ordentlich' && !wantedDate) {
        if (sub.stripe_subscription_id && process.env.STRIPE_SECRET_KEY) {
          const updated = await getStripe().subscriptions.update(sub.stripe_subscription_id, { cancel_at_period_end: true });
          const result = await syncSubscription(updated, userId);
          if (!result) throw new Error('Stripe-Kündigung konnte nicht abgeglichen werden');
          // Beim 3-Monats-Abo kann das Ende hinter dem Monatsende liegen (Mindestlaufzeit): Ende aus der Datenbank
          const end = result.subscription.cancel_at ?? result.subscription.current_period_end;
          effectiveAt = end ? new Date(end * 1000).toISOString() : null;
        } else {
          if (!sub.comp) throw new Error('Stripe-Kündigung nicht verfügbar');
          const { error: updateError } = await service.from('subscriptions').update({ cancel_at_period_end: true, updated_at: new Date().toISOString() }).eq('user_id', userId);
          if (updateError) throw updateError;
          effectiveAt = sub.current_period_end;
        }
        status = 'applied';
      } else if (!sub) status = 'no_contract';
    }
  } catch (err) {
    console.error('Kündigung nicht automatisch umgesetzt', err);
    status = 'error';
  }
  const { error: statusError } = await service.from('cancellations').update({ status, user_id: userId, effective_at: effectiveAt }).eq('id', row.id);
  if (statusError) console.error('Kündigungsstatus nicht gespeichert', statusError.message);

  const receivedAt = row.received_at as string;
  const whenText = wantedDate ? `zum ${fmt(wantedDate, false)}` : 'zum nächstmöglichen Zeitpunkt';
  const endText =
    status === 'applied' && effectiveAt
      ? `Dein Abo endet am ${fmt(effectiveAt, false)}. Danach verlängert es sich nicht mehr automatisch.`
      : status === 'manual' && effectiveAt
        ? `Dein Abo endet spätestens am ${fmt(effectiveAt, false)}. Wir prüfen deine Angaben und melden uns, falls es früher oder später endet.`
        : 'Deine Kündigung ist eingegangen. Wir prüfen die Vertragszuordnung und das gewünschte Vertragsende und melden uns bei dir.';

  const summary = [
    `Eingang: ${fmt(receivedAt)} Uhr`,
    `Name: ${name}`,
    `E-Mail: ${email}`,
    `Art: ${kind === 'ordentlich' ? 'ordentliche Kündigung' : 'außerordentliche Kündigung'}`,
    ...(reason ? [`Grund: ${reason}`] : []),
    `Zeitpunkt: ${whenText}`,
    ...(details ? [`Weitere Angaben: ${details}`] : []),
  ].join('\n');

  const mailSent = await sendMail({
    to: email,
    subject: 'Bestätigung deiner Kündigung bei Stellen-Scan',
    replyTo: LEGAL.email || undefined,
    text: `Hallo ${name},\n\nwir haben deine Kündigung erhalten.\n\n${summary}\n\n${endText}\n\nFalls du nicht gekündigt hast, antworte bitte auf diese Mail.\n\nViele Grüße\n${LEGAL.owner || 'Stellen-Scan'}\nStellen-Scan`,
  });
  await notifyOperator(
    `Kündigung eingegangen (${status})`,
    `${summary}\n\nStatus: ${status}\nKonto gefunden: ${userId ? 'ja' : 'nein'}\nVertragsende: ${effectiveAt ? fmt(effectiveAt, false) : '-'}`,
    email,
  );

  return { done: { name, email, kind, reason, when: whenText, details, receivedAt: fmt(receivedAt), outcome: endText, mailSent } };
}
