import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, ExternalLink } from 'lucide-react';
import CompanyLogo from '@/components/dashboard/CompanyLogo';
import { SITE_URL } from '@/lib/site';
import { landingData, placeFor, publishedPages, topicFor, TOPICS, PLACES } from '@/lib/landing';

// Alle 6 Stunden neu aus der Datenbank (muss hier als Zahl stehen, entspricht REVALIDATE)
export const revalidate = 21600;
// Jede Seite entsteht beim ersten Aufruf und bleibt dann 6 Stunden zwischengespeichert. Nicht beim Build vorbauen:
// 244 Seiten auf einmal überlasten die Datenbank, und ein Zeitlimit dort blockierte die ganze Veröffentlichung.
export const dynamicParams = true;

type Params = { thema: string; ort: string };

export async function generateStaticParams(): Promise<Params[]> {
  return [];
}

async function resolve(params: Promise<Params>) {
  const { thema, ort } = await params;
  const topic = topicFor(thema);
  const place = placeFor(ort);
  if (!topic || !place) return null;
  const { entries } = await publishedPages();
  if (!entries.some((e) => e.topic === topic.slug && e.place === place.slug)) return null;
  return { topic, place, entries };
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const r = await resolve(params);
  if (!r) return {};
  const { topic, place, entries } = r;
  const entry = entries.find((e) => e.topic === topic.slug && e.place === place.slug)!;
  const title = `${topic.name} Jobs in ${place.name} – ${entry.jobs} offene Stellen`;
  const description = `${entry.jobs} offene Stellen in ${topic.name} bei ${entry.employers} Arbeitgebern in ${place.name} und Umgebung, direkt von den Karriereseiten. Neue Stellen kostenlos per Mail.`;
  const url = `/jobs/${topic.slug}/${place.slug}`;
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url } };
}

const day = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' });

