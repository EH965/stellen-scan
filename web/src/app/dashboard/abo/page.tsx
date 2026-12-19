import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import FrequencyPicker from '@/components/dashboard/FrequencyPicker';
import Alert from '@/components/Alert';
import { ACTIVE_STATUSES, FREE_PLAN, planFor, type Frequency } from '@/lib/plans';
import type { Subscription } from '@/lib/types';
import Link from 'next/link';
import { VAT_NOTE } from '@/lib/legal';
import { dateTime } from '@/lib/format';
import ScanField from '@/components/dashboard/ScanField';
import { setMails } from './actions';
import { createServiceClient } from '@/lib/supabase/service';
import { enabledFor, letterQuota, usedThisMonth } from '@/lib/bewerben/config';

export const metadata: Metadata = { title: 'Abo & Zahlung' };

const MESSAGES: Record<string, { tone: 'positive' | 'info' | 'danger'; title: string; text?: string }> = {
  success: { tone: 'positive', title: 'Danke, dein Abo ist aktiv', text: 'Die Bestätigung kann ein paar Sekunden dauern. Der erste Lauf folgt zum nächsten Termin.' },
  cancelled: { tone: 'info', title: 'Zahlung abgebrochen', text: 'Es wurde nichts berechnet.' },
  changed: { tone: 'positive', title: 'Abo gewechselt', text: 'Die Änderung gilt ab der nächsten Prüfung.' },
  consent: { tone: 'danger', title: 'Bitte bestätige die Hinweise', text: 'Setz das Häkchen zum Widerrufsrecht, damit wir mit dem Abo gleich starten können.' },
  'mails-aus': { tone: 'info', title: 'Mails abbestellt', text: 'Du bekommst keine Mails mit neuen Stellen mehr. Ohne Abo suchen wir dann auch nicht weiter.' },
  'mails-an': { tone: 'positive', title: 'Mails wieder eingeschaltet' },
  error: { tone: 'danger', title: 'Das hat nicht geklappt', text: 'Bitte versuche es noch einmal. Wenn es wieder scheitert, melde dich bei uns.' },
};

