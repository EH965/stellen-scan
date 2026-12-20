import { Bookmark, EyeOff, ExternalLink, MapPin, RotateCcw } from 'lucide-react';
import { setPostingStatus } from '@/app/actions';
import { NEW_DAYS, daysSince } from '@/lib/format';
import CompanyLogo from './CompanyLogo';
import LockedTeaser from './LockedTeaser';
import ApplyButton from '@/components/bewerben/ApplyButton';
import type { UserPosting } from '@/lib/types';

function Action({ url, status, label, icon: Icon, active = false }: { url: string; status: string; label: string; icon: typeof Bookmark; active?: boolean }) {
  return (
    <form action={setPostingStatus}>
      <input type="hidden" name="url" value={url} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" aria-pressed={active || undefined} aria-label={label} title={label}
        className={`flex h-8 w-8 items-center justify-center rounded-md hover:bg-surface-muted ${active ? 'text-[#c98a00]' : 'text-ink-subtle hover:text-ink'}`}>
        <Icon className={`h-4 w-4 ${active ? 'fill-[#f5b800]' : ''}`} aria-hidden="true" />
      </button>
    </form>
  );
}

/** apply: nur bei eingeschaltetem "Mit KI bewerben" gesetzt (Stelle -> vorhandenes Anschreiben).
 *  newSince: Stichtag für "Neu" (vorheriger Besuch); null = alles Ungesehene der letzten 30 Tage ist neu. */
export default function JobList({ items, empty, locked = 0, apply = null, newSince = null }: { items: UserPosting[]; empty: React.ReactNode; locked?: number; apply?: Record<string, string> | null; newSince?: string | null }) {
  if (!items.length && !locked) return <div className="rounded-lg border border-line bg-surface-raised px-6 py-12 text-center text-ink-muted">{empty}</div>;
  return (
    <>
    {items.length > 0 && <ul className="divide-y divide-line rounded-lg border border-line bg-surface-raised">
      {items.map((item) => {
        const p = item.postings;
        if (!p) return null;
        const age = daysSince(p.posted_date);
        const isNew = item.status === 'neu' && !p.gone_at && (age === null || age <= NEW_DAYS) && (!newSince || Date.parse(item.found_at) > Date.parse(newSince));
        const border = item.match_note?.includes('Grenzfall');
        return (
          <li key={item.posting_url} className="group flex items-start gap-4 px-5 py-4 hover:bg-surface-muted">
            <CompanyLogo id={p.employer_id} hasLogo={Boolean(p.employers?.logo_url || p.employers?.website)} size="lg" />
            <div className="min-w-0 flex-1">
              <a href={p.link_url ?? p.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-2 font-semibold text-ink hover:underline hover:underline-offset-4">
                {p.title}
                <ExternalLink className="mt-1 h-3.5 w-3.5 flex-shrink-0 text-ink-subtle" aria-hidden="true" />
                <span className="sr-only">(öffnet die Anzeige in neuem Tab)</span>
              </a>
              <p className="mt-0.5 text-sm text-ink-muted">{p.company}</p>
              {p.location && <p className="mt-0.5 flex items-center gap-1 text-sm text-ink-subtle"><MapPin className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />{p.location}</p>}
              {/* Handy: Button unter der Stelle, damit der Titel Platz behält */}
              {apply && <div className="mt-3 sm:hidden"><ApplyButton postingUrl={item.posting_url} existingId={apply[item.posting_url]} title={p.title} company={p.company} /></div>}
            </div>
            <div className="flex flex-shrink-0 flex-col items-end gap-2">
              <div className="flex items-center gap-2">
                {isNew && <span className="badge badge-new">Neu</span>}
                {border && <span className="badge badge-warning">Grenzfall Ort</span>}
                {p.gone_at && <span className="badge badge-warning">Nicht mehr ausgeschrieben</span>}
                {apply && <ApplyButton postingUrl={item.posting_url} existingId={apply[item.posting_url]} title={p.title} company={p.company} className="hidden sm:inline-flex" />}
              </div>
              {p.posted_date && <span className="text-xs text-ink-subtle">veröffentlicht am {new Date(p.posted_date).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}</span>}
              <div className="flex gap-1">
                {/* Gemerkt: gelb gefülltes Lesezeichen, immer sichtbar; ein Klick nimmt es wieder von der Merkliste */}
                {item.status === 'gemerkt'
                  ? <Action url={item.posting_url} status="gesehen" label="Gemerkt, nicht mehr merken" icon={Bookmark} active />
                  : <span className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"><Action url={item.posting_url} status="gemerkt" label="Merken" icon={Bookmark} /></span>}
                <span className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  {item.status === 'ausgeblendet' ? <Action url={item.posting_url} status="gesehen" label="Wieder einblenden" icon={RotateCcw} /> : <Action url={item.posting_url} status="ausgeblendet" label="Ausblenden" icon={EyeOff} />}
                </span>
              </div>
            </div>
          </li>
        );
      })}
    </ul>}
    <LockedTeaser count={locked} kind="jobs" />
    </>
  );
}
