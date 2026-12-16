'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Loader2, Locate } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { COMPANY_SELECT, POSTING_SELECT, type CompanyRow, type Scan, type UserPosting } from '@/lib/types';
import { CompanyItem } from './CompanyList';
import JobList from './JobList';
import LockedTeaser from './LockedTeaser';

export const SCAN_STEPS = ['Suchprofil', 'Firmen suchen', 'Karriereseiten finden', 'Stellen lesen', 'Auswahl', 'Mail'];

/** Startscan live: Fortschritt oben, darunter wächst die Firmenliste mit Häkchen und X. Sobald Stellen gelesen
 * werden, zeigt die Liste die passenden Stellen, die schubweise dazukommen (ohne Abo 10 frei, der Rest gesperrt). */
/** Laufzeit des Scans ab dem Klick (m:ss), zählt jede Sekunde hoch, solange er läuft. */
function Elapsed({ from, until }: { from: string; until: string | null }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (until) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  const sec = Math.max(0, Math.floor(((until ? Date.parse(until) : nowMs) - Date.parse(from)) / 1000));
  return (
    <span className="text-base font-medium tabular-nums text-ink-muted" aria-label={`Laufzeit ${Math.floor(sec / 60)} Minuten ${sec % 60} Sekunden`}>
      {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}
    </span>
  );
}

