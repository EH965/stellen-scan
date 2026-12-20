'use client';

import { useActionState, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import Alert from '@/components/Alert';
import { applyCreator, type ApplyState } from './actions';
import { FOLLOWERS, NICHES, PLATFORMS } from './platforms';
import { DISCOUNT, MODEL, pct } from './program';

const STEPS = ['Deine Kanäle', 'Deine Videos', 'Kontakt'];

const choice = 'flex cursor-pointer items-center gap-2.5 rounded-lg border border-line-control px-4 py-3 text-sm font-medium has-[:checked]:border-accent has-[:checked]:bg-accent-soft';

/**
 * Bewerbung in drei Schritten. Alle Felder bleiben im Formular (nur ausgeblendet), damit sie zusammen abgeschickt
 * werden; jeder Schritt wird vor dem Weiterblättern im Browser geprüft, der Server prüft am Ende noch einmal.
 */
export default function ApplyForm() {
  const [state, action, pending] = useActionState<ApplyState, FormData>(applyCreator, {});
  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState('');
  const parts = useRef<(HTMLDivElement | null)[]>([]);
  const v = state.values;

  if (state.done) {
    return (
      <Alert tone="positive" title="Danke, deine Bewerbung ist da">
        Wir schauen sie uns an und melden uns innerhalb weniger Tage per Mail bei dir.
      </Alert>
    );
  }

  function next() {
    const part = parts.current[step];
    if (!part) return;
    if (step === 0 && !part.querySelector('input[name="platforms"]:checked')) {
      setStepError('Bitte wähle mindestens eine Plattform.');
      return;
    }
    const fields = Array.from(part.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'));
    for (const f of fields) if (!f.checkValidity()) { f.reportValidity(); return; }
    setStepError('');
    setStep((s) => s + 1);
  }

  return (
    <form action={action} className="card sm:p-8">
      <ol className="mb-8 grid grid-cols-3 gap-2" aria-label="Fortschritt">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? 'step' : undefined}>
            <span className={`block h-1.5 rounded-full ${i <= step ? 'bg-accent' : 'bg-line'}`} />
            <span className={`mt-2 block text-sm ${i === step ? 'font-semibold' : 'text-ink-subtle'}`}>{i + 1}. {s}</span>
          </li>
        ))}
      </ol>

      <div ref={(el) => { parts.current[0] = el; }} hidden={step !== 0} className="space-y-6">
        <fieldset>
          <legend className="label">Wo postest du?</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {PLATFORMS.map((p) => (
              <label key={p} className={choice}>
                <input type="checkbox" name="platforms" value={p} defaultChecked={v?.platforms.includes(p)} className="h-4 w-4 accent-[var(--accent)]" />
                {p}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="profiles" className="label">Deine Profile</label>
          <textarea id="profiles" name="profiles" rows={2} required minLength={3} defaultValue={v?.profiles} className="input" placeholder="Links oder @Namen. Noch keinen Account? Schreib „noch keins“." />
        </div>
        <fieldset>
          <legend className="label">Wie viele Follower hast du ungefähr?</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {FOLLOWERS.map((f, i) => (
              <label key={f} className={choice}>
                <input type="radio" name="followers" value={f} required={i === 0} defaultChecked={v?.followers === f} className="h-4 w-4 accent-[var(--accent)]" />
                {f}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div ref={(el) => { parts.current[1] = el; }} hidden={step !== 1} className="space-y-6">
        <fieldset>
          <legend className="label">Worum geht es in deinen Videos?</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {NICHES.map((n, i) => (
              <label key={n} className={choice}>
                <input type="radio" name="niche" value={n} required={i === 0} defaultChecked={v?.niche === n} className="h-4 w-4 accent-[var(--accent)]" />
                {n}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="message" className="label">Warum passt du dazu? <span className="font-normal text-ink-subtle">(freiwillig)</span></label>
          <textarea id="message" name="message" rows={3} defaultValue={v?.message} className="input" placeholder="Zum Beispiel: Ich suche selbst gerade einen Job, studiere, mache gern Videos …" />
        </div>
        {MODEL === 'provision' && (
          <div>
            <label htmlFor="code" className="label">Wunsch-Code <span className="font-normal text-ink-subtle">(freiwillig)</span></label>
            <input id="code" name="code" maxLength={15} pattern="[A-Za-z0-9]{3,15}" defaultValue={v?.code} className="input uppercase" placeholder="z. B. LISA10" />
            <p className="mt-2 text-sm text-ink-subtle">3 bis 15 Buchstaben oder Ziffern. Mit diesem Code sparen deine Zuschauer {pct(DISCOUNT)}.</p>
          </div>
        )}
      </div>

      <div ref={(el) => { parts.current[2] = el; }} hidden={step !== 2} className="space-y-6">
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor="name" className="label">Vor- und Nachname</label>
            <input id="name" name="name" required minLength={2} autoComplete="name" defaultValue={v?.name} className="input" />
          </div>
          <div>
            <label htmlFor="email" className="label">E-Mail-Adresse</label>
            <input id="email" name="email" type="email" required autoComplete="email" defaultValue={v?.email} className="input" />
          </div>
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="adult" required className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
          <span>Ich bin mindestens 18 Jahre alt.</span>
        </label>
        <p className="text-sm text-ink-subtle">
          Wir nutzen deine Angaben nur für die Bewerbung. Mehr dazu in der <Link href="/datenschutz#creator" className="underline underline-offset-2 hover:text-ink">Datenschutzerklärung</Link>.
        </p>
      </div>

      {/* Falle für Bots, für Menschen unsichtbar */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>Webseite <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      {(state.error || stepError) && <div className="mt-8" role="alert"><Alert tone="danger" title="Bitte prüfen">{stepError || state.error}</Alert></div>}

      <div className="mt-8 flex items-center justify-between gap-4">
        {step > 0
          ? <button type="button" onClick={() => { setStepError(''); setStep((s) => s - 1); }} className="btn btn-secondary"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Zurück</button>
          : <span />}
        {step < STEPS.length - 1
          ? <button type="button" onClick={next} className="btn btn-primary">Weiter <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
          : (
            <button type="submit" disabled={pending} className="btn btn-primary">
              {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Bewerbung abschicken
            </button>
          )}
      </div>
    </form>
  );
}
