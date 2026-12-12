import { notFound } from 'next/navigation';
import ProfileForm from '@/components/dashboard/ProfileForm';
import StartScanCard from '@/components/dashboard/StartScanCard';
import type { SearchProfile } from '@/lib/types';

/** Nur lokal in der Entwicklung: Onboarding (Suchprofil und Startscan-Karte) mit Beispieldaten, ohne Anmeldung. */
export default function OnboardingPreview() {
  if (process.env.NODE_ENV !== 'development') notFound();
  const profile = {
    roles: ['Konstrukteur', 'Maschinenbauingenieur', 'Qualitätsingenieur', 'Produktionsingenieur', 'Entwicklungsingenieur'],
    location: '85579', radius_km: 25, industries: ['Luft- und Raumfahrt', 'Automobil'],
    experience_levels: ['0-2', '3-5'], entry_kinds: ['werkstudent'], frequency: 'daily',
  } as unknown as SearchProfile;
  return (
    <div className="bg-surface-muted px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-10">
        <div className="rounded-lg border border-line bg-surface-raised p-6 sm:p-9">
          <ProfileForm profile={null} next="/dashboard" submitLabel="Weiter zum Stellenscan" />
        </div>
        <StartScanCard profile={profile} />
      </div>
    </div>
  );
}
