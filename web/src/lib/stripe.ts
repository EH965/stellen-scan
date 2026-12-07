import 'server-only';
import Stripe from 'stripe';

let client: Stripe | null = null;

export function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error('STRIPE_SECRET_KEY fehlt');
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2023-10-16' });
  return client;
}

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
}
