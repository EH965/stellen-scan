import { Check } from 'lucide-react';
import { FREE_PLAN, PLANS, featuresOf, type Frequency } from '@/lib/plans';
import { lettersPublic } from '@/lib/bewerben/config';

/**
 * Auswahl des Abos als Karten mit Termin, Preis und Leistungen. Davor steht "Kostenlos" zum Vergleich: Das hat
 * jeder ohne Abo, es ist nicht auswählbar. `current` markiert das laufende Abo ("Dein Abo"), ohne Abo trägt
 * "Kostenlos" das Zeichen "Dein Plan"; ausgewählt ist anfangs `value`.
 */
export default function FrequencyPicker({ value, current, legend = 'Wie oft sollen wir prüfen?' }: { value?: Frequency; current?: Frequency; legend?: string }) {
  const selected = value ?? current ?? 'every3';
  const letters = lettersPublic();
  return (
    <fieldset>
      <legend className="label mb-3">{legend}</legend>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="relative flex flex-col rounded-lg border border-line bg-surface-muted p-5">
          <span className="font-bold text-ink">{FREE_PLAN.name}</span>
          <span className="mt-1 text-sm text-ink-muted">{FREE_PLAN.schedule}</span>
          <span className="mt-4 text-2xl font-bold tracking-tight text-ink">{FREE_PLAN.price}</span>
          <ul className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm text-ink-muted">
            {featuresOf(FREE_PLAN, letters).map((f) => <li key={f}>{f}</li>)}
          </ul>
          {!current && <span className="absolute -top-2.5 left-4 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-surface">Dein Plan</span>}
        </div>
        {PLANS.map((p) => (
          <label
            key={p.frequency}
            className="group relative flex cursor-pointer flex-col rounded-lg border border-line-control bg-surface-raised p-5 transition-colors hover:border-ink has-[:checked]:border-accent has-[:checked]:shadow-[0_0_0_1px_var(--accent)] has-[:checked]:bg-accent-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus"
          >
            <input type="radio" name="frequency" value={p.frequency} defaultChecked={p.frequency === selected} className="sr-only" />
            <span className="flex items-start justify-between gap-3">
              <span className="font-bold text-ink">{p.name}</span>
              <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-control group-has-[:checked]:border-accent group-has-[:checked]:bg-accent">
                <Check className="hidden h-3 w-3 text-surface group-has-[:checked]:block" strokeWidth={3} aria-hidden="true" />
              </span>
            </span>
            <span className="mt-1 text-sm text-ink-muted">{p.schedule}</span>
            <span className="mt-4 text-2xl font-bold tracking-tight text-ink">{p.price}<span className="text-sm font-normal text-ink-muted"> / Monat</span></span>
            <ul className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm text-ink-muted">
              {featuresOf(p, letters).map((f) => <li key={f}>{f}</li>)}
            </ul>
            {p.frequency === current
              ? <span className="absolute -top-2.5 left-4 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-surface">Dein Abo</span>
              : p.featured && !current && <span className="absolute -top-2.5 left-4 rounded-full bg-silver-soft px-2.5 py-0.5 text-xs font-semibold text-ink">Beliebt</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
