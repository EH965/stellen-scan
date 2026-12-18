import Link from 'next/link';
import { createServiceClient } from '@/lib/supabase/service';
import { entitled, planNames } from '@/lib/bewerben/config';
import { loadDocs } from '@/lib/bewerben/store';
import { templateView } from '@/lib/bewerben/vorlage';
import TemplateSetup from './TemplateSetup';

/** Abschnitt "Layout-Vorlage" im Konto (nur bei eingeschaltetem "Mit KI bewerben"). */
export default async function TemplateSection({ userId }: { userId: string }) {
  const service = createServiceClient();
  const [ok, docs] = await Promise.all([entitled(service, userId), loadDocs(service, userId)]);
  if (!ok) {
    return (
      <p className="text-sm text-ink-muted">
        Mit deiner Word-Vorlage erstellen wir zu jeder Stelle ein persönliches Anschreiben in deinem Layout. Das ist im Abo „{planNames()}“ enthalten.{' '}
        <Link href="/dashboard/abo" className="font-semibold text-ink underline underline-offset-2">Zum Abo</Link>
      </p>
    );
  }
  return <TemplateSetup initial={docs.template ? templateView(docs.template) : null} />;
}
