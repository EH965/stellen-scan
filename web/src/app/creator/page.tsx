import type { Metadata } from 'next';
import { ArrowRight, BadgeEuro, BadgePercent, Receipt, TrendingUp } from 'lucide-react';
import { PLANS } from '@/lib/plans';
import ApplyForm from './ApplyForm';
import Calculator from './Calculator';
import Explainer from './Explainer';
import {
  COMMISSION, COMMISSION_MONTHS, DISCOUNT, MIN_PAYOUT, MODEL, PER_CUSTOMER, VIDEO, eur, pct,
} from './program';

export const metadata: Metadata = {
  title: 'Partnerprogramm',
  description: `Empfiehl Stellen-Scan mit deinem eigenen Code: Deine Zuschauer sparen ${pct(DISCOUNT)}, du bekommst ${pct(COMMISSION)} Provision.`,
  alternates: { canonical: '/creator' },
};

/** Provision pro Kunde für ein Abo, wenn er mit Code abschließt und die ersten Monate bleibt. */
const perCustomer = (price: string) =>
  Math.round(Number(price.replace(/[^\d,]/g, '').replace(',', '.')) * (1 - DISCOUNT) * COMMISSION_MONTHS * COMMISSION * 100) / 100;
const examples = PLANS.map((p) => `${eur(perCustomer(p.price))} beim Abo „${p.name}“`).join(' und ');

/** Beispiel-Formate als Handy-Karten (gezeichnet, keine echten Videos oder Aufrufzahlen). */
const FORMATS = [
  { hook: 'Diese Stellen stehen auf keinem Jobportal', label: 'Geheimtipp' },
  { hook: 'So siehst du neue Jobs, bevor sie auf LinkedIn landen', label: 'Anleitung' },
  { hook: 'Anschreiben in 10 Sekunden. In meinem eigenen Stil.', label: 'Ausprobiert' },
  { hook: 'Ich hab 200 Karriereseiten in meiner Stadt prüfen lassen', label: 'Experiment' },
];

const PAY = MODEL === 'provision'
  ? [
      { icon: BadgeEuro, title: `${pct(COMMISSION)} Provision`, text: `Von allem, was ein Kunde mit deinem Code in den ersten ${COMMISSION_MONTHS} Monaten zahlt. Das sind etwa ${examples}.` },
      { icon: BadgePercent, title: `${pct(DISCOUNT)} für deine Zuschauer`, text: `Mit deinem Code sparen sie ${pct(DISCOUNT)} in den ersten ${COMMISSION_MONTHS} Monaten. So haben sie einen Grund, ihn zu nutzen.` },
      { icon: Receipt, title: 'Jeden Monat ausgezahlt', text: `Ab ${eur(MIN_PAYOUT, 0)} Guthaben überweisen wir dir am Anfang des Folgemonats, was im Vormonat zusammengekommen ist.` },
    ]
  : [
      { icon: BadgeEuro, title: `${eur(VIDEO.perVideo, 0)} pro Video`, text: 'Für jedes veröffentlichte Video, unabhängig davon, wie es läuft.' },
      { icon: TrendingUp, title: 'Bonus für Reichweite', text: `${eur(VIDEO.bonusPer10k, 0)} zusätzlich für je volle 10.000 Aufrufe eines Videos.` },
      { icon: Receipt, title: 'Einmal im Monat', text: 'Du schickst uns am Monatsende eine Rechnung, wir überweisen innerhalb von 14 Tagen.' },
    ];

