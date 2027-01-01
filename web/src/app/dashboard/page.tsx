import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { List, Map as MapIcon, Pencil } from 'lucide-react';
import { getUser } from '@/lib/supabase/server';
import ScanStatus from '@/components/dashboard/ScanStatus';
import JobList from '@/components/dashboard/JobList';
import JobMap from '@/components/dashboard/JobMap';
import LockedTeaser from '@/components/dashboard/LockedTeaser';
import Alert from '@/components/Alert';
import LiveScan from '@/components/dashboard/LiveScan';
import StartScanCard from '@/components/dashboard/StartScanCard';
import MonitorCta from '@/components/dashboard/MonitorCta';
import MonitorActive from '@/components/dashboard/MonitorActive';
import CompanySummary from '@/components/dashboard/CompanySummary';
import MarkVisit from '@/components/dashboard/MarkVisit';
import { newSince } from '@/lib/visit';
import { ACTIVE_STATUSES, planFor, planOf, rhythmFor } from '@/lib/plans';
import { enabledFor } from '@/lib/bewerben/config';
import { doneByPosting } from '@/lib/bewerben/jobs';
import { createServiceClient } from '@/lib/supabase/service';
import { dateTime } from '@/lib/format';
import { COMPANY_SELECT, POSTING_SELECT, POSTING_SELECT_INNER, type CompanyRow, type Scan, type SearchProfile, type Subscription, type UserPosting } from '@/lib/types';

export const metadata: Metadata = { title: 'Dashboard' };

