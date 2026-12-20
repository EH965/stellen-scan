import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { getStripe, siteUrl } from '@/lib/stripe';
import { planFor, priceIdFor } from '@/lib/plans';
import { createServiceClient } from '@/lib/supabase/service';
import { minTermEnd, syncSubscription } from '@/lib/subscriptions';

/** Zwischen "3 Monate" und "Monatlich" wechseln (anteilige Verrechnung). Wer ins 3-Monats-Abo wechselt, beginnt
 *  dessen Mindestlaufzeit ab heute; wer zu "Monatlich" wechselt, zahlt mehr und kann monatlich kündigen. */
export async function POST(request: NextRequest) {
  const { supabase, user } = await getUser();
  if (!user) return NextResponse.redirect(`${siteUrl()}/login`, 303);
  const back = (status: string) => NextResponse.redirect(`${siteUrl()}/dashboard/abo${status ? `?status=${status}` : ''}`, 303);
  const form = await request.formData();
  const plan = planFor(String(form.get('plan') ?? ''));
  if (!plan || plan.key === 'free') return back('error');
  const { data: sub } = await supabase.from('subscriptions').select('stripe_subscription_id, price_id, plan, comp').eq('user_id', user.id).maybeSingle();
  if (sub?.comp) {
    // Freizugang ohne Stripe: Abo direkt setzen
    await createServiceClient().from('subscriptions').update({ plan: plan.key, updated_at: new Date().toISOString() }).eq('user_id', user.id);
    return back('changed');
  }
  const price = priceIdFor(plan.key);
  if (!price || !sub?.stripe_subscription_id) return back('error');
  if (sub.price_id === price) return back('');

  try {
    const stripe = getStripe();
    const current = await stripe.subscriptions.retrieve(sub.stripe_subscription_id);
    const minEnd = plan.minMonths > 1 ? String(minTermEnd(Math.floor(Date.now() / 1000), plan.minMonths)) : '';
    const updated = await stripe.subscriptions.update(current.id, {
      items: [{ id: current.items.data[0].id, price }],
      proration_behavior: 'create_prorations',
      metadata: { min_term_end: minEnd },
    });
    await syncSubscription(updated, user.id);
    return back('changed');
  } catch (err) {
    console.error('Wechsel fehlgeschlagen', err);
    return back('error');
  }
}
