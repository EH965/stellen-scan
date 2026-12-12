import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PLACES, publishedPages, TOPICS } from '@/lib/landing';

export const revalidate = 21600;

export const metadata: Metadata = {
  title: 'Jobs nach Berufsfeld und Stadt',
  description: 'Offene Stellen direkt von den Karriereseiten der Arbeitgeber, sortiert nach Berufsfeld und Stadt. Täglich aktualisiert.',
  alternates: { canonical: '/jobs' },
};

export default async function JobsIndexPage() {
  const { entries } = await publishedPages();
  const cities = PLACES.map((p) => ({
    place: p,
    topics: entries.filter((e) => e.place === p.slug).sort((a, b) => b.jobs - a.jobs),
  })).filter((c) => c.topics.length > 0);
  const topicName = (slug: string) => TOPICS.find((t) => t.slug === slug)?.name ?? slug;

  return (
    <>
      <section className="on-inverse bg-surface-inverse px-4 py-14 sm:px-6 lg:py-20">
        <div className="mx-auto max-w-5xl">
          <h1 className="text-4xl font-bold tracking-tight text-ink-inverse sm:text-5xl">Jobs nach Berufsfeld und Stadt</h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-ink-inverse-muted">
            Offene Stellen direkt von den Karriereseiten der Arbeitgeber, alle 6 Stunden aktualisiert. Neue Städte kommen dazu, sobald wir dort genug Firmen
            prüfen.
          </p>
          <Link href="/registrieren" className="btn btn-inverse mt-8">
            Eigenen Scan starten <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-5xl space-y-12">
          {cities.length === 0 && <p className="text-ink-muted">Gerade werden die Daten aktualisiert. Schau bald wieder vorbei.</p>}
          {cities.map(({ place, topics }) => (
            <div key={place.slug}>
              <h2 className="text-2xl font-bold">Jobs in {place.name}</h2>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {topics.map((e) => (
                  <li key={e.topic}>
                    <Link
                      href={`/jobs/${e.topic}/${e.place}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-3 transition-colors hover:border-ink"
                    >
                      <span className="font-medium text-ink">{topicName(e.topic)}</span>
                      <span className="text-sm text-ink-subtle">{e.jobs} Stellen</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
