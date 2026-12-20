export type Frequency = 'daily' | 'every3' | 'weekly';

export type Plan = {
  frequency: Frequency;
  name: string;
  audience: string;
  price: string;
  schedule: string;
  employerLimit: number | null;
  features: string[];
  /** KI-Anschreiben je Kalendermonat ("Mit KI bewerben"); 0 = nicht enthalten. */
  letters: number;
  featured?: boolean;
};

/**
 * Kostenlos: hat jeder ab der Registrierung, ohne Abschluss. Startscan, alle Stellen und Firmen im Dashboard,
 * freitags eine Mail mit neuen Stellen. Technisch ist das die Frequenz "weekly" (früher das 4,90-€-Abo).
 */
export const FREE_PLAN: Plan = {
  frequency: 'weekly',
  name: 'Kostenlos',
  audience: 'Für den Einstieg',
  price: '0 €',
  schedule: 'Freitags um 18 Uhr',
  employerLimit: null,
  features: ['Alle Stellen und Firmen aus deinem Startscan', 'Eine Mail pro Woche', 'Eigene Firmen hinzufügen'],
  letters: 0,
};

/** Bezahlte Abos (über Stripe). */
export const PLANS: Plan[] = [
  {
    frequency: 'every3',
    name: 'Zweimal pro Woche',
    audience: 'Für die aktive Suche',
    price: '7,90 €',
    schedule: 'Dienstags und freitags um 18 Uhr',
    employerLimit: null,
    features: ['Alle Stellen und Firmen', 'Mail dienstags und freitags', 'Eigene Firmen hinzufügen'],
    letters: 30,
    featured: true,
  },
  {
    frequency: 'daily',
    name: 'Täglich',
    audience: 'Als Erster bewerben',
    price: '12,90 €',
    schedule: 'Unter der Woche um 18 Uhr',
    employerLimit: null,
    features: ['Alle Stellen und Firmen', 'Mail unter der Woche', 'Eigene Firmen hinzufügen'],
    letters: 50,
  },
];

/** Ohne Abo: so viele KI-Anschreiben zum Ausprobieren, einmalig. */
export const FREE_TRIAL_LETTERS = 1;

/** Alle Stufen zum Anzeigen: kostenlos, dann die Abos. */
export const TIERS: Plan[] = [FREE_PLAN, ...PLANS];

/** Leistungen einer Stufe; mit `letters` auch die KI-Anschreiben (nur, wenn die Funktion öffentlich an ist). */
export function featuresOf(plan: Plan, letters = false): string[] {
  if (!letters) return plan.features;
  if (plan.letters) return [...plan.features, `${plan.letters} KI-Anschreiben im Monat`];
  return [...plan.features, FREE_TRIAL_LETTERS === 1 ? '1 KI-Anschreiben zum Ausprobieren' : `${FREE_TRIAL_LETTERS} KI-Anschreiben zum Ausprobieren`];
}

/** Bezahltes Abo zu einer Frequenz; undefined für "weekly" (kostenlos) und Unbekanntes. */
export function planFor(frequency: string | null | undefined): Plan | undefined {
  return PLANS.find((p) => p.frequency === frequency);
}

/** Stripe-Preis eines bezahlten Abos. Kostenlos hat keinen; das alte Wochen-Abo wird nicht mehr verkauft. */
export function priceIdFor(frequency: Frequency): string | undefined {
  return {
    daily: process.env.STRIPE_PRICE_DAILY,
    every3: process.env.STRIPE_PRICE_EVERY3,
    weekly: undefined,
  }[frequency];
}

export function frequencyForPrice(priceId: string | null | undefined): Frequency | undefined {
  if (!priceId) return undefined;
  if (priceId === process.env.STRIPE_PRICE_DAILY) return 'daily';
  if (priceId === process.env.STRIPE_PRICE_EVERY3) return 'every3';
  if (process.env.STRIPE_PRICE_WEEKLY && priceId === process.env.STRIPE_PRICE_WEEKLY) return 'weekly'; // altes Abo, falls noch eins läuft
  return undefined;
}

export const ACTIVE_STATUSES = ['active', 'trialing', 'past_due'];
