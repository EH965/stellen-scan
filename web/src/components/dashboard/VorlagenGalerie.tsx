'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Download, Lock } from 'lucide-react';

export type GalleryDoc = { file: string; preview: string };
export type GalleryStyle = { style: string; cv: GalleryDoc; letter: GalleryDoc };

/** Vorlagen unter Bewerbungsunterlagen: links Stil wählen, rechts Lebenslauf und Anschreiben groß. Free-User sehen die
 *  Vorschau mit "Mit Abo", Abonnenten laden die Word-Datei herunter (/api/vorlagen prüft das Abo noch einmal). */
export default function VorlagenGalerie({ styles, subscriber }: { styles: GalleryStyle[]; subscriber: boolean }) {
  const [picked, setPicked] = useState(0);
  const cur = styles[picked] ?? styles[0];
  const docs: [string, GalleryDoc][] = [['Lebenslauf', cur.cv], ['Anschreiben', cur.letter]];

  return (
    <div className="mt-5 flex flex-col gap-8 lg:flex-row">
      <div className="flex flex-col gap-2.5 lg:w-64 lg:flex-shrink-0">
        <p className="mb-1 text-sm font-semibold text-ink-subtle">Stil wählen</p>
        {styles.map((s, i) => {
          const on = i === picked;
          return (
            <button
              key={s.style}
              type="button"
              onClick={() => setPicked(i)}
              aria-pressed={on}
              className={`flex items-center gap-3.5 rounded-lg border p-3 text-left transition-colors ${on ? 'border-accent bg-accent-soft shadow-[0_0_0_1px_var(--accent)]' : 'border-line bg-surface-raised hover:border-line-control'}`}
            >
              <Image src={s.cv.preview} alt="" width={54} height={76} unoptimized className="h-[72px] w-[54px] flex-shrink-0 rounded-sm object-cover object-top shadow-sm" />
              <span>
                <span className="block text-[15px] font-semibold text-ink">{s.style}</span>
                <span className="mt-0.5 block text-xs text-ink-subtle">Lebenslauf + Anschreiben</span>
              </span>
            </button>
          );
        })}

        {subscriber ? (
          <p className="mt-3 rounded-lg bg-surface-muted p-4 text-sm text-ink-muted">
            Beide Dateien als Word herunterladen, Beispieltext ersetzen, Foto einfügen, fertig.
          </p>
        ) : (
          <div className="mt-3 rounded-lg bg-accent-soft p-4">
            <p className="text-sm font-semibold">In jedem Abo enthalten</p>
            <p className="mt-1.5 text-sm text-ink-muted">Alle {styles.length * 2} Vorlagen als Word-Datei herunterladen und anpassen.</p>
            <Link href="/dashboard/abo" className="btn btn-md btn-primary mt-3.5 w-full">Abo ansehen</Link>
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="mb-5 text-base text-ink-muted">
          Lesbar für Bewerbersysteme (ATS): echter Text statt Textfelder, übliche Überschriften. Ein Anschreiben kannst du danach als Anschreiben 1 hochladen.
        </p>
        <div className="grid gap-5 sm:grid-cols-2">
          {docs.map(([kind, doc]) => (
            <figure key={kind}>
              <div className="relative overflow-hidden rounded-lg bg-surface-muted px-6 py-6 sm:px-7">
                <Image
                  src={doc.preview}
                  alt={`Vorschau: ${kind} ${cur.style}`}
                  width={794}
                  height={1123}
                  unoptimized
                  className="mx-auto h-auto w-full max-w-[380px] shadow-[0_8px_28px_rgba(11,12,14,0.16)]"
                />
                {!subscriber && (
                  <span className="absolute right-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-surface-raised px-3 py-1.5 text-xs font-semibold text-ink-muted shadow-sm">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />Mit Abo
                  </span>
                )}
              </div>
              <figcaption className="mt-3 flex min-h-10 items-center justify-between gap-3">
                <span className="text-sm font-semibold">{kind} · {cur.style}</span>
                {subscriber && (
                  <a href={`/api/vorlagen/${doc.file}`} download className="btn btn-sm btn-secondary flex-shrink-0" aria-label={`${kind} ${cur.style} als Word-Datei herunterladen`}>
                    <Download className="h-4 w-4" aria-hidden="true" />Word
                  </a>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}
