'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { deleteAccount, type FormState } from '@/app/dashboard/konto/actions';

function Submit({ ready }: { ready: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={!ready || pending} className="btn btn-md border-danger bg-surface-raised text-danger hover:bg-danger-soft">
      {pending ? 'Wird gelöscht …' : 'Konto endgültig löschen'}
    </button>
  );
}

/** Konto löschen: erst nach Eintippen von LÖSCHEN. Ein laufendes Abo endet dabei sofort. */
export default function DeleteAccount({ hasSubscription }: { hasSubscription: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(deleteAccount, {});
  const [confirm, setConfirm] = useState('');
  return (
    <form action={action} className="space-y-4">
      {state.error && <div className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{state.error}</div>}
      <p className="text-sm text-ink-muted">
        Wir löschen dein Suchprofil, deine Firmenliste, alle gefundenen Stellen, deine Unterlagen und dein Konto. Das lässt sich nicht rückgängig machen.
        {hasSubscription && ' Dein Abo endet sofort, es wird nichts mehr abgebucht.'} Rechnungen bewahren wir auf, solange das Gesetz es verlangt.
      </p>
      <div className="max-w-xs">
        <label htmlFor="confirm-delete" className="label">Zum Bestätigen LÖSCHEN eintippen</label>
        <input id="confirm-delete" name="confirm" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="input" />
      </div>
      <Submit ready={confirm.trim().toUpperCase() === 'LÖSCHEN'} />
    </form>
  );
}
