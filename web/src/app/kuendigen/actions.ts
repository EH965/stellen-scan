'use server';

import { createServiceClient } from '@/lib/supabase/service';
import { getStripe } from '@/lib/stripe';
import { syncSubscription } from '@/lib/subscriptions';
import { sendMail, notifyOperator } from '@/lib/mail';
import { clean, EMAIL_RE, ipHash } from '@/lib/form-guard';
import { ACTIVE_STATUSES } from '@/lib/plans';
import { LEGAL } from '@/lib/legal';

export type CancelResult = {
  name: string;
  email: string;
  kind: 'ordentlich' | 'ausserordentlich';
  reason: string;
  when: string;
  details: string;
  receivedAt: string;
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
  let status: 'applied' | 'no_contract' | 'manual' | 'error' = 'no_contract';
  let effectiveAt: string | null = null;
  let userId: string | null = null;
  try {
    const { data: uid } = await service.rpc('user_id_by_email', { p_email: email });
    userId = (uid as string | null) ?? null;
    if (userId) {
      const { data: sub } = await service
        .from('subscriptions')
        .select('status, comp, stripe_subscription_id, current_period_end')
        .eq('user_id', userId)
        .maybeSingle();
      if (sub && ACTIVE_STATUSES.includes(sub.status)) {
        if (sub.stripe_subscription_id && process.env.STRIPE_SECRET_KEY) {
          const updated = await getStripe().subscriptions.update(sub.stripe_subscription_id, { cancel_at_period_end: true });
          await syncSubscription(updated, userId);
          // Beim 3-Monats-Abo kann das Ende hinter dem Monatsende liegen (Mindestlaufzeit): Ende aus der Datenbank
          const { data: after } = await service.from('subscriptions').select('current_period_end').eq('user_id', userId).maybeSingle();
          effectiveAt = after?.current_period_end ?? (updated.current_period_end ? new Date(updated.current_period_end * 1000).toISOString() : null);
        } else {
          await service.from('subscriptions').update({ cancel_at_period_end: true, updated_at: new Date().toISOString() }).eq('user_id', userId);
          effectiveAt = sub.current_period_end;
        }
        status = 'applied';
        // Außerordentlich oder Wunschdatum nach dem Laufzeitende: von Hand prüfen
        if (kind === 'ausserordentlich' || (wantedDate && effectiveAt && wantedDate > effectiveAt.slice(0, 10))) status = 'manual';
      }
    }
  } catch (err) {
    console.error('Kündigung nicht automatisch umgesetzt', err);
    status = 'error';
  }
  await service.from('cancellations').update({ status, user_id: userId, effective_at: effectiveAt }).eq('id', row.id);

  const receivedAt = row.received_at as string;
  const whenText = wantedDate ? `zum ${fmt(wantedDate, false)}` : 'zum nächstmöglichen Zeitpunkt';
  const endText =
    status === 'applied' && effectiveAt
      ? `Dein Abo endet am ${fmt(effectiveAt, false)}. Bis dahin bekommst du weiter deine Mails, danach wird nichts mehr abgebucht.`
      : status === 'manual' && effectiveAt
        ? `Dein Abo endet spätestens am ${fmt(effectiveAt, false)}. Wir prüfen deine Angaben und melden uns, falls es früher oder später endet.`
        : 'Zu dieser Adresse haben wir kein laufendes Abo gefunden. Wir prüfen deine Kündigung und melden uns bei dir, falls wir weitere Angaben brauchen.';

  const summary = [
    `Eingang: ${fmt(receivedAt)} Uhr`,
    `Name: ${name}`,
    `E-Mail: ${email}`,
    `Art: ${kind === 'ordentlich' ? 'ordentliche Kündigung' : 'außerordentliche Kündigung'}`,
    ...(reason ? [`Grund: ${reason}`] : []),
    `Zeitpunkt: ${whenText}`,
    ...(details ? [`Weitere Angaben: ${details}`] : []),
  ].join('\n');

  await sendMail({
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

  return { done: { name, email, kind, reason, when: whenText, details, receivedAt: fmt(receivedAt) } };
}
