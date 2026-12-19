'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileCheck2, Sparkles, X } from 'lucide-react';
import { ApplicationPanel } from './ApplicationPanel';
import { useApplication } from './useApplication';

/** Knopf "Mit KI bewerben" an einer Stelle im Dashboard. Öffnet einen Dialog mit Fortschritt, Rückfragen und dem
 *  fertigen Anschreiben. Gibt es schon eins (existingId), wird es gezeigt. Ist ein neues fertig, wird der Knopf sofort
 *  zu "Dein Anschreiben" (ohne Neuladen); beim Schließen holt die Seite den Stand vom Server nach. */
export default function ApplyButton({ postingUrl, existingId, title, company, className = 'inline-flex' }: { postingUrl: string; existingId?: string; title: string; company: string; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  const { app, problem, busy, start, open, send, reset } = useApplication();
  const router = useRouter();
  const [doneId, setDoneId] = useState<string | undefined>();
  const finishedId = app?.status === 'done' && !app.isTest ? app.id : undefined;
  const letterId = existingId ?? doneId ?? finishedId;

  useEffect(() => {
    if (opened) dialog.current?.showModal();
  }, [opened]);

  const launch = () => {
    setOpened(true);
    if (letterId) void open(letterId);
    else void start({ postingUrl });
  };
  const close = () => {
    dialog.current?.close();
    setOpened(false);
    const finished = app?.status === 'done';
    if (finishedId) setDoneId(finishedId); // bleibt nach dem Schließen, bis die Seite neu geladen ist
    if (finished || app?.status === 'failed' || problem) reset();
    if (finished && !existingId) router.refresh();
  };

  return (
    <>
      <button
        type="button"
        onClick={launch}
        className={`${className} h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold ${letterId ? 'border border-accent bg-surface-raised text-accent hover:bg-accent-soft' : 'btn-primary text-white'}`}
        title={letterId ? 'Dein Anschreiben zu dieser Stelle ansehen' : 'Anschreiben zu dieser Stelle mit KI erstellen'}
      >
        {letterId ? <FileCheck2 className="h-4 w-4" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
        {letterId ? 'Dein Anschreiben' : 'Mit KI bewerben'}
      </button>
      {opened && (
        <dialog ref={dialog} onClose={close} className="w-[min(640px,calc(100vw-2rem))] rounded-xl border border-line bg-surface-raised p-0 text-ink shadow-xl backdrop:bg-black/40" aria-labelledby="bewerben-titel">
          <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div className="min-w-0">
              <h2 id="bewerben-titel" className="truncate font-bold">Anschreiben für {title}</h2>
              <p className="truncate text-sm text-ink-muted">{company}</p>
            </div>
            <button type="button" onClick={close} className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-muted hover:text-ink" aria-label="Schließen">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="max-h-[75vh] overflow-y-auto px-6 py-5">
            <ApplicationPanel app={app} problem={problem} busy={busy} send={send} />
            {app?.status === 'running' && <p className="mt-5 text-xs text-ink-subtle">Das dauert meist ein bis zwei Minuten. Du kannst das Fenster offen lassen.</p>}
          </div>
        </dialog>
      )}
    </>
  );
}
