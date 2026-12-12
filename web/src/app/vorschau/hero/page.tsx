import { notFound } from 'next/navigation';
import { ArrowRight, Bookmark, Mail, MapPin } from 'lucide-react';
import { MusterAerospaceLogo, NordringRoboticsLogo } from '@/components/SampleLogos';

/** Nur lokal in der Entwicklung: drei Entwürfe für einen lebendigeren Hero auf der Startseite. */

const H1 = 'Neue Stellen kommen zu dir';
const SUB = 'Wir finden die Firmen, die zu deinem Profil passen, prüfen ihre Karriereseiten und schicken dir neue Stellen per Mail.';

const jobs = [
  { title: 'Konstrukteur Strukturbauteile (m/w/d)', company: 'Muster Aerospace', place: 'Ottobrunn', when: 'vor 2 Std.', logo: 'muster' },
  { title: 'Entwicklungsingenieur Leichtbau / CFK', company: 'Nordring Robotics', place: 'Holzkirchen', when: 'heute', logo: 'nordring' },
  { title: 'Projektingenieur Prüfstände', company: 'Alpenwerk Antriebe', place: 'Garching', when: 'heute', logo: 'AW', color: '#0f7a5a' },
  { title: 'Werkstudent Simulation (FEM)', company: 'Isarlicht Optics', place: 'München', when: 'gestern', logo: 'IO', color: '#c2410c' },
];

function Logo({ j, size = 40 }: { j: (typeof jobs)[number]; size?: number }) {
  const style = { width: size, height: size };
  if (j.logo === 'muster') return <span className="flex-shrink-0" style={style}><MusterAerospaceLogo className="h-full w-full" /></span>;
  if (j.logo === 'nordring') return <span className="flex-shrink-0" style={style}><NordringRoboticsLogo className="h-full w-full" /></span>;
  return (
    <span className="flex flex-shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white" style={{ ...style, background: j.color }}>
      {j.logo}
    </span>
  );
}

const css = `
@keyframes hv-in { from { opacity: 0; transform: translateY(28px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes hv-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
@keyframes hv-ping { 0% { transform: scale(1); opacity: .7; } 80%,100% { transform: scale(2.6); opacity: 0; } }
@keyframes hv-spin { to { transform: rotate(360deg); } }
@keyframes hv-blob { 0%,100% { transform: translate(0,0) scale(1); } 33% { transform: translate(40px,-30px) scale(1.1); } 66% { transform: translate(-30px,20px) scale(.95); } }
@keyframes hv-rise { from { transform: translateY(0); opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } to { transform: translateY(-420px); opacity: 0; } }
.hv-card { animation: hv-in .7s cubic-bezier(.2,.8,.2,1) both; }
.hv-float { animation: hv-float 6s ease-in-out infinite; }
.hv-ping { animation: hv-ping 2.2s cubic-bezier(0,0,.2,1) infinite; }
.hv-sweep { animation: hv-spin 7s linear infinite; }
.hv-blob { animation: hv-blob 18s ease-in-out infinite; }
.hv-rise { animation: hv-rise 9s linear infinite; }
.hv-marker { background: linear-gradient(transparent 62%, #ffd84d 62%, #ffd84d 92%, transparent 92%); }
.hv-grad { background: linear-gradient(90deg, #ffffff 0%, #9fc1ff 55%, #ffd84d 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }
@media (prefers-reduced-motion: reduce) { .hv-card, .hv-float, .hv-ping, .hv-sweep, .hv-blob, .hv-rise { animation: none !important; } }
`;

function Buttons({ light = false }: { light?: boolean }) {
  return (
    <div className="mt-8 flex flex-col gap-3 sm:flex-row">
      <span className={`btn ${light ? 'bg-[#0b1730] text-white hover:bg-[#1f3a68]' : 'bg-white text-[#0b1730] hover:bg-[#e9eef7]'}`}>
        Kostenlos scannen <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className={`btn ${light ? 'border-[#c9d6ee] bg-white text-[#0b1730] hover:bg-[#f3f6fc]' : 'border-white/30 bg-white/10 text-white hover:bg-white/15'}`}>
        Beispiel-Mail ansehen
      </span>
    </div>
  );
}

