import type { Metadata } from 'next';
import Link from 'next/link';
import AuthShell from '@/components/auth/AuthShell';
import AuthForm from '@/components/auth/AuthForm';

export const metadata: Metadata = {
  title: 'Kostenlos registrieren',
  description: 'Konto anlegen, Suchprofil ausfüllen und mit dem kostenlosen Unternehmensscan die passenden Firmen in deiner Nähe finden.',
  alternates: { canonical: '/registrieren' },
};

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const { plan } = await searchParams;
  const next = plan && ['daily', 'every3', 'weekly'].includes(plan) ? `/onboarding?plan=${plan}` : '/onboarding';
  return (
    <AuthShell title="Konto anlegen" subtitle="In zwei Minuten zum ersten Unternehmensscan.">
      <AuthForm mode="register" next={next} />
      <p className="mt-6 text-center text-sm text-ink-muted">
        Schon registriert? <Link href="/login" className="font-semibold text-ink underline underline-offset-4">Anmelden</Link>
      </p>
      <p className="mt-4 text-center text-xs text-ink-subtle">
        Mit der Registrierung akzeptierst du die <Link href="/agb" className="underline">AGB</Link> und die <Link href="/datenschutz" className="underline">Datenschutzerklärung</Link>.
      </p>
    </AuthShell>
  );
}
