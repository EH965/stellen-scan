import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import AddEmployerForm from '@/components/dashboard/AddEmployerForm';
import CompanyList from '@/components/dashboard/CompanyList';
import LockedTeaser from '@/components/dashboard/LockedTeaser';
import PageHero from '@/components/dashboard/PageHero';
import { COMPANY_SELECT, type CompanyRow } from '@/lib/types';
import { companyStatusCounts } from '@/lib/company-counts';

export const metadata: Metadata = { title: 'Firmen' };

export default async function EmployersPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter } = await searchParams;
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');
  const [{ data }, { data: locked }, counts] = await Promise.all([
    supabase
      .from('user_employers')
      .select(COMPANY_SELECT)
      .eq('user_id', user.id)
      .order('active', { ascending: false })
      .order('distance_km', { ascending: true, nullsFirst: false })
      .limit(1000),
    supabase.rpc('locked_counts').maybeSingle<{ postings: number; employers: number }>(),
    companyStatusCounts(user.id),
  ]);
  const lockedCount = Number(locked?.employers ?? 0);
  const rows = (data ?? []) as unknown as CompanyRow[];
  const activeCount = rows.filter((r) => r.active).length;

  return (
    <div className="space-y-6">
    <PageHero
      title="Firmen"
      text="Bei diesen Firmen lesen wir die Karriereseite. Fehlt eine Karriereseite, trag sie mit „Eintragen“ ein."
      stats={[
        { label: 'In deiner Liste', value: `${activeCount + lockedCount} Firmen` },
        ...(locked ? [{ label: 'Sichtbar', value: `${activeCount} Firmen` }, { label: 'Mit Abo freischaltbar', value: `${lockedCount} Firmen` }] : []),
        { label: 'Mit Karriereseite', value: counts.ok === null ? '–' : `${counts.ok} Firmen` },
      ]}
    />
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,0.7fr)]">
      <section aria-label="Deine Firmen">
        <CompanyList rows={rows} initialFilter={filter} />
        <LockedTeaser count={lockedCount} kind="employers" />
      </section>
      <aside className="card h-fit sm:p-7">
        <h2 className="text-xl font-bold">Firma hinzufügen</h2>
        <p className="mb-6 mt-2 text-sm text-ink-muted">Fehlt eine Firma, die dich interessiert? Trag sie mit ihrer Karriereseite ein. Wir prüfen sofort, ob die Seite erreichbar ist.</p>
        <AddEmployerForm />
      </aside>
    </div>
    </div>
  );
}
