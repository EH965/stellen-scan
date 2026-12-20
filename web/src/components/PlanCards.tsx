import Link from 'next/link';
import { Check } from 'lucide-react';
import { TIERS, featuresOf } from '@/lib/plans';
import { lettersPublic } from '@/lib/bewerben/config';

/** Preise: Kostenlos (hat jeder ab der Registrierung) und die zwei Abos (3 Monate empfohlen, Monatlich). */
export default function PlanCards({ href = '/registrieren' }: { href?: string }) {
  const letters = lettersPublic();
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      {TIERS.map((plan) => {
        const free = plan.key === 'free';
        return (
          <article key={plan.key} className={`flex flex-col rounded-lg bg-surface-raised transition duration-200 hover:-translate-y-1 hover:shadow-menu motion-reduce:transform-none ${plan.featured ? 'border-2 border-accent p-[27px]' : 'border border-line p-7'}`}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-2xl font-bold">{plan.name}</h3>
                <p className="mt-1 text-sm text-ink-subtle">{plan.audience}</p>
              </div>
              {plan.featured && <span className="badge bg-accent text-surface">Empfohlen</span>}
            </div>
            <p className="mt-6 text-4xl font-bold tracking-tight">
              {plan.price} {!free && <span className="text-base font-medium tracking-normal text-ink-muted">/ Monat</span>}
            </p>
            {plan.note && <p className="mt-2 text-sm font-semibold text-accent">{plan.note} als monatlich</p>}
            <ul className="mb-8 mt-6 flex-1 space-y-3 text-ink-muted">
              {['Kostenloser Unternehmensscan zum Start', ...featuresOf(plan, letters)].map((f) => (
                <li key={f} className="flex gap-3">
                  <Check className="mt-0.5 h-5 w-5 flex-shrink-0 text-accent" aria-hidden="true" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <Link href={free ? href : `${href}${href.includes('?') ? '&' : '?'}plan=${plan.key}`} className={`btn w-full ${plan.featured ? 'btn-primary' : 'btn-secondary'}`}>
              {free ? 'Kostenlos starten' : `${plan.name} wählen`}
            </Link>
            <p className="mt-3 text-center text-xs text-ink-subtle">{plan.term}</p>
          </article>
        );
      })}
    </div>
  );
}
