'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { ArrowRight, Loader2, Plus } from 'lucide-react';
import { saveProfile, type FormState } from '@/app/actions';
import LocationInput from './LocationInput';
import { ENTRY_OPTIONS, EXPERIENCE_OPTIONS, INDUSTRIES, type SearchProfile } from '@/lib/types';

const RADII = [10, 25, 50, 100];
const CHOICE =
  'flex cursor-pointer items-center gap-2 rounded-lg border border-line-control bg-surface-raised px-3 text-sm font-medium text-ink transition-colors hover:border-accent has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:checked]:shadow-[0_0_0_1px_var(--accent)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2';
const CHIP =
  'inline-flex cursor-pointer items-center gap-2 rounded-full border border-line-control bg-surface-raised px-3 py-1.5 text-sm text-ink transition-colors hover:border-accent has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-on has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2';
const KNOWN_INDUSTRIES = new Set<string>(INDUSTRIES);

function Optional() {
  return <span className="font-normal text-ink-subtle">(optional)</span>;
}

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn btn-primary w-full sm:w-auto">
      {pending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : null}
      {pending ? 'Wird gespeichert …' : label}
      {!pending && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

/** Bis zu zwei weitere Orte: erst sichtbar nach Klick auf Plus, je Klick ein Feld. Gespeicherte Orte sind gleich da. */
function ExtraLocations({ extra }: { extra: NonNullable<SearchProfile['extra_locations']> }) {
  const [shown, setShown] = useState(Math.min(2, extra.filter((x) => x?.name).length));
  const [added, setAdded] = useState(false);
  return (
    <>
      {[0, 1].slice(0, shown).map((i) => {
        const x = extra[i];
        return (
          <div key={i} className="mt-2">
            <LocationInput name={`location_${i + 2}`} required={false} label={`Weiterer Ort ${i + 1}`}
              placeholder="Weiterer Ort" autoFocus={added && i === shown - 1}
              defaultValue={x?.name ?? ''} defaultLat={x?.lat} defaultLon={x?.lon} />
          </div>
        );
      })}
      {shown < 2 && (
        <button type="button" onClick={() => { setShown(shown + 1); setAdded(true); }}
          aria-label="Weiteren Ort hinzufügen" title="Weiteren Ort hinzufügen"
          className="mt-2 flex h-9 w-9 items-center justify-center rounded-full border border-line-control bg-surface-raised text-ink-muted transition-colors hover:border-accent hover:text-ink">
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </>
  );
}

export default function ProfileForm({ profile, next, submitLabel, showRescan }: { profile?: SearchProfile | null; next: string; submitLabel: string; showRescan?: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(saveProfile, {});
  const levels = profile?.experience_levels ?? [];
  const entry = profile?.entry_kinds ?? [];
  const industries = profile?.industries ?? [];
  const extra = profile?.extra_locations ?? [];
  const extraIndustries = industries.filter((i) => !KNOWN_INDUSTRIES.has(i));
  return (
    <form action={action} className="space-y-7">
      <input type="hidden" name="next" value={next} />
      {state.error && <div className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{state.error}</div>}

      <div>
        <label htmlFor="roles" className="label">Gesuchte Rollen</label>
        <textarea id="roles" name="roles" rows={2} required className="input" defaultValue={profile?.roles.join(', ')} placeholder="z. B. Konstrukteur, Mechanical Engineer, Entwicklungsingenieur Mechanik" />
      </div>

      <fieldset>
        <legend className="label">Wie viel Berufserfahrung sollen die Stellen verlangen? <span className="font-normal text-ink-subtle">(mehrere möglich)</span></legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {EXPERIENCE_OPTIONS.map((o) => (
            <label key={o.value} className={`${CHOICE} h-11`}>
              <input type="checkbox" name="experience_levels" value={o.value} defaultChecked={levels.includes(o.value)} className="h-4 w-4 accent-[var(--primary)]" />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">Stellen für Studierende und Berufseinsteiger <Optional /></legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ENTRY_OPTIONS.map((o) => (
            <label key={o.value} className={`${CHOICE} h-11`}>
              <input type="checkbox" name="entry_kinds" value={o.value} defaultChecked={entry.includes(o.value)} className="h-4 w-4 accent-[var(--primary)]" />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">Personaldienstleister <Optional /></legend>
        <label className={`${CHOICE} min-h-11 py-2`}>
          <input type="checkbox" name="include_agencies" defaultChecked={Boolean(profile?.include_agencies)} className="h-4 w-4 flex-shrink-0 accent-[var(--primary)]" />
          Auch Stellen von Zeitarbeit und Personalvermittlung
        </label>
      </fieldset>

      <div className="grid gap-7 sm:grid-cols-[1fr_180px]">
        <div>
          <label htmlFor="location" className="label">Ort oder Postleitzahl</label>
          <LocationInput defaultValue={profile?.location ?? ''} defaultLat={profile?.lat} defaultLon={profile?.lon} />
          <ExtraLocations extra={extra} />
        </div>
        <div>
          <label htmlFor="radius_km" className="label">Umkreis</label>
          <select id="radius_km" name="radius_km" className="input" defaultValue={String(profile?.radius_km ?? 25)}>
            {RADII.map((r) => <option key={r} value={r}>{r} km</option>)}
          </select>
        </div>
      </div>

      <fieldset>
        <legend className="label">Branchen <Optional /></legend>
        <div className="flex flex-wrap gap-2">
          {INDUSTRIES.map((i) => (
            <label key={i} className={CHIP}>
              <input type="checkbox" name="industries" value={i} defaultChecked={industries.includes(i)} className="sr-only" />
              {i}
            </label>
          ))}
        </div>
        <input name="industries_extra" aria-label="Weitere Branchen" className="input mt-3" defaultValue={extraIndustries.join(', ')} placeholder="Weitere Branchen, z. B. Raumfahrt-Startups, Archive" />
      </fieldset>

      <div>
        <label htmlFor="wish_companies" className="label">Wunschfirmen <Optional /></label>
        <input id="wish_companies" name="wish_companies" className="input" defaultValue={profile?.wish_companies.join(', ')} placeholder="z. B. BMW, Siemens, Hensoldt" />
      </div>

      <div>
        <label htmlFor="exclude_terms" className="label">Ausschließen <Optional /></label>
        <input id="exclude_terms" name="exclude_terms" className="input" defaultValue={profile?.exclude_terms.join(', ')} placeholder="z. B. Vertrieb, Teamleitung, Elektronik" />
      </div>


      {showRescan && (
        <label className="flex items-start gap-3 text-sm text-ink">
          <input type="checkbox" name="rescan" className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
          <span><span className="font-semibold">Stellenscan neu starten</span><br /><span className="text-ink-muted">Sinnvoll, wenn du Rollen, Ort oder Umkreis geändert hast. Neue Firmen kommen dazu, bestehende bleiben.</span></span>
        </label>
      )}

      <Submit label={submitLabel} />
    </form>
  );
}
