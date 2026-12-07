import type { Metadata } from 'next';
import AuthShell from '@/components/auth/AuthShell';
import AuthForm from '@/components/auth/AuthForm';

export const metadata: Metadata = { title: 'Neues Passwort', robots: { index: false, follow: false } };

export default function Page() {
  return (
    <AuthShell title="Neues Passwort festlegen">
      <AuthForm mode="reset" />
    </AuthShell>
  );
}
