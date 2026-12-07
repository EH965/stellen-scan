import type { Metadata } from 'next';
import Link from 'next/link';
import { getUser } from '@/lib/supabase/server';
import { LEGAL } from '@/lib/legal';
import ContactForm from './ContactForm';

export const metadata: Metadata = {
  title: 'Kontakt',
  description: 'Schreib dem Team von Stellen-Scan.',
  alternates: { canonical: '/kontakt' },
};

export default async function KontaktPage() {
  const { user } = await getUser();
  return (
    <div className="section">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Kontakt</h1>
        <p className="mt-4 text-lg leading-8 text-ink-muted">
          Fragen, Ideen oder ein Fehler gefunden? Schreib uns hier{LEGAL.email && <> oder per Mail an <a href={`mailto:${LEGAL.email}`} className="font-medium text-ink underline underline-offset-4">{LEGAL.email}</a></>}.
        </p>
        <div className="mt-10">
          <ContactForm defaultEmail={user?.email ?? ''} />
        </div>
        <p className="mt-6 text-sm text-ink-subtle">
          Du möchtest kündigen? Das geht direkt unter <Link href="/kuendigen" className="underline underline-offset-4">Verträge hier kündigen</Link>.
        </p>
      </div>
    </div>
  );
}
