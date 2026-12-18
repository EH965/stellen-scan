'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Download, FileText, Loader2, TriangleAlert } from 'lucide-react';
import type { AppView, Problem } from './useApplication';

const STAGES = ['Stellenbeschreibung laden', 'Anschreiben schreiben', 'Dokument erstellen'];

const PHASES: Record<string, string> = {
  laden: 'Anzeige wird geladen …',
  browser: 'Anzeige wird im Browser geöffnet …',
  pruefen: 'Firma und Ansprechpartner werden gelesen …',
  entwurf: 'Die KI schreibt dein Anschreiben …',
  ueberarbeiten: 'Der Text wird noch einmal überarbeitet …',
  rendern: 'Word-Datei und PDF werden erstellt …',
  kuerzen: 'Der Text ist länger als eine Seite und wird gekürzt …',
};

/** Fortschritt in drei Schritten. */
export function Progress({ app }: { app: AppView | null }) {
  const stage = app?.status === 'done' ? 4 : (app?.stage ?? 1);
  return (
    <ol className="space-y-3" aria-label="Fortschritt">
      {STAGES.map((label, i) => {
        const n = i + 1;
        const done = stage > n;
        const active = stage === n && (app?.status === 'running' || app?.status === 'input');
        const spinning = active && app?.status === 'running';
        return (
          <li key={label} className="flex items-center gap-3 text-sm">
            <span className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border ${done ? 'border-positive bg-positive-soft text-positive' : active ? 'border-accent text-accent' : 'border-line text-ink-subtle'}`}>
              {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : spinning ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : n}
            </span>
            <span className={done || active ? 'font-semibold text-ink' : 'text-ink-subtle'}>{label}</span>
            {done && <span className="sr-only">(erledigt)</span>}
          </li>
        );
      })}
      {app?.status === 'running' && app.phase && PHASES[app.phase] && <li className="pl-9 text-sm text-ink-muted" aria-live="polite">{PHASES[app.phase]}</li>}
    </ol>
  );
}

export function ProblemBox({ problem }: { problem: Problem }) {
  return (
    <div className="flex gap-3 rounded-lg bg-danger-soft p-4 text-sm" role="alert">
      <TriangleAlert className="mt-0.5 h-4 w-4 flex-shrink-0 text-danger" aria-hidden="true" />
      <div>
        <p className="text-ink">{problem.error}</p>
        {problem.link && <Link href={problem.link} className="mt-1 inline-flex font-semibold underline underline-offset-2">{problem.link.startsWith('/dashboard/abo') ? 'Zum Abo' : 'Zu deinen Unterlagen'}</Link>}
      </div>
    </div>
  );
}

/** Fehlt die Beschreibung: Nutzer fügt den Text der Anzeige ein. */
export function DescriptionForm({ app, busy, onSubmit }: { app: AppView; busy: boolean; onSubmit: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit(text); }}>
      <p className="text-sm text-ink-muted">{app.message ?? 'Bitte kopiere den Text der Anzeige hier hinein.'}</p>
      <label className="label" htmlFor="beschreibung">Stellenbeschreibung</label>
      <textarea id="beschreibung" className="input h-48 py-2" value={text} onChange={(e) => setText(e.target.value)} placeholder="Aufgaben, Anforderungen, Ansprechpartner …" required minLength={200} />
      <button type="submit" className="btn btn-sm btn-primary" disabled={busy || text.trim().length < 200}>{busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}Weiter</button>
    </form>
  );
}

/** Fehlen Ansprechpartner oder Anschrift: kurz ergänzen oder leer lassen. Nichts wird erfunden. */
export function CompanyForm({ app, busy, onSubmit }: { app: AppView; busy: boolean; onSubmit: (data: unknown) => void }) {
  const f = app.facts;
  const [firma, setFirma] = useState(f?.firma ?? '');
  const [anrede, setAnrede] = useState<string>(f?.anrede_ansprechpartner ?? '');
  const [person, setPerson] = useState(f?.ansprechpartner ?? '');
  const [street, setStreet] = useState(f?.adresse?.[0] ?? '');
  const [town, setTown] = useState(f?.adresse?.slice(1).join(', ') ?? '');
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit({ firmendaten: { firma, anrede_ansprechpartner: anrede, ansprechpartner: person, adresse: [street, town] } }); }}>
      <p className="text-sm text-ink-muted">{app.message}</p>
      <div>
        <label className="label" htmlFor="firma">Firma</label>
        <input id="firma" className="input" value={firma} onChange={(e) => setFirma(e.target.value)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-[120px_minmax(0,1fr)]">
        <div>
          <label className="label" htmlFor="anrede">Anrede</label>
          <select id="anrede" className="input" value={anrede} onChange={(e) => setAnrede(e.target.value)}>
            <option value="">–</option>
            <option value="Frau">Frau</option>
            <option value="Herr">Herr</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="person">Ansprechpartner (optional)</label>
          <input id="person" className="input" value={person} onChange={(e) => setPerson(e.target.value)} placeholder="z. B. Dr. Erika Muster" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="strasse">Straße und Hausnummer (optional)</label>
        <input id="strasse" className="input" value={street} onChange={(e) => setStreet(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="ort">PLZ und Ort (optional)</label>
        <input id="ort" className="input" value={town} onChange={(e) => setTown(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}Anschreiben erstellen</button>
    </form>
  );
}

/** Fertig: PDF-Vorschau und Downloads. */
export function Result({ app }: { app: AppView }) {
  const base = `/api/bewerben/${app.id}/datei`;
  return (
    <div className="space-y-4">
      {app.notice && <p className="rounded-lg bg-warning-soft p-3 text-sm text-ink">{app.notice}</p>}
      {app.hasPdf && (
        <iframe title="Vorschau des Anschreibens" src={`${base}?format=pdf&ansehen=1#toolbar=0&view=FitH`} className="h-[420px] w-full rounded-lg border border-line bg-surface-muted" />
      )}
      <div className="flex flex-wrap gap-2">
        {app.hasDocx && <a href={`${base}?format=docx`} className="btn btn-sm btn-primary"><FileText className="h-4 w-4" aria-hidden="true" />Word herunterladen</a>}
        {app.hasPdf && <a href={`${base}?format=pdf`} className="btn btn-sm btn-secondary"><Download className="h-4 w-4" aria-hidden="true" />PDF herunterladen</a>}
      </div>
      <p className="text-xs text-ink-subtle">Bitte lies das Anschreiben vor dem Absenden. Die KI nutzt nur deinen Lebenslauf, kann sich aber irren.</p>
    </div>
  );
}

/** Alles zusammen: Fortschritt, Eingaben, Fehler, Ergebnis. */
export function ApplicationPanel({ app, problem, busy, send }: { app: AppView | null; problem: Problem | null; busy: boolean; send: (input: unknown) => void }) {
  return (
    <div className="space-y-5">
      {app?.status !== 'done' && <Progress app={app} />}
      {problem && <ProblemBox problem={problem} />}
      {app?.status === 'failed' && app.error && <ProblemBox problem={{ error: app.error, link: /Anschreiben 1|Vorlage|Unterlagen|Lebenslauf/.test(app.error) ? '/dashboard/konto#vorlage' : null }} />}
      {app?.needs === 'beschreibung' && <DescriptionForm app={app} busy={busy} onSubmit={(t) => send({ beschreibung: t })} />}
      {app?.needs === 'firmendaten' && <CompanyForm app={app} busy={busy} onSubmit={send} />}
      {app?.status === 'done' && <Result app={app} />}
    </div>
  );
}
