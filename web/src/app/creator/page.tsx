import type { Metadata } from 'next';
import { ArrowRight, BadgeEuro, CalendarClock, MessageSquareText, Receipt, TrendingUp, Users, Video } from 'lucide-react';
import ApplyForm from './ApplyForm';

export const metadata: Metadata = {
  title: 'Creator-Programm',
  description: 'Kurze Videos über Stellen-Scan machen und dafür bezahlt werden. Du brauchst keine Follower.',
  alternates: { canonical: '/creator' },
};

/** Beispiel-Formate als Handy-Karten (gezeichnet, keine echten Videos oder Aufrufzahlen). */
const FORMATS = [
  { hook: 'Diese Stellen stehen auf keinem Jobportal', label: 'Geheimtipp' },
  { hook: 'So siehst du neue Jobs, bevor sie auf LinkedIn landen', label: 'Anleitung' },
  { hook: 'Anschreiben in 10 Sekunden. In meinem eigenen Stil.', label: 'Ausprobiert' },
  { hook: 'Ich hab 200 Karriereseiten in meiner Stadt prüfen lassen', label: 'Experiment' },
];

const STEPS = [
  ['In 2 Minuten bewerben', 'Sag uns, wo du postest, und teile deine Profile. Ein neuer Account ist völlig in Ordnung.'],
  ['Angenommen werden', 'Wir schauen uns deine Bewerbung an und melden uns innerhalb weniger Tage per Mail.'],
  ['Posten und verdienen', 'Du bekommst erprobte Formate und Zugang zu Stellen-Scan, postest regelmäßig kurze Videos und wirst jeden Monat bezahlt.'],
];

const PAY = [
  { icon: BadgeEuro, title: 'Festes Honorar pro Video', text: 'Für jedes veröffentlichte Video, unabhängig davon, wie es läuft.' },
  { icon: TrendingUp, title: 'Bonus für Reichweite', text: 'Läuft ein Video gut, bekommst du zusätzlich einen Bonus nach Aufrufen.' },
  { icon: Receipt, title: 'Einmal im Monat', text: 'Du schickst uns am Monatsende eine Rechnung, wir überweisen innerhalb von 14 Tagen.' },
];

const WHY = [
  { icon: Video, title: 'Formate, die funktionieren', text: 'Du startest nicht bei null: Wir zeigen dir Aufbau, Einstieg und Länge der Videos, die bei uns gut laufen.' },
  { icon: MessageSquareText, title: 'Feedback zu deinen Videos', text: 'Du bekommst konkrete Rückmeldung, was du am nächsten Video besser machen kannst.' },
  { icon: Users, title: 'Andere Creator', text: 'Tausch dich mit den anderen aus: Was läuft gerade, was nicht.' },
  { icon: CalendarClock, title: 'Freie Zeiteinteilung', text: 'Du nimmst auf, wann es dir passt, neben Studium, Job oder Familie.' },
];

const FAQ = [
  ['Was für Videos mache ich?', 'Kurze Hochkant-Videos (15 bis 60 Sekunden) für TikTok, Instagram Reels oder YouTube Shorts. Du zeigst, wie man mit Stellen-Scan Jobs direkt von den Karriereseiten der Firmen findet oder ein Anschreiben im eigenen Stil erstellt. Formate und Ideen bekommst du von uns.'],
  ['Brauche ich viele Follower?', 'Nein. Du kannst mit einem neuen Account starten, wir helfen dir beim Einrichten. Wichtiger als Follower ist, dass du locker vor der Kamera sprichst.'],
  ['Wie werde ich bezahlt?', 'Du bekommst ein festes Honorar pro Video und einen Bonus, wenn ein Video viele Aufrufe hat. Die genauen Beträge besprechen wir nach der Zusage. Abgerechnet wird einmal im Monat per Rechnung.'],
  ['Brauche ich ein Gewerbe?', 'Ja, um uns eine Rechnung zu stellen, brauchst du in der Regel ein angemeldetes Gewerbe oder eine freiberufliche Tätigkeit. Ein Kleingewerbe reicht. Wenn du noch keins hast, erklären wir dir, wie die Anmeldung geht.'],
  ['Wie viele Videos sind es?', 'Das stimmen wir mit dir ab. Regelmäßig ist wichtiger als viel: Mehrere Videos pro Woche sind ein guter Start.'],
  ['Wer kann mitmachen?', 'Alle ab 18 Jahren, die in Deutschland, Österreich oder der Schweiz wohnen und auf Deutsch posten. Besonders gut passt es, wenn du selbst gerade einen Job suchst oder studierst.'],
];

