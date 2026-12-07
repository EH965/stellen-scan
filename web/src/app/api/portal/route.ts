import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { getStripe, siteUrl } from '@/lib/stripe';

export async function POST() {
  const { supabase, user } = await getUser();
  if (!user) return NextResponse.redirect(`${siteUrl()}/login`, 303);
  const { data: sub } = await supabase.from('subscriptions').select('stripe_customer_id').eq('user_id', user.id).maybeSingle();
  if (!sub?.stripe_customer_id) return NextResponse.redirect(`${siteUrl()}/dashboard/abo`, 303);
  try {
    const session = await getStripe().billingPortal.sessions.create({ customer: sub.stripe_customer_id, return_url: `${siteUrl()}/dashboard/abo` });
    return NextResponse.redirect(session.url, 303);
  } catch (err) {
    console.error('Kundenportal fehlgeschlagen', err);
    return NextResponse.redirect(`${siteUrl()}/dashboard/abo?status=error`, 303);
  }
}
