import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import { ACTIVE_STATUSES, planFor } from '@/lib/plans';
import { dateTime } from '@/lib/format';
import PasswordForm from '@/components/dashboard/PasswordForm';
import DeleteAccount from '@/components/dashboard/DeleteAccount';
import type { SearchProfile, Subscription } from '@/lib/types';
import { Section } from '@/components/dashboard/AccountParts';

export const metadata: Metadata = { title: 'Konto' };


function initials(name: string | null | undefined, email: string) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length) return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  return email[0]?.toUpperCase() ?? '?';
}

export default async function AccountPage() {
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');

  const [{ data: profile }, { data: sub }] = await Promise.all([
    supabase.from('search_profiles').select('full_name, location').eq('user_id', user.id).maybeSingle<Pick<SearchProfile, 'full_name' | 'location'>>(),
    supabase.from('subscriptions').select('*').eq('user_id', user.id).maybeSingle<Subscription>(),
  ]);
  const email = user.email ?? '';
  const active = Boolean(sub && ACTIVE_STATUSES.includes(sub.status));
  const plan = active ? planFor(sub?.frequency) : undefined;
  const since = new Date(user.created_at).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });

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
