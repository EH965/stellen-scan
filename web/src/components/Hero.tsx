import Link from 'next/link';
import { ArrowRight, Mail } from 'lucide-react';
import { MusterAerospaceLogo, NordringRoboticsLogo } from '@/components/SampleLogos';

// Startseiten-Hero: dunkelblauer Hintergrund mit Punkten, ein Handy, in dessen Posteingang neue Stellen hereinfliegen,
// ruhig im Hintergrund die Bewerbersysteme, die wir lesen. Animationen in globals.css (.hero-*), ohne Bewegung bei
// "Bewegung reduzieren". Die Firmen im Handy sind erfunden.

const jobs = [
  { title: 'Konstrukteur Strukturbauteile (m/w/d)', company: 'Muster Aerospace', place: 'Ottobrunn', logo: 'muster' },
  { title: 'Entwicklungsingenieur Leichtbau / CFK', company: 'Nordring Robotics', place: 'Holzkirchen', logo: 'nordring' },
  { title: 'Projektingenieur Prüfstände', company: 'Alpenwerk Antriebe', place: 'Garching', logo: 'AW', color: '#0f7a5a' },
  { title: 'Werkstudent Simulation (FEM)', company: 'Isarlicht Optics', place: 'München', logo: 'IO', color: '#c2410c' },
];

const systems = [
  { n: 'Personio', x: 61, y: 10 }, { n: 'Workday', x: 89, y: 8 }, { n: 'Lever', x: 59, y: 31 },
  { n: 'Greenhouse', x: 91, y: 27 }, { n: 'SuccessFactors', x: 58, y: 50 }, { n: 'Recruitee', x: 59, y: 69 },
  { n: 'SmartRecruiters', x: 91, y: 73 }, { n: 'Ashby', x: 63, y: 90 },
];

function JobLogo({ job }: { job: (typeof jobs)[number] }) {
  if (job.logo === 'muster') return <MusterAerospaceLogo className="h-[34px] w-[34px] flex-shrink-0" />;
  if (job.logo === 'nordring') return <NordringRoboticsLogo className="h-[34px] w-[34px] flex-shrink-0" />;
  return (
    <span className="flex h-[34px] w-[34px] flex-shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white" style={{ background: job.color }}>
      {job.logo}
    </span>
  );
}

export default function Hero() {
  return (
    <section className="px-4 pb-10 pt-5 sm:px-6">
      <div className="hero-bg relative mx-auto max-w-container overflow-hidden rounded-lg px-6 py-12 sm:px-10 lg:px-16">
        <div className="hero-dots pointer-events-none absolute inset-0" aria-hidden="true" />
        {systems.map((s) => (
          <span
            key={s.n}
            aria-hidden="true"
            className="pointer-events-none absolute hidden -translate-x-1/2 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white/55 lg:block"
            style={{ left: `${s.x}%`, top: `${s.y}%` }}
          >
            {s.n}
          </span>
        ))}

        <div className="relative grid min-h-[68vh] items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
          <div className="text-white">
            <p className="text-sm font-semibold uppercase tracking-[.18em] text-[#ffd84d]">Jobsuche ohne Suchen</p>
            <h1 className="mt-5 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-7xl">
              Neue Stellen <span className="hero-grad">kommen zu dir</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-[#c7d3ea] sm:text-xl">
              Wir finden die Firmen, die zu deinem Profil passen, prüfen ihre Karriereseiten und schicken dir neue Stellen per Mail.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/registrieren" className="btn bg-white text-[#0b1730] hover:bg-[#e9eef7]">
                Kostenlos scannen <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href="#beispiel" className="btn border-white/30 bg-white/10 text-white hover:bg-white/15">Beispiel-Mail ansehen</Link>
            </div>
          </div>

          {/* Handy mit Posteingang: rein dekorativ */}
          <div
            aria-hidden="true"
            className="hero-float relative mx-auto flex h-[560px] w-[292px] flex-col overflow-hidden rounded-[46px] border-[10px] border-[#05080f] bg-[#f6f7f9] text-[#0b0c0e] shadow-[0_40px_90px_-20px_rgba(0,0,0,.7)] ring-1 ring-white/10"
          >
            <div className="flex items-center justify-between px-6 pt-3 text-[11px] font-semibold">
              <span>18:00</span>
              <span className="h-6 w-24 rounded-full bg-[#0b0c0e]" />
              <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-[2px] bg-[#0b0c0e]" /><span className="h-2.5 w-5 rounded-[3px] border-[1.5px] border-[#0b0c0e]" /></span>
            </div>
            <div className="flex-1 px-3 pt-5">
              <p className="px-1 text-xl font-bold">Posteingang</p>
              <div className="hero-card mt-3 rounded-2xl bg-white p-3 shadow-sm" style={{ animationDelay: '.2s' }}>
                <p className="flex items-center justify-between text-xs">
                  <strong className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-[#1f3a68]" />Stellen-Scan</strong>
                  <span className="text-[#5b6370]">18:00</span>
                </p>
                <p className="mt-1 text-sm font-semibold">4 neue Stellen für dich</p>
                <p className="text-xs text-[#5b6370]">Aus 214 geprüften Karriereseiten</p>
              </div>
              {jobs.map((job, i) => (
                <div
                  key={job.title}
                  className="hero-card mt-2 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_8px_20px_-12px_rgba(31,58,104,.35)]"
                  style={{ animationDelay: `${0.7 + i * 0.45}s` }}
                >
                  <JobLogo job={job} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold">{job.title}</p>
                    <p className="truncate text-xs text-[#5b6370]">{job.company} · {job.place}</p>
                  </div>
                  <span className="rounded-full bg-[#ffd84d] px-1.5 py-0.5 text-[10px] font-bold text-[#3d2f00]">Neu</span>
                </div>
              ))}
            </div>
            <div className="mx-auto mb-2 h-1 w-28 rounded-full bg-[#0b0c0e]" />
          </div>
        </div>
      </div>
    </section>
  );
}
