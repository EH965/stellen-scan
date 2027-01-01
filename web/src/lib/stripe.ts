import 'server-only';
import Stripe from 'stripe';

let client: Stripe | null = null;

export function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error('STRIPE_SECRET_KEY fehlt');
  if ((process.env.NODE_ENV !== 'production' || process.env.VERCEL_ENV === 'preview') && /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY)) {
    throw new Error('Live-Stripe-Schlüssel in einer Testumgebung gesperrt');
  }
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2023-10-16' });
  return client;
}

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
}
