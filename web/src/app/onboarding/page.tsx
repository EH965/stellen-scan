import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import ProfileForm from '@/components/dashboard/ProfileForm';

export const metadata: Metadata = { title: 'Suchprofil anlegen', robots: { index: false, follow: false } };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const { plan } = await searchParams;
  const { supabase, user } = await getUser();
  if (!user) redirect('/login?next=/onboarding');

  const { data: profile } = await supabase.from('search_profiles').select('*').eq('user_id', user.id).maybeSingle();
  const next = plan ? `/dashboard?plan=${plan}` : '/dashboard';
  if (profile) redirect(next);

  return (
    <div className="min-h-[calc(100vh-72px)] bg-surface-muted px-4 py-12 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-4xl">
        <ol className="mb-8 flex gap-6 text-sm" aria-label="Fortschritt">
          {['Suchprofil', 'Stellenscan', 'Abo wählen'].map((s, i) => (
            <li key={s} className={`flex items-center gap-2 ${i === 0 ? 'font-semibold text-ink' : 'text-ink-subtle'}`} aria-current={i === 0 ? 'step' : undefined}>
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${i === 0 ? 'bg-primary text-primary-on' : 'border border-line-control'}`}>{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
        <div className="rounded-lg border border-line bg-surface-raised p-6 sm:p-9">
          <h1 className="text-3xl font-bold">Wonach suchst du?</h1>
          <p className="mt-2 text-ink-muted">Aus diesen Angaben suchen wir die Firmen in deiner Region und prüfen ihre Karriereseiten. Du kannst alles später ändern.</p>
          <div className="mt-8">
            <ProfileForm profile={profile} next={next} submitLabel="Weiter zum Stellenscan" />
          </div>
        </div>
      </div>
    </div>
  );
}