export default function CreatorPage() {
  return (
    <>
      <section className="px-4 pb-10 pt-5 sm:px-6">
        <div className="hero-bg relative mx-auto max-w-container overflow-hidden rounded-lg px-6 py-14 sm:px-10 lg:px-16 lg:py-20">
          <div className="hero-dots pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="relative mx-auto max-w-3xl text-center text-white">
            <p className="text-sm font-semibold uppercase tracking-[.18em] text-[#ffd84d]">Creator-Programm</p>
            <h1 className="mt-5 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Mach kurze Videos über Jobsuche und <span className="hero-grad">werde dafür bezahlt</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-[#c7d3ea] sm:text-xl">
              Du brauchst keine Follower. Du postest von einem neuen Account, und wir helfen dir beim Einrichten.
            </p>
            <a href="#bewerben" className="btn mt-8 bg-white text-[#0b1730] hover:bg-[#e9eef7]">
              In 2 Minuten bewerben <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>

          <ul className="relative mx-auto mt-14 flex w-fit max-w-full snap-x gap-5 overflow-x-auto pb-2" aria-label="Beispiel-Formate">
            {FORMATS.map((f) => (
              <li key={f.hook} className="relative flex aspect-[9/16] w-52 flex-shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[28px] border-[6px] border-[#05080f] bg-[linear-gradient(160deg,#1d3c70,#0b1730_70%)] p-5 text-white shadow-[0_30px_60px_-20px_rgba(0,0,0,.7)]">
                <div className="hero-dots pointer-events-none absolute inset-0" aria-hidden="true" />
                <span className="relative w-fit rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/80">{f.label}</span>
                <p className="relative text-xl font-bold leading-snug">{f.hook}</p>
                <span className="relative flex items-center gap-2 text-xs text-white/60">
                  <span className="h-6 w-6 rounded-full bg-[#ffd84d]" aria-hidden="true" />
                  @dein.account
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section bg-surface-muted" aria-labelledby="ablauf">
        <div className="mx-auto max-w-container">
          <div className="text-center">
            <p className="eyebrow">So funktioniert&apos;s</p>
            <h2 id="ablauf" className="mt-2 text-3xl font-bold sm:text-4xl">Festes Honorar für regelmäßige Videos</h2>
          </div>
          <ol className="mt-12 grid gap-5 md:grid-cols-3">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="card sm:p-7">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-sm font-bold text-surface">{i + 1}</span>
                <h3 className="mt-5 text-xl font-bold">{title}</h3>
                <p className="mt-2 leading-7 text-ink-muted">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section" aria-labelledby="bezahlung">
        <div className="mx-auto max-w-container">
          <div className="text-center">
            <p className="eyebrow">Bezahlung</p>
            <h2 id="bezahlung" className="mt-2 text-3xl font-bold sm:text-4xl">So wirst du bezahlt</h2>
            <p className="mx-auto mt-4 max-w-2xl text-lg text-ink-muted">Die genauen Beträge besprechen wir nach der Zusage mit dir.</p>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {PAY.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-lg border border-line bg-surface-raised p-7">
                <Icon className="h-6 w-6 text-accent" aria-hidden="true" />
                <h3 className="mt-4 text-lg font-bold">{title}</h3>
                <p className="mt-2 leading-7 text-ink-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section bg-surface-muted" aria-labelledby="warum">
        <div className="mx-auto grid max-w-container gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <p className="eyebrow">Warum du dabei sein solltest</p>
            <h2 id="warum" className="mt-2 text-3xl font-bold sm:text-4xl">Mehr als ein Nebenjob</h2>
            <p className="mt-4 text-lg leading-8 text-ink-muted">
              Du lernst, was ein Video erfolgreich macht, baust echte Creator-Erfahrung auf und arbeitest mit einem Team, das will, dass deine Videos laufen.
            </p>
            <a href="#bewerben" className="btn btn-primary mt-8">Jetzt bewerben <ArrowRight className="h-4 w-4" aria-hidden="true" /></a>
          </div>
          <ul className="grid gap-5 sm:grid-cols-2">
            {WHY.map(({ icon: Icon, title, text }) => (
              <li key={title} className="card">
                <Icon className="h-6 w-6 text-accent" aria-hidden="true" />
                <h3 className="mt-4 font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-muted">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section" aria-labelledby="fragen">
        <div className="mx-auto max-w-3xl">
          <div className="text-center">
            <p className="eyebrow">FAQ</p>
            <h2 id="fragen" className="mt-2 text-3xl font-bold sm:text-4xl">Häufige Fragen</h2>
          </div>
          <div className="mt-10 divide-y divide-line rounded-lg border border-line bg-surface-raised">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group px-6 py-5">
                <summary className="cursor-pointer list-none text-lg font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-4">{q}<span className="text-ink-subtle transition-transform group-open:rotate-45" aria-hidden="true">+</span></span>
                </summary>
                <p className="mt-3 leading-7 text-ink-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section id="bewerben" className="section scroll-mt-20 bg-surface-muted" aria-labelledby="bewerben-titel">
        <div className="mx-auto max-w-3xl">
          <div className="text-center">
            <p className="eyebrow">Bereit?</p>
            <h2 id="bewerben-titel" className="mt-2 text-3xl font-bold sm:text-4xl">Bewirb dich in 2 Minuten</h2>
            <p className="mx-auto mt-4 max-w-xl text-lg text-ink-muted">Wir melden uns innerhalb weniger Tage per Mail bei dir.</p>
          </div>
          <div className="mt-10">
            <ApplyForm />
          </div>
        </div>
      </section>
    </>
  );
}