const FAQ: [string, string][] = [
  ...(MODEL === 'provision'
    ? [
        ['Wie viel verdiene ich pro Kunde?', `${pct(COMMISSION)} von dem, was der Kunde in den ersten ${COMMISSION_MONTHS} Monaten zahlt, nach seinem Rabatt: etwa ${examples}, wenn er so lange bleibt. Kündigt er früher oder wird eine Zahlung erstattet, zählt nur, was er wirklich bezahlt hat.`],
        ['Wie wird gemessen, wer über mich kommt?', 'Über deinen Code. Wer ihn beim Bezahlen eingibt, wird dir zugeordnet, egal ob er dein Video heute oder in drei Wochen gesehen hat. Es braucht keine Cookies und keinen speziellen Link.'],
        ['Wann bekomme ich mein Geld?', `Einmal im Monat: Anfang des Monats rechnen wir die Zahlungen des Vormonats ab und überweisen dir deine Provision, sobald mindestens ${eur(MIN_PAYOUT, 0)} zusammengekommen sind. Sonst wandert der Betrag in den nächsten Monat.`],
        ['Brauche ich viele Follower?', 'Nein. Es zählt nicht die Zahl der Follower, sondern ob deine Zuschauer gerade einen Job suchen: Studierende, Leute in Ausbildung, Berufseinsteiger, Wechselwillige. Auch kleine Accounts mit dem passenden Publikum sind willkommen.'],
        ['Muss ich eine bestimmte Zahl an Videos machen?', 'Nein. Du entscheidest, wann und wie oft du postest. Wer regelmäßig postet, verdient meist mehr, aber es gibt keine Pflicht.'],
        [`Was hat ${pct(DISCOUNT)} Rabatt für meine Zuschauer davon?`, `Sie sparen ${pct(DISCOUNT)} in den ersten ${COMMISSION_MONTHS} Monaten ihres Abos. Den Startscan und die Freitags-Mail gibt es ohnehin kostenlos, der Code gilt für das Abo.`],
      ] as [string, string][]
    : [
        ['Wie werde ich bezahlt?', `${eur(VIDEO.perVideo, 0)} pro veröffentlichtem Video und ${eur(VIDEO.bonusPer10k, 0)} Bonus für je volle 10.000 Aufrufe. Abgerechnet wird einmal im Monat.`],
        ['Brauche ich viele Follower?', 'Nein. Wichtiger als Follower ist, dass du locker vor der Kamera sprichst.'],
      ] as [string, string][]),
  ['Muss ich die Videos als Werbung kennzeichnen?', 'Ja. Sobald du mit deinem Code Geld verdienst, ist es Werbung. Markiere das Video als Werbung, zum Beispiel mit „Anzeige“ am Anfang der Beschreibung oder mit der Werbe-Kennzeichnung der Plattform.'],
  ['Brauche ich ein Gewerbe?', 'Provisionen sind Einnahmen, die du selbst versteuerst. Wenn du regelmäßig Provision bekommst, brauchst du in der Regel ein Gewerbe; ein Kleingewerbe reicht, oft mit der Kleinunternehmerregelung. Wenn du noch keins hast, erklären wir dir, wie die Anmeldung geht.'],
  ['Wer kann mitmachen?', 'Alle ab 18 Jahren, die in Deutschland, Österreich oder der Schweiz wohnen und auf Deutsch posten.'],
];

