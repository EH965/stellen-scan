import 'server-only';
import type Stripe from 'stripe';
import { createServiceClient } from '@/lib/supabase/service';
import { frequencyForPrice, ACTIVE_STATUSES } from '@/lib/plans';

/** Abo aus Stripe in die Datenbank übernehmen und die Frequenz im Suchprofil setzen. */
export async function syncSubscription(sub: Stripe.Subscription, userIdHint?: string | null) {
  const service = createServiceClient();
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  let userId = userIdHint || (sub.metadata?.user_id as string | undefined);
  if (!userId) {
    const { data } = await service.from('subscriptions').select('user_id').eq('stripe_customer_id', customerId).maybeSingle();
    userId = data?.user_id;
  }
  if (!userId) throw new Error(`Kein Nutzer zu Stripe-Kunde ${customerId}`);

  const priceId = sub.items.data[0]?.price.id ?? null;
  const frequency = frequencyForPrice(priceId) ?? null;
  await service.from('subscriptions').upsert(
    {
      user_id: userId,
      stripe_customer_id: customerId,
      stripe_subscription_id: sub.id,
      status: sub.status,
      price_id: priceId,
      frequency,
      current_period_end: sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null,
      cancel_at_period_end: sub.cancel_at_period_end,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );

  if (frequency && ACTIVE_STATUSES.includes(sub.status)) {
    const { data: profile } = await service.from('search_profiles').select('next_scan_at').eq('user_id', userId).maybeSingle();
    await service
      .from('search_profiles')
      .update({ frequency, ...(profile && !profile.next_scan_at ? { next_scan_at: new Date().toISOString() } : {}) })
      .eq('user_id', userId);
  }
}
