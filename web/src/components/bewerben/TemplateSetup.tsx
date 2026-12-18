'use client';

import { useState } from 'react';
import { FileUp, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { ApplicationPanel, ProblemBox } from './ApplicationPanel';
import { useApplication, type Problem } from './useApplication';

/** Rollen wie in lib/bewerben/docx/template.ts (hier ohne Server-Code). */
const ROLE_LABELS: Record<string, string> = {
  datum: 'Datum',
  empfaenger_firma: 'Empfänger: Firma',
  empfaenger_ansprechpartner: 'Empfänger: Ansprechpartner',
  empfaenger_adresse: 'Empfänger: Adresse',
  betreff: 'Betreff',
  anrede: 'Anrede',
  brieftext: 'Brieftext',
  fix: 'Bleibt wie es ist',
};

export type TemplatePara = { id: string; label: string; where: string; text: string; objects: number; images: number; role: string };
export type TemplateView = { name: string; paragraphs: TemplatePara[]; checks: { level: 'fehler' | 'warnung' | 'hinweis'; text: string }[]; budget: number; confirmed: boolean };

const CHECK_STYLE = { fehler: 'bg-danger-soft', warnung: 'bg-warning-soft', hinweis: 'border border-line bg-surface-muted' };

/** Anschreiben 1 = Layout-Vorlage im Konto: hochladen, die KI ordnet zu, das Test-Anschreiben (PDF-Vorschau) entsteht sofort.
 *  Die Zuordnung lässt sich jederzeit ansehen und ändern. */
export default function TemplateSetup({ initial }: { initial: TemplateView | null }) {
  const [tpl, setTpl] = useState<TemplateView | null>(initial);
  const [roles, setRoles] = useState<Record<string, string>>(() => Object.fromEntries((initial?.paragraphs ?? []).map((p) => [p.id, p.role])));
  const [problem, setProblem] = useState<Problem | null>(null);
  const [working, setWorking] = useState<null | 'upload' | 'save' | 'delete'>(null);
  const test = useApplication();

  const take = (v: TemplateView) => {
    setTpl(v);
    setRoles(Object.fromEntries(v.paragraphs.map((p) => [p.id, p.role])));
  };

  async function request(kind: 'upload' | 'save' | 'delete', init: RequestInit): Promise<TemplateView | null> {
    setWorking(kind);
    setProblem(null);
    try {
      const res = await fetch('/api/bewerben/vorlage', init);
      const data = await res.json().catch(() => ({ error: 'Keine Antwort vom Server.' }));
      if (!res.ok) {
        setProblem(data as Problem);
        return null;
      }
      return data as TemplateView;
    } finally {
      setWorking(null);
    }
  }

  async function upload(file: File) {
    test.reset();
    const form = new FormData();
    form.append('file', file);
    const v = await request('upload', { method: 'POST', body: form });
    if (!v) return;
    take(v);
    if (v.confirmed) void test.start({ test: true });
  }

  async function confirm() {
    const v = await request('save', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ roles }) });
    if (!v) return;
    take(v);
    if (v.confirmed) void test.start({ test: true });
  }

  async function remove() {
    if (!window.confirm('Anschreiben 1 wirklich entfernen? Ohne Anschreiben 1 kann die KI keine Anschreiben erstellen.')) return;
    const ok = await request('delete', { method: 'DELETE' });
    if (ok) {
      setTpl(null);
      test.reset();
    }
  }

  const fileInput = (label: string) => (
    <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-wait" onChange={(e) => e.currentTarget.files?.[0] && upload(e.currentTarget.files[0])} aria-label={label} disabled={Boolean(working)} />
  );
  const reading = working === 'upload';

  const shown = (tpl?.paragraphs ?? []).filter((p) => p.text.trim() || p.objects || p.images);
  const changed = tpl ? tpl.paragraphs.some((p) => roles[p.id] !== p.role) : false;

  const table = tpl && (
    <div>
      <p className="mb-3 text-sm text-ink-muted">Was soll in jedem neuen Anschreiben ersetzt werden? Prüfe die Zuordnung und korrigiere sie, wenn nötig. „Bleibt wie es ist“ fassen wir nie an.</p>
      <div className="divide-y divide-line rounded-lg border border-line">
        {shown.map((p) => (
          <div key={p.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-center">
            <div className="min-w-0">
              <p className="truncate text-sm">{p.text.trim() || (p.images ? '[Bild, z. B. Unterschrift]' : '[Objekt]')}</p>
              <p className="text-xs text-ink-subtle">{p.label}</p>
            </div>
            <select aria-label={`Rolle für: ${p.text.slice(0, 40)}`} className="input h-9 text-sm" value={roles[p.id] ?? 'fix'} onChange={(e) => setRoles({ ...roles, [p.id]: e.target.value })}>
              {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {problem && <ProblemBox problem={problem} />}

      {!tpl && (
        <div className="relative flex min-h-[132px] flex-col items-center justify-center rounded-lg border-[1.5px] border-dashed border-line-control bg-surface-raised px-4 py-5 text-center transition-colors hover:border-ink hover:bg-surface-muted">
          {fileInput('Anschreiben 1 hochladen')}
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted text-ink">
            {reading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <FileUp className="h-5 w-5" aria-hidden="true" />}
          </span>
          <span className="mt-3 text-sm font-semibold text-ink">{reading ? 'Wird gelesen … (bis zu einer Minute)' : 'Anschreiben 1 hinzufügen'}</span>
          {!reading && <span className="mt-1 text-xs text-ink-subtle">Word (.docx) · bestimmt das Layout</span>}
        </div>
      )}

      {tpl && (
        <>
          <div className="flex items-center gap-4 rounded-lg border border-line bg-surface-raised p-4">
            <span className="flex h-12 w-10 flex-shrink-0 flex-col items-center justify-end rounded-[4px] border border-line bg-surface-muted pb-1.5 text-[10px] font-bold tracking-wide text-ink-muted" aria-hidden="true">DOCX</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{tpl.name}</p>
              <p className="mt-1">{tpl.confirmed ? <span className="badge badge-positive">Bereit</span> : <span className="badge badge-warning">Bitte Zuordnung prüfen</span>}</p>
            </div>
            <div className="flex flex-shrink-0 items-center gap-0.5">
              <span className="relative inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold text-ink hover:bg-surface-muted">
                {fileInput('Anschreiben 1 ersetzen')}
                {reading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
                {reading ? 'Wird gelesen …' : 'Ersetzen'}
              </span>
              <button type="button" onClick={remove} disabled={Boolean(working)} className="flex h-8 w-8 items-center justify-center rounded-md text-ink-subtle hover:bg-danger-soft hover:text-danger" aria-label="Anschreiben 1 entfernen" title="Entfernen">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {tpl.checks.length > 0 && (
            <ul className="space-y-2">
              {tpl.checks.map((c) => <li key={c.text} className={`rounded-lg p-3 text-sm ${CHECK_STYLE[c.level]}`}>{c.text}</li>)}
            </ul>
          )}

          {tpl.confirmed && !changed ? (
            <details className="group">
              <summary className="cursor-pointer text-sm font-semibold text-ink-muted hover:text-ink">Zuordnung ansehen oder ändern</summary>
              <div className="mt-3">{table}</div>
            </details>
          ) : table}

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={confirm} disabled={Boolean(working) || test.busy} className="btn btn-sm btn-primary">
              {working === 'save' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {changed ? 'Änderungen speichern und testen' : tpl.confirmed ? 'Neues Test-Anschreiben' : 'Zuordnung speichern und testen'}
            </button>
            <span className="text-sm text-ink-muted">Platz für {tpl.budget} Zeichen Brieftext</span>
          </div>
        </>
      )}

      {(test.app || test.problem) && (
        <div className="rounded-lg border border-line p-5">
          <h3 className="mb-4 text-sm font-semibold">Test-Anschreiben zu einer Beispielstelle</h3>
          <ApplicationPanel app={test.app} problem={test.problem} busy={test.busy} send={test.send} />
        </div>
      )}
    </div>
  );
}
