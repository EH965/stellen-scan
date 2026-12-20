import Link from 'next/link';
import { createServiceClient } from '@/lib/supabase/service';
import { entitled, planNames } from '@/lib/bewerben/config';
import { loadDocs } from '@/lib/bewerben/store';
import { templateView } from '@/lib/bewerben/vorlage';
import DocumentUpload from '@/components/dashboard/DocumentUpload';
import { FileCard, type Doc } from '@/components/dashboard/AccountParts';
import TemplateSetup, { type TemplateView } from './TemplateSetup';

const MAX = 3;

/** Anleitung über den Anschreiben-Feldern. */
const STEPS: [string, string][] = [
  ['Anschreiben 1 hochladen.', 'Nimm ein Anschreiben, das du schon geschrieben hast, als Word-Datei (.docx). Es bestimmt das Layout deiner neuen Anschreiben.'],
  ['Zuordnung prüfen.', 'Wir erkennen Datum, Empfänger, Betreff, Anrede und Brieftext und passen sie zu jeder Stelle automatisch an.'],
  ['Bis zu zwei weitere Anschreiben hochladen.', 'Sie zeigen der KI deinen Schreibstil und persönliche Informationen. Lade am besten ein deutsches und ein englisches hoch, denn die KI schreibt in der Sprache der Stellenanzeige.'],
  ['Bewerben.', 'Klicke bei einer Stelle auf „Mit KI bewerben“. Nach etwa 10 Sekunden ist dein Anschreiben als Word-Datei fertig.'],
];

/** Bewerbungsunterlagen bei eingeschaltetem "Mit KI bewerben": ein Lebenslauf (PDF oder Word) und drei Felder für
 *  Anschreiben, alle als Word. Anschreiben 1 ist zugleich die Layout-Vorlage, 2 und 3 zeigen der KI den Schreibstil. */
export default async function ApplicationDocs({ userId, cv, letters }: { userId: string; cv: Doc | undefined; letters: Doc[] }) {
  const service = createServiceClient();
  const [ok, docs] = await Promise.all([entitled(service, userId), loadDocs(service, userId)]);
  // Nach der Probe bleibt das eingerichtete Anschreiben 1 sichtbar
  return <ApplicationDocsView ok={ok || Boolean(docs.template)} plan={planNames()} template={docs.template ? templateView(docs.template) : null} cv={cv} letters={letters} />;
}

/** Nur die Darstellung (auch für Vorschauen mit Beispieldaten). */
export function ApplicationDocsView({ ok, plan, template, cv, letters }: { ok: boolean; plan: string; template: TemplateView | null; cv: Doc | undefined; letters: Doc[] }) {
  const count = (template ? 1 : 0) + letters.length;
  // Anschreiben 2 und 3; ältere Uploads (früher bis zu drei, auch PDF) bleiben sichtbar, bis man sie löscht
  const slots = Math.max(MAX - 1, letters.length);

  return (
    <>
      <h3 className="mb-3 text-sm font-semibold">Lebenslauf</h3>
      {cv ? (
        <FileCard doc={cv} extra={<DocumentUpload kind="lebenslauf" variant="link" title="Ersetzen" accept=".pdf,.docx" />} />
      ) : (
        <DocumentUpload kind="lebenslauf" title="Lebenslauf hierher ziehen oder auswählen" hint="PDF oder Word, bis 5 MB" accept=".pdf,.docx" />
      )}

      <h3 className="mb-1 mt-8 flex items-baseline justify-between text-sm font-semibold">
        Anschreiben
        <span className="font-normal text-ink-subtle">{Math.min(count, MAX)} von {MAX}</span>
      </h3>
      <ol className="mb-6 space-y-3 rounded-lg border border-line bg-surface-muted p-4 text-sm text-ink-muted">
        {STEPS.map(([lead, text], i) => (
          <li key={lead} className="flex gap-3">
            <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-surface" aria-hidden="true">{i + 1}</span>
            <span className="pt-0.5"><span className="font-semibold text-ink">{lead}</span> {text}</span>
          </li>
        ))}
      </ol>

      <div id="vorlage" className="scroll-mt-24">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-subtle">Anschreiben 1 · Layout</p>
        {ok ? (
          <TemplateSetup initial={template} />
        ) : (
          <div className="rounded-lg border border-line bg-surface-muted p-4 text-sm text-ink-muted">
            Aus Anschreiben 1 erstellt die KI zu jeder Stelle ein neues Anschreiben in deinem Layout. Das ist in den Abos „{plan}“ enthalten.{' '}
            <Link href="/dashboard/abo" className="font-semibold text-ink underline underline-offset-2">Zum Abo</Link>
          </div>
        )}
      </div>

      <div className="mt-6 space-y-6">
        {Array.from({ length: slots }, (_, i) => (
          <div key={letters[i]?.path ?? `frei-${i}`}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-subtle">Anschreiben {i + 2}</p>
            {letters[i] ? (
              <FileCard doc={letters[i]} />
            ) : (
              <DocumentUpload kind="anschreiben" variant="tile" title={`Anschreiben ${i + 2} hinzufügen`} hint="Word (.docx) · zeigt der KI deinen Schreibstil" accept=".docx" />
            )}
          </div>
        ))}
      </div>
    </>
  );
}
