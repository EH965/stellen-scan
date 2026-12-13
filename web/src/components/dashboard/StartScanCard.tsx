'use client';

import { useActionState, useEffect } from 'react';
import { useFormStatus } from 'react-dom';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Building2, Check, Loader2, Mail, Radar, Search } from 'lucide-react';
import { startScan, type FormState } from '@/app/actions';
import { ENTRY_OPTIONS, EXPERIENCE_OPTIONS, type SearchProfile } from '@/lib/types';

function Submit({ again }: { again?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn btn-primary w-full sm:w-auto">
      {pending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Radar className="h-5 w-5" aria-hidden="true" />}
      {pending ? 'Wird gestartet …' : again ? 'Stellenscan neu starten' : 'Stellenscan starten'}
    </button>
  );
}

const WHAT = [
  { icon: Search, text: 'Wir suchen passende Firmen in deinem Umkreis: aus der Jobbörse, aus unserem Firmenkatalog und per KI-Recherche.' },
  { icon: Building2, text: 'Für jede Firma suchen wir die Karriereseite und prüfen, ob sie erreichbar ist.' },
  { icon: Check, text: 'Wir lesen die Stellen und wählen aus, was zu deinen Rollen und deiner Erfahrung passt.' },
  { icon: Mail, text: 'Das Ergebnis siehst du live hier und bekommst es zusätzlich per Mail.' },
];

export default function StartScanCard({ profile, again, error }: { profile: SearchProfile; again?: boolean; error?: string | null }) {
  const router = useRouter();
  const [state, action] = useActionState<FormState, FormData>(startScan, {});
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);
  const exp = [
    ...EXPERIENCE_OPTIONS.filter((o) => profile.experience_levels.includes(o.value)),
    ...ENTRY_OPTIONS.filter((o) => (profile.entry_kinds ?? []).includes(o.value)),
  ].map((o) => o.label).join(', ');

  return (
    <section className="rounded-lg border border-line bg-surface-raised p-6 sm:p-9" aria-labelledby="start-title">
      <p className="eyebrow">Schritt 2 von 3</p>
      <h1 id="start-title" className="mt-2 text-3xl font-bold sm:text-4xl">{again ? 'Neuer Stellenscan' : 'Bereit für deinen Stellenscan'}</h1>
      <dl className="mt-5 max-w-2xl space-y-1.5 text-ink-muted">
        <div>
          <dt className="inline">Wir suchen nach </dt>
          <dd className="inline font-semibold text-ink">{profile.roles.join(', ')}</dd>
        </div>
        <div>
          <dt className="inline">im Umkreis von </dt>
          <dd className="inline font-semibold text-ink">{profile.radius_km} km um {[profile.location, ...(profile.extra_locations ?? []).map((x) => x.name)].join(', ')}</dd>
        </div>
        {profile.industries.length ? (
          <div>
            <dt className="inline">Branchen: </dt>
            <dd className="inline font-semibold text-ink">{profile.industries.join(', ')}</dd>
          </div>
        ) : null}
        {exp ? (
          <div>
            <dt className="inline">Stellen: </dt>
            <dd className="inline font-semibold text-ink">{exp}</dd>
          </div>
        ) : null}
      </dl>
      <Link href="/dashboard/profil" className="btn btn-md btn-secondary mt-5">
        Suchprofil ändern
      </Link>

      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {WHAT.map(({ icon: Icon, text }) => (
          <li key={text} className="flex gap-3 rounded-lg bg-surface-muted p-4 text-sm text-ink-muted">
            <Icon className="mt-0.5 h-5 w-5 flex-shrink-0 text-ink" aria-hidden="true" />
            {text}
          </li>
        ))}
      </ul>

      {(state.error || error) && <div className="mt-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{state.error || error}</div>}
      <form action={action} className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Submit again={again} />
        <p className="text-sm text-ink-subtle">Dauert je nach Region einige Minuten. Kostenlos.</p>
      </form>
    </section>
  );
}
