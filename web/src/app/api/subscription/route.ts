import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { getStripe, siteUrl } from '@/lib/stripe';
import { planFor, priceIdFor, type Frequency } from '@/lib/plans';
import { createServiceClient } from '@/lib/supabase/service';
import { syncSubscription } from '@/lib/subscriptions';

/** Frequenz eines bestehenden Abos wechseln (anteilige Verrechnung). */
export async function POST(request: NextRequest) {
  const { supabase, user } = await getUser();
  if (!user) return NextResponse.redirect(`${siteUrl()}/login`, 303);
  const form = await request.formData();
  const frequency = String(form.get('frequency') ?? '') as Frequency;
  const price = priceIdFor(frequency);
  const { data: sub } = await supabase.from('subscriptions').select('stripe_subscription_id, price_id, comp').eq('user_id', user.id).maybeSingle();
  if (sub?.comp) {
    // Freizugang ohne Stripe: Frequenz direkt setzen
    if (!planFor(frequency)) return NextResponse.redirect(`${siteUrl()}/dashboard/abo?status=error`, 303);
    const service = createServiceClient();
    await service.from('subscriptions').update({ frequency, updated_at: new Date().toISOString() }).eq('user_id', user.id);
    await service.from('search_profiles').update({ frequency }).eq('user_id', user.id);
    return NextResponse.redirect(`${siteUrl()}/dashboard/abo?status=changed`, 303);
  }
  if (!price || !sub?.stripe_subscription_id) return NextResponse.redirect(`${siteUrl()}/dashboard/abo?status=error`, 303);
  if (sub.price_id === price) return NextResponse.redirect(`${siteUrl()}/dashboard/abo`, 303);

  try {
    const stripe = getStripe();
    const current = await stripe.subscriptions.retrieve(sub.stripe_subscription_id);
    const updated = await stripe.subscriptions.update(current.id, {
      items: [{ id: current.items.data[0].id, price }],
      proration_behavior: 'create_prorations',
    });
    await syncSubscription(updated, user.id);
    return NextResponse.redirect(`${siteUrl()}/dashboard/abo?status=changed`, 303);
  } catch (err) {
    console.error('Wechsel fehlgeschlagen', err);
    return NextResponse.redirect(`${siteUrl()}/dashboard/abo?status=error`, 303);
  }
}
