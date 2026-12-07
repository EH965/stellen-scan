import type { Metadata } from 'next';
import Link from 'next/link';
import { getUser } from '@/lib/supabase/server';
import CancelForm from './CancelForm';

export const metadata: Metadata = {
  title: 'Verträge hier kündigen',
  description: 'Stellen-Scan Abo online kündigen, ohne Anmeldung.',
  alternates: { canonical: '/kuendigen' },
};

export default async function KuendigenPage() {
  const { user } = await getUser();
  return (
    <div className="section">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Vertrag kündigen</h1>
        <p className="mt-4 text-lg leading-8 text-ink-muted">
          Hier kannst du dein Abo bei Stellen-Scan kündigen, auch ohne Anmeldung. Du bekommst sofort eine Bestätigung per Mail. Bis zum Ende des bezahlten
          Monats läuft dein Abo weiter, danach wird nichts mehr abgebucht.
        </p>
        <div className="mt-10">
          <CancelForm defaultEmail={user?.email ?? ''} />
        </div>
        <p className="mt-6 text-sm text-ink-subtle">
          Du willst nur seltener Mails? Im <Link href="/dashboard/abo" className="underline underline-offset-4">Abo-Bereich</Link> kannst du die Frequenz ändern.
          Fragen? <Link href="/kontakt" className="underline underline-offset-4">Schreib uns</Link>.
        </p>
      </div>
    </div>
  );
}
