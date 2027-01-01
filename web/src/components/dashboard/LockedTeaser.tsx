import Link from 'next/link';
import { ArrowRight, Lock } from 'lucide-react';

/**
 * Platzhalter für Stellen oder Firmen, die ohne Abo gesperrt sind. Die Zeilen sind erfunden und unscharf:
 * die echten Daten liefert die Datenbank ohne Abo gar nicht aus (RLS), hier gibt es nichts aufzudecken.
 */
export default function LockedTeaser({ count, kind, compact }: { count: number; kind: 'jobs' | 'employers'; compact?: boolean }) {
  if (count <= 0) return null;
  const jobs = kind === 'jobs';
  const rows = Math.min(count, compact ? 3 : 5);
  const widths = ['w-3/5', 'w-2/3', 'w-1/2', 'w-4/5', 'w-3/5'];
  return (
    <div className="relative mt-3 overflow-hidden rounded-lg border border-line bg-surface-raised" aria-labelledby={`locked-${kind}`}>
      <ul className="pointer-events-none select-none divide-y divide-line blur-[3px]" aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className="flex items-start gap-4 px-5 py-4">
            <span className="h-10 w-10 flex-shrink-0 rounded-md bg-silver-soft" />
            <span className="flex-1 space-y-2 pt-1">
              <span className={`block h-3.5 rounded bg-line-control ${widths[i % widths.length]}`} />
              <span className="block h-3 w-1/3 rounded bg-silver" />
            </span>
            {jobs && <span className="h-5 w-10 rounded-full bg-silver-soft" />}
          </li>
        ))}
      </ul>
      <div className="absolute inset-0 flex items-center justify-center p-4" style={{ background: 'linear-gradient(to bottom, transparent, color-mix(in srgb, var(--surface-raised) 55%, transparent) 40%, color-mix(in srgb, var(--surface-raised) 90%, transparent))' }}>
        <div className="max-w-sm rounded-lg border border-line bg-surface-raised px-6 py-5 text-center shadow-lg">
          <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-surface-inverse text-ink-inverse">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </span>
          <h3 id={`locked-${kind}`} className="mt-3 text-lg font-bold">
            {count} weitere {jobs ? (count === 1 ? 'passende Stelle' : 'passende Stellen') : count === 1 ? 'Firma' : 'Firmen'}
          </h3>
          <p className="mt-1 text-sm text-ink-muted">
            {jobs
              ? 'Mit dem Abo siehst du alle Stellen aus deinem Startscan und bekommst neue direkt per E-Mail, sobald sie erscheinen.'
              : 'Mit dem Abo siehst du alle Firmen aus deinem Startscan und wir prüfen ihre Karriereseiten regelmäßig.'}
          </p>
          <Link href="/dashboard/abo" className="btn btn-md btn-primary mt-4">
            Alle freischalten <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
