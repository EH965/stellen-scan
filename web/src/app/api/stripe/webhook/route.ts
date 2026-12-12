import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { getStripe } from '@/lib/stripe';
import { syncSubscription } from '@/lib/subscriptions';
import { sendMail } from '@/lib/mail';
import { contractConfirmation } from '@/lib/contract-text';
import { frequencyForPrice, planFor } from '@/lib/plans';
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
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === 'subscription' && session.subscription) {
          const sub = await stripe.subscriptions.retrieve(String(session.subscription));
          await syncSubscription(sub, session.client_reference_id);
          await confirmContract(session, sub);
        }
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await syncSubscription(event.data.object as Stripe.Subscription);
        break;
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
async function confirmContract(session: Stripe.Checkout.Session, sub: Stripe.Subscription) {
  if (sub.metadata?.confirmation_sent_at) return;
  const to = session.customer_details?.email || session.customer_email;
  if (!to) return;
  const plan = planFor(frequencyForPrice(sub.items.data[0]?.price?.id));
  const sent = await sendMail({
    to,
    subject: 'Vertragsbestätigung: dein Stellen-Scan Abo',
    replyTo: LEGAL.email || undefined,
    text: contractConfirmation({
      plan,
      start: new Date(sub.start_date * 1000),
      consentAt: session.metadata?.early_start_consent_at ?? null,
      subscriptionId: sub.id,
    }),
  });
  if (sent) await getStripe().subscriptions.update(sub.id, { metadata: { confirmation_sent_at: new Date().toISOString() } });
}