export default function LiveScan({ initialScan, initialRows, initialJobs = [], initialLocked = 0 }: {
  initialScan: Scan;
  initialRows: CompanyRow[];
  initialJobs?: UserPosting[];
  initialLocked?: number;
}) {
  const router = useRouter();
  const [scan, setScan] = useState(initialScan);
  const [rows, setRows] = useState(initialRows);
  const [follow, setFollow] = useState(true);
  const seen = useRef(new Set(initialRows.map((r) => r.employer_id)));
  const [delays, setDelays] = useState<Record<string, number>>({});
  const box = useRef<HTMLUListElement>(null);
  const live = scan.status === 'queued' || scan.status === 'running';
  const [jobs, setJobs] = useState(initialJobs);
  const [lockedJobs, setLockedJobs] = useState(initialLocked);
  const [picked, setPicked] = useState<'jobs' | 'firms' | null>(null);
  const step = useRef(initialScan.step);
  const jobPhase = scan.step >= 3;
  // Was schon erledigt ist: jede abgelöste Phase wandert mit Häkchen in die Liste unter der aktuellen
  const [done, setDone] = useState<string[]>([]);
  const lastPhase = useRef(initialScan.phase);
  useEffect(() => {
    const prev = lastPhase.current;
    lastPhase.current = scan.phase;
    if (prev && prev !== scan.phase && prev !== 'Fertig') setDone((d) => (d.includes(prev) ? d : [...d, prev]));
  }, [scan.phase]);
  const view = picked ?? (jobPhase ? 'jobs' : 'firms');

  useEffect(() => {
    if (!live) return;
    const supabase = createClient();
    let stop = false;
    const tick = async () => {
      const withJobs = step.current >= 3;
      const [s, r, p, l] = await Promise.all([
        supabase.from('scans').select('*').eq('id', initialScan.id).single(),
        supabase.from('user_employers').select(COMPANY_SELECT).eq('origin', 'scan').order('created_at', { ascending: true }).limit(1000),
        withJobs ? supabase.from('user_postings').select(POSTING_SELECT).eq('origin', 'startscan').order('found_at', { ascending: false }).limit(200) : null,
        withJobs ? supabase.rpc('locked_counts').maybeSingle<{ postings: number; employers: number }>() : null,
      ]);
      if (stop) return;
      if (p?.data) setJobs(p.data as unknown as UserPosting[]);
      if (l?.data) setLockedJobs(Number(l.data.postings ?? 0));
      if (r.data) {
        const next = r.data as unknown as CompanyRow[];
        let n = 0;
        const added: Record<string, number> = {};
        for (const row of next) {
          if (!seen.current.has(row.employer_id)) {
            seen.current.add(row.employer_id);
            added[row.employer_id] = Math.min(n++ * 150, 6000);  // nacheinander einblenden, höchstens 6 s
          }
        }
        if (n) setDelays((prev) => ({ ...prev, ...added }));
        setRows(next);
      }
      if (s.data) {
        step.current = s.data.step;
        setScan(s.data as Scan);
        if (s.data.status === 'done' || s.data.status === 'failed') {
          setTimeout(() => router.refresh(), 1500);
        }
      }
    };
    const t = setInterval(tick, 1500);
    tick();
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [live, initialScan.id, router]);

  // Der Liste folgen: neue Firmen unten, beim Prüfen die Zeile, die gerade dran ist
  useLayoutEffect(() => {
    const el = box.current;
    if (!follow || !el) return;
    const active = el.querySelector<HTMLElement>('li[data-status="searching"], li[data-status="checking"]');
    const target = active ?? (scan.step <= 1 ? (el.lastElementChild as HTMLElement | null) : null);
    if (target) el.scrollTo({ top: Math.max(0, target.offsetTop - el.clientHeight / 2), behavior: 'smooth' });
  }, [rows, follow, scan.step]);

  const counts = useMemo(() => {
    let ok = 0, bad = 0, open = 0;
    for (const r of rows) {
      if (r.careers_status === 'ok') ok++;
      else if (r.careers_status === 'missing' || r.careers_status === 'error') bad++;
      else open++;
    }
    return { ok, bad, open };
  }, [rows]);

  // ohne Abo gesperrte Firmen: gezählt im Scan, aber nicht ausgeliefert
  const hidden = Math.max((scan.employers_found ?? 0) - rows.length, 0);
  const stepPct = scan.pages_total ? Math.min(scan.pages_read / scan.pages_total, 1) : 0;
  const pct = scan.status === 'done' ? 100 : Math.round(((scan.step + (scan.step >= 2 && scan.step <= 3 ? stepPct : 0.3)) / SCAN_STEPS.length) * 100);

  return (
    <section className="rounded-lg border border-line bg-surface-raised" aria-labelledby="scan-title">
      <div className="border-b border-line p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 id="scan-title" className="flex items-center gap-3 text-2xl font-bold sm:text-3xl">
              {live && <Loader2 className="h-6 w-6 flex-shrink-0 animate-spin text-primary motion-reduce:animate-[spin_3s_linear_infinite]" aria-hidden="true" />}
              {scan.status === 'done' ? 'Stellenscan fertig' : scan.status === 'failed' ? 'Stellenscan abgebrochen' : 'Dein Stellenscan läuft'}
              {scan.created_at && (live || scan.finished_at) && <Elapsed from={scan.created_at} until={live ? null : scan.finished_at} />}
            </h1>
            {live ? (
              <div className="mt-3" aria-live="polite">
                <p className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold text-ink">
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60 motion-reduce:animate-none" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                  </span>
                  {scan.status === 'queued' ? 'Dein Scan wird gestartet' : scan.phase || 'Läuft'}
                  {scan.step >= 2 && scan.step <= 3 && scan.pages_total
                    ? scan.pages_read < scan.pages_total
                      ? ` (${scan.pages_read} von ${scan.pages_total})`
                      : ' – die letzten Stellen werden geprüft'
                    : ''}
                  {' …'}
                </p>
                {done.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-sm text-ink-muted">
                    {done.slice(-4).map((d) => (
                      <li key={d} className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 flex-shrink-0 text-positive" strokeWidth={3} aria-hidden="true" />{d}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <p className="mt-1 text-ink-muted">
                {scan.status === 'failed' ? scan.error || 'Bitte noch einmal starten.' : scan.phase || ''}
              </p>
            )}
          </div>
          <dl className="flex gap-6 text-sm">
            <div><dt className="text-ink-subtle">Firmen</dt><dd className="text-2xl font-bold tabular-nums">{rows.length + hidden}</dd></div>
            <div><dt className="text-ink-subtle">Karriereseite</dt><dd className="flex items-center gap-1 text-2xl font-bold tabular-nums text-positive">{counts.ok}<Check className="h-4 w-4" strokeWidth={3} aria-label="gefunden" /></dd></div>
            <div><dt className="text-ink-subtle">Fehlt</dt><dd className="text-2xl font-bold tabular-nums text-danger">{counts.bad}</dd></div>
            <div><dt className="text-ink-subtle">Treffer</dt><dd className="text-2xl font-bold tabular-nums">{scan.postings_found}</dd></div>
          </dl>
        </div>

        <div className="mt-6 h-2 overflow-hidden rounded-full bg-silver-soft" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Fortschritt des Stellenscans">
          <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${pct}%` }} />
        </div>
        <ol className="mt-4 hidden gap-2 text-xs sm:grid sm:grid-cols-6">
          {SCAN_STEPS.map((label, i) => {
            const state = scan.status === 'done' || i < scan.step ? 'done' : i === scan.step ? 'active' : 'todo';
            return (
              <li key={label} className={`flex items-center gap-1.5 ${state === 'active' ? 'font-semibold text-ink' : state === 'done' ? 'text-ink-muted' : 'text-ink-subtle'}`}>
                <span className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full ${state === 'done' ? 'bg-primary text-primary-on' : state === 'active' ? 'border-2 border-ink' : 'border border-line-control'}`}>
                  {state === 'done' && <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />}
                </span>
                {label}
              </li>
            );
          })}
        </ol>
      </div>

      {jobPhase && (
        <div className="flex gap-2 border-b border-line px-5 py-3 sm:px-7" role="tablist" aria-label="Ansicht">
          {([['jobs', 'Stellen', jobs.length + lockedJobs], ['firms', 'Firmen', rows.length + hidden]] as const).map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => setPicked(key)}
              className={`inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${view === key ? 'border-primary bg-primary text-primary-on' : 'border-line-control bg-surface-raised text-ink-muted hover:border-ink hover:text-ink'}`}
            >
              {label}<span className="text-xs tabular-nums opacity-80">{n}</span>
            </button>
          ))}
        </div>
      )}

      {view === 'jobs' ? (
        <div className="max-h-[62vh] overflow-y-auto p-3 sm:p-4" aria-live="polite">
          {jobs.length || lockedJobs ? (
            <JobList items={jobs} locked={lockedJobs} empty="" />
          ) : (
            <div className="flex items-center justify-center gap-3 px-6 py-16 text-ink-muted">
              <span className="h-2 w-2 animate-ping rounded-full bg-accent" aria-hidden="true" />
              Die ersten passenden Stellen erscheinen gleich hier.
            </div>
          )}
        </div>
      ) : (
      <div className="relative">
        {rows.length ? (
          <ul
            ref={box}
            onWheel={() => setFollow(false)}
            onTouchMove={() => setFollow(false)}
            className="relative max-h-[62vh] divide-y divide-line overflow-y-auto"
            aria-label="Gefundene Firmen"
          >
            {rows.map((r) => {
              const delay = delays[r.employer_id];
              return <CompanyItem key={r.employer_id} row={r} animate={delay !== undefined} delayMs={delay} />;
            })}
          </ul>
        ) : (
          <div className="flex items-center justify-center gap-3 px-6 py-16 text-ink-muted">
            <span className="h-2 w-2 animate-ping rounded-full bg-accent" aria-hidden="true" />
            Die ersten Firmen erscheinen gleich hier.
          </div>
        )}
        {hidden > 0 && <div className="border-t border-line px-3 pb-3"><LockedTeaser count={hidden} kind="employers" compact /></div>}
        {!follow && live && (
          <button type="button" onClick={() => setFollow(true)} className="btn btn-sm btn-secondary absolute bottom-4 right-4 shadow-menu">
            <Locate className="h-4 w-4" aria-hidden="true" />Live folgen
          </button>
        )}
      </div>
      )}
      {live && counts.open > 0 && scan.step >= 2 && (
        <p className="border-t border-line px-5 py-3 text-sm text-ink-subtle sm:px-7">Du kannst die Seite schließen. Das Ergebnis kommt auch per Mail.</p>
      )}
    </section>
  );
}
