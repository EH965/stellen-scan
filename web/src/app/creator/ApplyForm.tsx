'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import Alert from '@/components/Alert';
import { applyCreator, type ApplyState } from './actions';
import { PLATFORMS } from './platforms';

export default function ApplyForm() {
  const [state, action, pending] = useActionState<ApplyState, FormData>(applyCreator, {});

  const v = state.values;

  if (state.done) {
    return (
      <Alert tone="positive" title="Danke, deine Bewerbung ist da">
        Wir schauen sie uns an und melden uns innerhalb weniger Tage per Mail bei dir.
      </Alert>
    );
  }

  return (
    <form action={action} className="card space-y-6 sm:p-8">
      {state.error && <Alert tone="danger" title="Bitte prüfen">{state.error}</Alert>}

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="label">Vor- und Nachname</label>
          <input id="name" name="name" required autoComplete="name" defaultValue={v?.name} className="input" />
        </div>
        <div>
          <label htmlFor="email" className="label">E-Mail-Adresse</label>
          <input id="email" name="email" type="email" required autoComplete="email" defaultValue={v?.email} className="input" />
        </div>
      </div>

      <fieldset>
        <legend className="label">Wo postest du?</legend>
        <div className="mt-2 flex flex-wrap gap-3">
          {PLATFORMS.map((p) => (
            <label key={p} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-line-control px-4 py-3 text-sm font-medium has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
              <input type="checkbox" name="platforms" value={p} defaultChecked={v?.platforms.includes(p)} className="h-4 w-4 accent-[var(--accent)]" />
              {p}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="profiles" className="label">Deine Profile</label>
        <textarea id="profiles" name="profiles" rows={2} required defaultValue={v?.profiles} className="input" placeholder="Links oder @Namen. Noch keinen Account? Schreib „noch keins“." />
      </div>

      <div>
        <label htmlFor="message" className="label">Warum passt du dazu? <span className="font-normal text-ink-subtle">(freiwillig)</span></label>
        <textarea id="message" name="message" rows={3} defaultValue={v?.message} className="input" placeholder="Zum Beispiel: Ich suche selbst gerade einen Job, studiere, mache gern Videos …" />
      </div>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="adult" required className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
        <span>Ich bin mindestens 18 Jahre alt.</span>
      </label>

      {/* Falle für Bots, für Menschen unsichtbar */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>Webseite <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-subtle">
          Wir nutzen deine Angaben nur für die Bewerbung. Mehr dazu in der <Link href="/datenschutz#creator" className="underline underline-offset-2 hover:text-ink">Datenschutzerklärung</Link>.
        </p>
        <button type="submit" disabled={pending} className="btn btn-primary flex-shrink-0">
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Bewerbung abschicken
        </button>
      </div>
    </form>
  );
}
