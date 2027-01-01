import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { getStripe, siteUrl } from '@/lib/stripe';
import { BILLING_STATUSES, planFor, priceIdFor } from '@/lib/plans';
import { LEGAL, VAT_NOTE } from '@/lib/legal';

export async function POST(request: NextRequest) {
  const back = (status: string) => NextResponse.redirect(`${siteUrl()}/dashboard/abo?status=${status}`, 303);
  const { user } = await getUser();
  if (!user) return NextResponse.redirect(`${siteUrl()}/login?next=/dashboard/abo`, 303);

  const form = await request.formData();
  const plan = planFor(String(form.get('plan') ?? ''));
  // Ausdrückliches Verlangen des sofortigen Beginns samt Kenntnis der Wertersatzpflicht (§ 356 Abs. 4, § 357a Abs. 2 BGB)
  if (form.get('consent') !== 'on') return back('consent');
  const consentAt = new Date().toISOString();

  const price = plan && plan.key !== 'free' ? priceIdFor(plan.key) : undefined;
  if (!price) return back('error');

  try {
    const stripe = getStripe();
    const service = createServiceClient();
    const { data: existing, error: readError } = await service.from('subscriptions').select('stripe_customer_id, status, comp').eq('user_id', user.id).maybeSingle();
    if (readError) throw readError;
    if (existing && (existing.comp || BILLING_STATUSES.includes(existing.status))) return back('existing');
    const stripePrice = await stripe.prices.retrieve(price);
    const expected = plan!.key === 'quartal' ? 890 : 1490;
    if (!stripePrice.active || stripePrice.currency !== 'eur' || stripePrice.unit_amount !== expected || stripePrice.recurring?.interval !== 'month' || stripePrice.recurring.interval_count !== 1) {
      throw new Error('Stripe-Preis stimmt nicht mit dem angezeigten Abo überein');
    }

    let customerId = existing?.stripe_customer_id as string | undefined;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: { user_id: user.id },
        // Pflichthinweis auf jeder Rechnung (Kleinunternehmer)
        ...(VAT_NOTE && LEGAL.smallBusiness ? { invoice_settings: { footer: VAT_NOTE } } : {}),
      }, { idempotencyKey: `stellen-scan-customer-${user.id}` });
      customerId = customer.id;
      const { error } = existing
        ? await service.from('subscriptions').update({ stripe_customer_id: customerId }).eq('user_id', user.id).is('stripe_customer_id', null)
        : await service.from('subscriptions').upsert({ user_id: user.id, stripe_customer_id: customerId, status: 'none' }, { onConflict: 'user_id', ignoreDuplicates: true });
      if (error) throw error;
      const { data: saved, error: savedError } = await service.from('subscriptions').select('stripe_customer_id, status, comp').eq('user_id', user.id).single();
      if (savedError || !saved?.stripe_customer_id) throw savedError ?? new Error('Stripe-Kunde nicht gespeichert');
      customerId = saved.stripe_customer_id;
      if (saved.comp || BILLING_STATUSES.includes(saved.status)) return back('existing');
    }

    // Ein Kunde darf nicht parallel mehrere Verträge abschließen. Auch vor dem Webhook direkt bei Stripe prüfen.
    const subscriptions = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100 });
    if (subscriptions.data.some(s => BILLING_STATUSES.includes(s.status))) return back('existing');
    const sessions = await stripe.checkout.sessions.list({ customer: customerId, limit: 100 });
    const latest = sessions.data.find(s => s.mode === 'subscription');
    const openSessions = sessions.data.filter(s => s.mode === 'subscription' && s.status === 'open');
    const reusable = openSessions.find(s => s.metadata?.price_id === price && s.url);
    for (const open of openSessions) {
      if (open.id === reusable?.id) continue;
      // Bei einem Tarifwechsel darf der alte Link nicht mehr zahlbar sein.
      await stripe.checkout.sessions.expire(open.id);
    }
    const refreshed = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100 });
    if (refreshed.data.some(s => BILLING_STATUSES.includes(s.status))) return back('existing');
    if (reusable?.url) return NextResponse.redirect(reusable.url, 303);

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      client_reference_id: user.id,
      line_items: [{ price, quantity: 1 }],
      subscription_data: { metadata: { user_id: user.id, early_start_consent_at: consentAt } },
      metadata: { user_id: user.id, early_start_consent_at: consentAt, price_id: price },
      custom_text: { submit: { message: `${plan!.minMonths > 1 ? `${plan!.price} pro Monat, monatlich abgebucht. Mindestlaufzeit ${plan!.minMonths} Monate, danach verlängert es sich monatlich und ist jederzeit zum Monatsende kündbar.` : `${plan!.price} pro Monat. Laufzeit ein Monat, verlängert sich automatisch, jederzeit zum Monatsende kündbar.`} Du hast verlangt, dass das Abo sofort beginnt; bei einem Widerruf innerhalb von 14 Tagen zahlst du anteilig für die erbrachte Zeit.` } },
      allow_promotion_codes: true,
      billing_address_collection: 'auto',
      locale: 'de',
      success_url: `${siteUrl()}/dashboard/abo?status=success`,
      cancel_url: `${siteUrl()}/dashboard/abo?status=cancelled`,
    }, { idempotencyKey: `stellen-scan-checkout-${customerId}-${latest?.id ?? 'first'}` });
    if (!session.url) throw new Error('Checkout-Link fehlt');
    return NextResponse.redirect(session.url, 303);
  } catch (err) {
    console.error('Checkout fehlgeschlagen', err);
    return back('error');
  }
}
