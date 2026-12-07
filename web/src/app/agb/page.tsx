import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'AGB und Widerrufsbelehrung', robots: { index: false } };

export default function Page() {
  return (
    <div className="section">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-4xl font-bold tracking-tight">AGB und Widerrufsbelehrung</h1>
        <div className="mt-8 rounded-lg bg-warning-soft p-5">
          <p className="font-bold">Noch nicht ausgefüllt</p>
          <p className="mt-1 text-sm text-ink-muted">Dieser Text muss vor dem Start ersetzt werden. Enthalten sein müssen: Leistungsbeschreibung des Abos, Laufzeit und Kündigung, Preise, Widerrufsrecht für digitale Dienstleistungen, Haftung.</p>
        </div>
      </div>
    </div>
  );
}
