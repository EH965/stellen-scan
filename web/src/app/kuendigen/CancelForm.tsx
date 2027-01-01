'use client';

import { useActionState, useState } from 'react';
import { Loader2, Printer } from 'lucide-react';
import Alert from '@/components/Alert';
import { cancelContract, type CancelState } from './actions';

export default function CancelForm({ defaultEmail = '' }: { defaultEmail?: string }) {
  const [state, action, pending] = useActionState<CancelState, FormData>(cancelContract, {});
  const [kind, setKind] = useState<'ordentlich' | 'ausserordentlich'>('ordentlich');
  const [when, setWhen] = useState<'next' | 'date'>('next');

  if (state.done) {
    const d = state.done;
    return (
      <div className="space-y-6">
        <Alert tone="positive" title="Deine Kündigung ist eingegangen">
          Eingang am {d.receivedAt} Uhr. {d.mailSent ? `Eine Bestätigung wurde an ${d.email} versandt.` : 'Der Mailversand ist fehlgeschlagen. Bitte speichere diese Bestätigung und kontaktiere uns.'}
        </Alert>
        <div className="card">
          <h2 className="text-lg font-bold">Deine Kündigungserklärung</h2>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-ink-subtle">Eingang</dt><dd>{d.receivedAt} Uhr</dd>
            <dt className="text-ink-subtle">Name</dt><dd>{d.name}</dd>
            <dt className="text-ink-subtle">E-Mail</dt><dd>{d.email}</dd>
            <dt className="text-ink-subtle">Art</dt><dd>{d.kind === 'ordentlich' ? 'Ordentliche Kündigung' : 'Außerordentliche Kündigung'}</dd>
            {d.reason && <><dt className="text-ink-subtle">Grund</dt><dd className="whitespace-pre-line">{d.reason}</dd></>}
            <dt className="text-ink-subtle">Zeitpunkt</dt><dd>{d.when}</dd>
            {d.details && <><dt className="text-ink-subtle">Weitere Angaben</dt><dd className="whitespace-pre-line">{d.details}</dd></>}
            <dt className="text-ink-subtle">Vertrag</dt><dd>Stellen-Scan Abo</dd>
          </dl>
          <p className="mt-4 text-sm text-ink-muted">{d.outcome}</p>
          <button type="button" onClick={() => window.print()} className="btn btn-md btn-secondary mt-6 print:hidden">
            <Printer className="h-4 w-4" aria-hidden="true" /> Drucken oder als PDF speichern
          </button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="card space-y-6 sm:p-7">
      {state.error && <Alert tone="danger" title="Bitte prüfen">{state.error}</Alert>}

      <p className="rounded-lg bg-surface-muted px-4 py-3 text-sm leading-6 text-ink-muted">
        Du kündigst dein Abo <strong className="font-semibold text-ink">zum nächstmöglichen Zeitpunkt</strong>, also zum Ende des
        bezahlten Monats. Bis dahin bekommst du weiter deine Mails.
      </p>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="label">Vor- und Nachname</label>
          <input id="name" name="name" required autoComplete="name" className="input" />
        </div>
        <div>
          <label htmlFor="email" className="label">E-Mail-Adresse deines Kontos</label>
          <input id="email" name="email" type="email" required autoComplete="email" defaultValue={defaultEmail} className="input" />
          <p className="mt-1.5 text-xs text-ink-subtle">Daran erkennen wir deinen Vertrag. Hierhin geht auch die Bestätigung.</p>
        </div>
      </div>

      {/* Pflichtangaben nach § 312k BGB (Art der Kündigung, Grund, Zeitpunkt): vorausgewählt, Abweichungen hier */}
      <details className="group rounded-lg border border-line px-4 py-3 text-sm" open={kind === 'ausserordentlich' || when === 'date'}>
        <summary className="cursor-pointer list-none font-semibold text-ink marker:hidden [&::-webkit-details-marker]:hidden">
          <span className="flex items-center justify-between gap-4">
            Aus wichtigem Grund oder zu einem bestimmten Datum kündigen
            <span className="text-ink-subtle transition-transform group-open:rotate-45" aria-hidden="true">+</span>
          </span>
        </summary>
        <div className="mt-4 space-y-5">
          <fieldset>
            <legend className="label">Art der Kündigung</legend>
            <div className="space-y-2">
              <label className="flex items-start gap-3">
                <input type="radio" name="kind" value="ordentlich" checked={kind === 'ordentlich'} onChange={() => setKind('ordentlich')} className="mt-1" />
                <span>Ordentliche Kündigung</span>
              </label>
              <label className="flex items-start gap-3">
                <input type="radio" name="kind" value="ausserordentlich" checked={kind === 'ausserordentlich'} onChange={() => setKind('ausserordentlich')} className="mt-1" />
                <span>Außerordentliche Kündigung aus wichtigem Grund</span>
              </label>
            </div>
          </fieldset>
          {kind === 'ausserordentlich' && (
            <div>
              <label htmlFor="reason" className="label">Grund der Kündigung</label>
              <textarea id="reason" name="reason" rows={3} required className="input" />
            </div>
          )}
          <fieldset>
            <legend className="label">Zeitpunkt</legend>
            <div className="space-y-2">
              <label className="flex items-center gap-3">
                <input type="radio" name="when" value="next" checked={when === 'next'} onChange={() => setWhen('next')} />
                Zum nächstmöglichen Zeitpunkt
              </label>
              <label className="flex flex-wrap items-center gap-3">
                <input type="radio" name="when" value="date" checked={when === 'date'} onChange={() => setWhen('date')} />
                Zu einem bestimmten Datum
                {when === 'date' && <input type="date" name="date" required className="input w-auto" aria-label="Datum der Kündigung" />}
              </label>
            </div>
          </fieldset>
          <div>
            <label htmlFor="details" className="label">Weitere Angaben <span className="font-normal text-ink-subtle">(freiwillig)</span></label>
            <textarea id="details" name="details" rows={2} className="input" placeholder="Zum Beispiel eine andere E-Mail-Adresse, unter der dein Abo läuft" />
          </div>
        </div>
      </details>

      {/* Falle für Bots, für Menschen unsichtbar */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>Webseite <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        Jetzt kündigen
      </button>
    </form>
  );
}
