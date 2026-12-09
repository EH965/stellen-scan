import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Konto gelöscht', robots: { index: false } };

export default function AccountDeletedPage() {
  return (
    <main className="section">
      <div className="container-page max-w-xl">
        <div className="card sm:p-8">
          <h1 className="text-2xl font-bold">Dein Konto ist gelöscht</h1>
          <p className="mt-3 text-ink-muted">
            Suchprofil, Firmenliste, gefundene Stellen und Unterlagen sind entfernt. Du bekommst von uns keine Mails mehr.
          </p>
          <Link href="/" className="btn btn-md btn-secondary mt-6">Zur Startseite</Link>
        </div>
      </div>
    </main>
  );
}
