/**
 * Bedingungen des Partnerprogramms an einer Stelle. Seite, Rechner und FAQ lesen nur von hier.
 *
 * model 'provision' (aktiv seit 2026-12-20): Creator geben ihren Code weiter, Kunden bekommen DISCOUNT Rabatt auf die
 * ersten COMMISSION_MONTHS Monate, Creator bekommen COMMISSION von dem, was diese Kunden in der Zeit zahlen.
 * model 'video' (vorbereitet, falls umgestellt wird): festes Honorar pro Video plus Bonus je volle 10.000 Aufrufe.
 * Umstellen: MODEL ändern und die Beträge in VIDEO prüfen; Texte und Rechner passen sich an.
 */
import { PLANS } from '@/lib/plans';

export type PayModel = 'provision' | 'video';
export const MODEL: PayModel = 'provision';

export const COMMISSION = 0.5;          // Anteil an den Zahlungen geworbener Kunden
export const COMMISSION_MONTHS = 3;     // so viele Monate ab Abschluss zählen
export const DISCOUNT = 0.1;            // Rabatt für Kunden mit Creator-Code, gleiche Monate
export const MIN_PAYOUT = 25;           // Auszahlung ab diesem Guthaben in Euro
export const DEFAULT_CONVERSION = 0.05; // Rechner: Anteil der Besucher über den Code, die ein Abo abschließen
export const DEFAULT_CLICK_RATE = 0.02; // Rechner: Anteil der Zuschauer, die sich Stellen-Scan ansehen

export const VIDEO = { perVideo: 10, bonusPer10k: 5 };

/** Monatspreis in Euro aus dem Preistext ("8,90 €"). */
function euros(price: string): number {
  return Number(price.replace(/[^\d,]/g, '').replace(',', '.'));
}

/** Monatspreis des empfohlenen Abos (3 Monate), danach rechnet der Rechner: vorsichtig, weil es das günstigere ist. */
export const BASE_PRICE = euros((PLANS.find((p) => p.featured) ?? PLANS[0]).price);

/** Provision pro geworbenem Kunden im empfohlenen Abo, mit Rabatt: 8,90 € × 0,9 × 3 × 50 % ≈ 12,02 €. */
export const PER_CUSTOMER = Math.round(BASE_PRICE * (1 - DISCOUNT) * COMMISSION_MONTHS * COMMISSION * 100) / 100;

export const pct = (x: number) => `${Math.round(x * 100)}\u00a0%`;
export const eur = (x: number, digits = 2) =>
  x.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits });
