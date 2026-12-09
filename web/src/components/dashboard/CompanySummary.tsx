import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

/**
 * Seitenkarte "Deine Firmen": zwei Zahlen, ein Link. Firmen ohne Karriereseite prüfen wir über die Jobbörse der
 * Arbeitsagentur mit; deshalb steht dort kein Warnsymbol, sondern was tatsächlich passiert.
 */
export default function CompanySummary({ total, withPage, without, locked }: {
  total: number;
  withPage: number;
  without: number;
  locked?: number;
}) {
  return (
    <article className="card">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-bold">Deine Firmen</h2>
        <Link href="/dashboard/firmen" className="flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
          Liste <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
      <p className="mt-1 text-sm text-ink-muted">
        {total} Firmen{locked ? `, ${locked} davon mit dem Abo sichtbar` : ''}
      </p>

      <dl className="mt-5 divide-y divide-line border-y border-line text-sm">
        <div className="flex items-baseline justify-between py-3">
          <dt className="text-ink-muted">Mit Karriereseite</dt>
          <dd className="font-semibold tabular-nums">{withPage}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 py-3">
          <dt className="text-ink-muted">Ohne, geprüft über die Jobbörse</dt>
          <dd className="font-semibold tabular-nums">{without}</dd>
        </div>
      </dl>

      {without > 0 && (
        <p className="mt-4 text-sm text-ink-muted">
          Kennst du eine fehlende Karriereseite?{' '}
          <Link href="/dashboard/firmen?filter=ohne" className="font-semibold text-ink underline underline-offset-2">Eintragen</Link>
        </p>
      )}
    </article>
  );
}
