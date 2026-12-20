import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { getStripe, siteUrl } from '@/lib/stripe';
import { ACTIVE_STATUSES, DEFAULT_RHYTHM, planFor, priceIdFor } from '@/lib/plans';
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

  // Nur lokal zum Testen, solange Stripe nicht eingerichtet ist: Abo ohne Zahlung als Freizugang freischalten und
  // die erste Prüfung gleich fällig machen. In Produktion (oder sobald ein Stripe-Schlüssel da ist) nie.
  if (process.env.NODE_ENV === 'development' && !process.env.STRIPE_SECRET_KEY) {
    if (!plan) return back('error');
    const service = createServiceClient();
    const t = new Date();
    const { error } = await service.from('subscriptions').upsert(
      { user_id: user.id, status: 'active', comp: true, plan: plan.key, frequency: DEFAULT_RHYTHM, current_period_end: new Date(t.getTime() + 30 * 86_400_000).toISOString(), updated_at: t.toISOString() },
      { onConflict: 'user_id' },
    );
    if (error) {
      console.error('Testabo fehlgeschlagen', error.message);
      return back('error');
    }
    await service.from('search_profiles').update({ frequency: DEFAULT_RHYTHM, next_scan_at: t.toISOString() }).eq('user_id', user.id);
    return back('success');
  }

  const price = plan && plan.key !== 'free' ? priceIdFor(plan.key) : undefined;
  if (!price) return back('error');

  try {
    const stripe = getStripe();
    const service = createServiceClient();
    const { data: existing } = await service.from('subscriptions').select('stripe_customer_id, status').eq('user_id', user.id).maybeSingle();
    if (existing && ACTIVE_STATUSES.includes(existing.status)) return NextResponse.redirect(`${siteUrl()}/dashboard/abo`, 303);

    let customerId = existing?.stripe_customer_id as string | undefined;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: { user_id: user.id },
        // Pflichthinweis auf jeder Rechnung (Kleinunternehmer)
        ...(VAT_NOTE && LEGAL.smallBusiness ? { invoice_settings: { footer: VAT_NOTE } } : {}),
      });
      customerId = customer.id;
      await service.from('subscriptions').upsert({ user_id: user.id, stripe_customer_id: customerId, status: 'none' }, { onConflict: 'user_id' });
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      client_reference_id: user.id,
      line_items: [{ price, quantity: 1 }],
      subscription_data: { metadata: { user_id: user.id, early_start_consent_at: consentAt } },
      metadata: { user_id: user.id, early_start_consent_at: consentAt },
      custom_text: { submit: { message: `${plan!.minMonths > 1 ? `${plan!.price} pro Monat, monatlich abgebucht. Mindestlaufzeit ${plan!.minMonths} Monate, danach verlängert es sich monatlich und ist jederzeit zum Monatsende kündbar.` : `${plan!.price} pro Monat. Laufzeit ein Monat, verlängert sich automatisch, jederzeit zum Monatsende kündbar.`} Du hast verlangt, dass das Abo sofort beginnt; bei einem Widerruf innerhalb von 14 Tagen zahlst du anteilig für die erbrachte Zeit.` } },
      allow_promotion_codes: true,
      billing_address_collection: 'auto',
      locale: 'de',
      success_url: `${siteUrl()}/dashboard/abo?status=success`,
      cancel_url: `${siteUrl()}/dashboard/abo?status=cancelled`,
    });
    return NextResponse.redirect(session.url!, 303);
  } catch (err) {
    console.error('Checkout fehlgeschlagen', err);
    return back('error');
  }
}
