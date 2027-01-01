'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Check, ExternalLink, Loader2, Pencil, RotateCcw, Trash2, X } from 'lucide-react';
import { setCareersUrl, toggleEmployer, type FormState } from '@/app/actions';
import CompanyLogo from './CompanyLogo';
import type { CareersStatus, CompanyRow } from '@/lib/types';

const VIA: Record<string, string> = {
  arbeitsagentur: 'Jobbörse', osm: 'Region', ki: 'KI-Recherche', katalog: 'Branchenkatalog', wikidata: 'Wikidata',
  wunsch: 'Wunschfirma', manual: 'selbst eingetragen', top: 'Top-Arbeitgeber', speicher: 'Stellendatenbank', exa: 'Exa-Recherche',
};

export function StatusIcon({ status, note }: { status: CareersStatus; note?: string | null }) {
  if (status === 'ok') {
    return (
      <span title={note || 'Karriereseite erreichbar'} className="animate-pop flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-positive-soft text-positive">
        <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
        <span className="sr-only">Karriereseite erreichbar</span>
      </span>
    );
  }
  if (status === 'missing' || status === 'error') {
    return (
      <span title={note || (status === 'missing' ? 'Keine Karriereseite gefunden' : 'Karriereseite nicht erreichbar')} className="animate-pop flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
        <X className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
        <span className="sr-only">{status === 'missing' ? 'Keine Karriereseite gefunden' : 'Karriereseite nicht erreichbar'}</span>
      </span>
    );
  }
  if (status === 'searching' || status === 'checking') {
    return (
      <span title={status === 'searching' ? 'Sucht Karriereseite' : 'Prüft Zugriff'} className="flex h-6 w-6 flex-shrink-0 items-center justify-center text-ink-muted">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        <span className="sr-only">{status === 'searching' ? 'Sucht Karriereseite' : 'Prüft Zugriff'}</span>
      </span>
    );
  }
  return (
    <span title="Wartet" className="flex h-6 w-6 flex-shrink-0 items-center justify-center">
      <span className="h-2 w-2 rounded-full bg-silver" />
      <span className="sr-only">Wartet</span>
    </span>
  );
}

function prettyUrl(url: string) {
  try {
    const u = new URL(url);
    const path = u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '');
    return u.hostname.replace(/^www\./, '') + path;
  } catch {
    return url;
  }
}

function careersText(r: CompanyRow) {
  if (r.careers_status === 'searching') return 'Karriereseite wird gesucht …';
  if (r.careers_status === 'checking') return 'Zugriff wird geprüft …';
  if (r.careers_status === 'queued') return r.careers_note || 'Wartet';
  if (r.careers_status === 'missing') return r.careers_note || 'Keine Karriereseite gefunden';
  return null;
}

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn btn-sm btn-primary">
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {pending ? 'Wird geprüft …' : 'Speichern'}
    </button>
  );
}

function CareersForm({ row, onDone }: { row: CompanyRow; onDone: () => void }) {
  const [state, action] = useActionState<FormState, FormData>(async (prev, fd) => {
    const res = await setCareersUrl(prev, fd);
    if (res.ok) onDone();
    return res;
  }, {});
  const id = `careers-${row.employer_id}`;
  return (
    <form action={action} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start">
      <input type="hidden" name="employer_id" value={row.employer_id} />
      <div className="flex-1">
        <label htmlFor={id} className="sr-only">Karriereseite von {row.employers?.name}</label>
        <input id={id} name="careers_url" type="text" inputMode="url" required autoFocus className="input" defaultValue={row.careers_url ?? ''} placeholder="https://firma.de/karriere" />
        {state.error && <p className="mt-1 text-xs text-danger" role="alert">{state.error}</p>}
      </div>
      <div className="flex gap-2">
        <SaveButton />
        <button type="button" onClick={onDone} className="btn btn-sm btn-quiet">Abbrechen</button>
      </div>
    </form>
  );
}

