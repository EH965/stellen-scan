import { notFound } from 'next/navigation';
import { ScanSearch } from 'lucide-react';
import { MARKS, Tile, WORDMARKS, Wordmark, MarkTreffer } from '@/components/brand/LogoConcepts';

/** Nur lokal in der Entwicklung: Logo-Entwürfe nebeneinander, hell und dunkel, groß und in Favicon-Größe. */
export default function LogoPreview() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return (
    <main className="mx-auto max-w-5xl space-y-12 px-4 py-10">
      <header>
        <h1 className="text-3xl font-bold">Logo-Entwürfe</h1>
        <p className="mt-2 text-ink-muted">Bisher: das Lucide-Symbol „ScanSearch“ <span className="ml-1 inline-flex align-middle"><Tile size={28}><ScanSearch className="h-4 w-4 text-white" /></Tile></span>. Gelb ist der Ton des gemerkten Lesezeichens.</p>
      </header>

      <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {MARKS.map(({ key, name, note, Mark }) => (
          <article key={key} className="card flex flex-col">
            <div className="flex items-center gap-5">
              <Tile size={88}><Mark size={60} /></Tile>
              <Tile size={88} dark={false}><Mark size={60} fg="#0B0C0E" /></Tile>
              <div className="flex flex-col items-center gap-2">
                <Tile size={32}><Mark size={22} /></Tile>
                <Tile size={16}><Mark size={12} /></Tile>
              </div>
            </div>
            <h2 className="mt-5 font-bold">{key} · {name}</h2>
            <p className="mt-1 text-sm text-ink-muted">{note}</p>
            <div className="mt-5 flex items-center gap-2 border-t border-line pt-4">
              <Tile size={36}><Mark size={26} /></Tile>
              <Wordmark variant={1} />
            </div>
          </article>
        ))}
      </section>

      <section>
        <h2 className="text-2xl font-bold">Schriftzug</h2>
        <p className="mt-1 text-ink-muted">Mit Zeichen A, auf hell und dunkel.</p>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          {WORDMARKS.map(({ v, name, note }) => (
            <article key={v} className="card">
              <div className="flex items-center gap-2"><Tile size={36}><MarkTreffer size={26} /></Tile><Wordmark variant={v} /></div>
              <div className="mt-4 flex items-center gap-2 rounded-lg bg-[#0B0C0E] px-4 py-3"><Tile size={36} dark={false}><MarkTreffer size={26} fg="#0B0C0E" /></Tile><Wordmark variant={v} inverse /></div>
              <h3 className="mt-4 font-bold">{name}</h3>
              <p className="mt-1 text-sm text-ink-muted">{note}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
