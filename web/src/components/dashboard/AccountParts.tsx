import { Download, Trash2 } from 'lucide-react';
import { deleteDocument } from '@/app/dashboard/konto/actions';

/** Bausteine der Kontoseite (auch in der Vorschau /vorschau/konto genutzt). */
export type Doc = { path: string; name: string; ext: string; size: number; created: string | null; url: string | null };

function fileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Eine hochgeladene Datei als kleine Karte: Dateityp, Name, Größe, Datum, Herunterladen und Löschen. */
export function FileCard({ doc, extra }: { doc: Doc; extra?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 rounded-lg border border-line bg-surface-raised p-4">
      <span className="flex h-12 w-10 flex-shrink-0 flex-col items-center justify-end rounded-[4px] border border-line bg-surface-muted pb-1.5 text-[10px] font-bold tracking-wide text-ink-muted shadow-[inset_-8px_8px_0_-6px_var(--surface-raised)]">
        {doc.ext}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{doc.name}</p>
        <p className="mt-0.5 text-xs text-ink-subtle">{fileSize(doc.size)}{doc.created ? ` · ${new Date(doc.created).toLocaleDateString('de-DE')}` : ''}</p>
        {extra && <div className="mt-1 -ml-2.5">{extra}</div>}
      </div>
      <div className="flex flex-shrink-0 gap-0.5">
        {doc.url && (
          <a href={doc.url} className="flex h-8 w-8 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-muted hover:text-ink" aria-label={`${doc.name} herunterladen`} title="Herunterladen">
            <Download className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
        <form action={deleteDocument}>
          <input type="hidden" name="path" value={doc.path} />
          <button type="submit" className="flex h-8 w-8 items-center justify-center rounded-md text-ink-subtle hover:bg-danger-soft hover:text-danger" aria-label={`${doc.name} löschen`} title="Löschen">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}

/** Abschnitt im Stil einer Einstellungsseite: links Titel und Erklärung, rechts der Inhalt. */
export function Section({ id, title, text, children }: { id: string; title: string; text?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-4 border-t border-line pt-8 md:grid-cols-[240px_minmax(0,1fr)] md:gap-10">
      <div>
        <h2 id={id} className="font-bold">{title}</h2>
        {text && <p className="mt-1 text-sm text-ink-muted">{text}</p>}
      </div>
      <div>{children}</div>
    </section>
  );
}

