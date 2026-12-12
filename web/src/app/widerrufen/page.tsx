import type { Metadata } from 'next';
import Link from 'next/link';
import { getUser } from '@/lib/supabase/server';
import WithdrawForm from './WithdrawForm';

export const metadata: Metadata = {
  title: 'Vertrag widerrufen',
  description: 'Stellen-Scan Abo innerhalb von 14 Tagen online widerrufen, ohne Anmeldung.',
  alternates: { canonical: '/widerrufen' },
};

export default async function WiderrufenPage() {
  const { user } = await getUser();
  return (
    <div className="section">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Vertrag widerrufen</h1>
        <p className="mt-4 text-lg leading-8 text-ink-muted">
          Innerhalb von 14 Tagen nach Abschluss kannst du dein Abo hier ohne Angabe von Gründen widerrufen, auch ohne Anmeldung. Du bekommst sofort eine
          Bestätigung per Mail. Den bezahlten Betrag erstatten wir dir, abzüglich des Anteils für die Tage, an denen das Abo schon lief.
        </p>
        <div className="mt-10">
          <WithdrawForm defaultEmail={user?.email ?? ''} />
        </div>
        <p className="mt-6 text-sm text-ink-subtle">
          Du willst das Abo nur zum Monatsende beenden? Dann <Link href="/kuendigen" className="underline underline-offset-4">kündige es hier</Link>. Die
          vollständige <Link href="/agb#widerruf" className="underline underline-offset-4">Widerrufsbelehrung</Link> steht in den AGB.
        </p>
      </div>
    </div>
  );
}
