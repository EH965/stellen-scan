'use client';

import { useState } from 'react';
import { FileUp, Loader2, Trash2 } from 'lucide-react';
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

/** Layout-Vorlage im Konto: hochladen, Zuordnung prüfen und bestätigen, danach Test-Anschreiben als PDF-Vorschau. */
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
    if (v) take(v);
  }

  async function confirm() {
    const v = await request('save', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ roles }) });
    if (!v) return;
    take(v);
    if (v.confirmed) void test.start({ test: true });
  }

  async function remove() {
    if (!window.confirm('Vorlage wirklich entfernen?')) return;
    const ok = await request('delete', { method: 'DELETE' });
    if (ok) {
      setTpl(null);
      test.reset();
    }
  }

  const uploadZone = (label: string) => (
    <label className={`relative flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line-control bg-surface-raised p-5 text-sm hover:border-ink ${working ? 'pointer-events-none opacity-60' : ''}`}>
      <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" onChange={(e) => e.currentTarget.files?.[0] && upload(e.currentTarget.files[0])} aria-label={label} disabled={Boolean(working)} />
      {working === 'upload' ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <FileUp className="h-5 w-5 text-ink-muted" aria-hidden="true" />}
      <span>
        <span className="font-semibold">{working === 'upload' ? 'Vorlage wird gelesen … (bis zu einer Minute)' : label}</span>
        <span className="block text-ink-subtle">Nur Word (.docx), bis 5 MB</span>
      </span>
    </label>
  );

  const shown = (tpl?.paragraphs ?? []).filter((p) => p.text.trim() || p.objects || p.images);
  const changed = tpl ? tpl.paragraphs.some((p) => roles[p.id] !== p.role) : false;

  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-muted">
        Lade ein echtes Anschreiben von dir als Word-Datei hoch. Wir übernehmen dein Layout exakt und tauschen nur Datum, Empfänger, Betreff, Anrede und Brieftext aus.
        Damit dein Layout exakt erhalten bleibt, brauchen wir die Word-Datei; ein PDF geht dafür nicht.
      </p>
      {problem && <ProblemBox problem={problem} />}
      {!tpl && uploadZone('Word-Vorlage hierher ziehen oder auswählen')}

      {tpl && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm"><span className="font-semibold">{tpl.name}</span>{tpl.confirmed ? <span className="badge badge-positive ml-2">Bestätigt</span> : <span className="badge badge-warning ml-2">Bitte prüfen</span>}</p>
            <button type="button" onClick={remove} disabled={Boolean(working)} className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold text-ink-muted hover:bg-danger-soft hover:text-danger">
              <Trash2 className="h-4 w-4" aria-hidden="true" />Entfernen
            </button>
          </div>

          {tpl.checks.length > 0 && (
            <ul className="space-y-2">
              {tpl.checks.map((c) => <li key={c.text} className={`rounded-lg p-3 text-sm ${CHECK_STYLE[c.level]}`}>{c.text}</li>)}
            </ul>
          )}

          <div>
            <h3 className="mb-1 text-sm font-semibold">Was wird ersetzt?</h3>
            <p className="mb-3 text-sm text-ink-muted">Prüfe die Zuordnung und korrigiere sie, wenn nötig. „Bleibt wie es ist“ fassen wir nie an.</p>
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

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={confirm} disabled={Boolean(working) || test.busy} className="btn btn-sm btn-primary">
              {working === 'save' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {tpl.confirmed && !changed ? 'Test-Anschreiben erzeugen' : 'Zuordnung bestätigen und testen'}
            </button>
            <span className="text-sm text-ink-muted">Längenbudget: {tpl.budget} Zeichen Brieftext</span>
          </div>
          {uploadZone('Andere Vorlage hochladen')}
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
