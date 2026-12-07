import type { ReactNode } from 'react';
import { LEGAL, LEGAL_MISSING } from '@/lib/legal';

/** Gelb markierte Lücke für Angaben, die in src/lib/legal.ts noch fehlen. */
export function Gap({ children }: { children: ReactNode }) {
  return <mark className="rounded bg-warning-soft px-1.5 py-0.5 font-medium text-warning">[{children}]</mark>;
}

/** Wert aus LEGAL oder eine markierte Lücke. */
export function Field({ value, label }: { value: string; label: string }) {
  return value ? <>{value}</> : <Gap>{label}</Gap>;
}

export function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2 className="mt-12 text-2xl font-bold">{title}</h2>
      <div className="mt-4 space-y-4 leading-7 text-ink-muted [&_a]:font-medium [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4 [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-ink">
        {children}
      </div>
    </section>
  );
}

export default function LegalPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="section">
      <article className="mx-auto max-w-3xl">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-ink-subtle">Stand: {LEGAL.updated}</p>
        {LEGAL_MISSING.length > 0 && (
          <div className="mt-8 rounded-lg bg-warning-soft p-5 text-sm" role="note">
            <p className="font-bold text-ink">Vor dem Start ergänzen</p>
            <p className="mt-1 text-ink-muted">In <code>src/lib/legal.ts</code> fehlen noch: {LEGAL_MISSING.join(', ')}. Die Lücken sind unten gelb markiert.</p>
          </div>
        )}
        {intro && <div className="mt-8 text-lg leading-8 text-ink-muted">{intro}</div>}
        {children}
      </article>
    </div>
  );
}
