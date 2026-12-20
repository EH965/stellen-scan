import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Download, Lock } from 'lucide-react';
import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import DocumentUpload from '@/components/dashboard/DocumentUpload';
import { FileCard, Section } from '@/components/dashboard/AccountParts';
import ScanField from '@/components/dashboard/ScanField';
import ApplicationDocs from '@/components/bewerben/ApplicationDocs';
import { enabledFor, letterQuota, usedThisMonth } from '@/lib/bewerben/config';
import { STYLES, VORLAGEN, isSubscriber, preview } from '@/lib/vorlagen';
import { MAX_LETTERS } from '../konto/docs';
import { listDocs } from '../konto/list';

export const metadata: Metadata = { title: 'Bewerbungsunterlagen' };

export default async function DocumentsPage() {
  const { user } = await getUser();
  if (!user) redirect('/login');

  const service = createServiceClient();
  const bewerben = enabledFor(user.id);
  const [cvs, letters, subscriber, quota, used] = await Promise.all([
    listDocs(user.id, 'lebenslauf'),
    listDocs(user.id, 'anschreiben'),
    isSubscriber(service, user.id),
    bewerben ? letterQuota(service, user.id) : 0,
    bewerben ? usedThisMonth(service, user.id) : 0,
  ]);
  const cv = cvs[0];
  const freeSlots = Math.max(0, MAX_LETTERS - letters.length);
  const privacy = <Link href="/datenschutz#konto" className="underline underline-offset-2 hover:text-ink">Datenschutz</Link>;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="on-inverse relative overflow-hidden rounded-lg bg-surface-inverse px-6 py-7 sm:px-8" aria-labelledby="unterlagen-titel">
        <ScanField />
        <div className="relative sm:max-w-[60%]">
          <p className="text-sm font-semibold text-silver">Bewerbungsunterlagen</p>
          <h1 id="unterlagen-titel" className="mt-2 text-3xl font-bold text-ink-inverse sm:text-4xl">Alles für deine Bewerbung</h1>
          <p className="mt-2 text-ink-inverse-muted">
            {bewerben
              ? 'Aus deinem Lebenslauf und deinen Anschreiben schreibt die KI zu jeder Stelle ein neues Anschreiben in deinem Stil und Layout.'
              : 'Hier liegen dein Lebenslauf, deine Anschreiben und unsere Vorlagen für deine Bewerbung.'}
          </p>
          <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4 text-sm">
            <div>
              <dt className="text-ink-inverse-muted">Lebenslauf</dt>
              <dd className="mt-0.5 font-semibold text-ink-inverse">{cv ? 'Hochgeladen' : 'Fehlt noch'}</dd>
            </div>
            {bewerben && (
              <div>
                <dt className="text-ink-inverse-muted">KI-Anschreiben</dt>
                <dd className="mt-0.5 font-semibold text-ink-inverse">
                  {quota > 0 ? `Noch ${Math.max(0, quota - used)} von ${quota} diesen Monat` : <Link href="/dashboard/abo" className="underline underline-offset-2">Im Abo enthalten</Link>}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-ink-inverse-muted">Vorlagen</dt>
              <dd className="mt-0.5 font-semibold text-ink-inverse"><a href="#vorlagen" className="underline-offset-2 hover:underline">{VORLAGEN.length} Word-Vorlagen</a></dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="overflow-hidden rounded-lg border border-line bg-surface-raised">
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
              <div className="mb-6 flex flex-wrap items-center gap-4 rounded-lg border border-line bg-accent-soft p-4">
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-surface-raised text-accent" aria-hidden="true"><Lock className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">In jedem Abo enthalten</p>
                  <p className="text-sm text-ink-muted">Alle {VORLAGEN.length} Vorlagen als Word-Datei herunterladen und anpassen.</p>
                </div>
                <Link href="/dashboard/abo" className="btn btn-sm btn-primary">Abo ansehen</Link>
              </div>
            )}
            <div className="space-y-8">
              {STYLES.map((style) => (
                <div key={style}>
                  <div className="mb-3 flex items-center gap-3">
                    <h3 className="text-sm font-semibold">{style}</h3>
                    <span className="h-px flex-1 bg-line" aria-hidden="true" />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {VORLAGEN.filter((v) => v.style === style).map((v) => (
                      <div key={v.file} className="group overflow-hidden rounded-lg border border-line bg-surface-raised transition-shadow hover:shadow-md">
                        <div className="border-b border-line bg-surface-muted px-8 pt-6">
                          <Image
                            src={preview(v.file)}
                            alt={`Vorschau: ${v.kind} ${v.style}`}
                            width={794}
                            height={1123}
                            unoptimized
                            className="mx-auto h-auto w-full max-w-[240px] rounded-t-sm shadow-md transition-transform duration-300 group-hover:-translate-y-1"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-3 p-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-9 w-8 flex-shrink-0 flex-col items-center justify-end rounded-[3px] border border-line bg-surface-muted pb-1 text-[8px] font-bold tracking-wide text-ink-muted shadow-[inset_-6px_6px_0_-4px_var(--surface-raised)]" aria-hidden="true">DOCX</span>
                            <p className="truncate text-sm font-semibold">{v.kind}</p>
                          </div>
                          {subscriber ? (
                            <a href={`/api/vorlagen/${v.file}`} className="btn btn-sm btn-secondary flex-shrink-0" download aria-label={`${v.kind} ${v.style} als Word-Datei herunterladen`}>
                              <Download className="h-4 w-4" aria-hidden="true" />Word
                            </a>
                          ) : (
                            <Link href="/dashboard/abo" className="inline-flex flex-shrink-0 items-center gap-1.5 text-xs font-semibold text-ink-subtle hover:text-ink">
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />Mit Abo
                            </Link>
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