/* A: Postfach-Strom – dunkles Blau mit Lichtschein, neue Stellen fliegen als Karten ein */
function HeroInbox() {
  return (
    <section
      className="relative overflow-hidden rounded-lg px-6 py-12 sm:px-10 lg:px-16"
      style={{ background: 'radial-gradient(circle at 85% 15%, rgba(96,150,255,.40), transparent 45%), radial-gradient(circle at 5% 110%, rgba(255,200,40,.20), transparent 40%), linear-gradient(135deg, #0a1428 0%, #132a52 55%, #1f3a68 100%)' }}
    >
      <div className="pointer-events-none absolute inset-0 opacity-[.15]" style={{ backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
      <div className="relative grid min-h-[68vh] items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
        <div className="text-white">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-sm font-semibold">
            <span className="relative flex h-2.5 w-2.5"><span className="hv-ping absolute inline-flex h-full w-full rounded-full bg-[#4ade80]" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#4ade80]" /></span>
            3 neue Stellen seit gestern
          </span>
          <h1 className="mt-6 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-7xl">
            Neue Stellen <span className="hv-grad">kommen zu dir</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#c7d3ea] sm:text-xl">{SUB}</p>
          <Buttons />
        </div>
        <div className="relative mx-auto w-full max-w-md">
          <div className="hv-float space-y-3">
            <div className="hv-card flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3 text-sm text-white backdrop-blur" style={{ animationDelay: '.1s' }}>
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[#1f3a68]"><Mail className="h-5 w-5" /></span>
              <span className="flex-1"><strong>Stellen-Scan</strong><br /><span className="text-[#c7d3ea]">3 neue Stellen für dich</span></span>
              <span className="text-xs text-[#c7d3ea]">18:00</span>
            </div>
            {jobs.slice(0, 3).map((j, i) => (
              <div
                key={j.title}
                className="hv-card flex items-start gap-4 rounded-xl bg-white p-4 shadow-[0_20px_50px_-12px_rgba(0,0,0,.5)]"
                style={{ animationDelay: `${0.5 + i * 0.45}s`, marginLeft: i % 2 ? 24 : 0, marginRight: i % 2 ? 0 : 24 }}
              >
                <Logo j={j} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[#0b0c0e]">{j.title}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-sm text-[#5b6370]"><MapPin className="h-3.5 w-3.5" />{j.company} · {j.place}</p>
                </div>
                <span className="rounded-full bg-[#ffd84d] px-2 py-0.5 text-xs font-bold text-[#3d2f00]">Neu</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* B: Radar – hell und freundlich, die Firmen der Region als bunte Punkte, ein Suchstrahl kreist */
const dots = [
  { x: 22, y: 30, c: '#1f3a68' }, { x: 70, y: 22, c: '#e46f1c' }, { x: 80, y: 60, c: '#0f7a5a' }, { x: 35, y: 75, c: '#7c3aed' },
  { x: 55, y: 42, c: '#c2410c' }, { x: 15, y: 58, c: '#0ea5e9' }, { x: 62, y: 82, c: '#1f3a68' }, { x: 44, y: 16, c: '#0f7a5a' },
  { x: 86, y: 38, c: '#7c3aed' }, { x: 28, y: 48, c: '#e46f1c' },
];

function HeroRadar() {
  return (
    <section className="relative overflow-hidden rounded-lg border border-[#e3e8f2] px-6 py-12 sm:px-10 lg:px-16" style={{ background: 'linear-gradient(160deg, #f3f6fc 0%, #ffffff 55%, #fff8e6 100%)' }}>
      <div className="relative grid min-h-[68vh] items-center gap-12 lg:grid-cols-[1.05fr_1fr]">
        <div className="text-[#0b0c0e]">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#e9eef7] px-3 py-1 text-sm font-semibold text-[#1f3a68]">
            <MapPin className="h-4 w-4" /> 214 Firmen im Umkreis von München
          </span>
          <h1 className="mt-6 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-7xl">
            Neue Stellen kommen <span className="hv-marker">zu dir</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#4b5360] sm:text-xl">{SUB}</p>
          <Buttons light />
        </div>
        <div className="relative mx-auto aspect-square w-full max-w-[460px]">
          {[100, 74, 48].map((s) => (
            <div key={s} className="absolute rounded-full border border-[#c9d6ee]" style={{ inset: `${(100 - s) / 2}%` }} />
          ))}
          <div className="hv-sweep absolute inset-0 rounded-full" style={{ background: 'conic-gradient(from 0deg, rgba(31,58,104,0) 0deg, rgba(31,58,104,.22) 50deg, rgba(31,58,104,0) 52deg)' }} />
          {dots.map((d, i) => (
            <span key={i} className="absolute flex h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2" style={{ left: `${d.x}%`, top: `${d.y}%` }}>
              <span className="hv-ping absolute inline-flex h-full w-full rounded-full" style={{ background: d.c, animationDelay: `${(i * 0.7) % 7}s` }} />
              <span className="relative inline-flex h-3.5 w-3.5 rounded-full ring-2 ring-white" style={{ background: d.c }} />
            </span>
          ))}
          <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#1f3a68] text-sm font-bold text-white shadow-lg ring-8 ring-[#1f3a68]/15">Du</span>
          <div className="hv-card absolute left-[52%] top-[6%] flex items-center gap-3 rounded-xl bg-white p-3 pr-4 shadow-[0_12px_30px_-10px_rgba(31,58,104,.35)]" style={{ animationDelay: '.6s' }}>
            <Logo j={jobs[1]} size={36} />
            <span className="text-sm"><strong>Nordring Robotics</strong><br /><span className="text-[#5b6370]">2 neue Stellen</span></span>
          </div>
          <div className="hv-card absolute bottom-[8%] left-[-4%] flex items-center gap-3 rounded-xl bg-white p-3 pr-4 shadow-[0_12px_30px_-10px_rgba(31,58,104,.35)]" style={{ animationDelay: '1.1s' }}>
            <Logo j={jobs[0]} size={36} />
            <span className="text-sm"><strong>Muster Aerospace</strong><br /><span className="text-[#5b6370]">Konstrukteur (m/w/d)</span></span>
            <span className="ml-1 rounded-full bg-[#ffd84d] px-2 py-0.5 text-xs font-bold text-[#3d2f00]">Neu</span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* C: Farbverlauf mit wandernden Farbflächen, Handy mit Mail, Bewerbersysteme steigen im Hintergrund auf */
const systems = ['Personio', 'Workday', 'SuccessFactors', 'Greenhouse', 'SmartRecruiters', 'Recruitee', 'Lever', 'Ashby'];

function HeroPhone() {
  return (
    <section className="relative overflow-hidden rounded-lg px-6 py-12 sm:px-10 lg:px-16" style={{ background: '#10214a' }}>
      <div className="hv-blob pointer-events-none absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full opacity-70 blur-3xl" style={{ background: '#3d6fd1' }} />
      <div className="hv-blob pointer-events-none absolute -bottom-32 right-10 h-[380px] w-[380px] rounded-full opacity-50 blur-3xl" style={{ background: '#7c3aed', animationDelay: '-6s' }} />
      <div className="hv-blob pointer-events-none absolute right-1/3 top-10 h-[260px] w-[260px] rounded-full opacity-40 blur-3xl" style={{ background: '#f5b800', animationDelay: '-12s' }} />
      {systems.map((s, i) => (
        <span key={s} className="hv-rise pointer-events-none absolute bottom-0 hidden rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white/60 lg:block"
          style={{ left: `${52 + (i % 4) * 11}%`, animationDelay: `${-i * 1.15}s` }}>{s}</span>
      ))}
      <div className="relative grid min-h-[68vh] items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
        <div className="text-white">
          <p className="text-sm font-semibold uppercase tracking-[.18em] text-[#ffd84d]">Jobsuche ohne Suchen</p>
          <h1 className="mt-5 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-7xl">{H1}</h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#d5dcf0] sm:text-xl">{SUB}</p>
          <Buttons />
        </div>
        <div className="hv-float relative mx-auto w-[290px] rounded-[42px] border-[10px] border-[#0b0c0e] bg-[#f6f7f9] p-4 shadow-[0_40px_80px_-20px_rgba(0,0,0,.6)]">
          <div className="mx-auto mb-4 h-5 w-24 rounded-full bg-[#0b0c0e]" />
          <p className="px-1 text-xs font-semibold text-[#5b6370]">Posteingang</p>
          <div className="hv-card mt-2 rounded-2xl bg-white p-3 shadow-sm" style={{ animationDelay: '.3s' }}>
            <p className="flex items-center justify-between text-xs"><strong>Stellen-Scan</strong><span className="text-[#5b6370]">18:00</span></p>
            <p className="mt-1 text-sm font-semibold">3 neue Stellen seit Montag</p>
          </div>
          {jobs.slice(0, 3).map((j, i) => (
            <div key={j.title} className="hv-card mt-2 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm" style={{ animationDelay: `${0.8 + i * 0.4}s` }}>
              <Logo j={j} size={34} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{j.title}</p>
                <p className="truncate text-xs text-[#5b6370]">{j.company} · {j.when}</p>
              </div>
              <Bookmark className={`h-4 w-4 ${i === 0 ? 'fill-[#f5b800] text-[#c98a00]' : 'text-[#9aa1ab]'}`} />
            </div>
          ))}
          <div className="h-6" />
        </div>
      </div>
    </section>
  );
}


/* D: Kombination – dunkelblauer Hintergrund mit Punkten aus A, Handy aus C (in echter Handyform), Karten fliegen
   herein wie in A, Bewerbersysteme stehen ruhig im Hintergrund */
const staticSystems = [
  { n: 'Personio', x: 61, y: 10 }, { n: 'Workday', x: 89, y: 8 }, { n: 'Lever', x: 59, y: 31 },
  { n: 'Greenhouse', x: 93, y: 27 }, { n: 'SuccessFactors', x: 93, y: 50 }, { n: 'Recruitee', x: 59, y: 69 },
  { n: 'SmartRecruiters', x: 91, y: 73 }, { n: 'Ashby', x: 63, y: 90 },
];

function HeroCombined() {
  return (
    <section
      className="relative overflow-hidden rounded-lg px-6 py-12 sm:px-10 lg:px-16"
      style={{ background: 'radial-gradient(circle at 85% 15%, rgba(96,150,255,.40), transparent 45%), radial-gradient(circle at 5% 110%, rgba(255,200,40,.20), transparent 40%), linear-gradient(135deg, #0a1428 0%, #132a52 55%, #1f3a68 100%)' }}
    >
      <div className="pointer-events-none absolute inset-0 opacity-[.15]" style={{ backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
      {staticSystems.map((s) => (
        <span key={s.n} className="pointer-events-none absolute hidden -translate-x-1/2 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white/55 backdrop-blur-[2px] lg:block"
          style={{ left: `${s.x}%`, top: `${s.y}%` }}>{s.n}</span>
      ))}
      <div className="relative grid min-h-[72vh] items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
        <div className="text-white">
          <p className="text-sm font-semibold uppercase tracking-[.18em] text-[#ffd84d]">Jobsuche ohne Suchen</p>
          <h1 className="mt-5 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-7xl">
            Neue Stellen <span className="hv-grad">kommen zu dir</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#c7d3ea] sm:text-xl">{SUB}</p>
          <Buttons />
        </div>
        <div className="hv-float relative mx-auto flex h-[600px] w-[292px] flex-col overflow-hidden rounded-[46px] border-[10px] border-[#05080f] bg-[#f6f7f9] shadow-[0_40px_90px_-20px_rgba(0,0,0,.7)] ring-1 ring-white/10">
          <div className="flex items-center justify-between px-6 pt-3 text-[11px] font-semibold text-[#0b0c0e]">
            <span>18:00</span>
            <span className="h-6 w-24 rounded-full bg-[#0b0c0e]" />
            <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-[2px] bg-[#0b0c0e]" /><span className="h-2.5 w-5 rounded-[3px] border-[1.5px] border-[#0b0c0e]" /></span>
          </div>
          <div className="flex-1 px-3 pt-5">
            <p className="px-1 text-xl font-bold text-[#0b0c0e]">Posteingang</p>
            <div className="hv-card mt-3 rounded-2xl bg-white p-3 shadow-sm" style={{ animationDelay: '.2s' }}>
              <p className="flex items-center justify-between text-xs"><strong className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-[#1f3a68]" />Stellen-Scan</strong><span className="text-[#5b6370]">18:00</span></p>
              <p className="mt-1 text-sm font-semibold">4 neue Stellen für dich</p>
              <p className="text-xs text-[#5b6370]">Aus 214 geprüften Karriereseiten</p>
            </div>
            {jobs.map((j, i) => (
              <div key={j.title} className="hv-card mt-2 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_8px_20px_-12px_rgba(31,58,104,.35)]" style={{ animationDelay: `${0.7 + i * 0.45}s` }}>
                <Logo j={j} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold">{j.title}</p>
                  <p className="truncate text-xs text-[#5b6370]">{j.company} · {j.place}</p>
                </div>
                <span className="rounded-full bg-[#ffd84d] px-1.5 py-0.5 text-[10px] font-bold text-[#3d2f00]">Neu</span>
              </div>
            ))}
          </div>
          <div className="mx-auto mb-2 h-1 w-28 rounded-full bg-[#0b0c0e]" />
        </div>
      </div>
    </section>
  );
}

export default function HeroPreview() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return (
    <main className="mx-auto max-w-container space-y-16 px-4 py-10 sm:px-6">
      <style>{css}</style>
      {[
        ['D: Kombination', 'Dunkelblauer Hintergrund mit Punkten aus A, Handy aus C in echter Handyform, die Stellen fliegen herein wie in A. Die Bewerbersysteme stehen ruhig im Hintergrund.', <HeroCombined key="d" />],
        ['A: Postfach-Strom', 'Dunkelblau mit Lichtschein. Neue Stellen fliegen als Karten herein, ein grüner Punkt pulsiert. Bleibt nah am heutigen Stil, wirkt aber warm und bewegt.', <HeroInbox key="a" />],
        ['B: Radar', 'Hell und freundlich. Die Firmen der Region als bunte Punkte, ein Suchstrahl kreist um „Du“. Erklärt das Produkt auf einen Blick.', <HeroRadar key="b" />],
        ['C: Farbe und Handy', 'Kräftiger Verlauf mit wandernden Farbflächen, Handy mit der Mail, Bewerbersysteme steigen im Hintergrund auf. Am mutigsten.', <HeroPhone key="c" />],
      ].map(([title, text, hero]) => (
        <div key={title as string}>
          <h2 className="text-2xl font-bold">{title}</h2>
          <p className="mb-5 mt-1 max-w-3xl text-ink-muted">{text}</p>
          {hero}
        </div>
      ))}
    </main>
  );
}
