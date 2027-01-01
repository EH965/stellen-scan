import 'server-only';
import type Stripe from 'stripe';
import { createServiceClient } from '@/lib/supabase/service';
import { getStripe } from '@/lib/stripe';
import { ACTIVE_STATUSES, BILLING_STATUSES, DEFAULT_RHYTHM, PLANS, planForPrice } from '@/lib/plans';

/** Ende der Mindestlaufzeit (Unix-Sekunden): Beginn plus `months` Monate. */
export function minTermEnd(start: number, months: number): number {
  const d = new Date(start * 1000);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return Math.floor(d.getTime() / 1000);
}

/**
 * Mindestlaufzeit des 3-Monats-Abos durchsetzen: Wird es vor dem Ende der ersten 3 Monate zum Periodenende gekündigt
 * (Kundenportal, /kuendigen), endet es stattdessen am Ende der Mindestlaufzeit. Danach ist es monatlich kündbar.
 * Das Ende steht in metadata.min_term_end, gesetzt beim ersten Abgleich oder beim Wechsel ins 3-Monats-Abo.
 * Gibt das geänderte Abo zurück, wenn Stripe angepasst wurde.
 */
async function enforceMinTerm(sub: Stripe.Subscription): Promise<Stripe.Subscription | null> {
  const plan = PLANS.find((p) => p.key === planForPrice(sub.items.data[0]?.price.id));
  if (!plan || plan.minMonths <= 1 || !BILLING_STATUSES.includes(sub.status)) return null;
  const stripe = getStripe();
  let minEnd = Number(sub.metadata?.min_term_end) || 0;
  let current = sub;
  if (!minEnd) {
    minEnd = minTermEnd(sub.start_date, plan.minMonths);
    current = await stripe.subscriptions.update(sub.id, { metadata: { min_term_end: String(minEnd) } });
  }
  const requestedEnd = current.cancel_at ?? (current.cancel_at_period_end ? current.current_period_end : null);
  if (requestedEnd && requestedEnd < minEnd) {
    current = await stripe.subscriptions.update(sub.id, { cancel_at_period_end: false, cancel_at: minEnd, proration_behavior: 'none' });
  }
  return current === sub ? null : current;
}

/** Bei verzögerten Zahlarten kann Stripe vor der ersten bezahlten Rechnung bereits active melden. */
export function accessStatus(sub: Stripe.Subscription, invoice: Stripe.Invoice | null): Stripe.Subscription.Status {
  if (sub.status === 'active' && (!invoice || (invoice.billing_reason === 'subscription_create' && invoice.status !== 'paid'))) return 'incomplete';
  return sub.status;
}

/** Abo aus Stripe in die Datenbank übernehmen. Der Mail-Rhythmus (frequency) gehört dem Nutzer: Ein neues Abo
 *  startet täglich, danach bleibt, was er eingestellt hat. */
export async function syncSubscription(input: Stripe.Subscription, userIdHint?: string | null) {
  const service = createServiceClient();
  const stripe = getStripe();
  const customerId = typeof input.customer === 'string' ? input.customer : input.customer.id;
  // Aktualisieren statt einen gelöschten Nutzer oder einen fremden Kunden aus Metadaten neu anzulegen.
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: before, error: readError } = await service.from('subscriptions')
      .select('user_id, stripe_subscription_id, frequency, status, updated_at, comp').eq('stripe_customer_id', customerId).maybeSingle();
    if (readError) throw readError;
    if (!before) {
      if (['canceled', 'incomplete_expired'].includes(input.status)) return null;
      throw new Error('Stripe-Kunde nicht in Stellen-Scan zugeordnet');
    }
    if ((userIdHint && before.user_id !== userIdHint) || (input.metadata?.user_id && before.user_id !== input.metadata.user_id)) throw new Error('Stripe-Nutzerzuordnung stimmt nicht');
    if (before.comp && !BILLING_STATUSES.includes(input.status)) return null;

    // Webhooks kommen nicht zwingend in Reihenfolge: immer den aktuellen Stand über die festgelegte API-Version lesen.
    const fresh = await stripe.subscriptions.retrieve(input.id, { expand: ['latest_invoice'] });
    if (before.stripe_subscription_id && before.stripe_subscription_id !== fresh.id) {
      const current = await stripe.subscriptions.retrieve(before.stripe_subscription_id);
      if (current.created >= fresh.created || !BILLING_STATUSES.includes(fresh.status)) return null;
      if (BILLING_STATUSES.includes(current.status)) throw new Error('Mehrere laufende Stripe-Abos für einen Nutzer');
    }
    const invoice = typeof fresh.latest_invoice === 'object' ? fresh.latest_invoice : null;
    const status = accessStatus(fresh, invoice);
    const sub = (await enforceMinTerm(fresh)) ?? fresh;
    const priceId = sub.items.data[0]?.price.id ?? null;
    const plan = planForPrice(priceId) ?? null;
    if (!plan && BILLING_STATUSES.includes(status)) throw new Error('Unbekannter Stripe-Abopreis');
    const same = before.stripe_subscription_id === sub.id;
    const frequency = same && before.frequency ? before.frequency : DEFAULT_RHYTHM;
    const ends = sub.cancel_at ?? (sub.cancel_at_period_end ? sub.current_period_end : null);
    // Optimistische Sperre: ein parallel verarbeiteter Webhook oder Nutzerwechsel darf nicht überschrieben werden.
    const { data: written, error: writeError } = await service.from('subscriptions').update({
      stripe_subscription_id: sub.id, status, price_id: priceId, plan, frequency,
      current_period_end: ends ? new Date(ends * 1000).toISOString() : sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null,
      cancel_at_period_end: Boolean(ends), comp: false,
      updated_at: new Date(Math.max(Date.now(), Date.parse(before.updated_at) + 1)).toISOString(),
    }).eq('user_id', before.user_id).eq('updated_at', before.updated_at).select('user_id').maybeSingle();
    if (writeError) throw writeError;
    if (!written) continue;

    // Auch nach einem fehlgeschlagenen Schreibversuch reparieren; unveränderten Nutzer-Rhythmus nicht verschieben.
    if (ACTIVE_STATUSES.includes(status)) {
      const { data: profile, error } = await service.from('search_profiles').select('frequency, next_scan_at').eq('user_id', before.user_id).maybeSingle();
      if (error) throw error;
      if (profile && (profile.frequency !== frequency || !profile.next_scan_at)) {
        const { error: profileError } = await service.from('search_profiles').update({ frequency, next_scan_at: new Date().toISOString() }).eq('user_id', before.user_id);
        if (profileError) throw profileError;
      }
    }
    return { subscription: sub, status, invoice };
  }
  throw new Error('Stripe-Abgleich kollidiert mit paralleler Aktualisierung; erneut versuchen');
}