const STATUS_LABEL: Record<string, string> = { active: 'Aktiv', trialing: 'Testphase', past_due: 'Zahlung offen', canceled: 'Gekündigt', unpaid: 'Unbezahlt', incomplete: 'Unvollständig' };

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<{ status?: string; plan?: string }> }) {
  const { status, plan } = await searchParams;
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');
  const [{ data: sub }, { data: profile }] = await Promise.all([
    supabase.from('subscriptions').select('*').eq('user_id', user.id).maybeSingle<Subscription>(),
    supabase.from('search_profiles').select('next_scan_at, mail_off').eq('user_id', user.id).maybeSingle<{ next_scan_at: string | null; mail_off: boolean }>(),
  ]);
  const active = Boolean(sub && ACTIVE_STATUSES.includes(sub.status));
  // KI-Anschreiben: wie viele sind in diesem Monat noch frei?
  let letters: { left: number; quota: number } | null = null;
  if (enabledFor(user.id)) {
    const service = createServiceClient();
    const [quota, used] = await Promise.all([letterQuota(service, user.id), usedThisMonth(service, user.id)]);
    if (quota > 0) letters = { left: Math.max(0, quota - used), quota };
  }
  const current = active ? planFor(sub!.frequency) : undefined;
  // Ohne Abo: kostenlos (freitags eine Mail)
  const shown = current ?? FREE_PLAN;
  const msg = status ? MESSAGES[status] : undefined;
  const preselect = (planFor(plan)?.frequency ?? current?.frequency) as Frequency | undefined;

  const billing = sub?.current_period_end && !sub.comp
    ? new Date(sub.current_period_end).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })
    : null;

  return (
    <div className="space-y-6">
      {msg && <Alert tone={msg.tone} title={msg.title}>{msg.text}</Alert>}

      {(
        <section className="on-inverse relative overflow-hidden rounded-lg bg-surface-inverse px-6 py-7 sm:px-8" aria-label="Dein Abo">
          <ScanField />
          <div className="relative sm:max-w-[60%]">
            <p className="text-sm font-semibold text-silver">{current ? 'Dein Abo' : 'Dein Plan'}</p>
            <p className="mt-2 text-3xl font-bold text-ink-inverse sm:text-4xl">{shown.name}</p>
            <p className="mt-2 text-ink-inverse-muted">
              {profile?.mail_off
                ? 'Die Mails hast du abbestellt.'
                : `${shown.schedule} prüfen wir deine Firmen und schicken dir neue Stellen.`}
            </p>
            <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4 text-sm">
              <div>
                <dt className="text-ink-inverse-muted">Nächste Prüfung</dt>
                <dd className="mt-0.5 font-semibold text-ink-inverse">{profile?.next_scan_at ? dateTime(profile.next_scan_at) : 'Wird geplant'}</dd>
              </div>
              {letters && (
                <div>
                  <dt className="text-ink-inverse-muted">KI-Anschreiben</dt>
                  <dd className="mt-0.5 font-semibold text-ink-inverse">Noch {letters.left} von {letters.quota} diesen Monat</dd>
                </div>
              )}
              {current && sub && billing && (
                <div>
                  <dt className="text-ink-inverse-muted">{sub.cancel_at_period_end ? 'Endet am' : 'Nächste Abrechnung'}</dt>
                  <dd className="mt-0.5 font-semibold text-ink-inverse">{billing}{!sub.cancel_at_period_end && ` · ${current.price}`}</dd>
                </div>
              )}
              {sub?.status === 'past_due' && (
                <div>
                  <dt className="text-ink-inverse-muted">Status</dt>
                  <dd className="mt-0.5 font-semibold text-ink-inverse">{STATUS_LABEL[sub.status]}</dd>
                </div>
              )}
            </dl>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.7fr)]">
        <section className="card sm:p-7">
          <h1 className="text-2xl font-bold">{active ? 'Wie oft sollen wir prüfen?' : 'Öfter informiert mit Abo'}</h1>
          <p className="mb-8 mt-2 text-ink-muted">
            {active
              ? 'Du kannst jederzeit zum anderen Abo wechseln. Nach einer Kündigung geht es kostenlos weiter, mit einer Mail pro Woche.'
              : 'Kostenlos schicken wir dir freitags neue, passende Stellen. Mit einem Abo prüfen wir öfter und du erfährst früher von neuen Stellen. Monatlich kündbar.'}
          </p>
          <form action={active ? '/api/subscription' : '/api/checkout'} method="post" className="space-y-8">
            <FrequencyPicker value={preselect} current={current?.frequency} legend={active ? 'Abo auswählen' : 'Wie oft sollen wir prüfen?'} />
            {!active && (
              <div className="space-y-3 text-sm text-ink-muted">
                <p>
                  Preis pro Monat, monatlich im Voraus. Laufzeit ein Monat, verlängert sich automatisch um einen Monat, jederzeit zum Monatsende kündbar.{' '}
                  {VAT_NOTE} Es gelten unsere <Link href="/agb" className="font-medium text-ink underline underline-offset-4">AGB</Link>.
                </p>
                <label className="flex items-start gap-3">
                  <input type="checkbox" name="consent" required className="mt-1 h-4 w-4 flex-shrink-0" />
                  <span>
                    Ich verlange ausdrücklich, dass Stellen-Scan schon vor Ablauf der Widerrufsfrist mit dem Abo beginnt. Mir ist bekannt, dass ich bei einem
                    Widerruf einen Anteil für die bis dahin erbrachten Leistungen zahle. <Link href="/agb#widerruf" className="font-medium text-ink underline underline-offset-4">Widerrufsbelehrung</Link>
                  </span>
                </label>
              </div>
            )}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button type="submit" className="btn btn-primary">{active ? 'Änderung speichern' : 'Zahlungspflichtig abonnieren'}</button>
              {active && !sub?.comp && <span className="text-sm text-ink-subtle">Der Preis wird anteilig verrechnet.</span>}
            </div>
          </form>
          {!active && <p className="mt-4 text-xs text-ink-subtle">Zahlung über Stripe: Karte, SEPA-Lastschrift und weitere Methoden.</p>}
        </section>

        <aside className="card h-fit sm:p-7">
          <h2 className="text-lg font-bold">Zahlung und Rechnungen</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {['Monatlich kündbar, ohne Mindestlaufzeit', 'Zahlung sicher über Stripe', 'Rechnungen jederzeit zum Herunterladen'].map((t) => (
              <li key={t} className="flex gap-3 text-ink-muted"><span className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-accent" aria-hidden="true" />{t}</li>
            ))}
          </ul>
          {sub?.stripe_customer_id && (
            <form action="/api/portal" method="post" className="mt-6">
              <button type="submit" className="btn btn-md btn-secondary w-full">Zahlungsart und Rechnungen</button>
            </form>
          )}
          {profile && (
            <form action={setMails} className="mt-6 border-t border-line pt-5">
              <h2 className="text-lg font-bold">Mails</h2>
              <p className="mt-2 text-sm text-ink-muted">
                {profile.mail_off ? 'Abbestellt: Du bekommst keine Mails mit neuen Stellen.' : 'Neue, passende Stellen schicken wir dir per Mail.'}
              </p>
              {!profile.mail_off && <input type="hidden" name="aus" value="1" />}
              <button type="submit" className="btn btn-md btn-secondary mt-4 w-full">{profile.mail_off ? 'Mails wieder einschalten' : 'Mails abbestellen'}</button>
            </form>
          )}
          {active && <p className="mt-4 text-sm"><Link href="/kuendigen" className="text-ink-muted underline underline-offset-4 hover:text-ink">Abo kündigen</Link></p>}
        </aside>
      </div>
    </div>
  );
}
