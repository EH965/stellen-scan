import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { getStripe } from '@/lib/stripe';
import { syncSubscription } from '@/lib/subscriptions';
import { sendMail } from '@/lib/mail';
import { contractConfirmation } from '@/lib/contract-text';
import { planFor, planForPrice } from '@/lib/plans';
import { LEGAL } from '@/lib/legal';

export async function POST(request: NextRequest) {
  const signature = request.headers.get('stripe-signature');
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature || !secret) return NextResponse.json({ error: 'Signatur oder Secret fehlt' }, { status: 400 });

  const stripe = getStripe();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: 'Ungültige Signatur' }, { status: 400 });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        // Auch asynchrone Zahlungsmethoden enden zunächst mit completed, aber noch ohne Zahlung.
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === 'subscription' && session.subscription) {
          const sub = await stripe.subscriptions.retrieve(String(session.subscription));
          const result = await syncSubscription(sub, session.client_reference_id);
          if (result && (session.payment_status === 'paid' || session.payment_status === 'no_payment_required')) await confirmContract(result.subscription, session.customer_details?.email ?? session.customer_email);
        }
        break;
      }
      case 'checkout.session.async_payment_succeeded':
      case 'checkout.session.async_payment_failed': {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === 'subscription' && session.subscription) {
          const sub = await stripe.subscriptions.retrieve(String(session.subscription));
          const result = await syncSubscription(sub, session.client_reference_id);
          if (result && event.type === 'checkout.session.async_payment_succeeded') await confirmContract(result.subscription, session.customer_details?.email ?? session.customer_email);
        }
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const result = await syncSubscription(event.data.object as Stripe.Subscription);
        if (result?.invoice?.billing_reason === 'subscription_create' && result.invoice.status === 'paid') await confirmContract(result.subscription, result.invoice.customer_email);
        break;
      }
      case 'invoice.paid':
      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice & { parent?: { subscription_details?: { subscription?: string } } };
        const subscription = invoice.subscription ?? invoice.parent?.subscription_details?.subscription;
        if (subscription) {
          const sub = await stripe.subscriptions.retrieve(typeof subscription === 'string' ? subscription : subscription.id);
          const result = await syncSubscription(sub);
          if (result && event.type === 'invoice.paid' && invoice.billing_reason === 'subscription_create') await confirmContract(result.subscription, invoice.customer_email);
        }
        break;
      }
    }
  } catch (err) {
    console.error(`Webhook ${event.type} fehlgeschlagen`, err);
    return NextResponse.json({ error: 'Verarbeitung fehlgeschlagen' }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}

/**
 * Vertragsbestätigung mit AGB und Widerrufsbelehrung auf einem dauerhaften Datenträger (§ 312f Abs. 2 BGB).
 * Einmal je Abo: Stripe kann ein Ereignis wiederholt schicken, deshalb merken wir den Versand am Abo.
 */
async function confirmContract(sub: Stripe.Subscription, email?: string | null) {
  if (sub.metadata?.confirmation_sent_at) return;
  if (!sub.metadata?.early_start_consent_at) return; // kein Stellen-Scan-Checkout
  const stripe = getStripe();
  // Parallele Events können beide denselben Status sehen; Resend verhindert doppelte Sendungen.
  const latest = await stripe.subscriptions.retrieve(sub.id);
  if (latest.metadata?.confirmation_sent_at) return;
  const customer = await stripe.customers.retrieve(typeof sub.customer === 'string' ? sub.customer : sub.customer.id);
  const to = email || (!customer.deleted ? customer.email : null);
  if (!to) throw new Error('E-Mail für Vertragsbestätigung fehlt');
  const plan = planFor(planForPrice(sub.items.data[0]?.price?.id));
  const sent = await sendMail({
    to,
    subject: 'Vertragsbestätigung: dein Stellen-Scan Abo',
    replyTo: LEGAL.email || undefined,
    idempotencyKey: `stellen-scan-contract-${sub.id}`,
    text: contractConfirmation({
      plan,
      start: new Date(sub.start_date * 1000),
      consentAt: sub.metadata?.early_start_consent_at ?? null,
      subscriptionId: sub.id,
    }),
  });
  if (!sent) throw new Error('Vertragsbestätigung konnte nicht versendet werden');
  await stripe.subscriptions.update(sub.id, { metadata: { confirmation_sent_at: new Date().toISOString() } });
}
