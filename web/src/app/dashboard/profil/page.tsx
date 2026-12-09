import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import ProfileForm from '@/components/dashboard/ProfileForm';
import type { SearchProfile } from '@/lib/types';

export const metadata: Metadata = { title: 'Suchprofil' };

export default async function ProfilePage() {
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');
  const { data: profile } = await supabase.from('search_profiles').select('*').eq('user_id', user.id).maybeSingle<SearchProfile>();
  if (!profile) redirect('/onboarding');

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.75fr)]">
      <section className="card sm:p-7">
        <h1 className="text-2xl font-bold">Suchprofil</h1>
        <div className="mt-8">
          <ProfileForm profile={profile} next="/dashboard" submitLabel="Speichern" showRescan />
        </div>
      </section>
      <aside className="card h-fit">
        <h2 className="text-xl font-bold">Konto</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div><dt className="text-ink-subtle">E-Mail</dt><dd className="font-medium">{user.email}</dd></div>
          <div><dt className="text-ink-subtle">Mitglied seit</dt><dd className="font-medium">{new Date(user.created_at).toLocaleDateString('de-DE')}</dd></div>
        </dl>
        <Link href="/dashboard/konto" className="mt-6 inline-flex text-sm font-semibold text-ink underline underline-offset-2">Konto verwalten</Link>
      </aside>
    </div>
  );
}
