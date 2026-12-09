import { notFound } from 'next/navigation';
import DocumentUpload from '@/components/dashboard/DocumentUpload';
import PasswordForm from '@/components/dashboard/PasswordForm';
import DeleteAccount from '@/components/dashboard/DeleteAccount';
import { FileCard, Section, type Doc } from '@/components/dashboard/AccountParts';

/** Nur lokal in der Entwicklung: Kontoseite mit Beispieldaten, ohne Anmeldung (Aktionen funktionieren hier nicht). */
export default function AccountPreview() {
  if (process.env.NODE_ENV !== 'development') notFound();
  const cv: Doc = { path: 'x/lebenslauf/1-cv.pdf', name: 'Lebenslauf_Max_Muster.pdf', ext: 'PDF', size: 412_000, created: '2026-12-01T10:00:00Z', url: null };
  const letter: Doc = { path: 'x/anschreiben/1-a.docx', name: 'Anschreiben_Airbus.docx', ext: 'DOCX', size: 38_000, created: '2026-11-20T10:00:00Z', url: null };
  return (
    <main className="bg-surface-muted px-4 py-10">
      <div className="mx-auto max-w-4xl">
        <div className="overflow-hidden rounded-lg border border-line bg-surface-raised">
      <header className="flex flex-col gap-5 border-b border-line bg-surface-muted px-6 py-7 sm:flex-row sm:items-center sm:px-8">
          <span className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-full bg-accent text-xl font-bold text-surface">MM</span>
          <div className="min-w-0 flex-1"><h1 className="text-2xl font-bold">Max Muster</h1><p className="mt-0.5 text-ink-muted">max@beispiel.de</p></div>
          <dl className="flex gap-8 text-sm sm:text-right">
            <div><dt className="text-ink-subtle">Abo</dt><dd className="mt-0.5 font-semibold">Täglich</dd></div>
            <div><dt className="text-ink-subtle">Dabei seit</dt><dd className="mt-0.5 font-semibold">November 2026</dd></div>
          </dl>
        </header>
        <div className="divide-y divide-line">
          <Section id="u" title="Unterlagen" text="Dein Lebenslauf und bis zu 3 Anschreiben, die du schon geschrieben hast. Nur du siehst sie.">
            <h3 className="mb-3 text-sm font-semibold">Lebenslauf</h3>
            <FileCard doc={cv} extra={<DocumentUpload kind="lebenslauf" variant="link" title="Ersetzen" accept=".pdf" />} />
            <h3 className="mb-3 mt-8 flex items-baseline justify-between text-sm font-semibold">Anschreiben<span className="font-normal text-ink-subtle">1 von 3</span></h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <FileCard doc={letter} />
              <DocumentUpload kind="anschreiben" variant="tile" title="Anschreiben hinzufügen" hint="PDF, Word oder Text" accept=".pdf" />
            </div>
            <h3 className="mb-3 mt-8 text-sm font-semibold">Leerer Zustand</h3>
            <DocumentUpload kind="lebenslauf" title="Lebenslauf hierher ziehen oder auswählen" hint="PDF oder Word, bis 5 MB" accept=".pdf" />
          </Section>
          <Section id="p" title="Passwort" text="Zur Sicherheit fragen wir dein aktuelles Passwort ab.">
            <div className="max-w-xl"><PasswordForm email="max@beispiel.de" /></div>
          </Section>
          <Section id="l" title="Konto löschen" text="Dein Konto und alle Daten daran endgültig entfernen.">
            <div className="max-w-xl"><DeleteAccount hasSubscription /></div>
          </Section>
        </div>
        </div>
      </div>
    </main>
  );
}
