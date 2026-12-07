import type { Metadata } from 'next';
import DashboardTabs from '@/components/dashboard/DashboardTabs';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[calc(100vh-72px)] bg-surface-muted px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-container">
        <DashboardTabs />
        {children}
      </div>
    </div>
  );
}
