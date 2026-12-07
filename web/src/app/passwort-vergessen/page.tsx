import type { Metadata } from 'next';
import AuthShell from '@/components/auth/AuthShell';
import AuthForm from '@/components/auth/AuthForm';

export const metadata: Metadata = { title: 'Passwort vergessen', robots: { index: false, follow: false } };

export default function Page() {
  return (
    <AuthShell title="Passwort vergessen" subtitle="Wir schicken dir einen Link zum Zurücksetzen.">
      <AuthForm mode="reset-request" />
    </AuthShell>
  );
}
