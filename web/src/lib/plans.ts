/** Mail-Rhythmus (Schlüssel aus alter Zeit, so liest ihn auch der Scanner): täglich, zweimal oder einmal pro Woche. */
export type Frequency = 'daily' | 'every3' | 'weekly';

/** Bezahlte Abos: "quartal" = 8,90 € im Monat, die ersten 3 Monate fest; "monat" = 14,90 €, monatlich kündbar. */
export type PlanKey = 'quartal' | 'monat';

export type Plan = {
  key: PlanKey | 'free';
  name: string;
  audience: string;
  price: string;
  /** Laufzeit in einem Satz (Preiskarten, Abo-Seite) */
  term: string;
  /** Mindestlaufzeit in Monaten (1 = monatlich kündbar) */
  minMonths: number;
  schedule: string;
  employerLimit: number | null;
  features: string[];
  /** KI-Anschreiben je Kalendermonat ("Mit KI bewerben"); 0 = nicht enthalten. */
  letters: number;
  featured?: boolean;
  /** kurzer Hinweis neben dem Preis, z. B. die Ersparnis */
  note?: string;
};

/** Mail-Rhythmen, die Abonnenten wählen können; ohne Abo gilt "weekly" (freitags). */
export const RHYTHMS: { key: Frequency; name: string; schedule: string }[] = [
  { key: 'daily', name: 'Täglich', schedule: 'Montag bis Freitag um 18 Uhr' },
  { key: 'every3', name: 'Zweimal pro Woche', schedule: 'Dienstags und freitags um 18 Uhr' },
  { key: 'weekly', name: 'Einmal pro Woche', schedule: 'Freitags um 18 Uhr' },
];

/** Rhythmus eines neuen Abos, bis der Nutzer etwas anderes einstellt. */
export const DEFAULT_RHYTHM: Frequency = 'daily';

export function rhythmFor(frequency: string | null | undefined) {
  return RHYTHMS.find((r) => r.key === frequency);
}

/**
 * Kostenlos: hat jeder ab der Registrierung, ohne Abschluss. Startscan mit 10 Stellen und 15 Firmen (Rest gesperrt),
 * freitags eine Mail mit neuen Stellen (Rhythmus "weekly").
 */
export const FREE_PLAN: Plan = {
  key: 'free',
  name: 'Kostenlos',
  audience: 'Für den Einstieg',
  price: '0 €',
  term: 'Ohne Zahlungsdaten.',
  minMonths: 0,
  schedule: 'Freitags um 18 Uhr',
  employerLimit: null,
  features: ['10 Stellen und 15 Firmen aus deinem Startscan', 'Freitags eine Mail mit den 3 besten neuen Stellen', 'Eigene Firmen hinzufügen'],
  letters: 0,
};

const PAID_FEATURES = ['Alle Stellen und Firmen', 'Mails täglich, zweimal oder einmal pro Woche, wie du willst', 'Eigene Firmen hinzufügen'];

/** Bezahlte Abos (über Stripe), empfohlenes zuerst. Leistungen gleich, nur Preis und Laufzeit unterscheiden sich. */
export const PLANS: Plan[] = [
  {
    key: 'quartal',
    name: '3 Monate',
    audience: 'Für deine Jobsuche',
    price: '8,90 €',
    term: 'Mindestlaufzeit 3 Monate, danach monatlich kündbar.',
    minMonths: 3,
    schedule: 'Täglich um 18 Uhr, auf Wunsch seltener',
    employerLimit: null,
    features: PAID_FEATURES,
    letters: 50,
    featured: true,
    note: '40 % günstiger',
  },
  {
    key: 'monat',
    name: 'Monatlich',
    audience: 'Flexibel',
    price: '14,90 €',
    term: 'Monatlich kündbar.',
    minMonths: 1,
    schedule: 'Täglich um 18 Uhr, auf Wunsch seltener',
    employerLimit: null,
    features: PAID_FEATURES,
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

/** Bezahltes Abo zu einem Schlüssel (z. B. aus ?plan=); undefined für Unbekanntes. */
export function planFor(key: string | null | undefined): Plan | undefined {
  return PLANS.find((p) => p.key === key);
}

/** Abo eines Nutzers aus seiner Zeile in subscriptions. Freizugang ohne Angabe zählt wie das 3-Monats-Abo. */
export function planOf(sub: { plan?: string | null; comp?: boolean | null } | null | undefined): Plan | undefined {
  if (!sub) return undefined;
  return planFor(sub.plan) ?? (sub.comp ? PLANS[0] : undefined);
}

/** Stripe-Preis eines Abos. */
export function priceIdFor(key: PlanKey): string | undefined {
  return { monat: process.env.STRIPE_PRICE_MONAT, quartal: process.env.STRIPE_PRICE_QUARTAL }[key];
}

export function planForPrice(priceId: string | null | undefined): PlanKey | undefined {
  if (!priceId) return undefined;
  if (priceId === process.env.STRIPE_PRICE_MONAT) return 'monat';
  if (priceId === process.env.STRIPE_PRICE_QUARTAL) return 'quartal';
  return undefined;
}

// Leistungszugang und laufende (auch zahlungsgestörte) Verträge getrennt behandeln.
export const ACTIVE_STATUSES = ['active', 'trialing'];
export const BILLING_STATUSES = [...ACTIVE_STATUSES, 'past_due', 'unpaid', 'incomplete', 'paused'];
