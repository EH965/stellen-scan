import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { dateTime } from '@/lib/format';
import ScanField from './ScanField';

/**
 * Gegenstück zur Abo-Aufforderung für Nutzer mit Abo: dieselbe schwarze Karte; Lauflicht und Scan-Linie bewegen
 * sich nur, solange die Maus darüber ist. Zeigt, wann die nächste Prüfung ist und wie viele neue Stellen warten.
 */
export default function MonitorActive({ employers, pages, schedule, nextScanAt, running, newCount }: {
  employers: number;
  pages: number;
  schedule?: string;
  nextScanAt: string | null;
  running: boolean;
  newCount: number;
}) {
  return (
    <section className="cta-ring relative overflow-hidden rounded-lg p-px" aria-labelledby="monitor-title">
      <div className="on-inverse relative overflow-hidden rounded-[7px] bg-surface-inverse px-6 py-7 sm:px-8">
        <ScanField />

        <div className="relative max-w-xl sm:max-w-[min(36rem,56%)]">
          {running && <p className="text-sm font-semibold text-silver">Wird gerade geprüft</p>}
          <h2 id="monitor-title" className={`${running ? 'mt-3 ' : ''}text-2xl font-bold text-ink-inverse sm:text-3xl`}>
            Wir behalten {employers} Firmen für dich im Blick
          </h2>
          <p className="mt-3 text-ink-inverse-muted">
            {schedule ?? 'Regelmäßig'} schauen wir
            {pages ? <> auf <strong className="font-semibold text-ink-inverse">{pages} Karriereseiten</strong> und</> : null} in die Jobbörse.
            Neue, passende Stellen landen hier und in deinem Postfach.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            {newCount > 0 && (
              <Link href="/dashboard?filter=neu" className="btn btn-md btn-inverse">
                {newCount} {newCount === 1 ? 'neue Stelle' : 'neue Stellen'} ansehen <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
            {nextScanAt && !running && <span className="text-sm text-ink-inverse-muted">Nächste Prüfung: {dateTime(nextScanAt)}</span>}
          </div>
        </div>
      </div>
    </section>
  );
}
