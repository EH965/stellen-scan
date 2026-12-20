import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import DocumentUpload from '@/components/dashboard/DocumentUpload';
import { FileCard, Section } from '@/components/dashboard/AccountParts';
import ScanField from '@/components/dashboard/ScanField';
import ApplicationDocs from '@/components/bewerben/ApplicationDocs';
import VorlagenGalerie, { type GalleryStyle } from '@/components/dashboard/VorlagenGalerie';
import { enabledFor, letterQuota, trialLeft, usedThisMonth } from '@/lib/bewerben/config';
import { STYLES, isSubscriber, preview } from '@/lib/vorlagen';
import { MAX_LETTERS } from '../konto/docs';
import { listDocs } from '../konto/list';

export const metadata: Metadata = { title: 'Bewerbungsunterlagen' };

/** Vorlagen-Galerie: je Stil ein Lebenslauf und ein Anschreiben. */
const doc = (file: string) => ({ file, preview: preview(file) });
const GALLERY: GalleryStyle[] = STYLES.map((style) => ({ style, cv: doc(`Lebenslauf-${style}.docx`), letter: doc(`Anschreiben-${style}.docx`) }));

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
  // Ohne Abo: Probe-Anschreiben übrig?
  const trial = bewerben && !quota ? await trialLeft(service, user.id) : 0;
  const freeSlots = Math.max(0, MAX_LETTERS - letters.length);
  const privacy = <Link href="/datenschutz#konto" className="underline underline-offset-2 hover:text-ink">Datenschutz</Link>;

  return (
    <div className="space-y-6">
      <section className="on-inverse relative overflow-hidden rounded-lg bg-surface-inverse px-6 py-7 sm:px-8" aria-labelledby="unterlagen-titel">
        <ScanField />
        <div className="relative sm:max-w-[60%]">
          <h1 id="unterlagen-titel" className="text-3xl font-bold text-ink-inverse sm:text-4xl">Bewerbungsunterlagen</h1>
          <p className="mt-2 text-ink-inverse-muted">
            {bewerben
              ? 'Aus deinem Lebenslauf und deinen Anschreiben schreibt die KI zu jeder Stelle ein neues Anschreiben in deinem Stil und Layout.'
              : 'Hier liegen dein Lebenslauf, deine Anschreiben und unsere Vorlagen für deine Bewerbung.'}
          </p>
        </div>
      </section>

      <div className="overflow-hidden rounded-lg border border-line bg-surface-raised">
        <div className="divide-y divide-line">
          <Section
            id="unterlagen"
            title="Deine Unterlagen"
            text={bewerben
              ? <>Dein Lebenslauf und bis zu {MAX_LETTERS} Anschreiben. Daraus schreibt die KI neue Anschreiben in deinem Stil und Layout.{quota > 0 && ` Noch ${Math.max(0, quota - used)} von ${quota} KI-Anschreiben diesen Monat.`}{trial > 0 && <> <strong className="font-semibold text-ink">Dein erstes KI-Anschreiben ist kostenlos.</strong></>} Nur du siehst sie. {privacy}</>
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

        </div>
      </div>

      <section id="vorlagen" className="rounded-lg border border-line bg-surface-raised px-6 py-8 sm:px-8" aria-labelledby="vorlagen-titel">
        <h2 id="vorlagen-titel" className="font-bold">Vorlagen</h2>
        <VorlagenGalerie styles={GALLERY} subscriber={subscriber} />
      </section>
    </div>
  );
}
