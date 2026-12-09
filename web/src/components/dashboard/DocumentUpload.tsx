'use client';

import { useActionState, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { FilePlus2, Loader2, RefreshCw } from 'lucide-react';
import { uploadDocument, type FormState } from '@/app/dashboard/konto/actions';

/** Fläche, auf die man eine Datei zieht oder klickt. Das Dateifeld liegt unsichtbar darüber, damit Ziehen und Klicken
 *  ohne eigenes Drag-and-drop-Skript funktionieren; nach der Auswahl wird sofort hochgeladen. */
function Zone({ variant, title, hint, accept, onPick, dragging, setDragging }: {
  variant: 'zone' | 'tile' | 'link';
  title: string;
  hint?: string;
  accept: string;
  onPick: () => void;
  dragging: boolean;
  setDragging: (v: boolean) => void;
}) {
  const { pending } = useFormStatus();
  const input = (
    <input
      type="file"
      name="file"
      accept={accept}
      aria-label={title}
      disabled={pending}
      onChange={(e) => e.currentTarget.files?.length && onPick()}
      onDragEnter={() => setDragging(true)}
      onDragLeave={() => setDragging(false)}
      onDrop={() => setDragging(false)}
      className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-wait"
    />
  );

  if (variant === 'link') {
    return (
      <span className="relative inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold text-ink hover:bg-surface-muted">
        {input}
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
        {pending ? 'Wird hochgeladen …' : title}
      </span>
    );
  }

  const big = variant === 'zone';
  return (
    <div
      className={`relative flex flex-col items-center justify-center rounded-lg border-[1.5px] border-dashed text-center transition-colors ${big ? 'min-h-[150px] px-6 py-8' : 'h-full min-h-[132px] px-4 py-5'} ${dragging ? 'border-ink bg-surface-muted' : 'border-line-control bg-surface-raised hover:border-ink hover:bg-surface-muted'}`}
    >
      {input}
      <span className={`flex items-center justify-center rounded-full bg-surface-muted text-ink ${big ? 'h-11 w-11' : 'h-9 w-9'}`}>
        {pending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <FilePlus2 className="h-5 w-5" aria-hidden="true" />}
      </span>
      <span className="mt-3 text-sm font-semibold text-ink">{pending ? 'Wird hochgeladen …' : title}</span>
      {hint && !pending && <span className="mt-1 text-xs text-ink-subtle">{hint}</span>}
    </div>
  );
}

export default function DocumentUpload({ kind, variant = 'zone', title, hint, accept }: {
  kind: 'lebenslauf' | 'anschreiben';
  variant?: 'zone' | 'tile' | 'link';
  title: string;
  hint?: string;
  accept: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(uploadDocument, {});
  const [dragging, setDragging] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={action} className={variant === 'link' ? 'inline-block' : variant === 'tile' ? 'h-full' : undefined}>
      <input type="hidden" name="kind" value={kind} />
      <Zone variant={variant} title={title} hint={hint} accept={accept} onPick={() => form.current?.requestSubmit()} dragging={dragging} setDragging={setDragging} />
      {state.error && <p className="mt-2 text-sm text-danger" role="alert">{state.error}</p>}
    </form>
  );
}
