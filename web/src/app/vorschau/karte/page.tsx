import { notFound } from 'next/navigation';
import JobMap from '@/components/dashboard/JobMap';
import type { UserPosting } from '@/lib/types';

/** Nur lokal in der Entwicklung: Kartenansicht mit Beispieldaten, ohne Anmeldung. */
export default function MapPreview() {
  if (process.env.NODE_ENV !== 'development') notFound();
  const tytan = 'cf5d1962-ec2b-4590-9def-86264bc15e66';
  const blackwave = '921af105-cd90-42c3-a0df-df5ea255a550';
  const acentiss = '3cd067ec-1646-4a58-ab4f-28f07bc0202c';
  const agile = '1c488159-6a08-4aed-90ed-cd511d3f7090';
  const spinner = '2bc29d08-cf23-4da7-a5dd-720937164c97';
  const db = '7a9f0fb4-0b01-4973-873e-667495b61c27';
  const airbus = '21aa8ac7-a0d2-4504-b9b7-7902755d0c45';
  const sample: [string, string, string | null, string | null, number | null, number | null][] = [
    ['UAV Systems Engineer - Propulsion & Actuation (m/f/d)', 'TYTAN Technologies GmbH', tytan, '81379 München', 48.106, 11.528],
    ['Composite Winding & Curing Engineer', 'Blackwave GmbH', blackwave, '85521 Ottobrunn', 48.064, 11.665],
    ['Entwicklungsingenieur (m/w/d) Berechnung & Konstruktion', 'ACENTISS GmbH', acentiss, '85521 Ottobrunn', 48.061, 11.671],
    ['Mechanical Design Engineer (m/f/d) Robot Product Development', 'Agile Robots SE', agile, '82234 Weßling', 48.074, 11.251],
    ['Konstruktionsingenieur (m/w/d)', 'Spinner GmbH', spinner, '83620 Feldkirchen-Westerham', 47.906, 11.849],
    ['Systemingenieur Bahntechnik (m/w/d)', 'Deutsche Bahn AG', db, '82008 Unterhaching', 48.066, 11.616],
    ['Stress Engineer Fuselage (d/f/m)', 'Airbus', airbus, '82024 Taufkirchen', 48.047, 11.639],
    ['Design Engineer Structures (d/f/m)', 'Airbus', airbus, '82024 Taufkirchen', 48.047, 11.639],
    ['Systems Engineer Avionics (d/f/m)', 'Airbus', airbus, '82024 Taufkirchen', 48.047, 11.639],
    ['Projektingenieur (m/w/d)', 'Beispiel Technik GmbH', null, '85521 Ottobrunn', 48.064, 11.665],
    ['Projektingenieur (m/w/d)', 'Ohne Ort GmbH', null, null, null, null],
  ];
  const items: UserPosting[] = sample.map(([title, company, employerId, location, lat, lon], i) => ({
    posting_url: `https://example.com/${i}`,
    status: 'neu',
    match_note: null,
    origin: 'startscan',
    found_at: new Date().toISOString(),
    postings: {
      url: `https://example.com/${i}`,
      link_url: null,
      company,
      title,
      location,
      posted_date: null,
      first_seen: new Date().toISOString(),
      employer_id: employerId,
      lat,
      lon,
      employers: employerId ? { logo_url: null, website: 'x' } : null,
    },
  }));
  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-bold">Deine Stellen</h1>
      <JobMap items={items} />
    </main>
  );
}
