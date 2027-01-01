'use client';

import { useActionState } from 'react';
import { Loader2, Printer } from 'lucide-react';
import Alert from '@/components/Alert';
import { withdrawContract, type WithdrawState } from './actions';

export default function WithdrawForm({ defaultEmail = '' }: { defaultEmail?: string }) {
  const [state, action, pending] = useActionState<WithdrawState, FormData>(withdrawContract, {});

  if (state.done) {
    const d = state.done;
    return (
      <div className="space-y-6">
        <Alert tone="positive" title="Dein Widerruf ist eingegangen">
          Eingang am {d.receivedAt} Uhr. {d.mailSent ? `Eine Bestätigung wurde an ${d.email} versandt.` : 'Der Mailversand ist fehlgeschlagen. Bitte speichere diese Bestätigung und kontaktiere uns.'}
        </Alert>
        <div className="card">
          <h2 className="text-lg font-bold">Deine Widerrufserklärung</h2>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-ink-subtle">Eingang</dt><dd>{d.receivedAt} Uhr</dd>
            <dt className="text-ink-subtle">Name</dt><dd>{d.name}</dd>
            <dt className="text-ink-subtle">E-Mail</dt><dd>{d.email}</dd>
            <dt className="text-ink-subtle">Vertrag</dt><dd>{d.contract}</dd>
            {d.orderedAt && <><dt className="text-ink-subtle">Bestellt am</dt><dd>{d.orderedAt}</dd></>}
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
        <div>
          <label htmlFor="contract" className="label">Vertrag</label>
          <input id="contract" name="contract" defaultValue="Stellen-Scan Abo" className="input" />
        </div>
        <div>
          <label htmlFor="ordered" className="label">Bestellt am <span className="font-normal text-ink-subtle">(freiwillig)</span></label>
          <input id="ordered" name="ordered" type="date" className="input" />
        </div>
      </div>

      {/* Falle für Bots: bleibt für Menschen unsichtbar und leer */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />

      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Widerruf bestätigen
      </button>
    </form>
  );
}
