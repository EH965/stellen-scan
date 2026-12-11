import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Building2, Mail, MapPin, ScanSearch, ShieldCheck, UserRound, ExternalLink } from 'lucide-react';
import ScanGrid from '@/components/ScanGrid';
import PlanCards from '@/components/PlanCards';
import Faq, { faqs } from '@/components/Faq';
import { CountUp, Reveal } from '@/components/Motion';
import { PLANS } from '@/lib/plans';
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/lib/site';
import { MusterAerospaceLogo, NordringRoboticsLogo } from '@/components/SampleLogos';

const steps = [
  { icon: UserRound, title: 'Profil anlegen', text: 'Gib deine Wunschrollen, deinen Ort und den Umkreis an. Daraus entsteht dein Suchprofil.' },
  { icon: ScanSearch, title: 'Unternehmensscan', text: 'Wir finden die Firmen in deinem Umkreis, die Leute wie dich einstellen, vom Konzern bis zum Mittelständler um die Ecke, und zeigen dir ihre offenen Stellen. Kostenlos.' },
  { icon: Mail, title: 'Neue Stellen per Mail', text: 'Unter der Woche, zweimal pro Woche oder wöchentlich: Du bekommst nur, was neu ist und zu dir passt.' },
];

const systems = ['Personio', 'Workday', 'SAP SuccessFactors', 'Greenhouse', 'SmartRecruiters', 'Recruitee', 'Lever', 'Ashby', 'eigene Karriereseiten', 'Jobbörse der Arbeitsagentur'];

const sample = [
  { company: 'Muster Aerospace GmbH', Logo: MusterAerospaceLogo, jobs: [{ title: 'Konstrukteur Strukturbauteile (m/w/d)', place: 'Ottobrunn', when: 'heute' }, { title: 'Stress Engineer Airframe', place: 'Ottobrunn', when: 'gestern' }] },
  { company: 'Nordring Robotics', Logo: NordringRoboticsLogo, jobs: [{ title: 'Entwicklungsingenieur Leichtbau / CFK', place: 'Holzkirchen', when: 'vor 2 Tagen' }] },
];

export const metadata: Metadata = { alternates: { canonical: '/' } };

// Strukturierte Daten für Suchmaschinen: Organisation, Webseite, Dienst mit Preisen, häufige Fragen
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: SITE_NAME, url: SITE_URL, logo: `${SITE_URL}/apple-icon` },
    { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: SITE_NAME, url: SITE_URL, inLanguage: 'de-DE', publisher: { '@id': `${SITE_URL}/#organization` } },
    {
      '@type': 'Service',
      name: `${SITE_NAME}: Karriereseiten-Überwachung`,
      serviceType: 'Job-Benachrichtigung',
      description: SITE_DESCRIPTION,
      provider: { '@id': `${SITE_URL}/#organization` },
      areaServed: { '@type': 'Country', name: 'Deutschland' },
      offers: PLANS.map((p) => ({
        '@type': 'Offer',
        name: p.name,
        price: p.price.replace(/[^\d,]/g, '').replace(',', '.'),
        priceCurrency: 'EUR',
        url: `${SITE_URL}/#preise`,
      })),
    },
    {
      '@type': 'FAQPage',
      mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
  ],
};

