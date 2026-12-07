import type { Metadata } from 'next';
import Link from 'next/link';
import AuthShell from '@/components/auth/AuthShell';
import AuthForm from '@/components/auth/AuthForm';
import { safeNext } from '@/lib/safe-next';

export const metadata: Metadata = { title: 'Login', robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <AuthShell title="Anmelden" subtitle="Willkommen zurück.">
      {error && <p className="mb-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">Der Bestätigungslink ist abgelaufen oder ungültig. Bitte melde dich an oder fordere einen neuen an.</p>}
      <AuthForm mode="login" next={safeNext(next)} />
      <p className="mt-6 text-center text-sm text-ink-muted">
        Noch kein Konto? <Link href="/registrieren" className="font-semibold text-ink underline underline-offset-4">Kostenlos registrieren</Link>
      </p>
    </AuthShell>
  );
}
