import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Download, FileText, Trash2 } from 'lucide-react';
import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { ACTIVE_STATUSES, planFor } from '@/lib/plans';
import { dateTime } from '@/lib/format';
import PasswordForm from '@/components/dashboard/PasswordForm';
import DocumentUpload from '@/components/dashboard/DocumentUpload';
import DeleteAccount from '@/components/dashboard/DeleteAccount';
import type { SearchProfile, Subscription } from '@/lib/types';
import { deleteDocument } from './actions';
import { BUCKET, MAX_LETTERS, displayName, type DocKind } from './docs';

export const metadata: Metadata = { title: 'Konto' };

type Doc = { path: string; name: string; size: number; created: string | null; url: string | null };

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
    size: Number(f.metadata?.size ?? 0),
    created: f.created_at ?? null,
    url: signed?.[i]?.signedUrl ?? null,
  }));
}

function kb(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function DocList({ docs }: { docs: Doc[] }) {
  if (!docs.length) return null;
  return (
    <ul className="mb-4 divide-y divide-line rounded-lg border border-line">
      {docs.map((d) => (
        <li key={d.path} className="flex items-center gap-3 px-4 py-3 text-sm">
          <FileText className="h-4 w-4 flex-shrink-0 text-ink-subtle" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate font-medium">{d.name}</span>
          <span className="hidden text-ink-subtle sm:inline">{kb(d.size)}{d.created ? ` · ${new Date(d.created).toLocaleDateString('de-DE')}` : ''}</span>
          {d.url && (
            <a href={d.url} className="flex h-8 w-8 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-muted hover:text-ink" aria-label={`${d.name} herunterladen`} title="Herunterladen">
              <Download className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          <form action={deleteDocument}>
            <input type="hidden" name="path" value={d.path} />
            <button type="submit" className="flex h-8 w-8 items-center justify-center rounded-md text-ink-subtle hover:bg-danger-soft hover:text-danger" aria-label={`${d.name} löschen`} title="Löschen">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="text-sm font-semibold sm:text-right">{children}</dd>
    </div>
  );
}

export default async function AccountPage() {
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');

  const [{ data: profile }, { data: sub }, cvs, letters] = await Promise.all([
    supabase.from('search_profiles').select('full_name').eq('user_id', user.id).maybeSingle<Pick<SearchProfile, 'full_name'>>(),
    supabase.from('subscriptions').select('*').eq('user_id', user.id).maybeSingle<Subscription>(),
    listDocs(user.id, 'lebenslauf'),
    listDocs(user.id, 'anschreiben'),
  ]);
  const active = Boolean(sub && ACTIVE_STATUSES.includes(sub.status));
  const plan = active ? planFor(sub?.frequency) : undefined;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">Konto</h1>

      <section className="card sm:p-7" aria-labelledby="konto-daten">
        <h2 id="konto-daten" className="text-lg font-bold">Kontodaten</h2>
        <dl className="mt-3 divide-y divide-line border-y border-line">
          {profile?.full_name && <Row label="Name">{profile.full_name}</Row>}
          <Row label="E-Mail">{user.email}</Row>
          <Row label="Mitglied seit">{new Date(user.created_at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}</Row>
          {user.last_sign_in_at && <Row label="Zuletzt angemeldet">{dateTime(user.last_sign_in_at)}</Row>}
          <Row label="Abo">
            {plan ? <>{plan.name}{sub?.cancel_at_period_end && sub.current_period_end ? `, endet am ${new Date(sub.current_period_end).toLocaleDateString('de-DE')}` : ''}</> : 'Kein Abo'}
            {' · '}<Link href="/dashboard/abo" className="font-semibold underline underline-offset-2">ändern</Link>
          </Row>
        </dl>
        <p className="mt-4 text-sm text-ink-muted">
          Namen, Beruf und Umkreis änderst du im <Link href="/dashboard/profil" className="font-semibold text-ink underline underline-offset-2">Suchprofil</Link>.
        </p>
      </section>

      <section className="card sm:p-7" aria-labelledby="konto-unterlagen">
        <h2 id="konto-unterlagen" className="text-lg font-bold">Unterlagen</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Dein Lebenslauf und Anschreiben, die du schon geschrieben hast. Nur du siehst sie; wir geben sie nicht weiter und du kannst sie jederzeit löschen. Mehr dazu in der{' '}<Link href="/datenschutz#konto" className="font-semibold text-ink underline underline-offset-2">Datenschutzerklärung</Link>.
        </p>

        <h3 className="mb-3 mt-6 text-sm font-semibold">Lebenslauf</h3>
        <DocList docs={cvs} />
        <DocumentUpload kind="lebenslauf" label={cvs.length ? 'Ersetzen' : 'Hochladen'} accept=".pdf,.docx,.doc" />
        <p className="hint">PDF oder Word, höchstens 5 MB. Ein neuer Lebenslauf ersetzt den alten.</p>

        <h3 className="mb-3 mt-8 text-sm font-semibold">Anschreiben <span className="font-normal text-ink-subtle">{letters.length} von {MAX_LETTERS}</span></h3>
        <DocList docs={letters} />
        <DocumentUpload kind="anschreiben" label="Hochladen" accept=".pdf,.docx,.doc,.txt" disabled={letters.length >= MAX_LETTERS} />
        <p className="hint">PDF, Word oder Text, höchstens 5 MB je Datei.</p>
      </section>

      <section className="card sm:p-7" aria-labelledby="konto-passwort">
        <h2 id="konto-passwort" className="text-lg font-bold">Passwort ändern</h2>
        <div className="mt-4">{user.email && <PasswordForm email={user.email} />}</div>
      </section>

      <section className="card sm:p-7" aria-labelledby="konto-loeschen">
        <h2 id="konto-loeschen" className="text-lg font-bold">Konto löschen</h2>
        <div className="mt-3"><DeleteAccount hasSubscription={active} /></div>
      </section>
    </div>
  );
}
