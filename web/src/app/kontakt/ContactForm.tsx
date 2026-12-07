'use client';

import { useActionState } from 'react';
import { Loader2 } from 'lucide-react';
import Alert from '@/components/Alert';
import { sendContact, type ContactState } from './actions';

export default function ContactForm({ defaultEmail = '' }: { defaultEmail?: string }) {
  const [state, action, pending] = useActionState<ContactState, FormData>(sendContact, {});
  if (state.ok) return <Alert tone="positive" title="Danke für deine Nachricht">Wir melden uns so bald wie möglich per Mail bei dir.</Alert>;
  return (
    <form action={action} className="card space-y-6 sm:p-7">
      {state.error && <Alert tone="danger" title="Bitte prüfen">{state.error}</Alert>}
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="label">Name</label>
          <input id="name" name="name" required autoComplete="name" className="input" />
        </div>
        <div>
          <label htmlFor="email" className="label">E-Mail-Adresse</label>
          <input id="email" name="email" type="email" required autoComplete="email" defaultValue={defaultEmail} className="input" />
        </div>
      </div>
      <div>
        <label htmlFor="message" className="label">Nachricht</label>
        <textarea id="message" name="message" rows={6} required minLength={10} className="input" />
      </div>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>Webseite <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <p className="text-xs text-ink-subtle">Wir nutzen deine Angaben nur, um dir zu antworten. Mehr dazu in der <a href="/datenschutz#kontakt" className="underline underline-offset-4">Datenschutzerklärung</a>.</p>
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        Nachricht senden
      </button>
    </form>
  );
}
