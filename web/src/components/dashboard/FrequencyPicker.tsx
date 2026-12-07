import { Check } from 'lucide-react';
import { PLANS, type Frequency } from '@/lib/plans';

export default function FrequencyPicker({ value }: { value?: Frequency }) {
  const selected = value ?? 'every3';
  return (
    <fieldset>
      <legend className="label mb-3">Wie oft sollen wir prüfen?</legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[...PLANS].reverse().map((p) => (
          <label
            key={p.frequency}
            className="group flex cursor-pointer flex-col gap-1 rounded-lg border border-line-control bg-surface-raised p-4 transition-colors hover:border-ink has-[:checked]:border-primary has-[:checked]:bg-primary has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus"
          >
            <input type="radio" name="frequency" value={p.frequency} defaultChecked={p.frequency === selected} className="sr-only" />
            <span className="flex items-center justify-between font-semibold text-ink group-has-[:checked]:text-primary-on">
              {p.name}
              <Check className="hidden h-4 w-4 group-has-[:checked]:block" aria-hidden="true" />
            </span>
            <span className="text-sm text-ink-muted group-has-[:checked]:text-primary-on">{p.schedule}.</span>
            <span className="mt-2 text-sm font-semibold text-ink group-has-[:checked]:text-primary-on">{p.price} / Monat</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