export default function HomePage() {
  return (
    <div className="bg-surface text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      {/* Hero */}
      <section className="px-4 pb-10 pt-5 sm:px-6">
        <div className="on-inverse relative mx-auto flex min-h-[72vh] max-w-container items-end overflow-hidden rounded-lg bg-surface-inverse px-6 py-10 sm:px-10 sm:py-14 lg:px-16">
          <ScanGrid className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[40%] xl:block" />
          <div className="relative z-10 max-w-3xl text-ink-inverse xl:max-w-2xl">
            <div className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-silver">
              <ScanSearch className="h-4 w-4" aria-hidden="true" /> Der Unternehmensscan für deine Region
            </div>
            <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-7xl">Die Firmen in deiner Nähe, die du noch nicht kennst</h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-ink-inverse-muted sm:text-xl">
              Stellen-Scan findet alle Arbeitgeber in deinem Umkreis, die zu deinem Profil passen, gerade die kleinen und mittleren, die du in keinem Jobportal suchen würdest. Danach prüfen wir ihre Karriereseiten und schicken dir neue Stellen per Mail.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/registrieren" className="btn btn-inverse">
                Kostenlos scannen <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href="#beispiel" className="btn btn-ghost-inverse">Beispiel-Mail ansehen</Link>
            </div>
          </div>
        </div>
      </section>

      {/* So funktioniert es */}
      <section id="so-funktioniert-es" className="section scroll-mt-6 border-y border-line bg-surface-muted">
        <div className="container-page">
          <div className="mb-10 max-w-2xl">
            <p className="eyebrow">So funktioniert es</p>
            <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Von deinem Profil zur passenden Stelle</h2>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {steps.map((step, i) => (
              <Reveal key={step.title} delay={i * 120} className="h-full">
              <article className="card group transition duration-200 ease-out hover:-translate-y-1.5 hover:scale-[1.02] hover:border-accent hover:shadow-menu motion-reduce:transform-none h-full">
                <div className="mb-6 flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-accent-soft text-accent transition-colors duration-200 group-hover:bg-accent group-hover:text-surface"><step.icon className="h-5 w-5" aria-hidden="true" /></span>
                  <span className="text-sm font-bold text-ink-subtle transition-colors group-hover:text-accent" aria-hidden="true">0{i + 1}</span>
                </div>
                <h3 className="text-xl font-bold">{step.title}</h3>
                <p className="mt-3 leading-7 text-ink-muted">{step.text}</p>
              </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Beispiel-Mail */}
      <section id="beispiel" className="section scroll-mt-6">
        <div className="container-page grid gap-12 lg:grid-cols-2 lg:items-center">
          <div>
            <Building2 className="h-8 w-8 text-accent" aria-hidden="true" />
            <h2 className="mt-5 text-3xl font-bold sm:text-4xl">Auch die Firmen, nach denen du nie gesucht hättest</h2>
            <p className="mt-5 max-w-xl text-lg leading-8 text-ink-muted">
              Ein Jobportal zeigt dir, wer dort Anzeigen schaltet. Viele kleine und mittlere Firmen tun das selten und suchen über ihre eigene Karriereseite. Stellen-Scan geht deshalb vom Ort aus: Wir suchen jede passende Firma im Umkreis und lesen ihre Stellen direkt bei ihr, egal welches Bewerbersystem sie nutzt.
            </p>
            <ul className="mt-8 flex flex-wrap gap-2">
              {systems.map((s) => <li key={s} className="badge">{s}</li>)}
            </ul>
          </div>
          <Reveal>
          <div className="overflow-hidden rounded-lg border border-line bg-surface-raised" aria-label="Beispiel einer Benachrichtigungsmail">
            <div className="on-inverse flex items-center justify-between bg-surface-inverse px-6 py-5">
              <span className="flex items-center gap-2 text-lg font-bold text-ink-inverse">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-inverse text-surface-inverse"><ScanSearch className="h-5 w-5" aria-hidden="true" /></span>
                Stellen-Scan
              </span>
              <span className="text-sm text-ink-inverse-muted">Do, 3. Dezember</span>
            </div>
            <div className="px-6 pb-6 pt-7">
              <p className="text-2xl font-bold">3 neue Stellen seit Montag</p>
              <p className="mt-2 text-ink-muted">Aus 214 geprüften Karriereseiten passen diese zu deinem Profil.</p>
              {sample.map((group) => (
                <div key={group.company}>
                  <p className="mb-2 mt-6 text-xs font-bold uppercase tracking-wider text-ink-subtle">{group.company}</p>
                  <div className="rounded-lg border border-line">
                    {group.jobs.map((job, i) => (
                      <div key={job.title} className={`flex items-start gap-4 px-5 py-4 ${i ? 'border-t border-line' : ''}`}>
                        <group.Logo className="h-10 w-10 flex-shrink-0" />
                        <div className="flex-1">
                          <p className="font-semibold">{job.title}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-ink-muted">
                            <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" aria-hidden="true" />{job.place}</span>
                            <span>{job.when}</span>
                          </p>
                        </div>
                        <ExternalLink className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <p className="border-t border-line px-6 py-5 text-xs text-ink-subtle">Du bekommst diese Mail dienstags und freitags, nur wenn es Neues gibt.</p>
          </div>
          </Reveal>
        </div>
      </section>

      {/* Ehrlich */}
      <section className="section border-y border-line bg-surface-muted">
        <div className="container-page grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <ShieldCheck className="h-8 w-8 text-accent" aria-hidden="true" />
            <h2 className="mt-5 text-3xl font-bold sm:text-4xl">Nur was neu ist, nur was passt</h2>
            <p className="mt-5 max-w-xl text-lg leading-8 text-ink-muted">
              Beim ersten Lesen einer Firma merken wir uns alle bestehenden Stellen. Danach meldet Stellen-Scan nur, was seit dem letzten Lauf dazugekommen ist und zu deinen Rollen, deinem Ort und deinen Ausschlüssen passt. Zeitarbeit und Vermittler filtern wir heraus.
            </p>
          </div>
          <Reveal>
          <div className="rounded-lg border border-line bg-surface-raised p-7 sm:p-9">
            <p className="eyebrow">Dein Startscan, zum Beispiel</p>
            <dl className="mt-6 grid grid-cols-3 gap-6">
              {([[214, 'Firmen im Umkreis'], [163, 'davon kleine und mittlere'], [37, 'passende offene Stellen']] as const).map(([n, l]) => (
                <div key={l}>
                  <dt className="text-sm text-ink-muted">{l}</dt>
                  <dd className="mt-1 text-4xl font-bold tracking-tight"><CountUp to={n} /></dd>
                </div>
              ))}
            </dl>
            <p className="mt-6 text-sm text-ink-subtle">Beispielwerte für Konstruktion im Raum München, 25 km.</p>
          </div>
          </Reveal>
        </div>
      </section>

      {/* Preise */}
      <section id="preise" className="section scroll-mt-6">
        <div className="container-page">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className="eyebrow">Preise</p>
            <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Du wählst, wie oft wir prüfen</h2>
            <p className="mt-5 text-lg leading-8 text-ink-muted">Der Unternehmensscan zum Start ist kostenlos. Für die laufende Überwachung wählst du ein Abo.</p>
          </div>
          <Reveal><PlanCards /></Reveal>
          <p className="mx-auto mt-10 max-w-2xl text-center text-sm text-ink-subtle">
            Alle Preise inklusive Mehrwertsteuer. Du kannst die Frequenz jederzeit wechseln; der Preis wird anteilig verrechnet. Kündigung zum Ende des Monats.
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="section scroll-mt-6 border-t border-line bg-surface-muted">
        <Faq />
      </section>
    </div>
  );
}
