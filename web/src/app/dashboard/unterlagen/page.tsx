import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Download, Lock } from 'lucide-react';
import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import DocumentUpload from '@/components/dashboard/DocumentUpload';
import { FileCard, Section } from '@/components/dashboard/AccountParts';
import ApplicationDocs from '@/components/bewerben/ApplicationDocs';
import { enabledFor } from '@/lib/bewerben/config';
import { STYLES, VORLAGEN, isSubscriber, preview } from '@/lib/vorlagen';
import { MAX_LETTERS } from '../konto/docs';
import { listDocs } from '../konto/list';

export const metadata: Metadata = { title: 'Bewerbungsunterlagen' };

export default async function DocumentsPage() {
  const { user } = await getUser();
  if (!user) redirect('/login');

  const [cvs, letters, subscriber] = await Promise.all([
    listDocs(user.id, 'lebenslauf'),
    listDocs(user.id, 'anschreiben'),
    isSubscriber(createServiceClient(), user.id),
  ]);
  const cv = cvs[0];
  const freeSlots = Math.max(0, MAX_LETTERS - letters.length);
  const bewerben = enabledFor(user.id);
  const privacy = <Link href="/datenschutz#konto" className="underline underline-offset-2 hover:text-ink">Datenschutz</Link>;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="overflow-hidden rounded-lg border border-line bg-surface-raised">
        <header className="border-b border-line bg-surface-muted px-6 py-7 sm:px-8">
          <h1 className="text-2xl font-bold">Bewerbungsunterlagen</h1>
          <p className="mt-1 text-ink-muted">Deine Unterlagen für KI-Anschreiben und Vorlagen für Lebenslauf und Anschreiben.</p>
        </header>

        <div className="divide-y divide-line">
          <Section
            id="unterlagen"
            title="Deine Unterlagen"
            text={bewerben
              ? <>Dein Lebenslauf und bis zu {MAX_LETTERS} Anschreiben. Daraus schreibt die KI neue Anschreiben in deinem Stil und Layout. Nur du siehst sie. {privacy}</>
              : <>Dein Lebenslauf und bis zu {MAX_LETTERS} Anschreiben, die du schon geschrieben hast. Nur du siehst sie. {privacy}</>}
          >
            {bewerben ? <ApplicationDocs userId={user.id} cv={cv} letters={letters} /> : (
              <>
                <h3 className="mb-3 text-sm font-semibold">Lebenslauf</h3>
                {cv ? (
                  <FileCard doc={cv} extra={<DocumentUpload kind="lebenslauf" variant="link" title="Ersetzen" accept=".pdf,.docx,.doc" />} />
                ) : (
                  <DocumentUpload kind="lebenslauf" title="Lebenslauf hierher ziehen oder auswählen" hint="PDF oder Word, bis 5 MB" accept=".pdf,.docx,.doc" />
                )}
                <h3 className="mb-3 mt-8 flex items-baseline justify-between text-sm font-semibold">
                  Anschreiben
                  <span className="font-normal text-ink-subtle">{letters.length} von {MAX_LETTERS}</span>
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {letters.map((d) => <FileCard key={d.path} doc={d} />)}
                  {freeSlots > 0 && <DocumentUpload kind="anschreiben" variant="tile" title="Anschreiben hinzufügen" hint="PDF, Word oder Text" accept=".pdf,.docx,.doc,.txt" />}
                </div>
              </>
            )}
          </Section>

          <Section
            id="vorlagen"
            title="Vorlagen"
            text={<>Lebenslauf und Anschreiben in drei Stilen, als Word-Datei. Bewerbersysteme (ATS) können sie lesen: echter Text statt Textfelder, übliche Überschriften. Beispieltext ersetzen, Foto einfügen, fertig. Ein Anschreiben kannst du danach als Anschreiben 1 hochladen.</>}
          >
            {!subscriber && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-muted p-4 text-sm text-ink-muted">
                <span className="flex items-center gap-2"><Lock className="h-4 w-4 flex-shrink-0" aria-hidden="true" />Die Vorlagen sind in jedem Abo enthalten.</span>
                <Link href="/dashboard/abo" className="btn btn-sm btn-primary">Abo ansehen</Link>
              </div>
            )}
            <div className="space-y-8">
              {STYLES.map((s) => (
                <div key={s.style}>
                  <h3 className="text-sm font-semibold">{s.style}</h3>
                  <p className="mb-3 text-sm text-ink-muted">{s.text}</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {VORLAGEN.filter((v) => v.style === s.style).map((v) => (
                      <div key={v.file} className="overflow-hidden rounded-lg border border-line bg-surface-raised">
                        <div className="border-b border-line bg-surface-muted px-6 pt-5">
                          <Image src={preview(v.file)} alt={`Vorschau: ${v.kind} ${v.style}`} width={794} height={1123} unoptimized className="mx-auto h-auto w-full max-w-[260px] rounded-t-sm shadow-sm" />
                        </div>
                        <div className="flex items-center justify-between gap-3 p-4">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">{v.kind}</p>
                            <p className="text-xs text-ink-subtle">{v.text}</p>
                          </div>
                          {subscriber ? (
                            <a href={`/api/vorlagen/${v.file}`} className="btn btn-sm btn-secondary flex-shrink-0" download>
                              <Download className="h-4 w-4" aria-hidden="true" />Word
                            </a>
                          ) : (
                            <span className="inline-flex flex-shrink-0 items-center gap-1.5 text-xs font-semibold text-ink-subtle"><Lock className="h-3.5 w-3.5" aria-hidden="true" />Mit Abo</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
