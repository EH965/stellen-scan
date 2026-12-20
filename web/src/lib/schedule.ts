import type { Frequency } from '@/lib/plans';

/** Prüftage je Mail-Rhythmus (0 = Sonntag, wie Date.getUTCDay), gleich wie SCAN_DAYS in scan/saas.py. */
const SCAN_DAYS: Record<Frequency, number[]> = { daily: [1, 2, 3, 4, 5], every3: [2, 5], weekly: [5] };
const SCAN_HOUR = 18;

/** Abstand der deutschen Zeit zu UTC in Stunden an einem Zeitpunkt (1 oder 2). */
function berlinOffset(at: Date): number {
  const local = new Date(at.toLocaleString('en-US', { timeZone: 'Europe/Berlin' }));
  const utc = new Date(at.toLocaleString('en-US', { timeZone: 'UTC' }));
  return Math.round((local.getTime() - utc.getTime()) / 3_600_000);
}

/** Nächster Prüftermin um 18 Uhr deutscher Zeit an einem Tag des Rhythmus, frühestens eine Stunde nach `after`
 *  (wie next_scan_at in scan/saas.py). */
export function nextScanAt(frequency: Frequency, after = new Date()): Date {
  const days = SCAN_DAYS[frequency] ?? SCAN_DAYS.daily;
  for (let i = 0; i < 9; i++) {
    const local = new Date(after.getTime() + berlinOffset(after) * 3_600_000 + i * 86_400_000);
    if (!days.includes(local.getUTCDay())) continue;
    const guess = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), SCAN_HOUR);
    const at = new Date(guess - berlinOffset(new Date(guess - 3_600_000)) * 3_600_000);
    if (at.getTime() > after.getTime() + 3_600_000) return at;
  }
  return new Date(after.getTime() + 7 * 86_400_000);
}
