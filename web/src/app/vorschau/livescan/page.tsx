import { notFound } from 'next/navigation';
import LiveScan from '@/components/dashboard/LiveScan';
import type { CompanyRow, Scan, UserPosting } from '@/lib/types';

/** Nur lokal in der Entwicklung: der Startscan in der Stellen-Phase ohne Abo (Beispieldaten, keine Anmeldung). */
export default async function LiveScanPreview({ searchParams }: { searchParams: Promise<{ status?: string; read?: string }> }) {
  if (process.env.NODE_ENV !== 'development') notFound();
  const q = await searchParams;  // ?status=running&read=118 zeigt den laufenden Scan
  const now = new Date().toISOString();
  const scan: Scan = {
    id: 'vorschau', kind: 'start', status: q.status === 'running' ? 'running' : 'done', step: 3, employers_found: 141, pages_read: Number(q.read) || 64, pages_total: 118,
    postings_found: 37, error: null, phase: 'Karriereseiten werden gelesen', created_at: now, finished_at: null,
  };
  const firms: [string, string][] = [['Airbus', 'Taufkirchen'], ['Blackwave GmbH', 'Ottobrunn'], ['ACENTISS GmbH', 'Ottobrunn']];
  const rows: CompanyRow[] = firms.map(([name, city], i) => ({
    employer_id: `e${i}`, origin: 'scan', active: true, distance_km: 4 + i, careers_url: 'https://example.com',
    careers_status: 'ok', careers_note: null, found_via: 'top', created_at: now,
    employers: { name, city, website: null, logo_url: null },
  }));
  const sample: [string, string, string, string | null][] = [
    ['UAV Systems Engineer - Propulsion & Actuation (m/f/d)', 'TYTAN Technologies GmbH', 'München', new Date(Date.parse(now) - 86400e3).toISOString().slice(0, 10)],
    ['Composite Winding & Curing Engineer', 'Blackwave GmbH', 'Ottobrunn', null],
    ['Entwicklungsingenieur (m/w/d) Berechnung & Konstruktion', 'ACENTISS GmbH', 'Ottobrunn', new Date(Date.parse(now) - 4 * 86400e3).toISOString().slice(0, 10)],
    ['Konstruktionsingenieur (m/w/d)', 'Spinner GmbH', 'Feldkirchen-Westerham', '2026-10-20'],
  ];
  const jobs: UserPosting[] = sample.map(([title, company, location, posted], i) => ({
    posting_url: `https://example.com/${i}`, status: 'neu', match_note: null, origin: 'startscan', found_at: now,
    postings: { url: `https://example.com/${i}`, link_url: null, company, title, location, posted_date: posted, first_seen: now, employer_id: null, employers: null },
  }));
  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <LiveScan initialScan={scan} initialRows={rows} initialJobs={jobs} initialLocked={27} initialLockedEmployers={138} />
    </main>
  );
}
