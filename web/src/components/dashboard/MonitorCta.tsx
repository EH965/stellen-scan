import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PLANS } from '@/lib/plans';
import ScanField from './ScanField';

/**
 * Nach dem Startscan ohne Abo: kostenlos kommt freitags eine Mail; mit dem Abo öfter.
 * `planName` ist für alte Links mit ?plan= da (Abo, das beim Registrieren gewählt wurde).
 * Dunkelblaue Karte mit Punkteraster wie auf der Startseite; Lauflicht am Rand und Scan-Linie laufen nur,
 * solange die Maus darüber ist (sonst lenkt die Bewegung von den Stellen ab).
 */
export default function MonitorCta({ employers, pages, href }: { employers: number; pages: number; href: string; planName?: string }) {
  const cheapest = PLANS.reduce((a, b) => (parseFloat(a.price.replace(',', '.')) <= parseFloat(b.price.replace(',', '.')) ? a : b));
  return (
    <section className="cta-ring relative overflow-hidden rounded-lg p-px" aria-labelledby="monitor-title">
      <div className="on-inverse relative overflow-hidden rounded-[7px] bg-surface-inverse px-6 py-7 sm:px-8">
        <ScanField />

        <div className="relative max-w-xl sm:max-w-[min(36rem,56%)]">
          <p className="text-sm font-semibold text-silver">Startscan fertig</p>
          <h2 id="monitor-title" className="mt-3 text-2xl font-bold text-ink-inverse sm:text-3xl">Jeden Freitag neue Stellen, kostenlos</h2>
          <p className="mt-3 text-ink-inverse-muted">
            Wir prüfen deine <strong className="font-semibold text-ink-inverse">{employers} Firmen</strong>
            {pages ? <> mit <strong className="font-semibold text-ink-inverse">{pages} Karriereseiten</strong></> : null}{' '}
            jede Woche und schicken dir freitags nur neue, passende Stellen. Mit dem Abo kommt die Mail jeden Tag unter der Woche, so erfährst du als Erster von neuen Stellen.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href={href} className="btn btn-md btn-inverse">
              Abo ansehen <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <span className="text-sm text-ink-inverse-muted">ab {cheapest.price} im Monat</span>
          </div>
        </div>
      </div>
    </section>
  );
}
