import { notFound } from 'next/navigation';
import JobList from '@/components/dashboard/JobList';
import LockedTeaser from '@/components/dashboard/LockedTeaser';
import MonitorActive from '@/components/dashboard/MonitorActive';
import type { UserPosting } from '@/lib/types';

/** Nur lokal in der Entwicklung: so sieht das Dashboard ohne Abo aus (Beispieldaten, keine Anmeldung). */
export default function PaywallPreview() {
  if (process.env.NODE_ENV !== 'development') notFound();
  const sample: [string, string, string][] = [
    ['UAV Systems Engineer - Propulsion & Actuation (m/f/d)', 'TYTAN Technologies GmbH', 'München'],
    ['Composite Winding & Curing Engineer', 'Blackwave GmbH', 'Ottobrunn'],
    ['Entwicklungsingenieur (m/w/d) Berechnung & Konstruktion', 'ACENTISS GmbH', 'Ottobrunn'],
    ['Mechanical Design Engineer (m/f/d) Robot Product Development', 'Agile Robots SE', 'Wessling'],
    ['Konstruktionsingenieur (m/w/d)', 'Spinner GmbH', 'Feldkirchen-Westerham'],
  ];
  const items: UserPosting[] = sample.map(([title, company, location], i) => ({
    posting_url: `https://example.com/${i}`,
    status: i === 1 ? 'gemerkt' : 'neu',  // ein gemerkter Eintrag zum Ansehen
    match_note: null,
    origin: 'startscan',
    found_at: new Date().toISOString(),
    postings: { url: `https://example.com/${i}`, link_url: null, company, title, location, posted_date: null, first_seen: new Date().toISOString(), employer_id: null, employers: null },
  }));
  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-bold">Deine Stellen</h1>
      <div className="mb-6">
        <MonitorActive employers={141} pages={118} schedule="Unter der Woche um 18 Uhr" nextScanAt={new Date(Date.now() + 5 * 3600e3).toISOString()} running={false} newCount={7} />
      </div>
      <JobList items={items} empty="" locked={40} />
      <h2 className="mb-2 mt-12 text-2xl font-bold">Firmen</h2>
      <LockedTeaser count={126} kind="employers" />
    </main>
  );
}
