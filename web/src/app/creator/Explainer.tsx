'use client';

import { useEffect, useState } from 'react';
import { ClipboardList, Pause, Play, Smartphone, Tag, Wallet } from 'lucide-react';
import { COMMISSION, COMMISSION_MONTHS, DISCOUNT, MIN_PAYOUT, MODEL, VIDEO, eur, pct } from './program';

const MS = 4500;

const STEPS = MODEL === 'provision'
  ? [
      { icon: ClipboardList, title: 'Bewerben', text: 'Ein paar Fragen zu dir und deinen Kanälen. Dauert 2 Minuten.', screen: 'form' },
      { icon: Tag, title: 'Deinen Code bekommen', text: `Nach der Zusage bekommst du deinen eigenen Code. Deine Zuschauer sparen damit ${pct(DISCOUNT)}.`, screen: 'code' },
      { icon: Smartphone, title: 'Video posten', text: 'Zeig, wie du Stellen findest, die auf keinem Jobportal stehen, und nenn deinen Code.', screen: 'video' },
      { icon: Wallet, title: 'Provision bekommen', text: `Für jeden Kunden mit deinem Code: ${pct(COMMISSION)} von seinen Zahlungen der ersten ${COMMISSION_MONTHS} Monate. Auszahlung ab ${eur(MIN_PAYOUT, 0)}.`, screen: 'pay' },
    ]
  : [
      { icon: ClipboardList, title: 'Bewerben', text: 'Ein paar Fragen zu dir und deinen Kanälen. Dauert 2 Minuten.', screen: 'form' },
      { icon: Tag, title: 'Formate bekommen', text: 'Nach der Zusage bekommst du Ideen und Zugang zu Stellen-Scan.', screen: 'code' },
      { icon: Smartphone, title: 'Video posten', text: 'Zeig, wie du Stellen findest, die auf keinem Jobportal stehen.', screen: 'video' },
      { icon: Wallet, title: 'Bezahlt werden', text: `${eur(VIDEO.perVideo, 0)} pro Video, dazu ein Bonus je 10.000 Aufrufe.`, screen: 'pay' },
    ];

/** Bildschirm im Handy je Schritt: gezeichnete Szenen, keine echten Profile oder Zahlen. */
function Screen({ kind }: { kind: string }) {
  if (kind === 'form') {
    return (
      <div className="space-y-3">
        <p className="text-sm font-semibold text-white/70">Bewerbung</p>
        {['Wo postest du?', 'Wie viele Follower?', 'Deine E-Mail'].map((q, i) => (
          <div key={q} className="story-in rounded-xl bg-white/10 p-3" style={{ animationDelay: `${i * 0.35}s` }}>
            <p className="text-xs text-white/60">{q}</p>
            <div className="mt-2 h-2.5 rounded-full bg-white/25" style={{ width: `${80 - i * 15}%` }} />
          </div>
        ))}
        <div className="story-in mt-2 rounded-full bg-[#ffd84d] py-2 text-center text-sm font-bold text-[#0b1730]" style={{ animationDelay: '1.1s' }}>Abschicken</div>
      </div>
    );
  }
  if (kind === 'code') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
        <p className="story-in text-sm text-white/70">Dein Code</p>
        <p className="story-in rounded-2xl border-2 border-dashed border-[#ffd84d] px-5 py-3 text-3xl font-bold tracking-wider text-[#ffd84d]" style={{ animationDelay: '.3s' }}>LISA10</p>
        <p className="story-in text-sm text-white/80" style={{ animationDelay: '.7s' }}>{MODEL === 'provision' ? `${pct(DISCOUNT)} Rabatt für deine Zuschauer` : 'Formate und Zugang'}</p>
      </div>
    );
  }
  if (kind === 'video') {
    return (
      <div className="flex h-full flex-col justify-between">
        <span className="story-in w-fit rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">Geheimtipp</span>
        <p className="story-in text-xl font-bold leading-snug" style={{ animationDelay: '.3s' }}>Diese Stellen stehen auf keinem Jobportal</p>
        <div className="story-in space-y-2" style={{ animationDelay: '.7s' }}>
          <p className="text-xs text-white/70">{MODEL === 'provision' ? `Mit Code LISA10 sparst du ${pct(DISCOUNT)}` : '#stellenscan'}</p>
          <span className="flex items-center gap-2 text-xs text-white/60"><span className="h-6 w-6 rounded-full bg-[#ffd84d]" />@dein.account</span>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col justify-center gap-3">
      <p className="story-in text-sm text-white/70">Dein Guthaben</p>
      {['Neuer Kunde', 'Neuer Kunde', 'Neuer Kunde'].map((t, i) => (
        <div key={i} className="story-in flex items-center justify-between rounded-xl bg-white/10 px-3 py-2.5 text-sm" style={{ animationDelay: `${0.3 + i * 0.4}s` }}>
          <span>{MODEL === 'provision' ? t : `Video ${i + 1}`}</span>
          <span className="font-bold text-[#7ee2a8]">+</span>
        </div>
      ))}
      <div className="story-in mt-1 rounded-full bg-[#ffd84d] py-2 text-center text-sm font-bold text-[#0b1730]" style={{ animationDelay: '1.6s' }}>Monatlich ausgezahlt</div>
    </div>
  );
}

/** Kurzes Erklär-"Video": Handy mit vier Szenen, läuft von selbst, Schritte daneben zum Anklicken. */
export default function Explainer() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);

  // Wer reduzierte Bewegung eingestellt hat, blättert selbst (Schritte anklicken)
  useEffect(() => {
    if (!playing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % STEPS.length), MS);
    return () => clearTimeout(t);
  }, [step, playing]);

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[auto_1fr] lg:gap-16">
      <div className="relative mx-auto aspect-[9/16] w-64 overflow-hidden rounded-[32px] border-[7px] border-[#05080f] bg-[linear-gradient(160deg,#1d3c70,#0b1730_70%)] p-5 pt-8 text-white shadow-[0_30px_60px_-20px_rgba(0,0,0,.6)]">
        <div className="hero-dots pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="absolute inset-x-4 top-3 flex gap-1.5" aria-hidden="true">
          {STEPS.map((s, i) => (
            <span key={s.title} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
              {i < step && <span className="block h-full w-full bg-white" />}
              {i === step && <span key={`${step}-${playing}`} className={`block h-full w-full bg-white ${playing ? 'story-fill' : ''}`} style={{ ['--story-ms' as string]: `${MS}ms` }} />}
            </span>
          ))}
        </div>
        <div key={step} className="relative h-full" aria-hidden="true"><Screen kind={STEPS[step].screen} /></div>
        <button
          type="button" onClick={() => setPlaying((p) => !p)}
          className="absolute bottom-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
          aria-label={playing ? 'Anhalten' : 'Abspielen'}
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
      </div>

      <ol className="space-y-3">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <li key={title}>
            <button
              type="button" onClick={() => { setStep(i); }}
              aria-current={i === step ? 'step' : undefined}
              className={`flex w-full items-start gap-4 rounded-lg border p-5 text-left transition-colors ${i === step ? 'border-accent bg-accent-soft' : 'border-line bg-surface-raised hover:border-line-control'}`}
            >
              <span className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full ${i === step ? 'bg-accent text-surface' : 'bg-surface-muted text-ink-muted'}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-ink-subtle">Schritt {i + 1}</span>
                <span className="block text-lg font-bold">{title}</span>
                <span className="mt-1 block leading-7 text-ink-muted">{text}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
