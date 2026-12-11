export type Frequency = 'daily' | 'every3' | 'weekly';

export type Plan = {
  frequency: Frequency;
  name: string;
  audience: string;
  price: string;
  schedule: string;
  employerLimit: number | null;
  features: string[];
  featured?: boolean;
};

// Preise sind Platzhalter: vor dem Start festlegen und in Stripe gleich anlegen.
export const PLANS: Plan[] = [
  {
    frequency: 'weekly',
    name: 'Wöchentlich',
    audience: 'Für den ruhigen Überblick',
    price: '4,90 €',
    schedule: 'Freitags um 18 Uhr',
    employerLimit: null,
    features: ['Unbegrenzt viele Firmen', 'Eine Mail pro Woche, nur bei Neuem', 'Eigene Firmen hinzufügen'],
  },
  {
    frequency: 'every3',
    name: 'Zweimal pro Woche',
    audience: 'Für die aktive Suche',
    price: '7,90 €',
    schedule: 'Dienstags und freitags um 18 Uhr',
    employerLimit: null,
    features: ['Unbegrenzt viele Firmen', 'Mail dienstags und freitags, nur bei Neuem', 'Eigene Firmen hinzufügen'],
    featured: true,
  },
  {
    frequency: 'daily',
    name: 'Täglich',
    audience: 'Für die heiße Phase der Suche',
    price: '12,90 €',
    schedule: 'Unter der Woche um 18 Uhr',
    employerLimit: null,
    features: ['Unbegrenzt viele Firmen', 'Mail unter der Woche, nur bei Neuem', 'Eigene Firmen hinzufügen'],
  },
];

export function planFor(frequency: string | null | undefined): Plan | undefined {
  return PLANS.find((p) => p.frequency === frequency);
}

export function priceIdFor(frequency: Frequency): string | undefined {
  return {
    daily: process.env.STRIPE_PRICE_DAILY,
    every3: process.env.STRIPE_PRICE_EVERY3,
    weekly: process.env.STRIPE_PRICE_WEEKLY,
  }[frequency];
}

export function frequencyForPrice(priceId: string | null | undefined): Frequency | undefined {
  if (!priceId) return undefined;
  if (priceId === process.env.STRIPE_PRICE_DAILY) return 'daily';
  if (priceId === process.env.STRIPE_PRICE_EVERY3) return 'every3';
  if (priceId === process.env.STRIPE_PRICE_WEEKLY) return 'weekly';
  return undefined;
}

export const ACTIVE_STATUSES = ['active', 'trialing', 'past_due'];
