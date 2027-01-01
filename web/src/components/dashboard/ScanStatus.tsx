'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { Scan } from '@/lib/types';
import { dateTime } from '@/lib/format';

const STEPS = ['Profil ausgewertet', 'Firmen in der Region gefunden', 'Karriereseiten gefunden', 'Stellen gelesen', 'Passende Stellen ausgewählt', 'Ergebnis per Mail geschickt'];

/**
 * Seitenkarte zum letzten Scan. Fertig: zwei Zahlen und die nächste Prüfung, ohne Abzeichen und Balken.
 * Läuft: schlichter Fortschrittsbalken, beim Startscan die Schritte als Liste (Zustand nur über die Schriftfarbe).
 */
export default function ScanStatus({ scan, nextScanAt }: { scan: Scan | null; nextScanAt?: string | null }) {
  const router = useRouter();
  const live = scan?.status === 'queued' || scan?.status === 'running';
  const background = scan?.kind === 'start' && scan.status === 'done' && scan.phase === 'Hintergrundprüfung';
  const finishedAt = scan?.finished_at;

  useEffect(() => {
    if (!live && !background) return;
    const t = setInterval(() => {
      // Nach einem abgebrochenen Hintergrundlauf nicht unbegrenzt pollen.
      if (background && finishedAt && Date.now() - Date.parse(finishedAt) > 30 * 60 * 1000) {
        clearInterval(t);
        return;
      }
      router.refresh();
    }, live ? 4000 : 15000);
    return () => clearInterval(t);
  }, [live, background, finishedAt, router]);

  if (!scan) {
    return (
      <article className="card">
        <h2 className="text-lg font-bold">Stellenscan</h2>
        <p className="mt-1 text-sm text-ink-muted">Noch kein Scan gestartet.</p>
      </article>
    );
  }

  const pct = scan.pages_total ? Math.round((scan.pages_read / scan.pages_total) * 100) : Math.min(scan.step * 18, 90);
  const title = scan.kind === 'start' ? 'Stellenscan' : 'Letzte Prüfung';
  const when = scan.status === 'queued' ? 'Startet in Kürze'
    : live ? 'Läuft gerade'
      : scan.finished_at ? dateTime(scan.finished_at) : dateTime(scan.created_at);

  return (
    <article className="card">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mt-1 text-sm text-ink-muted">{when}</p>
      {background && <p className="mt-2 text-sm text-ink-muted">Weitere Karriereseiten werden im Hintergrund geprüft. Neue Treffer erscheinen automatisch.</p>}

      {(scan.kind !== 'start' || scan.status !== 'done') && <dl className="mt-5 divide-y divide-line border-y border-line text-sm">
        <div className="flex items-baseline justify-between py-3">
          <dt className="text-ink-muted">Firmen geprüft</dt>
          <dd className="font-semibold tabular-nums">{scan.employers_found}</dd>
        </div>
        <div className="flex items-baseline justify-between py-3">
          <dt className="text-ink-muted">{scan.kind === 'start' ? 'Passende Stellen' : 'Neue Stellen'}</dt>
          <dd className="font-semibold tabular-nums">{scan.postings_found}</dd>
        </div>
      </dl>}

      {live && (
        <div className="mt-5 h-1 overflow-hidden rounded-full bg-silver-soft" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Fortschritt des Scans">
          <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      )}

      {scan.kind === 'start' && live && (
        <ol className="mt-5 space-y-2 text-sm">
          {STEPS.map((label, i) => {
            const state = i < scan.step ? 'done' : i === scan.step ? 'active' : 'todo';
            return (
              <li key={label} className={state === 'done' ? 'text-ink-muted' : state === 'active' ? 'font-semibold text-ink' : 'text-ink-subtle'}>
                <span className="mr-2 inline-block w-4 tabular-nums text-ink-subtle">{i + 1}</span>
                {label}{state === 'active' ? ' …' : ''}
              </li>
            );
          })}
        </ol>
      )}

      {scan.status === 'queued' && <p className="mt-5 text-sm text-ink-muted">Du kannst die Seite offen lassen oder später wiederkommen; das Ergebnis kommt auch per Mail.</p>}
      {scan.status === 'failed' && <p className="mt-5 text-sm text-danger">{scan.error || 'Der Scan ist abgebrochen. Wir versuchen es beim nächsten Lauf erneut.'}</p>}
      {scan.status === 'done' && nextScanAt && <p className="mt-4 text-sm text-ink-muted">Nächste Prüfung: {dateTime(nextScanAt)}</p>}
    </article>
  );
}