const FILTERS = [
  { key: 'neu', label: 'Neu' },
  { key: 'alle', label: 'Alle' },
  { key: 'gemerkt', label: 'Gemerkt' },
  { key: 'ausgeblendet', label: 'Ausgeblendet' },
];

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ filter?: string; plan?: string; ansicht?: string }> }) {
  const { filter = 'alle', plan, ansicht } = await searchParams;
  const onMap = ansicht === 'karte';
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');

  const [{ data: profile }, { data: starts }] = await Promise.all([
    supabase.from('search_profiles').select('*').eq('user_id', user.id).maybeSingle<SearchProfile>(),
    supabase.from('scans').select('*').eq('user_id', user.id).eq('kind', 'start').order('created_at', { ascending: false }).limit(1),
  ]);
  if (!profile) redirect('/onboarding');
  const startScan = (starts?.[0] as Scan) ?? null;

  // Noch kein Scan oder der letzte ist abgebrochen: Knopf zum Starten
  if (!startScan || startScan.status === 'failed') {
    return <StartScanCard profile={profile} again={Boolean(startScan)} error={startScan?.error ? `Der letzte Scan ist abgebrochen: ${startScan.error}` : null} />;
  }

  // Scan läuft: Live-Liste
  if (startScan.status === 'queued' || startScan.status === 'running') {
    const jobPhase = startScan.step >= 3;
    const [{ data: rows }, jobs, locked] = await Promise.all([
      supabase.from('user_employers').select(COMPANY_SELECT).eq('user_id', user.id).eq('origin', 'scan').order('created_at', { ascending: true }).limit(1000),
      jobPhase ? supabase.from('user_postings').select(POSTING_SELECT).eq('user_id', user.id).eq('origin', 'startscan').order('found_at', { ascending: false }).limit(200) : null,
      supabase.rpc('locked_counts').maybeSingle<{ postings: number; employers: number }>(),
    ]);
    return (
      <LiveScan
        initialScan={startScan}
        initialRows={(rows ?? []) as unknown as CompanyRow[]}
        initialJobs={(jobs?.data ?? []) as unknown as UserPosting[]}
        initialLocked={Number(locked.data?.postings ?? 0)}
        initialLockedEmployers={Number(locked.data?.employers ?? 0)}
      />
    );
  }

  // "Neu" = seit dem vorigen Besuch dazugekommen (bleibt während des Besuchs stehen)
  const since = newSince(profile.last_visit_at, profile.prev_visit_at);
  let query = supabase
    .from('user_postings')
    .select(POSTING_SELECT_INNER, { count: 'exact' })
    .eq('user_id', user.id)
    .order('found_at', { ascending: false })
    .limit(200);
  if (filter === 'alle') query = query.neq('status', 'ausgeblendet');
  else if (['neu', 'gemerkt', 'ausgeblendet'].includes(filter)) query = query.eq('status', filter);
  if (filter === 'neu' && since) query = query.gt('found_at', since);
  // Nicht mehr ausgeschriebene Stellen verschwinden; gemerkte bleiben sichtbar, mit Hinweis
  if (filter !== 'gemerkt') query = query.is('postings.gone_at', null);

  const companies = supabase.from('user_employers').select('employer_id', { count: 'exact', head: true }).eq('user_id', user.id).eq('active', true);
  const [{ data: scans }, { data: sub }, { data: postings, count: visibleJobs }, { count: visibleEmployers }, { count: newCount }, { count: okCount }, { count: missingCount }, { data: locked }] = await Promise.all([
    supabase.from('scans').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1),
    supabase.from('subscriptions').select('*').eq('user_id', user.id).maybeSingle<Subscription>(),
    query,
    supabase.from('user_employers').select('employer_id', { count: 'exact', head: true }).eq('user_id', user.id).eq('active', true),
    (() => { const q = supabase.from('user_postings').select('posting_url, postings!inner(gone_at)', { count: 'exact', head: true }).eq('user_id', user.id).eq('status', 'neu').is('postings.gone_at', null); return since ? q.gt('found_at', since) : q; })(),
    companies.eq('careers_status', 'ok'),
    supabase.from('user_employers').select('employer_id', { count: 'exact', head: true }).eq('user_id', user.id).eq('active', true).in('careers_status', ['missing', 'error']),
    supabase.rpc('locked_counts').maybeSingle<{ postings: number; employers: number }>(),
  ]);
  // Mit KI bewerben (nur bei eingeschaltetem Schalter): je Stelle ein schon erstelltes Anschreiben
  const apply = enabledFor(user.id) ? await doneByPosting(createServiceClient(), user.id).catch(() => ({})) : null;
  // Ohne Abo gesperrte Stellen und Firmen: die Datenbank zählt sie, liefert sie aber nicht aus
  const lockedJobs = Number(locked?.postings ?? 0);
  const lockedEmployers = Number(locked?.employers ?? 0);
  const employerCount = (visibleEmployers ?? 0) + lockedEmployers;

  const scan = (scans?.[0] as Scan) ?? null;
  const active = sub && ACTIVE_STATUSES.includes(sub.status);
  const hasAccess = Boolean(active || sub?.comp);
  const currentPlan = active ? planOf(sub) : undefined;
  const wishedPlan = planFor(plan);
  const items = (postings ?? []) as unknown as UserPosting[];
  const view = (v: string) => `/dashboard?filter=${filter}${v === 'karte' ? '&ansicht=karte' : ''}`;
  const pill = (on: boolean) => `inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${on ? 'border-primary bg-primary text-primary-on' : 'border-line-control bg-surface-raised text-ink-muted hover:border-ink hover:text-ink'}`;
  const filterBar = (
    <div className="mb-4">
    {filter === 'alle' && visibleJobs !== null && locked && (
      <p className="mb-3 text-sm text-ink-muted" aria-live="polite">
        {visibleJobs + lockedJobs} passende {visibleJobs + lockedJobs === 1 ? 'Stelle' : 'Stellen'} · {visibleJobs} sichtbar{lockedJobs > 0 ? ` · ${lockedJobs} mit Abo freischaltbar` : ' · keine gesperrt'}
      </p>
    )}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={`/dashboard?filter=${f.key}${onMap ? '&ansicht=karte' : ''}`}
            aria-current={filter === f.key ? 'page' : undefined}
            className={pill(filter === f.key)}
          >
            {f.label}
            {f.key === 'neu' && newCount ? <span className="text-xs opacity-80">{newCount}</span> : null}
          </Link>
        ))}
      </div>
      <div className="inline-flex rounded-full border border-line-control bg-surface-raised p-0.5" role="group" aria-label="Ansicht">
        <Link href={view('liste')} aria-current={!onMap ? 'page' : undefined} className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-semibold ${!onMap ? 'bg-primary text-primary-on' : 'text-ink-muted hover:text-ink'}`}><List className="h-4 w-4" aria-hidden="true" />Liste</Link>
        <Link href={view('karte')} aria-current={onMap ? 'page' : undefined} className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-semibold ${onMap ? 'bg-primary text-primary-on' : 'text-ink-muted hover:text-ink'}`}><MapIcon className="h-4 w-4" aria-hidden="true" />Karte</Link>
      </div>
    </div>
    </div>
  );

  return (
    <div>
      <MarkVisit />
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">Deine Stellen</h1>
          <p className="mt-2 text-ink-muted">
            {profile.roles.slice(0, 3).join(', ')}{profile.roles.length > 3 ? ' …' : ''} · {[profile.location, ...(profile.extra_locations ?? []).map((x) => x.name)].join(', ')}, {profile.radius_km} km
          </p>
        </div>
        <Link href="/dashboard/profil" className="btn btn-md btn-secondary"><Pencil className="h-4 w-4" aria-hidden="true" />Profil bearbeiten</Link>
      </div>

      <div className="mb-6 space-y-4">
        {sub?.status === 'past_due' && (
          <Alert tone="danger" title="Zahlung fehlgeschlagen" action={<Link href="/dashboard/abo" className="btn btn-sm btn-secondary">Zahlung aktualisieren</Link>}>
            Bitte aktualisiere deine Zahlungsmethode, sonst pausiert die Überwachung.
          </Alert>
        )}
        {!hasAccess && scan?.status === 'done' && (
          <MonitorCta
            employers={employerCount}
            pages={okCount ?? 0}
            lockedJobs={lockedJobs}
            lockedEmployers={lockedEmployers}
            planName={wishedPlan?.name}
            href={`/dashboard/abo${wishedPlan ? `?plan=${wishedPlan.key}` : ''}`}
          />
        )}
        {active && (
          <MonitorActive
            employers={employerCount}
            pages={okCount ?? 0}
            schedule={rhythmFor(sub?.frequency)?.schedule ?? currentPlan?.schedule}
            nextScanAt={profile.next_scan_at}
            running={scan?.status === 'queued' || scan?.status === 'running'}
            newCount={newCount ?? 0}
          />
        )}
      </div>

      {onMap ? (
        <section aria-labelledby="stellen">
          <h2 id="stellen" className="sr-only">Stellen auf der Karte</h2>
          {filterBar}
          <JobMap items={items} />
          {filter === 'alle' || filter === 'neu' ? <div className="mt-4"><LockedTeaser count={lockedJobs} kind="jobs" /></div> : null}
        </section>
      ) : (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.75fr)]">
        <section aria-labelledby="stellen">
          <h2 id="stellen" className="sr-only">Stellen</h2>
          {filterBar}
          <JobList
            items={items}
            apply={apply}
            newSince={since}
            locked={filter === 'alle' || filter === 'neu' ? lockedJobs : 0}
            empty={
              scan && scan.status !== 'done'
                ? 'Der Stellenscan läuft. Die ersten Stellen erscheinen hier, sobald er fertig ist.'
                : filter === 'neu'
                  ? `Keine neuen Stellen.${profile.next_scan_at ? ` Nächste Prüfung: ${dateTime(profile.next_scan_at)}.` : ''}`
                  : 'Hier ist noch nichts.'
            }
          />
        </section>

        <aside className="space-y-6">
          <CompanySummary total={employerCount} withPage={okCount ?? 0} without={missingCount ?? 0} locked={lockedEmployers} />
          <ScanStatus scan={scan} nextScanAt={profile.next_scan_at} />
        </aside>
      </div>
      )}
    </div>
  );
}