export function CompanyItem({ row, manage, animate, delayMs }: { row: CompanyRow; manage?: boolean; animate?: boolean; delayMs?: number }) {
  const [editing, setEditing] = useState(false);
  const name = row.employers?.name ?? 'Firma';
  const meta = [row.employers?.city, row.distance_km != null ? `${Math.round(row.distance_km)} km` : null, row.found_via ? VIA[row.found_via] : null].filter(Boolean).join(' · ');
  const text = careersText(row);
  const hasLink = row.careers_url && ['ok', 'error', 'checking'].includes(row.careers_status);
  const fixable = manage && (row.careers_status === 'missing' || row.careers_status === 'error');

  return (
    <li
      data-status={row.careers_status}
      className={`px-4 py-3 sm:px-5 ${animate ? 'animate-row-in' : ''} ${row.active ? '' : 'opacity-60'}`}
      style={animate && delayMs ? { animationDelay: `${delayMs}ms` } : undefined}
    >
      <div className="flex items-center gap-3 sm:gap-4">
        <CompanyLogo id={row.employer_id} hasLogo={Boolean(row.employers?.logo_url || row.employers?.website)} />
        <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:items-center sm:gap-4">
          <div className="min-w-0">
            <p className="truncate font-semibold">{name}</p>
            {meta && <p className="truncate text-sm text-ink-muted">{meta}</p>}
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-2 sm:mt-0">
            {hasLink ? (
              <a href={row.careers_url!} target="_blank" rel="noopener noreferrer" className="group flex min-w-0 items-center gap-1 text-sm text-ink-muted hover:text-ink" title={row.careers_note || row.careers_url!}>
                <span className="truncate underline decoration-line underline-offset-2 group-hover:decoration-ink">{prettyUrl(row.careers_url!)}</span>
                <ExternalLink className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
              </a>
            ) : (
              <span className="truncate text-sm text-ink-subtle">{text}</span>
            )}
          </div>
        </div>
        <StatusIcon status={row.careers_status} note={row.careers_note} />
        {manage && (
          <div className="flex flex-shrink-0 items-center gap-1">
            {!editing && (
              <button type="button" onClick={() => setEditing(true)} className={`btn btn-sm ${fixable ? 'btn-secondary' : 'btn-quiet'}`} aria-label={`Karriereseite von ${name} ${fixable ? 'eintragen' : 'ändern'}`}>
                {fixable ? 'Eintragen' : <Pencil className="h-4 w-4" aria-hidden="true" />}
              </button>
            )}
            <form action={toggleEmployer}>
              <input type="hidden" name="employer_id" value={row.employer_id} />
              <input type="hidden" name="active" value={String(!row.active)} />
              <button type="submit" className="btn btn-sm btn-quiet" aria-label={`${name} ${row.active ? 'aus der Liste entfernen' : 'wiederherstellen'}`}>
                {row.active ? <Trash2 className="h-4 w-4 md:hidden" aria-hidden="true" /> : <RotateCcw className="h-4 w-4 md:hidden" aria-hidden="true" />}
                <span className="hidden md:inline">{row.active ? 'Entfernen' : 'Wiederherstellen'}</span>
              </button>
            </form>
          </div>
        )}
      </div>
      {manage && row.careers_note && row.careers_status !== 'missing' && !editing && (
        <p className={`ml-12 mt-1 text-xs sm:ml-[52px] ${row.careers_status === 'error' ? 'text-danger' : 'text-ink-subtle'}`}>{row.careers_note}</p>
      )}
      {editing && <div className="sm:ml-[52px]"><CareersForm row={row} onDone={() => setEditing(false)} /></div>}
    </li>
  );
}

const FILTERS = [
  { key: 'alle', label: 'Alle' },
  { key: 'mit', label: 'Mit Karriereseite' },
  { key: 'ohne', label: 'Ohne Karriereseite' },
  { key: 'aus', label: 'Entfernt' },
] as const;

/** Firmenliste zum Nacharbeiten (Tab „Firmen“): filtern, Karriereseiten eintragen, Firmen entfernen und wiederherstellen. */
export default function CompanyList({ rows, initialFilter = 'alle' }: { rows: CompanyRow[]; initialFilter?: string }) {
  const [filter, setFilter] = useState<string>(FILTERS.some((f) => f.key === initialFilter) ? initialFilter : 'alle');
  const count = (key: string) => rows.filter((r) => match(r, key)).length;
  const shown = rows.filter((r) => match(r, filter));

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Firmen filtern">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className={`inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${filter === f.key ? 'border-primary bg-primary text-primary-on' : 'border-line-control bg-surface-raised text-ink-muted hover:border-ink hover:text-ink'}`}
          >
            {f.label}
            <span className="text-xs opacity-80">{count(f.key)}</span>
          </button>
        ))}
      </div>
      {shown.length ? (
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface-raised">
          {shown.map((r) => <CompanyItem key={r.employer_id} row={r} manage />)}
        </ul>
      ) : (
        <div className="rounded-lg border border-line bg-surface-raised px-6 py-12 text-center text-ink-muted">
          {rows.length ? 'Keine Firmen in dieser Ansicht.' : 'Die Firmen erscheinen hier nach dem Stellenscan.'}
        </div>
      )}
    </div>
  );
}

function match(r: CompanyRow, key: string) {
  if (key === 'mit') return r.active && r.careers_status === 'ok';
  if (key === 'ohne') return r.active && (r.careers_status === 'missing' || r.careers_status === 'error');
  if (key === 'aus') return !r.active;
  return true;
}
