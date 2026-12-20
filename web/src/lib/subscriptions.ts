import 'server-only';
import type Stripe from 'stripe';
import { createServiceClient } from '@/lib/supabase/service';
import { getStripe } from '@/lib/stripe';
import { ACTIVE_STATUSES, DEFAULT_RHYTHM, PLANS, planForPrice } from '@/lib/plans';

/** Ende der Mindestlaufzeit (Unix-Sekunden): Beginn plus `months` Monate. */
export function minTermEnd(start: number, months: number): number {
  const d = new Date(start * 1000);
  d.setUTCMonth(d.getUTCMonth() + months);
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
  if (!plan || plan.minMonths <= 1 || !ACTIVE_STATUSES.includes(sub.status)) return null;
  const stripe = getStripe();
  let minEnd = Number(sub.metadata?.min_term_end) || 0;
  let current = sub;
  if (!minEnd) {
    minEnd = minTermEnd(sub.start_date, plan.minMonths);
    current = await stripe.subscriptions.update(sub.id, { metadata: { min_term_end: String(minEnd) } });
  }
  if (current.cancel_at_period_end && current.current_period_end < minEnd) {
    current = await stripe.subscriptions.update(sub.id, { cancel_at_period_end: false, cancel_at: minEnd, proration_behavior: 'none' });
  }
  return current === sub ? null : current;
}

/** Abo aus Stripe in die Datenbank übernehmen. Der Mail-Rhythmus (frequency) gehört dem Nutzer: Ein neues Abo
 *  startet täglich, danach bleibt, was er eingestellt hat. */
export async function syncSubscription(input: Stripe.Subscription, userIdHint?: string | null) {
  const service = createServiceClient();
  const sub = (await enforceMinTerm(input)) ?? input;
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  let userId = userIdHint || (sub.metadata?.user_id as string | undefined);
  if (!userId) {
    const { data } = await service.from('subscriptions').select('user_id').eq('stripe_customer_id', customerId).maybeSingle();
    userId = data?.user_id;
  }
  if (!userId) throw new Error(`Kein Nutzer zu Stripe-Kunde ${customerId}`);

  const priceId = sub.items.data[0]?.price.id ?? null;
  const plan = planForPrice(priceId) ?? null;
  const { data: before } = await service.from('subscriptions').select('stripe_subscription_id, frequency').eq('user_id', userId).maybeSingle();
  const same = before?.stripe_subscription_id === sub.id && before?.frequency;
  const frequency = same ? before.frequency : DEFAULT_RHYTHM;
  // Kündigung zu einem festen Datum (Mindestlaufzeit): im Dashboard wie "endet am" behandeln
  const ends = sub.cancel_at ?? (sub.cancel_at_period_end ? sub.current_period_end : null);
  await service.from('subscriptions').upsert(
    {
      user_id: userId,
      stripe_customer_id: customerId,
      stripe_subscription_id: sub.id,
      status: sub.status,
      price_id: priceId,
      plan,
      frequency,
      current_period_end: ends ? new Date(ends * 1000).toISOString() : sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null,
      cancel_at_period_end: Boolean(ends),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );

  if (!same && ACTIVE_STATUSES.includes(sub.status)) {
    const { data: profile } = await service.from('search_profiles').select('next_scan_at').eq('user_id', userId).maybeSingle();
    await service
      .from('search_profiles')
      .update({ frequency, ...(profile && !profile.next_scan_at ? { next_scan_at: new Date().toISOString() } : {}) })
      .eq('user_id', userId);
  }
}
