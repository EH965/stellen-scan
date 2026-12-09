import { notFound } from 'next/navigation';
import MonitorActive from '@/components/dashboard/MonitorActive';
import MonitorCta from '@/components/dashboard/MonitorCta';
import CompanySummary from '@/components/dashboard/CompanySummary';
import ScanStatus from '@/components/dashboard/ScanStatus';
import FrequencyPicker from '@/components/dashboard/FrequencyPicker';
import type { Scan } from '@/lib/types';

/** Nur lokal in der Entwicklung: Karten des Dashboards mit Beispieldaten, ohne Anmeldung. */
export default function DashboardCardsPreview() {
  if (process.env.NODE_ENV !== 'development') notFound();
  const now = '2026-12-09T17:04:00Z';  // feste Zeiten: Vorschau rendert ohne Uhr
  const next = '2026-12-10T17:00:00Z';
  const base: Scan = { id: 'x', kind: 'regular', status: 'done', step: 5, employers_found: 213, pages_read: 213, pages_total: 213,
    postings_found: 3, error: null, phase: null, created_at: now, finished_at: now };
  const running: Scan = { ...base, kind: 'start', status: 'running', step: 3, pages_read: 80, pages_total: 190, postings_found: 0, finished_at: null };
  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10">
      <MonitorActive employers={213} pages={173} schedule="Unter der Woche um 18 Uhr" nextScanAt={next} running={false} newCount={3} />
      <MonitorCta employers={213} pages={173} href="/dashboard/abo" />
      <div className="grid gap-6 sm:grid-cols-3">
        <CompanySummary total={213} withPage={173} without={38} />
        <ScanStatus scan={base} nextScanAt={next} />
        <ScanStatus scan={running} />
      </div>
      <div className="card sm:p-7"><FrequencyPicker current="daily" legend="Wie oft sollen wir für dich prüfen?" /></div>
    </main>
  );
}