export default function CreatorPage() {
  return (
    <>
      <section className="px-4 pb-10 pt-5 sm:px-6">
        <div className="hero-bg relative mx-auto max-w-container overflow-hidden rounded-lg px-6 py-14 sm:px-10 lg:px-16 lg:py-20">
          <div className="hero-dots pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="relative mx-auto max-w-3xl text-center text-white">
            <p className="text-sm font-semibold uppercase tracking-[.18em] text-[#ffd84d]">Partnerprogramm</p>
            {MODEL === 'provision' ? (
              <>
                <h1 className="mt-5 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
                  Empfiehl Stellen-Scan und <span className="hero-grad">verdiene {pct(COMMISSION)} Provision</span>
                </h1>
                <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-[#c7d3ea] sm:text-xl">
                  Du bekommst deinen eigenen Code. Deine Zuschauer sparen damit {pct(DISCOUNT)}, du bekommst die Hälfte von dem, was sie in den ersten {COMMISSION_MONTHS} Monaten zahlen. Keine Pflichtvideos, keine Mindestzahl.
                </p>
              </>
            ) : (
              <>
                <h1 className="mt-5 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
                  Mach kurze Videos über Jobsuche und <span className="hero-grad">werde dafür bezahlt</span>
                </h1>
                <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-[#c7d3ea] sm:text-xl">
                  {eur(VIDEO.perVideo, 0)} pro Video und ein Bonus, wenn es gut läuft. Du brauchst keine Follower.
                </p>
              </>
            )}
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <a href="#bewerben" className="btn bg-white text-[#0b1730] hover:bg-[#e9eef7]">
                Jetzt bewerben <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <a href="#rechner" className="btn border border-white/30 text-white hover:bg-white/10">Verdienst ausrechnen</a>
            </div>
          </div>

          <dl className="relative mx-auto mt-12 grid max-w-3xl gap-4 text-center text-white sm:grid-cols-3">
            {(MODEL === 'provision'
              ? [[pct(COMMISSION), 'Provision für dich'], [pct(DISCOUNT), 'Rabatt für deine Zuschauer'], [`${eur(PER_CUSTOMER, 0)}+`, 'pro neuem Kunden']]
              : [[eur(VIDEO.perVideo, 0), 'pro Video'], [eur(VIDEO.bonusPer10k, 0), 'je 10.000 Aufrufe'], ['monatlich', 'Abrechnung']]
            ).map(([value, label]) => (
              <div key={label} className="rounded-lg border border-white/15 bg-white/5 px-4 py-5">
                <dt className="sr-only">{label}</dt>
                <dd className="text-3xl font-bold">{value}</dd>
                <dd className="mt-1 text-sm text-[#c7d3ea]">{label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="section" aria-labelledby="ablauf">
        <div className="mx-auto max-w-container">
          <div className="text-center">
            <p className="eyebrow">So funktioniert&apos;s</p>
            <h2 id="ablauf" className="mt-2 text-3xl font-bold sm:text-4xl">In vier Schritten zur ersten Provision</h2>
          </div>
          <div className="mt-12"><Explainer /></div>
        </div>
      </section>

      <section id="rechner" className="section scroll-mt-20 bg-surface-muted" aria-labelledby="rechner-titel">
        <div className="mx-auto max-w-container">
          <div className="text-center">
            <p className="eyebrow">Rechner</p>
            <h2 id="rechner-titel" className="mt-2 text-3xl font-bold sm:text-4xl">Was kannst du verdienen?</h2>
            <p className="mx-auto mt-4 max-w-2xl text-lg text-ink-muted">Schieb die Regler auf deine Zahlen. Die Rechnung ist ein Beispiel, keine Zusage.</p>
          </div>
          <div className="mt-12"><Calculator /></div>
        </div>
      </section>

      <section className="section" aria-labelledby="bezahlung">
        <div className="mx-auto max-w-container">
          <div className="text-center">
            <p className="eyebrow">Bezahlung</p>
            <h2 id="bezahlung" className="mt-2 text-3xl font-bold sm:text-4xl">So wirst du bezahlt</h2>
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

      <section className="section bg-surface-muted" aria-labelledby="ideen">
        <div className="mx-auto max-w-container">
          <div className="text-center">
            <p className="eyebrow">Ideen für deine Videos</p>
            <h2 id="ideen" className="mt-2 text-3xl font-bold sm:text-4xl">Du startest nicht bei null</h2>
            <p className="mx-auto mt-4 max-w-2xl text-lg text-ink-muted">Nach der Zusage bekommst du kostenlos Zugang zu Stellen-Scan und Formate, die du direkt nachdrehen kannst.</p>
          </div>
          <ul className="mx-auto mt-12 flex w-fit max-w-full snap-x gap-5 overflow-x-auto pb-2" aria-label="Beispiel-Formate">
            {FORMATS.map((f) => (
              <li key={f.hook} className="relative flex aspect-[9/16] w-52 flex-shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[28px] border-[6px] border-[#05080f] bg-[linear-gradient(160deg,#1d3c70,#0b1730_70%)] p-5 text-white shadow-[0_30px_60px_-20px_rgba(0,0,0,.5)]">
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
            <h2 id="bewerben-titel" className="mt-2 text-3xl font-bold sm:text-4xl">Jetzt bewerben</h2>
            <p className="mx-auto mt-4 max-w-xl text-lg text-ink-muted">Ein paar kurze Fragen, dauert 2 Minuten. Wir melden uns innerhalb weniger Tage per Mail bei dir.</p>
          </div>
          <div className="mt-10">
            <ApplyForm />
          </div>
        </div>
      </section>
    </>
  );
}