export default async function LandingPage({ params }: { params: Promise<Params> }) {
  const r = await resolve(params);
  if (!r) notFound();
  const { topic, place, entries } = r;
  const data = await landingData(topic, place);

  // Neueste Stellen, höchstens zwei je Firma, damit die Liste die Breite zeigt
  const perCompany = new Map<string, number>();
  const latest = data.jobs
    .filter((j) => {
      const n = perCompany.get(j.company) ?? 0;
      perCompany.set(j.company, n + 1);
      return n < 2;
    })
    .slice(0, 12);

  // Interne Links nur auf Seiten, die es gibt
  const sameCity = entries.filter((e) => e.place === place.slug && e.topic !== topic.slug).sort((a, b) => b.jobs - a.jobs);
  const sameTopic = entries.filter((e) => e.topic === topic.slug && e.place !== place.slug).sort((a, b) => b.jobs - a.jobs);
  const topicName = (slug: string) => TOPICS.find((t) => t.slug === slug)?.name ?? slug;
  const placeName = (slug: string) => PLACES.find((p) => p.slug === slug)?.name ?? slug;

  const faq = [
    {
      q: `Wie viele ${topic.name}-Jobs gibt es gerade in ${place.name}?`,
      a: `Aktuell ${data.jobCount} offene Stellen bei ${data.employerCount} Arbeitgebern im Umkreis von ${place.radiusKm} km um ${place.name} (Stand ${day(data.updatedAt)}). Die Zahl ändert sich täglich.`,
    },
    {
      q: `Welche Arbeitgeber suchen in ${place.name} gerade in ${topic.name}?`,
      a: `Die meisten offenen Stellen haben derzeit ${data.employers.slice(0, 3).map((e) => e.name).join(', ')}. Die vollständige Liste steht oben auf dieser Seite.`,
    },
    {
      q: 'Woher kommen die Stellen?',
      a: 'Direkt von den Karriereseiten der Unternehmen und aus der Jobbörse der Bundesagentur für Arbeit. Viele dieser Stellen stehen auf keinem großen Jobportal.',
    },
    {
      q: 'Wie bekomme ich neue Stellen automatisch?',
      a: `Leg kostenlos ein Konto an und gib deine Rolle und ${place.name} ein. Stellen-Scan prüft die Karriereseiten der Firmen regelmäßig und schickt dir nur neue, passende Stellen per Mail.`,
    },
  ];
  const url = `${SITE_URL}/jobs/${topic.slug}/${place.slug}`;
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Stellen-Scan', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Jobs', item: `${SITE_URL}/jobs` },
        { '@type': 'ListItem', position: 3, name: `${topic.name} in ${place.name}`, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />

      <section className="on-inverse bg-surface-inverse px-4 py-14 sm:px-6 lg:py-20">
        <div className="mx-auto max-w-5xl">
          <nav aria-label="Brotkrümel" className="text-sm text-ink-inverse-muted">
            <Link href="/" className="hover:text-ink-inverse">Stellen-Scan</Link> <span aria-hidden="true">/</span>{' '}
            <Link href="/jobs" className="hover:text-ink-inverse">Jobs</Link> <span aria-hidden="true">/</span> {place.name}
          </nav>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-ink-inverse sm:text-5xl">
            {topic.name} Jobs in {place.name}
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-ink-inverse-muted">
            <strong className="text-ink-inverse">{data.jobCount} offene Stellen</strong> bei{' '}
            <strong className="text-ink-inverse">{data.employerCount} Arbeitgebern</strong> im Umkreis von {place.radiusKm} km, direkt von den
            Karriereseiten gelesen. Stand: {day(data.updatedAt)}.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/registrieren" className="btn btn-inverse">
              Neue Stellen per Mail bekommen <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a href="#arbeitgeber" className="btn border border-white/30 text-ink-inverse hover:border-white">Alle Arbeitgeber ansehen</a>
          </div>
        </div>
      </section>

      <section className="px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <p className="max-w-3xl text-lg leading-8 text-ink-muted">{topic.intro}</p>
          <h2 className="mt-10 text-2xl font-bold">Neueste Stellen</h2>
          <p className="mt-2 text-ink-muted">Zum Beispiel {topic.examples.join(', ')}. Ein Klick führt direkt zur Anzeige beim Arbeitgeber.</p>
          <ul className="mt-6 divide-y divide-line rounded-lg border border-line">
            {latest.map((j) => (
              <li key={j.url}>
                <a href={j.url} target="_blank" rel="noopener nofollow" className="flex items-start justify-between gap-4 px-5 py-4 hover:bg-surface-muted">
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">{j.title}</span>
                    <span className="mt-0.5 line-clamp-1 text-sm text-ink-muted">
                      {j.company}
                      {j.location ? ` · ${j.location}` : ''}
                    </span>
                  </span>
                  <span className="flex flex-shrink-0 items-center gap-1.5 text-sm text-ink-subtle">
                    {day(j.firstSeen)} <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-6 rounded-lg bg-surface-muted p-6">
            <p className="font-semibold text-ink">Weitere {Math.max(0, data.jobCount - latest.length)} Stellen und jeden Tag neue</p>
            <p className="mt-1 text-sm text-ink-muted">
              Stellen-Scan filtert sie nach deiner Rolle, deinem Umkreis und deiner Erfahrung und schickt dir nur das, was neu ist.
            </p>
            <Link href="/registrieren" className="btn btn-md btn-primary mt-4">Kostenlos scannen</Link>
          </div>
        </div>
      </section>

      <section id="arbeitgeber" className="scroll-mt-6 bg-surface-muted px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-2xl font-bold">Arbeitgeber mit offenen Stellen in {topic.name}</h2>
          <p className="mt-2 text-ink-muted">Sortiert nach der Zahl offener Stellen. Viele davon schreiben nur auf der eigenen Karriereseite aus.</p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.employers.slice(0, 30).map((e) => (
              <li key={e.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface-raised p-4">
                <CompanyLogo id={e.id} hasLogo={e.hasLogo} size="lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{e.name}</span>
                  <span className="block text-sm text-ink-muted">
                    {e.jobs} {e.jobs === 1 ? 'Stelle' : 'Stellen'}
                    {e.city ? ` · ${e.city}` : ''}
                  </span>
                </span>
                {e.careersUrl && (
                  <a href={e.careersUrl} target="_blank" rel="noopener nofollow" className="text-sm font-medium text-ink underline underline-offset-4">
                    Karriereseite
                  </a>
                )}
              </li>
            ))}
          </ul>
          {data.towns.length > 1 && (
            <p className="mt-6 text-sm text-ink-muted">
              <strong className="text-ink">Arbeitsorte:</strong> {data.towns.slice(0, 10).map((t) => `${t.name} (${t.jobs})`).join(', ')}
            </p>
          )}
        </div>
      </section>

      <section className="px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-2xl font-bold">Häufige Fragen</h2>
          <dl className="mt-6 space-y-6">
            {faq.map((f) => (
              <div key={f.q}>
                <dt className="font-semibold text-ink">{f.q}</dt>
                <dd className="mt-1 leading-7 text-ink-muted">{f.a}</dd>
              </div>
            ))}
          </dl>

          {(sameCity.length > 0 || sameTopic.length > 0) && (
            <div className="mt-12 grid gap-8 sm:grid-cols-2">
              {sameCity.length > 0 && (
                <div>
                  <h2 className="text-lg font-bold">Weitere Jobs in {place.name}</h2>
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {sameCity.slice(0, 12).map((e) => (
                      <li key={e.topic}>
                        <Link href={`/jobs/${e.topic}/${e.place}`} className="text-ink-muted underline-offset-4 hover:text-ink hover:underline">
                          {topicName(e.topic)} ({e.jobs})
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {sameTopic.length > 0 && (
                <div>
                  <h2 className="text-lg font-bold">{topic.name} in anderen Städten</h2>
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {sameTopic.slice(0, 12).map((e) => (
                      <li key={e.place}>
                        <Link href={`/jobs/${e.topic}/${e.place}`} className="text-ink-muted underline-offset-4 hover:text-ink hover:underline">
                          {placeName(e.place)} ({e.jobs})
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
