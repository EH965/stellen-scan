import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import FrequencyPicker from '@/components/dashboard/FrequencyPicker';
import Alert from '@/components/Alert';
import { ACTIVE_STATUSES, planFor, type Frequency } from '@/lib/plans';
import type { Subscription } from '@/lib/types';
import Link from 'next/link';
import { VAT_NOTE } from '@/lib/legal';
import { dateTime } from '@/lib/format';

export const metadata: Metadata = { title: 'Abo & Zahlung' };

const MESSAGES: Record<string, { tone: 'positive' | 'info' | 'danger'; title: string; text?: string }> = {
  success: { tone: 'positive', title: 'Danke, dein Abo ist aktiv', text: 'Die Bestätigung kann ein paar Sekunden dauern. Der erste Lauf folgt zum nächsten Termin.' },
  cancelled: { tone: 'info', title: 'Zahlung abgebrochen', text: 'Es wurde nichts berechnet.' },
  changed: { tone: 'positive', title: 'Abo gewechselt', text: 'Gilt ab der nächsten Prüfung. Der Preis wird anteilig verrechnet.' },
  consent: { tone: 'danger', title: 'Bitte bestätige die Hinweise', text: 'Setz das Häkchen zum Widerrufsrecht, damit wir mit dem Abo gleich starten können.' },
  error: { tone: 'danger', title: 'Das hat nicht geklappt', text: 'Bitte versuche es noch einmal. Wenn es wieder scheitert, melde dich bei uns.' },
};

const STATUS_LABEL: Record<string, string> = { active: 'Aktiv', trialing: 'Testphase', past_due: 'Zahlung offen', canceled: 'Gekündigt', unpaid: 'Unbezahlt', incomplete: 'Unvollständig' };

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<{ status?: string; plan?: string }> }) {
  const { status, plan } = await searchParams;
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');
  const [{ data: sub }, { data: profile }] = await Promise.all([
    supabase.from('subscriptions').select('*').eq('user_id', user.id).maybeSingle<Subscription>(),
    supabase.from('search_profiles').select('next_scan_at').eq('user_id', user.id).maybeSingle<{ next_scan_at: string | null }>(),
  ]);
  const active = Boolean(sub && ACTIVE_STATUSES.includes(sub.status));
  const current = active ? planFor(sub!.frequency) : undefined;
  const msg = status ? MESSAGES[status] : undefined;
  const preselect = (planFor(plan)?.frequency ?? current?.frequency) as Frequency | undefined;

  return (
    <div className="space-y-6">
      {msg && <Alert tone={msg.tone} title={msg.title}>{msg.text}</Alert>}

      {current && sub && (
        <section className="card grid gap-6 sm:p-7 md:grid-cols-[1.2fr_1fr_1fr]" aria-label="Dein Abo">
          <div>
            <p className="text-sm text-ink-muted">Dein Abo</p>
            <p className="mt-1 text-3xl font-bold tracking-tight">{current.name}</p>
            <p className="mt-1 text-sm text-ink-muted">{current.schedule}{sub.comp ? ' · Freizugang' : ` · ${current.price} / Monat`}</p>
          </div>
          <div className="md:border-l md:border-line md:pl-6">
            <p className="text-sm text-ink-muted">Nächste Prüfung</p>
            <p className="mt-1 font-semibold">{profile?.next_scan_at ? dateTime(profile.next_scan_at) : 'Wird geplant'}</p>
          </div>
          <div className="md:border-l md:border-line md:pl-6">
            <p className="text-sm text-ink-muted">{sub.cancel_at_period_end ? 'Endet am' : sub.comp ? 'Status' : 'Nächste Abrechnung'}</p>
            <p className="mt-1 font-semibold">
              {sub.current_period_end && !sub.comp ? new Date(sub.current_period_end).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : STATUS_LABEL[sub.status] ?? sub.status}
            </p>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.7fr)]">
        <section className="card sm:p-7">
          <h1 className="text-2xl font-bold">{active ? 'Abo wechseln' : 'Abo wählen'}</h1>
          <p className="mb-8 mt-2 text-ink-muted">
            {sub?.comp
              ? 'Du hast einen Freizugang. Ein Wechsel gilt ab der nächsten Prüfung und kostet nichts.'
              : active
                ? 'Öfter prüfen heißt: du siehst neue Stellen früher. Ein Wechsel gilt ab der nächsten Prüfung, der Preis wird anteilig verrechnet.'
                : 'Wir prüfen die Karriereseiten deiner Firmen und schicken dir neue, passende Stellen. Monatlich kündbar.'}
          </p>
          <form action={active ? '/api/subscription' : '/api/checkout'} method="post" className="space-y-8">
            <FrequencyPicker value={preselect} current={current?.frequency} legend={active ? 'Wie oft sollen wir für dich prüfen?' : 'Wie oft sollen wir prüfen?'} />
            {!active && (
              <div className="space-y-3 text-sm text-ink-muted">
                <p>Preise pro Monat, monatlich kündbar. {VAT_NOTE} Es gelten unsere <Link href="/agb" className="font-medium text-ink underline underline-offset-4">AGB</Link>.</p>
                <label className="flex items-start gap-3">
                  <input type="checkbox" name="consent" required className="mt-1 h-4 w-4 flex-shrink-0" />
                  <span>
                    Ich verlange ausdrücklich, dass Stellen-Scan schon vor Ablauf der Widerrufsfrist mit dem Abo beginnt. Mir ist bekannt, dass ich bei einem
                    Widerruf einen Anteil für die bis dahin erbrachten Leistungen zahle. <Link href="/agb#widerruf" className="font-medium text-ink underline underline-offset-4">Widerrufsbelehrung</Link>
                  </span>
                </label>
              </div>
            )}
            <button type="submit" className="btn btn-primary">{active ? 'Abo wechseln' : 'Weiter zur Zahlung'}</button>
          </form>
          {!active && <p className="mt-4 text-xs text-ink-subtle">Zahlung über Stripe: Karte, SEPA-Lastschrift und weitere Methoden.</p>}
        </section>

        <aside className="card h-fit sm:p-7">
          <h2 className="text-lg font-bold">Zahlung und Rechnungen</h2>
          <ul className="mt-4 space-y-2 text-sm text-ink-muted">
            <li>Monatlich kündbar, ohne Mindestlaufzeit</li>
            <li>Zahlung sicher über Stripe</li>
            <li>Rechnungen jederzeit zum Herunterladen</li>
          </ul>
          {sub?.stripe_customer_id && (
            <form action="/api/portal" method="post" className="mt-6">
              <button type="submit" className="btn btn-md btn-secondary w-full">Zahlungsart und Rechnungen</button>
            </form>
          )}
          {active && <p className="mt-4 text-sm"><Link href="/kuendigen" className="text-ink-muted underline underline-offset-4 hover:text-ink">Abo kündigen</Link></p>}
        </aside>
      </div>
    </div>
  );
}
