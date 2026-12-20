'use client';

import { useId, useState } from 'react';
import {
  COMMISSION, COMMISSION_MONTHS, DEFAULT_CLICK_RATE, DEFAULT_CONVERSION, MODEL, PER_CUSTOMER, VIDEO, eur, pct,
} from './program';

/** Aufrufe auf einem Regler von 0 bis 100, logarithmisch von 1.000 bis 500.000, auf runde Werte gerundet. */
const MIN_VIEWS = 1_000;
const MAX_VIEWS = 500_000;
function viewsAt(pos: number): number {
  const raw = MIN_VIEWS * Math.pow(MAX_VIEWS / MIN_VIEWS, pos / 100);
  const step = raw < 10_000 ? 500 : raw < 100_000 ? 5_000 : 25_000;
  return Math.max(MIN_VIEWS, Math.round(raw / step) * step);
}
const num = (x: number) => x.toLocaleString('de-DE', { maximumFractionDigits: 1 });

function Slider({ label, value, display, min, max, step, onChange, hint }: {
  label: string; value: number; display: string; min: number; max: number; step: number;
  onChange: (v: number) => void; hint?: string;
}) {
  const id = useId();
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="font-semibold">{label}</label>
        <output htmlFor={id} className="text-lg font-bold tabular-nums text-accent">{display}</output>
      </div>
      <input
        id={id} type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range mt-3 w-full"
        style={{ background: `linear-gradient(90deg, var(--accent) ${fill}%, var(--line) ${fill}%)` }}
      />
      {hint && <p className="mt-2 text-sm text-ink-subtle">{hint}</p>}
    </div>
  );
}

/** Rechner für Creator: was bringen meine Aufrufe im Monat? Nur Beispielwerte, keine Zusage. */
export default function Calculator() {
  const [viewPos, setViewPos] = useState(50); // ≈ 22.500 Aufrufe
  const [clickRate, setClickRate] = useState(DEFAULT_CLICK_RATE * 100);
  const [conversion, setConversion] = useState(DEFAULT_CONVERSION * 100);
  const [videos, setVideos] = useState(8);

  const views = viewsAt(viewPos);
  const visitors = views * (clickRate / 100);
  const customers = visitors * (conversion / 100);

  const earnings = MODEL === 'provision'
    ? customers * PER_CUSTOMER
    : videos * VIDEO.perVideo + Math.floor(views / videos / 10_000) * VIDEO.bonusPer10k * videos;

  return (
    <div className="grid overflow-hidden rounded-lg border border-line bg-surface-raised lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-8 p-6 sm:p-8">
        <Slider
          label="Aufrufe deiner Videos pro Monat" value={viewPos} display={num(views)} min={0} max={100} step={1}
          onChange={setViewPos}
        />
        {MODEL === 'provision' ? (
          <>
            <Slider
              label="Schauen sich Stellen-Scan an" value={clickRate} display={`${num(clickRate)} %`} min={0.5} max={5} step={0.5}
              onChange={setClickRate} hint="Anteil deiner Zuschauer, die über deinen Link oder Code auf die Seite kommen."
            />
            <Slider
              label="Schließen ein Abo ab" value={conversion} display={`${num(conversion)} %`} min={1} max={10} step={0.5}
              onChange={setConversion} hint="Anteil dieser Besucher, die mit deinem Code ein Abo abschließen. Wir rechnen mit 5 %."
            />
          </>
        ) : (
          <Slider label="Videos pro Monat" value={videos} display={String(videos)} min={1} max={30} step={1} onChange={setVideos} />
        )}
      </div>

      <div className="hero-bg relative flex flex-col justify-between gap-8 overflow-hidden p-6 text-white sm:p-8">
        <div className="hero-dots pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative">
          <p className="text-sm font-semibold uppercase tracking-[.16em] text-[#ffd84d]">Dein Verdienst</p>
          <p className="mt-3 text-5xl font-bold tabular-nums" aria-live="polite">{eur(earnings, 0)}</p>
          <p className="mt-1 text-[#c7d3ea]">pro Monat, Beispielrechnung</p>
        </div>
        {MODEL === 'provision' ? (
          <dl className="relative space-y-2 text-sm text-[#c7d3ea]">
            <div className="flex justify-between gap-4"><dt>Besucher über dich</dt><dd className="font-semibold text-white tabular-nums">{num(Math.round(visitors))}</dd></div>
            <div className="flex justify-between gap-4"><dt>Neue Kunden</dt><dd className="font-semibold text-white tabular-nums">{num(Math.round(customers * 10) / 10)}</dd></div>
            <div className="flex justify-between gap-4"><dt>Provision pro Kunde</dt><dd className="font-semibold text-white tabular-nums">{eur(PER_CUSTOMER)}</dd></div>
            <p className="pt-2 text-xs leading-5 text-[#9fb0cc]">
              {pct(COMMISSION)} von dem, was ein Kunde mit dem Abo „3 Monate“ in den ersten {COMMISSION_MONTHS} Monaten zahlt, nach seinem Rabatt.
              Keine Zusage: Was du verdienst, hängt von deinen Videos und deinem Publikum ab.
            </p>
          </dl>
        ) : (
          <p className="relative text-xs leading-5 text-[#9fb0cc]">
            {eur(VIDEO.perVideo, 0)} pro Video und {eur(VIDEO.bonusPer10k, 0)} Bonus je volle 10.000 Aufrufe eines Videos. Keine Zusage.
          </p>
        )}
      </div>
    </div>
  );
}
