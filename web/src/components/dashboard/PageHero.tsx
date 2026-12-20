import ScanField from './ScanField';

export type HeroStat = { label: string; value: React.ReactNode };

/** Blauer Kopf der Dashboard-Seiten (Firmen, Suchprofil, Konto, Bewerbungsunterlagen): Titel, ein Satz, bis zu drei
 *  Kennzahlen, rechts das Punkteraster mit Scan-Linie. */
export default function PageHero({ title, text, stats, lead }: { title: React.ReactNode; text?: React.ReactNode; stats?: HeroStat[]; lead?: React.ReactNode }) {
  return (
    <section className="on-inverse relative overflow-hidden rounded-lg bg-surface-inverse px-6 py-7 sm:px-8" aria-label={typeof title === 'string' ? title : undefined}>
      <ScanField />
      <div className="relative flex items-start gap-5 sm:max-w-[60%]">
        {lead}
        <div className="min-w-0">
          <h1 className="truncate text-3xl font-bold text-ink-inverse sm:text-4xl">{title}</h1>
          {text && <p className="mt-2 text-ink-inverse-muted">{text}</p>}
          {stats && stats.length > 0 && (
            <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4 text-sm">
              {stats.map((s) => (
                <div key={s.label}>
                  <dt className="text-ink-inverse-muted">{s.label}</dt>
                  <dd className="mt-0.5 font-semibold text-ink-inverse">{s.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </section>
  );
}
