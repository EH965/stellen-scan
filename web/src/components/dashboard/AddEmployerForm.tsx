'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { Plus } from 'lucide-react';
import { addEmployer, type FormState } from '@/app/actions';

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn btn-md btn-primary w-full">
      <Plus className="h-4 w-4" aria-hidden="true" />
      {pending ? 'Wird hinzugefügt …' : 'Firma hinzufügen'}
    </button>
  );
}

export default function AddEmployerForm({ disabled }: { disabled?: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(addEmployer, {});
  return (
    <form action={action} className="space-y-5">
      {state.error && <div className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{state.error}</div>}
      {state.ok && <div className="rounded-lg bg-positive-soft px-4 py-3 text-sm text-ink" role="status">{state.ok}</div>}
      <fieldset disabled={disabled} className="space-y-5">
        <div>
          <label htmlFor="name" className="label">Firma</label>
          <input id="name" name="name" required className="input" placeholder="z. B. Muster Aerospace GmbH" />
        </div>
        <div>
          <label htmlFor="careers_url" className="label">Karriereseite</label>
          <input id="careers_url" name="careers_url" type="url" required className="input" placeholder="https://karriere.muster.de/stellen" />
          <p className="hint">Am besten die Seite mit der Stellenliste, nicht die Startseite.</p>
        </div>
        <Submit />
      </fieldset>
    </form>
  );
}
