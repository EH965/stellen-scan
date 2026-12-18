import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { ACTIVE_STATUSES, planFor } from '@/lib/plans';
import { dateTime } from '@/lib/format';
import PasswordForm from '@/components/dashboard/PasswordForm';
import DocumentUpload from '@/components/dashboard/DocumentUpload';
import DeleteAccount from '@/components/dashboard/DeleteAccount';
import type { SearchProfile, Subscription } from '@/lib/types';
import { FileCard, Section, type Doc } from '@/components/dashboard/AccountParts';
import { BUCKET, MAX_LETTERS, displayName, type DocKind } from './docs';
import { enabledFor } from '@/lib/bewerben/config';
import ApplicationDocs from '@/components/bewerben/ApplicationDocs';

export const metadata: Metadata = { title: 'Konto' };


async function listDocs(userId: string, kind: DocKind): Promise<Doc[]> {
  const store = createServiceClient().storage.from(BUCKET);
  const { data } = await store.list(`${userId}/${kind}`, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } });
  const files = (data ?? []).filter((f) => f.id);
  if (!files.length) return [];
  const paths = files.map((f) => `${userId}/${kind}/${f.name}`);
  const { data: signed } = await store.createSignedUrls(paths, 600, { download: true });
  return files.map((f, i) => ({
    path: paths[i],
    name: displayName(f.name),
    ext: (f.name.split('.').pop() ?? '').toUpperCase(),
    size: Number(f.metadata?.size ?? 0),
    created: f.created_at ?? null,
    url: signed?.[i]?.signedUrl ?? null,
  }));
}

function initials(name: string | null | undefined, email: string) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length) return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  return email[0]?.toUpperCase() ?? '?';
}

export default async function AccountPage() {
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');

  const [{ data: profile }, { data: sub }, cvs, letters] = await Promise.all([
    supabase.from('search_profiles').select('full_name, location').eq('user_id', user.id).maybeSingle<Pick<SearchProfile, 'full_name' | 'location'>>(),
    supabase.from('subscriptions').select('*').eq('user_id', user.id).maybeSingle<Subscription>(),
    listDocs(user.id, 'lebenslauf'),
    listDocs(user.id, 'anschreiben'),
  ]);
  const email = user.email ?? '';
  const active = Boolean(sub && ACTIVE_STATUSES.includes(sub.status));
  const plan = active ? planFor(sub?.frequency) : undefined;
  const since = new Date(user.created_at).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  const cv = cvs[0];
  const freeSlots = Math.max(0, MAX_LETTERS - letters.length);
  const bewerben = enabledFor(user.id);

  return (
    <div className="mx-auto max-w-4xl">
      {/* Kopf: wer ist angemeldet, welches Abo, wie vollständig sind die Unterlagen */}
      <div className="overflow-hidden rounded-lg border border-line bg-surface-raised">
      <header className="flex flex-col gap-5 border-b border-line bg-surface-muted px-6 py-7 sm:flex-row sm:items-center sm:px-8">
        <span className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-full bg-accent text-xl font-bold text-surface" aria-hidden="true">
          {initials(profile?.full_name, email)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold">{profile?.full_name || 'Dein Konto'}</h1>
          <p className="mt-0.5 truncate text-ink-muted">{email}</p>
        </div>
        <dl className="flex gap-8 text-sm sm:text-right">
          <div>
            <dt className="text-ink-subtle">Abo</dt>
            <dd className="mt-0.5 font-semibold"><Link href="/dashboard/abo" className="hover:underline">{plan?.name ?? 'Kein Abo'}</Link></dd>
          </div>
          <div>
            <dt className="text-ink-subtle">Dabei seit</dt>
            <dd className="mt-0.5 font-semibold">{since}</dd>
          </div>
        </dl>
      </header>

      <div className="divide-y divide-line">
        <Section
          id="unterlagen"
          title={bewerben ? 'Bewerbungsunterlagen' : 'Unterlagen'}
          text={bewerben
            ? <>Dein Lebenslauf und bis zu {MAX_LETTERS} Anschreiben. Daraus schreibt die KI neue Anschreiben in deinem Stil und Layout. Nur du siehst sie. <Link href="/datenschutz#konto" className="underline underline-offset-2 hover:text-ink">Datenschutz</Link></>
            : <>Dein Lebenslauf und bis zu {MAX_LETTERS} Anschreiben, die du schon geschrieben hast. Nur du siehst sie. <Link href="/datenschutz#konto" className="underline underline-offset-2 hover:text-ink">Datenschutz</Link></>}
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
              {freeSlots > 0 && (
                <DocumentUpload kind="anschreiben" variant="tile" title="Anschreiben hinzufügen" hint="PDF, Word oder Text" accept=".pdf,.docx,.doc,.txt" />
              )}
            </div>
          </>
          )}
        </Section>

        <Section id="daten" title="Kontodaten" text={<>Name, Ort und Berufe änderst du im <Link href="/dashboard/profil" className="underline underline-offset-2 hover:text-ink">Suchprofil</Link>.</>}>
          <dl className="divide-y divide-line rounded-lg border border-line bg-surface-raised px-5 text-sm">
            {[
              ['Name', profile?.full_name || '–'],
              ['E-Mail', email],
              ['Ort', profile?.location || '–'],
              ['Konto angelegt', new Date(user.created_at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })],
              ['Zuletzt angemeldet', user.last_sign_in_at ? dateTime(user.last_sign_in_at) : '–'],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col gap-0.5 py-3 sm:flex-row sm:justify-between sm:gap-6">
                <dt className="text-ink-muted">{k}</dt>
                <dd className="truncate font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="passwort" title="Passwort" text="Zur Sicherheit fragen wir dein aktuelles Passwort ab.">
          <div className="max-w-xl">{email && <PasswordForm email={email} />}</div>
        </Section>

        <Section id="loeschen" title="Konto löschen" text="Dein Konto und alle Daten daran endgültig entfernen.">
          <div className="max-w-xl"><DeleteAccount hasSubscription={active} /></div>
        </Section>
      </div>
      </div>
    </div>
  );
}
