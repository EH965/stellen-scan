'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import type { Scan } from '@/lib/types';
import { dateTime } from '@/lib/format';

const STEPS = ['Profil ausgewertet', 'Firmen in der Region gefunden', 'Karriereseiten gefunden', 'Stellen gelesen', 'Passende Stellen ausgewählt', 'Ergebnis per Mail geschickt'];

export default function ScanStatus({ scan, nextScanAt }: { scan: Scan | null; nextScanAt?: string | null }) {
  const router = useRouter();
  const live = scan?.status === 'queued' || scan?.status === 'running';

  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [live, router]);

  if (!scan) {
    return (
      <article className="card">
        <h2 className="text-xl font-bold">Stellenscan</h2>
        <p className="mt-2 text-sm text-ink-muted">Noch kein Scan gestartet.</p>
      </article>
    );
  }

  const pct = scan.status === 'done' ? 100 : scan.pages_total ? Math.round((scan.pages_read / scan.pages_total) * 100) : Math.min(scan.step * 18, 90);
  const badge = { queued: ['In der Warteschlange', 'badge'], running: ['Läuft', 'badge'], done: ['Fertig', 'badge badge-positive'], failed: ['Fehler', 'badge badge-danger'] }[scan.status];

  return (
    <article className="card sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">{scan.kind === 'start' ? 'Stellenscan' : 'Letzte Prüfung'}</h2>
          <p className="mt-1 text-sm text-ink-subtle">{scan.finished_at ? `Beendet ${dateTime(scan.finished_at)}` : `Gestartet ${dateTime(scan.created_at)}`}</p>
        </div>
        <span className={badge[1]}>{badge[0]}</span>
      </div>

      <div className="mb-2 mt-6 flex justify-between text-sm text-ink-muted">
        <span><strong className="font-bold text-ink">{scan.employers_found}</strong> Firmen</span>
        <span><strong className="font-bold text-ink">{scan.postings_found}</strong> passende Stellen</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-silver-soft" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Fortschritt des Scans">
        <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>

      {scan.kind === 'start' && (
        <ol className="mt-6 space-y-3 text-sm">
          {STEPS.map((label, i) => {
            const state = scan.status === 'done' || i < scan.step ? 'done' : i === scan.step && live ? 'active' : 'todo';
            return (
              <li key={label} className={`flex items-center gap-3 ${state === 'done' ? 'text-ink-muted' : state === 'active' ? 'font-semibold text-ink' : 'text-ink-subtle'}`}>
                <span className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full ${state === 'done' ? 'bg-primary text-primary-on' : state === 'active' ? 'border-2 border-ink' : 'border-[1.5px] border-line-control'}`}>
                  {state === 'done' && <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />}
                  {state === 'active' && <span className="h-2 w-2 rounded-full bg-ink" />}
                </span>
                {label}
              </li>
            );
          })}
        </ol>
      )}

      {scan.status === 'queued' && <p className="mt-6 text-sm text-ink-muted">Der Scan startet in Kürze. Du kannst die Seite offen lassen oder später wiederkommen; das Ergebnis kommt auch per Mail.</p>}
      {scan.status === 'failed' && <p className="mt-6 text-sm text-danger">{scan.error || 'Der Scan ist abgebrochen. Wir versuchen es beim nächsten Lauf erneut.'}</p>}
      {scan.status === 'done' && nextScanAt && <p className="mt-6 text-sm text-ink-muted">Nächste Prüfung: {dateTime(nextScanAt)}</p>}
    </article>
  );
}
