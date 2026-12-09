'use client';

import { useActionState, useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { Upload } from 'lucide-react';
import { uploadDocument, type FormState } from '@/app/dashboard/konto/actions';

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn btn-sm btn-secondary">
      <Upload className="h-4 w-4" aria-hidden="true" />
      {pending ? 'Wird hochgeladen …' : label}
    </button>
  );
}

/** Eine Datei hochladen (Lebenslauf oder Anschreiben). */
export default function DocumentUpload({ kind, label, accept, disabled }: { kind: 'lebenslauf' | 'anschreiben'; label: string; accept: string; disabled?: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(uploadDocument, {});
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={action} className="space-y-3">
      {state.error && <div className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{state.error}</div>}
      {state.ok && <div className="rounded-lg bg-positive-soft px-4 py-3 text-sm text-ink" role="status">{state.ok}</div>}
      <input type="hidden" name="kind" value={kind} />
      <fieldset disabled={disabled} className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="file"
          name="file"
          required
          accept={accept}
          aria-label={label}
          className="block w-full text-sm text-ink-muted file:mr-3 file:h-10 file:cursor-pointer file:rounded-lg file:border file:border-line-control file:bg-surface-raised file:px-4 file:text-sm file:font-semibold file:text-ink hover:file:border-ink"
        />
        <Submit label={label} />
      </fieldset>
    </form>
  );
}
